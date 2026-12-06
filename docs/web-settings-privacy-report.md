# Settings: Security and Privacy premium pass (pair S2, Dev half)

Decision Log #727, register Section 300, branch `sprint-6/web-settings-privacy` (cut from `origin/main` `7566412`). Look and feel only: geometry, type, borders, focus, hover, motion. No route, API call, validation, wording, field order or row order changed, and no safeguarding behaviour changed (the under-18 variant still has no Public profile row and still shows the Guardian approval row; when and whether anything shows is untouched). No new colour, no new hex, no dependency. Light mode only. Not merged; a PR is open and I stopped there.

Both numbers were free on `main` when I checked (`grep -n '^## [0-9]' docs/build-register.md | tail -2`: last section was 293; no `#727` in the register). The other builders in this round may renumber after merging.

Screenshots: `docs/screens/web-settings-privacy/`. Measured in a throwaway headless Chrome harness (never committed), every API call mocked with `page.route`, reduced motion on, signed-in adult (`u-adult`) and signed-in under-18 (`u-minor`, guardian record, `GET /auth/guardian-consent/status`).

## 1. Values set (computed sizes read from the page, 1280 and 390)

| Thing | Value measured |
|---|---|
| Security overview link row | radius 12, 1px `--sn-icon-inactive` border, min-height 56 (62 measured: two text lines), label Inter 600 16/24, description 13/20 secondary; hover border `--social-border-hover` plus `--sn-elevation-1`, chevron 2px right, press 1px down, focus ring 2px navy offset 2px |
| Security title / lead | Montserrat 600 18/28; lead Inter 14/22 |
| Privacy section title | Montserrat 600 18/28 (was 700) |
| Privacy rows (all seven kinds) | one row style: radius 12, 1px decoration border, padding 12 16, min-height 56 (74 to 114 measured, content-driven), title Inter 600 16/24, description 13/20 secondary, 12px between rows |
| Whole-row links (Your Post, Direct Message, Download my data) | the hover/press/chevron behaviour above |
| Inline links in a row ("Manage blocked users", "Deactivate account", "Delete account", "View consent status") | navy 600 13/20 with a 2px green underline (was green text), `::before` hit area 44px tall (measured 166.9 x 44) |
| Disabled link ("Change guardian email") | navy on the `--sn-icon-inactive` fill, radius 6, `cursor: not-allowed`, no hit area, no opacity |
| Pills | 12/16 (was 11), radius full |
| Marketing emails visual toggle | opacity .6 removed; inactive rail, navy knob, `cursor: not-allowed` |
| Switch rows in Direct Messages and Your posts | the row style (min-height 56, radius 12); switch 44 x 24 with a 44 x 44 `::before` hit area; knob slides 150ms (transform) |
| Radio option | min-height 56 (60 measured), radius 12, 20px radio with a 2px navy ring (was 1.5px), 10px navy dot when selected, selected row gets a navy border plus a 1px inset ring (2px in all), hover lifts the border and takes elevation 1, name Inter 600 14/22, description 13/20 (was 12) |
| Blocked users row | min-height 56, radius 12, avatar 40 (was 44), name Inter 600 16/24, second line 13/20 secondary, Unblock 40 tall (85.9 x 40) on `--social-border`, radius 8, `::before` inset -3px (89.9 x 44 measured) |
| Blocked users page buttons | Load more, Try again and the dialog's two buttons 48 tall, radius 8; primary lifts 1px on hover |
| Blocked users empty state | existing words, 48 x 48 icon area, 12px panel |
| Blocked users dialog | radius 16 (was 12), `--sn-elevation-2` (was the three-layer shadow), enters with a 240ms fade plus 4px rise, scrim fades 150ms |
| Direct Messages / Your posts "Try again" | 48 tall outline button, radius 8 (was 10) |
| Download my data | panel radius 12 with a 1px decoration border; password field 48 (was 44), radius 8 (was 10); Prepare, Download and Back buttons 48 (was content height plus 14px padding), radius 8 (was 10); callout radius 12 (was 10); expiry note 13/20; 16 x 16 spinner on the pending line; state swap is a 150ms fade plus 4px rise |
| Motion | "Saving…", the save-failed banner and the data-export error fade in 150ms; skeletons and the controls that replace them fade 150ms; every transition and animation has a `prefers-reduced-motion` rule |

