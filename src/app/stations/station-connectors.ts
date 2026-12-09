import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatAccordion } from '@angular/material/expansion';

import { ConnectorInfoComponent } from '../components/connector-info/connector-info.component';
import { StationContext } from './station-context';

/** StationConnectors lists the connectors with their own commands (start, stop, unlock). */
@Component({
  selector: 'app-station-connectors',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatAccordion, ConnectorInfoComponent],
  template: `
    <mat-accordion multi>
      @for (c of connectors(); track c.connector_id) {
        <app-connector-info [connector]="c" />
      }
    </mat-accordion>
  `,
})
export class StationConnectors {
  private readonly station = inject(StationContext);
  protected readonly connectors = computed(() =>
    [...(this.station.chargePoint()?.connectors ?? [])].sort((a, b) => Number(a.connector_id) - Number(b.connector_id)),
  );
}
