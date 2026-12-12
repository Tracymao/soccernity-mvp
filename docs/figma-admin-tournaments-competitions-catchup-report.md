# A24-A: Figma Admin Tournaments and Competitions catch-up, report (PARTIAL)

Counts: states in scope 79; opened both 0; measured 16 (groups 2, 6, 8: code read, Figma frame read and, for group 2, looked at); rule only 0; not reached 63 (groups 1, 3, 4, 5, 7); frames changed 12; frames drawn 0; layers archived 4.

**This pass stopped at a group boundary. Groups 1 (Stage settings), 3 (Enter and correct a result), 4 (Matches list), 5 (Emergency contact) and 7 (Competitions new frames) were NOT reached.** Nothing in them was touched. Groups 2, 6 and 8 are finished. The PR is therefore not a full close of A24-A.

## Sources
- `main` fetched at `23e7623` (Decision Log highest seen #915, register highest Section 456). Next free at the time: Decision Log #916, Section 457; renumbered after `main` moved to Decision Log #918, register Section 459.
- Dev screenshots: `docs/screens/web-states-sweep-3/` has no admin tournament, competition-manage or clubs-dialog states, and `web-pages-sweep-public/` and `-account/` have none either. **No Dev PNG was available, so no row is `opened both`.** Work was from the code. Re-check when the Dev half lands.

## Standing check
Hash (first 2027 ids, `7230:71662` excluded): 3527024778 before and after. Queue `5794:8710`: 1100 x 620 before and after. Top-level count: 4505 before and after (no frame drawn). No text under 12px, no text outside its frame in the 12 touched frames (hidden and ARCHIVED layers ignored). Overlap script not run.

## Ledger (touched groups)
| Frame(s) | Group | How checked | Result |
|---|---|---|---|
| 7853:181086, 7853:181274, 7853:181462, 7899:191511 | 2 | measured (code read, Figma opened by eye on 7853:181086; no Dev PNG) | redrawn |
| 7785:167800, 7785:168083, 7785:168325, 7785:168635 | 6 | measured | 168635 max-age and duplicate-area error fixed; the other three had neither text |
| 7844:178957, 7844:179123, 7844:179292 | 6 | measured | timezone sentence fixed |
| 7955:221504 | 8 | measured | three grey examples hidden |
| 7955:221782, 7955:222064, 7955:222346, 7955:222626 | 8 | measured | no example text: they show filled navy values (bound navy fill), left as they are |

## Copy fixes
- Tournament settings: "Results and team sheets" -> "Match settings"; note -> "These apply to every match in this tournament. Leave a setting on its first choice to keep it off."; "Team sheet closes (minutes before kick-off)" -> "Team sheet closes"; hint -> "After this, the manager can no longer change the team sheet."; "Close" -> "Closes"; "Managers can dispute a result for (hours)" -> "Dispute window"; hint -> "How long after a result is entered a manager can report a problem."; "Allow for" -> "Managers can dispute for"; "hours after the result is entered" -> "hours after the result"; error -> "Enter a whole number from 1 to 720." (bounds from `DISPUTE_WINDOW_HOURS_BOUNDS`). Error frame: input value "Hours" -> "0" (navy), hint hidden because the code shows the error in its place.
- Create: "Enter a whole number, for example 17." -> "Enter a whole number from 5 to 30, for example 17."; "Two areas are called Central. Rename one." -> "“Central” is listed twice. Rename one."
- Schedule: "Times are in Europe/London time." -> "Times are in Europe/London." (code: `Times are in {zoneName(tz)}.`).

## Where the prompt and the code differ (code wins)
- Tournament settings: the code DOES render a card title "Match settings" and a note; only the wording differs. The panel's button is "Save settings" (kept).
- Stage settings (group 1, not done): the code has six tie-break options, not five (also "Most wins"); the Seeding select has a "Default (…)" option; number inputs show a "Default n" placeholder; the field error is "Enter a whole number from {min} to {max}, or leave it empty for the default."; there is a card title "{stage}: match settings". Use these when group 1 is done.

## Archived
- `ARCHIVED — Option — No limit (not in code)`, one in each of 7853:181086, 7853:181274, 7853:181462, 7899:191511 (the dispute window has no "No limit" option in the code). Hidden, parked at frame height + 400.

## Figma only (open: is this a feature?)
- Tournament settings frames: a "Cancel" button next to "Save settings" (4 frames, e.g. instance 7853:181272). The code has no Cancel. Left as is.

## Older-name pairs resolved
None.

## Not matched or not checked
Groups 1, 3, 4, 5, 7 entirely (see top). The string-comparison final check (12+ characters against `apps/admin/src`) was done by hand for 7853:181086 only (every string matches the code or is a template part: "← Tournaments", "Riverside Community Cup" are page shell / sample data); not run for the other frames. Narrow frame 7899:191511 not looked at by eye. No version of this report claims a frame "matches" a Dev screenshot.

## Figma versions saved
After group 8 and 6 (2431897554899314813) and after group 2.
