import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';

import { TariffComponent } from './tariff.component';
import { AccountService } from '../../service/account.service';
import { errorInterceptor } from '../../helpers/error.interceptor';
import { tokenInterceptor } from '../../helpers/token.interceptor';
import { environment } from '../../../environments/environment';
import en from '../../../assets/i18n/en.json';

const URL = `${environment.apiUrl}/roaming/tariffs`;

describe('TariffComponent', () => {
  let fixture: ComponentFixture<TariffComponent>;
  let controller: HttpTestingController;
  const idToken = vi.fn(() => Promise.resolve(null));

  beforeEach(async () => {
    idToken.mockClear();
    await TestBed.configureTestingModule({
      imports: [TariffComponent],
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor, tokenInterceptor])),
        provideHttpClientTesting(),
        provideTranslateService(),
        // A guest: nobody is signed in and there is no token.
        { provide: AccountService, useValue: { user$: new BehaviorSubject(null), idToken, canRefreshToken: () => false } }
      ]
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', en);
    translate.use('en');
    controller = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TariffComponent);
    fixture.detectChanges();
  });

  afterEach(() => controller.verify());

  const text = () => {
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  };

  it('shows the net price, the price with VAT and the month from the response', () => {
    controller.expectOne(URL).flush([
      { id: '1', currency: 'EUR', price_per_kwh: 0.405, last_updated: '2026-12-14T22:07:21Z' }
    ]);
    const page = text();
    expect(page).toContain('€0.405');
    expect(page).toContain('€0.49');
    expect(page).toContain('December 2026');
    expect(page).not.toContain(en.tariff.unavailable);
  });

  it('leaves the date out when the tariff has none', () => {
    controller.expectOne(URL).flush([{ id: '1', currency: 'EUR', price_per_kwh: 0.3, last_updated: null }]);
    const page = text();
    expect(page).toContain('€0.30');
    expect(page).not.toContain(en.tariff.updatedBy);
  });

  it('shows no price and no error while loading', () => {
    const page = text();
    expect(page).not.toContain('€0');
    expect(page).not.toContain(en.tariff.unavailable);
    controller.expectOne(URL).flush([]);
  });

  it.each([401, 502, 503])('says the price is unavailable on %s and stays on the page', (status) => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    controller.expectOne(URL).flush(null, { status, statusText: 'x' });
    const page = text();
    expect(page).toContain(en.tariff.unavailable);
    expect(page).not.toContain('€0');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('sends the request without a token and without our marker header', () => {
    const { request } = controller.expectOne(URL);
    expect(idToken).not.toHaveBeenCalled();
    expect(request.headers.has('Authorization')).toBe(false);
    expect(request.headers.has('skip-interceptor')).toBe(false);
  });
});
