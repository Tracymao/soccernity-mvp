# CH-F: Sports Hub and Match Centre Figma frames follow the shipped pages (2026-11-29)

Decision Log #626, B-342. Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only; no application code.

## Method

- Shipped reference: `vite build` of `apps/web` at `origin/main` `5952e66`, served by `vite preview`, screenshotted with Playwright and Google Chrome at 1440px and 390px, light mode, with the API mocked (sample data below). CH-H23 (#975) merged during the work; it changes only the footer X label and icon file name.
- Each rebuilt frame was screenshotted in Figma and compared with the shipped screenshot, then corrected. Sampling is noted under "Not checked or not matched".
- Frames were rebuilt in place, so frame ids and incoming prototype links are unchanged. Content is auto layout with named layers and real text.
- Before rebuilding, each frame was cloned to `ARCHIVED — <name> (before CH-F)` on empty canvas below the existing work (y 378000 and below). Nothing in the old designs is lost.

## Sample data

One coherent sample replaces the old one: Liverpool 2–1 Chelsea, Premier League, Sat 21 Nov, 15:00. Team names are kept. The old player names and the 1–3 score are not: the Summary, Commentary, Momentum and Statistics frames now describe the same events. Years shown are 2026 (H2H history also shows 2025).

## Frames changed

| Frame | Node | Backup |
|---|---|---|
| Sports Page, logged in | `1009:673` | `7448:73233` |
| Sports Page, logged out | `205:2` | `7448:69477` |
| Match Details / Summary | `632:943` | `7448:77002` |
| Match Statistics | `640:3737` | `7448:77335` |
| Lineups | `667:1952` | `7448:77986` |
| H2H | `756:11` | `7448:78845` |
| Standing | `756:6433` | `7448:83510` |
| Video | `760:11533` | `7448:86969` |
| Match Momentum | `6508:21059` | `7448:87337` |
| Live Commentary | `6508:21321` | `7448:87745` |
| Sports / Livescores, logged out, mobile | `5647:8023` | `7448:88170` |
| Sports / Livescores, logged in, mobile | `5647:8169` | `7448:88355` |
| Match Centre Header, mobile (component) | `5819:8976` | `7448:88534` |
| Match Details, mobile | `5820:8976` | `7448:88548` |
| Video, mobile | `5821:9009` | `7448:88621` |
| Standing, mobile | `5821:9068` | `7448:88748` |
| Match Statistics, mobile | `5822:9075` | `7448:89080` |
| H2H, mobile | `5824:9174` | `7448:89422` |
| Lineups, mobile | `5825:9207` | `7448:89588` |
| Match Momentum, mobile | `6514:21081` | `7448:89834` |
| Live Commentary, mobile | `6514:21296` | `7448:90007` |

State frames, also rebuilt (no backup):

- Mobile loading, error and empty states: G-1 to G-12 (`7144:70445` to `7144:71644`), H-1 to H-15 (`7149:70802` to `7149:71834`), J-1 to J-4 (`7162:71297`, `7162:71675`, `7162:72055`, `7162:72437`).
- Kickoff alert state sheets: header, desktop `6992:59845` and mobile `6992:61086`; match card, desktop `6992:58498`. The alert instances were moved across unchanged.
- Notes frames `7145:70802` and `7163:71429`: stale sentences corrected.

## Frames archived (redundant, no per-half data)

- `667:151` First Half Statistics, `667:1511` Second Half Statistics (replaced by `640:3737`).
- `5823:9108`, `5823:9317`, the mobile pair (replaced by `5822:9075`).

No prototype link pointed at any of them, so none was re-pointed.

## Differences fixed

All Match Centre frames:
- "Close Window" and "← Back to Livescores" became "← Sports Hub".
- Header card: competition and round, kickoff line, crests, names, score, FT pill, gold border. Years 2022 are gone.
- Level 1 tabs with a green underline; sub tabs as pills (on mobile the row scrolls to keep the active one in view).
- Content width 900 on desktop, 326 on mobile.

Per tab:
- Summary: halves with scores, events on home and away sides, Match information with Venue, Competition, Kickoff. Referee row removed.
- Statistics: one MATCH band (no half toggle), two-sided bars in the shipped order, player statistics table with the shipped columns, ratings, expected goals.
- Lineups: formation band, pitch from the formation, paired starting lineups, substitutes, coaches, substitutions.
- Standing: columns # to Pts, champions-league green, europa-league navy, relegation red, shipped legend labels, Top scorers.
- H2H: last matches for each team with W, D, L pills; previous meetings with "See more"; tally, split bar, Goals, Both teams scored, Average goals per meeting, Clean sheets (home – away).
- Momentum: goal and card driven spikes only, "Peak value", real team names, shipped source note.
- Commentary: shipped notice, the six chips this sample can show, period bands, row title, subtitle, team dot and badge. No injury-time rows.
- Video: hero clip, category chips (All, Highlights, Goals, Post-match), clip grid with category badge, "Verified" tag, title, source. Duration badges, locked cards and the licensing note removed.

Sports Hub list: Livescores title, Scores and News tabs, Live pill and date control, league sidebar (mobile: Leagues toggle), match rows with phase pills, alert bells (logged in only), Load more, Most Recent Stories. "Sort By Countries", the old icon tabs and the old section bars are gone.

State frames:
- Loading states now show the spinner only, as the code does since Decision Log #581 (the wording is screen-reader text, kept in the layer name). They previously showed the text.
- G-6 now reads "No events yet." (was "No goals yet.").
- All use the shipped back link, header, tabs and status card.

## Footer (Part 4)

- Text nodes "twitter" changed to "X": **55**.
- Icon layers renamed to "X": **55** (52 `pajamas:twitter`, 3 `u:twitter-alt` in the legacy social rows `Frame 393`, `394`, `397`). Glyph, size, colour and links unchanged.
- Second sweep of the whole page: 0 "twitter" text nodes, 0 layers with either icon name.
- Not renamed: the `akar-icons:twitter-fill`, `twitter` and `twitter logo` layers in the Blog Article Detail frames. They are not footer labels and draw the old bird.
- The three `u:twitter-alt` rows: only the layer name changed; their glyph was not redrawn.
- The four Sports Hub footers also now show four socials (instagram and LinkedIn hidden) and the "Report a concern" link, as shipped.

## Verification

- 55 live Sports Hub and Match Centre frames, hidden layers included: no "Close Window", injury time, Referee, "Sort By Countries", 2022, "twitter", region-lock copy or "Back to Livescores"; no duration text in a video frame.
- Top level of page `0:1`: the 2028 existing ids are unchanged and in order. 21 nodes added, all backups.
- The CLAUDE.md node-count check is **inconclusive**: `findAll` totals changed between identical runs as Figma loaded instance sub-layers (the same range gave 74408, 80336 and 80752). The edit scripts removed layers only inside the frames listed above, plus one temporary builder text node of their own.

## Not checked or not matched

- **Shipped bug found:** at 390px the Sports Hub match rows break team names letter by letter ("Liv / erp / ool"), logged in and logged out, with ordinary names. Figma draws readable stacked names instead, so these two frames do not match the live page. Needs a code fix.
- Fonts: the live pages render Inter. Desktop frames keep Montserrat for headings and labels, as the task instructed; mobile frames use Inter.
- Navbar instances are unchanged, so several frames show the logged-in navbar where the reference screenshot was logged out.
- Icons (goal, bell, calendar, chevron, search, play, shirt) are simple vectors or characters, not the exact shipped SVGs. Spacing is close, not pixel exact: some frames differ in height from the page by up to about 200px.
- Standings for a league without zone rules: no separate frame exists, so none was changed.
- Mobile state frames and the notes were compared by sample, not one by one. The shipped screenshots covered an error, an empty and a loading state; the rest follow the code.
- The mobile match card alert sheet `6992:59734` was not edited.
- The Sports Hub list's own loading skeleton, error and empty states have no frames; none were added.
- Other footers in the file still show instagram and LinkedIn and have no "Report a concern" link.
- Tablet frames were not touched. Dark mode was not touched.
- Sample data is mocked; nothing was checked against real provider data.
