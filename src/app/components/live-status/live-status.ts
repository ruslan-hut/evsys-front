import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslatePipe } from '@ngx-translate/core';

import { Icon } from '../../kit/icon';

/**
 * LiveStatus is the page header's freshness note: a pulsing "Live" while the
 * page keeps itself current, the time of the last update, or a failure.
 */
@Component({
  selector: 'app-live-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, MatTooltip, TranslatePipe, Icon],
  template: `
    @if (failed()) {
      <gk-icon name="cloud_off" [size]="16" class="error" />
      <span class="compact-hide">{{ failedKey() | translate }}</span>
    } @else if (updatedAt(); as at) {
      @if (live()) {
        <span class="live" [matTooltip]="hint()">
          <span class="live-dot" aria-hidden="true"></span><span class="compact-hide">{{ 'overview.live' | translate }}</span>
        </span>
      }
      <span class="compact-hide">{{ 'overview.updated' | translate }}</span>
      <span class="num">{{ at | date: 'HH:mm:ss' }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      font-size: var(--text-sm);
      color: var(--color-text-muted);
    }
    .error {
      color: var(--status-fault);
    }
    .live {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      margin-right: var(--space-2);
      color: var(--status-ok);
      font-weight: var(--weight-medium);
    }
    /* The page is kept current: a pulse says so. Reduced motion is handled
       globally and leaves a still dot. */
    .live-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--status-ok);
      animation: live-pulse 2s ease-in-out infinite;
    }
    @keyframes live-pulse {
      0%,
      100% {
        opacity: 1;
      }
      50% {
        opacity: 0.25;
      }
    }
    @media (max-width: 600px) {
      .compact-hide {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    }
  `,
})
export class LiveStatus {
  readonly live = input(false);
  readonly failed = input(false);
  /** Translation key shown while failed. */
  readonly failedKey = input('overview.updateFailed');
  readonly updatedAt = input<Date | null>(null);
  /** Tooltip on the live mark: how the page keeps current. */
  readonly hint = input('');
}
