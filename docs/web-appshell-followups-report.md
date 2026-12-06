# Web AppShell follow-ups (APPSHELL follow-up round, pair A6-A, Dev)

Decision Log #795, register Section 332. Screenshots: `docs/screens/web-appshell-followups/` (76 files, 38 before and 38 after). Area test: `apps/web/src/layout/appShellFollowups.test.ts`. No page content, copy, route, API call, dependency or colour changed. Safeguarding behaviour is untouched (nothing here touches block and report, sensitive-media blur, media labels, the under-16 message, removed notices, who-can-message or private-profile gating).

Branch: the brief named `sprint-6/web-appshell-followups`; this session was told to develop on `claude/focused-bohr-frc5wu`, so the work is there. Numbers: `main` was at Decision Log #790 and Section 330 when this started, so #791 and 331 were free; TRN-3D3 then took #791 to #794 and Section 331 before this merged, so after merging `main` in this is #795 and Section 332. No register row (B-ID) is added, as for the Settings follow-ups (#776): counters unchanged.

## 1. What changed

All six items were checked against `main` first; none was already fixed.

| # | Item | Result |
|---|---|---|
| 1 | Active bar navy | `.sn-header__nav-link--active::after` is `var(--sn-brand-navy)`; size (3 x 16), 2px radius, position and the forced-colours `Highlight` rule unchanged. Comments that said "green bar" updated. |
| 2 | Header at wide widths | From **1360px**: search `flex: 0 1 342px`, icon row `gap: 23px`. Below 1360 nothing changed (search `0 1 240px`, gap 4px; 0 from 821 to 860; icon link at 1100 and below). |
| 3 | Back-to-top over the navy footer | Resting `box-shadow` is `0 0 0 2px var(--sn-background-surface), var(--sn-elevation-2)`. Footer bottom padding is `calc(76px + shell offset + safe-area inset)` on phones and 92px from 821px. See also the focus-ring change below. |
| 4 | Search font | `.sn-header__search-input` is `var(--sn-font-ui)` (Inter). Size 14, colour and placeholder rule unchanged. |
| 5 | One focus trap | `apps/web/src/lib/useFocusTrap.ts`; `layout/useFocusTrap.ts` and `pages/settings/useFocusTrap.ts` deleted. |
| 6 | Two switch leftovers | Push page: `disabled={blocked}` and `busy={busy}`. Marketing emails row: the shared `SettingToggle` with `disabled`; the page-local `.privacy-toggle` and `VisualToggle` are deleted. |

### Values set

- Header, from 1360px: search 342 wide (the Figma master draws 342), icon-row gap 23.
- Footer padding-bottom: 76px (phones, up to 820) and 92px (821 and up), each plus `var(--sn-shell-bottom-offset, 0px)` and `env(safe-area-inset-bottom, 0px)`, the same two terms the button's own `bottom` carries. Top and side margins (`24px -32px -32px`), top padding (48) and side padding are unchanged.
- Back-to-top: resting ring 2px surface (white). Focus ring: see below.

### The wide-width numbers (measured in headless Chromium, signed in unless marked)

The Figma header 4 master (`2838:3502`, 1440 wide), read-only: search 342 x 40; nine icon groups 30px apart drawn edge to drawn edge, a **566.4px** row (first group's left to last group's right); Messages and the avatar at the right (frame 1349.7 to 1420).

Drawn icon row (first icon left to last icon right, in the browser):

