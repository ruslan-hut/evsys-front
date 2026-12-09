import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { MatIconButton } from '@angular/material/button';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, debounceTime, filter, fromEvent, of, startWith, switchMap, tap, timer } from 'rxjs';

import { StatsService } from '../../service/stats.service';
import { StationStatus } from '../../models/station-status';
import { StationUptime } from '../../models/station-uptime';
import { getCurrentMonth, getLast30Days, getLast7Days, getToday } from '../../helpers/date-ranges';
import { LocationScope } from '../../shell/location-scope';
import { PageHeader } from '../../kit/page-header';
import { Segmented, SegmentOption } from '../../kit/segmented';
import { DateRange as DateRangeField, fromISODate, toISODate } from '../../kit/date-range';
import { Cell, Table, TableColumn } from '../../kit/table';
import { Badge, BadgeStatus } from '../../kit/badge';
import { Icon } from '../../kit/icon';
import { NumPipe, PctPipe } from '../../kit/pipes';
import { NO_VALUE } from '../../kit/format';

type Preset = 'today' | 'week' | 'month30' | 'calendar';

const PRESETS: Record<Preset, () => { start: Date; end: Date }> = {
  today: getToday,
  week: getLast7Days,
  month30: getLast30Days,
  calendar: getCurrentMonth,
};

const STATUS_REFRESH_MS = 30_000;

/** AvailabilityRow joins a station's state now with its uptime over the period. */
export interface AvailabilityRow {
  id: string;
  online: boolean | null;
  since: string | null;
  durationSeconds: number | null;
  lastEvent: string;
  onlineSeconds: number | null;
  offlineSeconds: number | null;
  uptime: number | null;
}

