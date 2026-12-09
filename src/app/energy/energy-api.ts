import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { EnergyNow, EnergySeries, EnergySite, EnergySummary } from './types';

/** How often the readings now are polled. */
export const REFRESH_SECONDS = 15;

/** findSite resolves what the page is about: a location id, a gok agent id or a site name. */
export function findSite(sites: readonly EnergySite[], key: string): EnergySite | null {
  if (!key) return null;
  return (
    sites.find((s) => s.agent_id === key) ??
    sites.find((s) => s.locations.some((l) => l.id === key)) ??
    sites.find((s) => s.name === key) ??
    null
  );
}

/** Engineering UI of the batteries; a site's device screen is /devices/{agent_id}/monitor. */
export const GOK_PI_URL = 'https://bat.wattbrews.es';

export function gokDeviceUrl(agentId: string): string {
  return `${GOK_PI_URL}/devices/${encodeURIComponent(agentId)}/monitor`;
}

/**
 * EnergyApi reads /api/v1/energy/*. A site is named by an EVSys location id,
 * a gok agent id or a site name.
 */
@Injectable({ providedIn: 'root' })
export class EnergyApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/energy`;

  sites() {
    return this.http.get<EnergySite[]>(`${this.base}/sites`);
  }

  now(site: string) {
    return this.http.get<EnergyNow>(`${this.base}/${encodeURIComponent(site)}/now`);
  }

  series(site: string, from: Date, to: Date, bucket: string) {
    return this.http.get<EnergySeries>(`${this.base}/${encodeURIComponent(site)}/series`, {
      params: new HttpParams().set('from', from.toISOString()).set('to', to.toISOString()).set('bucket', bucket),
    });
  }

  summary(site: string, from: Date, to: Date) {
    return this.http.get<EnergySummary>(`${this.base}/${encodeURIComponent(site)}/summary`, {
      params: new HttpParams().set('from', from.toISOString()).set('to', to.toISOString()),
    });
  }
}
