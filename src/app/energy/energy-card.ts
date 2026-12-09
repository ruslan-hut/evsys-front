import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, exhaustMap, map, of, switchMap, timer } from 'rxjs';
import { Badge, Icon, Time } from '../kit';
import { EnergyApi, REFRESH_SECONDS, findSite } from './energy-api';
import { EnergyNowTiles, freshness } from './energy-now';
import { EnergyNow, EnergySite } from './types';

/**
 * EnergyCard is the Overview's view of the selected object's batteries and
 * PV. It renders nothing for an object without them, or while the battery
 * system cannot say which objects have them.
 */
@Component({
  selector: 'app-energy-card',
  imports: [RouterLink, TranslatePipe, Badge, Icon, Time, EnergyNowTiles],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (site()) {
      <section class="card energy">
        <div class="card-header">
          <h2 class="card-title">{{ 'energy.card.title' | translate }}</h2>
          <span class="meta">
            @if (state(); as st) {
              <gk-badge [status]="st.status" [dot]="true">{{ st.key | translate }}</gk-badge>
              @if (now()?.measured_at) {
                <gk-time [value]="now()?.measured_at" />
              }
            } @else if (failed()) {
              <gk-badge status="offline" [dot]="true">{{ 'energy.noData' | translate }}</gk-badge>
            }
            <a class="open" routerLink="/energy" [queryParams]="{ loc: location() }">
              {{ 'energy.card.open' | translate }}<gk-icon name="chevron_right" [size]="16" />
            </a>
          </span>
        </div>
        @if (now(); as n) {
          <app-energy-now [now]="n" />
        } @else if (failed()) {
          <p class="muted">{{ 'energy.unavailable' | translate }}</p>
        }
      </section>
    }
  `,
  styles: `
    .energy {
      margin-top: var(--space-4);
    }
    .meta {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-size: var(--text-sm);
      color: var(--color-text-muted);
    }
    .open {
      display: inline-flex;
      align-items: center;
      color: var(--color-primary);
      text-decoration: none;
    }
    .muted {
      color: var(--color-text-muted);
    }
  `,
})
export class EnergyCard {
  /** EVSys location id; '' shows nothing. */
  readonly location = input.required<string>();

  private readonly api = inject(EnergyApi);
  private readonly sites = signal<EnergySite[]>([]);
  protected readonly site = computed(() => findSite(this.sites(), this.location()));
  protected readonly now = signal<EnergyNow | null>(null);
  protected readonly failed = signal(false);
  protected readonly state = computed(() => {
    const n = this.now();
    return n ? freshness(n) : null;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    this.api
      .sites()
      .pipe(
        catchError(() => of([] as EnergySite[])),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((list) => this.sites.set(list ?? []));

    toObservable(computed(() => this.site()?.agent_id ?? ''))
      .pipe(
        switchMap((id) => {
          this.now.set(null);
          this.failed.set(false);
          if (!id) return of(null);
          return timer(0, REFRESH_SECONDS * 1000).pipe(
            exhaustMap(() =>
              this.api.now(id).pipe(
                map((n) => n as EnergyNow | null),
                catchError(() => of(null)),
              ),
            ),
          );
        }),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((n) => {
        this.now.set(n);
        this.failed.set(n === null && !!this.site());
      });
  }
}
