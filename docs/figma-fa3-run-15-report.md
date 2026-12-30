# FA-3 run 15 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 474 to 545 (those still "to check"): the last Edit profile states, another person's profile, and the first part of Notifications.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 66 |
| exists | 0 | 27 |
| drawn | 0 | 30 |
| fixed | 0 | 9 |
| no screen | 0 | 0 |
| **Rows left "to check"** | **0** of 1,068 | **1,041** of 1,594 |

- New frames: **60** (30 desktop, 30 phone), each with a label 48px above, named `Web — Community — ... (FA)`.
- The run stopped at the cap.

## Rows drawn or completed

| Area | Rows drawn |
|---|---|
| Edit profile | cover crop saving, cover crop error, empty club list |
| Another person's profile | signed out, loading, load error, following, follow busy, follow error, link copied, mute error, with pictures, private and requested, private menu, block dialog busy and error, unblock error, report dialog, refresh failed |
| Notifications | signed out, unread tab, load more (button, loading, error), mark all busy, all read, follow request (busy, answered, error), unavailable and unknown rows |

## What changed in existing frames

- **Profile menu** (`7016:59292`, `60071`, `8158:257619`, `258491`): added "Report user", which the code shows between Mute and Block.
- **Pinned entry, phone** (`8131:256387`): the "Contest post" label overlapped the Follow button. It now wraps under the name.
- **Load more errors** (`7586:121529`, `121702`, `122877`, `123052`): the error line is Regular, not Semi Bold. The two media frames moved down to clear an overlap.
- **Notification feed** (`5640:7815`, `5643:8003`): every row read "You have a new notification". They now show the follow, like, comment and message rows. The old rows are in a hidden ARCHIVED layer.
- **Follow and fixture rows** (`8297:264272`, `264729`): "Approve" is green, as the code has it. Added the "result logged" and "kicks off soon" rows.
- **Tournament player notices** (`7825:173886`, `174103`): removed the "[COPY PENDING LEGAL REVIEW]" text, which no screen shows. The wording is not approved by this. The rows now match the code. The second reason line and a row the code does not write are hidden and renamed "ARCHIVED — ...".

No layer was deleted.

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 66 |
| no shot (drawn from the code) | 0 |
| rule only | 0 |

- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, clubs, pictures, emails and post counts. That was not treated as a difference.
- "message busy", "unblocking" and "pinned entry revealed" look the same as a neighbouring state, so they point at the same frames.
- The new frames were script-checked: no text under 12px, and no frame or label overlapping another. Two kinds of copied layer run past a frame edge: the preview picture inside the cover crop box, and the page behind the block dialog on a phone.
- Rows of new frames were then re-spaced.

## Colour binding

- No new variable or colour.
- The new frames carried unbound paints from the frames they were copied from. A script bound 234; none were left over. Component instances and vectors were left out.

## Standing check

- Top-level nodes: 6,828 before, 6,948 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 6,828 top-level ids, in order: `1370806220` before and after.
- Node count, not looking inside component instances: 604,431 before, 624,364 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (6,828 on) | 19,804 | the 60 frames |
| 200 | 90 | the new feed rows and their ARCHIVED layers |
| 1600 | 4 | two "Report user" menu items |
| 4400 | 5 | two more menu items and the name wrapper on the pinned entry |
| 4600 | 30 | the four added notification rows |

Every other block has the same count as at the end of run 14. The count does not show edits that only change text, size, paint or position.

## For the founder

1. The notice for a rejected age proof says "Please send a clearer photo or scan." The upload takes photos only. The sentence is in `services/api/src/modules/tournaments/tournament-player.constants.ts`.
2. The tournament notice frames had an extra row, "… can no longer play … Consent was withdrawn." The code does not write that line. If an organiser is meant to get it, it is missing.
3. The tournament notice wording carried a legal review tag in Figma. If it still needs review, it needs tracking outside the frame.
4. "Unblock" looks the same while it is working, so a second tap looks possible.
5. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.

## Next run

Start at file row 546 of `docs/figma-full-ledger-web.tsv` (guardian and tournament notification rows).
