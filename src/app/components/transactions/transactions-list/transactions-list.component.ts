import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, debounceTime, distinctUntilChanged, of, skip, switchMap, tap } from 'rxjs';

import { TransactionService } from '../../../service/transaction.service';
import { TransactionListStateService } from '../../../service/transaction-list-state.service';
import { ChargepointService } from '../../../service/chargepoint.service';
import { ErrorService } from '../../../service/error.service';
import { PaymentRetryService } from '../../../service/payment-retry.service';
import { TransactionListItem, calculateConsumed } from '../../../models/transaction-list-item';
import { getLast12Months, getLast30Days } from '../../../helpers/date-ranges';
import { LocationScope } from '../../../shell/location-scope';
import { PageHeader } from '../../../kit/page-header';
import { Badge } from '../../../kit/badge';
import { Icon } from '../../../kit/icon';
import { DateRange as DateRangeField, fromISODate, toISODate } from '../../../kit/date-range';
import { Cell, Table, TableColumn } from '../../../kit/table';
import { DatePipe, EurPipe, KwhPipe, NumPipe } from '../../../kit/pipes';

interface Query {
  from: string;
  to: string;
  username: string;
  idTag: string;
  chargePoint: string;
  withError: boolean;
  location: string;
}

const sameQuery = (a: Query, b: Query) =>
  a.from === b.from &&
  a.to === b.to &&
  a.username === b.username &&
  a.idTag === b.idTag &&
  a.chargePoint === b.chargePoint &&
  a.withError === b.withError &&
  a.location === b.location;

/**
 * TransactionsListComponent lists sessions for a period, narrowed by the
 * location switcher and the filters; it reloads as they change.
 */
