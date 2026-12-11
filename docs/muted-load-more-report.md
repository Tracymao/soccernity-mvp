# Muted accounts "Load more": test and screenshots (A22-A)

Dev, branch `claude/festive-mayer-m0xsnn` (prompt named `sprint-6/muted-load-more-shots`). Decision Log #912, register Section 453 (main held #911 / Section 452, taken by A21-B, so these are the next free numbers). Not merged.

## Result

**`MutedAccountsList.tsx` was not broken. No product code changed.** Nothing was restyled, so no values were set and no contrast was computed.

## Tests (apps/web/src/pages/settings/MutedAccountsList.test.tsx, mocked API, two pages)

Added three tests (the file already had a basic Load more test; the whole file is 9 tests, all pass, plus the 6 in `MutedAccountsList.css.test.ts`):

1. Page one shows its two rows and "Load more"; pressing it appends page two after page one (order kept); the button is gone when `nextCursor` is null; two requests in total.
2. Page two fails: page one stays, the one-line "Couldn’t load the people you’ve muted." and "Try again" show, "Load more" is hidden; "Try again" calls the API again with cursor `c1` (the second and third calls both use `c1`, never page one); the rows then read page one then page two and the error is gone.
3. Unmute on a page-one row and on a page-two row both call the API with the right id and remove only that row.

Run: this file and the CSS test only, one process. Lint (eslint on the two touched files) and `tsc --noEmit` for apps/web: both exit 0. No full suite, API tests, build or e2e were run.

No CSS changed, so I did not add a new CSS test file; the existing `MutedAccountsList.css.test.ts` (tokens, radii, font sizes, reduced motion, focus-visible) still passes.

## Screenshots (docs/screens/web-states-sweep-3/, runner `pagesSweepStates.test.ts`, group `a22-muted-load-more`)

Naming follows the folder (`<state>-after-<width>.png`), not `<state>-1280.png`, as the prompt said "same naming". INDEX.md and index.json extended. Mocked API (`page.route`), reduced motion on, headless Chromium.

| State | Files | How |
| --- | --- | --- |
| muted-accounts-load-more | `-after-1280.png`, `-after-390.png` | page one: 5 rows, "Load more" |
| muted-accounts-load-more-loading | `-after-1280.png`, `-after-390.png` | "Load more" pressed, `?cursor=mc1` held open |
| muted-accounts-load-more-failed | `-after-1280.png`, `-after-390.png` | `?cursor=mc1` answers 500 |

**Opened at full size: 6 of 6 (all after the retake). Contact sheet only: 0. Taken, not opened: 0.**
First take had the pressed-button scroll offset the fixed top loading bar and skip link in the loading and failed shots; the runner now scrolls to the top before those two shots, and all six were retaken and read again.
No BEFORE shots: this screen has no earlier Load more state and nothing changed.

What the shots show:
- Load more: five rows, then a bordered "Load more" button (left-aligned at 1280, full width at 390).
- Loading: the five rows stay, the button is gone, and nothing says a page is loading. The only sign is the thin green bar at the very top of the page.
- Failed: page one stays; the red-bar line "Couldn’t load the people you’ve muted." and "Try again" sit **above** the list, between the heading and the first row; "Load more" is hidden.

## Code only (things the code ships that the Figma frames never drew, for A22-B)

- Load more (page one with the button): `muted-accounts-load-more`.
- Page two pending: the button simply leaves, rows stay, no text: `muted-accounts-load-more-loading`.
- Page two failed with page one still shown, error and "Try again" above the rows: `muted-accounts-load-more-failed`.

## Not checked

Real phone; Firefox; Safari; screen reader (including whether focus survives the button disappearing while page two loads); keyboard-only use; forced colours; real API responses and real data volumes (fixtures are five names per page and a single next cursor); more than two pages.

## Noted but left out

- While page two loads the button vanishes with no "Loading…" text (the club picker keeps its button and shows "Loading…"). Not in the brief's list of things to fix, so left; worth a founder call.
- On a page-two failure the error and "Try again" appear above the list, far from where the person pressed "Load more"; at long lists they may be off screen.
- `muted-accounts-empty` is still recorded in the runner as "not built" (an old A19 note); the list and its empty line exist now. Not touched.
- The older `muted-accounts-*` switch shots do not mock `/users/:id/mutes` (by the runner's rule an unmocked call gets a 404, so they probably show the load error line; I did not open them). Not retaken.
- `npm ci` here needed `--ignore-scripts`; no dependency was added.
