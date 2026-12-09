# CH-F23: Figma frames for the past-contests pages and the admin point caps

Figma and docs only, no application code. Branch `figma-f23-past-contests-and-caps`, base `origin/main` `c4e516e3` (CH-H53 merged; the brief expected `f58b05a9` or later). Decision Log #863, B-452, register Section 401. The pull request is not merged. Code is the truth (Option C): states and wording read from `PastContestsPage.tsx`, `PastContestPage.tsx`, `ContestPage.tsx`, `ContestBoard.tsx`, `FinalWeekPanel.tsx` and `PointsCapsPage.tsx`.

## 1. Where things are (page `0:1`, all light mode, existing variables only)

New frames sit at the page end, x from 6000, 80px gaps. Rows: backups y 729275, lists y 731600, month pages y 732864, admin y 734400. The CH-F22 backup row (end y 721960) is followed by CH-F22's own new frames down to y 729195, so the CH-F23 backups start below those, not directly under the CH-F22 backups.

## 2. Node ids by task

| Task | Desktop | Mobile |
|---|---|---|
| 1 Past contests list: populated, empty, loading, error | `8030:244625`, `8030:244792`, `8030:244910`, `8030:245026` | `8030:245140`, `8030:245218`, `8030:245247`, `8030:245274` |
| 2 One month: weekly and monthly winners, no winner this month, week 2 forfeited | `8030:245299`, `8030:245490`, `8030:245666` | `8030:245842`, `8030:245944`, `8030:246031` |
| 3 "Past contests ›" link added: Contest details, Between Weeks | `2155:1062` (link `8029:245806`), `5802:9183` (`8029:245812`) | `5801:8635` (`8029:245809`), `5815:8948` (`8029:245815`) |
| 3 Leaderboard Contest tab: Live Ranking, 3 Crowned | `5524:7512` (`8029:245818`), `5524:7836` (`8029:245822`) | `5541:7527` (`8029:245820`), `5541:7750` (`8029:245824`) |
| 4 Admin Daily point caps (desktop): default, edited with Save, confirm, saved, validation error | `8031:245528`, `8031:245681`, `8031:245834`, `8031:245995`, `8031:246153` | none |
| 5 Closed Contest tab | `6660:33353` | `6660:35737` |

Task 4 frames are clones of `Admin — Roles — Empty` (`7403:70176`): shell instance kept, title and content replaced. No existing admin frame was edited. The confirm frame is a fifth state, added because the page shows it between Save and Saved.

## 3. Backups (`ARCHIVED — <name> (before CH-F23)`, y 729275)

`8029:243952` (2155:1062), `8029:243983` (5801:8635), `8029:244005` (5802:9183), `8029:244050` (5815:8948), `8029:244086` (5524:7512), `8029:244249` (5541:7527), `8029:244387` (5524:7836), `8029:244465` (5541:7750), `8029:244535` (6660:33353), `8029:245078` (6660:35737). Nothing deleted. The four Leaderboard frames and the two mobile Contest frames were made taller (+48, +68, +45) to hold the new link; no other child moved.

## 4. Task 5, closed tab

Both frames already carried "CONTEST ENTRIES CLOSED" and the Final week carousel sentence from CH-H52. The one difference was straight apostrophes where the code has curly ones ("month’s", "finalists’"). Fixed on the visible text (`7737:148377`, `7740:148213`) and on two hidden duplicates (`6660:35661`, `6660:35774`). Wording otherwise unchanged.

## 5. Checks

Hashes of the ids of page `0:1` top-level nodes, same script before and after (FNV-1a over comma-joined ids for the first two; `h = (h*33) ^ c`, seed 5381, unsigned 32-bit, ids joined with no separator, for admin):

| Hash | Before | After |
|---|---|---|
| Sports Hub, first 2057 ids | 06d6918e | 06d6918e |
| Originals, first 3119 ids | aa78acaa | aa78acaa |
| Admin, first 2028 ids without `7230:71662` | 3527024778 | 3527024778 |

The admin value is the one the CH-F20 brief quoted; the CH-F20 and CH-F21 reports got 241387497 from a different reading of the algorithm. Same value at both ends here, so ids are unchanged. Top-level count 4307 to 4336 (+29 = 10 backups + 19 new frames).

Text under 12px on the 19 new frames: 0. On the touched frames: 0 added; `6660:33353` already holds 51 layers under 12px (the Trends panel, the same in its backup), left alone. Overlaps among new frames and backups (79px test): 0. Fills and strokes are bound to `brand/*`, `color/*`, `color/icon/inactive` and `semantic/alert`; no new colour. Names are invented (Tunde Okafor, Maya Ellison, Jonas Berg and others); no club. Screenshots viewed: list populated (desktop and mobile), month with week 2 forfeited (desktop), admin validation error, Leaderboard 3 Crowned mobile.

## 6. What could not be matched, and judgment calls

- **Link on 8 of the many frames only.** The code puts "Past contests ›" under every Contest page state and every Leaderboard Contest tab state. I updated the four named Contest reference frames and the two main Leaderboard states (desktop and mobile). Left without the link: Contest page `2072:5584`, `5802:8655`, `6241:14657`, `6241:14677`, `6716:27347`, `6716:27491`, `8025:243967`, `8025:244110`, `8025:244155`, `8025:244200`, `8025:244245`, `8025:244301`, and 24 Leaderboard Contest tab frames (Vacant, Weeks 1–3, Forfeited, Uploading, No Winner, region states, CH-F22 one-place and no-winner). A founder call whether to backfill.
- The month page heading uses "November Contest", the sample title in `contestFixtures.ts`; real titles are admin-entered.
- Not drawn: the logged-out "Log in to see past contests" prompt, the month page loading, not-found and error states, "Show earlier months" loading and failed-more states, and a Save-disabled state (the code disables Save only while saving).
- The list error state has no back link or heading, as coded. The spinner is a ring plus a green quarter arc, an approximation of the CSS border spinner.
- Mobile navbar instances were resized to 390 wide (they default to 428).
- Wording: no copy-pending legal tag found on these pages; none drawn.
- Not checked in a browser or on a real device.
