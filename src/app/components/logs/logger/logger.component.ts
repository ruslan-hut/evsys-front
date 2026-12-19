import { ChangeDetectionStrategy, Component, DestroyRef, OnDestroy, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatTooltip } from '@angular/material/tooltip';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, debounceTime, of, switchMap, tap } from 'rxjs';

import { Message } from '../../../models/message';
import { LoggerService } from '../../../service/logger.service';
import { ChargepointService } from '../../../service/chargepoint.service';
import { getToday } from '../../../helpers/date-ranges';
import { LocationScope } from '../../../shell/location-scope';
import { LiveStatus } from '../../live-status/live-status';
import { PageHeader } from '../../../kit/page-header';
import { Icon } from '../../../kit/icon';
import { DateRange as DateRangeField, fromISODate, toISODate } from '../../../kit/date-range';
import { Cell, Table, TableColumn } from '../../../kit/table';
import { DatePipe } from '../../../kit/pipes';
import { downloadCsv, isFaultText, logDay, logTime } from '../log-time';

/**
 * LoggerComponent is the OCPP log: records for a period, narrowed by the
 * location switcher, a charge point and text, with live records on top.
 */
@Component({
  selector: 'app-logger',
  templateUrl: './logger.component.html',
  styleUrls: ['./logger.component.css'],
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
    MatSelect,
    MatOption,
    MatProgressBar,
    TranslatePipe,
    PageHeader,
    Icon,
    DateRangeField,
    Table,
    Cell,
    DatePipe,
  ],
})
export class LoggerComponent implements OnDestroy {
  private readonly logger = inject(LoggerService);
  private readonly chargepoints = inject(ChargepointService);
  private readonly translate = inject(TranslateService);
  protected readonly scope = inject(LocationScope);

  readonly from = signal(toISODate(getToday().start));
  readonly to = signal(toISODate(getToday().end));
  readonly chargePoint = signal('');
  readonly query = signal('');
  readonly loading = signal(true);
  /** When the list last changed: a reload or a live record. */
  readonly updatedAt = signal<Date | null>(null);
  private readonly refresh = signal(0);

  private readonly messages = signal<Message[]>([]);
  readonly online = toSignal(this.logger.isOnline$, { initialValue: false });
  private readonly allChargePoints = toSignal(this.chargepoints.getChargePoints(), { initialValue: [] });

  readonly chargePoints = computed(() => {
    const ids = this.scope.chargePointIds();
    return this.allChargePoints()
      .filter(cp => !ids || ids.has(cp.charge_point_id ?? ''))
      .sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  });

  // Live records arrive for the whole network and any day, so the same
  // narrowing the server applied is applied again here.
  readonly rows = computed(() => {
    const ids = this.scope.chargePointIds();
    const cp = this.chargePoint();
    const from = this.from();
    const to = this.to();
    const q = this.query().trim().toLowerCase();
    return this.messages().filter(m => {
      if (ids && !ids.has(m.id)) return false;
      if (cp && m.id !== cp) return false;
      const day = logDay(m.time);
      if ((from && day < from) || (to && day > to)) return false;
      if (q && ![m.feature, m.id, m.text].some(v => v?.toLowerCase().includes(q))) return false;
      return true;
    });
  });

  private readonly labels = toSignal(
    this.translate.stream(['logs.columns.time', 'logs.columns.feature', 'logs.columns.chargePoint', 'logs.columns.text']),
    { initialValue: {} as Record<string, string> },
  );
  readonly columns = computed<TableColumn[]>(() => {
    const t = (k: string) => this.labels()['logs.columns.' + k] ?? k;
    return [
      { key: 'time', label: t('time'), width: '170px' },
      { key: 'feature', label: t('feature'), width: '200px' },
      { key: 'id', label: t('chargePoint'), width: '120px' },
      { key: 'text', label: t('text') },
    ];
  });

  protected readonly time = logTime;
  protected readonly fault = isFaultText;
  protected readonly track = (m: Message, i: number) => `${m.time}|${m.id}|${i}`;

  constructor() {
    this.logger.subscribeOnUpdates();
    this.logger
      .getMessages()
      .pipe(takeUntilDestroyed())
      .subscribe(messages => {
        this.messages.set([...messages]);
        this.updatedAt.set(new Date());
      });

    const query = computed(() => ({
      from: this.from(),
      to: this.to(),
      cp: this.chargePoint(),
      loc: this.scope.id(),
      refresh: this.refresh(),
    }));
    toObservable(query)
      .pipe(
        debounceTime(150),
        tap(() => this.loading.set(true)),
        switchMap(q =>
          this.logger
            .reload({
              from: fromISODate(q.from) ?? undefined,
              to: fromISODate(q.to) ?? undefined,
              charge_point_id: q.cp || undefined,
              location_id: q.loc || undefined,
            })
            .pipe(catchError(() => of(null))),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(() => this.loading.set(false));
  }

  ngOnDestroy(): void {
    this.logger.onStop();
  }

  reload(): void {
    this.refresh.update(n => n + 1);
  }

  exportCsv(): void {
    const cp = this.chargePoint() ? `_${this.chargePoint()}` : '';
    const loc = this.scope.id() ? `_${this.scope.id()}` : '';
    downloadCsv(
      `system-log${loc}${cp}_${this.from()}_${this.to()}.csv`,
      ['time', 'feature', 'charge_point_id', 'text'],
      this.rows().map(m => [m.time, m.feature, m.id, m.text]),
    );
  }
}
