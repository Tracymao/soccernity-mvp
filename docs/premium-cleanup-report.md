# A23-A premium clean-up (web and admin stylesheets)

Branch: `claude/laughing-allen-ox78rk` (the session's assigned branch; the prompt named `sprint-6/premium-cleanup`). Decision Log #917, register Section 458 (`main` held #916 / Section 457). Stylesheets only: no `.tsx`, copy, route, API call, validation or behaviour change. No `text-transform: uppercase`, no `--mc-gold*`, no `[data-motion="reduced"]` override, and no `[COPY PENDING LEGAL REVIEW]` string was touched.

## 1. Hover only where hover exists (web)

Every unguarded `:hover` rule in the 13 listed files is now inside `@media (hover: hover)`. A throwaway postcss walk (not committed) found **49** unguarded rules before, matching your per-file counts exactly (9, 4, 4, 1, 7, 5, 5, 4, 4, 3, 1, 1, 1), and **0** after.

- Selector lists that shared a rule with a non-hover selector were split, with the same declarations: the non-hover part stays where it was, the `:hover` part sits in a media block directly after it (same specificity, same position, so the cascade is unchanged). Only one list needed it: `.mc-subtab--active` / `.mc-subtab--active:hover` and the `::before` pair. No list mixed `:hover` with `:focus`, `:focus-visible` or `:active`.
- `:not(:disabled)` parts kept. Transitions stay on the base rules, untouched.
- `Competitions.css` held one hover rule inside `@media (prefers-reduced-motion: reduce)` (`a.competition-card:hover { transform: none }`). It is now a nested `@media (hover: hover)` there; the `:active` selectors in that block stay as they were.
- `SportsHubPage.css` `.sh-match--skeleton:hover` guarded, not deleted.
- Existing test `styles/authForm.test.ts` required root-level media to be `max-width` or reduced-motion only. I allowed `(hover: hover)` in its regex (the sweep standard); nothing else in it changed.
- Admin hover rules: not changed.

## 2. Two font sizes under 12px

| Selector (MatchCentrePage.css) | Before | After |
|---|---|---|
| `.mc-lineup-list__position` | 11px | `var(--sn-text-caption-size)` (12px) |
| `.mc-player-table__position` | 10px | `var(--sn-text-caption-size)` (12px) |

Neither rule sets a line height, so no `--sn-text-caption-line` was added. Pixel moves: the lineup position labels grow from 11px to 12px text, and the player-table chip from 10px to 12px, which makes the statistics page 14px taller at both widths (1685 to 1699 at 1280; 1739 to 1753 at 390). The chip's `padding: 1px 4px` was kept; at 390 nothing wraps or overflows (opened `match-centre-statistics-player-table-after-390.png` and `match-centre-lineups-after-390.png`).

## 3. Radii onto the scale

Step chosen: 7px to `--sn-radius-md` (8), 10px to `--sn-radius-lg` (12), the same snap the A12 sweeps used. I did not open the Figma frames for these elements (see Not checked), so no frame value overrode the snap.

| File | Selector | Before | After | Note |
|---|---|---|---|---|
| GrassrootsPage.css | `.grassroots-fixture__crest` (32px square) | 7px | md (8) | +1px |
| GrassrootsPage.css | `.grassroots-callout` | 10px | lg (12) | +2px |
| GrassrootsPage.css | `.grassroots-fixcard__sidemono` (44px square) | 10px | lg (12) | +2px, still not a circle |
| GrassrootsPage.css | `.grassroots-scorer__mono` (48px square) | 10px | lg (12) | +2px |
| GrassrootsPage.css | `.grassroots-stepper__value` | 10px | lg (12) | +2px |
| tournaments.css | `.tn-stage`, `.tn-area`, `.tn-choice`, `.tn-withdraw`, `.tp-btn` (44px min-height button) | 10px | lg (12) | +2px each |
| matches.css | `.tm-row`, `.tm-mrow` | 10px | lg (12) | +2px |
| MatchCentrePage.css | `.mc-lineup-card` | 10px | lg (12) | +2px |
| KickoffAlertButton.css | `.ka--labelled` (measured: `height: 40px`) | 20px | `--sn-radius-full` | A 40px-high control with 20px is already a pill, and 999px clamps to 20px, so this is value-neutral |
| admin contest.css | `.ct-entry`, `.ct-confirm`, `.ct-finalist`, `.ct-actions-card` | 10px | lg (12) | +2px |
| admin tournaments.css | `.tn-tile` | 10px | lg (12) | +2px |

Pixel moves are visible in the diffs of `tournament-*` (card corners) and in the Match Centre lineup card.

**Left as they are (2, 3, 4px)**, as listed in your brief, by current line number:
- MatchCentrePage.css 591 (`.mc-form-chip`, 4px, 20x20), 663 (legend swatch, 3px, 12px), 946 (red-card icon, 2px), 994 (`.mc-zone`, 4px, 24px tall), 1033 (zone swatch, 3px, 14px), 1159 (`.mc-player-table__position`, 3px)
- MatchCentreTabs.css 19 (`.mc-swatch`, 4px, 12px), 319 (`.mc-card-glyph`, 2px)
- tournaments.css 136 (`.tn-note`, 4px)
- matches.css 391 (`.tm-form__item`, 4px, 20x20), 639 (`.tm-note`, 4px)
- admin contest.css 37 (`.ct-error`, 4px), 500 (`.ct-callout__bar`, 2px)
- admin content.css 84 (`.ac-error`, 4px), 333 (`.ac-callout__bar`, 2px) (not touched, listed for completeness)

**A conflict to decide:** the brief's rule says a 4px radius on anything 16px tall or more snaps to `--sn-radius-sm`. Several of the items you named as "leave" are 16px or taller with 4px: `.mc-form-chip` (20), `.mc-zone` (24), `.tm-form__item` (20), `.tn-note`, `.tm-note`, `.ct-error` (all text blocks). I followed your named list and left them. Snapping them is a one-line change each (4px to 6px).

## 4. Admin Contest text under 12px

`apps/admin/src/pages/contest/contest.css`: `.ct-entry__thumb small` 11px to 12px, and `.ct-selector-label` 11px to 12px (the uppercase label stays uppercase). I did not open the Contest frames (6644:22559 and the Contest section), so I cannot say whether they show 11 or 12. Set to 12 under the standing minimum. **For the Figma builder:** check those two text styles on the Admin Contest frames.

## 5. Quoted font names onto the tokens

`font-family: "Montserrat", sans-serif` to `var(--sn-font-display)`, and `"Inter", sans-serif` to `var(--sn-font-ui)`: Header.css (2), NavDrawer.css (5), AccountDropdown.css (1), HeaderTip.css (1), Auth.css (3), LoginPage.css (2). Same first font; the fallback list is now the foundations stack. In the Sports Hub, Match Centre and tournament pages (which carry the header) the 1280 and 390 shots are pixel-identical before and after in the header. The NavDrawer, AccountDropdown, HeaderTip and Auth.css were **not** screenshotted open (see Not checked).

## 6. Plain white onto the token

`color: #fff` to `var(--sn-text-on-navy)` (`#FFFFFF` in both themes, so value-neutral) at `.ka--on`, `.ka__tip` (KickoffAlertButton.css) and `.mc-form-chip--d` (MatchCentrePage.css). All three sit on `--sn-brand-navy`. The comment calling the white "disclosed" was updated. No other `#fff` remained in these two files.

## Contrast (computed)

No colour value changed. White (#FFFFFF) on navy (#282E65) is unchanged at about 13.5:1 (WCAG formula, same numbers as before).

## Tests

- Added `apps/web/src/styles/premiumCleanup.test.ts` (reads the touched stylesheets: no unguarded `:hover`, the two Match Centre selectors on the caption token, no font size under 12px in admin Contest, no 7/10/20px radius, no quoted Inter/Montserrat, on-navy token).
- Ran in one worker (`--maxWorkers=1 --no-file-parallelism`): `src/styles`, `src/pages/sports-hub`, `grassroots`, `twoFactor`, `guardian-consent`, `signup`, `verify-email`, `LoginPage`, `competitions`, `contest`, `profile`, `src/layout`, `src/components/auth`: **78 of 79 files passed on the first run; the one failure was `authForm.test.ts` (media allow-list, fixed as above) and the styles folder passes after the fix (4 files, 142 tests).** I did not re-run the full set after that single fix; only `src/styles`.
- `tsc --noEmit` and `eslint` on apps/web: clean. No admin tests were run (admin changes are 6 radius and 2 font-size lines).

## Screenshots (`docs/screens/premium-cleanup/`, `<state>-before|after-<1280|390>.png`)

States: `sports-hub-list`, `match-centre-summary`, `match-centre-statistics-player-table`, `match-centre-lineups`, `grassroots`, `tournament-list`, `tournament`, `tournament-fixtures`. 32 files. Taken in a throwaway headless Chrome with every API call mocked (`page.route`), reduced motion on, before taken from unmodified `main` by stashing the change. I opened **6 at full size** (match-centre summary, statistics and lineups at 390; sports-hub list and grassroots at 1280; tournament fixtures at 390). The rest I compared by pixel difference only and did not open.

Pixel comparison, before vs after:
- Identical: `sports-hub-list` (both widths), `match-centre-summary` (both), `grassroots` (both), `tournament-list` (both).
- Moved, as listed: `match-centre-lineups` (position labels 11 to 12px), `match-centre-statistics-player-table` (position chip 10 to 12px, page +14px tall), `tournament`, `tournament-fixtures` (12px bands at card corners: 10 to 12px radius).
- Unexplained: 3 pixels differ at the top of the 1280 `tournament` shot (x 507-508, y 37-38, in the header search box). Not caused by any rule I changed that I can name; probably anti-aliasing, but I did not re-run to prove it.

Admin Contest page: **not taken** (see below).

## "Code only" (things the code ships that the Figma frames never drew)

None added. This round only moves values.

## Not checked

- Admin Contest page screenshots (before/after, 1280 and 390): the page needs an admin session, role gating and cycle/exposure fixtures I did not build. The six admin rules (four radii, two font sizes) are covered only by the CSS test.
- Figma frames (Contest 6644:22559, and the frames for each radius): not opened.
- Open NavDrawer, AccountDropdown, HeaderTip, auth pages (Login, two-factor, guardian, verify email, club picker), Competitions, Contest entries: restyled by token or guard only, not screenshotted.
- That `(hover: hover)` behaves right on a real touch phone, Firefox, Safari, screen reader, keyboard-only, forced colours, real API responses and data volumes.
- The 1280/390 Match Centre was taken with a short, mocked squad, not a full 11 plus bench with long names.

## Noted but left out

- The rule/list conflict on 4px radii above.
- `font: ... "Inter", sans-serif` shorthand uses with quoted names exist across the stylesheets; the brief only asked for `font-family` declarations.
- Admin `.ac-error` (content.css 84) has the same 4px-on-a-text-block pattern as `.ct-error`.
