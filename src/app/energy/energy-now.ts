import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Badge, BadgeStatus, Icon, KwPipe, KwhPipe, PctPipe } from '../kit';
import { EnergyNow } from './types';

export type Flow = 'charge' | 'discharge' | 'import' | 'export' | null;

/** batteryFlow names the battery's direction: + discharge, − charge. */
export function batteryFlow(w: number | null): Flow {
  return w === null || w === 0 ? null : w > 0 ? 'discharge' : 'charge';
}

/** gridFlow names the grid's direction: + import, − export. */
export function gridFlow(w: number | null): Flow {
  return w === null || w === 0 ? null : w > 0 ? 'import' : 'export';
}

const FLOW_BADGE: Record<Exclude<Flow, null>, BadgeStatus> = {
  charge: 'charge',
  discharge: 'discharge',
  import: 'grid',
  export: 'grid',
};

/** freshness says whether the readings can be trusted as current. */
export function freshness(now: EnergyNow): { status: BadgeStatus; key: string } {
  if (!now.online) return { status: 'offline', key: 'energy.state.offline' };
  if (now.telemetry_stalled) return { status: 'fault', key: 'energy.state.stalled' };
  if (!now.fresh) return { status: 'warning', key: 'energy.state.stale' };
  return { status: 'ok', key: 'energy.state.live' };
}

/** abs keeps null as null, so a missing reading does not read as zero. */
function abs(v: number | null): number | null {
  return v === null ? null : Math.abs(v);
}

/** EnergyNowTiles shows a site's readings now: charge level, battery, PV, grid, load and charging. */
@Component({
  selector: 'app-energy-now',
  imports: [TranslatePipe, Badge, Icon, KwPipe, KwhPipe, PctPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './energy-now.html',
  styleUrl: './energy-now.css',
  // Readings that are not current stay visible but dimmed; the page's badge says why.
  host: { '[class.stale]': '!now().fresh' },
})
export class EnergyNowTiles {
  readonly now = input.required<EnergyNow>();

  protected readonly view = computed(() => {
    const n = this.now();
    // Unknown for any battery makes the total unknown, not smaller.
    const dischargeable = n.batteries.map((b) => b.dischargeable_wh);
    const complete = dischargeable.length > 0 && dischargeable.every((v) => v !== null);
    const bFlow = batteryFlow(n.battery_w);
    const gFlow = gridFlow(n.grid_import_w);
    return {
      soc: n.soc,
      dischargeableWh: complete ? dischargeable.reduce<number>((s, v) => s + (v ?? 0), 0) : null,
      batteryW: abs(n.battery_w),
      batteryFlow: bFlow,
      batteryBadge: bFlow ? FLOW_BADGE[bFlow] : null,
      pvW: n.pv_w,
      gridW: abs(n.grid_import_w),
      gridFlow: gFlow,
      gridBadge: gFlow ? FLOW_BADGE[gFlow] : null,
      loadW: n.load_w,
      chargers: n.chargers,
    };
  });
}
