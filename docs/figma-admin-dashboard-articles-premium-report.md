# Figma: Admin Dashboard, Articles and Categories premium restyle (S-DASH, Decision Log #628)

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only; no code changed. Source of truth: `origin/main` `46f3fad`.

## What was already done

`123:56` Articles, `128:488` Categories and `138:93` Add Category had already been redrawn to the code and restyled
(`docs/figma-admin-lists-premium-report.md`). This pass only corrected values on them. The Dashboard had not been restyled.

## Restyled (7 frames)

Rebuilt: `6990:56075` Default, `6990:56299` loading, `6990:56357` empty, `6990:56415` load error.
Adjusted: `123:56`, `128:488`, `138:93`.

| Item | Before | After |
| --- | --- | --- |
| Dashboard title | Montserrat ExtraBold 32 at (428,135), black | Montserrat SemiBold 24 at (301,129) |
| Dashboard content | x428, 912 wide, grey cards | x301 y258, 1098 wide, gap 20, off-white frame |
| Stat tiles | 213x87 with icons | 4 tiles, gap 12, radius 12, padding 20, surface; value Inter SemiBold 28, label 13 Medium |
| Visitor statistics | line chart, 4k axis, "5 Months" filter | 6 navy bars with counts and month labels, as the code draws |
| Latest posts | white 52-high rows, 8 gaps | table radius 12, header 40 green tint, 52 rows with hairline, 14/22 |
| Media tag | 28-high box | 24-high pill, 12 Medium |
| Skeleton and error | pill blocks, tinted box | radius 6 blocks; callout radius 6, 3px alert bar, 12/14, 13/20 |
| Lists: x and width | x302, 1097 | x301, 1098 |
| Lists: header | 44 high, 12 Regular | 40 high, 12 Medium |
| Lists: primary cell, tabs, pills | Regular, SemiBold, Regular | Medium |
| Row buttons | 12 Regular | 32 high, 5/12, 13 Medium |
| Page buttons | 16 Regular | 40 high, 14 SemiBold |
| Add Category input | 39 high, white, grey border | 44 high, radius 8, green tint, no visible border |

## Changed to follow the code

- Removed the tile icons, the line chart, its y axis and the "5 Months" filter. "Latest Posts" now reads "Latest posts".
- Total Visits reads "520000": the code prints the number with no separator.
- "Newest first" shows only on the filled table.
- Add Category: no input placeholder (layer hidden); Submit is drawn disabled (40%) while the name is empty.

## Data

Live in the product: the four tile values and the chart (`GET /admin/dashboard/stats`), and the posts (`GET /admin/dashboard/latest-posts`).
Every number, month, name and post in the frames is sample data. The chart months (Jun to Nov 2026) are new sample values.

## Judgment calls (founder-veto-able)

- Dashboard cards and tiles use the white surface, like the restyled lists. The code uses the 12% green tint, which would hide the tinted header band.
- Card titles are Inter SemiBold 16, primary colour (code: body font, 800, secondary). Montserrat is the page title only.
- "Load more" stays at the code's small size (29 high, 12 SemiBold), not 32.
- Add Category keeps its back link above the title, as the code orders it, so its search bar is at y198 and its content at y274.

## Archived

- `124:313` "Articles - Create Post": hidden, renamed "ARCHIVED Articles - Create Post". Proof: same screen title and purpose as G4-1 to G4-8
  at `/articles/new`; its "Submit Post" button and "5 images" hint are not in the code. No inbound prototype link was found
  (nodes without a reactions property were skipped). It sits at (44552,-27593) because the first convention position overlapped `917:24`.
- In each of the 4 Dashboard frames, the old layers are in "ARCHIVED Content", hidden, at y1584.
- Nothing deleted.

## Kept

`128:488` and `138:93` (both 1440x1184) are the current Categories pages (`/categories`, `/categories/new`). Their names do not start with "Admin".
`110:5` was already archived. `6994:54688` (Dashboard scope note) was not read or edited.

## States the code has with no frame (not drawn)

- Dashboard: stats loading ("…" tiles, "Loading…" chart card); stats error (message with Retry, "—" tiles, "No data yet.").
- Articles: "Loading articles…"; load error with Retry; "No articles yet"; Draft and Published tabs selected; "Updating…"; row error; Load more "Loading…".
- Categories: "Loading categories…"; load error; "No categories yet"; Active and Inactive tabs selected; "Updating…"; row error; Load more "Loading…".
- Add Category: name typed (Submit enabled); "Submitting…"; "A category with this name already exists."; generic failure.

## Open items for the code PRs

- `DashboardPage.css` (all `.admin-dashboard__*`, not shared): width 960 to 1098; gap 28 to 20; tile gap 16 to 12; tile radius 10 and card radius 14 to 12;
  card padding to 20; surface fill; remove the chart's 1px border; table to header band plus hairline rows, 12/600 to 14/22; excerpt weight 800 to 500;
  media tag to a 24 pill (11px text today); skeleton radius 4 to 6 and height 8 to 10; banner radius 4 to 6, 12/14, 13/20; empty body 12 to 13.
- The stats error (`.admin-dashboard__error`) still has a navy border; it should become the alert-bar callout.
- `content.css` is shared by Articles, Categories, Add Category and Create article. Add Category's field is still white with a 1px border
  (the 44-high tint rule is scoped to `.ac-create`). Check `.ac-btn` height in a browser.
- Stale comments: `routes.tsx` calls the dashboard a stub; `CreateArticlePage.tsx` and `content.css` cite `124:313`.
- "Category name is required." cannot be reached: Submit is disabled while the name is empty.

## Checks

- Top-level id hash (djb2-xor over the first 2028 ids, with `7230:71662` then left out, so 2027 hashed): 1857274486, matches.
  The page has 2049 top-level nodes; this pass added none.
- Queue content `5794:8710` 1100x620; Report Detail Content `5796:8710` 1098x1282; Appeal Review Content `5796:8828` 1098x1455.
- 7 restyled frames: 1440x1184; no overlapping top-level layers; the only unbound solid fill is "Rectangle 223"; no text under 12px;
  no uppercase label; no "[COPY PENDING"; one search bar each (`AdminPageHeader` renders it); content right edge 1399.
- Prototype links on those frames: none.
- Not checked: nothing was compared against a running build in a browser.
