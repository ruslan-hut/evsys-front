import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewEncapsulation, computed, inject, input, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Color, NgxChartsModule, ScaleType } from '@swimlane/ngx-charts';
import { LoadPoint } from '../../models/dashboard';
import { LanguageService } from '../../service/language.service';

const MINUTE_MS = 60 * 1000;

/** Room one x-axis label needs; any less and ngx-charts tilts them all. */
const TICK_SPACING_PX = 64;
const MAX_TICKS = 10;

interface ChartPoint {
  name: Date;
  value: number;
  extra: { peak: number };
}

/**
 * Site load over a period, in kW: the mean of each bucket, with its peak
 * minute in the tooltip.
 *
 * The backend leaves out buckets with no charging, so the series is filled to
 * every bucket of the window: a gap means the site drew nothing, and drawing it
 * as a straight line between two charging stretches would invent a load that
 * was never there.
 */
@Component({
  selector: 'app-load-chart',
  templateUrl: './load-chart.component.html',
  styleUrl: './load-chart.component.css',
  // ngx-charts renders its tooltip outside this component and paints colours
  // from JS; the token-based fills need global rules, scoped by the tag.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgxChartsModule, DecimalPipe]
})
export class LoadChartComponent {
  private readonly languageService = inject(LanguageService);

  readonly points = input.required<LoadPoint[]>();
  readonly from = input.required<Date>();
  readonly until = input.required<Date>();
  readonly bucketMinutes = input.required<number>();

  private readonly width = signal(0);

  constructor() {
    const host = inject(ElementRef<HTMLElement>).nativeElement;
    const observer = new ResizeObserver(([entry]) => this.width.set(entry.contentRect.width));
    observer.observe(host);
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  private readonly maxTicks = computed(() => {
    const w = this.width();
    return w ? Math.max(2, Math.min(MAX_TICKS, Math.floor(w / TICK_SPACING_PX))) : MAX_TICKS;
  });

  // Painted over by CSS from the design tokens; this only satisfies the input.
  readonly scheme: Color = { name: 'load', selectable: false, group: ScaleType.Ordinal, domain: ['currentColor'] };

  readonly series = computed(() => {
    const bucketMs = this.bucketMinutes() * MINUTE_MS;
    const byBucket = new Map<number, LoadPoint>();
    for (const p of this.points()) {
      byBucket.set(Math.floor(new Date(p.time).getTime() / bucketMs), p);
    }
    const first = Math.floor(this.from().getTime() / bucketMs);
    const last = Math.floor(this.until().getTime() / bucketMs);
    const series: ChartPoint[] = [];
    for (let b = first; b <= last; b++) {
      const p = byBucket.get(b);
      series.push({
        name: new Date(b * bucketMs),
        value: (p?.power_w ?? 0) / 1000,
        extra: { peak: (p?.max_power_w ?? 0) / 1000 }
      });
    }
    return [{ name: 'load', series }];
  });

  /** Buckets under an hour are read within a day; longer ones across days. */
  private readonly withinDay = computed(() => this.bucketMinutes() < 60);

  /**
   * As many ticks as the width fits, at most ten, on whole local hours
   * (within a day) or local midnights (across days). Left to the library they land every 12 hours
   * across days and print each date twice.
   */
  readonly xTicks = computed<Date[]>(() => {
    const from = this.from();
    const until = this.until();
    const start = new Date(from);
    const ticks: Date[] = [];
    if (this.withinDay()) {
      start.setMinutes(0, 0, 0);
      if (start < from) {
        start.setHours(start.getHours() + 1);
      }
      const hours = (until.getTime() - start.getTime()) / (60 * MINUTE_MS);
      const step = Math.max(1, Math.ceil(hours / this.maxTicks()));
      for (const d = new Date(start); d <= until; d.setHours(d.getHours() + step)) {
        ticks.push(new Date(d));
      }
      return ticks;
    }
    start.setHours(0, 0, 0, 0);
    if (start < from) {
      start.setDate(start.getDate() + 1);
    }
    const days = (until.getTime() - start.getTime()) / (24 * 60 * MINUTE_MS);
    const step = Math.max(1, Math.ceil(days / this.maxTicks()));
    for (const d = new Date(start); d <= until; d.setDate(d.getDate() + step)) {
      ticks.push(new Date(d));
    }
    return ticks;
  });

  private readonly locale = computed(() => this.languageService.current === 'es' ? 'es-ES' : 'en-GB');

  private readonly tickFormat = computed(() => new Intl.DateTimeFormat(this.locale(),
    this.withinDay() ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' }));

  private readonly tooltipFormat = computed(() => new Intl.DateTimeFormat(this.locale(),
    this.withinDay()
      ? { hour: '2-digit', minute: '2-digit' }
      : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));

  readonly formatTick = (value: Date): string => this.tickFormat().format(value);
  readonly formatTooltip = (value: Date): string => this.tooltipFormat().format(value);
  readonly formatKw = (value: number): string => `${value}`;
}
