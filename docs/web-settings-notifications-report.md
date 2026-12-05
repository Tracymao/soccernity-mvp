# Settings premium pass S3-A: Notification preferences and Display (Dev)

Decision Log #729, register Section 302. Branch `sprint-6/web-settings-notifications` (session branch `claude/festive-dijkstra-h7w9kh`), from `origin/main` `7566412`. Look and feel only: geometry, type, borders, focus, hover, motion. No route, API call, validation, wording or row order changed. No new colour, no new hex, no new dependency. The pull request is open and not merged.

Screenshots: `docs/screens/web-settings-notifications/` (87 before, taken from `main` before the first edit; 115 after, including the focus, switch, forced-colours and 1024/768/320 captures). Area test: `apps/web/src/pages/settings/settingsNotificationsPremium.test.ts` (60 tests).

## 1. What the shipped code is, against the brief

The brief describes some things the code does not ship. Shipped code is the source of truth, so none of these were added:

- **Muted accounts** is three switch rows (People you don't follow / who don't follow you / with a new account). There is no account list, no avatar, no "Unmute" button, no empty state. Not built.
- **Filters** is one switch row (Quality filter) plus a footnote. There is no checkbox list.
- **Push** has four views (Off, On, Blocked by browser, Not supported) plus loading and load error. "Not asked" and "allowed" are both the Off view (the permission is `default` or `granted` with no subscription); there is no separate panel for either. There is no test-notification control and no primary action button: the switch is the action (it asks for permission). The only buttons are "Try again" and "Check again".
- **Density** has one disabled value row ("Display density, Comfortable") and a note. There are no radio rows and no preview cards. **Language** is the only radio list (disabled). **Data usage** is two disabled switches and one disabled value row. **Accessibility** is two disabled switches and one disabled value row.
- There is no "saved" message anywhere. After a successful save the switch simply stays; the "saved" frames show that.
- No page here differs for under-18 accounts (no `isMinor` branch in any of the 11 files), so no under-18 session was run. A signed-in adult session (mocked `/auth/refresh`) was used throughout.

## 2. Values set

| Thing | Value |
|---|---|
| Hub rows (Notification Preferences, Display hub) | min-height 56, padding 12/16 (measured 66), radius 12, `1px solid var(--sn-icon-inactive)`, gap 8, label Montserrat 600 15/20, description Inter 13/20 secondary |
| Toggle rows (Push, Email, Filters, Muted, Accessibility, Data usage) | min-height 56, padding 8/16 (12 at 560px and below), radius 12, same border, title Montserrat 600 15/20, description and note Inter 13/20 |
| Disabled value rows (Text size, Display density, Image quality) | same row, fill `--sn-icon-inactive`, navy text, `cursor: not-allowed`, no opacity |
| Radio rows (Language) | 56 tall, radius 12, 20px ring (`2px solid var(--social-border-hover)`) with a 10px green dot, selected row `border-color` navy plus `inset 0 0 0 1px` navy (2px, no layout shift); disabled fill and `not-allowed` |
| Retry and Check again | 48 (`--social-control-height`), padding 0/24, 8px radius, `1px solid var(--social-border)`, Inter 600 15/20, hover `--social-border-hover` plus `--sn-elevation-1`, press 1px down, disabled treatment defined (no state uses it today) |
| Callouts (Push, Display) | radius 12, padding 16 (12 at 560px and below), 3px bar (radius 6), a 20px icon, Inter 13/20, navy text |
| Error line (load or save) | navy text, `3px solid var(--sn-semantic-alert)` left bar, padding 4/12, fades in `--social-fast` (150ms) |
| Loader | the shared `LoadingState` keeps its 150ms delay; its fade is now 150ms (was 200ms) for these pages |
| Live switch inside a row | not changed; a `::before` (`inset: -10px 0`) gives a 44x44 hit area; disabled uses `opacity: 1` and `cursor: not-allowed` (scoped under `.notif-setting`) |
| Static (disabled) switches | 44x24, `1px solid var(--social-border)` edge, `cursor: not-allowed`, no opacity; the state is the knob position |
| Inline link in the Display note | 44px hit area by `::before` (`inset: -14px -4px`; the link text box is 16px) |
| Motion | opacity fades 150ms on messages; border, shadow and 2px chevron move on hover (150ms); 1px press. Reduced motion zeroes all of it (every new transition and animation has a rule) |

