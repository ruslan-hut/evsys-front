import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap, tap, timer } from 'rxjs';
import { MatIconButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { StatsService } from '../../service/stats.service';
import { Dashboard } from '../../models/dashboard';
import { LoadChartComponent } from './load-chart.component';
import { LocationScope } from '../../shell/location-scope';
import { EnergyCard } from '../../energy/energy-card';
import { LiveStatus } from '../live-status/live-status';
import { PageHeader } from '../../kit/page-header';
import { Segmented, SegmentOption } from '../../kit/segmented';
import { Icon } from '../../kit/icon';
import { Empty } from '../../kit/empty';
import { KwPipe, KwhPipe } from '../../kit/pipes';

export type OverviewPeriod = 'today' | 'week' | 'month';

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
    LiveStatus,
    MatIconButton,
    MatProgressBar,
    MatTooltip,
    TranslatePipe,
    LoadChartComponent,
    PageHeader,
    Segmented,
    Icon,
    Empty,
    KwPipe,
    KwhPipe,
    EnergyCard
  ]
})
export class OverviewComponent {
  private readonly statsService = inject(StatsService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly scope = inject(LocationScope);

  readonly periods: OverviewPeriod[] = ['today', 'week', 'month'];
  readonly period = signal<OverviewPeriod>('today');

  private readonly periodLabels = toSignal(
    this.translate.stream(this.periods.map(p => 'overview.periods.' + p)),
    { initialValue: {} as Record<string, string> }
  );
  readonly periodOptions = computed<SegmentOption<OverviewPeriod>[]>(() => {
    const labels = this.periodLabels();
    return this.periods.map(p => ({ value: p, label: labels['overview.periods.' + p] ?? p }));
  });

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

  readonly peakW = computed(() =>
    Math.max(0, ...(this.data()?.load ?? []).map(p => p.max_power_w)));

  readonly averageWh = computed(() => {
    const d = this.data();
    return d && d.transactions > 0 ? d.energy_wh / d.transactions : 0;
  });

  constructor() {
    const query = computed(() => ({ location: this.scope.id(), period: this.period(), refresh: this.refresh() }));
    let lastLocation = this.scope.id();
    toObservable(query).pipe(
      tap(q => {
        // A different location's numbers must not linger under the new name.
        if (q.location !== lastLocation) {
          this.data.set(null);
          lastLocation = q.location;
        }
        this.loading.set(true);
      }),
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

  selectPeriod(period: OverviewPeriod | undefined): void {
    if (period) this.period.set(period);
  }

  reload(): void {
    this.refresh.update(n => n + 1);
  }
}
