import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardActions, MatCardAvatar, MatCardContent, MatCardHeader, MatCardSubtitle, MatCardTitle } from '@angular/material/card';
import { MatIcon } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { AccountService } from '../service/account.service';

/** Where drivers manage their charging; shares the Firebase project with the console. */
export const DRIVER_APP_URL = 'https://app.wattbrews.me';

/** StaffOnly is what a signed-in user who is neither admin nor operator sees instead of the console. */
@Component({
  selector: 'app-staff-only',
  templateUrl: './staff-only.html',
  styleUrl: './staff-only.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCard, MatCardHeader, MatCardAvatar, MatCardTitle, MatCardSubtitle, MatCardContent, MatCardActions, MatIcon, MatButton, TranslatePipe],
})
export class StaffOnly {
  private readonly accountService = inject(AccountService);
  private readonly user = toSignal(this.accountService.user$, { initialValue: null });

  protected readonly appUrl = DRIVER_APP_URL;
  protected readonly displayName = computed(() => {
    const u = this.user();
    return u ? u.name || u.username : '';
  });

  protected logout(): void {
    this.accountService.logout();
  }
}