Other changes: the Montserrat-everywhere stacks became `--sn-font-display` for titles and `--sn-font-ui` (Inter) for the rest; every size comes from `--sn-text-*`; 10px radii became 12 (callout) or 8 (button); the 999px pill stays (`--sn-radius-full`, the switch). The old `.notif-rows--live` 12px description override was removed (descriptions are 13/20).

**Row class rename.** `NotificationCentrePage.css` defines a global `.notif-row` (padding 16/20, `cursor: pointer`, `border: none`, radius 12). It bled into these settings rows (the 20px left indent in the before shots). The settings row family is now `.notif-setting`, `__body`, `__title`, `__desc`, `__note`; the ids that tests read (`notif-<key>`) are unchanged.

Markup added (no wording): the `socialControls.css` import ahead of the page sheet in nine components; `notif-hub` / `display-hub` classes on the two hub lists (scoped, because `SettingsLayout.css` is not mine); three decorative `aria-hidden` icons in the Push callouts (info, bell-off for Not supported, warning for Blocked).

## 3. Pages and states restyled

Every state below at 1280, 820 and 390, before and after (29 states x 3 widths x 2).

- Notification Preferences hub; Push (not asked, allowed, on, blocked, not supported, loading, load error, turning on, permission prompt dismissed, turn-on failed); Email notifications; Filters (off, on, saving, saved, save error, load error, loading); Muted accounts (default, saving, save error, load error, loading).
- Display hub; Accessibility; Display (density); Language; Data usage.
- Extra captures: switches on and off (Muted, Data usage), keyboard focus (hub row, switch, Try again button, the Display note link, the Display hub row), forced colours (Preferences, Push on, Push blocked, Density, Language, Email, Filters on and off), and Preferences, Push blocked, Language and Email at 1024, 768 and 320.

A focus capture of a radio row does not exist: the Language radios are `disabled` and cannot take focus (see Keyboard walk).

## 4. Computed contrast

Computed from the real light-theme token values (the same method as `authContrast.test.ts`; the test file asserts the thresholds).

| Pair | Ratio | Needed |
|---|---|---|
| navy text on white | 12.58 | 4.5 |
| navy text on the green tint (callouts) | 11.42 | 4.5 |
| navy text on the `--sn-icon-inactive` fill (disabled rows) | 9.54 | 4.5 |
| secondary text on white (13/20 descriptions) | 5.01 | 4.5 |
| secondary text on the green tint | 4.55 | 4.5 (callouts use navy anyway) |
| secondary text on the `--sn-icon-inactive` fill | 3.80 | fails, so disabled rows use navy text, not secondary (the brief quotes 4.35; this method gives 3.80 when the fill is composited over white) |
| control border navy 60% on white (retry, static switch edge) | 3.76 | 3 |
| radio ring navy 80% on white / on the disabled fill | 6.80 / 5.15 | 3 |
| navy 60% on the disabled fill | 2.85 | fails, so the ring uses the 80% mix |
| alert red bar and icon on white / on the green tint | 4.12 / 3.74 | 3 |
| green radio dot on white | 2.38 | a mark inside a navy ring, never the only cue |
| switch knob (navy) on the inactive track | 9.54 | 3 |
| row and card border (decoration) | 1.32 | decoration only, unchanged |

The off switch track on white is 1.32:1; the navy knob and its position carry the state. That is the shared switch's own design, not changed here.

## 5. Keyboard walk (Chromium, Tab from the page heading)

Each stop in the panel had a visible `2px solid` navy outline at 2px offset, was in the viewport and had no clipping ancestor (checked by script; frames for four stops are in the folder).

