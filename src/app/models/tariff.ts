/** RoamingTariff is a price charged to roaming partners, from GET /roaming/tariffs. */
export interface RoamingTariff {
  id: string;
  currency: string;
  /** In units of `currency` (0.405 is 40.5 cents), without VAT. */
  price_per_kwh: number;
  last_updated: string | null;
}
