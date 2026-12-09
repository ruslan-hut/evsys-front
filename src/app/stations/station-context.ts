import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, filter, of, switchMap } from 'rxjs';

import { Chargepoint } from '../models/chargepoint';
import { ChargepointService } from '../service/chargepoint.service';

/**
 * StationContext is the charge point a station page shows, shared by its tabs.
 * Provided by the Station host; it follows WebSocket updates while it lives.
 */
@Injectable()
export class StationContext {
  private readonly chargepoints = inject(ChargepointService);

  readonly id = signal('');
  readonly chargePoint = signal<Chargepoint | null>(null);
  readonly loading = signal(false);
  readonly online = computed(() => this.chargePoint()?.is_online ?? false);
  private readonly refresh = signal(0);

  constructor() {
    const destroyRef = inject(DestroyRef);
    const query = computed(() => ({ id: this.id(), refresh: this.refresh() }));

    toObservable(query)
      .pipe(
        filter(q => !!q.id),
        switchMap(q => {
          this.loading.set(true);
          return this.chargepoints.getChargePoint(q.id).pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(cp => {
        this.loading.set(false);
        if (cp) this.chargePoint.set(cp);
      });

    this.chargepoints.subscribeOnUpdates();
    this.chargepoints.chargePointUpdated$
      .pipe(
        filter(cp => cp.charge_point_id === this.id()),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(cp => this.chargePoint.set(cp));
    destroyRef.onDestroy(() => this.chargepoints.unsubscribeFromUpdates());
  }

  setId(id: string): void {
    if (id !== this.id()) {
      this.chargePoint.set(null);
      this.id.set(id);
    }
  }

  reload(): void {
    this.refresh.update(n => n + 1);
  }
}
