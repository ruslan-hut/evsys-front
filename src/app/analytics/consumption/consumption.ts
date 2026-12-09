import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { PercentPipe } from '@angular/common';
import { MatButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { Color, LegendPosition, NgxChartsModule, ScaleType } from '@swimlane/ngx-charts';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, debounceTime, forkJoin, map, of, switchMap, tap } from 'rxjs';

import { StatsService } from '../../service/stats.service';
import { LanguageService } from '../../service/language.service';
import { MonthStats } from '../../models/month-stats';
import { UserStats } from '../../models/user-stats';
import { ExportData } from '../../models/export-data';
import { getCurrentMonth, getCurrentYear, getLastYear, getPreviousMonth, previousYearRange } from '../../helpers/date-ranges';
import { BarLineChartComponent } from '../../components/ui/bar-line-chart/bar-line-chart.component';
import { LocationScope } from '../../shell/location-scope';
import { PageHeader } from '../../kit/page-header';
import { Segmented, SegmentOption } from '../../kit/segmented';
import { DateRange as DateRangeField, fromISODate, toISODate } from '../../kit/date-range';
import { Cell, Table, TableColumn } from '../../kit/table';
import { Icon } from '../../kit/icon';
import { Empty } from '../../kit/empty';
import { KwhPipe, NumPipe } from '../../kit/pipes';

export type ConsumptionView = 'month' | 'user' | 'charger';
type Preset = 'last12' | 'year' | 'month' | 'previous';

interface ChartPoint {
  name: string;
  value: number;
  /** Tooltip note naming the period a comparison point really stands for. */
  extra?: { label: string };
}

interface Totals {
  energyWh: number;
  sessions: number;
  averageWh: number;
  count: number;
}

const PRESETS: Record<Preset, () => { start: Date; end: Date }> = {
  last12: getLastYear,
  year: getCurrentYear,
  month: getCurrentMonth,
  previous: getPreviousMonth,
};

/** totals sums a report; the average is per session, not per row. */
export function totals(rows: readonly { total: number; count: number }[]): Totals {
  const energyWh = rows.reduce((s, r) => s + r.total, 0);
  const sessions = rows.reduce((s, r) => s + r.count, 0);
  return { energyWh, sessions, averageWh: sessions > 0 ? energyWh / sessions : 0, count: rows.length };
}

/**
 * Previous-year points plotted at the month they are compared with. A month
 * the previous year has no figures for is left out rather than plotted as
 * zero, so the line breaks instead of claiming no consumption. The delta
 * covers only the months both years have, the ones the chart draws.
 */
export function compareYears(
  current: readonly MonthStats[],
  previous: readonly MonthStats[],
  label: (m: MonthStats) => string,
): { points: ChartPoint[]; delta: number | null } {
  const points: ChartPoint[] = [];
  let now = 0;
  let before = 0;
  for (const stat of current) {
    const prev = previous.find(p => p.year === stat.year - 1 && p.month === stat.month);
    if (!prev) continue;
    points.push({ name: label(stat), value: prev.total / 1000, extra: { label: label(prev) } });
    now += stat.total;
    before += prev.total;
  }
  return { points, delta: before > 0 ? (now - before) / before : null };
}

/**
 * Consumption: energy and sessions by month, by customer and by station over
 * a period, for the selected location. Replaces the Dashboard, Statistic and
 * Export pages: figures load as soon as a filter changes, and the CSV export
 * takes the same filters.
 */
