# Settings round, pair S1 (Dev): shell, Account, Deactivate and Delete account

Decision Log #725, register Section 298. Branch: the brief named `sprint-6/web-settings-account`; the harness assigned `claude/vibrant-cray-qmyzmu`. Started from fresh `origin/main` `7566412`. Not merged; one PR, opened only if asked.

**Look and feel only: geometry, type, borders, focus, hover, motion.** No route, API call, validation, wording, field order or row order changed. No new colour and no new hex (the three literal `#fff` white labels are now `--sn-text-on-navy`, the same value; the one green text colour, the Deactivate back link, is now navy 600 with a green underline). No new dependency. Safeguarding and account-lifecycle behaviour is the same before and after (see "Behaviour that did not change").

Numbering: Decision Log #725 and register Section 298 were free on `main` (the register's last section is 293, the last Decision Log entry in the register is #720). Nothing else in this round has merged yet, so no renumbering was needed.

## 1. What changed, and what did not

**Pages and states restyled (all with BEFORE, from clean `main`, and AFTER shots at 1280, 820 and 390):**

- Settings shell: landing `/settings`, mobile hub `/settings/menu`, the left rail, the mobile "Settings" back bar, the white panel.
- Account overview, Account information (default, minor, saving, saved, phone error, server error), Change email (password step, typed, wrong password, new-address step, address error, waiting, two-factor code, wrong code, sent, sent again, server error), the public email-change confirm page, Change password (empty, filled, mismatch, too short, wrong current password, saving, success), Club representation (list, selected, saving, saved, save error, load error, empty).
- Deactivate (intro, confirm, typed, busy, wrong password, success, signed out) and Delete (empty, typed, busy, wrong password, success, signed out).
- The shared `SettingToggle` switch (shown on the Muted accounts page: on, off, focus, disabled).
- 165 BEFORE and 165 AFTER pairs, plus 70 extra AFTER shots (focus rings, hover, forced colours, the progress line).

**Values set (all from `--sn-*` tokens and `styles/socialControls.css`; no new colour, no new hex):**

| Thing | Value |
|---|---|
| Fields and page buttons | 48px tall, 8px radius, 16px side padding |
| Control border | 1px at `--social-border` (navy 60% on white), `--social-border-hover` on hover |
| Settings rows (rail, landing, hub, All-settings card) | min 56px, 12px radius, 1px decorative border, hover lifts the border and adds `--sn-elevation-1`, chevron nudges 2px right |
| Active rail row | navy 600 text on the green tint, 3px green bar on the left (it was a solid navy fill) |
| Panel | 16px radius (`--sn-radius-xl`), 24px padding (32 from 1024px), no card chrome on mobile |
| Switch | 44x24 track, 20px knob, check mark on the knob when on, 44px hit area, disabled is grey fill with not-allowed |
| Focus | `:focus-visible` 2px navy outline, 2px offset, on every link, button, field, row, radio and switch |
| Text | nothing under 12px; Montserrat 600 titles, Inter elsewhere; no text in green or red |
| Motion | 150ms, transform / opacity / colour only; step fade 150ms with a 4px rise; spinner 600ms; success progress line 2500ms |
| Reduced motion | every new transition, animation and transform has its own override; hover transforms are cancelled inside the hover query |
| Forced colours | bars, dots, discs, checks and the progress line restated in system colours |
| Back links and in-text links | navy 600 with a 2px green underline, 44px hit area (`::before` inset -12px) |

**Deactivate and Delete (scoped to `.acct-flow`):** keep the navy button (no red). Notes are 12px panels on the green tint with a 3px green bar. The password field is 48px with a visible label. Errors are navy text with a 3px alert bar and a 16px alert icon (the icon is drawn in CSS; the alert colour is a mark, never text). Busy keeps the words and adds a 16px spinner (`aria-busy` on the button); Cancel looks disabled while busy but is still live, as before. A 150ms step fade on the two Deactivate steps, and focus moves to the step heading when the step changes (not on first load). Success is a panel with a check icon and a 4px progress line that runs the existing 2500ms redirect delay. Under 560px the two buttons stack full width with the primary on top (`column-reverse`; DOM and tab order unchanged).

**Not changed:** routes, API calls, validation, wording (every copy string and `[COPY PENDING LEGAL REVIEW]` tag), field order, row order, session handling, the safeguarding fields and the age and consent restrictions. No new dependency. Privacy, Security, Notifications and Display sheets and pages, `DataExportPage.tsx`, `socialControls.css`, AppShell, the Report forms and every other area are untouched.

**Files:** CSS rewritten in `SettingToggle.css`, `SettingsLayout.css`, `EmailChange.css`, `ChangePasswordPage.css`, `ClubRepresentationPage.css`; `accountActions.css` has two base rules edited in place (`.acct-flow`, `.acct-flow__back`) and a long scoped section appended. Components got class names, a `socialControls.css` import ahead of their sheet, and (Deactivate and Delete) the markup for the panel, icon, spinner and focus move. New test `settingsAccountPremium.test.ts` (141 tests).

