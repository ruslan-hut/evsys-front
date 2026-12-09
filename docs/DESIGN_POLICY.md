# WattBrews Design Policy

Design standards for the WattBrews (EvSys Front) operator console.

**`src/styles.css` is the single source of truth.** Every value in this document
is transcribed from it. If the two ever disagree, the stylesheet is right and
this file is stale — fix it.

---

## Design Philosophy

This is a console for technicians and operators who keep it open all day, not a
marketing surface. The visual direction follows from that.

### Core Principles

1. **Density** — Fit more real information on screen. Whitespace is tuned for
   scanning rows of live data, not for editorial breathing room.
2. **Calm** — Colour carries meaning and nothing else. A screen with no problems
   on it should look quiet.
3. **Legibility** — Numbers align, timestamps are monospaced, labels stay out of
   the way of values.
4. **Consistency** — Same patterns, tokens and behaviours everywhere.
5. **Responsiveness** — Mobile-first, with desktop earning its extra width by
   showing more data rather than the same data larger.

### Visual identity

A light, flat console shared with gok-pi: a side menu on a pale background,
white cards with a 1px border and no shadow, Fira Sans for text, Fira Sans
Condensed for headings and labels, Fira Mono for IDs, timestamps and numbers.
Tabular numerals (`tnum`, `zero`) are on globally so meter values, IDs and
currency align in columns.

---

## Kit and Shell

### The kit

`src/app/kit/` is a copy of gok-pi's `web/ui/src/app/kit` at `d9f8865`. Every
file starts with a comment naming its source. The two copies are synced **by
hand, in both directions** — there is no shared package.

- Fix a kit bug in both repos, or note it on the Pulso task that owns the work.
- A change made only here must be noted on that task, so the next sync does not
  lose it. Current local change: the `[gkShellTop]` slot in `shell.html`, which
  holds the location switcher.
- Import kit files directly (`kit/table`, `kit/badge`), not through the barrel.

| Piece | Use |
|---|---|
| `gk-page-header` | The page's H1. `title`, `subtitle`; `[gkPageMeta]` slot beside the title (live/online badge); default content is the actions, right-aligned |
| `gk-table` + `gkCell` | Every list. Inputs: `rows`, `columns`, `trackBy`, `compact`, `clickable`, `pageSize` (50), `total`/`page` for server paging, `loading`, `emptyText`, `rowClass`. Outputs: `rowClick`, `pageChange`. No sorting — order rows in the component |
| `gk-badge` | Status words. `status`: `ok`, `active`, `warning`, `fault`, `offline` (+ `charge`, `discharge`, `grid`, `pv`); `[dot]` for a leading dot |
| `gk-date-range` | The one period picker. ISO `[(start)]` / `[(end)]`, `label`. `toISODate` / `fromISODate` convert |
| `gk-icon` | Icons from the sprite, `name` and `size` |
| `gk-segmented`, `gk-time`, `gk-empty` | Segmented toggle, relative time, empty state |
| Pipes | `kw`, `kwh`, `num`, `eur`, `pct`, `signed`, `gkDate` (`date`, `datetime`, `time`, `time-seconds`, `day-month`, `weekday`) |

`TableColumn` is `{key, label, unit?, numeric?, width?, hideOnMobile?}`.
Column labels come from `translate.stream([...])` through `toSignal` so they
follow the language switch. On a phone the table turns each row into a card;
`hideOnMobile` drops a column there.

### The shell

The menu is `src/app/shell/nav.ts` — sections, items, icons, roles. A page that
is not in the menu must be reachable from one that is (the station page tabs,
a row click, a back link). On a phone the menu is a drawer.

Profile, theme, language, logout and legal links sit at the bottom of the menu.

### Location switcher

`LocationScope` (`shell/location-scope.ts`) is the console-wide location
filter. The value lives in `?loc=` and localStorage; with neither, it is the
profile's default location; `''` is the whole network.

