# DM-3: dark mode in the Admin Console and emails

2026-12-31. Decision Log #1053, register Section 581.

## What was decided (founder)

- Same as the web: the existing dark tokens, with no new hue or hex; follows the device, with Light, Dark or System in Settings (System by default); main buttons green with navy text in dark.
- Email dark values are solid hex, because mail apps ignore alpha.
- Admin dashboard chart bars are brand green in dark (#1052).

## Admin Console

- **Where the control is:** Admin Profile (`/profile`), an "Appearance" card below Two-factor authentication. It is not on the Settings page, because Settings opens only for admins and super admins, and every staff role reaches Admin Profile.
- The choice is kept in the browser (`soccernity.admin.theme.v1`). System follows the device and updates live. No API change. The sign-in pages follow the saved choice or the device.
- `public/theme-init.js` sets the theme before the first paint, with `public/theme.css`. No inline script.
- Stylesheets: navy used as text, icon or line colour now uses the text colour; main buttons use the button tokens; navy washes follow the text colour. Selected states (active nav, chips, segmented controls) stay navy.
- `src/styles/dark.css` holds what applies in dark only: field fills, chart bars, dialog scrim, search icons, and a white ground behind the two-factor QR code so it can be scanned.
- A dark copy of the logo mark. The "light only, none planned" comment in `adminTheme.ts` is gone.

## Emails

All emails share one layout (`email-layout.ts`), so every template, including the two-factor and guardian ones and the password reset, is covered.

- `color-scheme` and `supported-color-schemes` are "light dark", with one `@media (prefers-color-scheme: dark)` block using classes and `!important`. The light inline styles are unchanged.
- Page #0D0F21, card #161937, headings and strong #FFFFFF, body text #A2A3AF, tint box #2A3934, border #393C55, button #7BB929 with #282E65 text, links white and underlined, green top bar unchanged.
- The logo mark has a dark copy (`apps/web/public/email/soccernity-logo-mark-dark.png`), swapped in by the dark rules. The wordmark turns white. The image is served by the web app, so the web app has to be deployed for the dark mark to show.
- `npm run email:preview` now also writes each email to `<folder>/dark/` with the dark rules switched on, so dark can be viewed in any browser.
- **Gmail** does not support this media query and may recolour mail by itself. Nothing was added for it.

## Screens

- `docs/screens/dark-admin/`: every admin route at least once, plus main dialogs, at reduced size. All data is made up.
- `docs/screens/dark-email/`: all 52 emails at 680 wide, plus one at 390.

Both sets were opened and looked through. One thing was fixed from them: a file picker field had taken the text field fill.

The admin shots come from `apps/web/src/pages/adminSweepStatesFullDarkMode.test.ts` (skipped unless `SWEEP_STATES=1`), mocked API, one worker.

## Light mode compared with main

- **Admin:** 112 shots compared pixel by pixel. 108 are identical. Three are Admin Profile, which has the new card. The other one, a Matches page, differs by a few pixels in one filter row that also move between two runs of the same code.
- **Emails:** all 52 are pixel-identical, and the HTML is identical to main once the dark additions are removed.

## Contrast in dark

Measured on the admin shots: the only visible text under 4.5:1 is on disabled controls. The email colour pairs are checked in `email-layout.spec.ts`, all at least 4.5:1.

## Checks

- `tsc --noEmit` and `eslint`: admin, API (changed files) and web (the runner) pass.
- Targeted tests, one worker: admin 27 files, 305 tests; API email folders 13 suites, 800 tests. No full suite, e2e or build.
- Two existing admin test files were updated for the changed colour variable, and the email layout spec for "light dark".

## Not checked

- No real mail app: Apple Mail, Outlook and Gmail were not tried, and neither was any app's own recolouring. The email shots are Chromium with a dark device setting.
- No real device, Safari, Firefox or screen reader.
- Not every admin state has a shot.
