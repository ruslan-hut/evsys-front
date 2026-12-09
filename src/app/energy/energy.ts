import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, distinctUntilChanged, exhaustMap, filter, forkJoin, map, of, switchMap, timer } from 'rxjs';

import { serverMessage } from '../helpers/error.interceptor';
import { LocationScope } from '../shell/location-scope';
import { Badge, Cell, Empty, Icon, KwPipe, KwhPipe, PageHeader, PctPipe, Segmented, SegmentOption, Table, TableColumn, Time } from '../kit';
import { EnergyApi, REFRESH_SECONDS, findSite, gokDeviceUrl } from './energy-api';
import { EnergyChart } from './energy-chart';
import { EnergyNowTiles, batteryFlow, freshness } from './energy-now';
import { EnergyNow, EnergySeries, EnergySite, EnergySummary } from './types';

export type EnergyRange = '24h' | '7d' | '30d';

const HOUR = 3_600_000;

/** RANGES keep every series well under the backend's 5000 intervals. */
export const RANGES: Record<EnergyRange, { span: number; bucket: string }> = {
  '24h': { span: 24 * HOUR, bucket: '15m' },
  '7d': { span: 7 * 24 * HOUR, bucket: '1h' },
  '30d': { span: 30 * 24 * HOUR, bucket: '1d' },
};

/** shares turns the balance into bar segments; null when nothing was attributed. */
export function balanceBar(b: EnergySummary['balance']): { kind: 'pv' | 'battery' | 'grid'; share: number; wh: number }[] | null {
  if (!b || b.pv_share === null || b.battery_share === null || b.grid_share === null) return null;
  return [
    { kind: 'pv' as const, share: b.pv_share, wh: b.from_pv_wh },
    { kind: 'battery' as const, share: b.battery_share, wh: b.from_battery_wh },
    { kind: 'grid' as const, share: b.grid_share, wh: b.from_grid_wh },
  ];
}

/**
 * Energy of the selected object: batteries, PV, grid and site load as gok-cs
 * measures them, next to the charging sessions of its stations. Read only;
 * the batteries are run from gok-pi. With no object selected it lists the
 * sites that have energy data; ?site= reaches a site that serves no location.
 */
@Component({
  selector: 'app-energy',
  templateUrl: './energy.html',
  styleUrl: './energy.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButton,
    MatProgressBar,
    TranslatePipe,
    PageHeader,
    Segmented,
    Table,
    Cell,
    Badge,
    Icon,
    Empty,
    Time,
    KwPipe,
    KwhPipe,
    PctPipe,
    EnergyChart,
    EnergyNowTiles,
  ],
})
export class EnergyPage {
  private readonly api = inject(EnergyApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly scope = inject(LocationScope);

  private readonly siteParam = toSignal(this.route.queryParamMap.pipe(map((m) => m.get('site') ?? '')), {
    initialValue: '',
  });

  readonly sites = signal<EnergySite[] | null>(null);
  readonly sitesFailed = signal('');
  /**
   * What the page is about: the switcher's object, else ?site= for a site
   * that serves no location. The two are never left in the URL together.
   */
  readonly key = computed(() => this.scope.id() || this.siteParam());
  readonly site = computed(() => findSite(this.sites() ?? [], this.key()));

  readonly range = signal<EnergyRange>('24h');
  readonly now = signal<EnergyNow | null>(null);
  readonly nowFailed = signal<string | null>(null);
  readonly series = signal<EnergySeries | null>(null);
  readonly summary = signal<EnergySummary | null>(null);
  readonly periodFailed = signal<string | null>(null);
  readonly periodLoading = signal(false);
  readonly window = signal({ from: 0, to: 0 });

  private readonly labels = toSignal(
    this.translate.stream([
      'energy.ranges.24h',
      'energy.ranges.7d',
      'energy.ranges.30d',
      'energy.columns.battery',
      'energy.columns.soc',
      'energy.columns.power',
      'energy.columns.mode',
      'energy.columns.measured',
    ]),
    { initialValue: {} as Record<string, string> },
  );
  private t(key: string): string {
    return this.labels()[key] ?? key;
  }

  readonly rangeOptions = computed<SegmentOption<EnergyRange>[]>(() =>
    (Object.keys(RANGES) as EnergyRange[]).map((r) => ({ value: r, label: this.t('energy.ranges.' + r) })),
  );

  readonly batteryColumns = computed<TableColumn[]>(() => [
    { key: 'battery', label: this.t('energy.columns.battery') },
    { key: 'soc', label: this.t('energy.columns.soc'), unit: '%', numeric: true },
    { key: 'power', label: this.t('energy.columns.power'), unit: 'kW', numeric: true },
    { key: 'mode', label: this.t('energy.columns.mode') },
    { key: 'measured', label: this.t('energy.columns.measured') },
  ]);

  readonly state = computed(() => {
    const n = this.now();
    return n ? freshness(n) : null;
  });
  readonly alarms = computed(() =>
    [...(this.now()?.alarms ?? [])].sort((a, b) => Number(b.active) - Number(a.active) || b.started_at.localeCompare(a.started_at)),
  );
  readonly gokUrl = computed(() => {
    const s = this.site();
    return s ? gokDeviceUrl(s.agent_id) : '';
  });
  readonly hasChargers = computed(() => (this.site()?.locations.length ?? 0) > 0);
  readonly totals = computed(() => {
    const s = this.summary();
    return s && s.totals.coverage > 0 ? s.totals : null;
  });
  readonly balance = computed(() => balanceBar(this.summary()?.balance ?? null));
  protected readonly batteryFlow = batteryFlow;

  constructor() {
    this.api
      .sites()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.sites.set([...(list ?? [])].sort((a, b) => a.name.localeCompare(b.name))),
        error: (err) => {
          this.sites.set([]);
          this.sitesFailed.set(serverMessage(err) || ' ');
        },
      });

