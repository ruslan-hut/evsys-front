import { Component, OnInit, AfterContentChecked, ChangeDetectionStrategy, ChangeDetectorRef, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from "@angular/router";
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { AsyncPipe } from '@angular/common';
import { ErrorService } from "../../../service/error.service";
import { AccountService } from "../../../service/account.service";
import { environment } from "../../../../environments/environment";
import { MatToolbar } from '@angular/material/toolbar';

import { MatIconButton, MatButton } from '@angular/material/button';
import { MatMenuTrigger, MatMenu, MatMenuItem } from '@angular/material/menu';
import { MatIcon } from '@angular/material/icon';
import { MatDivider } from '@angular/material/divider';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { LanguageService } from '../../../service/language.service';
import { ShortcutService } from '../../../service/shortcut.service';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.css'],
  imports: [MatToolbar, MatIconButton, MatButton, MatMenuTrigger, MatIcon, MatMenu, MatMenuItem, MatDivider, AsyncPipe, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderComponent implements OnInit, AfterContentChecked {
  private readonly router = inject(Router);
  readonly errorService = inject(ErrorService);
  private readonly accountService = inject(AccountService);
  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly translate = inject(TranslateService);
  private readonly languageService = inject(LanguageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly shortcuts = inject(ShortcutService);

  title = 'WattBrews';
  username = '';
  menuEnabled = false;

  isAdmin = false;
  /** Admin role proper: some pages are closed to operators. */
  isAdminRole = false;
  isHandset$ = this.breakpointObserver.observe(Breakpoints.Handset);

  /** Routes that light up each top-level nav group. */
  private static readonly MONITORING_ROUTES = ['/overview', '/dashboard', '/statistic', '/reports', '/export'];
  private static readonly MANAGE_ROUTES = ['/users', '/user-tags', '/mail-subscriptions', '/ai-analysis', '/webhooks', '/log/', '/payment-retries'];

  /** True when the current URL belongs to this nav destination. */
  isActive(route: string): boolean {
    return this.router.url.startsWith(route);
  }

  isMonitoringActive(): boolean {
    return HeaderComponent.MONITORING_ROUTES.some(route => this.isActive(route));
  }

  isManageActive(): boolean {
    return HeaderComponent.MANAGE_ROUTES.some(route => this.isActive(route));
  }

  openCommandPalette(): void {
    this.shortcuts.openPalette();
  }

  /** Shown on the palette button: ⌘K on Apple platforms, Ctrl K elsewhere. */
  get paletteHint(): string {
    const isApple = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    return isApple ? '⌘K' : 'Ctrl K';
  }

  get privacyLink(): string {
    return `/privacy/${this.languageService.current}`;
  }

  get termsLink(): string {
    return `/terms/${this.languageService.current}`;
  }

  navigateTo(destination: string) {
    this.router.navigateByUrl(destination).then(r => {
      if (!r) {
        this.errorService.handle(this.translate.instant('errors.navigationFailed', {target: destination}));
      }
    }
    );
  }

  logout() {
    this.accountService.logout();
  }

  ngOnInit(): void {
    this.accountService.user$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(user => {
      if (user) {
        if (user.name) {
          this.username = user.name;
        } else {
          this.username = user.username;
        }
        this.isAdmin = (user.role === environment.admin || user.role === environment.operator);
        this.isAdminRole = user.role === environment.admin;
      } else {
        this.username = '';
        this.isAdmin = false;
        this.isAdminRole = false;
      }
      this.cdr.markForCheck();
    })
  }

  ngAfterContentChecked(): void {
    this.menuEnabled = !this.router.url.includes('/points-form');
  }

  openUserProfile(): void {
    this.router.navigate(['/user-profile']).then(r => {
      if (!r) {
        this.errorService.handle(this.translate.instant('errors.navigationUserProfile'));
      }
    }
    );
  }
}
