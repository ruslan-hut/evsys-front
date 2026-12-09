/** Who may see a menu entry. */
export type NavAccess = 'all' | 'staff' | 'admin';

/** NavEntry is one page in the side menu and in the command palette. */
export interface NavEntry {
  id: string;
  /** i18n key of the label. */
  labelKey: string;
  icon: string;
  route: string;
  access: NavAccess;
  /** Key after `g` that opens the page. */
  goto?: string;
  /** Extra words the palette matches but does not show. */
  keywords?: string;
}

/** NavSection groups entries under a heading; a section without one is top-level. */
export interface NavSection {
  id: string;
  labelKey?: string;
  entries: NavEntry[];
}

export const NAV: readonly NavSection[] = [
  {
    id: 'main',
    entries: [
      { id: 'overview', labelKey: 'nav.overview', icon: 'space_dashboard', route: '/overview', access: 'staff', goto: 'o', keywords: 'dashboard live load sessions online errors' },
      { id: 'stations', labelKey: 'nav.stations', icon: 'ev_station', route: '/stations', access: 'staff', goto: 'p', keywords: 'chargers points' },
      { id: 'energy', labelKey: 'nav.energy', icon: 'solar_power', route: '/energy', access: 'staff', goto: 'e', keywords: 'battery batteries pv solar grid soc gok' },
    ],
  },
  {
    id: 'sessions',
    labelKey: 'nav.groups.sessions',
    entries: [
      { id: 'transactions', labelKey: 'nav.transactions', icon: 'receipt_long', route: '/transactions', access: 'staff', goto: 't', keywords: 'sessions charges' },
      { id: 'retries', labelKey: 'nav.paymentRetries', icon: 'autorenew', route: '/payment-retries', access: 'staff' },
    ],
  },
  {
    id: 'analytics',
    labelKey: 'nav.groups.analytics',
    entries: [
      { id: 'consumption', labelKey: 'nav.consumption', icon: 'bar_chart', route: '/analytics/consumption', access: 'staff', goto: 'd', keywords: 'statistic dashboard export csv energy' },
      { id: 'availability', labelKey: 'nav.availability', icon: 'monitor_heart', route: '/analytics/availability', access: 'staff', goto: 'r', keywords: 'uptime status online offline' },
      { id: 'power', labelKey: 'nav.power', icon: 'bolt', route: '/analytics/power', access: 'staff' },
      { id: 'smart', labelKey: 'nav.smartCharging', icon: 'tune', route: '/analytics/smart-charging', access: 'staff' },
      { id: 'siteLoad', labelKey: 'nav.siteLoad', icon: 'electric_meter', route: '/analytics/site-load', access: 'staff', keywords: 'concurrency simultaneous peak load site' },
      { id: 'ai', labelKey: 'nav.aiAnalysis', icon: 'star_shine', route: '/analytics/ai', access: 'admin', keywords: 'ai openai weekly report analysis' },
    ],
  },
  {
    id: 'clients',
    labelKey: 'nav.groups.clients',
    entries: [
      { id: 'users', labelKey: 'nav.users', icon: 'group', route: '/users', access: 'staff', goto: 'u' },
      { id: 'tags', labelKey: 'nav.rfid', icon: 'nfc', route: '/user-tags', access: 'staff', keywords: 'rfid cards tags' },
    ],
  },
  {
    id: 'settings',
    labelKey: 'nav.groups.settings',
    entries: [
      { id: 'mail', labelKey: 'nav.mailReports', icon: 'mail', route: '/mail-subscriptions', access: 'staff' },
      { id: 'webhooks', labelKey: 'nav.webhooks', icon: 'webhook', route: '/webhooks', access: 'staff' },
      { id: 'tariff', labelKey: 'nav.roamingTariff', icon: 'euro', route: '/roaming-tariff', access: 'staff', keywords: 'price ocpi' },
    ],
  },
  {
    id: 'logs',
    labelKey: 'nav.groups.logs',
    entries: [
      { id: 'syslog', labelKey: 'nav.ocppLog', icon: 'terminal', route: '/log/system', access: 'staff', goto: 'l', keywords: 'system ocpp' },
      { id: 'backlog', labelKey: 'nav.backendLog', icon: 'dns', route: '/log/backend', access: 'staff', keywords: 'backend server' },
      { id: 'paylog', labelKey: 'nav.paymentLog', icon: 'account_balance_wallet', route: '/log/pay', access: 'staff', keywords: 'payments redsys' },
    ],
  },
];

/** canSee answers whether a user with these roles may open an entry. */
export function canSee(access: NavAccess, staff: boolean, admin: boolean): boolean {
  return access === 'all' || (access === 'staff' && staff) || (access === 'admin' && admin);
}

/** Second key of a `g` sequence -> route. */
export const GOTO_KEYS: Readonly<Record<string, string>> = Object.fromEntries(
  NAV.flatMap((s) => s.entries)
    .filter((e) => e.goto)
    .map((e) => [e.goto as string, e.route]),
);
