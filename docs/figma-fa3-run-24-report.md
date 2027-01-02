# FA-3 run 24 (2026-12-30)

Figma and docs only. No code changed in this run. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

Web ledger file rows 1089 to 1193, except row 1192: the tournament page, area page, fixtures, results, tables, bracket, match page, entering a team, the manager's players, adding players, the manager's fixtures, team sheet and result report.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 0 | 104 |
| exists | 0 | 40 |
| drawn | 0 | 30 |
| fixed | 0 | 34 |
| no screen | 0 | 0 |
| **Rows left "to check"** | **0** of 1,074 | **394** of 1,594 |

- New frames: **60**, each with a label 48px above, named `Web — Grassroots — <page>, <state> — Desktop|Mobile (FA)`. 30 are desktop (1440 wide) and 30 are phone (390 wide).
- The run stopped at the cap. Row 1192 (result report, "resolved") was left for the next run.

## Rows drawn

| Area | Rows drawn |
|---|---|
| Tournament page | not open yet, no stages or areas |
| Area page | load error, squad loading, squad load error |
| Fixtures and results | loading more failed, all matches shown, no results |
| Tables and bracket | stage with no table, loading more failed, stage with no bracket |
| Enter a team | team list load error, sending, guardian consent error |
| Manager: players | load error, empty after start, removing |
| Manager: add players | signed out, adding, notice after adding, loading more failed |
| Manager: fixtures and team sheet | fixtures load error, choose a match, team sheet load error, no players, shirt number error, saving, saved |
| Manager: result report | sending, error |

## What changed in existing frames

No layer was deleted. Replaced layers are hidden.

| Frames | Change |
|---|---|
| Tournament page overview | tab row and stage lines matched to the code |
| Area page | empty states matched to the code; organiser button moved into the header |
| Fixtures and results | venue moved under the teams; walkover and penalties lines added |
| Bracket | walkover card matched to the code |
| Match page | shirt numbers removed from the public team sheets |
| Enter a team | area added under the title; success wording says "My entries" |
| Manager: players and fixtures | page header, search, entry and tabs added where missing; match rows stacked with day headings and links; count and empty wording matched to the code |
| Manager: team sheet | back link and match card added; "N picked" with no limit; closed wording matched; the "too many" chip hidden |
| Manager: result report | header, entry and tabs added; time zone and venue lines; closed wording matched |

Some frames that are not tied to a row in this range were also updated to match: `7776:162401` and `162603`, `7778:163681` and `163797`, `7858:183362` and `183976`, `7974:206294` and `206816`, `8019:242197` and `242442`, `7821:170956` and `171131`, `7856:181674` and `182382`.

## Frames moved (more than intended)

The changed manager frames grew taller and overlapped the frames below them. The script used to space them out ran over every column of sections `7820:169720` and `7843:177126`, not only the columns this run changed.

- It moved 39 frames in `7820:169720` and 168 in `7843:177126`, with their labels.
- In `7843:177126`, about 100 of those are in columns the run had not edited.
- Only their position changed, downwards. No frame was deleted, renamed, reordered in the layer list or edited.
- Their old positions were not recorded, so they were not put back. Figma's version history has the earlier layout.

## How each row was checked

| Method | Web rows | Admin rows |
|---|---|---|
| opened both (frame screenshot beside the shot) | 104 | 0 |
| no shot (from the code) | 0 | 0 |
| checked the code (no screen) | 0 | 0 |
| rule only | 0 | 0 |

- All 60 new frames were opened or audited by script.
- Side-by-side pictures show layout, wording and state, not 1px differences.
- Shots and frames use different sample names, dates and numbers.

## Colour binding

- No new variable or colour.
- The new and changed frames have no unbound solid paint (component instances' insides and vectors left out).

## Standing check

- Top-level nodes: 7,906 before, 8,026 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 7,906 top-level ids, in order: `1288133325` before and after.
- Node count, not looking inside component instances: 686,557 before, 693,018 after.

| Where (block of top-level nodes, by start) | Extra nodes | From |
|---|---|---|
| New frames and labels (7,906 on) | 5,099 | the 60 frames and 60 labels |
| 3200 | 1,222 | changed frames inside sections |
| 3800 | 140 | six top-level manager loading frames |

Every other block has the same count as before the run. The count does not show edits that only change text, size, visibility, name or position.

- No new frame overlaps another, and neither do the changed manager columns.
- 27 overlapping pairs remain elsewhere in the two sections and beside them, among frames this run did not create. Some are in columns that did not move, so they were there before. Others, around `7846:179594`, `7896:834` and `7899:193146`, are in moved columns and may come from the move. This could not be told.
- No new or changed frame has text under 12px or a layer outside it.

## For the founder

- **Frames were moved in two sections** (see above). If the earlier layout matters, it can be taken from Figma's version history.
- The public server never returns a draft or cancelled tournament, so the "not open yet" and "cancelled" overview states cannot be reached today. The frames exist.
- The team sheet page does not show the 14-player limit until a save is refused. The code says the server does not send it.
- `7857:181810` ("Manager — Result", a "Something not right?" step) has no matching screen: the code shows the report form directly. It was left as it is.
- Where earlier frame wording differed from the server's message (team sheet limit, late result dispute), the frames now follow the server.

## Not done

- Row 1192.
- Dark mode was not looked at.
- No tablet frames.

## Next run

Starts at web ledger file row 1192, then row 1194 (my tournaments).
