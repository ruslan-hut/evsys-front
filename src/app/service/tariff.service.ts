import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { RoamingTariff } from '../models/tariff';

@Injectable({
  providedIn: 'root'
})
export class TariffService {
  private readonly http = inject(HttpClient);

  /** The endpoint is public, so the request goes without a token for everyone. */
  getRoamingTariffs(): Observable<RoamingTariff[]> {
    return this.http.get<RoamingTariff[]>(environment.apiUrl + environment.roamingTariffs, {
      headers: { 'skip-interceptor': 'true' }
    });
  }
}
