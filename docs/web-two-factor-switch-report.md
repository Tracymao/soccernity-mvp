# Web: Two-Factor Auth uses the shared Settings switch (A10-A)

Date 2026-12-07. Branch `claude/intelligent-hamilton-bsoy18` (the brief names `sprint-6/web-two-factor-shared-switch`; the session harness fixes the branch). Decision Log #816, build-register Section 353 (both were free on `main` at 99965421 when I started and again when I finished). The pull request is not merged. Screenshots: `docs/screens/web-two-factor-switch/`.

The founder's decision (Mon 2026-12-07): "Move the code to the shared switch." The four live Two-Factor frames in Figma already draw the shared switch, so the code moved to match them. The Figma frames were read, not changed.

## What changed

| File | Change |
|---|---|
| `apps/web/src/pages/settings/SettingToggle.tsx` | New named export `SettingSwitchIndicator({ checked, label })`: `<span class="setting-toggle setting-toggle--indicator [setting-toggle--on]" role="img" aria-label={label}><span class="setting-toggle__knob" /></span>`. `SettingToggle` (props, markup, `role="switch"`) is untouched. |
| `apps/web/src/pages/settings/SettingToggle.css` | `.setting-toggle--indicator { cursor: default; }`, `.setting-toggle--indicator::before { display: none; }`, and `:not(.setting-toggle--indicator)` added to the existing `@media (hover: hover)` hover rule. Nothing else: size, border, knob, check, forced colours and reduced motion are inherited. No new colour, hex, radius or `transition`. |
| `apps/web/src/pages/settings/TwoFactorAuthPage.tsx` | Local `Toggle` deleted; `AppRow` renders `<SettingSwitchIndicator checked={on} label={`Authenticator app: ${on ? "on" : "off"}`} />`. The comment above it no longer says "like PrivacySettingsPage's toggle". Import added. |
| `apps/web/src/pages/twoFactor/twoFactor.css` | The `.tf-toggle`, `.tf-toggle::after`, `.tf-toggle:focus-visible`, `.tf-toggle__knob`, `.tf-toggle--on` and `.tf-toggle--on .tf-toggle__knob` rules deleted, with their comment. `.tf-row` and its children kept. `--auth-motion` is still used by other rules in that file. |

`tf-toggle` was searched for across `apps docs services packages` first: it was in the two files above, plus past records in `docs/` (the register, the status log and the A9 reports), which are history and were left as written. It now appears in no CSS or TSX under `apps/web/src`.

I did not add a `readOnly` mode to `SettingToggle`: a separate indicator keeps every existing switch's markup, role and CSS exactly as they were, and avoids the `:disabled` grey track that cannot show "on" in green.

## Values set (all inherited, none new)

Track 44 x 24, 1px border `var(--social-border)`, knob 20px at 1px inset (2px from the outer edge), the check drawn in CSS on the knob (white, `--sn-text-on-navy`). Off: white track, knob `--social-border`. On: green track `--sn-brand-green`, navy knob `--sn-brand-navy`, knob moves 20px. The indicator adds only `cursor: default` and `display: none` on `::before`.

## Nothing moves (measured)

Headless Chromium, signed in (mocked `/auth/refresh`), every API call mocked with `page.route`, reduced motion on, device scale factor 2 for screenshots. Values are CSS px, before from `main` before any edit, after from the changed tree. "Same" means identical to two decimals.

| State | Row h | Switch x, y, w, h | Title x, y, w, h | Description x, y, w, h |
|---|---|---|---|---|
| 1440, Authenticator off | 72 / 72 | 1082, 297, 44, 24 / 1082, 297, 44, 24 | 593, 297, 473, 24 / same | 593, 327, 473, 42 / same |
| 1440, on | 72 / 72 | 1082, 297, 44, 24 / same | 593, 297, 473, 24 / same | 593, 327, 473, 42 / same |
| 390, off | 93 / 93 | 314, 256, 44, 24 / same | 32, 256, 266, 24 / same | 32, 286, 266, 63 / same |
| 390, on | 93 / 93 | 314, 256, 44, 24 / same | 32, 256, 266, 24 / same | 32, 286, 266, 63 / same |

The knob box (20 x 20) is also the same at all four: x 1084 off / 1104 on at 1440, 316 off / 336 on at 390. A pixel diff of every before/after pair of full-page screenshots is confined to the switch: a 44 x 24 box (88 x 48 device pixels) at 1440 and at 390, and nothing else differs. The Direct messages page (one other page with a real switch) is pixel-identical before and after (diff bounding box empty), and its switch measures the same.

## Colours: Figma and code