- A page opts in with route data `SCOPED`. Elsewhere (users, RFID, webhooks,
  mail) the switcher is shown disabled.
- Pages with a server filter pass `scope.id()` as `location_id` (reports,
  transactions, logs). Pages without one filter on the client with
  `scope.chargePointIds()` (station list, payment retries, smart charging).
- Reload on change: `toObservable(computed(query))` → `debounceTime` →
  `switchMap`, never a Load button.

### Page anatomy

```html
<a class="back" routerLink="/users">            <!-- detail and form pages only -->
  <gk-icon name="arrow_back" [size]="16" /> {{ 'nav.users' | translate }}
</a>
<gk-page-header [title]="…" [subtitle]="…">     <!-- always: the H1 -->
  <button matButton="filled">…</button>          <!-- page actions -->
</gk-page-header>
<div class="filters">…</div>                     <!-- outline fields, gk-date-range -->
<div class="progress">@if (loading()) { <mat-progress-bar mode="indeterminate" /> }</div>
<section class="card card-flush">
  <div class="card-header"><h2 class="card-title">…</h2></div>
  <gk-table …>…</gk-table>
</section>
```

- Content is left-aligned with the H1 — no centred `max-width` containers with
  their own padding; the shell pads the page.
- The progress slot keeps a fixed 4px height so the page does not jump.
- `.card` is a padded surface, `.card-flush` an unpadded one for tables.

---

## Tokens

### Spacing

A 4px grid, exposed as numeric primitives with named aliases layered on top.
Prefer the named alias when one fits; reach for the primitive when it doesn't.

| Token | Value | | Alias | Resolves to |
|---|---|---|---|---|
| `--space-05` | 2px | | `--spacing-xs` | 4px |
| `--space-1` | 4px | | `--spacing-sm` | 8px |
| `--space-2` | 8px | | `--spacing-md` | 12px |
| `--space-3` | 12px | | `--spacing-lg` | 20px |
| `--space-4` | 16px | | `--spacing-xl` | 28px |
| `--space-5` | 20px | | | |
| `--space-6` | 24px | | | |
| `--space-7` | 28px | | | |
| `--space-8` | 32px | | | |

`--space-05` (2px) exists only for badge padding, which is sub-grid by design.

### Radius

| Token | Value | Usage |
|---|---|---|
| `--radius-xs` | 3px | Inline chips, tight markers |
| `--radius-sm` | 4px | Badges, small controls |
| `--radius` | 8px | Cards, panels, dialogs |
| `--radius-md`, `--radius-lg` | 8px | Aliases of `--radius` |
| `--radius-pill` | 999px | Pill-shaped chips |
| `--radius-circle` | 50% | Status dots, avatars |

`--card-border-radius` is an alias of `--radius-md`.

### Typography

| Token | Value | Usage |
|---|---|---|
| `--text-2xs` | 10px | Badges |
| `--text-xs` | 11px | Timestamps, meta |
| `--text-sm` | 12px | Labels, captions |
| `--text-md` | 13px | Secondary body |
| `--text-base` | 14px | Body (matches `body` font-size) |
| `--text-lg` | 16px | Subsection heading |
| `--text-xl` | 18px | Section heading |
| `--text-2xl` | 22px | Page title |
| `--text-3xl` | 28px | Connector number |
| `--text-4xl` | 28px | Hero metric |

| Token | Value |
|---|---|
| `--weight-regular` | 400 |
| `--weight-medium` | 500 |
| `--weight-semibold` | 600 |
| `--leading-tight` | 1.25 |
| `--leading-base` | 1.45 |
| `--leading-relaxed` | 1.6 |

**Families**

- `--font-sans` — Fira Sans, system stack
- `--font-condensed` — Fira Sans Condensed (headings, card titles, section labels)
- `--font-mono` — Fira Mono, SF Mono, Menlo
- `--font-display` — alias of `--font-sans`, kept for older stylesheets

