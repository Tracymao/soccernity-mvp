# CH-F22: Contest frames for the CH-H51 changes (Figma and docs only)

Branch `figma-f22-contest-gap-frames` from `origin/main` at `23cc4b4f` (CH-H51 merged). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No application code changed. The code is the source of truth (Option C). Light mode, desktop 1440 and mobile 390. Existing variables only (brand navy, green tint, surface, inactive line, text primary and secondary); no new colour.

## 1. What was done, by task

| Task | Result | Node ids |
|---|---|---|
| 1. Entries so far | The two legacy Entries frames showed vote counts, a card carousel and a ranked table; the shipped page renders none of these. Redrawn in place to the shipped `week_entries` Contest page with the "Entries so far" list (4 invented entries: thumbnail, name, caption; no count of any kind). Legacy layers hidden, not deleted. Renamed `Contest — Entries so far — Desktop` / `— Mobile` (ids unchanged). New empty frames carry "There are no entries yet." | Populated D `2072:5584`, M `5802:8655`; empty D `8025:243967`, M `8025:244110` |
| 2. Closed tab | The two "Closed (after the deadline)" frames carried copy the code never renders ("UPLOAD WINDOW CLOSED … scores 0 …", "This portal is closed."). Corrected to the `FinalWeekPanel` closed panel: "WEEK 4 FINAL · FINALISTS ONLY", "Only the finalists can upload to the Contest tab during the Week 4 upload window (days 22 to 24).", "This portal is open to finalists only." (shown to everyone, finalists included). The "Closed (not a finalist)" frames already matched. | D `6660:33353`, M `6660:35737` |
| 3. Unfilled podium places | The code draws no empty-place placeholder: an unfilled place has no row. Contest page, one place: one result row; none: "Week 1 had no winners." Leaderboard, one place: one table row; none: the existing inline notice plus the "Week 1 is decided. Week 2 opens at 08:00 on day 8." banner. Named like their neighbours. | Between Weeks one place D `8025:244155`, M `8025:244245`; none D `8025:244200`, M `8025:244301`; Leaderboard one place D `8025:244575`, M `8025:244925`; none D `8025:244767`, M `8025:245017` |
| 4. Admin banners | Two new frames cloned from `6644:22559` (Overview — Running), desktop only, banner cloned from the existing alert callout `7437:70021`. Frame and shell instance extended by 64px for the banner. Existing admin frames not edited. | Next month `8025:246514`, sweep `8025:246898` |
| 5. Align the rest | Entry validation error: the composer shows the server message as `Your post was published, but <message>`; drawn with "only a video can be entered in the Contest." Mobile cloned from `5818:8997`; desktop cloned from `6171:14797` and switched to Contest mode (no desktop weekly Contest-mode frame existed). Self-view: no visual change. Voting list: unchanged. | D `8025:245829`, M `8025:245765` |

## 2. Backups

Four frames `ARCHIVED — <name> (before CH-F22)` at y 719738, x from 6000, 80px gaps, below the CH-F20 backups: `8025:242713` (2072:5584), `8025:242775` (5802:8655), `8025:242826` (6660:33353), `8025:243369` (6660:35737). New frames sit below them, at least 80px apart, no overlaps (checked).

Hidden, not deleted, on `2072:5584`: all 42 legacy top-level layers (heading, card carousel pieces, ranking table, soccer-ball art, navbar), ids `2128:1141` to `2841:6063`. On `5802:8655`: `5802:8656` (navbar) and `5802:8677` (Content).

## 3. Could not be matched, or flagged

- **No club on the Entries rows.** The brief asked for clubs; `ContestEntriesSection.tsx` shows thumbnail, public name and caption only (the entry view has no club field). Drawn as coded. Adding a club is a server change.
- **Thumbnails** are drawn as the neutral green-tint square the CSS uses behind the first frame; no image was invented.
- **Wording that reads oddly when closed.** The closed panel says "Only the finalists can upload … (days 22 to 24)" from day 25 on, to everyone. Drawn as shipped; worth a copy review.
- **Leaderboard with no winners at all** reuses "The first weekly round is running now…" even after week 1 closed. That is what `ContestBoard.tsx` renders; flagged, not changed.
- **No empty-place treatment exists** (no "vacant" row, no points note). The Contest page "Weekly winners so far" section is not rendered when there are none, so no frame is drawn for it.
- **Stale notes left alone** (outside scope): `6664:27244` and `6664:27266` still say what the closed-after-deadline frame shows is "not specified".
- Older `Contest — Weekly Results (Top 3)` frames (`5528:7260`, `5545:7394`) are not what the shipped page renders; untouched.
- Legal or safeguarding wording: the Entries list shows a public name, caption and first video frame to every logged-in user, and entrants can be minors. Flag for the safeguarding review. No `[COPY PENDING …]` tag found or drawn.
- Invented names only (Tunde Okafor, Maya Ellison, Jonas Berg, Priya Nair). Not browser-checked or checked on a real device.

## 4. Checks

Text under 12px on touched and new frames: 0. Overlaps: none. Screenshots viewed: populated Entries (D), Between Weeks no winners (D), Leaderboard one place (D), entry error (M), admin next-month banner (D), corrected closed tab (M).

| Check | Before | After |
|---|---|---|
| Admin, first 2028 ids without `7230:71662`, `h = (h*33) ^ c`, seed 5381 | 241387497 | 241387497 |
| Sports Hub, FNV-1a over first 2057 ids joined by "," | 06d6918e | 06d6918e |
| Originals, FNV-1a over first 3119 ids joined by "," | aa78acaa | aa78acaa |

Top-level count 4287 before, 4305 after (4 backups, 14 new frames). Two scripts failed and rolled back cleanly (nothing left behind).
