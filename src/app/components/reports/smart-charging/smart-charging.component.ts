import { Component, ChangeDetectionStrategy, ChangeDetectorRef, inject, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {Router} from '@angular/router';

import {MatCard, MatCardContent} from '@angular/material/card';
import {MatProgressBar} from '@angular/material/progress-bar';
import {MatIcon} from '@angular/material/icon';
import {TranslatePipe} from '@ngx-translate/core';

import {ChargepointService} from '../../../service/chargepoint.service';
import {TimeService} from '../../../service/time.service';
import {Chargepoint} from '../../../models/chargepoint';
import {Connector} from '../../../models/connector';
import {LocationScope} from '../../../shell/location-scope';
import {PageHeader} from '../../../kit/page-header';

// Where a charge point's power limits stand, derived from its connectors'
// stored verdicts. 'enforced' means every limit that was asked for was taken;
// 'not-enforced' means at least one was refused or never confirmed; 'no-limit'
// means nothing has been asked of it yet.
type ChargerState = 'enforced' | 'not-enforced' | 'no-limit';

interface ConnectorRow {
  name: string,
  expectedLimit: number,
  verdictStatus?: string,
  verdictLimit?: number,
  verdictTime?: string,
  state: ChargerState,
}

interface ChargerRow {
  chargePointId: string,
  title: string,
  model: string,
  firmware: string,
  locationId: string,
  isOnline: boolean,
  state: ChargerState,
  connectors: ConnectorRow[],
}

@Component({
  selector: 'app-smart-charging',
  templateUrl: './smart-charging.component.html',
  styleUrl: './smart-charging.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatCard, MatCardContent, MatProgressBar, MatIcon, TranslatePipe, PageHeader
  ]
})
export class SmartChargingComponent {
  private readonly chargePointService = inject(ChargepointService);
  readonly timeService = inject(TimeService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  protected readonly scope = inject(LocationScope);

  loading = false;

  // Every smart-charging charge point, and the subset shown under the location
  // switcher.
  private allChargers: ChargerRow[] = [];
  chargers: ChargerRow[] = [];

  // Roll-up over the filtered set.
  enforcedCount = 0;
  notEnforcedCount = 0;
  noLimitCount = 0;

  constructor() {
    // getChargePoints() is a live BehaviorSubject that never completes, so the
    // view stays current as charge points change over the websocket.
    this.loading = true;
    this.chargePointService.getChargePoints()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: chargePoints => {
          this.allChargers = chargePoints
            .filter(cp => cp.smart_charging)
            .map(cp => this.toRow(cp))
            .sort((a, b) => a.chargePointId.localeCompare(b.chargePointId));
          this.loading = false;
          this.applyFilter();
          this.cdr.markForCheck();
        },
        error: () => {
          this.loading = false;
          this.cdr.markForCheck();
        }
      });

    effect(() => {
      this.scope.chargePointIds();
      this.applyFilter();
      this.cdr.markForCheck();
    });
  }

  private toRow(cp: Chargepoint): ChargerRow {
    const connectors = (cp.connectors ?? []).map(c => this.toConnectorRow(c));
    return {
      chargePointId: cp.charge_point_id ?? '',
      title: cp.title || (cp.charge_point_id ?? ''),
      model: cp.model,
      firmware: cp.firmware_version,
      locationId: cp.location_id ?? '',
      isOnline: cp.is_online,
      state: this.rollUpState(connectors),
      connectors
    };
  }

  private toConnectorRow(connector: Connector): ConnectorRow {
    const verdict = connector.last_profile;
    return {
      name: connector.connector_id_name || connector.connector_id,
      expectedLimit: connector.current_power_limit,
      verdictStatus: verdict?.status,
      verdictLimit: verdict?.limit,
      verdictTime: verdict?.time,
      state: this.connectorState(connector)
    };
  }

  // A connector reads as enforced only when its stored verdict is Accepted; a
  // limit that was asked for (current_power_limit > 0) but never confirmed, or
  // refused, is not-enforced. Nothing asked at all is no-limit.
  private connectorState(connector: Connector): ChargerState {
    const status = connector.last_profile?.status;
    if (status === 'Accepted') return 'enforced';
    if (status) return 'not-enforced';
    return connector.current_power_limit > 0 ? 'not-enforced' : 'no-limit';
  }

  // A charge point is as weak as its weakest connector: one not-enforced limit
  // is worth surfacing even when the others are fine.
  private rollUpState(connectors: ConnectorRow[]): ChargerState {
    if (connectors.some(c => c.state === 'not-enforced')) return 'not-enforced';
    if (connectors.some(c => c.state === 'enforced')) return 'enforced';
    return 'no-limit';
  }

  private applyFilter(): void {
    const location = this.scope.id();
    const ids = this.scope.chargePointIds();
    this.chargers = ids
      ? this.allChargers.filter(c => ids.has(c.chargePointId) || c.locationId === location)
      : this.allChargers;

    this.enforcedCount = this.chargers.filter(c => c.state === 'enforced').length;
    this.notEnforcedCount = this.chargers.filter(c => c.state === 'not-enforced').length;
    this.noLimitCount = this.chargers.filter(c => c.state === 'no-limit').length;
  }

  stateIcon(state: ChargerState): string {
    switch (state) {
      case 'enforced': return 'check_circle';
      case 'not-enforced': return 'error';
      default: return 'remove_circle_outline';
    }
  }

  navigateToStation(chargePointId: string): void {
    this.router.navigate(['/stations', chargePointId]);
  }
}