Monospace is applied automatically to `.mono`, `code`, `kbd`, `samp`, `pre`,
`.cell-id`, `.timestamp`, `.meter-value`, `.currency`, `.numeric` and
`td.numeric`. Use those classes rather than setting `font-family` by hand.

### Icon sizes

Icon sizing is a separate scale from the type scale. Never size an icon with a
`--text-*` token.

| Token | Value |
|---|---|
| `--icon-xs` | 16px |
| `--icon-sm` | 18px |
| `--icon-md` | 20px |
| `--icon-lg` | 24px (Material default) |

### Motion

| Token | Value | Usage |
|---|---|---|
| `--duration-instant` | 80ms | Press feedback |
| `--duration-fast` | 140ms | Hover, focus |
| `--duration-base` | 220ms | Most transitions |
| `--duration-slow` | 380ms | Entrances, state arrivals |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Default |
| `--ease-emphasized` | `cubic-bezier(0.05, 0.7, 0.1, 1)` | Entrances |
| `--ease-exit` | `cubic-bezier(0.3, 0, 1, 1)` | Exits |

A global `prefers-reduced-motion: reduce` block collapses all animation and
transition durations to 1ms. Do not re-implement that per component.

### Layout

| Token | Value |
|---|---|
| `--card-margin` | 10px |
| `--header-height-mobile` | 52px |
| `--header-height-desktop` | 56px |
| `--touch-target-min` | 40px |
| `--elevation-1` | `0 1px 2px rgba(15,23,42,.04), 0 1px 3px rgba(15,23,42,.06)` |
| `--elevation-2` | `0 2px 4px rgba(15,23,42,.05), 0 4px 12px rgba(15,23,42,.06)` |

Breakpoint tokens (`--breakpoint-xs` 400px, `-sm` 600px, `-md` 900px, `-lg`
1200px) document the scale but cannot be used in media queries — CSS custom
properties don't work there. Write the px value and keep it in step with the
token.

---

## Colour

**Always use tokens. Never write a hex value in component CSS.** There are
currently zero hex literals outside `styles.css`; keep it that way.

### Light theme

| Purpose | Token | Value |
|---|---|---|
| Primary | `--color-primary` | `#1e3a8a` |
| Primary dark | `--color-primary-dark` | `#1e293b` |
| Accent | `--color-accent` | `#0284c7` |
| On primary | `--color-on-primary` | `#ffffff` |
| Text primary | `--color-text-primary` | `#0f172a` |
| Text secondary | `--color-text-secondary` | `#475569` |
| Text muted | `--color-text-muted` | `#64748b` |
| Border | `--color-border` | `#d4dae3` |
| Border light | `--color-border-light` | `#e8ecf2` |
| Background | `--color-background` | `#f1f4f8` |
| Background light | `--color-background-light` | `#f7f9fc` |
| Surface | `--color-surface` | `#ffffff` |
| Focus ring | `--color-focus-ring` | `rgba(2,132,199,.35)` |

### Status

| Purpose | Token | Light | Dark |
|---|---|---|---|
| Success / online | `--color-success`, `--color-online` | `#059669` | `#34d399` |
| Warning | `--color-warning` | `#d97706` | `#fbbf24` |
| Error | `--color-error` | `#dc2626` | `#f87171` |
| Offline / neutral | `--color-offline` | `#94a3b8` | `#64748b` |
| On error | `--color-on-error` | `#ffffff` | `#2e0a0a` |
| Error container | `--color-error-container` | `#fee2e2` | `#2e0a0a` |
| On error container | `--color-on-error-container` | `#991b1b` | `#fca5a5` |

### Badges and roles

