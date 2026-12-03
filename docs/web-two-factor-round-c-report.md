# Round C: the two-factor family (web, admin, admin sign-in)

Decision Log #694, register Section 271. Branch `claude/two-factor-premium-round-c-0gcvfa`.

**No schema, API, route, copy or colour change.** Visual and layout only. No new hex, no new token value, no new dependency. Every `[COPY PENDING LEGAL REVIEW]` string is untouched. Light mode only.

How it was checked: Playwright (Chromium) against the Vite dev servers with the API mocked by `page.route`, reduced motion on for the screenshots, at 1280 and 390 wide (plus 320 for the web code prompt). Lint, typecheck and the touched-area vitest files were run. Full suites, builds and e2e were not.

Screenshots: `docs/screens/two-factor-round-c/` (`web-*-1280/390.png`, `admin-*-1280/390.png`). I opened the contact sheets and the individual files for every state listed; I did not open every one of the 103 files at full size.

## 1. Values set: web

All in `apps/web/src/pages/twoFactor/twoFactor.css`, on the `apps/web/src/styles/authForm.css` variables. Added to `authForm.css` as variables: `--auth-stacked-height: 52px`, `--auth-code-box-width: 52px`, `--auth-code-box-height: 60px`, `--auth-code-box-width-mobile: 44px`, `--auth-code-box-height-mobile: 54px`.

| Item | Value |
|---|---|
| Controls | 48px high, radius 8 |
| Stacked mobile buttons (≤560px) | 52px, full width |
| Field border | `--auth-border` (navy 60% mixed with white), hover `--auth-border-hover` (80%) |
| Focus | navy 2px outline, offset 2, `--sn-green-tint-28` halo |
| Code boxes | 52×60 desktop, 44×54 mobile, `flex: 0 1 auto; min-width: 0` so they shrink to fit (43px each at 320) |
| Invalid code box and invalid input | navy 2px border |
| Links | navy 600, 2px green underline, 3px plus tint on hover, 44px tall hit area (negative block margin keeps the layout tight); real `<a>` elements keep the visible underline |
| Banners and callouts | green-tint-12, 3px navy left bar, padding 16, radius 8, 14/21 text |
| Toggle | hit area at least 44×44 (pseudo-element), focus-visible ring |
| QR | 200px, `--auth-border` |
| Setup key | wraps, `--auth-border`, `user-select: all` |
| Backup codes | 2 columns, 1 under 480px, 16px monospace |
| Fonts | headings Montserrat 600 (`--sn-font-display`), everything else Inter (`--sn-font-ui`); nothing under 14px in the prompt, nothing under 12px in the sheet |
| Entrance | fade and 8px rise, 240ms, 40ms stagger (capped at four steps); all animation and transition off under `prefers-reduced-motion` |

Premise corrected: the brief said the three emailed-link recovery pages were on the shared guardian sheet. They were on their own. `recoveryParts.tsx` now adds the `guardian` class and imports `guardianShared.css` and `GuardianWithdrawalPage.css`; `recoveryPages.css` is now a comment-only stub (kept so the import path stays valid). `TwoFactorAuthPage` wraps the step body in `<Fragment key={view.kind}>` so each step is new on screen and the entrance runs; no state or order change.

## 2. Values set: admin, and what each was matched to

Files: new `apps/admin/src/styles/authForm.css` (shared values), `pages/AdminLoginPage.css`, `pages/two-factor/twoFactor.css`.

| Item | Value | Matched to |
|---|---|---|
| Sign-in card | max 420, radius 12, padding 40×36, `--sn-elevation-2` | brief; radius 12 and shadow match the Roles/profile cards (`--sn-radius-lg`, `--sn-elevation-2`) |
| Logo / wordmark | 32 / Inter 600 20 | brief |
| Title / subtitle | 600 24/32, 14/21 | brief |
| Fields and buttons | 44px, radius 8 (`--sn-radius-md`) | brief; Roles dialog fields are also 8 |
| Field border | navy 60% mixed with white, hover 80%, as `--admin-auth-border` / `-hover` | brief |
| Focus | navy 2px ring plus 4px green halo | brief |
| Labels | 600 14 | brief |
| Disabled primary | navy 75% mixed with white, `cursor: not-allowed`, `pointer-events: none` | brief; the fill is chosen for 4.5:1 with white text (below) |
| Callouts | 12×16, radius 8, 14px; alert colour on the 3px bar only (navy text) | brief |
| Code cells | 44×52, `flex: 0 1 44px; min-width: 0` (fit 360px); active cell gets the focus ring; wrong code is a navy 2px border on the other cells | brief |
| Enrolment QR | 216, key wraps (`overflow-wrap: anywhere`) | brief |
| Backup codes | 2 columns, monospace 15px | brief |
| Copy button, checkbox target | 44px | brief |
| Card (Settings) | radius 12 | Roles card |
| Pills | 28px tall, 12px side padding | brief (Roles uses 24; see below) |
| In-session dialogs | kept in the Roles dialog style; the dialog shadow is unchanged | Roles dialog (`removeAccount.css` / profile dialogs) |
| Motion | 150ms hover/focus, 240ms entrance, 40ms stagger, off under reduced motion | brief |

## 3. Measured contrast

Computed from the real token values (navy `#282E65`, white, green-tint-12 over white = `rgb(239,247,229)`), the same arithmetic as the tests. Computed, not measured on screen.

