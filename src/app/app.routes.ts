import { Routes } from '@angular/router';
import { adminGuard, authGuard } from "./helpers/auth.guard";
import { homeRedirectGuard } from "./helpers/home-redirect.guard";
import { SCOPED } from './shell/location-scope';

/** Old /reports?tab= values -> the analytics page that replaced the tab. */
const REPORT_TABS: Record<string, string> = {
  status: '/analytics/availability',
  uptime: '/analytics/availability',
  power: '/analytics/power',
  smart: '/analytics/smart-charging',
  concurrency: '/analytics/site-load',
};

export const routes: Routes = [
  {
    path: 'log/system',
    loadComponent: () => import('./components/logs/logger/logger.component').then(m => m.LoggerComponent),
    canActivate: [authGuard],
    data: SCOPED
  },
  {
    path: 'log/backend',
    loadComponent: () => import('./components/logs/server-log/server-log').then(m => m.ServerLog),
    data: { log: 'back' },
    canActivate: [authGuard]
  },
  {
    path: 'log/pay',
    loadComponent: () => import('./components/logs/server-log/server-log').then(m => m.ServerLog),
    data: { log: 'pay' },
    canActivate: [authGuard]
  },
  {
    path: 'users',
    loadComponent: () => import('./components/user/users/users.component').then(m => m.UsersComponent),
    canActivate: [authGuard]
  },
  {
    path: 'users/add',
    loadComponent: () => import('./components/user/user-edit/user-edit.component').then(m => m.UserEditComponent),
    canActivate: [authGuard]
  },
  {
    path: 'users/info/:username',
    loadComponent: () => import('./components/user/user-info/user-info.component').then(m => m.UserInfoComponent),
    canActivate: [authGuard]
  },
  {
    path: 'users/edit/:username',
    loadComponent: () => import('./components/user/user-edit/user-edit.component').then(m => m.UserEditComponent),
    canActivate: [authGuard]
  },
  {
    path: 'user-tags',
    loadComponent: () => import('./components/user-tag/user-tags/user-tags.component').then(m => m.UserTagsComponent),
    canActivate: [authGuard]
  },
  {
    path: 'user-tags/add',
    loadComponent: () => import('./components/user-tag/user-tag-edit/user-tag-edit.component').then(m => m.UserTagEditComponent),
    canActivate: [authGuard]
  },
  {
    path: 'user-tags/edit/:idTag',
    loadComponent: () => import('./components/user-tag/user-tag-edit/user-tag-edit.component').then(m => m.UserTagEditComponent),
    canActivate: [authGuard]
  },
  {
    path: 'transactions',
    loadComponent: () => import('./components/transactions/transactions-list/transactions-list.component').then(m => m.TransactionsListComponent),
    canActivate: [authGuard],
    data: SCOPED
  },
  {
    path: 'transactions/:id',
    loadComponent: () => import('./components/transactions/transaction-detail/transaction-detail.component').then(m => m.TransactionDetailComponent),
    canActivate: [authGuard]
  },
  {
    path: 'stations',
    loadComponent: () => import('./components/chargepoint-list/chargepoint-list.component').then(m => m.ChargepointListComponent),
    data: SCOPED
  },
  {
    path: 'stations/:id',
    loadComponent: () => import('./stations/station').then(m => m.Station),
    canActivate: [authGuard],
    children: [
      { path: '', loadComponent: () => import('./stations/station-summary').then(m => m.StationSummary) },
      { path: 'connectors', loadComponent: () => import('./stations/station-connectors').then(m => m.StationConnectors) },
      { path: 'config', loadComponent: () => import('./components/chargepoint-config/chargepoint-config.component').then(m => m.ChargepointConfigComponent) },
      { path: 'profiles', loadComponent: () => import('./stations/station-profiles').then(m => m.StationProfiles) },
      { path: 'sessions', loadComponent: () => import('./stations/station-sessions').then(m => m.StationSessions) },
      { path: 'log', loadComponent: () => import('./stations/station-log').then(m => m.StationLog) },
    ]
  },
  { path: 'points', redirectTo: '/stations' },
  {
    path: 'privacy/:lang',
    loadComponent: () => import('./components/pages/privacy-policy/privacy-policy.component').then(m => m.PrivacyPolicyComponent)
  },
  {
    path: 'privacy',
    loadComponent: () => import('./components/pages/privacy-policy/privacy-policy.component').then(m => m.PrivacyPolicyComponent)
  },
  {
    path: 'terms/:lang',
    loadComponent: () => import('./components/pages/terms/terms.component').then(m => m.TermsComponent)
  },
  {
    path: 'terms',
    loadComponent: () => import('./components/pages/terms/terms.component').then(m => m.TermsComponent)
  },
  {
    path: 'company-info/:lang',
    loadComponent: () => import('./components/pages/company-info/company-info.component').then(m => m.CompanyInfoComponent)
  },
  {
    path: 'account/login',
    loadComponent: () => import('./components/user/login/login.component').then(m => m.LoginComponent)
  },
  {
    // consent page of the MCP OAuth flow; it handles signing in itself, since
    // it is usually opened cold and authGuard would reject it before the
    // session is restored
    path: 'oauth/authorize',
    loadComponent: () => import('./components/oauth-consent/oauth-consent.component').then(m => m.OAuthConsentComponent)
  },
  {
    path: 'account/register',
    loadComponent: () => import('./components/user/register/register.component').then(m => m.RegisterComponent)
  },
  {
    path: '',
    pathMatch: 'full',
    canActivate: [homeRedirectGuard],
    // This component won't render - guard always redirects
    loadComponent: () => import('./components/chargepoint-list/chargepoint-list.component').then(m => m.ChargepointListComponent)
  },
  { path: 'points-config', redirectTo: ({ url }) => `/stations/${url[0]?.parameters['id'] ?? ''}/config` },
  {
    path: 'points-form',
    loadComponent: () => import('./components/chargepoint-form/chargepoint-form.component').then(m => m.ChargepointFormComponent),
    canActivate: [authGuard]
  },
  { path: 'points-info', redirectTo: ({ url }) => `/stations/${url[0]?.parameters['id'] ?? ''}` },
  {
    path: 'promo',
    loadComponent: () => import('./components/promo-list/promo-list.component').then(m => m.PromoListComponent)
  },
  {
    path: 'promo-point',
    loadComponent: () => import('./components/promo/promo.component').then(m => m.PromoComponent)
  },
  {
    path: 'user-profile',
    loadComponent: () => import('./components/user-profile/user-profile.component').then(m => m.UserProfileComponent)
  },
  {
    path: 'payment-methods',
    loadComponent: () => import('./components/user-profile/payment-method-list/payment-method-list.component').then(m => m.PaymentMethodListComponent)
  },
  {
    path: 'new-transactions',
    loadComponent: () => import('./components/chargepoint-screen/chargepoint-screen.component').then(m => m.ChargepointScreenComponent)
  },
  {
    path: 'current-transaction',
    loadComponent: () => import('./components/transaction-screen/transaction-screen.component').then(m => m.TransactionScreenComponent)
  },
  {
    path: 'overview',
    loadComponent: () => import('./components/overview/overview.component').then(m => m.OverviewComponent),
    canActivate: [authGuard],
    data: SCOPED
  },
  {
    path: 'analytics/consumption',
    loadComponent: () => import('./analytics/consumption/consumption').then(m => m.Consumption),
    canActivate: [authGuard],
    data: SCOPED
  },
  {
    path: 'analytics/availability',
    loadComponent: () => import('./analytics/availability/availability').then(m => m.Availability),
    canActivate: [authGuard],
    data: SCOPED
  },
  {
    path: 'analytics/power',
    loadComponent: () => import('./components/reports/power-analysis/power-analysis.component').then(m => m.PowerAnalysisComponent),
    canActivate: [authGuard],
    data: SCOPED
  },
  {
    path: 'analytics/smart-charging',
    loadComponent: () => import('./components/reports/smart-charging/smart-charging.component').then(m => m.SmartChargingComponent),
    canActivate: [authGuard],
    data: SCOPED
  },
  {
    path: 'analytics/site-load',
    loadComponent: () => import('./components/reports/site-concurrency/site-concurrency.component').then(m => m.SiteConcurrencyComponent),
    canActivate: [authGuard],
    data: SCOPED
  },
  {
    path: 'analytics/ai',
    loadComponent: () => import('./components/ai-analysis/ai-analysis.component').then(m => m.AIAnalysisComponent),
    canActivate: [adminGuard]
  },
  { path: 'statistic', redirectTo: '/analytics/consumption' },
  { path: 'dashboard', redirectTo: '/analytics/consumption' },
  { path: 'export', redirectTo: '/analytics/consumption' },
  { path: 'ai-analysis', redirectTo: '/analytics/ai' },
  {
    path: 'reports',
    redirectTo: ({ queryParams }) => REPORT_TABS[queryParams['tab']] ?? '/analytics/availability'
  },
  {
    path: 'roaming-tariff',
    loadComponent: () => import('./components/tariff/tariff.component').then(m => m.TariffComponent)
  },
  {
    path: 'mail-subscriptions',
    loadComponent: () => import('./components/mail-subscriptions/mail-subscriptions.component').then(m => m.MailSubscriptionsComponent),
    canActivate: [authGuard]
  },
  {
    path: 'webhooks',
    loadComponent: () => import('./components/webhooks/webhooks.component').then(m => m.WebhooksComponent),
    canActivate: [authGuard]
  },
  {
    path: 'payment-retries',
    loadComponent: () => import('./components/payment-retries/payment-retries.component').then(m => m.PaymentRetriesComponent),
    canActivate: [authGuard],
    data: SCOPED
  },
];
