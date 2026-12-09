import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslatePipe } from '@ngx-translate/core';
import { LocationScope, label } from './location-scope';

/** LocationSwitcher sits above the side menu and picks the console-wide location. */
@Component({
  selector: 'app-location-switcher',
  imports: [MatFormFieldModule, MatSelectModule, MatTooltip, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-form-field
      appearance="outline"
      subscriptSizing="dynamic"
      [matTooltip]="scope.applies() ? '' : ('shell.locationNotApplicable' | translate)"
      matTooltipPosition="right"
    >
      <mat-label>{{ 'shell.location' | translate }}</mat-label>
      <mat-select
        [value]="scope.id()"
        [disabled]="!scope.applies()"
        (selectionChange)="scope.set($event.value)"
      >
        <mat-option value="">{{ 'shell.allLocations' | translate }}</mat-option>
        @for (l of scope.locations(); track l.id) {
          <mat-option [value]="l.id">{{ name(l) }}</mat-option>
        }
      </mat-select>
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
      padding: 0 var(--space-1) var(--space-3);
    }
    mat-form-field {
      width: 100%;
    }
  `,
})
export class LocationSwitcher {
  protected readonly scope = inject(LocationScope);
  protected readonly name = label;
}
