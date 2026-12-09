export interface TransactionFilter {
  from?: Date;
  to?: Date;
  username?: string;
  id_tag?: string;
  charge_point_id?: string;
  location_id?: string;
  with_error?: boolean;
}
