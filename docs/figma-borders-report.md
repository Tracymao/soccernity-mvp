# Figma: borders on Leaderboard and Admin Dashboard cards, Leaderboard notes (Decision Log #656, register section 225)

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only. No code changed.

## Border
1px inside stroke bound to `color/icon/inactive` (`VariableID:5097:2`), radius 12, no shadow, not included in layout.
No frame or element changed size.

### Leaderboard (36 page frames)
| Element | Count |
|---|---|
| Filter card | 36 |
| Table, desktop | 15 |
| Table, mobile stacked rows | 9 |
| Empty-state card | 4 |
| Task for the final card | 4 |
| Finalist row card | 18 |

The other two of the 38 non-archived Leaderboard frames are documentation (`5534:7264`, `5543:7383`). Row hairlines were already
there, with none on the last row.

### Admin Dashboard
Frames `6990:56075` (default), `6990:56299` (loading), `6990:56357` (empty), `6990:56415` (load error). Each: four stat tiles,
Visitor statistics card, Latest posts card (24 elements). The border is on the card, not on the table inside it.
Skipped: `110:5` (archived), `6994:54688` (scope note).

## "+3" in `5171:6633`
It was documentation: `5175:6671`, inside "State Study A - Your Rank (pinned variant)". That bar was never built. The shipped part of the
frame had no "+3". The study is archived (below).

## Documentation rewritten
| Node | Change |
|---|---|
| `5543:7383` Filter matrix | Seven combinations rewritten from the code. |
| `5534:7264` Design notes | Title and six notes rewritten. |
| `5171:6633` annotation zone | Three blocks replaced by one, "Shipped page notes" (`7514:103408`). Frame height 2896 to 1906. |
| `6838:30464` #383 note | Rule kept; stale claims removed. |
| `5570:7951`, `5570:7952` | Labels reworded. |

Removed because never built or no longer true:
- Pinned "your rank" bar; competition selector study ("All competitions", "More competition types"); numbered four-axis filter matrix.
- "This month / Past months"; "View this contest" connectors; "Contest must not be built / points unbacked"; the tie-pill note;
  "no medals in the final".
- Annotation notes on open points, club and logged-out questions, header and footer token flags, Dark mode, source frame and dummy data.
- #383 note: "ranks 5 and 6 show the same 3,318" (they do not); the 49-frame text scan; the open question about a fractional
  7-day change (the figure is a difference in rank, not in points).

## Archive (hidden frame `7510:102761`; nothing deleted)
- Moved: `5175:6654`, `5176:6652`, `5177:6652`.
- Copies of the old versions: `7514:103361` (matrix), `7514:103385` (design notes), `7514:103405` (#383 note), `7514:103407` (annotation intro).
- Old label texts: `5570:7951` "LEADERBOARD — CONTEST TAB · WEEKLY-FILL PROGRESSION (desktop row y+0, mobile row y+2300)";
  `5570:7952` "LEADERBOARD — COMPETITION TAB · Prediction / Commentary example states (desktop + mobile)".

## Differences from code
- **Task for the final:** now bordered in Figma as asked. Code (`.lb-contest__final-task`) is a green tint with no border.
- **Finalist rows:** bordered again, as code has them.
- **Rank change:** code also draws `0` (same rank both times), so the notes list ▲ n, ▼ n, 0 and —.
- **Admin Dashboard code** has no border on `.admin-dashboard__stat` or `.admin-dashboard__card` yet. Code follow-up open.

## Found while reading the code (not run, not fixed)
In `LeaderboardPage.tsx` the CLUB dropdown on the Contest and Competition tabs sets the same state the Overall "By club" board requests.
A viewer who picks another joined club and returns to Overall would request that club's board, not their represented club's (#128).

## Checks
- Hash of the first 2027 top-level ids excluding `7230:71662`: 1857274486, unchanged. Top-level count 2246, unchanged.
- Rewritten documentation and labels: no text under 12px, no child outside its frame, no overlapping auto-layout siblings,
  no canvas overlap for the edited top-level frames.
- Bordered elements: size unchanged, radius 12, no effects. Strokes do not move content, so text and overlap were not re-swept there.
- Screenshots viewed: the four documentation areas, `5171:6633`, `6659:26310`, `5542:7695`, `6990:56075`, `6990:56299`.
  Not every bordered frame. Dark mode not checked.