Both sides opened. Figma: `get_screenshot` of the four switch instances (desktop Off `5748:8408` inside `2926:8294`, desktop On `7673:145184` inside `7673:145161`, mobile Off `5696:8238` inside `5696:8213`, mobile On `7673:145296` inside `7673:145277`; 44 x 24 each, `enableBase64Response: true`, the saved PNGs read pixel by pixel) and `get_variable_defs` on the desktop On switch (`brand/green` `#7bb929`, `var(--auth-border)` `#7e82a3`, `brand/navy` `#282e65`, `color/text/on-navy` `#ffffff`). Code: the 2x element screenshot of the same switch, read at exact pixels, plus computed styles.

| | Figma (all four frames) | Code (after) |
|---|---|---|
| Off: track fill | `#FFFFFF` | `#FFFFFF` |
| Off: border | `#7E82A3` | `#7E82A3` (computed `color(srgb 0.494 0.508 0.638)`) |
| Off: knob | `#7E82A3` | `#7E82A3` |
| Off: check | not drawn | drawn but `opacity: 0` |
| On: track fill | `#7BB929` | `#7BB929` |
| On: border | `#7E82A3` | `#7E82A3` |
| On: knob | `#282E65` | `#282E65` (computed `rgb(40, 46, 101)`) |
| On: check | white (centre pixel `#FFFFFF`) | white (centre pixel `#FFFFFF`, `--sn-text-on-navy`) |

The desktop and mobile frames give the same values. Not compared this way: the check's exact geometry (both are small and anti-aliased; I looked at both by eye and they match), the knob's slide animation. One difference I noticed and did not touch: on the desktop frames the Figma switch instance sits at y = 1 inside its row (`Row — Authenticator app`), while the code's switch sits at the top of the row (y = 0 in the row); the mobile frames and the code agree at y = 0. That is a 1px Figma offset on desktop only.

Before, for the record, the code's `tf-toggle` was: off track `rgba(40, 46, 101, 0.15)` (`#DFE0E8` on white), no border (0px), navy knob `#282E65`, no check; on track `#7BB929`, no border, navy knob, no check.

## Contrast (computed from the sampled hex values, WCAG 2.x)

- Off border `#7E82A3` on a white track: **3.74 : 1** (needs 3 : 1 for a UI component boundary). The off knob is the same colour on white: 3.74 : 1.
- Navy knob `#282E65` on the green track `#7BB929`: **5.28 : 1**.
- White check on the navy knob: 12.58 : 1.
- The border `#7E82A3` on the green track (on state): 1.59 : 1. The on state is carried by the green fill, the navy knob and the check, not by the border, so this is not what the state relies on; recorded for honesty.

## Keyboard

Tab stops, counted from the page heading (`Two-factor authentication`) forward, before and after: Authenticator off, the first Tab goes to **Turn on**; on, the first two are **Turn off** and **Get new backup codes**. Identical before and after. The indicator is a `span` with no `tabindex`, so no new tab stop was added, and the old `.tf-toggle` was not a tab stop either. The component test also calls `focus()` on it and checks it does not take focus.

## Other checks run

- Hover over the indicator (Chromium, normal rendering, mouse pointer): the computed border colour is `#7E82A3` before and during hover, off and on, so the shared hover rule (which would change it to the 80% navy mix) does not apply. Also unchanged under forced-colours emulation.
- Forced colours emulation (`forcedColors: "active"`): rendered and the computed styles read. Off: white track (`Canvas`/`ButtonFace` in the emulation), black border and knob. On: the `Highlight` track and border (`rgba(5, 0, 73, 0.8)` in this emulation), white knob. I did not open those forced-colours screenshots; the claim rests on the computed values only.

## Tests (light run only)

- `SettingToggle.test.tsx`: 4 new tests (the indicator is a `span`, not a `button` or `switch`, no `aria-checked`; `role="img"` with the given `aria-label`; not focusable, no `tabindex`; `setting-toggle--on` only when `checked`; `SettingToggle` still a `role="switch"` button without the indicator class). The existing assertions are unchanged.
- `TwoFactorAuthPage.test.tsx`: 1 new test (off shows `img` "Authenticator app: off" without `setting-toggle--on`; on shows "Authenticator app: on" with it; no `switch`, no `tabindex`, no `tf-toggle`). Existing assertions pass unchanged (the label strings did not change).
- `settingsFollowupsPremium.test.ts` (extended, no second copy): 6 new tests (`tf-toggle` in no CSS or TSX under `apps/web/src`; the two scoped indicator rules; the indicator rules set only `cursor` and `display`; the hover rule excludes the indicator and busy; every `transition` is still switched off in the `prefers-reduced-motion` block and none belongs to the indicator; the page uses `SettingSwitchIndicator` with the exact label strings). The sheet's existing generic checks (tokens only, radius scale, no font under 12px, reduced motion, `:focus-visible`, load order) still run on `SettingToggle.css` and pass.
- Run: those three files (96 tests), then the other files that read these sheets, in one process each: `appShellFollowups`, `authForm`, `authContrast`, `SettingsShell`, `settingsAccountPremium`, `settingsPrivacyPremium`, and the two tests in `pages/twoFactor` (8 files, 449 tests): all passed. Lint (`eslint` on `src/pages/settings` and `src/pages/twoFactor`) and typecheck (`tsc --noEmit -p apps/web`) are clean. I did not run the full web suite, the API tests, a build or e2e.

