import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CurrencyPipe } from '@angular/common';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { TariffService } from '../../service/tariff.service';
import { TariffData } from '../../models/tariff';
import { PageHeader } from '../../kit/page-header';
import { Cell, Table, TableColumn } from '../../kit/table';

/** TariffComponent shows the roaming tariff the network publishes. */
@Component({
  selector: 'app-tariff',
  templateUrl: './tariff.component.html',
  styleUrl: './tariff.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, TranslatePipe, PageHeader, Table, Cell],
})
export class TariffComponent {
  private readonly translate = inject(TranslateService);
  readonly rows: TariffData[] = inject(TariffService).getTariff().data ?? [];

  readonly updated = this.rows[0]?.last_updated
    ? new Date(this.rows[0].last_updated).toLocaleString('en-GB', { month: 'long', year: 'numeric' })
    : '';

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
    ];
  });

  protected readonly track = (t: TariffData) => t.id;
}
