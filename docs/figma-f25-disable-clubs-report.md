# CH-F25: Figma frames for disabling and enabling clubs

Figma and docs only, no application code. Branch `figma-f25-disable-clubs`, base `origin/main` `5f61af9c` (CH-H57, commit `36a6f697`, "Clubs: staff can disable and enable a club (no delete)", is merged). Decision Log #938, B-475, register Section 479 (the next free; no open pull request names them). The pull request is not merged. Code is the truth (Option C): wording, states and layout read from `ClubsPage.tsx`, `DisableClubDialog.tsx`, `clubs.css`, `ClubsPage.test.tsx`.

## 1. Where things are (page `0:1`, 1440 wide, light mode, existing variables and styles only)

Ten new frames at the page end, 1540 apart in x, 100 or more between neighbours (min gap to any other top-level node: over 80, checked). Row A at y 783000, row B at y 784700. No existing frame was edited, so no ARCHIVED backups.

## 2. Node ids by task

| Task | Frame | Id | x, y |
|---|---|---|---|
| 1 and 2 (closed, All) | Admin — Clubs — List — disabled club | `8262:259391` | 0, 783000 |
| 2 Disabled chosen, only disabled rows | … — List — Status Disabled — disable | `8263:259542` | 1540, 783000 |
| 2 empty Status result | … — List — Filter empty (Status) — disable | `8263:260941` | 3080, 783000 |
| 4 "Club disabled." | … — List — Club disabled — disable | `8263:259877` | 4620, 783000 |
| 4 "Club enabled." | … — List — Club enabled — disable | `8263:260210` | 6160, 783000 |
| 6 enable failed (status line) | … — List — Enable failed — disable | `8263:260541` | 0, 784700 |
| 3 confirm dialog | … — Disable club (dialog) — disable | `8263:261092` | 1540, 784700 |
| 6 disable failed (callout in dialog) | … — Disable club (dialog) — Error — disable | `8263:261244` | 3080, 784700 |
| 5 moderator | … — List — Moderator view — disable | `8263:261396` | 4620, 784700 |
| 5 tournament coordinator | … — List — Coordinator view — disable | `8263:261711` | 6160, 784700 |

Task 1 and the closed-All frame of task 2 are one frame: the shipped toolbar shows Status "All" in the mixed list, so a second copy would add nothing. Rows 3, 5, 8 and 11 of 12 are disabled (tag, Edit, Enable); the others show Edit and Disable. Club, league and country names are invented (Valoria, Marenia); member counts are plausible and invented.

## 3. Existing frames cloned

`7955:218821` List (frame 1, and every list frame built from it), `7955:220525` Filter empty, `7955:222064` Add club dialog — Something went wrong (both dialogs), `7955:220843` Moderator view, `7955:221158` Coordinator view. The status line is a clone of `7955:219614` (the "Club added." line), moved out of its frame at once; that frame still has its 5 content children. The dialog is a clone of the Clubs dialogs, not another page's confirm: the code (`DisableClubDialog.tsx`) uses the same `cb-dialog` shell as Add and Edit.

## 4. Wording drawn, and every difference from the brief

- Title "Disable this club?"; body "Fans will no longer see Riverside United in the club lists, search or pickers, and nobody can join it. People who already belong keep it. You can enable it again at any time." (name invented); buttons in the order the code has them, **Cancel then "Disable club"** (the brief lists "Disable club" first; Cancel has first focus in the code).
- Status lines "Club disabled." and "Club enabled."; Status select labels "Status", "All", "Active", "Disabled"; empty "No clubs match those filters."; tag "Disabled"; row buttons "Edit", "Disable", "Enable".
- Task 6: both failures use the page's load-error wording, "Couldn't load this right now. Please try again." (straight apostrophe, as in the code). A failed disable shows it as a callout inside the dialog (dialog stays open, both buttons live); a failed enable shows it as plain text in the status line, no alert styling, as coded.
- The status line is drawn 13px on a 20px line, as `clubs.css` has it. The older "Club added." frame is 14 on 22; not changed.
- Every new list frame has the Status select, because the shipped page shows it to every role (only "Add club" is manage-only). Task 5: view-only rows show the tag and an empty Actions cell (no Edit, Disable or Enable).

## 5. What could not be matched, and judgment calls

- **The 13 R132 Clubs frames now disagree with the shipped page** (no Status select, no disabled rows, real club names, the status line at 14px). Not edited, as the brief says; correcting them is a separate pass if wanted.
- **Phone width.** The code has a 390 layout (cards with the tag and 44px buttons), but no existing admin Clubs frame covers 390, so none was drawn. Tablet and dark mode not touched.
- **The tag** is a local auto-layout frame, not a component: fill `brand/green-tint` at 12%, 1px stroke `color/icon/inactive`, label in the Medium 12 style bound to `color/text/primary`, radius 999 (the code's full radius). No new variable or colour.
- **The error callout** is the existing Add-dialog callout (bordered, `semantic/alert`). The code's `ac-callout` also has a bar; the R132 frame does not, and the neighbour was followed.
- **Dialog spacing** follows the R132 dialog (12 between items); the code adds 4px above the buttons. Not matched.
- **Sidebar name.** The staff shell instance carried a person's name; on all nine staff-shell frames it reads "Sam Adeyemi" / "SA". The coordinator shell keeps its existing "Sam Taylor" / "ST".
- Not drawn: the open native select list, the in-flight states (buttons off, Enable `aria-disabled`), the Load more error, loading and load-error states (existing frames cover those).
- No `[COPY PENDING ...]` tag found on these pages; none drawn.

## 6. Checks

Hashes of the ids of page `0:1` top-level nodes (FNV-1a over comma-joined ids for the first two; `h = (h*33) ^ c`, seed 5381, unsigned 32-bit, ids joined with no separator, for admin; same script as CH-F24):

| Hash | Before | After |
|---|---|---|
| Sports Hub, first 2057 ids | 06d6918e | 06d6918e |
| Originals, first 3119 ids | aa78acaa | aa78acaa |
| Admin, first 2028 ids without `7230:71662` | 241387497 | 241387497 |

Top-level count 4516 to 4526 (+10 new frames, 0 backups). Each clone was moved to the end of the child order, so the hashed prefixes did not move. On the ten frames: text under 12px 0; unbound solid fills or strokes outside instances 0; frames within 80px of another top-level node 0. Screenshots viewed: mixed list, "Club disabled.", Status Disabled, Filter empty, dialog with error, Moderator view. Structure only, not viewed: confirm dialog without the callout, "Club enabled.", "Enable failed", Coordinator view. Nothing checked in a browser.
