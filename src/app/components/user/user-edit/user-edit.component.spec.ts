import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { AccountService } from '../../../service/account.service';
import { UserEditComponent } from './user-edit.component';

describe('UserEditComponent roles', () => {
  const updateUser = vi.fn();

  function open(me: { username: string; role: string; access_level: number }, edited?: object, username = 'driver') {
    updateUser.mockReset().mockReturnValue(of({}));
    TestBed.configureTestingModule({
      imports: [UserEditComponent],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(edited ? { username } : {}) } } },
        {
          provide: AccountService,
          useValue: { isAdmin: me.role === 'admin', userValue: me, getUserInfo: () => of({ username, ...edited }), updateUser },
        },
      ],
    });
    const fixture = TestBed.createComponent(UserEditComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  const admin = { username: 'boss', role: 'admin', access_level: 10 };
  const operator = { username: 'ops', role: 'operator', access_level: 5 };
  const values = (c: UserEditComponent) => c.roles.map(r => r.value);

  it('offers every role to an admin', () => {
    const c = open(admin);
    expect(values(c)).toEqual(['', 'operator', 'admin']);
    expect(c.maxLevel).toBe(10);
  });

  it('offers an operator only the regular user, up to their own level', () => {
    const c = open(operator);
    expect(values(c)).toEqual(['']);
    c.form.patchValue({ username: 'new', access_level: 6 });
    expect(c.form.get('access_level')?.valid).toBe(false);
    c.form.patchValue({ access_level: 5 });
    expect(c.form.get('access_level')?.valid).toBe(true);
  });

  it('keeps the role and level of an operator editing themselves', () => {
    const c = open(operator, { role: 'operator', access_level: 5, name: 'Old' }, 'ops');
    expect(values(c)).toEqual(['operator']);
    expect(c.form.get('role')?.disabled).toBe(true);
    expect(c.form.get('access_level')?.disabled).toBe(true);
    c.form.patchValue({ name: 'New' });
    c.onSubmit();
    expect(updateUser).toHaveBeenCalledWith('ops', expect.objectContaining({ name: 'New', role: 'operator', access_level: 5 }));
  });

  it('saves a self-registered user with the empty role the API accepts', () => {
    const c = open(admin, { role: 'user', access_level: 0 });
    c.onSubmit();
    expect(updateUser).toHaveBeenCalledWith('driver', expect.objectContaining({ role: '' }));
  });
});