@Component({
  selector: 'app-consumption',
  templateUrl: './consumption.html',
  styleUrl: './consumption.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PercentPipe,
    MatButton,
    MatProgressBar,
    MatSlideToggle,
    NgxChartsModule,
    TranslatePipe,
    BarLineChartComponent,
    PageHeader,
    Segmented,
    DateRangeField,
    Table,
    Cell,
    Icon,
    Empty,
    KwhPipe,
    NumPipe,
  ],
})
export class Consumption {
  private readonly stats = inject(StatsService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly scope = inject(LocationScope);

  readonly from = signal(toISODate(getLastYear().start));
  readonly to = signal(toISODate(getLastYear().end));
  readonly group = signal('default');
  readonly view = signal<ConsumptionView>('month');
  readonly compare = signal(false);

  readonly months = signal<MonthStats[]>([]);
  readonly users = signal<UserStats[]>([]);
  readonly chargers = signal<UserStats[]>([]);
  readonly previousYear = signal<MonthStats[]>([]);
  readonly loading = signal(false);
  readonly exporting = signal(false);

  private readonly lang = toSignal(this.language.current$, { initialValue: this.language.current });
  private readonly labels = toSignal(
    this.translate.stream([
      'consumption.presets.last12',
      'consumption.presets.year',
      'consumption.presets.month',
      'consumption.presets.previous',
      'groups.client',
      'groups.office',
      'consumption.views.month',
      'consumption.views.user',
      'consumption.views.charger',
      'consumption.columns.year',
      'consumption.columns.month',
      'consumption.columns.customer',
      'consumption.columns.station',
      'consumption.columns.sessions',
      'consumption.columns.energy',
      'consumption.columns.average',
    ]),
    { initialValue: {} as Record<string, string> },
  );
  private t(key: string): string {
    return this.labels()[key] ?? key;
  }

  /** The preset the range matches; undefined once the range was picked by hand. */
  readonly preset = computed<Preset | undefined>(() => {
    for (const [key, make] of Object.entries(PRESETS) as [Preset, () => { start: Date; end: Date }][]) {
      const r = make();
      if (toISODate(r.start) === this.from() && toISODate(r.end) === this.to()) return key;
    }
    return undefined;
  });

  readonly presetOptions = computed<SegmentOption<Preset>[]>(() =>
    (['last12', 'year', 'month', 'previous'] as Preset[]).map(p => ({ value: p, label: this.t('consumption.presets.' + p) })),
  );
  readonly groupOptions = computed<SegmentOption<string>[]>(() =>
    this.stats.getGroups().map(g => ({ value: g.id, label: this.t(g.name) })),
  );
  readonly viewOptions = computed<SegmentOption<ConsumptionView>[]>(() =>
    (['month', 'user', 'charger'] as ConsumptionView[]).map(v => ({ value: v, label: this.t('consumption.views.' + v) })),
  );

  readonly monthColumns = computed<TableColumn[]>(() => [
    { key: 'period', label: this.t('consumption.columns.month') },
    { key: 'count', label: this.t('consumption.columns.sessions'), numeric: true },
    { key: 'total', label: this.t('consumption.columns.energy'), unit: 'kWh', numeric: true },
    { key: 'average', label: this.t('consumption.columns.average'), unit: 'kWh', numeric: true },
  ]);
  readonly nameColumns = computed<TableColumn[]>(() => [
    { key: 'user', label: this.t(this.view() === 'charger' ? 'consumption.columns.station' : 'consumption.columns.customer') },
    { key: 'count', label: this.t('consumption.columns.sessions'), numeric: true },
    { key: 'total', label: this.t('consumption.columns.energy'), unit: 'kWh', numeric: true },
    { key: 'average', label: this.t('consumption.columns.average'), unit: 'kWh', numeric: true },
  ]);

  readonly monthRows = computed(() => this.months().map(m => ({ ...m, period: this.monthLabel(m) })));
  readonly nameRows = computed(() =>
    [...(this.view() === 'charger' ? this.chargers() : this.users())].sort((a, b) => b.total - a.total),
  );

  readonly summary = computed(() => {
    switch (this.view()) {
      case 'month':
        return totals(this.months());
      case 'user':
        return totals(this.users());
      case 'charger':
        return totals(this.chargers());
    }
  });

  readonly monthBars = computed<ChartPoint[]>(() => this.months().map(m => ({ name: this.monthLabel(m), value: m.total / 1000 })));
  readonly monthTrend = computed(() => [
    { name: this.t('consumption.columns.average'), series: this.months().map(m => ({ name: this.monthLabel(m), value: m.average / 1000 })) },
    { name: this.t('consumption.columns.sessions'), series: this.months().map(m => ({ name: this.monthLabel(m), value: m.count })) },
  ]);
  readonly comparison = computed(() =>
    this.compare() ? compareYears(this.months(), this.previousYear(), m => this.monthLabel(m)) : { points: [], delta: null },
  );
  readonly topBars = computed<ChartPoint[]>(() => this.nameRows().slice(0, 10).map(r => ({ name: r.user, value: r.total / 1000 })));

  readonly colorScheme: Color = {
    name: 'consumption',
    selectable: true,
    group: ScaleType.Ordinal,
    domain: ['#1d4ed8', '#0f766e', '#7c3aed', '#ca8a04', '#ea580c', '#16a34a', '#64748b', '#b91c1c', '#0891b2', '#be185d'],
  };
  readonly legendPosition = LegendPosition.Below;

  constructor() {
    const query = computed(() => ({ from: this.from(), to: this.to(), group: this.group(), loc: this.scope.id() }));

    toObservable(query)
      .pipe(
        debounceTime(150),
        tap(() => this.loading.set(true)),
        switchMap(q => {
          const start = fromISODate(q.from);
          const end = fromISODate(q.to);
          if (!start || !end) return of(null);
          return forkJoin({
            months: this.stats.getMonthlyReport(start, end, q.group, q.loc).pipe(catchError(() => of([] as MonthStats[]))),
            users: this.stats.getUserReport(start, end, q.group, q.loc).pipe(catchError(() => of([] as UserStats[]))),
            chargers: this.stats.getChargerReport(start, end, q.group, q.loc).pipe(catchError(() => of([] as UserStats[]))),
          });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(r => {
        this.loading.set(false);
        if (!r) return;
        this.months.set(r.months ?? []);
        this.users.set(r.users ?? []);
        this.chargers.set(r.chargers ?? []);
      });

    // The previous year is a second round trip most visits never look at, so
    // it is fetched only while the comparison is on.
    const previousQuery = computed(() => (this.compare() ? query() : null));
    toObservable(previousQuery)
      .pipe(
        debounceTime(150),
        switchMap(q => {
          const start = q && fromISODate(q.from);
          const end = q && fromISODate(q.to);
          if (!q || !start || !end) return of([] as MonthStats[]);
          const range = previousYearRange({ start, end });
          return this.stats.getMonthlyReport(range.start, range.end, q.group, q.loc).pipe(catchError(() => of([] as MonthStats[])));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(rows => this.previousYear.set(rows ?? []));
  }

  setPreset(p: Preset | undefined): void {
    if (!p) return;
    const r = PRESETS[p]();
    this.from.set(toISODate(r.start));
    this.to.set(toISODate(r.end));
  }

  setGroup(g: string | undefined): void {
    if (g) this.group.set(g);
  }

  setView(v: ConsumptionView | undefined): void {
    if (v) this.view.set(v);
  }

  exportCsv(): void {
    const start = fromISODate(this.from());
    const end = fromISODate(this.to());
    if (!start || !end) return;
    this.exporting.set(true);
    this.stats
      .getExportReport(start, end, this.group(), this.scope.id())
      .pipe(
        map(rows => ({ ok: true as const, rows })),
        catchError(() => of({ ok: false as const })),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(r => {
        this.exporting.set(false);
        if (r.ok) this.download(r.rows ?? []);
      });
  }

  private download(rows: ExportData[]): void {
    const csv = ['date,hour,consumed_kwh', ...rows.map(r => `${r.date},${r.hour},${r.consumed}`)].join('\n');
    const group = this.t(this.stats.getGroups().find(g => g.id === this.group())?.name ?? this.group());
    const loc = this.scope.id() ? `_${this.scope.id()}` : '';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `export_${group}${loc}_${this.from()}_${this.to()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private monthLabel(m: MonthStats): string {
    const locale = this.lang() === 'es' ? 'es-ES' : 'en-GB';
    if (m.month < 1 || m.month > 12) return String(m.year);
    const name = new Intl.DateTimeFormat(locale, { month: 'short' }).format(new Date(2000, m.month - 1, 1));
    return `${name} ${m.year}`;
  }
}
