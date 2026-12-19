import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse, HttpRequest, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { tokenInterceptor } from './token.interceptor';
import { AccountService } from '../service/account.service';
import { environment } from '../../environments/environment';

const API = `${environment.apiUrl}/users/list`;

describe('tokenInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;

  let refreshes: boolean[];

  function setup(token: string | null, renewed: string | null = null): void {
    refreshes = [];
    const account = {
      idToken: (force = false) => {
        refreshes.push(force);
        return Promise.resolve(force ? renewed : token);
      },
      canRefreshToken: () => renewed !== null
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([tokenInterceptor])),
        provideHttpClientTesting(),
        { provide: AccountService, useValue: account }
      ]
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  }

  afterEach(() => {
    controller.verify();
    TestBed.resetTestingModule();
  });

  const settle = () => new Promise(resolve => setTimeout(resolve));

  async function flush(url: string, headers?: Record<string, string>): Promise<HttpRequest<unknown>> {
    http.get(url, { headers }).subscribe({ next: () => {}, error: () => {} });
    await settle();
    const req = controller.expectOne(url);
    req.flush({});
    return req.request;
  }

  it('attaches a bearer token to API requests', async () => {
    setup('abc123');
    expect((await flush(API)).headers.get('Authorization')).toBe('Bearer abc123');
  });

  it('leaves non-API requests untouched even when a token exists', async () => {
    setup('abc123');
    expect((await flush('./assets/i18n/en.json')).headers.has('Authorization')).toBe(false);
  });

  it('sends no Authorization header when there is no token', async () => {
    setup(null);
    expect((await flush(API)).headers.has('Authorization')).toBe(false);
  });

  it('skips auth entirely when skip-interceptor is set, and strips the marker', async () => {
    setup('abc123');
    const sent = await flush(API, { 'skip-interceptor': 'true' });

    expect(sent.headers.has('Authorization')).toBe(false);
    // The marker is ours; it must not reach the backend.
    expect(sent.headers.has('skip-interceptor')).toBe(false);
  });

  it('treats any value other than the literal "true" as not skipping', async () => {
    setup('abc123');
    const sent = await flush(API, { 'skip-interceptor': 'yes' });

    expect(sent.headers.get('Authorization')).toBe('Bearer abc123');
  });

  it('renews the token and repeats a request rejected with 401 once', async () => {
    setup('old', 'new');
    let status = 0;
    http.get(API).subscribe({ next: () => status = 200, error: () => status = -1 });
    await settle();
    const first = controller.expectOne(API);
    expect(first.request.headers.get('Authorization')).toBe('Bearer old');
    first.flush(null, { status: 401, statusText: 'Unauthorized' });
    await settle();

    const second = controller.expectOne(API);
    expect(second.request.headers.get('Authorization')).toBe('Bearer new');
    second.flush({});
    expect(status).toBe(200);
    expect(refreshes).toEqual([false, true]);
  });

  it('passes a second 401 on without another retry', async () => {
    setup('old', 'new');
    let error: unknown = null;
    http.get(API).subscribe({ error: e => error = e });
    await settle();
    controller.expectOne(API).flush(null, { status: 401, statusText: 'Unauthorized' });
    await settle();
    controller.expectOne(API).flush(null, { status: 401, statusText: 'Unauthorized' });

    expect((error as HttpErrorResponse).status).toBe(401);
  });

  it('does not retry a 401 when the token cannot be renewed', async () => {
    setup('local');
    let error: unknown = null;
    http.get(API).subscribe({ error: e => error = e });
    await settle();
    controller.expectOne(API).flush(null, { status: 401, statusText: 'Unauthorized' });
    await settle();

    expect((error as HttpErrorResponse).status).toBe(401);
  });

  it('does not retry a 403', async () => {
    setup('old', 'new');
    http.get(API).subscribe({ error: () => {} });
    await settle();
    controller.expectOne(API).flush(null, { status: 403, statusText: 'Forbidden' });
    await settle();

    expect(refreshes).toEqual([false]);
  });
});
