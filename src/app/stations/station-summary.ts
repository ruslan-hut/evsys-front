import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { filter, switchMap, take } from 'rxjs';

import { AccountService } from '../service/account.service';
import { CSService } from '../service/cs.service';
import { ErrorService } from '../service/error.service';
import { CsCommandResponse } from '../models/cs-command-response';
import { DialogData } from '../models/dialog-data';
import { BasicDialogComponent } from '../components/dialogs/basic/basic-dialog.component';
import { DiagnosticsDialogComponent, DiagnosticsDialogData } from '../components/dialogs/diagnostics/diagnostics-dialog.component';
import { Badge, BadgeStatus } from '../kit/badge';
import { Icon } from '../kit/icon';
import { Time } from '../kit/time';
import { NumPipe } from '../kit/pipes';
import { connectorStatus } from './connector-status';
import { StationContext } from './station-context';

// The upload URL is remembered between requests so an operator does not retype
// the FTP location every time; it is the same across charge points in practice.
const DIAG_LOCATION_KEY = 'diagnostics.uploadLocation';

/** StationSummary: what the charge point is, its connectors at a glance, and the commands. */
@Component({
  selector: 'app-station-summary',
  templateUrl: './station-summary.html',
  styleUrl: './station-summary.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, TranslatePipe, Badge, Icon, Time, NumPipe],
})
export class StationSummary {
  protected readonly station = inject(StationContext);
  protected readonly account = inject(AccountService);
  private readonly cs = inject(CSService);
  private readonly errors = inject(ErrorService);
  private readonly dialog = inject(MatDialog);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly cp = computed(() => this.station.chargePoint()!);
  protected readonly connectors = computed(() =>
    [...(this.cp().connectors ?? [])].sort((a, b) => Number(a.connector_id) - Number(b.connector_id)),
  );
  protected readonly mapUrl = computed(() => {
    const l = this.cp().location;
    return l && (l.latitude || l.longitude) ? `https://www.google.com/maps?q=${l.latitude},${l.longitude}` : '';
  });
  protected readonly connectorStatus: (status: string) => BadgeStatus = connectorStatus;

  reset(hard: boolean): void {
    const data: DialogData = {
      title: this.translate.instant('chargepointInfoActions.resetTitle'),
      content: '',
      buttonYes: this.translate.instant('chargepointInfoActions.resetButton'),
      buttonNo: this.translate.instant('common.close'),
      checkboxes: [],
    };
    this.dialog
      .open(BasicDialogComponent, { width: '100%', maxWidth: '300px', data })
      .afterClosed()
      .pipe(
        filter(result => result === 'yes'),
        switchMap(() =>
          hard ? this.cs.hardRebootChargePoint(this.station.id()) : this.cs.softRebootChargePoint(this.station.id()),
        ),
        take(1),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(response =>
        this.cs.processCentralSystemResponse(
          response,
          this.translate.instant(hard ? 'chargepointInfoActions.hardResetProgress' : 'chargepointInfoActions.softResetProgress'),
        ),
      );
  }

  // GetDiagnostics tells the charge point to upload its log file to a URL it can
  // reach. The operator supplies that URL; there is no server-side default, so
  // the dialog pre-fills the last one used.
  requestDiagnostics(): void {
    const data: DiagnosticsDialogData = {
      chargePointId: this.station.id(),
      defaultLocation: localStorage.getItem(DIAG_LOCATION_KEY) ?? '',
    };
    this.dialog
      .open(DiagnosticsDialogComponent, { width: '100%', maxWidth: '420px', data })
      .afterClosed()
      .pipe(
        filter((location: string | undefined): location is string => !!location),
        switchMap(location => {
          localStorage.setItem(DIAG_LOCATION_KEY, location);
          return this.cs.getDiagnostics(this.station.id(), location);
        }),
        take(1),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(response => this.onDiagnostics(response));
  }

  edit(): void {
    this.router.navigate(['/points-form', { id: this.station.id() }]);
  }

  // The charge point answers with the name of the file it will upload, or an
  // empty body when it has nothing to send. The upload itself happens out of
  // band over FTP and its outcome arrives later as a DiagnosticsStatusNotification.
  private onDiagnostics(response: CsCommandResponse): void {
    if (response.status !== 'success') {
      this.errors.handle(this.translate.instant('diagnostics.failed'));
      return;
    }
    let fileName = '';
    try {
      fileName = (JSON.parse(response.info) as { fileName?: string }).fileName ?? '';
    } catch {
      // an unparseable body still means the command was accepted
    }
    this.errors.handle(
      fileName
        ? this.translate.instant('diagnostics.uploading', { file: fileName })
        : this.translate.instant('diagnostics.nothing'),
    );
  }
}
