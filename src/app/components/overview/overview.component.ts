import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { catchError, map, of, switchMap, tap, timer } from 'rxjs';
import { MatCard } from '@angular/material/card';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatSelect } from '@angular/material/select';
import { MatOption } from '@angular/material/core';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatIcon } from '@angular/material/icon';
import { MatIconButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslatePipe } from '@ngx-translate/core';

import { StatsService } from '../../service/stats.service';
import { MailSubscriptionService } from '../../service/mail-subscription.service';
import { LocalStorageService } from '../../service/local-storage.service';
import { ReportLocation } from '../../models/mail-subscription';
import { Dashboard } from '../../models/dashboard';
import { LoadChartComponent } from './load-chart.component';

export type OverviewPeriod = 'today' | 'week' | 'month';

const ALL_LOCATIONS = '';

interface PeriodSettings {
  /** Bucket of the load chart; keeps each period to a few hundred points. */
  bucketMinutes: number;
  /** Auto-refresh interval; null for a period read as history. */
  refreshMs: number | null;
}

export const PERIOD_SETTINGS: Record<OverviewPeriod, PeriodSettings> = {
  today: { bucketMinutes: 5, refreshMs: 15_000 },
  week: { bucketMinutes: 60, refreshMs: null },
  month: { bucketMinutes: 240, refreshMs: null }
};

/** Start of the period the totals cover, in local time. */
export function periodStart(period: OverviewPeriod, now: Date): Date {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (period === 'week') {
    start.setDate(start.getDate() - 6);
  } else if (period === 'month') {
    start.setDate(start.getDate() - 29);
  }
  return start;
}

/**
 * The operator's landing page: live state of one location or the whole
 * network, with totals and load over the chosen period. Today refreshes
 * itself; the longer periods are history and load once.
 */
@Component({
  selector: 'app-overview',
  templateUrl: './overview.component.html',
  styleUrl: './overview.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe, DecimalPipe,
    MatCard,
    MatFormField, MatLabel, MatSelect, MatOption,
    MatButtonToggleGroup, MatButtonToggle,
    MatIcon, MatIconButton,
    MatProgressBar,
    MatTooltip,
    TranslatePipe,
    LoadChartComponent
  ]
})
export class OverviewComponent {
  private readonly statsService = inject(StatsService);
  private readonly mailService = inject(MailSubscriptionService);
  private readonly localStorageService = inject(LocalStorageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly allLocations = ALL_LOCATIONS;
  readonly periods: OverviewPeriod[] = ['today', 'week', 'month'];

  readonly locations = signal<ReportLocation[]>([]);
  readonly locationId = signal(this.localStorageService.getDefaultLocation());
  readonly period = signal<OverviewPeriod>('today');

  readonly data = signal<Dashboard | null>(null);
  /** Period the shown data covers; lags period() while the next one loads. */
  readonly dataPeriod = signal<OverviewPeriod>('today');
  readonly loading = signal(true);
  readonly failed = signal(false);

  private readonly refresh = signal(0);

  readonly generatedAt = computed(() => {
    const d = this.data();
    return d ? new Date(d.generated_at) : new Date();
  });

  /** Today is live; the indicator says so while the polling keeps succeeding. */
  readonly live = computed(() => PERIOD_SETTINGS[this.period()].refreshMs !== null);
  readonly refreshSeconds = PERIOD_SETTINGS.today.refreshMs! / 1000;

  readonly loadFrom = computed(() => {
    const d = this.data();
    return d ? new Date(d.load_from) : new Date();
  });

  readonly peakKw = computed(() =>
    Math.max(0, ...(this.data()?.load ?? []).map(p => p.max_power_w)) / 1000);

  readonly averageKwh = computed(() => {
    const d = this.data();
    return d && d.transactions > 0 ? d.energy_wh / d.transactions / 1000 : 0;
  });

  constructor() {
    this.loadLocations();

    const query = computed(() => ({ location: this.locationId(), period: this.period(), refresh: this.refresh() }));
    toObservable(query).pipe(
      tap(() => this.loading.set(true)),
      switchMap(q => {
        const { bucketMinutes, refreshMs } = PERIOD_SETTINGS[q.period];
        return (refreshMs ? timer(0, refreshMs) : timer(0)).pipe(
          switchMap(() => {
            const now = new Date();
            return this.statsService.getDashboard(periodStart(q.period, now), now, q.location, bucketMinutes).pipe(
              map(d => ({ ok: true as const, d, period: q.period })),
              catchError(() => of({ ok: false as const }))
            );
          })
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(result => {
      this.loading.set(false);
      this.failed.set(!result.ok);
      if (result.ok) {
        this.data.set(result.d);
        this.dataPeriod.set(result.period);
      }
    });
  }

  selectLocation(id: string): void {
    this.data.set(null);
    this.locationId.set(id);
  }

  selectPeriod(period: OverviewPeriod): void {
    this.period.set(period);
  }

  reload(): void {
    this.refresh.update(n => n + 1);
  }

  locationName(id: string): string {
    const loc = this.locations().find(l => l.id === id);
    return loc?.name || id;
  }

  /**
   * Every location, roaming or not: /locations lists only the roaming ones.
   * A remembered location that no longer exists would leave the overview on
   * an empty site with nothing saying why, so it falls back to the network.
   */
  private loadLocations(): void {
    this.mailService.locations()
      .pipe(catchError(() => of([] as ReportLocation[])), takeUntilDestroyed(this.destroyRef))
      .subscribe(locations => {
        const list = locations ?? [];
        this.locations.set(list);
        const current = this.locationId();
        if (current && list.length && !list.some(l => l.id === current)) {
          this.selectLocation(ALL_LOCATIONS);
        }
      });
  }
}
