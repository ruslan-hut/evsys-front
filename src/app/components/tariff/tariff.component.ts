import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { CurrencyPipe } from '@angular/common';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { TariffService } from '../../service/tariff.service';
import { AccountService } from '../../service/account.service';
import { isStaff } from '../../helpers/auth.guard';
import { RoamingTariff } from '../../models/tariff';
import { GK_LOCALE } from '../../kit/locale';
import { PageHeader } from '../../kit/page-header';
import { Cell, Table, TableColumn } from '../../kit/table';

/** Spanish VAT, added to the published net price for reference. */
const VAT_RATE = 0.21;

/** TariffComponent shows the roaming tariff the network publishes. */
@Component({
  selector: 'app-tariff',
  templateUrl: './tariff.component.html',
  styleUrl: './tariff.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.bare]': 'bare()' },
  imports: [CurrencyPipe, MatProgressBar, TranslatePipe, PageHeader, Table, Cell],
})
export class TariffComponent {
  private readonly translate = inject(TranslateService);
  private readonly user = toSignal(inject(AccountService).user$, { initialValue: null });
  /** bare is true when the page opens without the console frame, for guests and drivers. */
  protected readonly bare = computed(() => !isStaff(this.user()));
  private readonly locale = inject(GK_LOCALE);

  readonly loading = signal(true);
  /** Empty after a failed request: the page then says the price is unavailable. */
  readonly rows = signal<RoamingTariff[]>([]);

  readonly updated = computed(() => {
    const date = this.rows()[0]?.last_updated;
    return date ? new Date(date).toLocaleString(this.locale(), { month: 'long', year: 'numeric' }) : '';
  });

  private readonly labels = toSignal(this.translate.stream('tariff.headers'), {
    initialValue: {} as Record<string, string>,
  });
  readonly columns = computed<TableColumn[]>(() => {
    const t = (k: string) => this.labels()?.[k] ?? k;
    return [
      { key: 'id', label: t('tariffId') },
      { key: 'network', label: t('network') },
      { key: 'country', label: t('country') },
      { key: 'price', label: t('pricePerKwh'), numeric: true },
      { key: 'priceVat', label: t('priceWithVat'), numeric: true },
    ];
  });

  constructor() {
    inject(TariffService).getRoamingTariffs().pipe(takeUntilDestroyed()).subscribe({
      next: (tariffs) => {
        this.rows.set(tariffs ?? []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected readonly track = (t: RoamingTariff) => t.id;

  protected withVat(price: number): number {
    return price * (1 + VAT_RATE);
  }
}
