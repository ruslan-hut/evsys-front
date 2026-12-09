import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ChargepointProfileComponent } from '../components/chargepoint-profile/chargepoint-profile.component';
import { StationContext } from './station-context';

/** StationProfiles: the charging limits the central system set against what the charge point holds. */
@Component({
  selector: 'app-station-profiles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChargepointProfileComponent],
  template: `
    @if (station.chargePoint(); as cp) {
      <app-chargepoint-profile [chargePoint]="cp" />
    }
  `,
})
export class StationProfiles {
  protected readonly station = inject(StationContext);
}