@Component({
  selector: 'app-transactions-list',
  templateUrl: './transactions-list.component.html',
  styleUrls: ['./transactions-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatButton,
    MatCheckbox,
    MatFormField,
    MatLabel,
    MatInput,
    MatSelect,
    MatOption,
    MatProgressBar,
    MatTooltip,
    TranslatePipe,
    PageHeader,
    Badge,
    Icon,
    DateRangeField,
    Table,
    Cell,
    DatePipe,
    EurPipe,
    KwhPipe,
    NumPipe,
  ],
})
export class TransactionsListComponent implements OnDestroy {
  private readonly transactions = inject(TransactionService);
  private readonly listState = inject(TransactionListStateService);
  private readonly chargepoints = inject(ChargepointService);
  private readonly retries = inject(PaymentRetryService);
  private readonly errors = inject(ErrorService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  protected readonly scope = inject(LocationScope);

  readonly from = signal('');
  readonly to = signal('');
  readonly username = signal('');
  readonly idTag = signal('');
  readonly chargePoint = signal('');
  readonly withError = signal(false);
  readonly rows = signal<TransactionListItem[]>([]);
  readonly page = signal(0);
  readonly loading = signal(false);

  private readonly queryKey: string;
  private readonly retryIds = signal<ReadonlySet<number>>(new Set());
  private readonly allChargePoints = toSignal(this.chargepoints.getChargePoints(), { initialValue: [] });

  readonly chargePoints = computed(() => {
    const ids = this.scope.chargePointIds();
    return this.allChargePoints()
      .filter(cp => !ids || ids.has(cp.charge_point_id ?? ''))
      .sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  });

  readonly totalWh = computed(() => this.rows().reduce((sum, r) => sum + calculateConsumed(r), 0));
  readonly totalCents = computed(() => this.rows().reduce((sum, r) => sum + (r.payment_amount ?? 0), 0));
  readonly filtered = computed(() => !!(this.username() || this.idTag() || this.chargePoint() || this.withError()));

  private readonly labels = toSignal(
    this.translate.stream([
      'transactionsList.headers.id',
      'transactionsList.headers.idTag',
      'transactionsList.headers.chargePoint',
      'transactionsList.headers.connector',
      'transactionsList.headers.started',
      'transactionsList.headers.stopped',
      'transactionsList.headers.consumed',
      'transactionsList.headers.amount',
    ]),
    { initialValue: {} as Record<string, string> },
  );
  readonly columns = computed<TableColumn[]>(() => {
    const t = (k: string) => this.labels()['transactionsList.headers.' + k] ?? k;
    return [
      { key: 'transaction_id', label: t('id'), width: '90px' },
      { key: 'id_tag', label: t('idTag') },
      { key: 'charge_point_id', label: t('chargePoint') },
      { key: 'connector_id', label: t('connector'), numeric: true, hideOnMobile: true },
      { key: 'time_start', label: t('started') },
      { key: 'time_stop', label: t('stopped'), hideOnMobile: true },
      { key: 'consumed', label: t('consumed'), numeric: true },
      { key: 'payment_amount', label: t('amount'), numeric: true },
    ];
  });

  protected readonly consumed = calculateConsumed;
  protected readonly track = (r: TransactionListItem) => r.transaction_id;
  protected readonly hasRetry = (id: number) => this.retryIds().has(id);

  constructor() {
    this.retries
      .list()
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(),
      )
      .subscribe(items => this.retryIds.set(new Set((items ?? []).map(i => i.transaction_id))));

    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    const username = params.get('username') ?? '';
    const idTag = params.get('id_tag') ?? '';
    const chargePoint = params.get('charge_point_id') ?? '';
    this.queryKey = `${username}|${idTag}|${chargePoint}`;

    // Coming back from a transaction detail: reuse the filters, rows and page
    // the user left behind instead of falling back to the defaults.
    const saved = this.listState.restore(this.queryKey);
    if (saved) {
      this.from.set(saved.from);
      this.to.set(saved.to);
      this.username.set(saved.username);
      this.idTag.set(saved.idTag);
      this.chargePoint.set(saved.chargePoint);
      this.withError.set(saved.withError);
      this.rows.set(saved.rows);
      this.page.set(saved.page);
    } else {
      this.username.set(username);
      this.idTag.set(idTag);
      this.chargePoint.set(chargePoint);
      // A user's or a tag's history reaches further back than the network's.
      const range = username || idTag ? getLast12Months() : getLast30Days();
      this.from.set(toISODate(range.start));
      this.to.set(toISODate(range.end));
    }

    const query = computed<Query>(() => ({
      from: this.from(),
      to: this.to(),
      username: this.username().trim(),
      idTag: this.idTag().trim(),
      chargePoint: this.chargePoint(),
      withError: this.withError(),
      location: this.scope.id(),
    }));
    toObservable(query)
      .pipe(
        // The restored rows already answer the first query unless the
        // location changed meanwhile.
        skip(saved && saved.location === this.scope.id() ? 1 : 0),
        debounceTime(300),
        distinctUntilChanged(sameQuery),
        tap(() => this.loading.set(true)),
        switchMap(q => {
          const from = fromISODate(q.from);
          const to = fromISODate(q.to);
          if (!from || !to) return of(null);
          return this.transactions
            .getTransactionsList({
              from,
              to,
              username: q.username || undefined,
              id_tag: q.idTag || undefined,
              charge_point_id: q.chargePoint || undefined,
              location_id: q.location || undefined,
              with_error: q.withError || undefined,
            })
            .pipe(
              catchError(() => {
                this.errors.handle(this.translate.instant('errors.loadFailed'));
                return of(null);
              }),
            );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(rows => {
        this.loading.set(false);
        if (rows) {
          this.rows.set(rows);
          this.page.set(0);
        }
      });
  }

  ngOnDestroy(): void {
    // Only worth keeping when the user steps into a detail and is expected
    // back; leaving for any other screen should give a clean list next time.
    const target = this.router.getCurrentNavigation()?.finalUrl?.toString() ?? '';
    if (!/^\/transactions\/\d+/.test(target)) return;

    this.listState.save({
      queryKey: this.queryKey,
      from: this.from(),
      to: this.to(),
      username: this.username(),
      idTag: this.idTag(),
      chargePoint: this.chargePoint(),
      withError: this.withError(),
      location: this.scope.id(),
      rows: this.rows(),
      page: this.page(),
    });
  }

  clearFilters(): void {
    this.username.set('');
    this.idTag.set('');
    this.chargePoint.set('');
    this.withError.set(false);
  }

  open(row: TransactionListItem): void {
    this.router.navigate(['/transactions', row.transaction_id]);
  }
}
