import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, CanActivateFn, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { Observable, of } from 'rxjs';

import { adminGuard, authGuard, notStaffGuard } from './auth.guard';
import { takeReturnUrl } from './return-url';
import { AccountService } from '../service/account.service';
import { User } from '../models/user';
import { environment } from '../../environments/environment';

/** Runs the guard inside an injection context, as the router would, and returns its verdict as a string. */
function runGuard(userValue: User | null, guard: CanActivateFn = authGuard): string {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AccountService, useValue: { userValue, authReady$: of(true) } }
    ]
  });

  const result$ = TestBed.runInInjectionContext(
    () => guard({} as ActivatedRouteSnapshot, { url: '/stations/cp1/log' } as RouterStateSnapshot)
  ) as Observable<boolean | UrlTree>;

  let verdict = '';
  result$.subscribe(r => {
    verdict = r instanceof UrlTree ? TestBed.inject(Router).serializeUrl(r) : String(r);
  });
  return verdict;
}

function userWithRole(role: string): User {
  return { username: 'someone', role } as User;
}

describe('authGuard', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('sends to login when nobody is signed in and remembers where to come back', () => {
    expect(runGuard(null)).toBe('/account/login');
    expect(takeReturnUrl()).toBe('/stations/cp1/log');
  });

  it('admits an admin', () => {
    expect(runGuard(userWithRole(environment.admin))).toBe('true');
  });

  it('admits an operator', () => {
    expect(runGuard(userWithRole(environment.operator))).toBe('true');
  });

  it('sends a signed-in user holding any other role to the staff-only notice', () => {
    for (const role of ['user', 'guest', '', 'Admin', 'ADMIN']) {
      expect(runGuard(userWithRole(role))).toBe('/staff-only');
    }
  });

  it('sends a user whose role is absent to the staff-only notice', () => {
    expect(runGuard({ username: 'someone' } as User)).toBe('/staff-only');
  });
});

describe('adminGuard', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem('returnUrl');
  });

  it('admits an admin', () => {
    expect(runGuard(userWithRole(environment.admin), adminGuard)).toBe('true');
  });

  it('denies an operator', () => {
    expect(runGuard(userWithRole(environment.operator), adminGuard)).toBe('false');
  });

  it('sends a non-staff user to the staff-only notice', () => {
    expect(runGuard(userWithRole('user'), adminGuard)).toBe('/staff-only');
  });

  it('sends to login when nobody is signed in', () => {
    expect(runGuard(null, adminGuard)).toBe('/account/login');
  });
});

describe('notStaffGuard', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('sends staff to the start page', () => {
    expect(runGuard(userWithRole(environment.operator), notStaffGuard)).toBe('/');
  });

  it('shows the notice to anyone else', () => {
    expect(runGuard(userWithRole('user'), notStaffGuard)).toBe('true');
  });
});
