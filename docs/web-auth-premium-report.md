# Core auth premium round

Decision Log #680, register Section 255, row B-377, branch `sprint-6/auth-premium-round`. `apps/web` and one token in `packages/shared`. Founder decision of 2026-12-03.

Pages: Login, Age Gate, below minimum age, Guardian Details, Register, Forgot Password and Link Sent, Reset Password and Success, Create Profile (flagged fields, username review), Inactive Account and delete confirm, Continue.

Not touched: admin login, Settings, two-factor, Verify Email, Club Picker. The `.acct-*` and profile image classes they share with these pages are restyled only inside the in-scope wrappers. The one exception is a literal `#fff` in `accountActions.css` that is now the token, with the same colour.

The colour combination of #676 is unchanged. No new hue or hex apart from the `textOnNavy` token (white).

## Changes

- Fields: 1px navy 60% mixed with white; hover 80%; focus navy border, 2px navy outline and a 4px green-tint halo; invalid 2px `semantic/alert`; disabled 60%.
- Links: navy 600 with a 2px green underline; hover 3px and a green tint.
- Forgot Password: new title, subtitle, button, busy label and footer link. Reset Password: button "Reset password", same footer link.
- Create Profile: 120px avatar (96px mobile), 48px choose buttons with an icon, full-column cover preview, "Remove" shown as a link.
- Titles, spacing, button elevation and loading spinner, custom Login checkbox, card, entrance motion, reduced motion.
- `--sn-text-on-navy` added.

## Judgement calls (veto-able)

- **Link Sent keeps its heading and subtitle** ("Forgot Password", "Enter the email you registered with..."). Only the form state has the new wording.
- **Upload icon:** the icon set has no upload glyph. The existing "add image" icon (`notif-image-add.svg`) is used.
- **Remove link:** the existing controls "Remove picture" and "Remove cover photo" are styled as the link. Their wording is unchanged.
- **Loading:** pages keep their existing busy labels ("Logging in…", "Saving…"). Reset Password now keeps "Reset password" beside the spinner in place of "Please wait…".
- Field, link, checkbox and focus colours live in `authForm.css` (once), from tokens. `authForm.test.ts` now forbids literal colours there rather than all colour properties.
- The invalid style applies wherever a field has `aria-invalid`. In the app today that is the two flagged Create Profile fields; no page passes `AuthField` an error.
- Below 480px the Create Profile controls stack.

## Measured in headless Chrome (rendered pixels, 1280)

| Pair | Login (green tint) | Forgot (navy 5%) | Signup (white) | Needs |
|---|---|---|---|---|
| Field border against fill | 3.38 | 3.41 | 3.74 | 3 |
| Field border against page | 3.74 | 3.74 | 3.74 | 3 |
| Placeholder (darkest pixel) against fill | 4.84 | 4.80 | 5.05 | 4.5 |
| Link text on white | 12.58 | 12.58 | 12.58 | 4.5 |
| Link underline (green) on white | 2.38 | 2.38 | 2.38 | none |

The underline is 2.38:1, as the colour rule implies. The link text carries the contrast; the underline marks the link.

- Focused field: navy border, `2px` navy outline offset `2px`, `0 0 0 4px` green tint 28%.
- Hovered link: underline 3px, tint 26px high inside a 46px hit area.
- Flagged field: 2px `#FA0606`.
- Login while loading: `aria-busy="true"`, 18px spinner, width unchanged (440px at 1280, 358px at 390), 60% opacity.
- Create Profile: avatar 120px / 96px, cover 440x106 / 358x86, choose buttons 48px high with a 20px icon, full width at 390.
- Entrance: panel 240ms, fields delayed 40 to 160ms, pane 320ms.
- Reduced motion: panel at opacity 1 with no transform, button transition `0s`. The one animation left is the app-wide page arrival, which the global reduced-motion rule already shortens.
- No horizontal overflow and no page errors.

## Screenshots

`docs/screens/auth-premium/`, 1280 and 390, API mocked, local Vite server. Focused field, hovered link and reduced motion are 1280 only. There is no 390 hover or focus capture.

They were taken with finite animations finished. Chrome's full-page capture otherwise paints the faded illustration pane pale on tall pages, although the live page is at full opacity.

## Checks

Lint and typecheck of `apps/web`, typecheck of `packages/shared`, and the tests for the touched areas. No full test, API, build or e2e run before the PR opened.

CI then failed on `apps/admin`: it maps the shared colour tokens to CSS variables itself and had no entry for `textOnNavy`. The entry is added (same white as before). After the fix: `apps/admin` lint, typecheck and tests (1103) pass, and `apps/web` and `apps/admin` build.

## Not checked

Firefox, Safari, a real phone, a real API, forced colours, the pressed state by eye, the entrance by eye.

## Open

- The Figma core auth frames were synced to the pages as they were before this round (#681, register Section 256, PR #1054). They record the old Forgot and Reset wording and need a follow-up pass.

## Close-out (Decision Log #685, 2026-12-03)

Branch `sprint-6/auth-closeout`. `apps/web` only.

### Changed

- **Link Sent:** heading "Check your email", no subtitle. The banner text and the footer link are unchanged. The heading keeps the subtitle's 32px gap to the banner (`.sn-auth__title--solo`).
- **Selects** (Create Profile country, Age Gate country, Guardian Details relationship): `appearance: none` inside `.signup-form__select-wrap`, with a 20px navy chevron 16px from the right and 48px right padding. Height, radius, border, hover, focus, invalid and disabled states are the text fields' own rules. The placeholder uses the secondary text colour. The control is still a native `<select>` and its open list is the browser's.
- **New icon** `assets/icons/chevron-down.svg`: the path of `contact/contact-chevron-down.svg`, which could not be used as a mask because its stroke is at 15% opacity.

Guardian Details has no country field (country is asked once, at the Age Gate), so its select is the relationship one. The long-name capture is therefore on Create Profile. The longest name in that list is "South Georgia & South Sandwich Islands"; "United Kingdom of Great Britain and Northern Ireland" is not in it.

### Measured (headless Chrome, computed styles, white field)

| Item | Contrast |
|---|---|
| Chevron (`#282E65`) | 12.58:1 |
| Placeholder (navy at 70%) | 5.05:1 |
| Chosen value | 12.58:1 |

Same results at 1280 and 390. Height 48px, radius 8px, right padding 48px, no horizontal overflow, no page errors. Disabled: field and chevron at opacity 0.6. The longer example name, injected into an option at 390, is cut with an ellipsis before the chevron.

### Screenshots

`docs/screens/auth-closeout/`, 1280 and 390, API mocked, local Vite server.

### Checks

`apps/web` lint and typecheck; tests for Forgot Password (new file), Create Profile, signup steps and `styles/` (86 passed). No full test, API, build or e2e run before the PR opened.

### Not checked

The open native list, Firefox, Safari, a real phone, a screen reader, keyboard use by hand, a real API, forced colours. The invalid state was not captured: none of the three selects sets `aria-invalid` today.

### Open

The Figma core auth frames still show the old Link Sent heading and subtitle and the old select control.
