import { RANGES, balanceBar } from './energy';
import { findSite } from './energy-api';
import { linePath, toSamples } from './energy-chart';
import { batteryFlow, freshness, gridFlow } from './energy-now';
import { EnergyNow, EnergyPoint, EnergySite } from './types';

const site = (agent_id: string, name: string, locations: string[] = []): EnergySite => ({
  agent_id,
  name,
  timezone: 'Europe/Madrid',
  online: true,
  telemetry_stalled: false,
  last_seen: null,
  locations: locations.map((id) => ({ id, name: id })),
  batteries: [],
});

const point = (hour: number, v: Partial<EnergyPoint> = {}): EnergyPoint => ({
  start: `2026-12-09T${String(hour).padStart(2, '0')}:00:00Z`,
  end: `2026-12-09T${String(hour + 1).padStart(2, '0')}:00:00Z`,
  pv_w: 1000,
  load_w: 2000,
  battery_w: -500,
  grid_import_w: 1500,
  soc_end: 50,
  coverage: 1,
  ...v,
});

const now = (v: Partial<EnergyNow> = {}): EnergyNow => ({
  site: { agent_id: 'a', name: 'ELP', location_ids: [], timezone: 'Europe/Madrid' },
  online: true,
  telemetry_stalled: false,
  fresh: true,
  measured_at: null,
  server_time: '2026-12-09T12:00:00Z',
  soc: null,
  battery_w: null,
  pv_w: null,
  grid_import_w: null,
  load_w: null,
  chargers: null,
  batteries: [],
  alarms: [],
  ...v,
});

describe('findSite', () => {
  const sites = [site('agent-1', 'ELP', ['loc-elp']), site('agent-2', 'Merce 5')];

  it('finds a site by the location it serves, its agent id or its name', () => {
    expect(findSite(sites, 'loc-elp')?.agent_id).toBe('agent-1');
    expect(findSite(sites, 'agent-2')?.name).toBe('Merce 5');
    expect(findSite(sites, 'Merce 5')?.agent_id).toBe('agent-2');
  });

  it('finds nothing for an unknown key or none', () => {
    expect(findSite(sites, 'loc-other')).toBeNull();
    expect(findSite(sites, '')).toBeNull();
  });
});

describe('RANGES', () => {
  it('stays under the backend limit of 5000 intervals', () => {
    const step = { '15m': 15 * 60_000, '1h': 3_600_000, '1d': 86_400_000 } as Record<string, number>;
    for (const r of Object.values(RANGES)) {
      expect(r.span / step[r.bucket]).toBeLessThanOrEqual(5000);
    }
  });
});

describe('balanceBar', () => {
  it('splits the charging by source', () => {
    const parts = balanceBar({
      chargers_wh: 10000,
      from_pv_wh: 5000,
      from_battery_wh: 2000,
      from_grid_wh: 3000,
      unattributed_wh: 0,
      pv_share: 0.5,
      battery_share: 0.2,
      grid_share: 0.3,
    });
    expect(parts?.map((p) => [p.kind, p.share])).toEqual([['pv', 0.5], ['battery', 0.2], ['grid', 0.3]]);
  });

  it('is null when nothing was attributed', () => {
    expect(balanceBar(null)).toBeNull();
    expect(
      balanceBar({
        chargers_wh: 1000, from_pv_wh: 0, from_battery_wh: 0, from_grid_wh: 0, unattributed_wh: 1000,
        pv_share: null, battery_share: null, grid_share: null,
      }),
    ).toBeNull();
  });
});

describe('chart paths', () => {
  const x = (t: number) => t / 3_600_000;
  const y = (v: number) => v;

  it('breaks the line at an interval without data instead of drawing zero', () => {
    const samples = toSamples([point(1), point(2, { coverage: 0, pv_w: 0 }), point(3)]);
    const d = linePath(samples, x, y, (s) => s.p.pv_w);
    expect(d.match(/M/g)?.length).toBe(2);
    expect(d).not.toContain(' 0 ');
  });

  it('breaks the line at a missing value', () => {
    const samples = toSamples([point(1), point(2, { soc_end: null }), point(3)]);
    expect(linePath(samples, x, y, (s) => s.p.soc_end).match(/M/g)?.length).toBe(2);
  });

  it('breaks the line where intervals are missing from the series', () => {
    const samples = toSamples([point(1), point(2), point(5), point(6)]);
    expect(linePath(samples, x, y, (s) => s.p.pv_w).match(/M/g)?.length).toBe(2);
  });

  it('draws a lone interval between gaps as a stub across it', () => {
    const samples = toSamples([point(1), point(2, { coverage: 0 }), point(3), point(4, { coverage: 0 })]);
    const d = linePath(samples, x, y, (s) => s.p.pv_w);
    const base = Date.parse('2026-12-09T00:00:00Z') / 3_600_000;
    const at = (h: number) => (base + h).toFixed(2);
    expect(d).toBe(`M${at(1)} 1000.00 L${at(2)} 1000.00 M${at(3)} 1000.00 L${at(4)} 1000.00`);
  });

  it('places an interval at its middle and sorts by time', () => {
    const samples = toSamples([point(3), point(1)]);
    expect(samples.map((s) => new Date(s.t).toISOString())).toEqual(['2026-12-09T01:30:00.000Z', '2026-12-09T03:30:00.000Z']);
  });
});

describe('flows and freshness', () => {
  it('reads the battery sign as + discharge, − charge', () => {
    expect(batteryFlow(1200)).toBe('discharge');
    expect(batteryFlow(-1200)).toBe('charge');
    expect(batteryFlow(0)).toBeNull();
    expect(batteryFlow(null)).toBeNull();
  });

  it('reads the grid sign as + import, − export', () => {
    expect(gridFlow(800)).toBe('import');
    expect(gridFlow(-800)).toBe('export');
    expect(gridFlow(null)).toBeNull();
  });

  it('marks readings that cannot be trusted as current', () => {
    expect(freshness(now()).status).toBe('ok');
    expect(freshness(now({ fresh: false })).status).toBe('warning');
    expect(freshness(now({ telemetry_stalled: true })).status).toBe('fault');
    expect(freshness(now({ online: false, telemetry_stalled: true })).status).toBe('offline');
  });
});
