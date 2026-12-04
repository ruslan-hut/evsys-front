/**
 * The operator overview, as returned by GET /report/dashboard. Power is in
 * watts and energy in watt-hours, like the rest of the API.
 */
export interface Dashboard {
  location_id?: string;
  from: string;
  to: string;
  generated_at: string;

  /** Enabled charge points only. */
  charge_points: { total: number; online: number; offline: number };
  /** Connectors of online enabled charge points, by reported status. */
  connectors: { total: number; available: number; occupied: number; faulted: number; unavailable: number };

  active_sessions: number;
  /** Sum of the power the active sessions last reported. */
  power_w: number;

  /** Sessions finished within [from, to] and the energy they delivered. */
  transactions: number;
  energy_wh: number;

  /** Connector error records within [from, to]. */
  errors: number;
  /** Offline enabled charge points plus faulted connectors, now. */
  problems: number;

  /**
   * Site load from load_from in buckets of load_bucket_minutes; idle buckets
   * are absent. Without bucket_minutes in the request: the last 12 hours.
   */
  load: LoadPoint[];
  load_from: string;
  load_bucket_minutes: number;
}

export interface LoadPoint {
  time: string;
  /** Mean draw over the bucket. */
  power_w: number;
  /** Highest minute in the bucket. */
  max_power_w: number;
}
