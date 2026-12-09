import { Injectable, OnDestroy, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, catchError, Observable, Subject, Subscription, throwError } from 'rxjs';
import { filter, take, takeUntil } from 'rxjs/operators';
import { Chargepoint } from '../models/chargepoint';
import { ChargingLocation } from '../models/charging-location';
import { ErrorService } from './error.service';
import { environment } from '../../environments/environment';
import { WebsocketService } from './websocket.service';
import { WsMessage } from '../models/ws-message';
import { AccountService } from './account.service';
import { CsCommand } from '../models/cs-command';
import { CsCommandResponse } from '../models/cs-command-response';

@Injectable({
  providedIn: 'root'
})
export class ChargepointService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly websocketService = inject(WebsocketService);
  private readonly errorService = inject(ErrorService);
  private readonly accountService = inject(AccountService);

  private chargePoints: Chargepoint[] = [];
  private chargePoints$ = new BehaviorSubject<Chargepoint[]>([]);

  /**
   * Emits a single charge point each time the WebSocket reports it changed.
   * Screens that render their own subset of the list (rather than
   * `getChargePoints()`) subscribe to this to stay live.
   */
  private chargePointUpdated = new Subject<Chargepoint>();
  readonly chargePointUpdated$ = this.chargePointUpdated.asObservable();

  private destroy$ = new Subject<void>();
  private wsSubscription: Subscription | null = null;
  private subscribers = 0;
  private isInitialized = false;

  constructor() {
    // Initialize once when user logs in
    this.accountService.user$.pipe(
      takeUntil(this.destroy$),
      filter(user => !!user),
      take(1)
    ).subscribe(() => {
      this.init();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.unsubscribeFromUpdates();
  }

  private init(): void {
    if (this.isInitialized) return;
    this.isInitialized = true;

    this.getAll().pipe(
      takeUntil(this.destroy$)
    ).subscribe(result => {
      if (result) {
        this.chargePoints = result;
        this.chargePoints$.next(this.chargePoints);
      }
    });
  }

  /**
   * Subscribe to charge point updates via WebSocket.
   * Reference counted: every call needs its own unsubscribeFromUpdates, and
   * the socket subscription ends with the last one.
   */
  subscribeOnUpdates(): void {
    if (this.subscribers++ > 0) return;

    this.wsSubscription = this.websocketService.subscribe({
      command: 'ListenChargePoints'
    }).pipe(
      takeUntil(this.destroy$)
    ).subscribe(message => {
      this.onWsMessage(message);
    });
  }

  /**
   * Unsubscribe from charge point updates.
   */
  unsubscribeFromUpdates(): void {
    if (this.subscribers === 0 || --this.subscribers > 0) return;

    this.wsSubscription?.unsubscribe();
    this.wsSubscription = null;
  }

  getChargePoints(): Observable<Chargepoint[]> {
    return this.chargePoints$;
  }

  getChargePoint(id: string): Observable<Chargepoint> {
    return this.http.get<Chargepoint>(environment.apiUrl + environment.chargePoint + id)
      .pipe(
        catchError(this.errorHandler.bind(this))
      );
  }

  getLocations(): Observable<ChargingLocation[]> {
    return this.http.get<ChargingLocation[]>(environment.apiUrl + environment.locations)
      .pipe(
        catchError(this.errorHandler.bind(this))
      );
  }

  postChargePoint(chargePoint: Chargepoint): Observable<Chargepoint> {
    return this.http.post<Chargepoint>(environment.apiUrl + environment.chargePoint + chargePoint.charge_point_id, chargePoint)
      .pipe(
        catchError(this.errorHandler.bind(this))
      );
  }

  currentChargePoints(): Chargepoint[] {
    return this.chargePoints;
  }

  private getAll(): Observable<Chargepoint[]> {
    return this.http.get<Chargepoint[]>(environment.apiUrl + environment.chargePointList)
      .pipe(
        catchError(this.errorHandler.bind(this))
      );
  }

  getRecentChargePoints(): Observable<Chargepoint[]> {
    return this.http.get<Chargepoint[]>(environment.apiUrl + environment.recentChargePoints)
      .pipe(
        catchError(this.errorHandler.bind(this))
      );
  }

  getAllChargePoints(): Observable<Chargepoint[]> {
    return this.getAll();
  }

  private onWsMessage(message: WsMessage): void {
    if (message.status === 'error') {
      if (message.info) {
        this.errorService.handle(message.info);
      }
      return;
    }
    if (message.status === 'event' && message.stage === 'charge-point-event') {
      if (message.data) {
        const updated = message.data;
        const index = this.chargePoints.findIndex(chp => chp.charge_point_id === updated);
        if (environment.debug) {
          console.log('Charge point update', message);
        }
        this.getChargePoint(updated).pipe(
          takeUntil(this.destroy$)
        ).subscribe(chargePoint => {
          if (index !== -1) {
            this.chargePoints[index] = chargePoint;
            this.chargePoints$.next([...this.chargePoints]);
          }
          this.chargePointUpdated.next(chargePoint);
        });
      }
    }
  }

  private errorHandler(err: HttpErrorResponse) {
    const message = err.error?.status_message ?? err.message;
    this.errorService.handle(message);
    return throwError(() => message);
  }

  onStop(): void {
    this.unsubscribeFromUpdates();
  }

  sendCsCommand(chargePointId: string, connectorId: number, command: string, payload: string): Observable<CsCommandResponse> {
    const csCommand: CsCommand = {
      charge_point_id: chargePointId,
      connector_id: connectorId,
      feature_name: command,
      payload: payload,
    };

    return this.http.post<CsCommandResponse>(environment.apiUrl + environment.sendCommand, csCommand)
      .pipe(
        catchError(this.errorHandler.bind(this))
      );
  }
}
