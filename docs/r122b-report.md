# R122b report: Figma sync, Competition (admin), phase 2 of 3

Branch `figma/competition-admin`. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Docs only in the repo. Phase 1 was R122a (web, merged as PR #1035). Phase 3 (R122c) verifies the existing Leaderboard and Results frames.

## 1. Baseline (page 0:1)

| Check | Before | After |
|---|---|---|
| Top-level nodes | 2,346 | 2,347 (the one new section `Competition (admin)`, `7562:112042`) |
| djb2-xor, first 2,027 ids excluding `7230:71662` | 1857274486 | 1857274486 (unchanged; archiving changes names, positions and visibility, not ids or order) |

Differences to the original ids: none. Two frames were archived by the archive rule (section 3).

## 2. Frames drawn: section `Competition (admin)` (`7562:112042`, 1540 x 35085, at x -45310, y 524500)

22 desktop frames, all 1440 wide, one column, 200 px apart. Checked in the file: no overlaps, no generic layer names, 0 unbound fills or strokes, 0 text layers without a text style (admin screens use the `Admin/*` and `Web/*` styles that exist at the needed weights). Each frame is an `Admin Shell` instance (`Active=Competitions`) plus a page header and a 1098 wide content column at x 301, the same layout as the Contest admin frames.

| Screen / state | Frame id |
|---|---|
| Competitions list / Populated (filters, table, Load more, note) | 7562:112043 |
| Competitions list / Empty | 7562:112315 |
| Competitions list / Error | 7562:112451 |
| Competitions list / Loading | 7562:112588 |
| Create form / Prediction | 7563:112502 |
| Create form / Commentary (with Voting closes) | 7563:112682 |
| Create form / Custom (custom scoring method enabled) | 7563:112867 |
| Create form / Validation errors | 7563:113047 |
| Create form / Save error | 7565:115489 |
| Create form / Moderator cannot create | 7565:115669 |
| Manage / Draft (edit form, attached fixtures, fixture picker and match results) | 7564:112958 |
| Manage / Open | 7564:113245 |
| Manage / Closed, automatic ("Waiting for scores") | 7564:113484 |
| Manage / Closed, Custom score entry | 7564:113713 |
| Manage / Scored, results preview | 7564:113951 |
| Manage / Judged, results preview (votes) | 7564:114267 |
| Manage / Dialog, Publish results (winners list) | 7565:115063 |
| Manage / Dialog, Cancel competition (results ready) | 7565:115276 |
| Manage / Published | 7564:114538 |
| Manage / Cancelled | 7564:114838 |
| Manage / Moderator view only, Open | 7564:115061 |
| Manage / Moderator view only, Closed Custom | 7564:115284 |

Components used (existing, not changed): `Admin Shell`, `Button` (Primary, Secondary, Disabled), `Pill` (Strong for Open, Positive for the other statuses, as the shipped navy/green-tint rule), `Dialog` (Default). Tables, cards and fields are built from the same fills, radii and text styles as the Contest admin frames.

## 3. Replaced and archived (archive rule: hidden, name prefixed "ARCHIVED ", moved to y + height + 400)

| Frame | Id | Now at y | Superseded by |
|---|---|---|---|
| Admin — Create Competition (August) | 5566:8033 | -21421 | Create form frames above |
| Admin — Competition Created (Success) | 5569:7813 | -21767 | Manage / Draft (7564:112958) |

The shipped create flow has no success screen: `createCompetition` then `navigate('/competitions/:id')`, which shows the Draft manage page. So the August "created" frame has no shipped counterpart and was archived, not redrawn. No annotation or documentation frame on the page mentions Create Competition or Competition created (searched the note-like and narrow frames); nothing to update.

## 4. Where the code and the brief or the file disagreed (the code won)

1. **Shell Create button.** The `Admin Shell` variants carry a search bar plus a navy "Create" button. The code's `AdminPageHeader` shows the button only when an `action` prop is passed and the competition pages pass none, so the button is hidden (a sublayer visibility override, the component is untouched) in every frame. The search bar stays; the code renders it.
2. **No separate "Competition created" or "Scored vs Judged" screens in the brief's sense.** Scored (accuracy, prediction) and Judged (votes, commentary) share one layout in code; both are drawn because the metric column differs.
3. **Closed is two states in the brief ("automatic" and Custom)** and the code agrees: Custom shows the score entry card, everything else shows "Waiting for scores".
4. **Extend dates** appears on the Open frame only. I did not draw it for Closed: the code lists it for any status where `extend.closes` or `extend.voting` is allowed, and I did not trace that rule past Open.
5. **Cancel on Scored and Judged** is drawn (DECISION 2026-12-01 comment in the code).

## 5. Differences I could not reconcile, and simplifications

- **No committed screenshots exist for the admin screens** in `docs/r118b-screens` for the list or create form, and I did not open the ones that exist (score entry, results, dialogs). Frames were built from the JSX and CSS and compared by eye only with the Contest admin frames. Five frames were looked at after drawing (list populated, create validation, scored preview, closed Custom, publish dialog). The rest were not reviewed by screenshot.
- **Dialog.** The code uses `TwoFactorDialog` (title, bold name, optional winners list, body, "Go back" and confirm). I used the library `Dialog` instance and put the name, winners and body in its one body text with bold ranges, since sublayers cannot be inserted into an instance. The close button and spacing are the library's.
- **Date inputs** are drawn as filled text with a calendar glyph, not the browser's native `datetime-local`.
- **Checkbox, select chevron and score inputs** are simple frames, not components (none exist for admin).
- **Spacing variables.** Values 32, 40, 44, 48 (page paddings, input height) are literal numbers where no `space/*` variable exists; radii, fills and strokes are variable-bound.
- **Sample data** (names, dates, scores) is invented to fit the code's formats (`5 Dec 2026, 18:00`, "42 entries"); the moderator frames use the same shape as the editor ones.
- **Moderator variants**: drawn Open and Closed Custom. The Draft form is never shown to a moderator in code (it shows the Details card), so no moderator Draft frame.

## 6. States not drawn

Manage: loading, not-found, error with Retry, the Open and Close-entries and Mark-results-ready confirm dialogs, the "no winners" publish dialog, results empty and load-more states, fixture add and remove error lines, Previous and Next score pages. List: filtered-empty ("No competitions match"). The brief did not list them.

## 7. For the project doc

Section `Competition (admin)` = `7562:112042`.