Hex, green text and off-scale values gone: the one real `#fff` in `PrivacySettingsPage.css` (in a dead rule, removed with it), the `#f4f5fb` that `PrivacyLeaves.css` only named in its comment (comment reworded, nothing used it), the Prepare/Download label white that `DataExportPage` took from the shared `.cpw__btn` (`#fff`, now `--sn-text-on-navy`, the same white), the green `.privacy-row__link` text, the 6px, 10px and 999px radii on buttons and rows (the 999 on the switch rails is `--sn-radius-full`), and the 11px pill and 12px helper sizes.

## 2. Pages and states restyled

Security overview (adult); Two-factor (checked, not restyled, section 8); Privacy (adult, under-18 pending, under-18 approved); Public profile row (on, off, saving, save failed, loading, load error); Privacy loading and load error; Blocked users (list, empty, loading spinner, load error with Try again, Load more, confirm dialog, dialog error); Direct Messages (default, receipts off, saving a radio, saving the switch, failed radio, failed switch, loading, load error); Your posts (on, off, saving, failed, loading, load error); Download my data (intro, wrong password, requesting, preparing, ready, expired, rate limited, could not prepare, load error). 44 states, before and after at 1280, 820 and 390, and 1024 for Direct Messages and Your posts: 132 before and 132 after, same names.

Extras in the folder: 6 keyboard-focus shots (`focus-*-after-1280.png`: a Privacy link row, the Direct Messages switch, a radio option, Unblock, the Download button, a Security link row), 11 forced-colours shots (`forced-*-after-1280.png`), 8 layout shots at 768 and 320 (`layout-*`).

## 3. Contrast (computed from the real light token values; also asserted in `settingsPrivacyPremium.test.ts`)

