# FG1: Figma follow-ups from FX13, and the six frames that had never been inspected

Date 2026-12-27. Register Section 526. Branch `figma/fg1-prelaunch-followups` from `main` at `d443978bd47aebe0f45eb9bfd4806d010a1d6eae`. Pull request into `main`, not merged. Figma and docs only: no application code and no spec. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. The shipped code is the source of truth.

**Result.** All six FX13 items are drawn. All six frames of launch gate step 6.11 (b) have been inspected: four needed changes or had successors that match, one was archived. Items for the founder are at the end.

"How checked": **opened both** = the frame screenshot was opened next to the code that renders the state. **measured** = read or checked by script. **rule only** = not used. **not reached** = not used.

## Part 1: the FX13 items

| Frames | State | What changed | How checked |
|---|---|---|---|
| 33 Suggested cards (98 rows), in `1306:354`, `2496:4462`, `2565:3951`, `7761:157320`, `8094:252327`, `8125:253905`, `8125:254213`, `8288:262603`, `2256:6802`, `2459:5234`, `2459:7671`, `2459:10083`, `2459:12447`, `2256:8925`, `2355:2137`, `2448:2179`, `5650:8074`, `5650:8161`, `5650:8221`, `5650:8314`, `5651:8166`, `5651:8207`, `5803:8917`, `5980:10881`, `7761:163326`, `7761:165617`, `8161:256919`, `8161:259306`, `8161:261696`, `8161:264086`, `8161:264517`, `8161:264951`, `8094:255026` | Suggested people (Search and Community rails) | Every row shows a username (no "Soccernity member"). The initials avatars are the default silhouette (Decision Log #932); the initials are kept in a hidden `ARCHIVED` layer in each card. `8094:255234` already had usernames | measured (all 33); opened both (two cards) |
| `6939:39109` (row `8554:294826`) | Admin Activity log | No frame drew the "Emergency contact shown" row. Added it, with a made-up player id and reason | opened both |
| `5794:8635`, `6947:40930` | Admin Moderation Queue, Open Reports | Appeals paragraph removed from this tab (kept in a hidden `ARCHIVED` layer). The callout now holds the code's four paragraphs, including "Warn User and Dismiss Report record the decision and change nothing on the reported account or content." | opened both (`5794:8635`); measured (`6947:40930`) |
| `8554:294576` (new) | Admin Moderation Queue, Appeals tab | No frame drew this tab. Added: the appeals paragraph word for word, three rows, the ids-only note. The report-decision paragraphs are not on it | opened both |
| `8554:294833`, `8554:295042`, `8554:295251`, `8554:295371` (new) | Own Followers and Following lists, desktop and mobile | No frame drew the list itself. Added four: underlined names, divider rows, "Close" button | opened both (Followers desktop and mobile); measured (Following) |

Sweep of every visible text on page `0:1` for the old wording of items 2 to 5: none left.

## Part 2: the six frames

| Frame | State | What changed | How checked |
|---|---|---|---|
| `5802:9183` | Contest between weeks, desktop | "How Contest works" paragraph set to the code's wording. Added "Weekly winners so far" with the three rows (the code shows it whenever there are weekly winners). Button text colour bound to the on-navy variable | opened both |
| `5815:8948` | Contest between weeks, mobile | Same three changes | opened both |
| `5542:7344`, `5542:7695` | Leaderboard empty state (filtered) | **Not changed.** Already hidden and named `ARCHIVED` by the leaderboard region pass. Their successors `7510:106377`, `7510:106560`, `7535:105608`, `7535:105971`, `7535:106334`, `7535:108215`, `7535:108440`, `7535:108665` were compared with `LeaderboardPage.tsx`: copy, order, button, type sizes and colour variables match | opened both (`7510:106560`, `7535:106334`); measured (all eight) |
| `5803:8917` | Bants no results, mobile | Profile card initials replaced by the default silhouette. "Updated 14:32" added under the titles of the Trending News, Fixtures and Suggested cards (the code shows it after a load) | opened both |
| `2896:4837` | Search, trending topics only | **Archived** (renamed `ARCHIVED — Trending topics only (no such state in code, FG1)` and hidden). `SearchTrendingPage.tsx` has no such state: the page is idle, loading, error, no results, or results, with the trending list in the right column. Superseded by `2876:4628` | opened both |

Prototype links into `2896:4837`: it is not a flow starting point; a scan of 170 of the top-level frames found no link into it. The full scan was too heavy for the plugin and was **not completed**.

**One change beyond the six.** The old "How Contest works" paragraph ("nine weekly winners across the month") was drawn in 30 Contest frames. All 30 now carry the code's wording (text only, ids kept, measured): `2072:5584`, `2155:1062`, `5801:8635`, `5802:8655`, `5802:9183`, `5815:8948`, `6241:14657`, `6241:14677`, `6716:27347`, `6716:27491`, `8025:243967`, `8025:244110`, `8025:244155`, `8025:244200`, `8025:244245`, `8025:244301`, `8085:251924`, `8085:251953`, `8085:251982`, `8085:252022`, `8116:252542`, `8116:252576`, `8129:253683`, `8129:253722`, `8129:253772`, `8129:253812`, `8129:254085`, `8129:254122`, `8129:254170`, `8129:254211`.

## Standing check, page `0:1`

| Check | Before | After |
|---|---|---|
| Top-level nodes | 5146 | 5151 |
| Hash (FNV-1a) of the first 5146 top-level ids, in order | `5ffd562d` | `5ffd562d` |
| Added at the end | - | `8554:294576`, `8554:294833`, `8554:295042`, `8554:295251`, `8554:295371` |

Descendant counts per top-level node were compared in blocks of 100. The blocks that changed are the ones holding edited frames; the rest match exactly. The one decrease comes from hiding `2896:4837`: the count skips hidden instance content (2390 nodes with it, 2281 without).

On the edited admin, follow-list, between-weeks and Bants frames: no visible text under 12px, none outside its frame, no overlapping text (measured, navbar excluded). Existing variables only; light mode only.

## For the founder

Nothing here was changed. None of it comes from FX13.

1. **Admin Report Detail frames** still say "Once actioned, both the reporter and the reported user are notified of the outcome." The shipped `ReportDetailPage.tsx` says who is told in more detail (for example `5796:8635`, `6947:41119`, `6947:41276`).
2. **Other between-weeks frames** that list winners (`8025:244155`, `8025:244245`, `8129:253772`, `8129:253812`) do not draw "Weekly winners so far", which the code shows below the result.
3. **"Updated 14:32" under rail card titles** is drawn on only a few frames; the code shows it on every rail card after a load.
4. **Initials avatars** remain elsewhere in the file; the app shows the default silhouette.
5. **Past contest frames** show full names; the app shows usernames.
6. **Product question, `/search`:** the filter chips change their highlight but not the results. No change was made to code or frames.
7. **Follower and following lists** exist only on your own profile (already noted by FX13).
