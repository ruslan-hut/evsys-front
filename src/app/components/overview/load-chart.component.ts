import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, inject, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Color, NgxChartsModule, ScaleType } from '@swimlane/ngx-charts';
import { LoadPoint } from '../../models/dashboard';
import { LanguageService } from '../../service/language.service';

const BUCKET_MS = 5 * 60 * 1000;
const WINDOW_MS = 12 * 60 * 60 * 1000;

interface ChartPoint {
  name: Date;
  value: number;
}

/**
 * Site load over the last 12 hours, in kW.
 *
 * The backend leaves out buckets with no charging, so the series is filled to
 * every 5 minute bucket of the window: a gap means the site drew nothing, and
 * drawing it as a straight line between two charging stretches would invent
 * a load that was never there.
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
  /** End of the window; the server's generation time. */
  readonly until = input.required<Date>();

  // Painted over by CSS from the design tokens; this only satisfies the input.
  readonly scheme: Color = { name: 'load', selectable: false, group: ScaleType.Ordinal, domain: ['currentColor'] };

  readonly series = computed(() => {
    const byBucket = new Map<number, number>();
    for (const p of this.points()) {
      byBucket.set(Math.floor(new Date(p.time).getTime() / BUCKET_MS), p.power_w);
    }
    const last = Math.floor(this.until().getTime() / BUCKET_MS);
    const first = last - WINDOW_MS / BUCKET_MS + 1;
    const series: ChartPoint[] = [];
    for (let b = first; b <= last; b++) {
      series.push({ name: new Date(b * BUCKET_MS), value: (byBucket.get(b) ?? 0) / 1000 });
    }
    return [{ name: 'load', series }];
  });

  private readonly timeFormat = computed(() =>
    new Intl.DateTimeFormat(this.languageService.current === 'es' ? 'es-ES' : 'en-GB', { hour: '2-digit', minute: '2-digit' }));

  readonly formatTime = (value: Date): string => this.timeFormat().format(value);
  readonly formatKw = (value: number): string => `${value}`;
}
