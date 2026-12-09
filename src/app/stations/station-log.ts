import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, debounceTime, of, switchMap, tap } from 'rxjs';

import { LoggerService } from '../service/logger.service';
import { Message } from '../models/message';
import { getToday } from '../helpers/date-ranges';
import { DateRange as DateRangeField, fromISODate, toISODate } from '../kit/date-range';
import { Cell, Table, TableColumn } from '../kit/table';
import { DatePipe } from '../kit/pipes';
import { logTime } from '../components/logs/log-time';
import { Icon } from '../kit/icon';
import { StationContext } from './station-context';

/** StationLog: the charge point's OCPP messages over a period, filterable by text. */
@Component({
  selector: 'app-station-log',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, MatFormField, MatLabel, MatPrefix, MatInput, MatProgressBar, TranslatePipe, DateRangeField, Table, Cell, DatePipe, Icon],
  template: `
    <div class="filters">
      <gk-date-range [(start)]="from" [(end)]="to" [label]="'availability.period' | translate" />
      <mat-form-field class="search">
        <mat-label>{{ 'common.filter' | translate }}</mat-label>
        <gk-icon matPrefix name="search" [size]="18" />
        <input matInput [ngModel]="query()" (ngModelChange)="query.set($event)" />
      </mat-form-field>
    </div>
    <div class="progress">
      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
      }
    </div>
    <section class="card card-flush">
      <gk-table [rows]="visible()" [columns]="columns()" [compact]="true" [loading]="loading()">
        <ng-template gkCell="time" let-row><span class="mono nowrap">{{ time(row.time) | gkDate: 'datetime' }}</span></ng-template>
        <ng-template gkCell="feature" let-row><span class="mono">{{ row.feature }}</span></ng-template>
        <ng-template gkCell="text" let-row><span class="text">{{ row.text }}</span></ng-template>
      </gk-table>
    </section>
  `,
  styles: `
    .filters {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      flex-wrap: wrap;
    }
    .search {
      width: 280px;
    }
    .search gk-icon {
      margin: 0 var(--space-2);
      color: var(--color-text-secondary);
    }
    .progress {
      height: 4px;
      margin: var(--space-2) 0;
    }
    .nowrap {
      white-space: nowrap;
    }
    .text {
      overflow-wrap: anywhere;
    }
  `,
})
export class StationLog {
  private readonly station = inject(StationContext);
  private readonly logger = inject(LoggerService);
  private readonly translate = inject(TranslateService);

  readonly from = signal(toISODate(getToday().start));
  readonly to = signal(toISODate(getToday().end));
  readonly query = signal('');
  readonly rows = signal<Message[]>([]);
  readonly loading = signal(false);

  protected readonly time = logTime;

  readonly visible = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.rows();
    return this.rows().filter(m => m.feature?.toLowerCase().includes(q) || m.text?.toLowerCase().includes(q));
  });

  private readonly labels = toSignal(
    this.translate.stream(['station.columns.time', 'station.columns.feature', 'station.columns.text']),
    { initialValue: {} as Record<string, string> },
  );
  readonly columns = computed<TableColumn[]>(() => {
    const t = (k: string) => this.labels()['station.columns.' + k] ?? k;
    return [
      { key: 'time', label: t('time'), width: '170px' },
      { key: 'feature', label: t('feature'), width: '200px', hideOnMobile: true },
      { key: 'text', label: t('text') },
    ];
  });

  constructor() {
    const query = computed(() => ({ id: this.station.id(), from: this.from(), to: this.to() }));
    toObservable(query)
      .pipe(
        debounceTime(150),
        tap(() => this.loading.set(true)),
        switchMap(q => {
          const from = fromISODate(q.from);
          const to = fromISODate(q.to);
          if (!q.id || !from || !to) return of([] as Message[]);
          return this.logger.readSysLog({ charge_point_id: q.id, from, to }).pipe(catchError(() => of([] as Message[])));
        }),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(rows => {
        this.loading.set(false);
        this.rows.set(rows ?? []);
      });
  }
}