| Purpose | Token | Light | Dark |
|---|---|---|---|
| Active bg / text | `--color-status-active-bg` / `-text` | `#dbeafe` / `#1e40af` | `#172554` / `#93c5fd` |
| Finished bg / text | `--color-status-finished-bg` / `-text` | `#d1fae5` / `#065f46` | `#064e3b` / `#6ee7b7` |
| Admin | `--color-role-admin` | `#b91c1c` | `#f87171` |
| Operator | `--color-role-operator` | `#1e40af` | `#60a5fa` |
| Other roles | `--color-role-default` | `#64748b` | `#94a3b8` |

### Connector status

| State | Foreground | Background |
|---|---|---|
| Available | `--color-connector-available` | `--color-connector-available-bg` |
| Occupied | `--color-connector-occupied` | `--color-connector-occupied-bg` |
| Charging | `--color-connector-charging` | `--color-connector-charging-bg` |
| Error | `--color-connector-error` | `--color-connector-error-bg` |

Use these for anything showing connector or charge point state. Do not invent
ad-hoc green/yellow/red classes.

### Charts

| Purpose | Token | Light | Dark |
|---|---|---|---|
| Series being read | `--color-chart-series` | `--color-primary` | `--color-primary` |
| Period compared against | `--color-chart-reference` | `#64748b` | `#94a3b8` |

One series, one colour: a bar per month carries no categorical meaning, so the
monthly charts are single-hued and take the same ink as the metric values above
them. Categorical colour is for charts where the categories differ in kind —
per-user and per-charger breakdowns — and there it comes from the component's
`scheme`.

A comparison series is an annotation, not a rival: graphite, dashed, drawn over
the bars with a knockout so it stays readable without raising its voice.
Direction of change is carried by the sign on the number, never by green and
red — those mean online and faulted here.

ngx-charts takes colours as JS strings and cannot read a custom property, so
chart components apply these tokens through CSS instead (a CSS `fill` or
`stroke` beats the attribute the library writes). See
`bar-line-chart.component.css`.

### Action buttons

`--color-action` / `--color-action-hover` for standard actions,
`--color-action-warn` / `--color-action-warn-hover` for destructive ones.

### Status palette

One palette for every status in the app, behind `gk-badge`:

| Status | Token (fg / bg) | Meaning |
|---|---|---|
| `ok` | `--status-ok` / `-bg` | Online, accepted, delivered |
| `active` | `--status-active` / `-bg` | Charging, in progress, operator |
| `warning` | `--status-warning` / `-bg` | Degraded, pending, not configured |
| `fault` | `--status-fault` / `-bg` | Error, failed, admin |
| `offline` | `--status-offline` / `-bg` | Offline, disabled, plain user |

Map a domain value to a status in one exported function next to the component
(`connectorStatus`, `levelStatus`, `roleStatus`, `uptimeStatus`) and test it.

`ThemeService.applyTheme()` writes the page background (`--color-bg`) into
`<meta name="theme-color">`; the values are duplicated there by necessity.

---

## Dark Theme

Three modes: **auto** (follows the OS), **light**, **dark**. Managed by
`ThemeService`, persisted in `localStorage` under `theme-preference`, changed in
**User Profile > Appearance**.

### How it works

1. `ThemeService` resolves the mode to an effective theme and toggles a single
   `.dark-theme` class on `<html>`. `auto` is always resolved to an explicit
   class — it is never left to CSS.
2. An inline script in `index.html` applies the same class before first paint to
   prevent a flash of the wrong theme.
3. `.dark-theme` redefines the `--color-*` tokens. Nothing else.
4. `color-scheme` is set to `light` on `:root` and `dark` on `.dark-theme`, so
   native scrollbars, form controls and the like follow the theme for free.

### Developer notes

- Use `--color-*` tokens and dark theme works automatically. There is no reason
  to write a `.dark-theme` rule in a component stylesheet.
