# Accessibility preferences: Reduce motion and Increase contrast are real (A16-A)

Branch `sprint-6/web-accessibility-preferences`. Decision Log #871, register Section 412. Web only (`apps/web`), no backend, no new dependency. Pull request not merged.

## What was built

- `apps/web/src/lib/accessibilityPrefs.ts`: store (`localStorage` key `soccernity.accessibility.v1`, JSON `{ "motion", "contrast" }`), `useAccessibilityPrefs()`, `applyAccessibilityPrefs()`, `prefersReducedMotionNow()`, `initAccessibilityPrefs()`. Every storage read/write is in try/catch; the `storage` event keeps a second tab in step; the device query (`prefers-reduced-motion`, `prefers-contrast`) is merged in with a change listener. **Effective = device asks OR saved**; the switch can only add.
- `main.tsx` calls `initAccessibilityPrefs()` first (no inline script, CSP-safe) so `<html data-motion="reduced">` / `<html data-contrast="more">` exist before React renders; `styles/accessibilityPrefs.css` is imported last.
- `AccessibilityPage.tsx`: two live `SettingToggle`s ("Saved on this device." / "Your device already asks for reduced motion, so this stays on." / "... more contrast, so this stays on."). Device-asks = On + disabled. Text size row untouched. Stale header comment and the `noop` removed.

## Reduce motion

CSS (`styles/accessibilityPrefs.css`): `--sn-duration-*`, `--social-fast`, `--social-enter` to `0.01ms` (also `--sn-distance-*` to 0 and `--social-stagger` to 0, as the device block already does), one blanket rule (`animation-duration`, `animation-delay`, `transition-duration`, `transition-delay` 0.01ms, `animation-iteration-count: 1`, `scroll-behavior: auto`), view-transition pseudo-elements `animation: none`.

**Mirror of existing blocks.** There are 73 `@media (...prefers-reduced-motion: reduce)` blocks in 66 stylesheets. Most only shorten durations. Rather than hand-copy, the rules of every block are mirrored under `:root[data-motion="reduced"]` (generated, in the same file). Blocks that do something beyond durations, all mirrored: `loading.css` (spinner and skeleton `animation: none`, route progress pinned `scaleX(1)`), `accountActions.css` (`.acct-success__progress { display: none }`), `MediaUpload.css` (`.quiet-progress__fill` static fill), `ProfileImageControl.css` (`.profile-image__bar-fill` width 100%), `SensitiveMedia.css` (`:active` transform pinned to the centring transform), `BanterRoomPage.css` (`box-shadow: none` on hover/active), `BackToTop.css` (`transform: none`), plus about 40 `:hover`/`:active { transform: none }` rules. Three `no-preference` blocks (Header, HomePage, Leaderboard) enable hover effects only when motion is allowed; they are covered by the blanket rule, not mirrored. A test (`styles/accessibilityPrefs.test.ts`) fails if any selector in any block has no mirror.

**Spinners.** The brief said spinners keep running. The device setting today stops `.sn-spinner` / `.sn-skeleton` (`loading.css`) and pins the route progress bar; the toggle mirrors that so both give the same result. Spinner and skeleton therefore stop in reduced mode; the route progress bar shows full width instead of animating. Not changed to keep running: say if you want them to.

**JavaScript motion** (all through one function, `prefersReducedMotionNow()`):

| Site | Was | Now |
|---|---|---|
| `usePageArrival.ts` (arrival fade, view-transition opt-in) | own `matchMedia` | shared state; no fade, links do not opt in |
| `BackToTop.tsx` (`scrollTo` smooth) | own `matchMedia` | shared; instant scroll |
| `NavDrawer.tsx` (close backstop timer) | own `matchMedia`, true when no `matchMedia` | shared (no-`matchMedia` still counts as reduced) |
| `PostCard.tsx` (comments exit timer) | own `matchMedia` | shared |
| `CommunityMessages.tsx` (chat close timer) | own `matchMedia` | shared |
| `VideoPlayer.tsx` (feed autoplay off) | own `matchMedia` | shared; hover/in-view autoplay stays off |