| Page | Stops |
|---|---|
| Preferences hub | 4 row links |
| Push off / on | 1 (the switch); blocked: 1 (Check again, the switch is disabled); load error: 1 (Try again); not supported: none |
| Email | none (the switches are static, not focusable) |
| Filters | 1 switch; load error: 1 (Try again) |
| Muted accounts | 3 switches |
| Display hub | 4 row links |
| Accessibility, Language, Data usage | none (everything is disabled or static) |
| Density | 1 (the "Accessibility" link) |

Space on a switch toggles it. There is no dialog, menu or popover on any of these pages, so there is no Escape or focus-return case to record. **Finding (existing behaviour, not changed):** after a keyboard toggle the switch is `disabled` while the save runs, so focus drops to `<body>` and is not restored; a keyboard user has to tab back to it. A fix changes behaviour (not disabling, or restoring focus), so it is listed under "Noted but left out".

## 6. Forced colours (Chromium `forcedColors: 'active'`)

Checked: Preferences, Push on, Push blocked, Density, Language, Email, Filters on and off. Findings: the live switch's track and knob vanished (both background-only); fixed by a scoped system-colour rule in `SettingsNotificationsPage.css` (off: `CanvasText` outline and knob; on: `Highlight` fill, `HighlightText` knob). The static switches, hub and toggle rows, callouts (3px bar in `CanvasText`), error lines, retry button, radio rows (selected row `2px Highlight` border and a `Highlight` dot and ring) and disabled rows (`GrayText` border and text) each have a `forced-colors` rule and are visible in the captures. **Not fixed, not mine:** in forced colours the Settings rail's active row loses its navy fill and is indistinguishable from the others (`SettingsLayout.css`, the shell; `aria-current="page"` is present). Listed for the shell owner.

## 7. Accessibility tree (Playwright `ariaSnapshot`; not a screen-reader test)

All 14 page states were dumped. Switches are `switch "<name>"` with `[checked]` / `[disabled]` (name from `aria-labelledby`). Radios are `radio "<name>"` with `[checked]` / `[disabled]` inside `radiogroup "Language"`. Retry and Check again are `button`. Load and save errors are `alert`; the blocked callout is `status`. The static switches are `img "<label>: off (not adjustable yet)"` (unchanged: they are not controls). The disabled value rows ("Text size ... Default") expose their value as plain text; `aria-disabled` on the `<li>` is not exposed because the element has no role (unchanged).

## 8. Layout checks

Measured at 1280, 1024, 820, 768, 390 and 320 for all 29 states: no horizontal overflow and no element outside the viewport. The shell switches to its single-column layout below 1000px (so 820 and 768 show the mobile shell, 1024 the two-column one); that is the existing breakpoint and was left alone. At 320 the Email sub-rows were cramped (34px indent, "Posts emailed to you" wrapped); the indent is now 20px at 560px and below.

Measured computed sizes (1280, Chromium): hub row 66, toggle row 56 (no description) / 90 (one description), radio row 56, retry 48, ring 20, live switch hit area 44x44, display-note link hit area 44 tall, radii 12 on rows and callouts, 8 on the button, hover border `rgb(83,88,132)` (navy 80% mix) plus `0 1px 3px` shadow and a chevron `translateX(2px)`, press `translateY(1px)`.

## 9. Firefox and WebKit

Not checked. Only Chromium was used; no other engine was installed or tried.

## 10. "Code only" list (things the code ships that the Figma frames never drew), for the Figma builder

- Push: the "Turning on…" and "Turning off…" status lines (`push-saving-after-*`); the permission-prompt-dismissed message (`push-dismissed-after-*`); the turn-on-failed message (`push-save-error-after-*`); the Check again button in the Blocked state (`push-blocked-after-*`); the loading and load-error states (`push-loading-after-*`, `push-load-error-after-*`).
- Filters and Muted: "Saving…" (`filters-saving-after-*`, `muted-saving-after-*`), the save-error line (`filters-save-error-after-*`, `muted-save-error-after-*`), the load-error line with Try again (`filters-load-error-after-*`, `muted-load-error-after-*`), the loader (`filters-loading-after-*`, `muted-loading-after-*`).
- The three callout icons (info, bell-off, warning), the disabled value rows with their grey fill (`accessibility-after-*`, `density-after-*`, `data-usage-after-*`), the disabled radio rows with the selected 2px navy border (`language-after-*`), the two-line wrapped hub rows at 390 (`prefs-default-after-390`), the forced-colours versions (`forced-colors-*`).