## Screenshots

In `docs/screens/web-two-factor-switch/`: `status-off-before-1440.png`, `status-off-after-1440.png`, `status-on-before-1440.png`, `status-on-after-1440.png`, the same four at 390, and `direct-messages-before-1440.png` / `direct-messages-after-1440.png` (11 files; 1440 files are 2880 x 1800, 390 files are 780 x 1688). The before shots were taken from `main` before any edit.

**Opened at full size: 7** (`status-off-before-1440`, `status-off-after-1440`, `status-on-after-1440`, `status-off-after-390`, `status-on-after-390`, `direct-messages-before-1440`, `direct-messages-after-1440`). **Only on a contact sheet (scaled to a third): 3** (`status-on-before-1440`, `status-off-before-390`, `status-on-before-390`). All 11 are covered by the pixel diff above. The first take of `status-off-before-1440` had a stray focus ring on the "Privacy" rail item (left by my tab counting); I moved the screenshot ahead of the Tab presses and retook every before shot, then read the retaken one.

## Code only (things the code ships that the Figma frames never drew)

None new. The indicator draws what the four frames already draw. Two things to know for the Figma builder, neither of them a code-only addition: the check mark is drawn on the Off switch with `opacity: 0` (invisible, so the Off frame is right), and the indicator has no hover or focus look on purpose (the frames draw none for it).

## Anything else on the page that still uses a page-local control (listed, not changed)

On `TwoFactorAuthPage.tsx` with `twoFactor.css`:

- Buttons: `.tf-btn`, `.tf-btn--primary`, `.tf-btn--ghost` (Turn on, Turn off, Get new backup codes, Copy key, Cancel, Continue and so on) are page-local; I did not find a shared button class in `socialControls.css` or `authForm.css` to compare against (`authForm.css` has `.sn-auth-button`, used by the auth forms).
- Text input: `.tf-input` (the password field on Turn off and Get new backup codes) is page-local.
- Six-digit code boxes: `TwoFactorCodeInput` (in `pages/twoFactor`, shared with the login and recovery screens, not a Settings component).
- Links: `.tf-link` and `.tf-link--green`.
- Callout and meta text: `.tf-callout`, `.tf-meta`, `.tf-note`, `.tf-error` are page-local text styles.
- The QR frame `.tf-qr` and the setup key box `.tf-key` are page-local (nothing shared to use).

## Not checked

Real phone, Safari, Firefox (Chromium only), a screen reader reading the label (the accessible name was asserted in jsdom with Testing Library, not heard), forced colours beyond the computed values above, keyboard use beyond the tab-stop count (no real keyboard session), real API responses (every call was mocked), real data volumes. Dark mode: there is none for the Settings family. Hover and focus states of the other Settings switches were not re-captured, only their resting look (Direct messages is pixel-identical). The Figma check geometry was compared by eye, not by pixels.

## Noted but left out

- Desktop Figma frames place the switch at y = 1 in its row; the code is at y = 0 (see above). Not changed (Figma frames do not change here).
- The Build Plan Word file has no #816 row (it has no #815 either); not changed.
- `docs/figma-web-settings-switch-unify-report.md` and the Section 352 text still say Two-Factor is open; they are history, and the Decision Log #815 row now carries a forward pointer to #816.
- The status view's tab order passes through the Settings rail and top bar before the heading's content when starting from the document; I measured from the heading as the brief asked, so the full-document count was not reported.

## Checks on the pull request

For the first head (`0deb3cb`) CI (`build-and-test`, `dependency-audit`) ran and passed in about 24 minutes, but the required CodeQL check (`Analyze (javascript-typescript)`) never started: no run exists for that commit, and the PR stayed "blocked" on it. CodeQL on `staging` had failed at startup four minutes before the PR was opened (19:18 UTC), so I think the event was dropped by GitHub Actions; I could not confirm that. This note was added in a new commit so that the next push raises a fresh set of checks.
