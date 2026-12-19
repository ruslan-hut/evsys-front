import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AccountService } from '../service/account.service';
import { environment } from '../../environments/environment';

function withToken<T>(req: HttpRequest<T>, token: string | null): HttpRequest<T> {
  return token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
}

// Listed after errorInterceptor so it sees the raw 401 before errorInterceptor
// replaces it with an i18n key.
export const tokenInterceptor: HttpInterceptorFn = (req, next) => {
  const accountService = inject(AccountService);

  if (req.headers.get('skip-interceptor') === 'true') {
    const newRequest = req.clone({ headers: req.headers.delete('skip-interceptor') });
    return next(newRequest);
  }

  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

  return from(accountService.idToken()).pipe(
    switchMap(token => next(withToken(req, token))),
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && accountService.canRefreshToken()) {
        return from(accountService.idToken(true)).pipe(
          switchMap(token => next(withToken(req, token)))
        );
      }
      return throwError(() => err);
    })
  );
};
