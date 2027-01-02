# FA-3 run 25 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 1192 to 1270 that were "to check": tournament result report, my tournaments, age proof, adult and guardian consent, guardian withdraw, and the Bants rooms list, filters and create dialog.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 69 |
| exists | 0 | 28 |
| drawn | 0 | 31 |
| fixed | 0 | 10 |
| no screen | 0 | 0 |
| **Rows left "to check"** | **0** of 1,074 | **325** of 1,597 |

- New frames: **60**, each with a label 48px above, named `Web — Grassroots|Bants — <state> — Desktop|Mobile (FA)`. 30 are desktop (1440 wide) and 30 are phone (390 wide).
- 29 drawn rows have both frames new. Rows `bants-no-results` (desktop only) and `banter-filters-selected` (phone only) have one new frame and one existing frame.
- The run stopped at the cap. Row 1271 (create dialog, name already taken) is next.

## Rows drawn

| Ledger rows | States |
|---|---|
| 1192 | result report, looked at by the organisers |
| 1199, 1203 | age proof: signed out; file dragged over |
| 1212, 1216, 1217, 1218, 1221 | adult consent: signed out; field errors; saving; could not save; withdrawing |
| 1226 | guardian consent: saving |
| 1235, 1236 | guardian withdraw: withdrawing; could not save |
| 1242 to 1244, 1246, 1248 | rooms: no search results; signed out; loading; under 16; My Bants empty |
| 1250 to 1255 | rooms: loading more; load more failed; joining; leaving; could not join; join refused |
| 1260, 1261 | filters: selected; date error |
| 1264 to 1270 | create a room: filled in; club scope; checking clubs; no clubs; clubs did not load; emoji picker; creating |

## What changed in existing frames

No layer was deleted. Replaced layers are hidden and renamed "ARCHIVED — ...".

| Frames | Change |
|---|---|
| My tournaments list (desktop and phone) | The date of birth line is plain bold text, not a green box. On the phone the status chips and buttons follow the code. |
| Adult consent, ask (desktop and phone) | The Decline button is hidden: the code has none. |
| Guardian consent: ask, field errors, save error | Buttons are laid out as the code does them. Field errors have a red left bar and no icon. The save error sits under the buttons. |
| Guardian withdraw, link cannot be used | Added the "Send me a new withdraw link" button. |
| Guardian withdraw, ready | The three fact rows had an unbound white fill; it is now bound. |
| Create dialog (desktop and phone) | "Create a topic" and "Post" are now "Create a room" and "Create". The disabled button was solid navy; it is see-through grey again. |
| Filtered results and no results | Added the search chip, "Clear all" and "Filters (1)". |
| Filters dialogs (desktop) | Current navbar. The selected-state frame now has dates and a tag filled in. |

The ledger notes give the frame ids.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 69 | 0 |
| no shot (from the code) | 0 | 0 |
| checked the code (no screen) | 0 | 0 |
| rule only | 0 | 0 |

- The create dialog shots (rows 1263 to 1270) still say "Create a topic" and "Post". The code changed after they were taken, so those frames follow the code.
- All 60 new frames were screenshotted and also audited by script.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, dates and numbers.

## Colour binding

No colour or variable was added. A script looked at the 60 new frames and the changed frames, outside component instances: every visible solid fill and stroke is bound.

## Standing check

- Top-level nodes: 8,038 before, 8,158 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 8,038 top-level ids, in order: `3669984640` before and after. (12 more than run 24 ended with were on the page before this run started.)
- Node count, not looking inside component instances: 693,572 before, 740,961 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (8,038 on) | 47,351 | the 60 frames and 60 labels |
| 0 | 3 | three navbar instances added to older Bants frames |
| 200 | 14 | search chips on two older Bants frames |
| 400 | 7 | search chips on one older Bants frame |
| 3200 | 14 | guardian save-error boxes and withdraw-link buttons |

Every other block has the same count as before the run. The count does not show edits that only change text, size, visibility, name or position.

- No new frame overlaps another or has a layer outside it. The same is true of the changed frames against their neighbours.
- No new or changed frame has text under 12px.
- No frame was moved.

## For the founder

- **Adult consent has no way to say no.** The frames drew a Decline button; the code has none because the API has no route for an adult to decline. The button is hidden in Figma, not deleted.
- The sweep-4 pictures of the create dialog are out of date (see above).
- The report-a-room frames (row 1256) show the dialog alone, not over the rooms page.
- `2459:12447` (filters over My Bants) still has the old navbar. No ledger row points to it.

## Not done

- Rows 1271 and 1272 (create dialog errors) were left for the next run because of the cap.
- Dark mode was not looked at.
- No tablet frames.

## Next run

Starts at web ledger file row 1271.
