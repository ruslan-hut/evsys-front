import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { GK_LOCALE, fmtDate, fmtKw, fmtPct } from '../kit';
import { EnergyPoint } from './types';

/**
 * EnergyChart plots a site's intervals on one time axis, as two stacked panels
 * after gok-pi's history chart: charge level on top, powers below. Battery
 * power splits at the zero line, discharge above and charge below; PV, site
 * load, grid import (export below zero) and the charging sessions are lines.
 * An interval without data breaks the lines instead of drawing zero, and the
 * coverage strip shows how much of each interval had data.
 */

const WIDE_WIDTH = 1000;
const NARROW_WIDTH = 520;
const NARROW_BREAKPOINT = 560;
const PAD = { top: 16, right: 16, bottom: 20, left: 50 };
const SOC_H = { wide: 110, narrow: 80 };
const POWER_H = { wide: 240, narrow: 140 };
const PANEL_GAP = 30;
const COVERAGE_H = 5;

type Key = 'pv_w' | 'load_w' | 'grid_import_w' | 'chargers_w';

interface Sample {
  p: EnergyPoint;
  t: number;
  start: number;
  end: number;
}

let nextId = 0;

@Component({
  selector: 'app-energy-chart',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './energy-chart.html',
  styleUrl: './energy-chart.css',
})
export class EnergyChart {
  readonly points = input.required<readonly EnergyPoint[]>();
  /** Window bounds in ms, so missing data at the edges stays visible. */
  readonly from = input.required<number>();
  readonly to = input.required<number>();
  /** Whether the site serves an EVSys location, so a charging line exists. */
  readonly chargers = input(false);

