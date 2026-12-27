# A27-B: Figma Sports Hub / Match Centre text under 12px, report

Counts: states in scope 38; opened both 37; measured 0; rule only 0; not reached 0; no screenshot 1; frames changed 38; frames drawn 0; layers archived 0.

All 38 frames now have 0 visible text under 12px. One frame (`7162:71297`, Statistics box score, Loading) has no Dev screenshot: INDEX.md has no box-score loading state. This finishes A23-B (`docs/figma-web-sports-hub-premium-cleanup-report.md`, footers only); the footers were not redone.

## Sources
- `main` at `3fd464b` (A26 merged). Decision Log highest seen #922, register highest Section 463. This entry is Decision Log #923, register Section 464.
- Dev screenshots: `docs/screens/web-states-sweep-3/` (`mc-*`, `sh-alert-*`). All the files named in the brief exist on `main`. INDEX.md gives no Figma frame ids for these states, so each pairing below is by state name.
- Code: the Match Centre CSS has no font size under 12px (A23-A, merged); I did not re-read it, since the screenshots and the 12px rule agree.

## Standing check
- Hash (first 2027 ids, `7230:71662` excluded): 3527024778 before and after.
- Queue `5794:8710`: 1100 x 620 before and after.
- Top-level count on page `0:1`: 4516 before and after. No frame drawn.
- Scan of every visible text node (all ancestors visible, `ARCHIVED` layers ignored) in the 38 frames, 1894 nodes after the change: **0 under 12px; 0 overlapping**. "Outside the frame": 0 except texts in two clipped scroll strips, which is what the code does: the sub-tab pill row (the last pills "Momentum", "Commentary", "Summary", "Statistics" run past the right or left edge) in 20 frames (19 state frames and `6514:21081`), and the box-score table's columns (Passes, Pass %, Tackles, Fouls and their values, 58 nodes) in `7162:72437`. All of them sit inside a container with `clipsContent` that ends inside the frame.
- Premium rail check: none of the 38 frames has a Settings rail. Nothing to fix (0).

## What was changed
- **FT pill (11px), 29 frames**: the 24 Loading / Error / Empty frames, `7162:71297`, `7162:71675`, `7162:72055`, `7490:103406` and `7149:71166`. The label sits inside an instance of `Match Centre Header — Mobile` (main `5819:8976`), so the change is an override on each instance. The shot value was used: 12px (the code has no smaller size). `7149:71166` also had a 10px `●` in the automated-feed note, now 12px.
- **Momentum**: `6508:21059` 14 texts (13 at 11px, 1 at 10px), `6514:21081` 15 texts (14 at 10px, the `FT` at 11px).
- **Kickoff alert**: `6992:58498`, `6992:59845`, `6992:61086`: five `20:00` / time pills each, 11px to 12px.
- **Statistics, Ratings and xG, loaded, mobile** `7162:72437`: 207 texts (193 at 10px, 13 at 8px, the `FT`) to 12px, in one pass over the table's header, row, minute, position badge and rating nodes. Two columns were widened so the larger text does not touch its neighbour: Player 96 to 104 and Shots 42 to 50 (all 14 header and player rows).
- **Standings**: `7490:100271` 18 texts, `7490:100999` 20, `7490:101732` 181 (174 at 11px, 7 at 10px), `7490:102332` 200 to 201, all to 12px, as one pass per table (row text, header text, zone-letter crest text). In the mobile frames three or four long team names now wrap to two lines inside the team cell; row heights grow with auto layout.
- **H2H, empty** `7149:71388`: the message text was bound to the secondary-text variable but rendered black (a literal 0,0,0 paint at opacity 1). It now uses the same paint its sibling status messages use (the variable at 70%). One node.
- About 700 text nodes changed in all. Line height raised to 16 only where a pixel line height was under 16. No colour, fill or font family was changed otherwise.
- Not done, on purpose: the main component `5819:8976` still has the FT label at 11px. It has 71 instances, about 40 of them in frames outside this list (the status and header states), so editing the main would change frames this prompt does not own. A one-line follow-up for whoever owns those frames.

## Ledger
`how checked` words: `opened both` (the Figma frame and the Dev screenshot were both opened and looked at as a pair), `no screenshot`. Nothing is `measured`, `rule only` or `not reached`.

