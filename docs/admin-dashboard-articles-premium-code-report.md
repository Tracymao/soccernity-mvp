# Admin Dashboard, Articles, Categories, Add Category: premium design in code (S-DASH-CODE, Decision Log #630)

Values only. No copy, behaviour, API or schema change. Source: Figma frames from #978 (Decision Log #628), read live.

## Changed
- `DashboardPage.css`: width 1098, gap 20, tile gap 12; tiles and cards white, radius 12, padding 20; tile value 600 28/34, label 13/500
  secondary; card title 600 16/24 primary; "Newest first" 400; chart has no border or padding; Latest posts table is a 40 tinted header
  plus hairline rows (52, 14/22), Author column 160, excerpt 500, media pill 24 high; skeleton 10 high, radius 6, columns line up with
  the table; empty body 13; posts banner and stats error are the alert-bar callout.
- `content.css`: `.ac-list-page` (width 1098) and `.ac-add-category` (name field 44 high, radius 8, tint, 2px transparent border;
  focus border unchanged). `.ac-create` rules untouched.
- `ArticlesPage`, `CategoriesPage`, `AddCategoryPage`: the scoping classes only.
- Comments: `routes.tsx` (dashboard is not a stub), `CreateArticlePage.tsx` and `content.css` (archived frame 124:313).

## Already matching before this pass (from the lists code pass)
Table header 40 high 12/500; primary cell, tabs and pills 500; row buttons 32 high, 5/12, 13/500; page buttons 40 high, 14/600.
`.ac-btn` measures 40 (page) and 32 (row).

## Measured (headless Chrome, 1138 wide, real CSS, hand-copied markup)
| Item | Before | After | Figma |
| --- | --- | --- | --- |
| Dashboard width / gap | 960 / 28 | 1098 / 20 | 1098 / 20 |
| Tile gap / radius / fill | 16 / 10 / tint | 12 / 12 / white | 12 / 12 / white |
| Tile height | 95 | 94 | 94 |
| Tile label | 14/600 | 13/500 | 13/500 |
| Card radius / padding / fill | 14 / 20-24 / tint | 12 / 20 / white | 12 / 20 / white |
| Visitor card height | 269 | 236 | 236 |
| Chart box | 912x189 | 1058x156 | 1058x156 |
| Table header / row | 15 / 48 | 40 / 52 | 40 / 52 |
| Table text | 12/600 | 14/22 400 | 14/22 400 |
| Media tag | 28 high, 11px | 24 high, 12/500 | 24 high, 12/500 |
| Skeleton bar | 8, radius 4 | 10, radius 6 | 10, radius 6 |
| Empty state height | 164 | 168 | 168 |
| Posts banner | 52, radius 4 | 66, radius 6 | 66, radius 6 |
| Stats error | 39, navy border | 44, no border, alert bar | no frame |
| List width | 1100 | 1098 | 1098 |
| Page button / row button | 40 / 32 | 40 / 32 | 40 / 32 |
| List "Load more" | 29, 12/500 | 29, 12/500 | 29, 12 SemiBold |
| Add Category field | 39, white, 1px | 44, tint, 2px clear | 44, tint, radius 8 |

The Visitor card was measured with the harness's "Newest first" caption in its head; the real card has none.
39 probe elements (Create article, other `ac-*`, Users, Moderation, Media, Settings roles, Contest, Activity, Search, page header):
none changed in any measured property.

## Checks run locally (one process at a time)
- Vitest: `DashboardPage.test.tsx` 18/18, `articlesCategories.test.tsx` 27/27, `routes.test.tsx` 41/41. A first run of all three
  together was stopped at 3 minutes. No test was edited.
- `tsc --noEmit -p apps/admin`: clean.

## Skipped
- **Left to CI:** ESLint (stopped at 3 minutes on the five changed `.tsx` files, no result), the full admin and web suites, API tests,
  `npm run build`.
- The content's x position (301) was not measured; only widths were. No page-shell CSS changed.
- The harness ran before `origin/main` (#979, Figma and docs only) was merged in; the CSS has changed only in one comment since.
- Founder decision 2 (Dashboard "Load more" at 32 high): **not applied**. The Dashboard has no "Load more" in code or in any of the four
  frames. The "Load more" at 29 high is on the Articles and Categories lists (`123:56`, `128:488` draw it at 29). Not changed; needs a
  founder answer on whether the lists' button was meant.
- Chart logic and bar corner radius; shared `AdminSearchBar` and `AdminPageHeader`; `.ac-create`.
- List load more also draws 12 SemiBold while the code uses 500 (outline buttons); left as is.
- Add Category error keeps its navy-border callout (no frame).
- Stale "Stub" comments in `routes.tsx` other than the dashboard's.
- Not checked in a running app; fonts and markup are from the harness.

## Open items (noted, not fixed)
- "Category name is required." cannot be reached: Submit is disabled while the name is empty.
- No frames for: Dashboard stats loading and error; Articles and Categories loading, error, empty, Draft/Published and Active/Inactive
  tabs, "Updating…", row error; Add Category typed, submitting, duplicate name, generic failure.