  private readonly locale = inject(GK_LOCALE);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('box');
  private readonly width = signal(0);
  protected readonly hoverT = signal<number | null>(null);
  protected readonly uid = `ec${nextId++}`;
  protected readonly PAD = PAD;
  protected readonly COVERAGE_H = COVERAGE_H;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.host().nativeElement;
      this.width.set(el.clientWidth);
      const ro = new ResizeObserver((entries) => {
        for (const e of entries) this.width.set(e.contentRect.width);
      });
      ro.observe(el);
      destroyRef.onDestroy(() => ro.disconnect());
    });
  }

  protected readonly compact = computed(() => this.width() > 0 && this.width() < NARROW_BREAKPOINT);

  protected readonly g = computed(() => {
    const W = this.compact() ? NARROW_WIDTH : WIDE_WIDTH;
    const SOC = this.compact() ? SOC_H.narrow : SOC_H.wide;
    const POWER = this.compact() ? POWER_H.narrow : POWER_H.wide;
    const from = this.from();
    const to = this.to();
    const span = Math.max(to - from, 1);
    const chartW = W - PAD.left - PAD.right;
    const samples = toSamples(this.points());

    const x = (t: number) => PAD.left + ((clamp(t, from, to) - from) / span) * chartW;
    const socTop = PAD.top;
    const socY = (v: number) => socTop + SOC - (clamp(v, 0, 100) / 100) * SOC;
    const powerTop = socTop + SOC + PANEL_GAP;
    const peak = Math.max(
      1000,
      ...samples.flatMap((s) =>
        [s.p.pv_w, s.p.load_w, s.p.battery_w, s.p.grid_import_w, s.p.chargers_w].map((v) => Math.abs(v ?? 0)),
      ),
    );
    const scale = niceCeil(peak);
    const powerY = (v: number) => powerTop + POWER / 2 - (clamp(v, -scale, scale) / scale) * (POWER / 2);
    const zeroY = powerY(0);
    const coverageTop = powerTop + POWER + 12;
    const height = coverageTop + COVERAGE_H + PAD.bottom;

    const battery = (s: Sample) => s.p.battery_w;
    const line = (key: Key) => linePath(samples, x, powerY, (s) => s.p[key] ?? null);

    const l = this.locale();
    return {
      W,
      chartW,
      height,
      samples,
      x,
      socTop,
      socY,
      powerTop,
      powerBottom: powerTop + POWER,
      powerY,
      zeroY,
      coverageTop,
      socArea: areaPath(samples, x, socY, (s) => s.p.soc_end, socY(0)),
      socLine: linePath(samples, x, socY, (s) => s.p.soc_end),
      out: areaPath(samples, x, powerY, (s) => pos(battery(s)), zeroY),
      in: areaPath(samples, x, powerY, (s) => neg(battery(s)), zeroY),
      battery: linePath(samples, x, powerY, battery),
      pv: line('pv_w'),
      load: line('load_w'),
      grid: line('grid_import_w'),
      chargers: this.chargers() ? line('chargers_w') : '',
      coverage: samples
        .filter((s) => s.p.coverage > 0)
        .map((s) => ({ x: x(s.start), w: Math.max(x(s.end) - x(s.start), 1), o: 0.35 + 0.65 * s.p.coverage })),
      socTicks: [0, 50, 100].map((v) => ({ v, y: socY(v), label: v === 100 ? '100%' : String(v) })),
      powerTicks: [scale, -scale].map((v) => ({
        y: powerY(v) + (v > 0 ? 8 : -2),
        label: v > 0 ? fmtKw(l, v) : `−${fmtKw(l, -v).replace(' kW', '')}`,
      })),
      timeTicks: timeTicks(from, to, this.compact(), l),
    };
  });

  protected readonly readout = computed(() => {
    const t = this.hoverT();
    if (t === null) return null;
    const s = this.g().samples.find((x) => t >= x.start && t < x.end);
    if (!s) return null;
    const l = this.locale();
    const g = this.g();
    const p = s.p;
    const day = (s.end - s.start) >= 24 * 3_600_000;
    return {
      time: day
        ? fmtDate(l, s.start, 'date')
        : `${fmtDate(l, s.start, 'day-month')} ${fmtDate(l, s.start, 'time')}–${fmtDate(l, s.end, 'time')}`,
      noData: p.coverage === 0,
      soc: fmtPct(l, p.soc_end),
      pv: fmtKw(l, p.pv_w),
      load: fmtKw(l, p.load_w),
      battery: fmtKw(l, p.battery_w === null ? null : Math.abs(p.battery_w)),
      flow: p.battery_w === null ? null : p.battery_w > 0 ? 'discharge' : p.battery_w < 0 ? 'charge' : null,
      grid: fmtKw(l, p.grid_import_w === null ? null : Math.abs(p.grid_import_w)),
      gridFlow: p.grid_import_w === null ? null : p.grid_import_w > 0 ? 'import' : p.grid_import_w < 0 ? 'export' : null,
      chargers: this.chargers() ? fmtKw(l, p.chargers_w ?? null) : null,
      coverage: p.coverage > 0 && p.coverage < 0.95 ? fmtPct(l, p.coverage * 100) : null,
      x: g.x(s.t),
    };
  });

  protected move(e: MouseEvent): void {
    const svg = e.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    const g = this.g();
    const px = ((e.clientX - rect.left) / rect.width) * g.W;
    if (px < PAD.left || px > g.W - PAD.right) {
      this.hoverT.set(null);
      return;
    }
    this.hoverT.set(this.from() + ((px - PAD.left) / g.chartW) * Math.max(this.to() - this.from(), 1));
  }
}

/** toSamples places each interval at its middle; an interval without data keeps its slot but no values. */
export function toSamples(points: readonly EnergyPoint[]): Sample[] {
  return points
    .map((p) => {
      const start = new Date(p.start).getTime();
      const end = new Date(p.end).getTime();
      const empty = p.coverage === 0;
      const q: EnergyPoint = empty
        ? { ...p, pv_w: null, load_w: null, battery_w: null, grid_import_w: null, soc_end: null }
        : p;
      return { p: q, start, end, t: (start + end) / 2 };
    })
    .filter((s) => !Number.isNaN(s.start) && !Number.isNaN(s.end))
    .sort((a, b) => a.t - b.t);
}

