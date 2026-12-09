import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { filter, switchMap } from 'rxjs';

import { User } from '../../../models/user';
import { DialogData } from '../../../models/dialog-data';
import { AccountService } from '../../../service/account.service';
import { ErrorService } from '../../../service/error.service';
import { UserInfoComponent } from '../user-info/user-info.component';
import { BasicDialogComponent } from '../../dialogs/basic/basic-dialog.component';
import { RowAction, RowActionsComponent } from '../../ui/row-actions/row-actions.component';
import { PageHeader } from '../../../kit/page-header';
import { Badge, BadgeStatus } from '../../../kit/badge';
import { Icon } from '../../../kit/icon';
import { Cell, Table, TableColumn } from '../../../kit/table';
import { DatePipe } from '../../../kit/pipes';
import { logTime } from '../../logs/log-time';

/** roleStatus colours a role: admins stand out, operators less, users not at all. */
export function roleStatus(role: string | undefined): BadgeStatus {
  switch (role) {
    case 'admin':
      return 'fault';
    case 'operator':
      return 'active';
    default:
      return 'offline';
  }
}

/** UsersComponent lists accounts with a text filter; row actions open, edit or remove one. */
@Component({
  selector: 'app-users',
  templateUrl: './users.component.html',
  styleUrls: ['./users.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    MatButton,
    MatFormField,
    MatLabel,
    MatPrefix,
    MatInput,
    MatProgressBar,
    TranslatePipe,
    RowActionsComponent,
    PageHeader,
    Badge,
    Icon,
    Table,
    Cell,
    DatePipe,
  ],
})
export class UsersComponent {
  private readonly router = inject(Router);
  private readonly account = inject(AccountService);
  private readonly dialog = inject(MatDialog);
  private readonly errorService = inject(ErrorService);
  private readonly translate = inject(TranslateService);

  readonly query = signal('');
  readonly loading = signal(true);
  private readonly users = signal<User[]>([]);

  readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    const users = [...this.users()].sort((a, b) => (b.last_seen ?? '').localeCompare(a.last_seen ?? ''));
    if (!q) return users;
    return users.filter(u => [u.username, u.name, u.email, u.role, u.payment_plan].some(v => v?.toLowerCase().includes(q)));
  });

  private readonly labels = toSignal(
    this.translate.stream([
      'users.headers.username',
      'users.headers.name',
      'users.headers.role',
      'users.headers.paymentPlan',
      'users.headers.dateRegistered',
      'users.headers.lastSeen',
    ]),
    { initialValue: {} as Record<string, string> },
  );
  readonly columns = computed<TableColumn[]>(() => {
    const t = (k: string) => this.labels()['users.headers.' + k] ?? k;
    return [
      { key: 'username', label: t('username') },
      { key: 'name', label: t('name') },
      { key: 'role', label: t('role') },
      { key: 'payment_plan', label: t('paymentPlan'), hideOnMobile: true },
      { key: 'date_registered', label: t('dateRegistered'), hideOnMobile: true },
      { key: 'last_seen', label: t('lastSeen') },
      { key: 'actions', label: '', width: '56px' },
    ];
  });

  protected readonly time = logTime;
  protected readonly roleStatus = roleStatus;
  protected readonly track = (u: User) => u.username;

  constructor() {
    this.account
      .getAll()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: users => {
          this.users.set(users ?? []);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  /** Five actions per user, so they live behind an overflow menu. */
  actionsFor(row: User): RowAction[] {
    return [
      { labelKey: 'actions.edit', icon: 'edit', run: () => this.router.navigate(['/users/edit', row.username]) },
      { labelKey: 'actions.info', icon: 'visibility', run: () => this.openUserInfo(row.username) },
      { labelKey: 'actions.tags', icon: 'local_offer', run: () => this.router.navigate(['/user-tags'], { queryParams: { username: row.username } }) },
      { labelKey: 'actions.transactions', icon: 'receipt_long', run: () => this.router.navigate(['/transactions'], { queryParams: { username: row.username } }) },
      { labelKey: 'actions.delete', icon: 'delete', warn: true, run: () => this.deleteUser(row.username) },
    ];
  }

  open(row: User): void {
    this.router.navigate(['/users/edit', row.username]);
  }

  openUserInfo(username: string): void {
    this.dialog.open(UserInfoComponent, { width: '100%', maxWidth: '400px', data: username });
  }

  deleteUser(username: string): void {
    const data: DialogData = {
      title: this.translate.instant('users.deleteConfirm.title'),
      content: this.translate.instant('users.deleteConfirm.content', { username }),
      buttonYes: this.translate.instant('users.deleteConfirm.yes'),
      buttonNo: this.translate.instant('users.deleteConfirm.no'),
      checkboxes: [],
    };
    this.dialog
      .open(BasicDialogComponent, { width: '300px', data })
      .afterClosed()
      .pipe(
        filter(result => result === 'yes'),
        switchMap(() => this.account.deleteUser(username)),
      )
      .subscribe({
        next: () => this.users.update(list => list.filter(u => u.username !== username)),
        error: () => this.errorService.handle(this.translate.instant('errors.deleteUser')),
      });
  }
}