## 2. Inactive account: it did not move

`InactiveAccountPage` shares `accountActions.css`. Its look comes from `.acct-interstitial` rules layered over the base rules, so the base rules are left alone and every new rule starts with `.acct-flow`. A test hashes the rules above the marker comment against `main`'s copy and passes.

BEFORE and AFTER screenshots of both Inactive states (choices, and the delete confirm) at 1280, 820 and 390 were compared pixel by pixel: **all six are identical**. `grep -rn "accountActions" apps/web/src` shows only `InactiveAccountPage`, `DeactivateAccountPage` and `DeleteAccountPage` as importers.

## 3. Shared sheets: what moved on pages I was told not to edit

- **Download my data** (`DataExportPage`, Privacy pair, not edited): it reuses the `.cpw` classes from `ChangePasswordPage.css`, so it moves with the new look: 48px password field with a 3:1 border, 48px buttons, a 44px back arrow, a heavier label. Its disabled "Prepare my file" is now the grey disabled style with dark text. The page sits inside the new Settings panel and the Privacy rail row is the green-tint active row. Screenshots: `download-data-before/after-*`.
- **Email changed page** (`EmailChangeConfirmPage`, public, outside the shell): same `.ec` sheet, so the heading, text and the 48px "Log in" button move; the layout is the same.
- **Every other Settings page** (Privacy, Security, Notifications, Display) moves with the shell: rail rows, panel, back bar and the switch. This is the intent of the shell pass; the pages' own sheets were not touched. The other two Settings builders consume `SettingToggle.css` and the shell without editing them.
- **Rail divider removed** (the 1px vertical line between rail and content): the rows and the panel now carry the separation.

## 4. Contrast (computed from the token values, not measured from pixels)

| Pair | Ratio |
|---|---|
| Navy on white | 12.58:1 |
| Navy on green tint | 11.42:1 |
| Navy on green | 5.28:1 |
| White on navy | 12.58:1 |
| Secondary text on white / on green tint | 5.01:1 / 4.79:1 |
| Control border (navy 60%) on white / on green tint | 3.76:1 / 3.41:1 |
| Hover border (navy 80%) on white | 6.80:1 |
| Navy label on the disabled fill | 9.54:1 |
| Alert red on white (bar, field border, icon: marks, not text) | 4.12:1 |
| Green on white (the switch track, dots, bars: fills) | 2.38:1 |

Notes, not hidden: (a) the brief quoted 4.35:1 for navy on the disabled fill; the computed value is 9.54:1, so I used the computed one. (b) The disabled fill itself against white is 1.32:1; disabled controls are exempt from the 3:1 rule and the label carries the state, but it is low. (c) The success progress line is green on a green tint at 1.76:1. It is decorative (the sentence "Taking you to the login page..." says the same), but it is below 3:1. (d) The on-switch track (green) is 2.38:1 against white; the control is bounded by its 1px 3.76:1 border and the state is carried by the knob (navy on green 5.28:1, white check on navy 12.58:1), not by the track colour.

## 5. Keyboard walk

Real Tab presses in Chromium at 1280 (390 for the hub and the mobile overview), recording each stop's outline, size and whether the ring is clipped. For the pages I touched:

- **Every stop in the Settings area shows a `solid 2px offset 2px` ring** on every page walked (landing, hub, overview at 1280 and 390, information, change email (password, new, two-factor, sent), change password (and its done state), club representation, deactivate (intro and confirm), delete, email-changed page, muted accounts with two switches). No stop is clipped by its container in the Settings area.
- Tab order is DOM order everywhere. Deactivate and Delete confirm: Back link, password field, Cancel, then the primary button. Under 560px `column-reverse` shows the primary above Cancel, so **visual and tab order differ there** (primary is read second, drawn first). This is the one deliberate mismatch.
- Club representation is a radio group: Tab lands on the selected radio, arrow keys move between rows; that is native behaviour, so the walk shows one stop for the three rows.
- Switches are 44px wide and 24px tall as boxes, with a 44px-high hit area from `::before` (the walk reports the box, so it prints 24; the CSS test checks the inset, and I did not measure the hit area in the browser).
- The "Use a backup code instead." link measures 20px tall as a box; its `::before` pad gives a 44px target (changed from -11px to -12px after the walk showed 42px).
- Header stops (search field, nav icons) are AppShell and not part of this change. The walk shows the search input with `outline: none` and the nav links clipped; both are AppShell's, noted in section 9 (the clipped flag is my probe's reading, not a confirmed defect).
- **A bug found and fixed during the walk:** the Deactivate page moved focus to its heading on first load under StrictMode (the "skip the first render" flag was consumed by the first effect pass, so the second pass focused the heading). It is now compared against the previous step, and a StrictMode test covers it.

## 6. Forced colours

