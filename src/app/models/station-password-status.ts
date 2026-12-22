/** Whether a charge point has a password; the password itself is never returned. */
export interface StationPasswordStatus {
  charge_point_id: string;
  is_set: boolean;
  updated_at?: string;
}
