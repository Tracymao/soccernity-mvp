# Web AppShell premium pass (APPSHELL round, pair A1-A, Dev)

Branch `sprint-6/web-appshell-premium`. Decision Log **#773**, register **B-405**, register Section **321**. Code and docs only: no page content, copy, route, API, dependency or colour change. Not merged.

**Numbering.** The brief pre-assigned #742 and Section 309. Both were already taken on `main` (CH-H45 is #742, Section 309). I first used #772, B-404 and Section 320 (the next free on `origin/main` `f6b280d`); CH-H48 then landed on `main` with exactly those numbers, so on merging `main` in, this entry was renumbered to **#773, B-405 and Section 321**. If another branch lands first these need renumbering again.

## 1. What changed

Files (all under `apps/web/src/`): `layout/` `AppShell`, `AuthChrome`, `AuthTopBar`, `Header`, `AccountDropdown`, `NavDrawer`, `Footer`, `HeaderTip.css`; new `layout/SkipLink.tsx`, `layout/useFocusTrap.ts`, `layout/wordmark.css`; `components/BackToTop`. The drawn sizes of the header are unchanged (90px desktop, 64px at 820 and below, 90px auth bar, 44px back-to-top circle).

### Values set

| Thing | Value |
|---|---|
| Wordmark (header, footer, drawer, auth bar) | One class, `.sn-wordmark` in `layout/wordmark.css`: Inter 700, 24px, letter spacing 0, `--sn-text-primary`. Fluid `clamp(18px, calc(20vw - 54px), 24px)` in the phone header only; hidden at 359px and below on the signed-out phone header (signed-in keeps 18px at 320) |
| Focus ring, light ground | navy `--sn-brand-navy`, 2px, offset 2px (12.58:1 on white). Was brand green (2.38:1) in the header |
| Focus ring, navy footer | green `--sn-brand-green`, 2px, offset 4px (5.28:1 on navy) |
| Focus ring, rows inside a clipping panel | navy, 2px, offset -2px (inset), so the panel's `overflow: hidden` does not cut it |
| Focus ring, back-to-top and skip link | navy 2px outline plus a 2px `--sn-background-surface` ring in the offset gap, so it reads on a dark photo (navy alone is 1.6:1 on a near-black stand-in, the white ring is 20.17:1) |
| Nav icon links | real 44 x 44 boxes, radius 8, 4px gap; resting opacity 0.7, 1 on hover, focus and current page |
| Active page | `aria-current="page"` (already there) plus a 16 x 3 green bar, radius 2, 2px above the box bottom; Windows forced-colours maps it to `Highlight` (CSS only) |
| Search field | 40px tall, `flex: 0 1 240px`, min 160, 1px `--social-border`, radius 8; hover border; navy 2px focus-within ring; placeholder `--sn-text-secondary` at opacity 1 (4.79:1 on the tint; was 2.42:1) |
| Search at 1100px and below | the field is replaced by a 44px search icon link to `/search` (one search exposed to assistive tech at any width) |
| Login (signed out) | 40px tall, a 44px hit area (`::before` inset -2px), hover shadow only under `(hover: hover)`, 1px lift only with motion allowed |
| Messages, avatar | 44 x 44 boxes; the ring hugs the glyph or the 31px circle; the host's own browser ring is switched off so there is one ring |
| Unread dot | 9px `--sn-semantic-alert` (#FA0606), 1.5px surface ring, 150ms fade-in; 4.12:1 on white |
| Account menu | now a `<nav aria-label="Account">` list of links and a Log out button (no `role="menu"`): radius 12, rows 44 min-height, 12px padding, badge 20px pill navy, open animation 150ms opacity + 4px rise |
| Drawer | rows 48, radius 8; auth buttons 48 tall; panel in 240ms `--sn-ease-out`, out 150ms `--sn-ease-in`; scrim fades 150ms; focus trap; Escape; page scroll locked; focus returns to the opener |
| Footer | colours from tokens (`--sn-text-on-navy`, `color-mix` 72% / 85% / 15% for legal text, report link, rule); every link 44px minimum; social labels and legal text 12px; wordmark 24px |
| Back to top | rises 8px while fading in (transform + opacity only), `:active` scale 0.96, hover only under `(hover: hover)` |
| Skip link | first Tab stop on every page and the auth pages: "Skip to main content", 44px, navy, hidden by `translateY(-200%)` until focused; `<main id="main" tabIndex={-1}>`; click moves focus into main |
| Widths 821 to 1100 | gap 16, padding 0 24; at 821 to 860 the nav list gap is 0 (12px short otherwise) |

### Every state restyled

Header: signed out, signed in, signed in with unread (all at 1280, 1024, 820, 390), nav default / hover / focus / active, search empty / focused / with text, Login default / hover / focus, Messages and avatar default / focus, unread dot, phone controls. Account menu: closed, opening, open at rest, row hover, row focus, badge, Escape, outside press. Drawer: closed, opening (mid-slide), open signed in and signed out, row hover and focus, closing, scrim focus. Footer: Home and a short page at 1280 and 390, link focus and hover. Back to top: hidden, visible, hover, focus on white and on a dark photo stand-in, pressed. Auth top bar at 1280 and 390. Skip link on a page and on the Login page.

## 2. Computed contrast (in Chromium, WCAG 2.x, not read off a design)

| Pair | Ratio | Needs |
|---|---:|---|
| Navy ring on white | 12.58 | 3 |
| Green ring on the navy footer | 5.28 | 3 |
| White inner ring on a #05070a stand-in | 20.17 | 3 |
| Navy ring alone on that stand-in | 1.60 | (why the white ring exists) |
| Unread dot on white | 4.12 | 3 |
| Search placeholder on the tint over white | 4.79 (was 2.42) | 4.5 |
| Footer legal text on navy (72% white) | 7.31 | 4.5 |
| Footer report link on navy (85% white) | 9.54 | 4.5 |
| Skip link text on navy; Login text on navy | 12.58 | 4.5 |
| **Active bar, green on white** | **2.38** | **3 (fails)** |
| Old header focus ring, green on white | 2.38 | |

**Open for the founder: the active-page bar fails 3:1.** The brief asked for green and for the ratio to be computed; computed, it is 2.38:1 (the same number the register already records for green on white). The page is still identifiable without the bar (the icon is at full opacity, the others at 0.7, and `aria-current` is set), but the bar itself is below the non-text threshold. The fix is a one-line change to `--sn-brand-navy` (12.58:1). Not made because the brief specified green.

## 3. Checks that ran and what they showed

Real browser (Chromium via Playwright, API mocked, reduced motion on except where the animation itself was measured):

- **Tab order, signed in, desktop:** Skip link, logo, search, nine nav icons, Messages, avatar; every stop shows one 2px navy ring (computed, contrast 12.58). Messages and avatar first showed a second browser ring on the host; fixed and re-measured.
- **Skip link:** first stop on a page and on Login; Enter moves focus to `<main>` with no URL change; the next Tab lands inside main.
- **Account menu keyboard:** Enter opens, Tab moves to Profile, Escape closes and returns focus to the avatar, Space reopens, an outside click closes, Tab through five rows reaches Log out, Tab past the last row closes the menu. `aria-expanded` follows.
- **Drawer at 390:** focus moves in on open; 20 Tab presses never left the dialog; Shift+Tab from the first stop goes to the last; Escape closes, focus returns to the opener, `sn-scroll-locked` is removed and scrolling works again. A wheel over the open drawer did not scroll the page (scrollY stayed 0 in this harness, which had focused the avatar and so was already at 0: not a clean test of the lock; the class and `overflow: hidden` on `<html>` were confirmed).
- **Accessibility tree:** one `banner`, `navigation "Primary"` with the current page marked, account menu names unique, drawer names unique, one search exposed at 1280 and at 1024.
- **Motion with reduced motion off:** account menu 150ms `sn-account-menu-in` (transform, opacity); drawer panel 240ms, scrim 150ms, closing animation 150ms and the drawer unmounted afterwards; back to top 150ms transform + opacity (3.7px mid-fade). With reduced motion on: no animation names, drawer gone at once.
- **Hit areas:** all header controls 44 x 44 or larger (Login 40 tall with a 44 hit area; the mobile menu button 48).
- **Layout, signed out and signed in:** no page overflow and no header overflow at 1440, 1280, 1100, 1024, 900, 821, 820, 768, 390, 360, 320 and at 200% zoom of 1280 (equals 640 wide); header height 90 above 820 and 64 at 820 and below. The first and last nav icon rings sit inside the icon list's scrollport.

Tests (jsdom, one process): `src/layout` and `src/components/BackToTop`, 9 files, **327 passed**; plus `src/app/router.test.tsx` and `src/lib/initials.test.ts` (35 passed). `tsc --noEmit` and eslint on `src/layout` and `src/components/BackToTop` clean. The area test `layout/appShellPremium.test.ts` is 130 assertions (no hex outside one named shadow token, radius scale, no text under 12px, keyframes only transform/opacity, no layout-property transitions, hover only in `(hover: hover)`, a reduced-motion block for every moving selector, no `outline: none` except an allowlist, ring table, control sizes, one wordmark). New specs: `AppShell.test.tsx`, `NavDrawer.test.tsx`; extended: `AuthChrome.test.tsx`, `Header.test.tsx`.

### Existing test assertions that changed, and why

- `Header.test.tsx`, `Header.avatar.test.tsx`: the account menu is now a `navigation` named "Account" with links and a button, not `role="menu"` / `menuitem` (the old roles promised arrow-key behaviour the menu never had). Role lookups changed to match.
- Avatar lookups with unread notifications now use the name "Account menu, N unread notification(s)" (the dot is `aria-hidden`; the count moved into the name).
- The logged-out Escape test fires on `document` (the listener moved from `window`, and is now attached only while the menu is open).
- "Desktop renders neither the search icon" now asserts the Search link is rendered with `href="/search"`: CSS toggles it, so it is always in the DOM.
- `BackToTop.test.tsx` was not edited; a CSS comment was reworded ("Decision Log no. 772" instead of a hash-number) because that test's hex regex reads a hash followed by three digits as a colour.

## 4. Code only: for the Figma builder

Nothing was drawn in Figma. These exist in code and the header frames do not draw them. Screenshot names are in `docs/screens/web-appshell-premium/` (`<state>-<before|after>-<width>.png`).

| Thing | Screenshot |
|---|---|
| Skip link (first Tab stop, navy pill at top left) | `skiplink-page-after-1280`, `skiplink-login-after-1280`, `-390` |
| Active-page green bar under the current nav icon | `header-active-composite-after-1280` |
| Unread count in the avatar's accessible name (no visual change; the dot is as drawn) | `header-signedin-unread3-after-1280` |
| Focus behaviour: navy rings in the header, drawer focus trap, scrim focus ring, focus returning to the opener | `menu-open-rowfocus-after-1280`, `focus-messages-after-1280`, `focus-avatar-after-1280`, `drawer-open-signedin-after-390` |
| 44px hit areas (nav links, Messages, avatar are real 44px boxes; Login is 40px with a 44px hit area) | `header-signedin-unread0-after-1280`, `header-signedout-after-1280` |
| Search icon link at 1100px and below | `header-signedin-unread0-after-1024` |
| Fluid wordmark on narrow phones; hidden at 359px and below when signed out | `header-signedout-after-390` (320 and 360 measured, not shot) |
| Account menu open animation, drawer slide, back-to-top rise | `menu-opening-mid-after-1280`, `drawer-mid-signedin-after-390`, `drawer-mid-signedout-after-390` (stills of motion; the motion itself is in code) |
| Back-to-top two-tone focus ring | `btt-focus-white-after-1280`, `btt-focus-dark-after-390` (dark ground is a stand-in painted div, not a photo) |
| Footer wordmark is Inter 700 24px (the footer frames drew Montserrat 20) | `footer-home-after-1280`, `footer-short-after-390` |
| Back-to-top focus ring is now navy plus white (Figma and `docs/web-shell-components.md` said green 2px) | `btt-focus-white-before-1280` against `-after-` |

## 5. Not checked

- A real phone (touch, the on-screen keyboard, iOS Safari scroll lock: `overflow: hidden` on `<html>` may not stop touch scrolling there).
- Firefox and Safari: Chromium only.
- A screen reader (the accessibility tree was read through Playwright's `ariaSnapshot`, which is not the same thing).
- Keyboard-only use by a person: the Tab order and menu behaviour were driven by script.
- Windows forced colours: the `forced-colors` rule was read in the CSS, not rendered.
- Real API responses and real data volumes: every request was mocked; unread counts of 0 and 3 only. A count of 99+ or a very long display name was not drawn.
- Dark mode (not in this round).
- Motion by eye: animation names, durations and mid-frame transforms were measured; nobody watched them play.
- Whole test suites, API tests, a build and e2e (the brief allowed light checks only).
- Screenshots were taken at device scale factor 1.
- The Home footer's gap to the content above it was not compared before and after in the rendered page; the footer margins in the CSS are unchanged.

## 6. Noted but left out

- Several pages nest their own `<main>` inside the shell's `<main id="main">` (`LegalPage`, `SportsHubPage`, `FeatureOnHomePage`). Out of scope; it is invalid HTML and exposes two main landmarks.
- A row click in the drawer navigates, and the route change unmounts the drawer, so rows have no exit animation. Only the close button, scrim and Escape animate out.
- Locking scroll with a class on `<html>` can shift the layout by a scrollbar width on narrow desktop windows with classic scrollbars.
- The account menu's blur handler ignores `relatedTarget === null`, so clicking on a non-focusable area is closed by the outside-press listener instead.
- The count pills went from 11px to 12px (the area test requires 12px minimum); the drawer wordmark is 24px (it fits the 268px panel); the mobile Login is 40 tall with a 44 hit area (Figma draws 41).
- Outside press listens to both `pointerdown` and `mousedown` so that test environments and older browsers both work.
- The skip link's rules sit in `AppShell.css`; `AuthChrome.tsx` imports that sheet too (a deviation from "one sheet per component").
- The earlier open item in Section 241 (green focus rings on white 2.38:1 in the auth forms) is about the auth form fields and is not changed here.

## 7. Screenshots and how they were read

91 files in `docs/screens/web-appshell-premium/` (43 before, 48 after). The "before" for mid-slide, mid-open and skip-link states does not exist as an animated state on `main` (the old drawer and menu had no animation and there was no skip link), so those are after-only. The Messages and avatar focus shots are also after-only: they were added late, after the double ring was found and fixed.

Read by me at full size: **15** (header-active-composite before and after, menu-open-rowfocus before and after, menu-opening-mid, search-focused, skiplink-page, drawer-open-signedin before and after, drawer-mid-signedout, footer-home 390 before and after, btt-focus-dark, focus-messages, focus-avatar). Read on contact sheets, some shrunk to 380 to 900px wide: **33**. Not looked at by me at all: **43** (mostly the header sets at 1024 and 820 and the remaining before shots); what is claimed about those comes from the DOM measurements in section 3, not from looking. The counts come from my working notes and may be off by one or two where a file was in two groups.
