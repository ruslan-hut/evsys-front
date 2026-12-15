import { Component, Inject, Input, OnInit, OnDestroy, Optional, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { Subject, TimeoutError } from 'rxjs';
import { filter, finalize, take, takeUntil, timeout } from 'rxjs/operators';
import { Connector } from '../../models/connector';
import { DialogData } from '../../models/dialog-data';
import { BasicDialogComponent } from '../dialogs/basic/basic-dialog.component';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { TimeService } from '../../service/time.service';
import { AccountService } from '../../service/account.service';
import { CSService } from '../../service/cs.service';
import { User } from '../../models/user';
import { ErrorService } from '../../service/error.service';
import { ChargepointService } from '../../service/chargepoint.service';
import { TransactionService } from '../../service/transaction.service';
import { WebsocketService } from '../../service/websocket.service';
import { WsMessage } from '../../models/ws-message';
import { MatExpansionPanel, MatExpansionPanelHeader, MatExpansionPanelTitle, MatExpansionPanelDescription, MatExpansionPanelActionRow } from '@angular/material/expansion';
import { MatButton } from '@angular/material/button';

import { TranslatePipe, TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-connector-info',
  templateUrl: './connector-info.component.html',
  styleUrls: ['./connector-info.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatExpansionPanel, MatExpansionPanelHeader, MatExpansionPanelTitle, MatExpansionPanelDescription, MatExpansionPanelActionRow, MatButton, TranslatePipe]
})
export class ConnectorInfoComponent implements OnInit, OnDestroy {
  /**
   * How long to wait for the first `stage: start` message. evsys-back answers
   * only once the card check has passed, and that check may first settle an
   * unpaid session (up to 25 s); a refused start is not answered at all (P-244).
   */
  static readonly START_NO_ANSWER_MS = 30_000;
  /** Once `waiting` is coming (every 2 s), a longer gap means the connection is gone. */
  static readonly START_SILENCE_MS = 15_000;

  private readonly csService = inject(CSService);
  private readonly errorService = inject(ErrorService);
  private readonly chargePointService = inject(ChargepointService);
  private readonly accountService = inject(AccountService);
  private readonly transactionService = inject(TransactionService);
  private readonly websocketService = inject(WebsocketService);
  readonly dialog = inject(MatDialog);
  readonly timeService = inject(TimeService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly translate = inject(TranslateService);
  readonly dialogRef = inject(MatDialogRef<BasicDialogComponent>, { optional: true });
  readonly data = inject<Connector>(MAT_DIALOG_DATA, { optional: true });

  private destroy$ = new Subject<void>();

  @Input() connector: Connector | undefined;

  /** A start was sent and its outcome has not come yet. */
  starting = false;

  constructor() {
    if (this.data) {
      this.connector = this.data;
    }
  }

  ngOnInit(): void {
    if (this.connector) {
      this.chargePointService.subscribeOnUpdates();

      this.chargePointService.getChargePoints().pipe(
        takeUntil(this.destroy$)
      ).subscribe((chargePoints) => {
        const chargePointId = this.connector?.charge_point_id;
        const connectorId = this.connector?.connector_id;
        chargePoints.forEach((cp) => {
          if (cp.charge_point_id === chargePointId) {
            cp.connectors.forEach((c) => {
              if (c.connector_id === connectorId) {
                this.connector = c;
              }
            });
          }
        });
        this.cdr.markForCheck();
      });
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.chargePointService.unsubscribeFromUpdates();
  }

  isDialog(): boolean {
    return !!this.data;
  }

  canStartTransaction(connector: Connector): boolean {
    // Allow start if connector is available, or if it's in 'occupied' state with 'Preparing' status
    const isPreparingState = connector.state === 'occupied' && connector.status === 'Preparing';
    return connector.state === 'available' || isPreparingState;
  }

  onStartConnector(connector: Connector): void {
    this.accountService.user$.pipe(
      take(1)
    ).subscribe((user: User | null) => {
      if (user) {
        this.accountService.getUserInfo(user.username).pipe(
          take(1)
        ).subscribe((userInfo) => {
          if (userInfo.payment_methods) {
            let hasPaymentMethod = false;
            userInfo.payment_methods.forEach((pm) => {
              if (this.isPaymentMethodValid(pm.expiry_date)) {
                hasPaymentMethod = true;
              }
            });

            if (hasPaymentMethod) {
              this.startConnector(connector);
            } else {
              this.noPaymentMethod();
            }
          } else {
            this.noPaymentMethod();
          }
        });
      }
    });
  }

  isPaymentMethodValid(expiryDate: string): boolean {
    if (expiryDate && expiryDate.length === 4) {
      const month = parseInt(expiryDate.substring(2, 4), 10);
      const year = parseInt('20' + expiryDate.substring(0, 2), 10);

      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;

      if (year > currentYear || (year === currentYear && month >= currentMonth)) {
        return true;
      }
    }

    return false;
  }

  /** Starting charges the staff member's own card, which is added in the driver app, not here. */
  private noPaymentMethod(): void {
    this.errorService.handle(this.translate.instant('connectorActions.noPaymentMethod'));
  }

  startConnector(connector: Connector): void {
    const dialogData: DialogData = {
      title: this.translate.instant('connectorActions.startTitle'),
      content: '',
      buttonYes: this.translate.instant('connectorActions.start'),
      buttonNo: this.translate.instant('connectorActions.close'),
      checkboxes: []
    };

    const dialogRef = this.dialog.open(BasicDialogComponent, {
      width: '100%',
      maxWidth: '300px',
      data: dialogData,
    });

    dialogRef.afterClosed().pipe(
      takeUntil(this.destroy$)
    ).subscribe(result => {
      if (result === 'yes') {
        this.sendStart(connector);
      }
    });
  }

  /**
   * Starts a session with the signed-in staff member's own tag, the way the
   * driver app does: WS StartTransaction, the tag is put in by evsys-back.
   * The outcome comes over WS as `stage: start` messages; it is not tied to
   * this component's lifetime, so closing the dialog still shows the result.
   */
  private sendStart(connector: Connector): void {
    this.starting = true;
    this.cdr.markForCheck();

    this.websocketService.receive().pipe(
      filter((msg: WsMessage) => msg.stage === 'start'),
      timeout({
        first: ConnectorInfoComponent.START_NO_ANSWER_MS,
        each: ConnectorInfoComponent.START_SILENCE_MS
      }),
      filter((msg: WsMessage) => msg.status === 'success' || msg.status === 'error'),
      take(1),
      finalize(() => {
        this.starting = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: (msg: WsMessage) => {
        if (msg.status === 'success') {
          this.errorService.handle(this.translate.instant('connectorActions.transactionStarted'));
        } else if (msg.info === 'timeout') {
          this.errorService.handle(this.translate.instant('connectorActions.startStationTimeout'));
        } else {
          this.errorService.handle(msg.info || this.translate.instant('connectorActions.startFailed'));
        }
      },
      error: (err: unknown) => {
        if (err instanceof TimeoutError) {
          this.errorService.handle(this.translate.instant('connectorActions.startNoAnswer'));
        }
      }
    });

    this.transactionService.startTransaction(connector.charge_point_id, parseInt(connector.connector_id, 10));
  }

  stopConnector(connector: Connector): void {
    const dialogData: DialogData = {
      title: this.translate.instant('connectorActions.stopTitle'),
      content: '',
      buttonYes: this.translate.instant('connectorActions.stop'),
      buttonNo: this.translate.instant('connectorActions.close'),
      checkboxes: []
    };

    const dialogRef = this.dialog.open(BasicDialogComponent, {
      width: '100%',
      maxWidth: '300px',
      data: dialogData,
    });

    dialogRef.afterClosed().pipe(
      takeUntil(this.destroy$)
    ).subscribe(result => {
      if (result === 'yes') {
        this.csService.stopTransaction(connector.charge_point_id, parseInt(connector.connector_id), connector.current_transaction_id.toString()).pipe(
          take(1)
        ).subscribe({
          next: (result) => {
            this.csService.processCentralSystemResponse(result, this.translate.instant('connectorActions.transactionStopped'));
          }
        });
      }
    });
  }

  unlockConnector(connector: Connector): void {
    const dialogData: DialogData = {
      title: this.translate.instant('connectorActions.unlockTitle'),
      content: '',
      buttonYes: this.translate.instant('connectorActions.unlock'),
      buttonNo: this.translate.instant('connectorActions.close'),
      checkboxes: []
    };

    const dialogRef = this.dialog.open(BasicDialogComponent, {
      width: '100%',
      maxWidth: '300px',
      data: dialogData,
    });

    dialogRef.afterClosed().pipe(
      takeUntil(this.destroy$)
    ).subscribe(result => {
      if (result === 'yes') {
        this.csService.unlockConnector(connector.charge_point_id, parseInt(connector.connector_id)).pipe(
          take(1)
        ).subscribe({
          next: (result) => {
            this.csService.processCentralSystemResponse(result, this.translate.instant('connectorActions.connectorUnlocked'));
          }
        });
      }
    });
  }

  getConnectorStatusClass(connector: Connector): string {
    if (connector.state === 'available') {
      return 'status-available';
    } else if (connector.state === 'occupied') {
      return 'status-occupied';
    } else {
      return 'status-error';
    }
  }
}
