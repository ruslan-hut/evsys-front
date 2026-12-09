import {ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, computed, inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {FormBuilder, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatFormField, MatLabel, MatHint} from '@angular/material/form-field';
import {MatInput} from '@angular/material/input';
import {MatSlideToggle} from '@angular/material/slide-toggle';
import {MatButton, MatIconButton} from '@angular/material/button';
import {MatDialog} from '@angular/material/dialog';
import {forkJoin, of} from 'rxjs';
import {catchError} from 'rxjs/operators';
import {BasicDialogComponent} from '../dialogs/basic/basic-dialog.component';
import {DialogData} from '../../models/dialog-data';
import {WebhookSubscriber} from '../../models/webhook-subscriber';
import {WebhookDelivery, WebhookHealth} from '../../models/webhook-health';
import {WebhookService} from '../../service/webhook.service';
import {ErrorService} from '../../service/error.service';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';

import {RowAction, RowActionsComponent} from '../ui/row-actions/row-actions.component';
import {PageHeader} from '../../kit/page-header';
import {Badge} from '../../kit/badge';
import {Icon} from '../../kit/icon';
import {Cell, Table, TableColumn} from '../../kit/table';
import {DatePipe, NumPipe} from '../../kit/pipes';

@Component({
  selector: 'app-webhooks',
  templateUrl: './webhooks.component.html',
  styleUrls: ['./webhooks.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RowActionsComponent,
    ReactiveFormsModule,
    MatFormField, MatLabel, MatHint, MatInput,
    MatSlideToggle, MatButton, MatIconButton,
    TranslatePipe, PageHeader, Badge, Icon, Table, Cell, DatePipe, NumPipe,
  ],
})
export class WebhooksComponent implements OnInit {
  private readonly webhookService = inject(WebhookService);
  private readonly errorService = inject(ErrorService);
  private readonly fb = inject(FormBuilder);
  private readonly dialog = inject(MatDialog);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly translate = inject(TranslateService);

  private readonly labels = toSignal(this.translate.stream('webhooks.headers'), {initialValue: {} as Record<string, string>});
  private label(key: string): string {
    return this.labels()?.[key] ?? key;
  }
  readonly healthColumns = computed<TableColumn[]>(() => [
    {key: 'name', label: this.label('name')},
    {key: 'enabled', label: this.label('enabled')},
    {key: 'pending', label: this.label('pending'), numeric: true},
    {key: 'failed', label: this.label('failed'), numeric: true},
    {key: 'delivered', label: this.label('delivered'), numeric: true},
    {key: 'oldest_pending', label: this.label('oldestPending'), hideOnMobile: true},
    {key: 'last_delivered', label: this.label('lastDelivered'), hideOnMobile: true},
  ]);
  readonly subscriberColumns = computed<TableColumn[]>(() => [
    {key: 'name', label: this.label('name')},
    {key: 'url', label: this.label('url'), hideOnMobile: true},
    {key: 'events', label: this.label('events')},
    {key: 'enabled', label: this.label('enabled')},
    {key: 'actions', label: '', width: '56px'},
  ]);
  readonly failureColumns = computed<TableColumn[]>(() => [
    {key: 'created_at', label: this.label('created')},
    {key: 'subscriber', label: this.label('subscriber')},
    {key: 'type', label: this.label('type'), hideOnMobile: true},
    {key: 'status', label: this.label('status')},
    {key: 'attempts', label: this.label('attempts'), numeric: true, hideOnMobile: true},
    {key: 'next_attempt', label: this.label('nextAttempt'), hideOnMobile: true},
    {key: 'last_error', label: this.label('error')},
  ]);
  protected readonly trackHealth = (h: WebhookHealth) => h.name;
  protected readonly trackSubscriber = (s: WebhookSubscriber) => s.id ?? s.name;
  protected readonly trackFailure = (d: WebhookDelivery) => d.subscriber + d.event_id;

  loading = false;
  saving = false;
  subscribers: WebhookSubscriber[] = [];
  health: WebhookHealth[] = [];
  failures: WebhookDelivery[] = [];
  editingId: string | null = null;

  form: FormGroup = this.fb.group({
    name: ['', Validators.required],
    url: ['', [Validators.required, Validators.pattern(/^https?:\/\/.+/)]],
    token: [''],
    events: ['', Validators.required],
    is_enabled: [true],
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    // health and failures are diagnostic; their failure must not blank the subscriber list
    forkJoin({
      subscribers: this.webhookService.list(),
      health: this.webhookService.health().pipe(catchError(() => of([] as WebhookHealth[]))),
      failures: this.webhookService.failures().pipe(catchError(() => of([] as WebhookDelivery[]))),
    }).subscribe({
      next: ({subscribers, health, failures}) => {
        this.subscribers = subscribers ?? [];
        this.health = health ?? [];
        this.failures = failures ?? [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.errorService.handle(this.translate.instant('errors.loadWebhooks'));
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  /** Two actions per subscriber, so they live behind an overflow menu. */
  actionsFor(row: WebhookSubscriber): RowAction[] {
    return [
      { labelKey: 'actions.edit', icon: 'edit', run: () => this.startEdit(row) },
      { labelKey: 'actions.delete', icon: 'delete', warn: true, run: () => this.delete(row) }
    ];
  }

  startEdit(sub: WebhookSubscriber): void {
    this.editingId = sub.id ?? null;
    this.form.reset({
      name: sub.name,
      url: sub.url,
      token: sub.token,
      events: sub.events.join(', '),
      is_enabled: sub.is_enabled,
    });
  }

  cancelEdit(): void {
    this.editingId = null;
    this.form.reset({name: '', url: '', token: '', events: '', is_enabled: true});
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const payload: WebhookSubscriber = {
      name: raw.name.trim(),
      url: raw.url.trim(),
      token: raw.token?.trim() ?? '',
      events: raw.events.split(',').map((e: string) => e.trim()).filter((e: string) => e.length > 0),
      is_enabled: raw.is_enabled,
    };
    if (payload.events.length === 0) {
      this.form.get('events')?.setErrors({required: true});
      return;
    }
    this.saving = true;
    const obs = this.editingId
      ? this.webhookService.update(this.editingId, payload)
      : this.webhookService.create(payload);
    obs.subscribe({
      next: () => {
        this.saving = false;
        this.cancelEdit();
        this.load();
      },
      error: () => {
        this.errorService.handle(this.translate.instant('errors.saveWebhook'));
        this.saving = false;
        this.cdr.markForCheck();
      },
    });
  }

  delete(sub: WebhookSubscriber): void {
    if (!sub.id) return;
    const data: DialogData = {
      title: this.translate.instant('webhooks.deleteTitle'),
      content: this.translate.instant('webhooks.deleteContent', {name: sub.name}),
      buttonYes: this.translate.instant('webhooks.deleteYes'),
      buttonNo: this.translate.instant('webhooks.deleteNo'),
      checkboxes: [],
    };
    const ref = this.dialog.open(BasicDialogComponent, {width: '320px', data});
    ref.afterClosed().subscribe((result) => {
      if (result !== 'yes') return;
      this.webhookService.delete(sub.id!).subscribe({
        next: () => this.load(),
        error: () => this.errorService.handle(this.translate.instant('errors.deleteWebhook')),
      });
    });
  }

  eventsLabel(sub: WebhookSubscriber): string {
    return sub.events.join(', ');
  }
}
