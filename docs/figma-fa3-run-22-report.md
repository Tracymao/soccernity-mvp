# FA-3 run 22 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 936 to 993: the prediction competition screens, competition voting, the Teams page with "My teams" and "My entries", and the register-team form.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 58 |
| exists | 0 | 18 |
| drawn | 0 | 30 |
| fixed | 0 | 10 |
| no screen | 0 | 0 |
| **Rows left "to check"** | **0** of 1,074 | **593** of 1,594 |

- New frames: **60**, each with a label 48px above, named `Web — Sports|Grassroots — <page>, <state> — Desktop|Mobile (FA)`. 30 are desktop (1440 wide) and 30 are phone (390 wide).
- The run stopped at the cap.

## Rows drawn

| Area | Rows drawn |
|---|---|
| Prediction competition | adding the first entry, adding failed, all entries used |
| Competition voting | load error, entries with no vote yet, vote saving, entry no longer votable, move half done, voting not open, "Show more" loading and error, sensitive media revealed, media unavailable |
| Teams page | loading, load error, "Load more" loading and error, answering an invitation, invitation no longer open, my entries could not load, withdrawing, withdraw failed, entry withdrawn |
| Register a team | checking age, under 18, form filled, registering, refused, awaiting guardian consent, sensitive content warning |

## What changed in existing frames

No layer was deleted.

| Frames | Change |
|---|---|
| Predict rows, all states (`7557:109818`, `7557:110054`) | added a locked row with no pick, and a half-filled row with "Add both scores to save." |
| Predict start (`7557:110201`, `7557:110322`) | moved to the right inside the Competition section (now wider), because the rows frames above grew |
| Browse teams, desktop (`6402:18078`) | added the Tournaments button and "My entries"; the old single button is hidden as ARCHIVED |
| My teams, joined and declined (`7597:134168`, `134389`, `134755`, `134976`) | added the "My entries" block |
| Withdraw confirmation (`7952:196669`, `7952:197209`) | the entry row now stays above the confirm card, as in the code. The phone frame moved up 100 |
| My entries loading (`7980:241301`, `7980:241442`) | added the Tournaments button (old button hidden as ARCHIVED), search, team list and "Load more"; both moved up 300 |
| Register a team, desktop (`6367:16407`) | three design notes hidden, helper and notice wording matched to the code, button dimmed until the form is filled |

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 58 | 0 |
| no shot (from the code) | 0 | 0 |
| checked the code (no screen) | 0 | 0 |
| rule only | 0 | 0 |

- All 60 new frames were opened.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, dates and numbers.
- Several predict states are rows inside one "all states" frame, not frames of their own.
- The two empty Teams states are cards at the foot of the browse frame.

## Colour binding

- No new variable or colour.
- The new and changed frames have no unbound paint (component instances' insides and vectors left out).

## Standing check

- Top-level nodes: 7,666 before, 7,786 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 7,666 top-level ids, in order: `465929229` before and after.
- Node count, not looking inside component instances: 678,192 before, 681,979 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (7,666 on) | 3,590 | the 60 frames and 60 labels |
| 400 | 8 | browse teams, desktop |
| 2200 | 60 | two new pick rows on each predict rows frame |
| 2400 | 12 | "My entries" on the four joined and declined frames |
| 3400 | 18 | the entry row on the two withdraw confirmation frames |
| 3800 | 99 | search, list and buttons on the two loading frames |

Every other block has the same count and ids as before the run. The count does not show edits that only change text, size, visibility or position.

- No new or changed frame overlaps another.
- No new or changed frame has text under 12px or a layer outside it.

## For the founder

- When loading more teams fails, the line under the button reads "Couldn't load teams (500)." with the status number in it. The frames follow the code. Say if the number should go.
- The browse-teams frames still show design notes (lines starting [STATE] and [SCHEMA]) inside the screen.
- Some frames renamed "ARCHIVED — ..." in earlier work are still visible on the canvas (for example `7993:226189`, `7993:226695`, `7958:201138`). This run did not change them.

## Not done

- Dark mode was not looked at.
- No tablet frames.

## Next run

Starts at web ledger file row 994 (register a team, publishing after the sensitive content warning). Row 995 has a desktop frame (`6368:16495`) whose wording and buttons differ from the code; it has not been fixed yet.
