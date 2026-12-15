import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { MatDialog } from '@angular/material/dialog';
import { provideTranslateService } from '@ngx-translate/core';
import { of, Subject } from 'rxjs';

import { ConnectorInfoComponent } from './connector-info.component';
import { AccountService } from '../../service/account.service';
import { ChargepointService } from '../../service/chargepoint.service';
import { CSService } from '../../service/cs.service';
import { ErrorService } from '../../service/error.service';
import { TransactionService } from '../../service/transaction.service';
import { WebsocketService } from '../../service/websocket.service';
import { Connector } from '../../models/connector';
import { WsMessage } from '../../models/ws-message';

const CONNECTOR = {
  charge_point_id: 'PE00003',
  connector_id: '2',
  state: 'available',
  status: 'Available',
  current_transaction_id: -1
} as unknown as Connector;

describe('ConnectorInfoComponent start', () => {
  let fixture: ComponentFixture<ConnectorInfoComponent>;
  let component: ConnectorInfoComponent;
  let wsMessages: Subject<WsMessage>;
  let websocketService: { receive: ReturnType<typeof vi.fn>; send: ReturnType<typeof vi.fn> };
  let transactionService: { startTransaction: ReturnType<typeof vi.fn> };
  let csService: { sendCsCommand: ReturnType<typeof vi.fn> };
  let errorService: { handle: ReturnType<typeof vi.fn> };
  let accountService: { user$: unknown; getUserInfo: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    vi.useFakeTimers();
    wsMessages = new Subject<WsMessage>();
    websocketService = {
      receive: vi.fn(() => wsMessages.asObservable()),
      send: vi.fn()
    };
    transactionService = { startTransaction: vi.fn() };
    csService = { sendCsCommand: vi.fn() };
    errorService = { handle: vi.fn() };

    accountService = {
      user$: of({ username: 'admin' }),
      getUserInfo: vi.fn(() => of({ payment_methods: [{ expiry_date: '9912' }] }))
    };
    const dialog = { open: vi.fn(() => ({ afterClosed: () => of('yes') })) };
    const chargePointService = {
      subscribeOnUpdates: vi.fn(),
      unsubscribeFromUpdates: vi.fn(),
      getChargePoints: vi.fn(() => of([]))
    };

    await TestBed.configureTestingModule({
      imports: [ConnectorInfoComponent, NoopAnimationsModule],
      providers: [
        provideTranslateService(),
        { provide: WebsocketService, useValue: websocketService },
        { provide: TransactionService, useValue: transactionService },
        { provide: CSService, useValue: csService },
        { provide: ErrorService, useValue: errorService },
        { provide: AccountService, useValue: accountService },
        { provide: ChargepointService, useValue: chargePointService },
        { provide: MatDialog, useValue: dialog }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ConnectorInfoComponent);
    component = fixture.componentInstance;
    component.connector = CONNECTOR;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts over WS with the connector, not over /csc', () => {
    component.onStartConnector(CONNECTOR);

    expect(transactionService.startTransaction).toHaveBeenCalledWith('PE00003', 2);
    expect(csService.sendCsCommand).not.toHaveBeenCalled();
    expect(component.starting).toBe(true);
  });

  it('shows transactionStarted when evsys-back reports the session', () => {
    component.onStartConnector(CONNECTOR);

    wsMessages.next({ status: 'waiting', stage: 'start', id: -1 });
    vi.advanceTimersByTime(ConnectorInfoComponent.START_SILENCE_MS - 1000);
    wsMessages.next({ status: 'success', stage: 'start', id: 4207 });

    expect(errorService.handle).toHaveBeenCalledTimes(1);
    expect(errorService.handle).toHaveBeenCalledWith('connectorActions.transactionStarted');
    expect(component.starting).toBe(false);
  });

  it('ignores messages of other stages', () => {
    component.onStartConnector(CONNECTOR);

    wsMessages.next({ status: 'error', info: 'something else' });
    wsMessages.next({ status: 'success', stage: 'stop', id: 1 });

    expect(errorService.handle).not.toHaveBeenCalled();
    expect(component.starting).toBe(true);
  });

  it('says the start went unanswered when nothing comes back in time', () => {
    component.onStartConnector(CONNECTOR);

    vi.advanceTimersByTime(ConnectorInfoComponent.START_NO_ANSWER_MS - 1);
    expect(errorService.handle).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(errorService.handle).toHaveBeenCalledWith('connectorActions.startNoAnswer');
    expect(component.starting).toBe(false);

    // a late answer is not shown twice
    wsMessages.next({ status: 'success', stage: 'start', id: 4207 });
    expect(errorService.handle).toHaveBeenCalledTimes(1);
  });

  it('reports the charger not starting when evsys-back gives up waiting', () => {
    component.onStartConnector(CONNECTOR);

    wsMessages.next({ status: 'waiting', stage: 'start', id: -1 });
    wsMessages.next({ status: 'error', stage: 'start', info: 'timeout' });

    expect(errorService.handle).toHaveBeenCalledWith('connectorActions.startStationTimeout');
    expect(component.starting).toBe(false);
  });

  it('does not start without a valid card', () => {
    accountService.getUserInfo.mockReturnValue(of({ payment_methods: [{ expiry_date: '2001' }] }));

    component.onStartConnector(CONNECTOR);

    expect(transactionService.startTransaction).not.toHaveBeenCalled();
    expect(errorService.handle).toHaveBeenCalledWith('connectorActions.noPaymentMethod');
  });

  it('disables Start while a start is pending', () => {
    fixture.detectChanges();
    const button = (): HTMLButtonElement => fixture.nativeElement.querySelector('mat-action-row button');

    expect(button().disabled).toBe(false);
    component.onStartConnector(CONNECTOR);
    fixture.detectChanges();
    expect(button().disabled).toBe(true);
  });
});
