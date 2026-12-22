import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatHint, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subscription, filter } from 'rxjs';

import { isRejected, serverMessage } from '../../helpers/error.interceptor';
import { Badge } from '../../kit/badge';
import { Icon } from '../../kit/icon';
import { DatePipe } from '../../kit/pipes';
import { DialogData } from '../../models/dialog-data';
import { StationPasswordStatus } from '../../models/station-password-status';
import { StationPasswordService } from '../../service/station-password.service';
import { BasicDialogComponent } from '../dialogs/basic/basic-dialog.component';
import { PASSWORD_MAX_LENGTH, generateStationPassword, isValidStationPassword } from './password-rules';

/** Where charge points connect with TLS; the password is checked there. */
const OCPP_URL = 'wss://cs.wattbrews.me/ws/';

/**
 * StationPassword sets the OCPP password of a charge point. The server keeps
 * only a hash, so the password can be seen and copied only until the page is
 * left; it must not go to storage, the URL or the console. For admins: the
 * parent does not render it for anyone else.
 */
@Component({
  selector: 'app-station-password',
  templateUrl: './station-password.html',
  styleUrl: './station-password.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule, RouterLink, TranslatePipe,
    MatButton, MatIconButton, MatFormField, MatLabel, MatHint, MatSuffix, MatInput, MatProgressBar,
    Badge, Icon, DatePipe,
  ],
})
export class StationPassword {
  private readonly passwords = inject(StationPasswordService);
  private readonly clipboard = inject(Clipboard);
  private readonly dialog = inject(MatDialog);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly chargePointId = input.required<string>();

  protected readonly maxLength = PASSWORD_MAX_LENGTH;
  protected readonly status = signal<StationPasswordStatus | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly password = signal('');
  protected readonly visible = signal(false);
  protected readonly saving = signal(false);
  /** The password in the field is the one that was saved. */
  protected readonly saved = signal(false);
  /** null until a save fails, then the server's explanation, which may be empty. */
  protected readonly saveError = signal<string | null>(null);
  /** The save got no definite answer, so the password may have changed. */
  protected readonly saveUnknown = signal(false);
  protected readonly copied = signal<boolean | null>(null);

  protected readonly tooLong = computed(() => this.password().length > PASSWORD_MAX_LENGTH);
  protected readonly canSave = computed(
    () => isValidStationPassword(this.password()) && !this.loading() && !this.saving() && !this.saved(),
  );
  protected readonly wsUrl = computed(() => OCPP_URL + this.chargePointId());

  private request?: Subscription;

  constructor() {
    effect(onCleanup => {
      const id = this.chargePointId();
      this.setPassword('');
      this.visible.set(false);
      this.saving.set(false);
      this.load(id);
      onCleanup(() => this.request?.unsubscribe());
    });
  }

  private load(id: string): void {
    this.status.set(null);
    this.loadFailed.set(false);
    this.loading.set(true);
    this.request = this.passwords.status(id).subscribe({
      next: status => {
        this.status.set(status);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected setPassword(password: string): void {
    this.password.set(password);
    this.saved.set(false);
    this.saveError.set(null);
    this.saveUnknown.set(false);
    this.copied.set(null);
  }

  protected generate(): void {
    this.setPassword(generateStationPassword());
    this.visible.set(true);
  }

  protected copy(): void {
    this.copied.set(this.clipboard.copy(this.password()));
  }

  protected save(): void {
    if (!this.canSave()) return;
    // An unknown state may hide a password in use, so it is confirmed too.
    if (this.status()?.is_set === false) {
      this.send();
      return;
    }
    const id = this.chargePointId();
    const data: DialogData = {
      title: this.translate.instant('stationPassword.replaceTitle'),
      content: this.translate.instant('stationPassword.replaceText'),
      buttonYes: this.translate.instant('stationPassword.replaceButton'),
      buttonNo: this.translate.instant('common.cancel'),
      checkboxes: [],
    };
    this.dialog
      .open(BasicDialogComponent, { width: '100%', maxWidth: '420px', data })
      .afterClosed()
      .pipe(
        filter(result => result === 'yes' && id === this.chargePointId()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.send());
  }

  private send(): void {
    const id = this.chargePointId();
    this.saving.set(true);
    this.saveError.set(null);
    this.saveUnknown.set(false);
    this.request = this.passwords.set(id, this.password()).subscribe({
      next: status => {
        this.status.set(status);
        this.loadFailed.set(false);
        this.saving.set(false);
        this.saved.set(true);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        if (isRejected(err)) {
          this.saveError.set(serverMessage(err));
          return;
        }
        this.saveUnknown.set(true);
        this.load(id);
      },
    });
  }
}