    const agent = computed(() => this.site()?.agent_id ?? '');

    // A switcher pick on /energy?site=… means the switcher's object: drop
    // ?site= once both are in the URL, after the switcher's own navigation.
    this.route.queryParamMap
      .pipe(
        map((m) => !!m.get('loc') && !!m.get('site')),
        distinctUntilChanged(),
        filter(Boolean),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() =>
        this.router.navigate([], { queryParams: { site: null }, queryParamsHandling: 'merge', replaceUrl: true }),
      );

    toObservable(agent)
      .pipe(
        switchMap((id) => {
          this.now.set(null);
          this.nowFailed.set(null);
          if (!id) return of(null);
          // exhaustMap: a slow answer is waited for, not cancelled by the next tick.
          return timer(0, REFRESH_SECONDS * 1000).pipe(
            exhaustMap(() =>
              this.api.now(id).pipe(
                map((n) => ({ ok: true as const, n })),
                catchError((err) => of({ ok: false as const, msg: serverMessage(err) })),
              ),
            ),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((r) => {
        if (!r) return;
        if (r.ok) {
          this.now.set(r.n);
          this.nowFailed.set(null);
        } else {
          // A failed refresh must not leave old readings looking current.
          this.now.set(null);
          this.nowFailed.set(r.msg);
        }
      });

    let shownFor = '';
    toObservable(computed(() => ({ id: agent(), range: this.range() })))
      .pipe(
        switchMap(({ id, range }) => {
          // Another site clears the figures; another range keeps them until
          // the new ones arrive, so the page does not jump.
          if (id !== shownFor) {
            this.series.set(null);
            this.summary.set(null);
            shownFor = id;
          }
          this.periodFailed.set(null);
          if (!id) return of(null);
          const to = new Date();
          const from = new Date(to.getTime() - RANGES[range].span);
          this.periodLoading.set(true);
          return forkJoin({
            series: this.api.series(id, from, to, RANGES[range].bucket),
            summary: this.api.summary(id, from, to),
          }).pipe(
            map((r) => ({ ok: true as const, ...r, window: { from: from.getTime(), to: to.getTime() } })),
            catchError((err) => of({ ok: false as const, msg: serverMessage(err) })),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((r) => {
        this.periodLoading.set(false);
        if (!r) return;
        if (r.ok) {
          this.window.set(r.window);
          this.series.set(r.series);
          this.summary.set(r.summary);
        } else {
          this.series.set(null);
          this.summary.set(null);
          this.periodFailed.set(r.msg);
        }
      });
  }

  setRange(r: EnergyRange | undefined): void {
    if (r) this.range.set(r);
  }

  /** open shows a site: through the location switcher when it serves one, else by ?site=. */
  open(site: EnergySite): void {
    if (site.locations.length) {
      this.scope.set(site.locations[0].id);
    } else {
      this.router.navigate([], { queryParams: { site: site.agent_id }, queryParamsHandling: 'merge' });
    }
  }

  /** showAll goes back to the list of sites. */
  showAll(): void {
    if (this.scope.id()) {
      this.scope.set('');
    } else {
      this.router.navigate([], { queryParams: { site: null }, queryParamsHandling: 'merge' });
    }
  }
}