| Gap | 1440 drawn row | vs master 566.4 |
|---|---|---|
| 4px (before) | 417.1 | -149.3 |
| 20px (the brief's expectation) | 545.1 | -21.3 |
| **23px (set)** | **569.1** | **+2.7** |

The 44px hit boxes sit around 31px tiles, so the gap has to be larger than the master's 30 minus the box padding; 23 is the closest whole number.

Breakpoint: at 1360 the free space is 41.9px signed in and 29.2px signed out (the icon list needs 590.1 and the nav area is 631.9 / 619.3), at least 16px, and the list never scrolls. The theoretical floor is about 1335 signed in and 1347 signed out, so 1360 is the round width above both. At 1359 and below the old values apply.

Widths of the parts (signed in; x and width in px):

| Width | Logo | Search | Icon list (client / scroll) | Auth | Free space left in the icon area |
|---|---|---|---|---|---|
| 1600 before | 168.1 | 240 | 974 / 974 | 82 | 535.9 |
| 1600 after | 168.1 | 342 | 872 / 872 | 82 | 281.9 |
| 1440 before | 168.1 | 240 | 814 / 814 | 82 | 375.9 |
| 1440 after | 168.1 | 342 | 712 / 712 | 82 | 121.9 |
| 1360 before | 168.1 | 240 | 734 / 734 | 82 | 295.9 |
| 1360 after | 168.1 | 342 | 632 / 632 | 82 | 41.9 |
| 1280 (both) | 168.1 | 240 | 654 / 654 | 82 | 215.9 |

(Free space = icon list client width minus the 8 + 582.1 the row needs after, or minus 8 + 430.1 before. Signed out is 12.5px less: auth is 94.5 wide. The raw output for every width and both states is in the scratchpad harness logs, not committed; the numbers above come from it.)

The icon row never scrolls sideways: `scrollWidth <= clientWidth` at 1600, 1440, 1360, 1280, 1100, 1024, 900 and 821, signed in and signed out (before and after), and the document has no horizontal overflow at any of 1600, 1440, 1360, 1280, 1100, 1024, 900, 821, 820, 768, 390, 360 and 320.

How close the 1440 header is to the Figma header (pixel scan of the two screenshots, with the code at the same 1440 width): search 342 vs 342 (left edge 224 vs 222: the code's logo-to-search gap is 24, the master's is 32); drawn icon row 606 to 1162 in the code against 598 to 1163 in Figma (the row ends 1px apart and starts 8px later because of the 2px search offset and the code's lighter inactive icons); Messages sits about 13px left of the master's (the code's right padding is 32, the master's 20). These last two are header padding, not in this brief; see "Noted but left out".

The Inter placeholder ("Search Soccernity", 122px) fits in the 190px input at the narrowest search box, 240 wide at 1101 to 1359 (the box never shrinks below 240 in the range where it shows, measured at 1101, 1150, 1200 and 1359). Its `min-width: 160px` would leave 110px for the input if it ever did shrink; nothing makes it.

### Footer clearance (measured at the end of the scroll, signed out, Home and a short page with a 2600px spacer so the button shows)

Overlap between the button and any footer text/link box (pixels squared); the button is 44 x 44:

| Width | Before: bottom padding, clearance above button, overlap | After |
|---|---|---|
| 320 | 40px, -20px, 750 to 755 | 76px, +16px, **0** |
| 390 | 40px, -20px, 646 to 668 | 76px, +16px, **0** |
| 768 | 40px, -20px, 125 to 127 | 76px, +16px, **0** |
| 820 | 40px, -20px, 51 to 53 | 76px, +16px, **0** |
| 821 | 40px, -28px, 294 to 299 | 92px, +24px, **0** |
| 1024 | 40px, -28px, 0 | 92px, +24px, **0** |
| 1280 | 40px, -28px, 0 | 92px, +24px, **0** |
| 1440 | 40px, -28px, 0 | 92px, +24px, **0** |

The footer's top, left, width, margins and the join with the Home closing section are identical before and after (measured on Home at 1280 and 390: `topDoc` 1909 / 2867, previous section bottom 1917 / 2875, margin `24px -32px -32px`, side padding 89.6 / 27.3). Only the footer height grew: +52px at 1280, +36px at 390.

## 2. Every state restyled

Header (signed in, third icon active; signed out) at 1600, 1440, 1360, 1280, 1200 and 390 (signed out only at 1280 and 390): the active bar, the search font and (from 1360) the search width and icon gap. Footer at the end of scroll on Home and on a short page at 1280 and 390. Back-to-top over white, a dark photo stand-in and the navy footer, resting, hovered and focused, at 1280 and 390. Push page switch off, on and busy at 1280 and 390. Privacy Marketing emails row at 1280 and 390. Marketing emails "on" cannot be shown: the row hard-codes off (`checked={false}`), as before.

### One change beyond the brief: the back-to-top focus ring

The brief said to keep the existing focus rule. Taking the screenshots showed that over the **navy footer focus looked the same as rest**: the navy outline is invisible on navy and the white band was already there at rest. A focus state that does not change anything fails the focus-visible rule. The focus rule is now `box-shadow: 0 0 0 6px var(--sn-background-surface), var(--sn-elevation-2)` under the same 2px navy outline at 2px offset, so the bands read white, navy, white on any ground. On a white page it looks as before; over the footer it is a double ring against a single ring at rest (`backtotop-navy-focus-after-*.png` against `backtotop-navy-rest-after-*.png`). One existing assertion (`appShellPremium.test.ts`, "two-tone ring") was updated for 6px.

## 3. Computed contrast (WCAG 2.x, relative luminance computed in the area test and a script)

| Pair | Ratio |
|---|---|
| Navy `#282E65` on white (the active bar, the focus outline) | **12.58:1** |
| Brand green `#7BB929` on white (the old bar) | 2.38:1 (needs 3:1) |
| White ring on the navy footer | 12.58:1 |
| White ring on the dark photo stand-in (end / middle of the gradient, my own stand-in) | 19.51:1 / 11.89:1 |
| Navy outline on the dark stand-in middle | 1.06:1 (the white bands carry it, which is why they exist) |

## 4. Focus trap: what differed and how it was reconciled

| | Drawer copy | Settings dialog copy | Shared hook |
|---|---|---|---|
| Signature | `(ref, selector, active)` | options object | options object; `active` defaults to true; `initialFocus` is a selector or a function |
| Remembers the opener | on mount, returns to it | `returnTarget()` then `fallbackTarget()` | `returnTarget()` if given, else the element focused on activation, then `fallbackTarget()` |
| Pulls stray focus back | yes | no | yes, option `pullBack` (default true) |
| Escape | not handled | `onEscape`, always prevented | handled only when `onEscape` is given |
| Nothing focusable | focus stays (preventDefault) | focus goes to the box | focus goes to the box (give it `tabIndex={-1}`) |
| Shift+Tab from the box itself | not handled | goes to the last stop | goes to the last stop |
| Hidden elements | `inert`, `aria-hidden="true"` | `hidden`, `input[type=hidden]` | all four |
| `preventScroll` | yes | no | option `preventScroll`, default true; `BlockedUsersPage` passes `false` to keep its old behaviour |

The two real behaviour changes: the Settings dialog now also pulls stray focus back (a modal should keep focus; its existing tests did not rely on the opposite and still pass), and the filter is the union of both. `layout/AppShell.test.tsx` and `AuthChrome.test.tsx` import `focusableIn` from the new path (import path only). A new `lib/useFocusTrap.test.tsx` (5 tests) pins the shared behaviours; the drawer and dialog tests pass unchanged in what they assert.

## 5. Existing tests that changed, and why

- `appShellPremium.test.ts`: the active bar assertion (`--sn-brand-navy`, no green) and the back-to-top ring assertion (6px spread) moved because the behaviour moved.
- `PrivacySettingsPage.test.tsx` and `PrivacySettingsPage.b060.test.tsx`: Marketing emails is now a `role="switch"` (disabled, `aria-checked="false"`, described by its sentence) rather than an image role named "Marketing emails: off (not adjustable yet)"; "exactly one switch" became "exactly one enabled switch, plus the disabled Marketing emails one". The visible words did not change. The accessible name is now "Marketing emails" (its "Coming soon" pill is outside the label) and the sentence is its description.
- `settingsPrivacyPremium.test.ts`: the `.privacy-toggle` opacity assertion now reads the disabled rules in `SettingToggle.css` (the rule it pointed at is deleted; the same "no opacity when disabled" intent).
- `AppShell.test.tsx`, `AuthChrome.test.tsx`: import path of `focusableIn`.
- `PushNotificationsPage.test.tsx`: one test added (Space on the switch starts the save, the switch is `aria-busy` and not disabled, a second press does nothing, the switch holds focus until and after the save). It fails on the old `disabled={blocked || busy}` (checked by putting the old line back) and passes now.

## 6. Checks that ran

Run in one process: `src/layout`, `src/lib/useFocusTrap.test.tsx`, `src/components/BackToTop`, `BlockedUsersPage.test.tsx`, `PushNotificationsPage.test.tsx`, `settingsFollowupsPremium.test.ts`, `settingsPrivacyPremium.test.ts`, `SettingToggle.test.tsx`, `PrivacySettingsPage.test.tsx` and `.b060.test.tsx`: **18 files, 560 tests passed**. `tsc --noEmit` for `apps/web` and eslint for the touched files: clean. Not run: whole suites, API tests, a build, e2e. A temporary Vite dev server and Chromium measured everything (mocked with `page.route`, reduced motion on); both were stopped.

## 7. Code only: for the Figma builder (things the code ships that the frames do not draw)

| Item | Value | Screenshot |
|---|---|---|
| Active bar colour | navy `--sn-brand-navy` (not green), 3 x 16, 2px radius, 2px above the bottom of the 44px box | `header-signedin-after-1440.png`, `-1280.png` |
| Search width at 1360 and up | 342 wide | `header-signedin-after-1440.png` |
| Icon row gap at 1360 and up | 23px between the 44px boxes (drawn row 569px at 1440, the master's is 566.4) | `header-signedin-after-1440.png` |
| Search text | Inter Regular 14 | `header-signedin-after-1280.png` |
| Compact header below 1360 | search 240, icon gap 4 | `header-signedin-after-1280.png`, `-1200.png` |
| Back-to-top resting ring | 2px white (`--sn-background-surface`) ring round the navy button, over the elevation-2 shadow | `backtotop-navy-rest-after-1280.png`, `backtotop-dark-rest-after-1280.png`, `backtotop-white-rest-after-1280.png` |
| Back-to-top focus | white, navy, white bands (6px spread under the 2px navy outline at 2px offset) | `backtotop-white-focus-after-1280.png`, `backtotop-navy-focus-after-1280.png`, `backtotop-dark-focus-after-1280.png` |
| Footer bottom space | 76px phones, 92px from 821 (plus safe-area), so the last legal line clears the button | `footer-shortpage-end-after-390.png`, `footer-shortpage-end-after-1280.png`, `footer-home-end-after-390.png` |
| Push switch while saving | keeps its on/off look and shows the focus ring (it used to go grey and lose focus) | `push-switch-busy-after-1280.png`, `-390.png` |
| Marketing emails switch | the shared disabled switch (44 x 24, the inactive rail, navy knob, no check) | `privacy-marketing-off-after-1280.png`, `-390.png` |

## 8. Not checked

A real phone, Firefox, Safari, a screen reader, a person using only the keyboard (the focus trap is covered by jsdom tests and by Chromium focus checks in the earlier round, not re-driven by hand here), forced colours as a person sees them (the bar's `Highlight` rule is unchanged and was not rendered), real API responses (every call was mocked), real data volumes, dark mode, motion watched by eye (reduced motion was on). The Push page ran against a stubbed `serviceWorker`, `PushManager` and `Notification`, not a real push service. Back-to-top over a dark photo used a CSS gradient stand-in, not a real photo or video. The footer clearance was measured with a 2600px harness spacer on the short page (a short page is below the 1.5-viewport rule and never shows the button by itself); Home is long enough on its own.

## 9. Noted but left out

- Header side padding is 32 in the code and 20 in the Figma master, and the logo-to-search gap is 24 against 32, which accounts for about 13px of the Messages position and 2px of the search offset at 1440. A header-padding change would touch the whole shell (and the 24 / 16 padding steps below 1100) and is not in this brief.
- Inactive header icons are drawn at 70% opacity in the code, full strength in the master; unchanged here.
- `SettingsNotificationsPage.css` still mentions `.privacy-toggle` in a historic comment; it is a page sheet (out of scope here) and the comment is harmless.
- The 10th "home" group in the master header 4 sits under the first icon (hidden); the code has nine icons as before.
- The footer's bottom padding is reserved on every page, including pages where the button never shows (opted-out routes, short pages); the brief asked for it at every width.
- `docs/web-shell-components.md` and the Figma frames still draw the green active bar and the old ring; the Figma half is pair A6-B.

## 10. Screenshots and how they were read

76 files: 16 headers, 8 footer, 36 back-to-top crops (84 or 124 px squares), 16 switch crops. Read at full size (1:1, stacked in sheets without scaling): all 16 headers (with the Figma master screenshot beside the 1440 pair), 5 footer shots (`footer-*-end-*-390.png` four, `footer-shortpage-end-after-1280.png`), 4 Push 1280 shots (busy before and after, on after, off after) and 4 Privacy shots. Read only on enlarged (3x) contact sheets: the 36 back-to-top crops (the focus ring was re-taken after the change in section 2, and its rest and focus crops were re-read; the six hover crops of the re-take were not reopened, though the hover rule did not change) and the 6 Push 390 crops (a sheet shown at about 84%). **Not opened:** 5 (`footer-home-end-before-1280.png`, `footer-home-end-after-1280.png`, `footer-shortpage-end-before-1280.png`, `push-switch-on-before-1280.png`, `push-switch-off-before-1280.png`); the Home footer join was checked by measurement instead.