| Pair | Ratio | Needed |
|---|---|---|
| Field border, navy 60% on white (web and admin) | 3.76:1 | 3:1 |
| Same border on green-tint-12 (setup key box) | 3.41:1 | 3:1 |
| Hover border, navy 80% on white | 6.80:1 | 3:1 |
| Navy invalid border on white | 12.58:1 | 3:1 |
| Navy link text on green-tint-12 | 11.42:1 | 4.5:1 |
| Navy text on white | 12.58:1 | 4.5:1 |
| White text on disabled primary (navy 75% on white) | 5.82:1 | 4.5:1 |

Tests: `apps/web/src/styles/authContrast.test.ts` (new "two-factor contrast" block: border rules and the border, link, banner and invalid pairs), `apps/web/src/styles/authForm.test.ts` (two-factor sheet: tokens only, shared variables, no font under 12px, flat media queries, reduced motion), `apps/admin/src/pages/two-factor/twoFactorStyles.test.ts` (new: tokens only, no font under 12px, reduced motion, motion values, disabled guard and 4.5:1, 3:1 borders). These are CSS text and arithmetic checks; they do not render anything.

Checks run and passed: web `tsc`, `eslint` on the touched files, vitest for `src/styles`, `src/pages/twoFactor`, `src/pages/settings` (19 files, 385 tests); admin `tsc`, `eslint` on the touched files, vitest for `src/pages` (46 files, 903 tests).

Layout measured in the browser: no horizontal overflow at 320, 360 or 390; web code boxes 43px at 320; web entrance runs with motion on and not under reduced motion; buttons 48px with radius 8; links have a visible underline and a 44px box.

## 4. Not checked

- A real phone (touch targets, keyboard, autofill, the one-time-code autofill).
- Firefox and Safari. Only Chromium was used. `color-mix` and `:has()` are used.
- A screen reader.
- Keyboard-only use end to end (focus rings were seen in screenshots; tab order was not walked).
- Forced colours (the admin file already had a forced-colors rule; the new rules were not seen in that mode).
- A real authenticator scan of the QR, and entering a real code.
- A real backup-code download and a real clipboard copy. The Download button (added after this report's first version, Decision Log #695) is covered by a jsdom test of the file name, text and Blob handling; no browser save dialog or downloaded file was opened.
- Real API responses. Every screenshot uses mocked responses.
- The screenshots use reduced motion, so the entrance itself is not in them. It was checked by script only.
- Full test suites, build and e2e.

## 5. Noted but left out

- **Download button: added afterwards, at the founder's request (Decision Log #695, register Section 272).** The brief named Copy and Download for admin backup codes but the shipped screens only had Copy, so the first pass styled Copy only. "Download codes" now sits beside "Copy codes" in `BackupCodesPanel` (sign-in enrolment and the Settings regenerate dialog). It saves `soccernity-admin-backup-codes.txt`: the same text Copy writes (ten codes, 5-5, one per line, plus a final newline), through a short-lived Blob URL that is revoked at once; nothing is stored, sent or logged. It does not tick the saved box or release the session. No API, route or schema change. The label and file name are new strings in `twoFactorCopy.ts` and are not marked `[COPY PENDING LEGAL REVIEW]`; they follow the existing "Copy codes" wording. At 320px the label wraps to two lines inside the 44px button; at 360 and 390 it is on one line. The web backup-code panel has no Download and was not asked for one.
- **In-session admin buttons stay 40px, not 44.** The brief says buttons are 44px; the Settings card and dialogs already use 40px radius-md buttons matching Roles, and I kept them. The sign-in and enrolment screens are 44.
- **Pills are 28px; Roles uses 24.** The brief says 28, so the two-factor pill is 28 and the Roles pill is untouched.
- **Dialog shadow left alone.** The shadow is reused by the Competitions dialogs; changing it would move another page.
- **The web toggle is not interactive in the shipped page.** I gave it the 44×44 target and focus ring the brief asks for and changed nothing about what it does.
- **Dialog fields have no 3:1 border.** In the Roles-style dialogs the fields are tint-filled with a transparent border, as in Roles; I matched Roles rather than the sign-in fields. Worth a decision.
- **"Wrong details" sign-in state not shown.** I could not reach it in the pages as built, so it has no screenshot; the wrong-password and required-notice states are shown.
- **Callout bar added.** The admin banner now has a 3px bar (alert colour on the bar only, as the brief says); it had none.
- **Navy, not alert, invalid border.** The brief asks for navy 2px on a wrong code; that is a shape change, not a colour one, so the wrong-code state relies on the border weight, the callout text and `aria-invalid`.
- **`.guardian` correction and stub file** (see section 1).
- **Keyed Fragment in `TwoFactorAuthPage`** (see section 1). Re-mounts the step body when the step changes. Anything holding input state across steps would lose it; I did not audit for that beyond the screenshots and the settings tests passing.
- **Admin `invalid` prop on `CodeInput`.** Optional, defaults to off; the only behaviour it drives is `aria-invalid` and the border class.
- **The Settings page title and shell are shared chrome**, not part of this round. At 390 the admin shell itself does not collapse (sidebar stays, content squeezes), which is how it was before; the dialogs and cards inside it fit.
- **Harness.** Mocked APIs and reduced motion; the screenshots are evidence of layout, not of live behaviour.