| Pair | Ratio |
|---|---|
| Secondary text on white (13/20 helper text, descriptions) | 5.01 |
| Secondary text on the green tint (pills) | 4.79 |
| Secondary text on `--sn-icon-inactive` | 4.35 (below 4.5, which is why a disabled control uses navy) |
| Navy on white / on the green tint | 12.58 / 11.42 |
| Navy on `--sn-icon-inactive` (disabled button, field, link chip) | 9.54 |
| Navy on the green pill ("Approved") | 5.28 |
| White on navy (primary buttons) | 12.58 |
| Control border, navy 60% on white (Unblock, Try again, secondary buttons, password field) | 3.76 |
| Hover border, navy 80% on white | 6.80 |
| Radio ring and dot, navy on white | 12.58 |
| Switch knob, navy on the inactive rail / on the green rail | 9.54 / 5.28 |
| Alert bar `#FA0606` on white (a mark, never text) | 4.12 |
| Decoration borders (navy 15% on white) | 1.32 (decoration by the rules; the row's content carries the meaning) |
| Green underline on white | 2.38 (a mark under navy text; the text is the cue) |

## 4. Colour is never the only signal

- A switch is its knob position plus colour; the Public profile, receipts and sensitive-media switches are `role="switch"` with `aria-checked` and a name.
- A selected radio option has a ring, a dot and a navy border, not colour alone.
- An error has its words and the red bar (the bar is a mark). The Blocked users load error now also has a "Try again" button.
- The Guardian "Approved" and "Pending" pills carry their words. Links in rows are underlined.
- There is no "On" / "Off" status text on the Security overview in the code (one link row, no status), so none was added; I did not invent wording.

## 5. Judgement calls (veto-able)

1. **Security overview is restyled with a scoped selector, not in the shell.** The page uses `.settings-links` / `.settings-link` from `SettingsLayout.css` (the Account builder's file). `SecurityOverviewPage.tsx` now carries `security-overview` on its root and imports `SettingsSecurityPage.css`, whose rules are `.security-overview .settings-link …` (higher specificity than the shell's). `SettingsSecurityPage.css` used to hold only `.security-row*` / `.security-toggle*` rules that no component used (searched: nothing in `src` references them; `SettingsNotificationsPage.css` only mentions them in a comment), so they were removed.
2. **The Guardian approval row is not a whole-row link in the code.** It is a static row with a "View consent status ›" link and a disabled "Change guardian email ›". I kept the structure (making the row a link would nest the disabled item inside an anchor and change what a click does) and styled the link as a 44px link and the disabled item as a chip. Destination and text unchanged.
3. **The second `.pvl-switch` was kept, not swapped for `SettingToggle`.** Direct Messages and Your posts already had their own switch. `SettingToggle` has no `aria-describedby`, which the read-receipts switch uses; I cannot edit it. Same size, same colours, same aria; I only added the knob slide, the 44px hit area, forced colours, and removed the opacity trick. When the Account builder's switch lands, these two should move onto it (it needs a `describedBy` prop).
4. **The Public profile row's "saving" dim is gone.** `.privacy-row--saving` set the body to opacity .6, which puts the text under 4.5:1. "Saving…" fades in and the switch is disabled; Figma PP3 draws the dim.
5. **Blocked users has no second "@handle" line and no skeleton in the code.** The second line is the blocker's own note ("Reason: …"), styled 13/20 secondary. Loading shows the shared spinner (`LoadingState`, with its own 150ms delay); I kept it and made the loaded list fade in over 150ms instead of adding a skeleton. The empty-state icon is the ⊘ glyph the Privacy page already uses for this row, at 40px in a 48px box.
6. **"Try again" on Blocked users repeats the request that failed** (a ref holds the last cursor), so after a failed "Load more" it asks for that page again rather than starting the list over. Two tests cover both cases.
7. **Download my data**: every state root is now `cpw data-export` with a `key` per branch (so a state swap remounts and the 150ms fade-and-rise plays; `form` ↔ `div` already remounted). The existing indeterminate progress bar is kept and the 16px spinner sits before the existing "Preparing…" words.
8. **Shared-sheet copy.** The `.cpw*` declarations the page uses are copied into `DataExportPage.css` under `.data-export …`. Proof: I removed the `ChangePasswordPage.css` style element from the live page and compared 9 states x 3 widths with the normal render. The first comparison found 6 differences, a real dependency: `.cpw__btn:disabled { opacity: .6 }` and `.cpw__input:disabled { opacity: .7 }` leaked through my disabled style. Fixed with `opacity: 1` in the scoped rules; the second comparison was 27 of 27 pixel-identical. Only then was the `ChangePasswordPage.css` import removed from `DataExportPage.tsx` (`ChangePasswordPage.css` itself is untouched).

## 6. "Code only" list (shipped, not drawn in the Figma frames, for the Figma builder)

| Thing | Screenshot |
|---|---|
| "Try again" button under the Blocked users load error | `blocked-loaderror-after-1280.png` |
| 48px icon in the Blocked users empty state | `blocked-empty-after-390.png` |
| Unblock confirmation (dialog on elevation 2, radius 16) and its error line | `blocked-dialog-after-1280.png`, `blocked-dialog-error-after-390.png` |
| "Load more" on Blocked users (full width on a phone) | `blocked-loadmore-after-390.png` |
| Disabled "Change guardian email" as a chip | `privacy-under18-after-1280.png` |
| Guardian approval row with the "Approved" pill | `privacy-under18-approved-after-1280.png` |
| Public profile load error with "Try again", and the loading skeleton | `privacy-public-loaderror-after-390.png`, `privacy-public-loading-after-390.png` |
| Privacy page load error and loading state | `privacy-loaderror-after-1280.png`, `privacy-loading-after-390.png` |
| Data export panel around every state, 16px spinner on "Preparing…" | `export-preparing-after-1280.png` |
| Data export "requesting" (field and button disabled, "Preparing…") | `export-requesting-after-390.png` |
| Data export "expired" and "load error" | `export-expired-after-390.png`, `export-loaderror-after-390.png` |
| Direct Messages / Your posts load error and "Try again" | `dm-loaderror-after-390.png`, `posts-loaderror-after-390.png` |
| Disabled radio group while a save runs | `dm-saving-radio-after-820.png` |

## 7. Keyboard walk (Tab from the top of the page at 1280; each stop checked for a visible outline and not clipped)

The first 18 stops on every page are the site header (stops 1 to 13) and the Settings rail (14 to 18). Those two show the browser's default `auto 1px` ring on the rail rows and the header links (the search field and the account menu have their own), so the rail rows have no 2px navy ring; they are not in this round's files.

| Page | Stops after the rail (all `solid 2px`, offset 2px, inside the viewport) |
|---|---|
| Security overview | the Two-factor row |
| Privacy, adult | Public profile switch, Your Post, Direct Message, Download my data, Manage blocked users, Deactivate account, Delete account (Marketing emails' visual toggle and "Change guardian email" are not focusable, as before) |
| Privacy, under-18 | Your Post, Direct Message, Download my data, Manage blocked users, Deactivate, Delete, View consent status |
| Blocked users list | back link, Unblock x3 |
| Blocked users empty / load error | back link / back link, Try again |
| Direct Messages | back arrow, read-receipts switch, then one radio stop (a radio group is one tab stop; the ring is drawn on the radio, see `focus-radio-after-1280.png`) |
| Your posts | back arrow, switch |
| Download my data, intro | back arrow, password field, Cancel (Prepare my file is disabled while empty) |
| Download my data, ready | back arrow, Download file, Back to Privacy |
| Two-factor (checked only) | Turn on |

**Blocked users dialog: Escape does not close it and focus is not managed.** Opened with Enter on "Unblock alexrivers": focus stays on the opener behind the dialog, Tab goes to the next row's Unblock (outside the dialog) before reaching the dialog's Cancel and Unblock buttons (both with a visible ring), and Escape leaves it open. Behaviour, not look and feel, so it is left as it was; see section 14.

## 8. Two-factor page inside Settings (check only)

Screenshots `two-factor-status-before/after-1280/820/390.png`: pixel-identical before and after at all three widths (the scoped sheet cannot reach it), and the 60-point overflow check below includes it. At 820 and 390 the shell is in its single-column layout (it drops the rail at 820 and below), the page sits in a centred 480px column under a "Settings" back bar, the panels from round C are intact and nothing is cramped, clipped or overflowing. No Settings-wrapper issue found, so nothing was fixed. `authForm.css` and `twoFactor.css` were not edited. The two-factor toggle there is a `role="img"` visual cue with "Authenticator app: on/off" in its name, which is round C's.

## 9. Forced colours (Chromium `forcedColors: 'active'`), accessibility tree, other browsers

- Forced shots: Privacy adult and under-18, Blocked users list, empty and dialog, Direct Messages default and failed, Your posts off, Download my data preparing and ready, Security overview. Switch rails and knobs, the selected radio row and dot, pills, the avatar disc, the empty panel, the progress bar and the dialog are visible with system colours (`Highlight`, `HighlightText`, `CanvasText`, `ButtonText`, `GrayText`); every control keeps a border. One fix came out of it: forced colours drop `box-shadow`, so the selected option's second ring pixel is now a real 2px border there.
- Not mine, seen in the same shots: `SettingToggle` (the Public profile switch) has no forced-colours rule and keeps a green rail; the Settings rail's active row is not distinguished from the other rows on the Direct Messages and Blocked users shots (its `aria-current` is set; the fill is a background). Both are in the Account builder's files.
- Accessibility tree (`ariaSnapshot()` of the changed controls; this is not a screen-reader test): Public profile `switch "Public profile" [checked]`; read receipts and sensitive-media `switch` with their names and `[checked]`; `group "Who can message me"` with three named `radio`s (one `[checked]`); each Unblock `button "Unblock <name>"`; the load error `alert` followed by `button "Try again"`; the dialog `dialog "Unblock alexrivers?"` with a heading and two buttons; the Download button, the `progressbar "Preparing your file"` and the `status` regions. Roles, names and states were as expected; nothing was changed by the pass except the added retry button.
- Playwright's Firefox and WebKit: only Chromium is installed here (`/opt/pw-browsers` holds `chromium` and `chromium_headless_shell`), and I installed nothing, so **Firefox: not checked. WebKit: not checked.**

## 10. Tablet and layout findings

Overflow check at 1280, 1024, 820, 768, 390 and 320 on ten page states (Security, Two-factor, Privacy adult and under-18, Blocked list and empty, Direct Messages, Your posts, Download my data intro and ready): 60 checks, no horizontal overflow and nothing in the content panel wider than the viewport. The Settings shell switches to its single-column layout at 820 and below (the rail is gone and the back bar shows), so 820 and 768 render as the phone layout in a 480px centred column; Direct Messages and Your posts at 820 (`dm-*-after-820.png`, `posts-*-after-820.png`) show three 60px options, the switch row and the banner with room to spare, and 1024 keeps the rail with the 536px column beside it. One real finding, at 320 (not a tablet width): the Blocked users row squeezed the name column to about 85px beside Unblock and broke long names mid-word ("Montgom/ery"). Fixed with a `max-width: 380px` rule that drops Unblock under the name, aligned with it (re-shot: `layout-blocked-after-320.png`; the name column is then 178px, no overflow at 320, 360, 390 or 768, Unblock 86 x 40 everywhere). The other 320 and 768 captures (`layout-dm-*`, `layout-export-ready-*`, `layout-privacy-under18-*`) were not opened; their overflow numbers passed. Nothing needed a tablet-only rule.

## 11. Tests and checks (light only)

- New: `apps/web/src/pages/settings/settingsPrivacyPremium.test.ts` (postcss over the five sheets: tokens only, radius allow-list, type scale and no font under 12px, Montserrat only via the display token, a reduced-motion rule for every selector that has a transition or animation, 150ms from the shared variable, keyframes only opacity and transform, a `:focus-visible` rule per interactive class, no green or alert-red text colour, every `:hover` inside `@media (hover: hover)`, row/option/button/switch/radio/spinner geometry, disabled styling, the shared sheet imported before the page sheet in seven components, the shared sheet unchanged, the copied data-export rules all scoped, computed contrast).
- Extended: `BlockedUsersPage.test.tsx` gains two tests: clicking "Try again" requests the list again, and after a failed "Load more" it repeats that page's request.
- Run in one process: `settingsPrivacyPremium`, `BlockedUsersPage`, `PrivacyLeaves`, `PublicProfileRow`, `DataExportPage`, `SettingsShell`, `TwoFactorAuthPage`: 7 files, 232 tests, all passed. `tsc --noEmit` and `eslint` on `apps/web` clean. No full suite, no API tests, no build, no e2e.

## 12. Screenshots read

9 opened at full size (`privacy-under18-after-1280`, `blocked-list-after-390`, `forced-dm-default-after-1280`, `focus-radio-after-1280`, `blocked-loaderror-after-1280`, `blocked-empty-after-390`, `export-ready-after-1280`, `posts-failed-after-820`), plus two smoke shots from the harness check that are not committed. Plus `layout-blocked-after-320.png` before and after the 320 fix (2 more full-size looks). About 28 more were looked at on contact sheets only (security and privacy before/after, Direct Messages, Your posts, the export states, the forced set). The rest of the 289 files were not opened; the pixel comparisons (two-factor before/after, data export with and without the shared sheet) and the measured sizes stand in for them. I did not open every before shot.

## 13. Not checked

A real phone or tablet; a screen reader; Firefox; Safari/WebKit; real API responses (all mocked, including an under-18 account's guardian status); real data volumes (a very long blocked list, hundreds of rows, a very long public name beyond the 3 used); the data-export download itself (the route returns an empty JSON body in the harness); the 30-day and password flows (not part of this pass); the dark theme (out of scope); the hover and press states by eye (checked by rule and test, not recorded on a hover-capable pointer); the 150ms and 240ms fades by eye (reduced motion was on for every screenshot, so the fades were checked only as declarations).

## 14. Noted but left out

- **The Blocked users confirmation dialog has no Escape handler and no focus management** (section 7). A fix is a behaviour change: move focus to Cancel on open, close on Escape, return focus to the row's Unblock, trap Tab. A follow-up task is suggested.
- `SettingToggle`: 24px tall with no 44px hit area, a forced-colours gap, and its own `:disabled { opacity: .6 }`. The Account builder owns it. The Public profile switch is the only place it is used on these pages.
- The Settings rail rows and the header links use the browser default focus ring (`auto 1px`), and the rail's active row has no forced-colours cue (`SettingsLayout.css`).
- The Privacy page's "Couldn't load your settings" state is plain centred text with no retry; the brief asked for a retry only on Blocked users, so none was added (no new wording).
- The Public profile row's own "Try again" is a text button (13/20 with a 44px hit area), not a 48 page button, because it sits inside a row.
- Duplicate `pvl-switch` (section 5.3).
- Account status "Active" is plain text; there is no status chip to give a dot cue.
- The Build Plan docx has no #727 row.