Searched and left alone: `scrollIntoView` calls (none passes `behavior: "smooth"`, so they are instant), `requestAnimationFrame` uses (progress/scroll-listener throttling, focus, not decorative motion), `setInterval` uses (polling, a 1s contest clock, a 60s refresh; no auto-advancing carousel or banner and no count-up numbers exist).

## Increase contrast

`:root[data-contrast="more"]` (one rule set; the device value reaches it through the attribute, so no copy under `@media (prefers-contrast: more)` is needed). `applyTheme` writes colour tokens as inline styles, so those three carry `!important`.

| Token | Before | After |
|---|---|---|
| `--social-border` (control borders) | navy 60% on white | navy |
| `--social-border-hover` | navy 80% on white | navy |
| `--sn-text-secondary` (secondary and placeholder text) | navy 70% | navy |
| `--sn-icon-inactive` (card/row borders, dividers, disabled fill, inactive icons) | navy 15% | navy 40% |
| focus ring | 2px | 3px (`outline-width`, where a rule draws an outline) |

**Why not further:** `--sn-icon-inactive` is also the disabled grey fill in about 109 rules. At 55% the disabled "Text size" row went dark (seen in a screenshot) so it was lowered to 40% (about 2.3:1 for borders against the 3:1 target; navy text on the fill about 6:1). **Not reached: 3:1 for card and row borders.** A follow-up should split a border token from the fill token. Standing rules kept: green and red never text, disabled still navy text on grey with no border, error text navy.

**Measured** (throwaway headless Chrome at 1280 and 390, every visible text node, colour against the first opaque ancestor background): 140 text nodes per setting over Home, Community, Leaderboard, Contest, Profile, Settings > Accessibility and Sign in (mocked API; **Community, Contest and Profile rendered their signed-out or empty shells, not populated data; the Report dialog was not measured**).

| | off | on |
|---|---|---|
| lowest ratio | 5.01 | 11.42 |
| text under 4.5:1 (3:1 large) | 0 | 0 |
| body text under 7:1 | 56 of 117 | 0 of 117 |

Worst ten with contrast on: 11.42 (`lb-empty-card__icon`, settings rail label and chevron, at 1280 and 390), 12.58 (skip link, wordmark, "Log in" prompts). Text over photos and the brand-green buttons were not present in these states; **not measured**.

## Measured in the browser: reduced motion

`document.getAnimations()` after each step at 1280 (Home, Community, Leaderboard, nav drawer opened, header-link navigation): **0, 0, 0, 0, 2 (both ≤ 1ms)** with the toggle on, and the same with the device query emulated (`emulateMedia({ reducedMotion: "reduce" })`). Control: with both off, Home had 3 running animations at 150ms. The Report dialog was not opened (its route needs real data). Spinners stop in both modes (see above).

## Screenshots (`docs/screens/web-accessibility-preferences/`)

`settings-accessibility-before-{1280,390}.png` (from `main`), and after: `both-off`, `motion-on`, `contrast-on`, `device-locked` at 1280 and 390; `home`, `community`, `contest` with `contrast-off` / `contrast-on` at both widths. I opened 6 at full size (before, contrast-on, device-locked at 1280 and 390); the rest I did not open one by one.

## Checks

`tsc --noEmit` and eslint on touched files clean; tests: `accessibilityPrefs.test.ts` (6), `AccessibilityPage.test.tsx` (5), `styles/accessibilityPrefs.test.ts` (4), `SettingsShell.test.tsx` updated; layout, BackToTop, loading and VideoPlayer suites pass. No full suite, no build, no e2e.

## Code only (no Figma frame)

All `*-contrast-on-*` shots (a colour mode, not a frame); `settings-accessibility-device-locked-*` and the four Accessibility states are for A16-I.

## Not checked

Safari, Firefox, a real phone, a screen reader, forced-colours mode, text over photos, the Report dialog, populated Community/Contest/Profile, keyboard-only use.

## Noted but left out

- Border 3:1 needs a split token (above).
- `topLevelLinkProps()` is read at render time, so a toggle flip applies to link opt-in at the next render; the blanket rule makes the transition instant meanwhile.
- The mirror is generated; regenerate it when a reduced-motion block changes (test enforces).
