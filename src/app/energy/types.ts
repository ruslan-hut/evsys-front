// Energy of the sites as evsys-back serves it from gok-cs (entity/energy.go).
// Powers in W: battery_w + discharge / − charge, grid_import_w + import /
// − export. Energy in Wh, SoC in %, times RFC 3339 UTC. null = no data.

export interface EnergySiteRef {
  agent_id: string;
  name: string;
  location_ids: string[];
  timezone: string;
}

export interface EnergySite {
  agent_id: string;
  name: string;
  timezone: string;
  online: boolean;
  telemetry_stalled: boolean;
  last_seen: string | null;
  locations: { id: string; name: string }[];
  batteries: { name: string; driver: string; enabled: boolean; capacity_wh: number | null }[];
}

export interface EnergyReadings {
  soc: number | null;
  battery_w: number | null;
  pv_w: number | null;
  grid_import_w: number | null;
  load_w: number | null;
}

export interface EnergyBatteryNow extends EnergyReadings {
  battery: string;
  dischargeable_wh: number | null;
  mode?: string;
  status?: string;
  measured_at: string | null;
  fresh: boolean;
}

export interface EnergyAlarm {
  kind: string;
  battery?: string;
  detail?: string;
  started_at: string;
  ended_at: string | null;
  active: boolean;
}

export interface EnergyNow extends EnergyReadings {
  site: EnergySiteRef;
  online: boolean;
  telemetry_stalled: boolean;
  fresh: boolean;
  measured_at: string | null;
  server_time: string;
  /** null for a site that serves no EVSys location. */
  chargers: { sessions: number; power_w: number } | null;
  batteries: EnergyBatteryNow[];
  alarms: EnergyAlarm[];
}

export interface EnergyPoint {
  start: string;
  end: string;
  pv_w: number | null;
  load_w: number | null;
  battery_w: number | null;
  grid_import_w: number | null;
  soc_end: number | null;
  /** Share of the interval's minutes that had data, 0–1. */
  coverage: number;
  chargers_w?: number | null;
  chargers_wh?: number | null;
}

export interface EnergySeries {
  site: EnergySiteRef;
  bucket: string;
  from: string;
  to: string;
  points: EnergyPoint[];
  batteries: { battery: string; points: EnergyPoint[] }[];
}

export interface EnergyFigures {
  pv_wh: number;
  load_wh: number;
  import_wh: number;
  export_wh: number;
  charge_wh: number;
  discharge_wh: number;
  grid_charge_wh: number;
  soc_min?: number;
  soc_max?: number;
  soc_end?: number;
  minutes: number;
  expected_minutes: number;
  coverage: number;
}

export interface EnergyBalance {
  chargers_wh: number;
  from_pv_wh: number;
  from_battery_wh: number;
  from_grid_wh: number;
  unattributed_wh: number;
  pv_share: number | null;
  battery_share: number | null;
  grid_share: number | null;
}

export interface EnergySummary {
  site: EnergySiteRef;
  from: string;
  to: string;
  totals: EnergyFigures;
  batteries: ({ battery: string } & EnergyFigures)[];
  chargers: { energy_wh: number; sessions: number; sessions_energy_wh: number } | null;
  balance: EnergyBalance | null;
  balance_note?: string;
}