Chromium forced-colors emulation, at 1280 and 390: landing, account overview, club representation (selected row), Deactivate intro, error and success, change-password error, and the switch (on, off, disabled). Bars, dots, discs, the check and the progress line are visible in system colours; the selected club row keeps its heavier border and a filled radio; links turn `LinkText` as expected. Two things found and fixed: the Deactivate error icon lost its "!" (the forced-colours rule replaced the whole background), now restated; the disabled off-switch draws in `GrayText`, which this emulated palette renders as a dark red. That is the system's colour, not mine. Not checked on Windows High Contrast itself.

## 7. Accessibility tree

`ariaSnapshot` was captured for all 17 walked pages, but I read only four of them (Deactivate intro, Club representation, the email-changed page, Change email step 2). In those: headings keep their levels (Deactivate `h1`, the others `h2`), the radio group has its name, the Club "Save" button is `[disabled]` until a different club is picked, and the Cancel link keeps its URL. The switch's `role="switch"` and the busy button's `aria-busy` are from the code and its tests, not from a tree I read. No markup was added that a screen reader would read twice: the spinner, the alert icon, the success check and the progress line are CSS `::before`/`::after` or `aria-hidden`. **Not checked with a real screen reader.**

## 8. Browsers and tablet

- **Firefox and WebKit: not checked.** `/opt/pw-browsers` has Chromium only; nothing was installed.
- No horizontal overflow at 1280, 1024, 820, 768, 390 or 320 on the eleven pages measured (66 combinations). Rail rows never wrap.
- **Tablet (820 and 768):** the shell switches to the single-column mobile layout at 820 (existing `useIsMobile`), so the rail is not shown and the page is a 480px column centred in the viewport with the "Settings" back bar above it. 1024 shows the rail (300px) and a 620px panel. The 480px column on a tablet leaves wide empty margins; this is unchanged behaviour, not a regression.
- Of the 820 images only the account overview and the Deactivate intro were opened at full size.

## 9. Noted but left out

- AppShell: the header search input has no visible focus ring (`outline: none`) and its nav links report as clipped in the walk. Not touched (AppShell is out of scope).
- A green request-in-flight line shows across the top of every pending state (busy Deactivate, saving, sending). It is in the BEFORE shots too (identical pixels), so it is app-wide and not from this change.
- Club representation has no search field (the brief mentioned search); the page never had one.
- The "Change email" control beside the read-only address is the same anchor and route as before; its class changed from the button style to a link style (navy 600, green underline).
- Cancel while a Deactivate or Delete request is in flight looks disabled (grey, not-allowed) but still navigates, exactly as it did before.

## 10. Code only (for the Figma builder)

These exist in code and are not drawn the way the code now renders them. Candidates, from the code and screenshots, not compared against the Figma file (it was not opened):

- Rail rows as 56px bordered cards with the 3px green bar active state; the divider line removed.
- The 44x24 switch with the check on the knob, and its disabled state.
- The Deactivate and Delete flows: note panels, error with the alert icon, busy spinner, success panel with the progress line, stacked buttons under 560px.
- Account information's "Change email" link; the saved and sent messages with a green dot and a check.
- Club representation rows: 2px navy selected border, drawn radio with a check.
- Focus rings and hover lift on rows.

## 11. Not checked

- Firefox, WebKit, Safari, a real phone, a real screen reader, Windows High Contrast.
- Real API data and volumes: the pages ran against a mocked API with one user and a made-up club list.
- The animations were not watched in motion. Computed values and end-state frames were read; the progress line was checked at its start and end (and Delete's end) with timers held.
- No full test suites, no build, no e2e, no API tests (instruction). CI does those.
- The Build Plan docx has no #725 row (not edited).
- Dark mode: the app has one active theme; not exercised.

## 12. Checks run

`tsc --noEmit` and `eslint` on `apps/web` touched directories: clean. Vitest on `src/pages/settings`, `src/pages/account` and `src/pages/email-change` in one process, files run one after another: **17 files, 394 tests, all pass** (including the 141 new ones). A mocked-API headless Chromium harness (never committed) took the screenshots.

A harness fault worth recording: my first BEFORE set was taken from a throwaway checkout whose dev server refused to serve the web fonts (Vite's file allow-list blocked the symlinked `node_modules`), so those images were in a fallback font and the typography comparison was meaningless. All 165 BEFORE images were re-taken after fixing that, and every comparison above uses the re-taken set.

**Screenshots opened at full size: 26 file opens in the part of the session after the last context summary (one file opened twice); views made before the summary are not counted here, so this is a floor, not the total.** Everything else was checked on contact sheets (five at 1280 of 20 images each, four at 390 of 24 each, all nine opened), which show layout and state but not text or pixel detail. The 820 set was not viewed apart from three full-size images and the pixel comparisons for the Inactive, Download and Email-changed pages; the BEFORE set was viewed only for landing, Inactive, Download and Email-changed (the rest of the BEFORE images feed no claim here).
