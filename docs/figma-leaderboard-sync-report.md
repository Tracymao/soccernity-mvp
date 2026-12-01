# Figma: Leaderboard sync to the shipped code (Decision Log #665, register section 234)

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only. No code changed. Source: `docs/r119c-report.md`, the screenshots in
`docs/r119c-screens/`, the code on `origin/main` at `ed83d02`, and the founder decisions of 2026-12-01.

**Numbers.** On `origin/main` the highest were Decision Log #663 and register section 232. #664 and section 233 are left for the
parallel code work. Renumber here if that lands differently.

## What changed

- **Overall opens on Weekly.** `5171:6633`, `5540:7264` and the Overall state frames (`7535:*`) select Weekly, with invented
  weekly-sized points (640 down to 331), also on `6838:29800` / `6838:30234`. All-time is kept on one new frame, `7543:109739`.
- **Mobile club sheet.** The three Overall sheets already had a backdrop, close control, search field and 44px rows. Their top
  corners were radius 12 and are now 16 (`7535:106700`, `7535:106912`, `7535:107118`).
- **Footnote.** 51 footnotes and the one quoting note now read "Accounts that aren't active don't appear on this board."
- **Mobile "Reset filters"** raised from 40 to 44 high.
- **Filter Matrix** `5543:7383`: filters by tab, Weekly default, popover / bottom sheet, search states, Competition on real data,
  empty strings, and two new notes (no size cap; detail Results: `7544:109149`, `7544:109152`).

## New frames

Competition tab on real data (desktop / mobile):

| State | Desktop | Mobile |
|---|---|---|
| Prediction | 7542:105614 | 7543:107419 |
| Commentary | 7542:105888 | 7543:107609 |
| Older competition picked | 7542:106162 | 7543:107799 |
| Club search open | 7542:106426 | 7543:108167 |
| Club chosen, filtered | 7542:106700 | 7543:108193 |
| Region chosen, filtered | 7542:106943 | 7543:108343 |
| Empty: club | 7542:107209 | 7543:108528 |
| Empty: region | 7542:107425 | 7543:108649 |
| Empty: club and region | 7542:107641 | 7543:108778 |
| Loading | 7542:107860 | 7543:108907 |
| Error with Retry | 7542:108078 | 7543:109033 |
| None published, Prediction | 7542:108294 | 7543:109157 |
| None published, Commentary | 7542:108502 | 7543:109273 |
| No placings | 7542:108710 | 7543:109389 |
| Show more | 7542:108923 | 7543:109510 |

Overall:

| State | Desktop | Mobile |
|---|---|---|
| All-time selected | 7543:109739 | none |
| Club search loading | 7543:110087 | 7543:110429 |
| Club search failed | 7543:110647 | 7543:110987 |

Competition detail Results. No competition detail frames were found by name, so these are new. Each has the navbar, the page
heading and the Results section only.

| State | Desktop | Mobile |
|---|---|---|
| Placed | 7544:107082 | 7544:107293 |
| Did not place | 7544:107423 | 7544:107623 |
| Not entered | 7544:107742 | 7544:107941 |
| Commentary | 7544:108059 | 7544:108270 |
| Show more | 7544:108400 | 7544:108643 |
| No placings | 7544:108811 | 7544:108935 |
| Private leaderboard | 7544:108970 | 7544:109104 |

Canvas labels: `7544:109155` to `7544:109158`. Rows start at y 474000, 479000, 486000 and 490000.

## Archived (hidden, "ARCHIVED " prefix, moved to y + height + 400)

`5564:7561`, `5564:7832`, `5565:7623`, `5565:7864`, `5570:7952`, `7527:104534`, `7527:104760`, `7527:104874`, `7537:105985`,
`7537:106221`, `7537:106446`, `7537:106671`, `7537:106897`, `7537:107126`, `7537:107416`, `7537:107529`, `7537:107642`,
`7537:107756`. Nothing deleted.

## Choices made here (veto-able)

- Search loading shows the shipped "Loading clubs…" plus three quiet skeleton lines. The shipped component has no skeleton.
- Search failed shows the shipped "Couldn't load clubs. Try again".
- "No entries from this region yet." and "Nobody matches these filters yet." on the Competition tab come from the brief. The code
  on `origin/main` does not have them there yet.
- Competition empty states are a plain status line, as `CompetitionBoard.tsx` draws them, not the old card.
- The loading frame keeps the COMPETITION picker (rows loading). On the very first load the code has no picker yet.
- Desktop table headers stay in title case, as shipped. Filter labels are uppercase.
- All names, clubs, competitions and figures are invented.

## Differences from the code on `origin/main` (code work to close)

- Competition "By region" is still disabled in code, with a hint. Figma shows it enabled.
- Mobile club search is not yet a bottom sheet.
- The footnote still has the old text.

## Checks

- Standing hash: **the first 2027** top-level ids excluding `7230:71662` hash to 1857274486 (unchanged). The brief says 2028; with
  2028 the value is 877241240, so 2027 is the count that matches the recorded figure, as in earlier passes.
- Queue content `5794:8710`: 1100x620.
- Top-level count 2292 to 2345: 30 Competition, 5 Overall, 14 detail, 4 labels. New frames are at the end of the page.
- 109 visible Leaderboard and detail Results nodes: no text under 12px outside component instances, no overlapping auto-layout
  siblings, no child past its parent's width, none says "sample data", "Restricted-pending" or "under review".
- Mobile buttons, dropdowns, search rows and links are at least 44 high. Segments are 36 inside a 44 control, as before. Navbar not
  checked.
- One canvas overlap remains, `2496:3960` on `2496:3959`, outside this pass.
- Screenshots viewed for a sample of frames, not all. Dark mode not checked.
