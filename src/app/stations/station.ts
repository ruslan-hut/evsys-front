import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';

import { PageHeader } from '../kit/page-header';
import { Badge } from '../kit/badge';
import { Icon } from '../kit/icon';
import { LocationScope } from '../shell/location-scope';
import { StationContext } from './station-context';

/** STATION_TABS are the station page's tabs, by route path under /stations/:id. */
export const STATION_TABS = [
  { path: '', labelKey: 'station.tabs.summary' },
  { path: 'connectors', labelKey: 'station.tabs.connectors' },
  { path: 'config', labelKey: 'station.tabs.config' },
  { path: 'profiles', labelKey: 'station.tabs.profiles' },
  { path: 'sessions', labelKey: 'station.tabs.sessions' },
  { path: 'log', labelKey: 'station.tabs.log' },
] as const;

/** Station is one charge point's page: a header, the tabs, and the open tab. */
@Component({
  selector: 'app-station',
  templateUrl: './station.html',
  styleUrl: './station.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [StationContext],
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatTabNav, MatTabLink, MatTabNavPanel, MatProgressBar, TranslatePipe, PageHeader, Badge, Icon],
})
export class Station {
  protected readonly station = inject(StationContext);
  private readonly scope = inject(LocationScope);
  protected readonly tabs = STATION_TABS;

  protected readonly title = computed(() => this.station.chargePoint()?.title || this.station.id());
  protected readonly subtitle = computed(() => {
    const cp = this.station.chargePoint();
    if (!cp) return '';
    const location = cp.location_id ? this.scope.nameOf(cp.location_id) : '';
    return [this.station.id(), location, cp.address].filter(Boolean).join(' · ');
  });

  constructor() {
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(p => this.station.setId(p.get('id') ?? ''));
  }
}
