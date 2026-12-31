# FA-3 run 26 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 1271 to 1329 and row 1331: the create room dialog errors, the Bants room page (states, creator controls, add topics) and the start of the Clubs pages.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 60 |
| exists | 0 | 14 |
| drawn | 0 | 29 |
| fixed | 0 | 17 |
| no screen | 0 | 0 |
| **Rows left "to check"** | **0** of 1,074 | **265** of 1,597 |

- New frames: **60**, each with a label 48px above, named `Web — Bants|Clubs — <state> — Desktop|Mobile (FA)`. 30 are desktop (1440 wide) and 30 are phone (390 wide).
- 29 drawn rows have two new frames each. The other two new frames show the add-topics hint "Add up to 5 at a time." (`8703:414108`, `8703:414380`).
- The run stopped at the cap. Row 1330 (club page loading) is next.

## Rows drawn

| Ledger rows | States |
|---|---|
| 1271, 1272 | create a room: could not create; verify email |
| 1274 to 1276, 1278, 1279 | room: signed out; loading; not found; under 16; not in My Bants |
| 1281 to 1285 | room: adding; removing; could not add; add refused; posts loading |
| 1288 to 1292 | room: loading more; post typed; posting; could not post; post refused |
| 1299, 1300 | room: reactivating; could not reactivate |
| 1307, 1309 | add topics: none left to pick; five picked |
| 1318 | clubs: signed out |
| 1320 to 1324 | clubs: loading more; load more failed; joining; leaving; could not join |
| 1328, 1329 | club page: feed did not load; signed out |

## What changed in existing frames

No layer was deleted. Replaced layers are in a hidden layer named "ARCHIVED".

| Frames | Change |
|---|---|
| Room, anyone but the creator (desktop and phone) | Added "Report room" beside the title (under it on the phone). The code added it after the screenshots. |
| Room, not joined or joined (desktop and phone) | Added the room description. The joined and inactive viewer frames also got a post card. |
| Inactive rooms (viewer and creator, desktop and phone) | The composer is replaced by "This room is not active. New posts are turned off." The viewer who has not joined has no "Add to My Bants". |
| Add topics popover (seven desktop frames) | Now 400 wide, with Cancel and the main button side by side. Before, it was 320 wide with stacked buttons. Five of the frames were also shortened, so they no longer run over the labels below. |
| Clubs list and club page (four phone frames) | The navbar was 428 wide in a 390 frame. It is now 390. |
| Clubs list and club page | Literal colours are bound to variables (see below). |

The ledger notes give the frame ids.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 60 | 0 |
| no shot (from the code) | 0 | 0 |
| checked the code (no screen) | 0 | 0 |
| rule only | 0 | 0 |

- All 60 new frames were screenshotted and also audited by script.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, dates and numbers. The frames show a room called "English Premier League Room"; the shots show "Sunday League Chat".

## Colour binding

No colour or variable was added. Some older Clubs frames and a load error box had literal colours, and the new frames copied them. 225 paints are now bound to existing variables. A script then looked at the 60 new frames and the changed frames, outside component instances: every visible solid fill and stroke is bound.

## Standing check

- Top-level nodes: 8,158 before, 8,278 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 8,158 top-level ids, in order: `3470164040` before and after.
- Node count, not looking inside component instances: 740,968 before, 747,095 after. (7 more than run 25 ended with were on the page before this run started.)

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (8,158 on) | 5,885 | the 60 frames and 60 labels |
| 1400 | 174 | report links, descriptions, post cards, inactive notices and hidden ARCHIVED layers on room frames |
| 3000 | 64 | the same, on two later room frames |
| 3200 | 4 | report links on the two "posts did not load" frames |

Every other block has the same count as before the run. The count does not show edits that only change text, size, visibility, name, colour binding or position.

- No new frame overlaps another or has a layer outside it. The same is true of the changed frames against their neighbours.
- No new or changed frame has text under 12px.
- No frame that existed before the run was moved.

## For the founder

- The sweep-4 pictures of the room page are out of date in two places. They have no "Report room", and inactive rooms still show the composer and "Add to My Bants". The frames follow the code.
- The create dialog pictures still say "Create a topic" and "Post" (reported in run 25).
- Records: Decision Log #1040 is named in register Section 568 but has no row in the log table.

## Not done

- Row 1330 and rows 1332 on were left for the next run because of the cap.
- Dark mode was not looked at.
- No tablet frames.

## Next run

Starts at web ledger file row 1330.
