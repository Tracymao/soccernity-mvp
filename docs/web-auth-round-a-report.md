# Sign-in and setup flows, round A: auth form primitives (code)

> **Superseded 2026-12-02** (Decision Log #676, register Section 250). Round A was reversed for the core auth pages and the previous colour combination restored. See `docs/web-auth-core-restore-report.md`. The text below is kept as written.

Decision Log #667, register Section 241, branch `sprint-6/auth-round-a`. Web styling only.

## One source of values

`apps/web/src/styles/authForm.css`. It holds the variables and the shared control rules (headings, fields, labels, inputs, error text and banner, buttons, links, checkbox, panel entrance, reduced motion). It is imported by the components that load `LoginPage.css`, `Auth.css`, `SignupSplitScreen.css`, `UsernameReviewCard.css`, by `InactiveAccountPage` and by `ContinuePage`. The other stylesheets keep layout only.

Variables: `--auth-input-height` (48px), `--auth-button-height` (48px), `--auth-input-padding-x` (16px), `--auth-radius` (8px token), `--auth-panel-width` (440px), `--auth-side-padding` (24px), `--auth-side-padding-mobile` (16px), `--auth-title-size` (32px token), `--auth-title-size-mobile` (26px), `--auth-field-gap` (20px), `--auth-label-gap` (8px), `--auth-target-size` (44px), `--auth-checkbox-size` (20px), `--auth-on-navy`, `--auth-border`, `--auth-border-hover` (navy 30%), `--auth-error-colour`, `--auth-navy-hover` (navy with 12% black), `--auth-focus-ring`, `--auth-focus-outline`, `--auth-button-shadow` (elevation 1), `--auth-motion` (150ms), `--auth-enter-motion` (240ms).

## Pages and states covered (by reading the markup, not by looking at them)

| Page | States |
|---|---|
| Login | default, submitting (disabled), error banner |
| Forgot Password | form, loading, error and rate-limit banners, link sent |
| Reset Password | form, missing link, validation and server errors, success |
| Age Gate | form, error, below minimum age |
| Guardian Details | form, error |
| Register | form, read-only date of birth, error, submitting |
| Create Profile | form, textarea, select, flagged bio and club, upload buttons, username review (entry, form, error, sent) |
| Inactive Account | choices, delete confirm, error, deleted |
| Continue | error (now the shared banner) |

Mobile changes happen at each system's existing breakpoint (Login 899px, Forgot/Reset 859px, signup 960px, Inactive 560px). `AuthChrome` was not changed.

## Changes you might not expect

- The primary button on Age Gate, Guardian Details and "Activate account" was green. It is now navy, as the spec says.
- Links on the signup steps were navy and underlined. They are now green and underlined on hover and focus.
- The title font on these pages is now Montserrat.
- The signup left panel's content is now centred in a 440px column (a new wrapper `div.signup-split__panel`). It was left-aligned with 80px padding.
- On Forgot and Reset below 860px the card is now full width, so the side padding is 16px.
- `LoginPage.tsx` and the other `.tsx` files changed only in imports, comments, that wrapper and the Continue error's class.

## Values outside the spec

- Error banner: surface fill, not a tint. The tokens have no error tint.
- Error and flagged colour is `semantic/alert` used as a border or bar only; the text is navy (Decision Log #408). The one-off `#d92d20` is gone.
- On-navy text: `apps/web` has no `--sn-text-on-navy`, so `--auth-on-navy` falls back to the surface token (white in the light theme, the only one in use). Adding the token to `packages/shared` is a follow-up.
- Flagged fields outside Create Profile (Edit Profile) keep their 1.5px outline.
- Settings deactivate and delete pages share `accountActions.css` and keep 44px fields and 51px pill buttons. Not in this round. The only change there is the white text moving to a token.
- Eyebrow and hint text stay 13px. The username review card keeps its 13px note and 12px counter and pill.
- `ProfileImageControl` is restyled only inside Create Profile.
- `authThemeVars.ts` still sets the `--signup-*` variables; the layout rules still read them.

## Contrast

Computed from the token values on white.

| Pair | Ratio | Needed | Result |
|---|---|---|---|
| Text primary (navy) | 12.58 | 4.5 | pass |
| Placeholder and secondary text | 5.01 | 4.5 | pass |
| Error border (`semantic/alert`) | 4.12 | 3 | pass |
| Green link text | 2.38 | 4.5 | **fail** |
| Green focus border and 2px button ring | 2.38 | 3 | **fail** |
| 12% green focus ring | 1.10 | 3 | **fail** |
| Input and outline-button border (`--sn-icon-inactive`) | 1.32 | 3 | **fail** |
| Input hover border (navy 30%) | 1.80 | 3 | **fail** |

No colour was invented to fix these. The signup links are a step back: navy passed. This includes the Terms and Privacy Policy links on Register. Inside a sentence they also differ from the surrounding text by colour only until hover or focus.

## Checks

- Tests of the touched files: 118 passed in 15 files (Login and its two-factor test, Age Gate, Guardian Details, Register, Signup flow, Create Profile and its username review, Username review card, Inactive account and its two-factor test, account lifecycle, AuthChrome, developer-wording guard, new `authForm.test.ts`). They ran in small batches with one worker, because test workers timed out on startup in larger runs. There are no Forgot or Reset test files in `apps/web`.
- ESLint on the touched TypeScript files: clean.
- `tsc --noEmit` on `apps/web` with `@soccernity/shared` pointed at this branch: clean.

## Not checked

No browser, no phone, no 360px overflow check, no Playwright, no screenshots, no build, no full suite, no forced-colours or screen-reader check. `apps/web` has no existing mocked-API screenshot specs, so none were taken. The Figma side was not compared. Historical reports that quote 65px fields or indigo were left as written.
