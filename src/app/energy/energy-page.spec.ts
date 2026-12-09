import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { EnergyPage } from './energy';
import { LocationScope } from '../shell/location-scope';
import { errorInterceptor } from '../helpers/error.interceptor';
import { EnergySite } from './types';

const ELP: EnergySite = {
  agent_id: 'agent-elp',
  name: 'ELP',
  timezone: 'Europe/Madrid',
  online: true,
  telemetry_stalled: false,
  last_seen: null,
  locations: [{ id: 'loc-elp', name: 'El Pedernoso' }],
  batteries: [{ name: 'huawei', driver: 'huawei', enabled: true, capacity_wh: 200000 }],
};

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('EnergyPage', () => {
  let http: HttpTestingController;

  function create(location: string) {
    TestBed.configureTestingModule({
      imports: [EnergyPage],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTranslateService(),
        {
          provide: LocationScope,
          useValue: { id: signal(location), locations: signal([]), set: () => {}, nameOf: (id: string) => id },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(EnergyPage);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => TestBed.resetTestingModule());

  it('shows "no data", not zeros, when the battery system does not answer', async () => {
    const fixture = create('loc-elp');
    http.expectOne((r) => r.url.endsWith('/energy/sites')).flush([ELP]);
    fixture.detectChanges();
    await tick(150);

    http.expectOne((r) => r.url.endsWith('/energy/agent-elp/now')).flush(null, { status: 502, statusText: 'Bad Gateway' });
    http.expectOne((r) => r.url.endsWith('/energy/agent-elp/series')).flush(null, { status: 502, statusText: 'Bad Gateway' });
    // forkJoin drops the summary request once the series failed.
    http.match((r) => r.url.endsWith('/energy/agent-elp/summary'));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('energy.noData');
    expect(text).not.toMatch(/\d kW/);
    fixture.destroy();
  });

  it('lists the sites when no object is selected', () => {
    const fixture = create('');
    http.expectOne((r) => r.url.endsWith('/energy/sites')).flush([ELP]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('button.site').length).toBe(1);
    http.verify();
    fixture.destroy();
  });

  it('says an object has no energy data instead of asking gok-cs about it', () => {
    const fixture = create('loc-other');
    http.expectOne((r) => r.url.endsWith('/energy/sites')).flush([ELP]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('energy.noSite');
    http.verify();
    fixture.destroy();
  });
});
