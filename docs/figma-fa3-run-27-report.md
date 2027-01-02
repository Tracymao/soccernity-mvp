# FA-3 run 27 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 1330 to 1381 that were "to check": the rest of the club page, the Community Groups list, create group and the group page.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 51 |
| exists | 0 | 19 |
| drawn | 0 | 30 |
| fixed | 0 | 2 |
| no screen | 0 | 0 |
| **Rows left "to check"** | **0** of 1,074 | **214** of 1,597 |

- New frames: **60**, each with a label 48px above, named `Web — Clubs|Community — <state> — Desktop|Mobile (FA)`. 30 are desktop (1440 wide) and 30 are phone (390 wide).
- The run stopped at the cap. Row 1382 (group page, follow sending) is next.

## Rows drawn

| Ledger rows | States |
|---|---|
| 1330, 1332 to 1335 | club page: loading; posts and Leave; joining; could not join; posts loading |
| 1337 to 1344 | club page: more posts loading; members loading, error, members only, none, more loading; follow sending; follow failed |
| 1345, 1350 | groups: signed out; filtered by city |
| 1357, 1359 to 1361, 1364, 1365 | create group: signed out; Position; Career track; filled in; consent pending; verify email |
| 1366 to 1368 | group page: signed out; loading; not found |
| 1373 to 1376 | group page: leaving; could not join; consent pending; verify email |
| 1379, 1380 | group page: members only; no members |

## What changed in existing frames

No layer was deleted. Replaced layers are in a hidden layer named "ARCHIVED".

| Frames | Change |
|---|---|
| Create group, empty form (desktop and phone) | "Create group" is now disabled, as the code has it. It was drawn as ready to press. |
| Groups, no name match (desktop and phone) | "Load more" is hidden: there is nothing more to load. |
| Groups, no name match (phone) | A shadow showed through the search field and painted it solid navy, so the typed text could not be read. The shadow is removed, as on desktop. |

The ledger notes give the frame ids.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 51 | 0 |
| no shot (from the code) | 0 | 0 |
| checked the code (no screen) | 0 | 0 |
| rule only | 0 | 0 |

- All 60 new frames were also audited by script.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, dates and numbers. The group frames show more members and groups than the shots.

## Colour binding

No colour or variable was added. A script looked at the 60 new frames and the 4 changed frames, outside component instances: every visible solid fill and stroke is bound.

## Standing check

- Top-level nodes: 8,278 before, 8,398 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 8,278 top-level ids, in order: `4232176844` before and after.
- Node count, not looking inside component instances: 747,095 before, 750,031 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (8,278 on) | 2,934 | the 60 frames and 60 labels |
| 3000 | 2 | a hidden ARCHIVED layer on each "no name match" frame |

Every other block has the same count as before the run. The count does not show edits that only change text, size, visibility, name, colour, effects or position.

- No new frame overlaps another or has a layer outside it.
- No new frame has text under 12px.
- No frame that existed before the run was moved.

## For the founder

- **Club page, follow failed (row 1344).** The screenshot shows the message on the post card. The ledger row is about the member list, so the frame shows it under the member's row, as the code does.
- **Club page, could not join.** The screenshot shows a server error number in the message. The frame uses the plain wording from the code.

## Not done

- Rows 1382 on were left for the next run because of the cap.
- Dark mode was not looked at.
- No tablet frames.

## Next run

Starts at web ledger file row 1382. After the two group page rows, what is left is almost all Settings. At the pace of the last three runs (51 to 69 rows each) the 214 rows need about four more runs. The closing check in the brief comes after that, so allow four or five.