/** GAP_TOLERANCE_MS absorbs rounding between one interval's end and the next one's start. */
const GAP_TOLERANCE_MS = 1000;

/**
 * segments splits the samples into runs of defined values. A run ends at a
 * null and where intervals are missing from the series, so a gap stays a gap
 * whether the backend sends it as an empty interval or leaves it out.
 */
export function segments(samples: readonly Sample[], v: (s: Sample) => number | null | undefined): Sample[][] {
  const runs: Sample[][] = [];
  let run: Sample[] = [];
  let prev: Sample | null = null;
  for (const s of samples) {
    const val = v(s);
    const missing = prev !== null && s.start - prev.end > GAP_TOLERANCE_MS;
    if (val === null || val === undefined || missing) {
      if (run.length) runs.push(run);
      run = [];
    }
    if (val !== null && val !== undefined) run.push(s);
    prev = s;
  }
  if (run.length) runs.push(run);
  return runs;
}

/**
 * linePath draws each run of defined values. A run of one interval becomes a
 * stub across that interval, so an island between gaps is still visible.
 */
export function linePath(
  samples: readonly Sample[],
  x: (t: number) => number,
  y: (v: number) => number,
  v: (s: Sample) => number | null | undefined,
): string {
  return segments(samples, v)
    .map((run) => {
      if (run.length === 1) {
        const s = run[0];
        const yy = y(v(s)!).toFixed(2);
        return `M${x(s.start).toFixed(2)} ${yy} L${x(s.end).toFixed(2)} ${yy}`;
      }
      return run.map((s, i) => `${i === 0 ? 'M' : 'L'}${x(s.t).toFixed(2)} ${y(v(s)!).toFixed(2)}`).join(' ');
    })
    .join(' ');
}

function areaPath(
  samples: readonly Sample[],
  x: (t: number) => number,
  y: (v: number) => number,
  v: (s: Sample) => number | null | undefined,
  base: number,
): string {
  const b = base.toFixed(2);
  return segments(samples, v)
    .map((run) => {
      const single = run.length === 1;
      const first = x(single ? run[0].start : run[0].t).toFixed(2);
      const last = x(single ? run[0].end : run[run.length - 1].t).toFixed(2);
      return `${linePath(run, x, y, v)} L${last} ${b} L${first} ${b} Z`;
    })
    .join(' ');
}

function pos(v: number | null): number | null {
  return v === null ? null : Math.max(v, 0);
}

function neg(v: number | null): number | null {
  return v === null ? null : Math.min(v, 0);
}

function timeTicks(from: number, to: number, compact: boolean, locale: string): { t: number; label: string }[] {
  const hours = (to - from) / 3_600_000;
  let stepH = hours <= 6 ? 1 : hours <= 30 ? 3 : hours <= 96 ? 12 : hours <= 240 ? 24 : 24 * 5;
  if (compact) stepH *= 2;
  const step = stepH * 3_600_000;
  const first = new Date(from);
  first.setMinutes(0, 0, 0);
  let t = first.getTime();
  while (t < from) t += 3_600_000;
  const unit = Math.min(stepH, 24);
  while (new Date(t).getHours() % unit !== 0 && t < to) t += 3_600_000;
  const ticks: { t: number; label: string }[] = [];
  for (; t <= to; t += step) {
    ticks.push({ t, label: stepH >= 24 ? fmtDate(locale, t, 'day-month') : fmtDate(locale, t, 'time') });
  }
  return ticks;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

/** niceCeil rounds the axis up in fine steps, so 2.2 kW does not jump to 5 kW. */
function niceCeil(v: number): number {
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const norm = v / mag;
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].find((s) => norm <= s) ?? 10;
  return step * mag;
}
