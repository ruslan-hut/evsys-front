import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AccountService } from '../service/account.service';
import { LocalStorageService } from '../service/local-storage.service';
import { map, take } from 'rxjs/operators';

const ADMIN_OPERATOR_PAGES = ['/overview', '/stations', '/analytics/consumption', '/analytics/availability', '/log/system'];
const USER_PAGES = ['/stations'];

/** Start pages saved before the menu was restructured. */
const LEGACY_START_PAGES: Record<string, string> = {
  '/points': '/stations',
  '/dashboard': '/analytics/consumption',
  '/reports': '/analytics/availability',
};

export const homeRedirectGuard: CanActivateFn = () => {
  const accountService = inject(AccountService);
  const localStorageService = inject(LocalStorageService);
  const router = inject(Router);

  return accountService.authReady$.pipe(
    take(1),
    map(() => {
      const isAdminOrOperator = accountService.isAdmin || accountService.isOperator;
      const allowedPages = isAdminOrOperator ? ADMIN_OPERATOR_PAGES : USER_PAGES;
      const defaultPage = isAdminOrOperator ? '/overview' : '/stations';

      const saved = localStorageService.getStartPage();
      const storedStartPage = saved ? LEGACY_START_PAGES[saved] ?? saved : saved;
      const targetPage = storedStartPage && allowedPages.includes(storedStartPage)
        ? storedStartPage
        : defaultPage;

      return router.createUrlTree([targetPage]);
    })
  );
};
