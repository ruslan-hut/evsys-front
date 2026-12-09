import { Component, OnInit, ChangeDetectionStrategy, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { filter, map, merge, take } from 'rxjs';

import { CommandPaletteComponent } from './components/ui/command-palette/command-palette.component';
import { ShortcutService } from './service/shortcut.service';

import { SnackBarComponent } from './components/snack-bar/snack-bar.component';
import { OfflineBannerComponent } from './components/offline-banner/offline-banner.component';
import { AccountService } from './service/account.service';
import { PwaUpdateService } from './service/pwa-update.service';
import { ThemeService } from './service/theme.service';
import { AppLanguage, LanguageService } from './service/language.service';
import { environment } from '../environments/environment';
import { Icon } from './kit/icon';
import { Segmented } from './kit/segmented';
import { NavItem, Shell } from './kit/shell';
import { NAV, canSee } from './shell/nav';
import { LocationSwitcher } from './shell/location-switcher';

// Routes that render without the console frame
const BARE_ROUTES = ['/account/login', '/account/register', '/oauth/authorize'];

// Routes that don't require authentication
const PUBLIC_ROUTES = [
  '/account/login',
  '/account/register',
  '/privacy',
  '/terms',
  '/company-info'
];

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    SnackBarComponent,
    OfflineBannerComponent,
    Shell,
    Icon,
    Segmented,
    LocationSwitcher,
    MatButtonModule,
    MatTooltip,
    TranslatePipe,
  ],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onKeydown($event)'
  }
})
export class AppComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly accountService = inject(AccountService);
  private readonly pwaUpdateService = inject(PwaUpdateService); // Inject to initialize update checks
  protected readonly themeService = inject(ThemeService);
  protected readonly languageService = inject(LanguageService);
  private readonly translate = inject(TranslateService);
  private readonly shortcuts = inject(ShortcutService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  title = 'WattBrews';
  showHeader = signal(true);

  protected readonly user = toSignal(this.accountService.user$, { initialValue: null });
  protected readonly lang = toSignal(this.languageService.current$, { initialValue: this.languageService.current });
  protected readonly effectiveTheme = toSignal(this.themeService.effectiveTheme$, {
    initialValue: this.themeService.getEffectiveTheme(),
  });
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  // Re-render translated labels when the language or its table changes.
  private readonly i18nTick = toSignal(merge(this.translate.onLangChange, this.translate.onTranslationChange).pipe(map(() => Date.now())), {
    initialValue: 0,
  });

  /** The console frame wraps every signed-in page except the sign-in flows. */
  protected readonly framed = computed(() => {
    const path = this.url().split('?')[0];
    return !!this.user() && !BARE_ROUTES.some((r) => path.startsWith(r));
  });

  protected readonly staff = computed(() => {
    const role = this.user()?.role;
    return role === environment.admin || role === environment.operator;
  });

  protected readonly displayName = computed(() => {
    const u = this.user();
    return u ? u.name || u.username : '';
  });

  protected readonly nav = computed<NavItem[]>(() => {
    this.i18nTick();
    const staff = this.staff();
    const admin = this.user()?.role === environment.admin;
    const t = (key: string) => this.translate.instant(key);
    const items: NavItem[] = [];
    for (const section of NAV) {
      const entries = section.entries
        .filter((e) => canSee(e.access, staff, admin))
        .map((e) => ({ id: e.id, label: t(e.labelKey), icon: e.icon, link: e.route }));
      if (entries.length === 0) continue;
      if (section.labelKey) {
        items.push({ id: section.id, label: t(section.labelKey), children: entries });
      } else {
        items.push(...entries);
      }
    }
    return items;
  });

  protected readonly languageOptions = this.languageService.supported.map((l) => ({ value: l, label: l.toUpperCase() }));

  /** Shown on the search button: ⌘K on Apple platforms, Ctrl K elsewhere. */
  protected readonly paletteHint = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘K' : 'Ctrl K';

  private paletteRef: MatDialogRef<CommandPaletteComponent> | null = null;

  constructor() {
    this.languageService.init();

    this.shortcuts.paletteToggled$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.togglePalette());

    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.activatedRoute.root),
      map(route => {
        while (route.firstChild) {
          route = route.firstChild;
        }
        return route;
      }),
      filter(route => route.outlet === 'primary'),
      map(route => route.snapshot),
      map(snapshot => snapshot.queryParamMap)
    ).subscribe(queryParamMap => {
      if (queryParamMap.has('header')) {
        this.showHeader.set(queryParamMap.get('header') !== 'false');
      }
    });
  }

  ngOnInit(): void {
    // Wait for auth initialization to complete, then redirect if not logged in
    this.accountService.authReady$.pipe(take(1)).subscribe(() => {
      if (!this.accountService.userValue && !this.isPublicRoute()) {
        this.router.navigate(['/account/login']);
      }
    });
  }

  private isPublicRoute(): boolean {
    // Use window.location.pathname as router.url may not be ready during initial load
    const currentUrl = window.location.pathname;
    return PUBLIC_ROUTES.some(route => currentUrl.startsWith(route));
  }

  protected setLanguage(lang: AppLanguage | undefined): void {
    if (lang) this.languageService.setLanguage(lang);
  }

  protected toggleTheme(): void {
    this.themeService.setTheme(this.effectiveTheme() === 'dark' ? 'light' : 'dark');
  }

  protected openPalette(): void {
    this.shortcuts.openPalette();
  }

  protected logout(): void {
    this.accountService.logout();
  }

  onKeydown(event: KeyboardEvent): void {
    // Shortcuts are for signed-in operators; the login screen keeps its keys.
    if (!this.accountService.userValue) {
      return;
    }
    if (this.shortcuts.handleKeydown(event)) {
      event.preventDefault();
    }
  }

  private togglePalette(): void {
    if (this.paletteRef) {
      this.paletteRef.close();
      return;
    }

    this.paletteRef = this.dialog.open(CommandPaletteComponent, {
      width: '560px',
      maxWidth: '94vw',
      position: { top: '10vh' },
      autoFocus: true,
      restoreFocus: true,
      panelClass: 'command-palette-panel'
    });

    this.paletteRef.afterClosed().subscribe(() => {
      this.paletteRef = null;
    });
  }
}
