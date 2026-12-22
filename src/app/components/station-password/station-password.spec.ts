import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Clipboard } from '@angular/cdk/clipboard';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { ChargepointFormComponent } from '../chargepoint-form/chargepoint-form.component';
import { errorInterceptor } from '../../helpers/error.interceptor';
import { AccountService } from '../../service/account.service';
import { ChargepointService } from '../../service/chargepoint.service';
import { environment } from '../../../environments/environment';
import en from '../../../assets/i18n/en.json';
import { StationPassword } from './station-password';

const url = (id: string) => `${environment.apiUrl}/point/${id}/password`;
const URL = url('PE00004');
const NOT_SET = { charge_point_id: 'PE00004', is_set: false };
const SET = { charge_point_id: 'PE00004', is_set: true, updated_at: '2026-12-22T12:00:00Z' };
const VALID = 'goodPassword2345';
const t = en.stationPassword;

describe('StationPassword', () => {
  let controller: HttpTestingController;
  const copy = vi.fn();
  const open = vi.fn();
  const account = { isAdmin: true };

  beforeEach(() => {
    copy.mockReset().mockReturnValue(true);
    open.mockReset();
    account.isAdmin = true;
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      imports: [StationPassword, ChargepointFormComponent],
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateService(),
        { provide: Clipboard, useValue: { copy } },
        { provide: MatDialog, useValue: { open } },
        { provide: AccountService, useValue: account },
        { provide: ActivatedRoute, useValue: { params: of({ id: 'PE00004' }) } },
        {
          provide: ChargepointService,
          useValue: { getChargePoint: () => of({ charge_point_id: 'PE00004', location: {}, connectors: [] }) },
        },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', en);
    translate.use('en');
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    controller.verify();
    vi.restoreAllMocks();
  });

  describe('block', () => {
    let fixture: ComponentFixture<StationPassword>;

    const el = () => fixture.nativeElement as HTMLElement;
    const text = () => el().textContent ?? '';
    const field = () => el().querySelector('input')!;
    const button = (name: string) => el().querySelector<HTMLButtonElement>(`button.${name}`)!;

    async function settle(): Promise<void> {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    }

    async function start(status: object): Promise<void> {
      fixture = TestBed.createComponent(StationPassword);
      fixture.componentRef.setInput('chargePointId', 'PE00004');
      await settle();
      controller.expectOne({ url: URL, method: 'GET' }).flush(status);
      await settle();
    }

    async function type(password: string): Promise<void> {
      field().value = password;
      field().dispatchEvent(new Event('input'));
      await settle();
    }

    async function click(name: string): Promise<void> {
      button(name).click();
      await settle();
    }

    it('shows whether the password is set', async () => {
      await start(NOT_SET);
      expect(text()).toContain(t.notSet);
      expect(field().getAttribute('autocomplete')).toBe('new-password');
      expect(field().type).toBe('password');
    });

    it('shows when the password was changed', async () => {
      await start(SET);
      expect(text()).toContain('Set, changed');
      expect(text()).toContain('2026');
    });

    it('enables saving only for a password that follows the rules', async () => {
      await start(NOT_SET);
      expect(button('save').disabled).toBe(true);
      await type('short');
      expect(button('save').disabled).toBe(true);
      await type('0123456789abcdef');
      expect(button('save').disabled).toBe(true);
      await type(VALID);
      expect(button('save').disabled).toBe(false);
    });

    it('shows a generated password at once', async () => {
      await start(NOT_SET);
      await click('generate');
      expect(field().type).toBe('text');
      expect(field().value).toHaveLength(20);
      expect(button('save').disabled).toBe(false);
    });

    it('saves a first password without asking and keeps it for copying', async () => {
      const store = vi.spyOn(Storage.prototype, 'setItem');
      await start(NOT_SET);
      await type(VALID);
      await click('save');
      expect(open).not.toHaveBeenCalled();
      const req = controller.expectOne({ url: URL, method: 'PUT' });
      expect(req.request.body).toEqual({ password: VALID });
      expect(button('save').disabled).toBe(true);
      req.flush(SET);
      await settle();

      expect(field().value).toBe(VALID);
      expect(text()).toContain('Set, changed');
      expect(text()).toContain('wss://cs.wattbrews.me/ws/PE00004');
      expect(text()).toContain(t.wssOnly);
      expect(el().querySelector('a')!.getAttribute('href')).toBe('/stations/PE00004/log');
      expect(store).not.toHaveBeenCalled();

      await type(VALID + '6');
      expect(text()).not.toContain(t.saved);
    });

    it('asks before replacing and sends nothing when refused', async () => {
      open.mockReturnValue({ afterClosed: () => of('no') });
      await start(SET);
      await type(VALID);
      await click('save');
      expect(open.mock.calls[0][1].data.content).toContain('wrong_password');
      controller.expectNone({ url: URL, method: 'PUT' });
    });

    it('replaces after the confirmation', async () => {
      open.mockReturnValue({ afterClosed: () => of('yes') });
      await start(SET);
      await type(VALID);
      await click('save');
      controller.expectOne({ url: URL, method: 'PUT' }).flush(SET);
      await settle();
      expect(text()).toContain(t.saved);
    });

    it('asks too when the state could not be read', async () => {
      open.mockReturnValue({ afterClosed: () => of(undefined) });
      fixture = TestBed.createComponent(StationPassword);
      fixture.componentRef.setInput('chargePointId', 'PE00004');
      await settle();
      controller.expectOne(URL).flush(null, { status: 500, statusText: 'x' });
      await settle();
      expect(text()).toContain(t.loadFailed);
      await type(VALID);
      await click('save');
      expect(open).toHaveBeenCalledTimes(1);
    });

    it('confirms copying only when it worked', async () => {
      await start(NOT_SET);
      expect(button('copy').disabled).toBe(true);
      await type(VALID);
      await click('copy');
      expect(copy).toHaveBeenCalledWith(VALID);
      expect(text()).toContain(t.copied);

      copy.mockReturnValue(false);
      await click('copy');
      expect(text()).not.toContain(t.copied);
      expect(text()).toContain(t.copyFailed);
    });

    it('shows the server explanation and lets the save be repeated', async () => {
      await start(NOT_SET);
      await type(VALID);
      await click('save');
      controller.expectOne({ url: URL, method: 'PUT' })
        .flush({ status_message: 'charge point not found' }, { status: 404, statusText: 'x' });
      await settle();
      expect(text()).toContain(t.saveFailed);
      expect(text()).toContain('charge point not found');
      expect(text()).not.toContain(t.saved);
      expect(field().value).toBe(VALID);
      expect(button('save').disabled).toBe(false);
    });

    it('keeps a too long password whole and refuses it', async () => {
      await start(NOT_SET);
      expect(field().hasAttribute('maxlength')).toBe(false);
      await type('goodPassword2345abcdefgh');
      expect(field().value).toHaveLength(24);
      expect(text()).toContain('at most 20');
      expect(button('save').disabled).toBe(true);
      await type(VALID);
      expect(text()).not.toContain('at most 20');
    });

    for (const status of [0, 504]) {
      it(`rereads the state when a save ends with ${status}`, async () => {
        await start(NOT_SET);
        await type(VALID);
        await click('save');
        const req = controller.expectOne({ url: URL, method: 'PUT' });
        if (status) req.flush(null, { status, statusText: 'x' });
        else req.error(new ProgressEvent('error'));
        await settle();
        controller.expectOne({ url: URL, method: 'GET' }).flush(SET);
        await settle();
        expect(text()).toContain(t.saveUnknown);
        expect(text()).not.toContain(t.saveFailed);
        expect(text()).toContain('Set, changed');
        expect(field().value).toBe(VALID);
        expect(button('save').disabled).toBe(false);
      });
    }

    it('drops the password when the station changes', async () => {
      await start(NOT_SET);
      await type(VALID);
      fixture.componentRef.setInput('chargePointId', 'PE00005');
      await settle();
      expect(field().value).toBe('');
      controller.expectOne(url('PE00005')).flush({ charge_point_id: 'PE00005', is_set: false });
    });
  });

  describe('on the station form', () => {
    it('is shown to an admin', () => {
      const fixture = TestBed.createComponent(ChargepointFormComponent);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-station-password')).not.toBeNull();
      controller.expectOne(URL).flush(NOT_SET);
    });

    it('is absent for others, and nothing is requested', () => {
      account.isAdmin = false;
      const fixture = TestBed.createComponent(ChargepointFormComponent);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#cp-title')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('app-station-password')).toBeNull();
      controller.expectNone(URL);
    });
  });
});
