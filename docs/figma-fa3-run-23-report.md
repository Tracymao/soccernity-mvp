# FA-3 run 23 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 994 to 1088: the end of register-team, the public team page and its player list, the guardian team approval page, schedule a fixture, the fixture page, and the tournaments list.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 95 |
| exists | 0 | 47 |
| drawn | 0 | 30 |
| fixed | 0 | 18 |
| no screen | 0 | 0 |
| **Rows left "to check"** | **0** of 1,074 | **498** of 1,594 |

- New frames: **60**, each with a label 48px above, named `Web — Grassroots — <page>, <state> — Desktop|Mobile (FA)`. 30 are desktop (1440 wide) and 30 are phone (390 wide).
- The run stopped at the cap.

## Rows drawn

| Area | Rows drawn |
|---|---|
| Register a team | publishing after the sensitive content warning, organiser taken over |
| Team page | loading, team not found, load error, loading more fixtures, organiser with fixtures, fixtures loading, fixtures load error, declining a waiting fixture, accepting failed |
| Player list | joining, loading more players, organiser buttons busy, searching players |
| Guardian team approval | saving the answer |
| Fixture page | not found, load error, not an organiser, starting, match in play, saving the result, action failed, awaiting guardian consent, withdrawing, cancelling, full time, ended with no result |
| Tournaments list | signed out, load error |

## What changed in existing frames

No layer was deleted.

| Frames | Change |
|---|---|
| Team registered (`6368:16495`) | wording and buttons matched to the code; the "Back to my teams" link and a design note hidden |
| Public team page (`6373:17444`, `6379:17751`) | added a live fixture and a cancelled fixture; design notes hidden |
| Team page with no fixtures (`6374:17501`, `6379:17868`) | design notes hidden |
| Guardian team approval, desktop and phone (`7588:123545` and the frames beside it, `7607:138418` to `138502`, `7626:154688`, `154716`) | removed "[COPY PENDING LEGAL REVIEW]" where a frame had it, because the page does not show it |
| Fixture, scheduled (`6372:17141`, `6377:17724`) | added "Cancel this fixture", wording matched to the code, design notes hidden |
| Log the result (`6372:17259`, `6378:17711`) | LIVE pill and design notes hidden |
| Result saved (`6373:17321`, `6378:17776`) | "Back to team page"; the "Logged by you" line and design notes hidden |
| Tournaments list, 14 frames | added "My tournaments"; card lines cut to place and date; empty text matched to the code |
| Tournaments list, populated (`7775:161944`, `162089`) | added a cancelled tournament card |
| Tournaments list, empty, phone (`7775:162261`) | moved down 60 so the frame above it does not overlap |

The 14 tournaments list frames each hold one hidden layer named "ARCHIVED stray clone": a wrong block added and replaced during this run.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 95 | 0 |
| no shot (from the code) | 0 | 0 |
| checked the code (no screen) | 0 | 0 |
| rule only | 0 | 0 |

- All 60 new frames were opened.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, dates and numbers.
- Player-list frames show a team with no fixtures; the shots show one with fixtures. The player-list block is the same.
- The fixture loading row uses the schedule-fixture loading frames: both are the bare page loader.

## Colour binding

- No new variable or colour.
- The new and changed frames have no unbound paint (component instances' insides and vectors left out).

## Standing check

- Top-level nodes: 7,786 before, 7,906 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 7,786 top-level ids, in order: `4054886570` before and after.
- Node count, not looking inside component instances: 681,979 before, 686,557 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (7,786 on) | 4,451 | the 60 frames and 60 labels |
| 400 | 40 | the team page and fixture frames |
| 3200 | 77 | the tournaments list frames |
| 3800 | 10 | the two tournaments list loading frames |

Every other block has the same count and ids as before the run. The count does not show edits that only change text, size, visibility or position.

- No new or changed frame overlaps another.
- No new or changed frame has text under 12px or a layer outside it.

## For the founder

- The guardian team approval frames marked their wording "[COPY PENDING LEGAL REVIEW]". The live page shows the same wording with no mark, so the frames no longer carry it. **This does not mean legal review has happened.** Please check it is still on the legal review list.
- While a fixture is being cancelled, the "Start match" button also reads "Starting…". The frames follow the code. Say if that should change.
- The browse-teams frames still show design notes (lines starting [STATE] and [SCHEMA]) inside the screen.

## Not done

- Dark mode was not looked at.
- No tablet frames.

## Next run

Starts at web ledger file row 1089 (the tournament page).
