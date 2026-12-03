# Core auth: round A reversed, previous colours kept, polish applied

Decision Log #676, register Section 250, branch `sprint-6/auth-core-restore-polish`. `apps/web` only. Founder decision of 2026-12-02.

Pages: Login, Age Gate, below minimum age, Guardian Details, Register, Forgot Password and link sent, Reset Password and success, Create Profile (with flagged fields and username review), Inactive Account and delete confirm, Continue.

Not touched: admin login, Settings pages, two-factor pages, Verify Email, Club Picker.

## Restore

Round A (#1040, `ba3919b`) was undone from its parent, `8e61484`. For every file except two, that is identical to `720b926`. `ContinuePage.tsx` and `LoginPage.tsx` had later work between the two commits that is not from round A, and it is kept:

- `1c0c977`: return the visitor to their search after logging in.
- `0a9bc4d`: page loader (CH-H14).

No file had a change after round A, so there were no conflicts. `authThemeVars.ts` (a comment-only change in round A) was restored too.

The restore also removes the missing closing brace in `SignupSplitScreen.css` (register Section 248).

## Colour

Colour stays in the page stylesheets. A script compared every colour, fill, border, outline, shadow, accent and opacity declaration with `720b926`: 143 are unchanged and 8 differ.

| Where | Before | Now | Why |
|---|---|---|---|
| Login, Forgot and signup primary buttons (3) | heavy navy shadow | `--sn-elevation-1` | polish brief |
| Login field focus (2) | green outline | green 2px ring plus navy 2px outline, offset 2px | 3:1 focus indicator |
| Forgot and Reset field focus (1) | green border | green border plus navy 2px outline, offset 2px | 3:1 focus indicator |
| Signup form error (2) | red `#d92d20` text | navy text with a `semantic/alert` bar | error text rule |

The restored files still hold the literal values they had before (`white`, `#ffffff`, navy at 5% and 8%). They were not converted to tokens, and no new colour was added.

## Polish

`apps/web/src/styles/authForm.css` holds sizes, radius, type, focus ring, touch targets and motion. It sets no text colour, fill or border colour. The one colour in it is the navy focus ring on buttons, links and the checkbox.

## Changes to expect

- The signup left pane's content is centred in a 440px column (the wrapper `div.signup-split__panel` is back).
- Inactive Account: buttons were pill shaped and are now 8px radius; the heading was 30px bold and the text was Montserrat 15px.
- Profile picture and cover buttons on Create Profile were 36px high and are now 48px.
- The Continue error has its own class and a centred column.
- The Top Bar logo link gets the same focus ring.

## Contrast kept with the old colours

**Fixed on 2026-12-03** (Decision Log #680): see `docs/web-auth-premium-report.md`. The figures below are as they stood at #676.

- Green link text on white (Login, Forgot, Reset): 2.38:1, needs 4.5:1.
- Signup field border: 1.32:1, needs 3:1.
- Login and Forgot fields have no visible border at rest, only a pale fill.

## Browser check

Headless Chrome, 1280 and 390 wide, local Vite server, **API mocked**. Screenshots: `docs/screens/auth-core/`.

Rendered: login, age gate, below minimum age, register, guardian details, forgot password, link sent, reset password, reset success, create profile, username review (can request), inactive account, delete confirm, continue error.

- No serif text. Inter and Montserrat loaded. The only elements on a default font are the checkbox and the hidden file inputs, which draw no text.
- Forgot and Reset show two panes at 1280 and one column at 390.
- No horizontal overflow at 390 or 1280.
- Controls measure 48px. Titles are Montserrat 600, 32px at 1280 and 26px at 390. No text under 12px.
- Age Gate, below minimum age and Guardian Details show the rings and white text on navy at 1280. At 390 that panel is hidden, as before.
- Login and Forgot show the goalkeeper illustration; Register shows its illustration.
- Keyboard focus was stepped through on Login, Forgot and Age Gate.

## Guard

`apps/web/src/styles/authForm.test.ts` parses the seven stylesheets with `postcss` (already in the lockfile) and checks brace balance. It also checks that `.signup-split__right-copy`, `.signup-form` and `.sn-auth` are never inside a media query. `.sn-login` has a real override below 900px, so only its top-level rule is pinned. Run against the round A `SignupSplitScreen.css`, 3 tests fail.

## Judgement calls

- Text links inside a sentence (Terms, Privacy Policy, the link in the missing-token banner) were not enlarged to 44px.
- The login checkbox stays 25px; its row is 44px high.
- The username review card keeps its 14px button text, 13px notes and 12px counter and pill.

## Not checked

Hover and pressed states by eye, the entrance animation, reduced motion in a browser, flagged-field and form-error states in a browser, forced colours, Firefox, Safari, a real phone, a real API, build, e2e, full suite.

## Open

The Figma core auth frames still show round A (Decision Log #669).
