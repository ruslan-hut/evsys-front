import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { filter, switchMap } from 'rxjs';

import { UserTag } from '../../../models/user-tag';
import { DialogData } from '../../../models/dialog-data';
import { UserTagService } from '../../../service/user-tag.service';
import { ErrorService } from '../../../service/error.service';
import { BasicDialogComponent } from '../../dialogs/basic/basic-dialog.component';
import { RowAction, RowActionsComponent } from '../../ui/row-actions/row-actions.component';
import { PageHeader } from '../../../kit/page-header';
import { Badge } from '../../../kit/badge';
import { Icon } from '../../../kit/icon';
import { Cell, Table, TableColumn } from '../../../kit/table';
import { DatePipe } from '../../../kit/pipes';
import { logTime } from '../../logs/log-time';

/** UserTagsComponent lists RFID tags; ?username= prefills the filter. */
@Component({
  selector: 'app-user-tags',
  templateUrl: './user-tags.component.html',
  styleUrls: ['../../user/users/users.component.css'],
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
export class UserTagsComponent {
  private readonly userTagService = inject(UserTagService);
  private readonly dialog = inject(MatDialog);
  private readonly errorService = inject(ErrorService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);

  readonly query = signal(inject(ActivatedRoute).snapshot.queryParamMap.get('username') ?? '');
  readonly loading = signal(true);
  private readonly tags = signal<UserTag[]>([]);

  readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    const tags = [...this.tags()].sort((a, b) => (b.last_seen ?? '').localeCompare(a.last_seen ?? ''));
    if (!q) return tags;
    return tags.filter(t => [t.id_tag, t.username, t.source, t.note].some(v => v?.toLowerCase().includes(q)));
  });

  private readonly labels = toSignal(
    this.translate.stream([
      'userTags.headers.idTag',
      'userTags.headers.username',
      'userTags.headers.source',
      'userTags.headers.note',
      'userTags.headers.lastSeen',
    ]),
    { initialValue: {} as Record<string, string> },
  );
  readonly columns = computed<TableColumn[]>(() => {
    const t = (k: string) => this.labels()['userTags.headers.' + k] ?? k;
    return [
      { key: 'id_tag', label: t('idTag') },
      { key: 'username', label: t('username') },
      { key: 'source', label: t('source'), hideOnMobile: true },
      { key: 'note', label: t('note'), hideOnMobile: true },
      { key: 'last_seen', label: t('lastSeen') },
      { key: 'actions', label: '', width: '56px' },
    ];
  });

  protected readonly time = logTime;
  protected readonly track = (t: UserTag) => t.id_tag;

  constructor() {
    this.userTagService
      .getAll()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: tags => {
          this.tags.set(tags ?? []);
          this.loading.set(false);
        },
        error: () => {
          this.errorService.handle(this.translate.instant('errors.loadUserTags'));
          this.loading.set(false);
        },
      });
  }

  /** Three actions per tag, so they live behind an overflow menu. */
  actionsFor(row: UserTag): RowAction[] {
    return [
      { labelKey: 'actions.edit', icon: 'edit', run: () => this.router.navigate(['/user-tags/edit', row.id_tag]) },
      { labelKey: 'actions.transactions', icon: 'receipt_long', run: () => this.router.navigate(['/transactions'], { queryParams: { id_tag: row.id_tag } }) },
      { labelKey: 'actions.delete', icon: 'delete', warn: true, run: () => this.deleteTag(row.id_tag) },
    ];
  }

  open(row: UserTag): void {
    this.router.navigate(['/user-tags/edit', row.id_tag]);
  }

  deleteTag(idTag: string): void {
    const data: DialogData = {
      title: this.translate.instant('userTags.deleteConfirm.title'),
      content: this.translate.instant('userTags.deleteConfirm.content'),
      buttonYes: this.translate.instant('common.delete'),
      buttonNo: this.translate.instant('common.cancel'),
      checkboxes: [],
    };
    this.dialog
      .open(BasicDialogComponent, { width: '300px', data })
      .afterClosed()
      .pipe(
        filter(result => result === 'yes'),
        switchMap(() => this.userTagService.delete(idTag)),
      )
      .subscribe({
        next: () => this.tags.update(list => list.filter(t => t.id_tag !== idTag)),
        error: () => this.errorService.handle(this.translate.instant('errors.deleteTag')),
      });
  }
}