## 11. What the Accessibility toggles do today

"Reduce motion" and "Increase contrast" are static `role="img"` spans labelled "off (not adjustable yet)". They control nothing: there is no client-side preference store, no data attribute and no CSS keyed to either (searched `apps/web/src`; the only matches are the two pages themselves). The app honours the operating-system `prefers-reduced-motion` only. Nothing was wired to them. Data usage's "Autoplay videos" shows On but is equally static (the status log's note on Decision Log #715 already records that this row is not wired).

## 12. Not checked

A real phone, a real touch target (the 44px hit areas were checked with `elementFromPoint`, not a finger), a screen reader, real API responses (every call was mocked with `page.route`), real data volumes, Firefox, WebKit, a real browser permission prompt (the `Notification`, `serviceWorker` and `PushManager` objects were faked), an under-18 session (none of these pages differs), the knob slide (it belongs to the shared switch and was not touched), the 150ms fades by eye (screenshots were taken with reduced motion on; the declarations and the zero-motion rule are asserted by the test).

Screenshots opened at full size: 29 views, of which 18 are final-state files (the rest were superseded by a later fix and re-shot); the other final captures were read on contact sheets only (about 90 thumbnails across 9 sheets, including every 390 and 820 state and the 1024, 768 and 320 captures). The 84 other before-shots were not opened; the before and after pairs were compared through the numbers and the after frames.

## 13. Noted but left out

- **The shell's active rail row disappears in forced colours** (`SettingsLayout.css`). Belongs to the shell owner.
- **Keyboard focus is lost after toggling a switch** (disabled while saving; see section 5). A behaviour change; not made here.
- **The shared switch** (`SettingToggle.css`): its knob does not slide (it swaps `left` and `right`), its hit area is 44x24, and its disabled state uses `opacity: 0.6`. This pass works around the hit area and the disabled opacity inside the notification rows only (scoped selectors); the Account builder owns the switch and should fix it at the source, after which the `.notif-setting .setting-toggle` rules can be deleted.
- **Shell row style**: the hub lists use the shell's `.settings-link` markup, restyled here with `notif-hub` / `display-hub` scoped rules. If the Account builder gives `.settings-link` the same 56/12 look, those rules become redundant.
- The shell's page title and lead (`.settings-page__title`, `.settings-page__lead`) are still Montserrat with secondary colour; not mine.
- `LoadingState` (a spinner, not a skeleton) is shared; only its fade time was overridden here.
- Disabled value rows carry `aria-disabled` on an `<li>`, which assistive technology does not expose.
- The Muted accounts hub description still uses a straight apostrophe ("don't"), unchanged copy.
- The Push page header comment and the `docs/figma-w8-settings.md` frames describe a "Callout" without icons; the icons are new.
- The build-plan docx has no #729 row (the docx is not edited).
- Not Done: no test was added for the retry button behaviour itself; the existing `NotificationSettingsLeaves.test.tsx` and `PushNotificationsPage.test.tsx` already click "Try again" and assert the re-read. The area test asserts the button's 48px height and that both components render it.

## 14. Checks run (light only)

`tsc --noEmit` and `eslint` over `apps/web` (tsc) and `src/pages/settings` (eslint): clean. `vitest` over `src/pages/settings` in one process: 15 files, 305 tests pass (including the 60 new ones); `noDeveloperNotes`, `fonts` and `pendingCopyManifest` also pass. No full suite, API test, build or e2e (CI does those). The Chromium harness (mocks, screenshots, measurement, keyboard walk, accessibility tree) lived in the scratchpad and was not committed.
