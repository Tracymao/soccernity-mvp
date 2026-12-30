# FA-3 run 16 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 546 to 607 and row 609: the rest of Notifications, Follow requests, Feature on Home, the guardian clip approval pages, a few article and blog states, and part of Match centre.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 63 |
| exists | 0 | 21 |
| drawn | 0 | 33 |
| fixed | 0 | 7 |
| no screen | 0 | 2 |
| **Rows left "to check"** | **0** of 1,068 | **978** of 1,594 |

- New frames: **60**, each with a label 48px above, named `Web — Community — ... (FA)`. 32 are desktop (1440 wide) and 28 are phone (390 wide).
- The run stopped at the cap.

## Rows drawn or completed

| Area | Rows drawn |
|---|---|
| Notifications | guardian and tournament rows, contest rows, media decisions, the two moderation row sets |
| Follow requests | signed out, loading, answer busy, answer error, load more loading and error |
| Feature on Home | off, signed out, on, guardian pending, approved and declined, unavailable, load error, saving, save error |
| Guardian clip approval | saving, save error, declined, answered decline (phone only) |
| Article and blog | article not found, blog empty and load error when signed in |
| Match centre | commentary empty, error and loading, H2H empty and error (desktop only; the phone frames existed) |

## What changed in existing frames

- **Follow requests** (`8295:262858`, `263115`, `263283`, `263536`, `263700`, `263953`): "Approve" is green, as the code has it. Added "Load more" to the list.
- **Follow requests error** (`8296:263444`, `263591`): "Try again" now looks like the unstyled browser button the code renders.
- **Guardian clip approval** (`7502:102811`, `102833`, `7703:146824`, `146847`, `146902`, `146924`, `146974`, `146996`): added the video, which the page shows. Two frames grew taller.
- **Kickoff alert header states** (`6992:59845`, `61086`): added the "Match finished" state.

No layer was deleted.

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 61 |
| checked the code (no screen) | 2 |
| rule only | 0 |

- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, matches and pictures. That was not treated as a difference.
- The two "no screen" rows: the contest showcase is not built, and "No events of this type yet." cannot be reached from a fresh load.
- The new frames were script-checked: no text under 12px, nothing outside its frame, and no frame or label overlapping anything else. Rows of new frames were then re-spaced.

## Colour binding

- No new variable or colour.
- The match header card has a gold border (`#dba111`) in the code and in the older frames. No variable holds that colour, so the 5 new match frames and the 2 new "Match finished" cards use the neutral border. Older frames were left as they were.
- The other new frames have no unbound paint. Component instances and vectors were left out of the check.

## Standing check

- Top-level nodes: 6,948 before, 7,068 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 6,948 top-level ids, in order: `3689774723` before and after.
- Node count, not looking inside component instances: 624,364 before, 628,680 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (6,948 on) | 3,795 | the 60 frames |
| 1400 | 491 | the "Match finished" card on the two state sheets, crests included |
| 2200 | 6 | the video on two guardian frames |
| 2800 | 18 | the video on six more guardian frames |
| 4400 | 6 | "Load more" on the two follow request lists |

Every other block has the same count and ids as at the end of run 15. The count does not show edits that only change text, size, paint or position.

## For the founder

1. The match header card's gold border is a third colour, outside the green and navy palette. Either the code changes or the colour gets a variable.
2. The old card "Talents creator — Notification — Shortlist" (`7502:102804`) shows "Allow" and "Not now" buttons. The web code has no "Not now" button.
3. On Follow requests, "Try again" after a failed load is an unstyled browser button.
4. The Feature on Home checkbox is an unstyled browser checkbox. The frames draw it navy when ticked; a browser draws its own colour.
5. Moderation rows about the reported person end "If you disagree, contact us." in the code. The shot does not show it, so the shot may be out of date.
6. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.

## Next run

Start at file row 608 of `docs/figma-full-ledger-web.tsv` (Match centre H2H loading).
