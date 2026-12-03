# Guardian-consent pages, round B (web)

Decision Log #689, build register Section 266, branch `sprint-6/guardian-round-b`. Founder direction of 2026-12-03: the premium standard of the core auth round, existing colours kept. `apps/web` only: no behaviour, route, state, copy, schema or API change.

## Pages

Minor's status page (`/guardian-consent`), change guardian email, the guardian's confirm, withdrawal, reinstatement, clip approval (`/guardian-consent/feature`) and team approval (`/guardian-consent/team`).

## What changed

- New `pages/guardian-consent/guardianShared.css`, imported by every page above. It imports `styles/authForm.css` for the `--auth-*` values and holds titles, cards, fields, buttons, links, focus, status panels, entrance and reduced motion once. Everything is scoped to a `.guardian` class on each page root.
- `GuardianConsent.css`, `GuardianWithdrawalPage.css` and `ChangeGuardianEmailPage.css` now hold layout only.
- Buttons and fields 48px (buttons 52px when stacked), radius 8, field border `--auth-border`; Montserrat titles; navy links with a green underline; 240ms entrance with 40ms stagger; all motion off under reduced motion.
- Buttons with a busy label now set `aria-busy` and show the 18px spinner.
- Markup only: a header wrapper around title and lead, and classes on a few unstyled elements (card panel heading and text, three clip-page status lines). No class was renamed.
- `styles/authForm.test.ts` also checks the new and edited stylesheets: brace balance, no literal colour, base rules outside media queries.

## Two-factor recovery pages (round C, not restyled)

`recoveryParts.tsx` imported `GuardianWithdrawalPage.css`. The rules it used moved unchanged to `pages/twoFactor/recovery/recoveryPages.css`, scoped with `:where(.gw--recovery)`, which adds no specificity. `/two-factor-recovery/guardian` was compared element by element (box and computed style) against the previous build at 1280 and 390, with and without a token: no difference.

## Readings of the brief

- "Cards padding 24 (20 mobile)" is applied to every card, including the confirm page's main card (was 48 by 56). Its radius is 16.
- Each page keeps its own column width: 760px, and 560px on the withdrawal page.
- Labels are 600 14px and hints 13px, as in the core auth round.
- No page in scope has a textarea, so no textarea rule was added.
- The relationship select on change guardian email keeps the browser's own arrow; the styled chevron from #685 was not in this brief.

## Browser check

Headless Chrome, API mocked, local Vite server, 1280 and 390: `docs/screens/guardian-round-b/` (the states, plus focused field, hovered button, hovered link, loading button and one reduced-motion capture, the last five at 1280 only). No horizontal overflow, no text under 12px, no measured button, field or standalone link under 44px, no page error.

| Measured from computed styles | Contrast |
|---|---|
| Field border on white | 3.76:1 |
| Placeholder on white | 5.01:1 |
| Link text on white | 12.58:1 |
| Link button on the green-tint panel | 11.42:1 |
| Outline button border on white | 12.58:1 |

Focused field: navy 2px outline, offset 2, 4px green halo. Reduced motion: no running animation, transition 0s.

Found in the captures and fixed: the two buttons on the clip approval page grew very tall (`flex: 1` in a column).

## Checks run

`apps/web` typecheck and lint; 243 tests in 12 touched-area files; the API's `consent-screen-version` spec (7 tests), because it hashes the confirm page's wording, which is unchanged.

After merging `main` (CH-H39, #1066): typecheck, lint and the same test files again, 246 tests. The captures were not retaken; CH-H39 changes only an error fallback on these pages.

## Not checked

- Full web suite, API suite, build, e2e, a real API, staging.
- Firefox, Safari, a real phone, a screen reader, keyboard use by hand, forced colours.
- Stripe's card form (the card step is captured before it starts), the clip page with a real video, the "card verified" line.
- The links' contrast was measured on the confirm page only; other pages use the same rule.
- The native select's open list.
- The clip approval page has no unit test; it was checked in the browser only.

## Open

- Figma frames still show the old look.
- The Build Plan docx has no #689 row.
