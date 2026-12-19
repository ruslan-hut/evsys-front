import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatTooltip } from '@angular/material/tooltip';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, debounceTime, map, of, switchMap, tap, timer } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { LogMessage } from '../../../models/log-message';
import { ErrorService } from '../../../service/error.service';
import { getLast7Days } from '../../../helpers/date-ranges';
import { LiveStatus } from '../../live-status/live-status';
import { PageHeader } from '../../../kit/page-header';
import { Badge, BadgeStatus } from '../../../kit/badge';
import { Icon } from '../../../kit/icon';
import { DateRange as DateRangeField, toISODate } from '../../../kit/date-range';
import { Cell, Table, TableColumn } from '../../../kit/table';
import { DatePipe } from '../../../kit/pipes';
import { downloadCsv, logTime } from '../log-time';

/** ServerLogName is a backend log without charge points: the backend's own, or payments. */
export type ServerLogName = 'back' | 'pay';

const PATHS: Record<ServerLogName, string> = {
  back: environment.readBackLog,
  pay: environment.readPayLog,
};

/** A period that reaches today is re-read this often; a past one is history. */
export const LOG_REFRESH_MS = 30_000;

/** levelStatus reads the log's level mark: "!" an error, "?" a warning, anything else info. */
export function levelStatus(level: string | null | undefined): { status: BadgeStatus; key: string } {
  switch (level) {
    case '!':
      return { status: 'fault', key: 'logs.levels.error' };
    case '?':
      return { status: 'warning', key: 'logs.levels.warning' };
    default:
      return { status: 'offline', key: 'logs.levels.info' };
  }
}

/**
 * ServerLog shows the backend or the payment log for a period; which one comes
 * from the route's data. Neither log knows charge points, so the location
 * switcher does not apply.
 */
@Component({
  selector: 'app-server-log',
  templateUrl: './server-log.html',
  styleUrl: '../logger/logger.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatButton,
    MatIconButton,
    MatTooltip,
    LiveStatus,
    MatFormField,
    MatLabel,
    MatPrefix,
    MatInput,
    MatProgressBar,
    TranslatePipe,
    PageHeader,
    Badge,
    Icon,
    DateRangeField,
    Table,
    Cell,
    DatePipe,
  ],
})
export class ServerLog {
  private readonly http = inject(HttpClient);
  private readonly errors = inject(ErrorService);
  private readonly translate = inject(TranslateService);
  private readonly data = toSignal(inject(ActivatedRoute).data, { initialValue: {} as Record<string, unknown> });

  readonly log = computed(() => (this.data()['log'] as ServerLogName) ?? 'back');
  readonly titleKey = computed(() => (this.log() === 'pay' ? 'nav.paymentLog' : 'nav.backendLog'));

  readonly from = signal(toISODate(getLast7Days().start));
  readonly to = signal(toISODate(getLast7Days().end));
  readonly query = signal('');
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly updatedAt = signal<Date | null>(null);
  private readonly refresh = signal(0);
  private readonly messages = signal<LogMessage[]>([]);

  readonly live = computed(() => !this.to() || this.to() >= toISODate(new Date()));
  readonly refreshSeconds = LOG_REFRESH_MS / 1000;

  readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.messages();
    return this.messages().filter(m => [m.category, m.text].some(v => v?.toLowerCase().includes(q)));
  });

  private readonly labels = toSignal(
    this.translate.stream(['logs.columns.time', 'logs.columns.level', 'logs.columns.category', 'logs.columns.text']),
    { initialValue: {} as Record<string, string> },
  );
  readonly columns = computed<TableColumn[]>(() => {
    const t = (k: string) => this.labels()['logs.columns.' + k] ?? k;
    return [
      { key: 'time', label: t('time'), width: '170px' },
      { key: 'level', label: t('level'), width: '110px' },
      { key: 'category', label: t('category'), width: '180px' },
      { key: 'text', label: t('text') },
    ];
  });

  protected readonly time = logTime;
  protected readonly level = levelStatus;
  protected readonly track = (m: LogMessage, i: number) => `${m.time}|${i}`;

  constructor() {
    const query = computed(() => ({ log: this.log(), from: this.from(), to: this.to(), live: this.live(), refresh: this.refresh() }));
    toObservable(query)
      .pipe(
        debounceTime(150),
        tap(() => this.loading.set(true)),
        switchMap(q => {
          let params = new HttpParams();
          if (q.from) params = params.set('from', q.from);
          if (q.to) params = params.set('to', q.to);
          return (q.live ? timer(0, LOG_REFRESH_MS) : timer(0)).pipe(
            switchMap(tick =>
              this.http.get<LogMessage[] | null>(environment.apiUrl + PATHS[q.log], { params }).pipe(
                map(rows => ({ rows: rows ?? [], failed: false })),
                catchError(err => {
                  // A failed poll only shows in the header; a load the user
                  // asked for also reports the error and drops the old rows.
                  if (tick > 0) return of({ rows: null, failed: true });
                  this.errors.handle(err.message);
                  return of({ rows: [] as LogMessage[], failed: true });
                }),
              ),
            ),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(result => {
        this.loading.set(false);
        this.failed.set(result.failed);
        if (result.rows) this.messages.set(result.rows);
        if (!result.failed) this.updatedAt.set(new Date());
      });
  }

  reload(): void {
    this.refresh.update(n => n + 1);
  }

  exportCsv(): void {
    downloadCsv(
      `${this.log() === 'pay' ? 'payment' : 'backend'}-log_${this.from()}_${this.to()}.csv`,
      ['time', 'level', 'category', 'text'],
      this.rows().map(m => [m.time, m.level, m.category, m.text]),
    );
  }
}
