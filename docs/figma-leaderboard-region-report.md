# Figma: Leaderboard open club search and By region (Decision Log #663, register section 232)

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only. No code changed. Founder decisions and fixed copy of 2026-12-01.

**Numbers.** On `origin/main` the highest were Decision Log #661 and register section 230. The unmerged code work
(`sprint-6/leaderboard-regions-open-club`) already cites #662 for the founder decisions, so this pass takes #663 and section 232
and leaves section 231 for the code PR. Renumber here if that PR lands differently.

**Code.** The code PR was not merged. Control order and copy were checked against its uncommitted work.

## Filters now
| Tab | Filters |
|---|---|
| Overall | SCOPE (Global / By region), CLUB search, TIME PERIOD |
| Contest | SCOPE (Global / By region) |
| Competition | SCOPE (Global / By region), CLUB search, COMPETITION TYPE |

## New frames (36, label `7537:107879`, canvas rows y 112000 to 125000)
| State | Desktop | Mobile |
|---|---|---|
| Overall, club search open before typing | 7535:103067 | 7535:106700 |
| Overall, club search typed with results | 7535:103437 | 7535:106912 |
| Overall, "No clubs match that search." | 7535:103801 | 7535:107118 |
| Overall, club chosen | 7535:104157 | 7535:107316 |
| Overall, region list open | 7535:104516 | 7535:107537 |
| Overall, region chosen | 7535:104887 | 7535:107770 |
| Overall, club and region | 7535:105246 | 7535:107991 |
| Overall, empty: club | 7535:105608 | 7535:108215 |
| Overall, empty: region | 7535:105971 | 7535:108440 |
| Overall, empty: club and region | 7535:106334 | 7535:108665 |
| Contest, region list open | 7537:104579 | 7537:105453 |
| Contest, region chosen | 7537:104878 | 7537:105638 |
| Contest, empty: region | 7537:105165 | 7537:105811 |
| Competition, club search open | 7537:105985 | 7537:107126 |
| Competition, club chosen | 7537:106221 | 7537:107416 |
| Competition, region chosen | 7537:106446 | 7537:107529 |
| Competition, empty: region | 7537:106671 | 7537:107642 |
| Competition, empty: club and region | 7537:106897 | 7537:107756 |

Competition, empty: club stays on `7527:104534` / `7527:104760`.

## Updated in place
- Defaults: Overall `5171:6633` / `5540:7264`, Competition `5564:7561`, `5564:7832` / `5565:7623`, `5565:7864` (sample-data note kept).
- Every other visible Leaderboard board frame has the new filter bar. "By club" reads "By region". CLUB reads "All clubs".
- Removed controls are hidden inside each filter bar and prefixed `ARCHIVED ` (Contest: CLUB and TIME PERIOD; Competition: TIME PERIOD;
  the old CLUB chevron).
- 94 continent labels (Inter 12, secondary text) on Contest people rows. Ngozi Okafor is the row without one.
- Segmented controls and dropdowns are 44 high.

## Archived (hidden, "ARCHIVED " prefix, moved to y + height + 400)
- Filtered empty state: `5542:7344`, `5542:7695`
- No represented club: `7510:105446`, `7510:105980`
- Contest club load failed / no clubs joined: `7510:106654`, `7510:106845`, `7510:106947`, `7510:107138`
- Contest club selected / empty: `7527:103412`, `7527:103662`, `7527:103800`, `7527:104057`
- Competition club selected (renumbered ranks): `7527:104202`, `7527:104424`
- Old Filter Matrix and design notes, copied into `7510:102761`: `7537:107921`, `7537:107945`

## Documentation
Filter Matrix `5543:7383` rewritten: filters by tab, region = continent and the six values, the source order (profile country, then
sign-up country for adults only; under-18s profile country only), no continent on tiles or in voting, ranks not renumbered, the club
search, and that a fan club is public, under-18s included. Design notes `5534:7264` ("Region and club") and the Club column note
`7514:103424` rewritten. Label `7527:104874` renamed to what is left in its row. No visible text on the page says "By club" or that a
minor's club is hidden. The grassroots club a person plays for is not touched.

This closes the safeguarding question left open in `docs/figma-leaderboard-club-filter-report.md`: the founder decided on 2026-12-01
that minors are included in club-filtered results.

## Choices made here (veto-able)
- Mobile sheet: title "CLUB", a close button, then the search field. 390x844 with the page and a scrim behind.
- Overall filtered empty states keep the "Reset filters" button.
- Club names in results ("Portside Wanderers FC", "Port Novo Harriers") and continents per person are made up.
- The region list is drawn as a styled list; the code uses the browser's own select.

## Differences from the unmerged code, to settle
- **Mobile bottom sheet.** The brief and these frames use a sheet. The code work opens the list under the field at every width.
- The code has "Loading clubs…" and "Couldn't load clubs. Try again" states. No frame was drawn for them.
- Overall default frames show All-time selected (as before this pass). The code opens on Weekly.

## Checks
- Standing hash (first 2027 top-level ids excluding `7230:71662`): 1857274486, unchanged. Queue content `5794:8710`: 1100x620.
- Top-level count 2255 to 2292 (36 frames, 1 label).
- 68 visible Leaderboard and documentation frames (component set `5563:7573` not counted): no text under 12px outside component
  instances, no overlapping auto-layout siblings, no child outside its parent. New and edited frames do not overlap on the canvas.
- Mobile filter controls and list rows are at least 44 high.
- Screenshots viewed for a sample of frames, not all. Dark mode not checked.
