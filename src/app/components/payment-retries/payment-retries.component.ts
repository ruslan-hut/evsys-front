import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatIconButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, filter, of, switchMap, tap } from 'rxjs';

import { PaymentRetryService } from '../../service/payment-retry.service';
import { ErrorService } from '../../service/error.service';
import { PaymentRetryItem } from '../../models/payment-retry';
import { DialogData } from '../../models/dialog-data';
import { BasicDialogComponent } from '../dialogs/basic/basic-dialog.component';
import { RowAction, RowActionsComponent } from '../ui/row-actions/row-actions.component';
import { LocationScope } from '../../shell/location-scope';
import { PageHeader } from '../../kit/page-header';
import { Icon } from '../../kit/icon';
import { Cell, Table, TableColumn } from '../../kit/table';
import { DatePipe, EurPipe } from '../../kit/pipes';

/**
 * PaymentRetriesComponent is the queue of sessions whose payment failed and is
 * being retried. The API has no location filter, so the switcher narrows it here.
 */
@Component({
  selector: 'app-payment-retries',
  templateUrl: './payment-retries.component.html',
  styleUrls: ['./payment-retries.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RowActionsComponent, MatIconButton, MatProgressBar, MatTooltip, TranslatePipe, PageHeader, Icon, Table, Cell, DatePipe, EurPipe],
})
export class PaymentRetriesComponent {
  private readonly retryService = inject(PaymentRetryService);
  private readonly errorService = inject(ErrorService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  protected readonly scope = inject(LocationScope);

  readonly loading = signal(false);
  readonly forcingId = signal<number | null>(null);
  private readonly all = signal<PaymentRetryItem[]>([]);
  private readonly refresh = signal(0);

  readonly rows = computed(() => {
    const ids = this.scope.chargePointIds();
    return ids ? this.all().filter(r => ids.has(r.charge_point_id ?? '')) : this.all();
  });

  private readonly labels = toSignal(
    this.translate.stream([
      'paymentRetries.headers.transaction',
      'paymentRetries.headers.attempt',
      'paymentRetries.headers.nextRetry',
      'paymentRetries.headers.chargePoint',
      'paymentRetries.headers.username',
      'paymentRetries.headers.amount',
      'paymentRetries.headers.lastError',
    ]),
    { initialValue: {} as Record<string, string> },
  );
  readonly columns = computed<TableColumn[]>(() => {
    const t = (k: string) => this.labels()['paymentRetries.headers.' + k] ?? k;
    return [
      { key: 'transaction_id', label: t('transaction'), width: '100px' },
      { key: 'attempt', label: t('attempt') },
      { key: 'next_retry_time', label: t('nextRetry') },
      { key: 'charge_point_id', label: t('chargePoint') },
      { key: 'username', label: t('username'), hideOnMobile: true },
      { key: 'payment_amount', label: t('amount'), numeric: true },
      { key: 'last_error', label: t('lastError'), hideOnMobile: true },
      { key: 'actions', label: '', width: '56px' },
    ];
  });

  protected readonly track = (r: PaymentRetryItem) => r.transaction_id;

  constructor() {
    toObservable(this.refresh)
      .pipe(
        tap(() => this.loading.set(true)),
        switchMap(() =>
          this.retryService.list().pipe(
            catchError(() => {
              this.errorService.handle(this.translate.instant('errors.loadRetryQueue'));
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(items => {
        this.loading.set(false);
        if (items) this.all.set(items);
      });
  }

  reload(): void {
    this.refresh.update(n => n + 1);
  }

  /** Two actions per queued retry, so they live behind an overflow menu. */
  actionsFor(row: PaymentRetryItem): RowAction[] {
    return [
      { labelKey: 'actions.viewTransaction', icon: 'visibility', run: () => this.open(row) },
      { labelKey: 'actions.forceRetry', icon: 'play_arrow', disabled: this.forcingId() === row.transaction_id, run: () => this.forceRetry(row) },
    ];
  }

  open(row: PaymentRetryItem): void {
    this.router.navigate(['/transactions', row.transaction_id]);
  }

  forceRetry(row: PaymentRetryItem): void {
    const data: DialogData = {
      title: this.translate.instant('paymentRetries.forceTitle'),
      content: this.translate.instant('paymentRetries.forceContent', { transaction: row.transaction_id }),
      buttonYes: this.translate.instant('paymentRetries.forceYes'),
      buttonNo: this.translate.instant('paymentRetries.forceNo'),
      checkboxes: [],
    };
    this.dialog
      .open(BasicDialogComponent, { width: '360px', data })
      .afterClosed()
      .pipe(
        filter(result => result === 'yes'),
        switchMap(() => {
          this.forcingId.set(row.transaction_id);
          return this.retryService.forceRetry(row.transaction_id);
        }),
      )
      .subscribe({
        next: () => {
          this.forcingId.set(null);
          this.errorService.handle(this.translate.instant('paymentRetries.forceDone'));
          this.reload();
        },
        error: () => {
          this.forcingId.set(null);
          this.errorService.handle(this.translate.instant('errors.forceRetry'));
        },
      });
  }
}