- The only `.dark-theme` descendant rules that remain in `styles.css` target
  ngx-charts (a third party that doesn't read our tokens) and bare native
  elements. Don't add more.

---

## Angular Material

The app uses the **modern token-based** prebuilt theme
(`@angular/material/prebuilt-themes/azure-blue.css`), not the legacy M2
`indigo-pink` theme.

`styles.css` contains a **Material System Token Bridge** section that maps
Material's `--mat-sys-*` system tokens onto our design tokens — colour, type
scale, corners and elevation. Because the bridge is declared once on `:root` and
its values are `var(--color-*)` references, it follows the active theme
automatically.

**This means you should not need per-component Material overrides.** If a
Material component looks wrong:

1. Find the `--mat-sys-*` token it reads.
2. Fix the mapping in the bridge.
3. Only if that genuinely can't express it, write a scoped override — and say
   why in a comment.

Adding a `--mdc-*` or `--mat-*` component-level override to a component
stylesheet is the thing this bridge exists to prevent.

---

## Component Patterns

### Lists

- `gk-table` for every list, inside `<section class="card card-flush">`.
- 50 rows per page — the table's default. With server paging, pass `total`
  and `page` and handle `pageChange`.
- A text filter and a count (`users.count`, `logs.count`…) above the table.
- A row with one obvious destination is `[clickable]="true"` + `(rowClick)`.
- Don't write a second mobile layout — the table already collapses to cards.

### Row and card actions

**Rows and cards never show a strip of action buttons.** A row of four icon
buttons repeated down a table is most of the visual noise in a dense list, and
the icons are guesswork without tooltips. The rule is decided by how many
actions the row actually has:

| Actions | Treatment |
|---|---|
| 0 | Nothing. The row is inert. |
| 1 | The row or card itself is clickable and performs it. No button at all. |
| 2+ | A single `more_vert` overflow menu with labelled entries. |

Count the actions **for the current user** — role-gating changes the answer. The
charge point card is a menu for an admin, a single click target for a role with
one action, and inert for a plain user.

**Two or more — use `app-row-actions`:**

```html
<app-row-actions [actions]="actionsFor(row)" [forLabel]="row.username" />
```

```typescript
actionsFor(row: User): RowAction[] {
  return [
    { labelKey: 'actions.edit', icon: 'edit', run: () => this.edit(row) },
    { labelKey: 'actions.delete', icon: 'delete', warn: true, run: () => this.delete(row) }
  ];
}
```

Labels come from the shared `actions.*` i18n group and stay short — the row is
already the context, so "Edit", not "Edit user {{username}}". Destructive
entries set `warn: true` and go last. The component renders nothing when given
one action or none, which is what makes the single-action case fall through to
a clickable row.

**Exactly one — make the row clickable:**

```html
<tr mat-row *matRowDef="let row; columns: displayedColumns"
    class="row-clickable"
    tabindex="0"
    (click)="viewDetails(row.id)"
    (keydown.enter)="onRowActivate($event, row.id)"
    (keydown.space)="onRowActivate($event, row.id)"></tr>
```

Drop `'actions'` from `displayedColumns` — the column has nothing left in it.

Rules for clickable rows:

- Always pair the click with `tabindex="0"` and Enter/Space handlers. A click
  target that the keyboard can't reach is not an action, it's a trap.
- `.row-clickable` supplies the hover and focus treatment. Don't hand-roll it.
- **Anything interactive nested inside must call `stopPropagation()`**, or it
  fires the row action too. `app-row-actions` does this on its trigger;
  `connector.component.ts` does it in `openInfo()`.
- An expansion panel header already uses its click to expand. Put the clickable
  target on the panel body instead, with a visible affordance — see
  `.transaction-open` in `transactions-list`.

**Status is not an action.** An icon that reports a state belongs next to the
data it describes, not in an actions column. The transaction retry marker sits
beside the transaction id as a plain `mat-icon` with a tooltip.

`.list-action-btn` remains only for card-level actions that aren't row actions,
such as a panel's refresh button. **Do not** use `color="warn"` on icon buttons
in lists — too aggressive.

### Cards

- `.card` / `.card-flush` sections with `.card-header` and `h2.card-title`.
  Older pages still use `mat-card`, bridged to the same look.
- No outer margin of their own; stack them with the parent's `gap`.
- Don't add borders or shadows — the surface already has one 1px border.

### Forms

- Outline fields (the app default — no `appearance` attribute needed)
- Group related fields under headings
- Submit `matButton="filled"`, cancel `matButton`
- Actions at the bottom, right-aligned
- Layout helpers: `.form-grid`, `.form-row`, `.form-row--inline`,
  `.form-row-two-col`

### Dialogs

- One task per dialog
- `mat-dialog-title` / `mat-dialog-content` / `mat-dialog-actions`
- Destructive confirmations: explicit warning text, red confirm button
- Cancel left, confirm right

### Connector rail

The rail is the app's signature element and the densest thing on screen, so it
has its own rules.

A charge point's connectors render as fixed-width slots in a single row
(`.connector-rail` on the card, `app-connector` per slot). It scrolls
horizontally with snap points when there are more connectors than fit.

- **Status is carried by the top bar and the status word, never by a background
  wash.** A card with six connectors must read as one calm object; down a list
  of forty charge points, only the bars should differ. This is why the slot
  keeps a plain surface background.
- Each status class sets `--slot-accent` and everything else derives from it.
  Adding a status means adding one class with one custom property.
- Readings are monospace with `tnum`/`zero` so numbers line up down the rail.
- Slots are a fixed size, and the list's skeleton block matches that geometry
  so nothing resizes when data lands.
- **Charging is the only animated state in the app.** A session is genuinely in
  progress, so the bar shows energy moving. Every other state is still. Don't
  add a second animated state without a comparably good reason. The one other
  is the live dot on the overview: the page is polling, and the pulse is what
  tells the operator the numbers on screen are current.
- Use standard `scrollbar-width` / `scrollbar-color` rather than `::-webkit-`
  rules — they follow the theme through `color-scheme`.

### Badges

`<gk-badge status="…">` and nothing else; see the status palette. Don't write a
`.status-badge` or a role-coloured span.

### Dates and numbers

- One period picker: `gk-date-range`. No `mat-date-range-input` in pages, no
  preset menus.
- Dates through `gkDate`, energy through `kwh`, power through `kw`, money
  through `eur` (`payment_amount` is in cents — divide first).
- Log timestamps come in two formats (`YYYY-MM-DD HH:mm:ss` and
  `DD-MM-YYYY HH:mm:ss`); run them through `logTime()` before any pipe.

---

## Motion

Motion in this app has one job: tell the operator something changed. Data
arrives over a WebSocket without them asking for it, so a state change that
repaints silently is a change they can miss.

### Global utilities

| Class | Use |
|---|---|
| `.interactive-surface` | Hover/press feedback on clickable cards and rows. Lifts shadow on hover, presses 1px on active. |
| `.state-changed` | Apply briefly when live data changes an item. Fades a ring out over `--duration-slow`. |
| `.skeleton-line`, `.skeleton-block` | Loading placeholders (see above). |

### Rules

1. Every clickable surface gets hover and press feedback. A click with no
   response reads as a broken click.
2. Transition the properties that carry state — `background-color`,
   `border-color`, `color` — so a status change is visible as a change rather
   than an instant repaint.
3. Live updates get `.state-changed`. The animation must finish on its own; do
   not leave a permanent "new" marker that needs dismissing.
4. Use the `--duration-*` and `--ease-*` tokens. Don't write raw ms values.
5. Never animate anything that isn't communicating something. Decorative motion
   is the fastest way to make a dense console feel unreliable.
6. Reduced motion is handled globally — don't re-implement it per component.

### Live state pattern

Components receiving live data derive a *state key* and flag a change when it
moves. See `chargepoint.component.ts` for the reference implementation:

```typescript
effect(() => {
  const key = this.stateKey(this.chargepoint());
  const previous = this.lastStateKey;
  this.lastStateKey = key;
  if (previous === null || previous === key) return;   // first render is not a change
  this.stateChanged.set(true);
  this.resetTimer = setTimeout(() => this.stateChanged.set(false), 1200);
});
```

---

## Keyboard

This is a console people keep open all day. Keyboard access is a primary
interface, not an accessibility afterthought.

| Key | Action |
|---|---|
| `Cmd/Ctrl + K` | Open the command palette |
| `?` | Open the command palette (its footer lists the shortcuts) |
| `/` | Focus the current page's filter input |
| `g` `p` | Charge points |
| `g` `t` | Transactions |
| `g` `o` | Overview |
| `g` `d` | Dashboard |
| `g` `u` | Users |
| `g` `l` | System log |
| `g` `r` | Reports |

### Implementation

`ShortcutService` owns the key handling and the command registry.
`AppComponent` binds `(document:keydown)` and delegates to it.

- Bare-key shortcuts are suppressed while focus is in an `input`, `textarea`,
  `select` or contenteditable. `Cmd/Ctrl + K` is the deliberate exception — the
  palette must be reachable from a focused filter.
- A page that has a filter subscribes to `filterFocusRequested$` and focuses its
  input. Adding a filter to a screen means wiring this up too.
- New destinations go in the `COMMANDS` array in `shortcut.service.ts` with a
  `groupKey` and, if they deserve one, a `hint`. Admin-only entries set
  `adminOnly: true` and are filtered by role.
- The palette is discoverable through the header's search button, which shows
  the platform-correct shortcut. A shortcut nobody can find doesn't exist.

---

## Responsive Design

| Name | Width | Layout |
|---|---|---|
| Mobile | < 600px | Single column; menu as a drawer; tables as cards |
| Tablet portrait | 600–899px | Transitional |
| Tablet landscape | 900–1199px | Two column where useful |
| Desktop | ≥ 1200px | Full tables |

Lists need no breakpoint code — `gk-table` and the shell handle it. Use
`BreakpointObserver` only for a layout change the kit doesn't cover.

Utilities: `.hide-mobile`, `.hide-desktop`.

---

## Icons

Material Icons, used consistently:

| Action | Icon | | Action | Icon |
|---|---|---|---|---|
| Add | `add` | | Settings | `settings` |
| Edit | `edit` | | Menu | `menu` |
| Delete | `delete` | | User | `person` |
| View | `visibility` | | Transactions | `receipt_long` |
| Back | `arrow_back` | | Tags | `local_offer` |
| Search | `search` | | Charge points | `ev_station` |
| Clear | `close` | | Copy | `content_copy` |
| Filter | `filter_list` | | | |

---

## Loading and Empty States

### Loading

**Lists load with skeleton rows.** A list knows the shape of what's coming, so
it should hold that shape instead of collapsing and letting content jump in.
Compose the global `.skeleton-line` (text) and `.skeleton-block` (chips,
thumbnails) primitives into a placeholder that mirrors the real row's geometry —
see `chargepoint-list` for the reference implementation.

```html
@if (loading()) {
  <div class="cp-skeleton-list" aria-busy="true">
    @for (row of skeletonRows; track row) {
      <div class="cp-skeleton-card">
        <div class="skeleton-line skeleton-line--title"></div>
        <div class="skeleton-line"></div>
      </div>
    }
  </div>
}
```

**Everything else uses an indeterminate progress bar** in a fixed-height slot
under the header, so nothing below it moves:

```html
<div class="progress">
  @if (loading()) {
    <mat-progress-bar mode="indeterminate" />
  }
</div>
```

Pass `[loading]` to `gk-table` too, so it holds back the empty-state text until
the first answer arrives.

**Do not** use `mat-spinner` for page or component loading — spinners are for
inline micro-interactions only. Two components still violate this
(`chargepoint-profile`, `chargepoint-config`); they are known debt, not
precedent.

### Empty states

```html
<div class="no-data">No charge points match this filter</div>
```

Say what is empty and, where there's an action available, what to do about it.

---

## Accessibility

1. Visible focus ring on every interactive element — `:focus-visible` is styled
   globally with a 2px `--color-primary` outline at 2px offset
2. Contrast: 4.5:1 normal text, 3:1 large text
3. Touch targets at least `--touch-target-min` (40px); use `.touch-target`
4. `aria-label` on every icon-only button
5. `.sr-only` for screen-reader-only context

---

## CSS Architecture

### Files

- `src/styles.css` — tokens, the Material bridge, utilities, global rules
- `<component>.component.css` — scoped component styles

### Naming

Lowercase with hyphens, prefixed with component context, BEM-ish:
`.user-panel`, `.user-panel-title`, `.user-panel.expanded`.

### Rules

- No hex values outside `styles.css`
- No raw px for spacing, radius, type or icon size where a token exists
- No `.dark-theme` rules in component stylesheets
- No `--mdc-*` / `--mat-*` overrides in component stylesheets — fix the bridge

### `!important`

Only to override Material internals, or on a global utility class that must
always win. Every other use is a specificity bug.

### Known exceptions

A handful of off-grid one-off values survive in component CSS — layout offsets
(44px, 64px, 72px, 80px, 100px) and micro-padding (3px, 5px, 6px, 10px). They
are deliberate one-offs, not a second scale. Don't copy them into new code, and
don't add more.

---

## Anti-Patterns

1. **Heavy borders** — use the global card border and elevation
2. **Multiple font weights on one line**
3. **Colour without meaning** — colour signals state, nothing else
4. **Ad-hoc status colours** — use the connector/status tokens
5. **Inconsistent button styles**
6. **Custom scrollbars** — except a thin standard-property scrollbar on a
   deliberately horizontally-scrolling strip (see `.connector-rail`). Never
   `::-webkit-scrollbar`.
7. **Animation for its own sake** — motion should signal that something changed
8. **All-caps or italics for body text** — uppercase is for badges only

---

## Checklist for New Components

- [ ] `gk-page-header` H1; back link on detail and form pages
- [ ] Lists on `gk-table`, statuses on `gk-badge`, periods on `gk-date-range`
- [ ] Route data `SCOPED` and a `location_id` / client filter if the data
      belongs to a location
- [ ] Labels in en and es
- [ ] Tokens for colour, spacing, radius, type and icon size — no raw values
- [ ] `ChangeDetectionStrategy.OnPush`
- [ ] Mobile and desktop layouts where applicable
- [ ] Row actions follow the count rule: 1 → clickable row, 2+ → `app-row-actions`
- [ ] Clickable rows are keyboard reachable, and nested controls stop propagation
- [ ] `aria-label` on icon-only buttons
- [ ] Empty state handled and worded usefully — and offers a way out when a
      filter caused it
- [ ] Loading uses skeleton rows (lists) or `mat-progress-bar` (everything else)
- [ ] Clickable surfaces carry `.interactive-surface` or their own hover/press
      feedback
- [ ] Live-updating items flag changes with `.state-changed`
- [ ] A filterable screen subscribes to `filterFocusRequested$` for `/`
- [ ] No `.dark-theme` or `--mat-*` overrides in the component stylesheet
- [ ] Verified in both themes
- [ ] Verified at a mobile viewport

---

## Reference Implementations

- **List with server filters and paging**: `transactions-list.component`
- **List with client filter and row actions**: `users.component`
- **Log view with period and CSV export**: `logs/server-log`
- **Report following the location switcher**: `reports/power-analysis`
- **Page with tabs**: `stations/station`
- **Detail view**: `transaction-detail.component`
- **Edit form**: `user-edit.component`

---

*Last updated: December 2026 — side-menu shell, gok-pi kit, location switcher
(P-183).*
