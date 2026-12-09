import { inject } from '@angular/core';
import { CanActivateFn, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { Observable } from 'rxjs';
import { map, take } from 'rxjs/operators';
import { AccountService } from '../service/account.service';
import { User } from '../models/user';
import { environment } from '../../environments/environment';
import { rememberReturnUrl } from './return-url';

export function isStaff(user: User | null): boolean {
  return !!user && (user.role === environment.admin || user.role === environment.operator);
}

/**
 * Resolves once the session is restored, so a console URL opened cold is not
 * judged before the user is known. Nobody signed in goes to the login page and
 * comes back here afterwards; a signed-in user who is not staff goes to the
 * staff-only notice.
 */
function guardBy(state: RouterStateSnapshot, allow: (user: User) => boolean): Observable<boolean | UrlTree> {
  const accountService = inject(AccountService);
  const router = inject(Router);
  return accountService.authReady$.pipe(
    take(1),
    map(() => {
      const user = accountService.userValue;
      if (!user) {
        rememberReturnUrl(state.url);
        return router.createUrlTree(['/account/login']);
      }
      if (!isStaff(user)) {
        return router.createUrlTree(['/staff-only']);
      }
      return allow(user);
    })
  );
}

/** Staff only: admins and operators. */
export const authGuard: CanActivateFn = (_, state) => guardBy(state, () => true);

/** Admins only: pages that operators may not open, such as the AI analysis settings. */
export const adminGuard: CanActivateFn = (_, state) => guardBy(state, (user) => user.role === environment.admin);

/** The staff-only notice is for everyone else; staff opening it go to their start page. */
export const notStaffGuard: CanActivateFn = () => {
  const accountService = inject(AccountService);
  const router = inject(Router);
  return accountService.authReady$.pipe(
    take(1),
    map(() => isStaff(accountService.userValue) ? router.createUrlTree(['/']) : true)
  );
};
