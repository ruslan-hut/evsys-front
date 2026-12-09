import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { catchError, filter, of, switchMap } from 'rxjs';
import { ReportLocation } from '../models/mail-subscription';
import { AccountService } from '../service/account.service';
import { MailSubscriptionService } from '../service/mail-subscription.service';
import { LocalStorageService } from '../service/local-storage.service';
import { environment } from '../../environments/environment';

const STORAGE_KEY = 'scopeLocation';
const QUERY_KEY = 'loc';

/**
 * Route data flag: the page narrows its data to the selected location. Pages
 * without it leave the switcher disabled and the URL alone.
 */
export const SCOPED = { locationScope: true } as const;

/**
 * LocationScope is the console-wide location ("object") filter. The choice
 * lives in the URL as ?loc= so a link carries it, and in localStorage so the
 * next visit starts where the last ended; the first visit starts at the
 * profile's default location. An empty id is the whole network.
 */
@Injectable({ providedIn: 'root' })
export class LocationScope {
  private readonly router = inject(Router);
  private readonly account = inject(AccountService);
  private readonly source = inject(MailSubscriptionService);
  private readonly storage = inject(LocalStorageService);

  private readonly selected = signal(this.initial());
  private readonly scoped = signal(false);

  readonly locations = signal<ReportLocation[]>([]);
  /** Selected location id; '' is the whole network. */
  readonly id = this.selected.asReadonly();
  /** Whether the current page follows the selection. */
  readonly applies = this.scoped.asReadonly();
  readonly location = computed(() => this.locations().find((l) => l.id === this.selected()));
  /**
   * Charge points of the selected location, for pages that filter on the
   * client; null when the whole network is selected.
   */
  readonly chargePointIds = computed<ReadonlySet<string> | null>(() => {
    const l = this.location();
    return this.selected() ? new Set(l?.charge_points ?? []) : null;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.account.user$
      .pipe(
        filter((u) => !!u && (u.role === environment.admin || u.role === environment.operator)),
        // Every location, roaming or not: /locations lists only the roaming ones.
        switchMap(() => this.source.locations().pipe(catchError(() => of([] as ReportLocation[])))),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((list) => {
        const sorted = [...(list ?? [])].sort((a, b) => label(a).localeCompare(label(b)));
        this.locations.set(sorted);
        if (this.selected() && !sorted.some((l) => l.id === this.selected())) {
          this.set('');
        }
      });

    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(() => this.sync());
  }

  /** set selects a location and, on a scoped page, puts it into the URL. */
  set(id: string): void {
    this.selected.set(id);
    localStorage.setItem(STORAGE_KEY, id);
    if (this.scoped()) {
      this.router.navigate([], {
        queryParams: { [QUERY_KEY]: id || null },
        queryParamsHandling: 'merge',
      });
    }
  }

  /** nameOf renders a location id for captions; '' is the whole network. */
  nameOf(id: string): string {
    const l = this.locations().find((x) => x.id === id);
    return l ? label(l) : id;
  }

  private sync(): void {
    const leaf = deepest(this.router.routerState.snapshot.root);
    const scoped = !!leaf.data['locationScope'];
    this.scoped.set(scoped);
    if (!scoped) return;

    const fromUrl = leaf.queryParamMap.get(QUERY_KEY);
    if (fromUrl !== null) {
      if (fromUrl !== this.selected()) {
        this.selected.set(fromUrl);
        localStorage.setItem(STORAGE_KEY, fromUrl);
      }
      return;
    }
    if (this.selected()) {
      this.router.navigate([], {
        queryParams: { [QUERY_KEY]: this.selected() },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  private initial(): string {
    const fromUrl = new URLSearchParams(window.location.search).get(QUERY_KEY);
    if (fromUrl !== null) {
      localStorage.setItem(STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    return localStorage.getItem(STORAGE_KEY) ?? this.storage.getDefaultLocation();
  }
}

/** label is how a location reads in menus: its name, else its id. */
export function label(l: Pick<ReportLocation, 'id' | 'name'>): string {
  return l.name || l.id;
}

function deepest(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  while (route.firstChild) route = route.firstChild;
  return route;
}