/** joinAvailability lists every station either report knows, by id. */
export function joinAvailability(status: readonly StationStatus[], uptime: readonly StationUptime[]): AvailabilityRow[] {
  const rows = new Map<string, AvailabilityRow>();
  const row = (id: string): AvailabilityRow => {
    let r = rows.get(id);
    if (!r) {
      r = { id, online: null, since: null, durationSeconds: null, lastEvent: '', onlineSeconds: null, offlineSeconds: null, uptime: null };
      rows.set(id, r);
    }
    return r;
  };
  for (const s of status) {
    const r = row(s.charge_point_id);
    r.online = s.state === 'ONLINE';
    r.since = s.since || null;
    r.durationSeconds = s.duration_seconds;
    r.lastEvent = s.last_event_text ?? '';
  }
  for (const u of uptime) {
    const r = row(u.charge_point_id);
    r.onlineSeconds = u.online_seconds ?? u.online_minutes * 60;
    r.offlineSeconds = u.offline_seconds ?? u.offline_minutes * 60;
    r.uptime = u.uptime_percent;
  }
  return [...rows.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/** longDuration reads seconds as the two largest units: 45s, 12m, 5h 7m, 29d 18h. */
export function longDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return NO_VALUE;
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d}d ${h % 24}h` : `${d}d`;
}

/** uptimeStatus grades an uptime: 95 % and up is fine, under 80 % a fault. */
export function uptimeStatus(percent: number | null): BadgeStatus {
  if (percent === null) return 'offline';
  if (percent >= 95) return 'ok';
  if (percent >= 80) return 'warning';
  return 'fault';
}

/**
 * Availability: which stations are online now, for how long, and their uptime
 * over a period. Replaces the Station status and Uptime tabs. The current
 * state refreshes itself while the page is visible.
 */
@Component({
  selector: 'app-availability',
  templateUrl: './availability.html',
  styleUrl: './availability.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconButton,
    MatProgressBar,
    MatTooltip,
    TranslatePipe,
    PageHeader,
    Segmented,
    DateRangeField,
    Table,
    Cell,
    Badge,
    Icon,
    NumPipe,
    PctPipe,
  ],
})
export class Availability {
  private readonly stats = inject(StatsService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly scope = inject(LocationScope);

  readonly from = signal(toISODate(getLast30Days().start));
  readonly to = signal(toISODate(getLast30Days().end));

  readonly status = signal<StationStatus[]>([]);
  readonly uptime = signal<StationUptime[]>([]);
  readonly loadingStatus = signal(false);
  readonly loadingUptime = signal(false);
  private readonly refresh = signal(0);

  protected readonly duration = longDuration;

  private readonly labels = toSignal(
    this.translate.stream([
      'availability.presets.today',
      'availability.presets.week',
      'availability.presets.month30',
      'availability.presets.calendar',
      'availability.columns.station',
      'availability.columns.now',
      'availability.columns.for',
      'availability.columns.online',
      'availability.columns.offline',
      'availability.columns.uptime',
      'availability.columns.lastEvent',
    ]),
    { initialValue: {} as Record<string, string> },
  );
  private t(key: string): string {
    return this.labels()[key] ?? key;
  }

  readonly preset = computed<Preset | undefined>(() => {
    for (const [key, make] of Object.entries(PRESETS) as [Preset, () => { start: Date; end: Date }][]) {
      const r = make();
      if (toISODate(r.start) === this.from() && toISODate(r.end) === this.to()) return key;
    }
    return undefined;
  });
  readonly presetOptions = computed<SegmentOption<Preset>[]>(() =>
    (['today', 'week', 'month30', 'calendar'] as Preset[]).map(p => ({ value: p, label: this.t('availability.presets.' + p) })),
  );

  readonly columns = computed<TableColumn[]>(() => [
    { key: 'id', label: this.t('availability.columns.station') },
    { key: 'online', label: this.t('availability.columns.now') },
    { key: 'durationSeconds', label: this.t('availability.columns.for'), numeric: true },
    { key: 'onlineSeconds', label: this.t('availability.columns.online'), numeric: true, hideOnMobile: true },
    { key: 'offlineSeconds', label: this.t('availability.columns.offline'), numeric: true, hideOnMobile: true },
    { key: 'uptime', label: this.t('availability.columns.uptime'), numeric: true },
    { key: 'lastEvent', label: this.t('availability.columns.lastEvent'), hideOnMobile: true },
  ]);

  readonly rows = computed(() => joinAvailability(this.status(), this.uptime()));
  readonly onlineNow = computed(() => this.status().filter(s => s.state === 'ONLINE').length);
  readonly offlineNow = computed(() => this.status().length - this.onlineNow());
  readonly averageUptime = computed(() => {
    const u = this.uptime();
    return u.length ? u.reduce((s, x) => s + x.uptime_percent, 0) / u.length : null;
  });
  protected readonly uptimeStatus = uptimeStatus;
  protected readonly track = (r: AvailabilityRow) => r.id;

  constructor() {
    // The current state: on load, on location change, on demand, every 30 s
    // while the tab is visible, and at once when it becomes visible again.
    const visible = fromEvent(document, 'visibilitychange').pipe(
      startWith(null),
      filter(() => !document.hidden),
    );
    const statusQuery = computed(() => ({ loc: this.scope.id(), refresh: this.refresh() }));
    toObservable(statusQuery)
      .pipe(
        switchMap(q =>
          visible.pipe(
            switchMap(() => timer(0, STATUS_REFRESH_MS)),
            filter(() => !document.hidden),
            tap(() => this.loadingStatus.set(true)),
            switchMap(() => this.stats.getStatusReport(undefined, q.loc).pipe(catchError(() => of(null)))),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(rows => {
        this.loadingStatus.set(false);
        if (rows) this.status.set(rows);
      });

    const uptimeQuery = computed(() => ({ from: this.from(), to: this.to(), loc: this.scope.id(), refresh: this.refresh() }));
    toObservable(uptimeQuery)
      .pipe(
        debounceTime(150),
        tap(() => this.loadingUptime.set(true)),
        switchMap(q => {
          const start = fromISODate(q.from);
          const end = fromISODate(q.to);
          if (!start || !end) return of(null);
          return this.stats.getUptimeReport(start, end, undefined, q.loc).pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(rows => {
        this.loadingUptime.set(false);
        if (rows) this.uptime.set(rows);
      });
  }

  setPreset(p: Preset | undefined): void {
    if (!p) return;
    const r = PRESETS[p]();
    this.from.set(toISODate(r.start));
    this.to.set(toISODate(r.end));
  }

  reload(): void {
    this.refresh.update(n => n + 1);
  }

  open(row: AvailabilityRow): void {
    this.router.navigate(['/points-info', { id: row.id }]);
  }
}
