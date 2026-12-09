import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, debounceTime, of, switchMap, tap } from 'rxjs';

import { TransactionService } from '../service/transaction.service';
import { TransactionListItem, calculateConsumed } from '../models/transaction-list-item';
import { getLast30Days } from '../helpers/date-ranges';
import { DateRange as DateRangeField, fromISODate, toISODate } from '../kit/date-range';
import { Cell, Table, TableColumn } from '../kit/table';
import { Badge } from '../kit/badge';
import { DatePipe, EurPipe, KwhPipe } from '../kit/pipes';
import { fmtDuration } from '../kit/format';
import { StationContext } from './station-context';

/** sessionSeconds is how long a session ran, or has run so far. */
export function sessionSeconds(t: Pick<TransactionListItem, 'time_start' | 'time_stop'>, now = Date.now()): number | null {
  const start = t.time_start ? Date.parse(t.time_start) : NaN;
  if (Number.isNaN(start)) return null;
  const stop = t.time_stop ? Date.parse(t.time_stop) : now;
  return Number.isNaN(stop) ? null : Math.max(0, (stop - start) / 1000);
}

/** StationSessions: the charge point's transactions over a period, newest first. */
@Component({
  selector: 'app-station-sessions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatProgressBar, TranslatePipe, DateRangeField, Table, Cell, Badge, KwhPipe, EurPipe, DatePipe],
  template: `
    <div class="filters">
      <gk-date-range [(start)]="from" [(end)]="to" [label]="'availability.period' | translate" />
      <span class="count">{{ 'station.sessionCount' | translate: { count: rows().length } }}</span>
    </div>
    <div class="progress">
      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
      }
    </div>
    <section class="card card-flush">
      <gk-table [rows]="rows()" [columns]="columns()" [trackBy]="track" [clickable]="true" (rowClick)="open($event)" [loading]="loading()">
        <ng-template gkCell="transaction_id" let-row><span class="mono">{{ row.transaction_id }}</span></ng-template>
        <ng-template gkCell="time_start" let-row>{{ row.time_start | gkDate }}</ng-template>
        <ng-template gkCell="username" let-row>{{ row.username || row.id_tag_note || row.id_tag || '—' }}</ng-template>
        <ng-template gkCell="duration" let-row>{{ duration(seconds(row)) }}</ng-template>
        <ng-template gkCell="consumed" let-row>{{ consumed(row) | kwh }}</ng-template>
        <ng-template gkCell="payment_amount" let-row>{{ row.payment_amount ? (row.payment_amount / 100 | eur) : '—' }}</ng-template>
        <ng-template gkCell="state" let-row>
          @if (!row.is_finished) {
            <gk-badge status="active" [dot]="true">{{ 'station.charging' | translate }}</gk-badge>
          } @else if (row.payment_error) {
            <gk-badge status="fault">{{ 'station.paymentError' | translate }}</gk-badge>
          } @else {
            <gk-badge status="ok">{{ 'station.finished' | translate }}</gk-badge>
          }
        </ng-template>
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
    .count {
      color: var(--color-text-secondary);
      font-size: var(--text-sm);
    }
    .progress {
      height: 4px;
      margin: var(--space-2) 0;
    }
  `,
})
export class StationSessions {
  private readonly station = inject(StationContext);
  private readonly transactions = inject(TransactionService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);

  readonly from = signal(toISODate(getLast30Days().start));
  readonly to = signal(toISODate(getLast30Days().end));
  readonly rows = signal<TransactionListItem[]>([]);
  readonly loading = signal(false);

  protected readonly duration = fmtDuration;
  protected readonly consumed = calculateConsumed;
  protected readonly seconds = sessionSeconds;
  protected readonly track = (r: TransactionListItem) => r.transaction_id;

  private readonly labels = toSignal(
    this.translate.stream([
      'station.columns.id',
      'station.columns.started',
      'station.columns.connector',
      'station.columns.user',
      'station.columns.duration',
      'station.columns.energy',
      'station.columns.price',
      'station.columns.state',
    ]),
    { initialValue: {} as Record<string, string> },
  );

  readonly columns = computed<TableColumn[]>(() => {
    const t = (k: string) => this.labels()['station.columns.' + k] ?? k;
    return [
      { key: 'transaction_id', label: t('id') },
      { key: 'time_start', label: t('started') },
      { key: 'connector_id', label: t('connector'), numeric: true },
      { key: 'username', label: t('user'), hideOnMobile: true },
      { key: 'duration', label: t('duration'), numeric: true, hideOnMobile: true },
      { key: 'consumed', label: t('energy'), numeric: true },
      { key: 'payment_amount', label: t('price'), numeric: true, hideOnMobile: true },
      { key: 'state', label: t('state') },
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
          if (!q.id || !from || !to) return of([] as TransactionListItem[]);
          return this.transactions
            .getTransactionsList({ charge_point_id: q.id, from, to })
            .pipe(catchError(() => of([] as TransactionListItem[])));
        }),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(rows => {
        this.loading.set(false);
        this.rows.set([...(rows ?? [])].sort((a, b) => b.transaction_id - a.transaction_id));
      });
  }

  open(row: TransactionListItem): void {
    this.router.navigate(['/transactions', row.transaction_id]);
  }
}