| Frame | State | Dev shot | How checked |
|---|---|---|---|
| 7144:70769 / 70877 / 70985 | Summary: Loading / Error / Empty | `mc-summary-loading`, `-error`, `-empty` (390) | opened both (3 rows) |
| 7144:71093 / 71202 / 71314 | Statistics: Loading / Error / Empty | `mc-stats-loading`, `-error`, `-empty` | opened both (3 rows) |
| 7144:71423 / 71532 / 71644 | Lineups: Loading / Error / Empty | `mc-lineups-loading`, `-error`, `-empty` | opened both (3 rows) |
| 7149:70802 / 70874 / 70948 | Momentum: Loading / Error / Empty | `mc-momentum-loading`, `-error`, `-empty` | opened both (3 rows) |
| 7149:71020 / 71092 / 71166 | Commentary: Loading / Error / Empty | `mc-commentary-loading`, `-error`, `-empty` | opened both (3 rows) |
| 7149:71242 / 71314 / 71388 | H2H: Loading / Error / Empty | `mc-h2h-loading`, `-error`, `-empty` | opened both (3 rows) |
| 7149:71460 / 71534 / 71612 | Standings: Loading / Error / Empty | `mc-standings-loading`, `-error`, `-empty` | opened both (3 rows) |
| 7149:71688 / 71760 / 71834 | Video: Loading / Error / Empty | `mc-video-loading`, `-error`, `-empty` | opened both (3 rows) |
| 7162:71297 | Statistics box score, Loading | none: INDEX has no box-score loading state | no screenshot |
| 7162:71675 | Statistics box score, Error | `mc-stats-box-score-error` | opened both |
| 7162:72055 | Ratings and xG, No data | `mc-stats-ratings-xg-unavailable` | opened both |
| 7490:103406 | Opened from another match (Back) | `mc-back-link` | opened both |
| 6508:21059 | Match Momentum, desktop | `mc-momentum-populated-after-1280` | opened both |
| 6514:21081 | Match Momentum, mobile | `mc-momentum-populated-after-390` | opened both |
| 6992:58498 | Match card, Kickoff alert states | `sh-alert-card-off-and-on`, `-busy`, `-error` (1280), `-tooltip-on` | opened both |
| 6992:59845 / 6992:61086 | Match details header, Kickoff alert (desktop / mobile) | `mc-alert-header-off`, `-busy`, `-error`, `-unavailable-409` (1280); `-on`, `-error` (390) | opened both (2 rows) |
| 7162:72437 | Statistics, Ratings and xG, loaded, mobile | `mc-stats-populated-after-390` | opened both |
| 7490:100271 / 7490:100999 | Standings, zones / no zones, desktop | `mc-standings-zones-after-1280`, `mc-standings-no-zones-after-1280` | opened both (2 rows) |
| 7490:101732 / 7490:102332 | the same, mobile | `mc-standings-zones-after-390`, `mc-standings-no-zones-after-390` | opened both (2 rows) |

The pairs were looked at as contact sheets (Figma screenshot beside the Dev PNG, scaled down), which is enough to see structure, order, copy and pill sizes but not to measure pixels. No pixel diff was run. All data in the shots (fixtures, crests, scores, momentum curves) differs from the frames' sample data; that is fixture data, not a design difference.

## Archived layers and new frames
None. No frame was drawn, hidden or archived.

## Older-name pairs resolved
None in this list.

## Where a frame and its shot differ (not changed)
- **Figma only (open: is this a feature?)**: `7144:71314` (Statistics, Empty) also draws the "Player box score · RATING" and "Expected goals (xG)" cards below the empty note; the `mc-stats-empty` shot shows only the note. Left as it is.
- **Code only, not drawn**:
  - Lineups Empty `7144:71644`: the shot also shows an "Expected lineups / No data for this match yet" card.
  - Standings zones and no-zones, desktop and mobile (`7490:100271`, `7490:100999`, `7490:101732`, `7490:102332`): the shots show a "Top scorers" card (rank, player, team, goals) below the table; the frames end at the legend.
  - Kickoff alert sheets `6992:58498`, `6992:59845`, `6992:61086` draw five states (off, on, saving, error, started). The shots add `sh-alert-card-signed-out`, `-unavailable-started`, `-tooltip-off`, `-tooltip-on`, and `mc-alert-header-unavailable-409`, `-started-live`, `-finished`.
  - `mc-stats-ratings-xg-hidden` has no frame.
  - Match Centre states that have shots but are not in this list (`mc-status-*`, `mc-header-*`, `mc-*-populated`, `mc-lineups-list-fallback`, `mc-standings-top-scorers-error`) were not looked at.
  - Interaction shots (`focus-`, `hover-`, `forced-`, `progress-`): code only.
- Shell differences (signed-in header with avatar and chat icon, real crests and "REGULAR SEASON - 14" in the frames; signed-out header, letter crests and "ROUND 17" in the shots) are shell and fixture data, not touched.

## Copy fixes
None. About 40 distinct copy strings of 12 characters or more were looked up in `apps/web/src` (’ and ' normalised, template parts as wildcards); all match the code or are data labels (stat names such as "Goalkeeper Saves", "Successful Passes", player and team names). The five-state captions on the alert sheets ("Off — not subscribed. Tap to set a kickoff alert." and so on) are annotations in the frames, not code copy.

## Not matched or not checked
1. The main component `5819:8976` still carries the 11px FT label (see above).
2. `7162:71297` has no Dev screenshot, so nothing about its layout was compared.
3. The contact sheets were scaled down; text sizes and spacing were read from Figma by script, not measured on the PNGs.
4. Figma versions saved after the state frames, after momentum / ratings / standings, and after the kickoff alert and H2H fix. Not one per component group as the brief asked; the three saves cover all eleven groups.
5. In the mobile Standings frames long team names now wrap; the shots show only short names, so the wrap is not confirmed by a shot.
