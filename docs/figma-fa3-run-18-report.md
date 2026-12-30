# FA-3 run 18 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file row 615 and rows 701 to 731: lineups as team lists, the Sports Hub list states, the rest of Match centre, and the blog list states.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 32 |
| exists | 0 | 1 |
| drawn | 0 | 30 |
| fixed | 0 | 1 |
| no screen | 0 | 0 |
| **Rows left "to check"** | **0** of 1,074 | **855** of 1,594 |

- New frames: **59**, each with a label 48px above, named `Web — <page> — <state> — Desktop|Mobile (FA)`. 29 are desktop (1440 wide) and 30 are phone (390 wide).
- The run stopped at the cap. One place was left, and the next row needs a desktop and a phone frame.

## Rows drawn or completed

| Area | Rows drawn |
|---|---|
| Sports Hub | no matches today and on a past date, date at the 14-day limit, all card statuses, league selected, league search with no match, league list open (phone only), Load more loading and failed, recent stories loading |
| Match centre | lineups as team lists, expected lineups with no data, statistics loading and no data, away team player table, momentum with no spell, H2H "See more" loading and failed, standings with form and with no league, top scorers empty and no data, one video category picked |
| Blog | loading, search results, search with no match, category picked, category loading, category load error, "See More" |

Existing frame used: Sports Hub with "Load more" (`205:2`, `5647:8023`).

## What changed in existing frames

- **Kickoff alert card state sheets** (`6992:58498`, `6992:59734`): added the "State — Finished" card.

No layer was deleted.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 32 | 0 |
| no shot (from the code) | 0 | 0 |
| checked the code (no screen) | 0 | 0 |
| rule only | 0 | 0 |

- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, matches and pictures. Blog cover pictures are tinted boxes in Figma. That was not treated as a difference.
- Some match centre frames keep the signed-in header of the frame they were cloned from, where the shot is signed out.
- The new frames were script-checked: no text under 12px and no text outside its frame. New frames, their labels and the changed sheets overlap nothing. Rows of new frames were then re-spaced.
- In the new frames, 28 text layers taken over from older frames were 11px. They were raised to 12px.

## Colour binding

- No new variable or colour.
- The new frames have no unbound paint. Component instances and vectors were left out of the check.
- The gold border on the match header card has no variable, so the new frames use the neutral border.

## Standing check

- Top-level nodes: 7,188 before, 7,306 after. The 118 extra are the 59 new frames and their 59 labels.
- Hash of the original 7,188 top-level ids, in order: `2734451009` before and after.
- Node count, not looking inside component instances: 641,493 before, 659,723 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (7,188 on) | 17,737 | the 59 frames |
| 1400 | 493 | the "State — Finished" card on the two kickoff alert sheets |

Every other block has the same count and ids as at the end of run 17. The count does not show edits that only change text, size, paint, visibility or position.

## For the founder

1. On desktop Sports Hub cards, "Postponed" and "Cancelled" are wider than the status chip and touch the team badge. The frames draw it as the code has it.
2. On phones, the standings table with the "Form" column squeezes team names into one letter a line. The frame draws it as the code has it.
3. The open items in the earlier run reports still stand.

## Not done

- No frame was checked in dark mode.

## Next run

Start at file row 732 of `docs/figma-full-ledger-web.tsv` (blog "See More", expanded).
