import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../environments/environment';
import { StationPasswordStatus } from '../models/station-password-status';

/** The password a charge point connects to evsys with. Admin only: others get 403. */
@Injectable({ providedIn: 'root' })
export class StationPasswordService {
  private readonly http = inject(HttpClient);

  status(chargePointId: string): Observable<StationPasswordStatus> {
    return this.http.get<StationPasswordStatus>(this.url(chargePointId));
  }

  set(chargePointId: string, password: string): Observable<StationPasswordStatus> {
    return this.http.put<StationPasswordStatus>(this.url(chargePointId), { password });
  }

  private url(chargePointId: string): string {
    return `${environment.apiUrl}${environment.chargePoint}${encodeURIComponent(chargePointId)}/password`;
  }
}
