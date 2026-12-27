# FG1: Figma follow-ups from FX13, and the six frames that had never been inspected

Date 2026-12-27. Register Section 526. Branch `figma/fg1-prelaunch-followups` from `main` at `d443978bd47aebe0f45eb9bfd4806d010a1d6eae`. Pull request into `main` (#1425), not merged. The first round was Figma and docs only. The second round, after the founder's answers, also changes application code for the `/search` filter tabs (no spec change). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. The shipped code is the source of truth.

**Result.** All six FX13 items are drawn. All six frames of launch gate step 6.11 (b) have been inspected: four needed changes or had successors that match, one was archived. The founder then answered the open items; that work is under "Second round" below.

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

## Second round: the founder's answers (2026-12-27)

The first round listed differences it had not changed. The founder's instruction: make the search filters filter, and bring the Figma differences up to date, on the same pull request.

### 1. `/search` filter tabs (application code, Decision Log #996)

| Tab | What it shows |
|---|---|
| For you | The plain search: people, clubs and posts. It is not personalised. |
| Trending | With nothing typed, the trending topics (choosing one searches it). With a search, recent matching posts ranked by likes plus comments. |
| News | Articles, filtered by the search. |
| Sport (desktop only, as before) | Matching clubs and today's fixtures filtered by team or competition, with a link to Sports Hub. |

API: `GET /search?scope=posts&sort=trending` and `GET /articles?q=`; the article search is limited per address. Details in `apps/web/src/pages/search/README.md` and the API `search` and `blog` READMEs.

Checks: API type check, lint, build and tests (11,688 passed, 8 skipped); web type check, lint, build and tests (5,269 passed, 28 skipped); the trending order and the article search tried against a real database and browser, desktop and mobile.

The other three tab states are now drawn (section 4).

### 2. Admin Report Detail

21 frames now read as `ReportDetailPage.tsx` does: the remove/record sentence, the "who is told" line for that kind of target, and the optional reason field.

Frames: `5796:8635`, `6672:27278`, `6672:27349`, `6672:27420`, `6672:28898`, `6870:30620`, `6947:41119`, `6947:41276`, `7011:57551`, `7011:57728`, `7027:59180`, `7027:59472`, `7041:60951`, `7041:61123`, `7041:61295`, `7041:61467`, `7041:61631`, `7041:61798`, `7041:61965`, `7042:61845`, `7045:62777`. Checked: opened both (`7041:61631`, `7042:61845`); measured (all 21).

The frames grew by about 200px, so these moved (ids unchanged): `7041:61295` and its label to x 6560; `7041:61631` and its label to x 4920; `7045:62777` and its label to x 8200; `6870:30620` to x 8100, y 63400; the note `7027:59662` to y 306500.

### 3. The smaller differences

| Difference | What changed | How checked |
|---|---|---|
| Between-weeks frames without "Weekly winners so far" | Added to `8025:244155`, `8025:244245`, `8129:253772`, `8129:253812`. The forfeited and no-winner frames are week 1, so they have no earlier winners. | opened both (two); measured (all four) |
| "Updated 14:32" on rail cards | Added under 84 rail card titles (desktop, phone and the four Search panels). Error cards have none, as in the code. 12 old "Sample, not yet personalised" trends cards were replaced by the current card (old ones hidden as `ARCHIVED`). | opened both (a sample); measured |
| Initials avatars for people | About 1,800 circles now show the default silhouette (Decision Log #932), including the shared avatar and header components. The old initials rule frame `6962:45997` is archived. Club, room, team and news letters stay, as in the app. Admin frames were not touched (the decision is web app only). | opened both (a sample); rule only (the rest) |
| Full names on past contest frames | Usernames on `8030:245299`, `8030:245490`, `8030:245666`, `8030:245842`, `8030:245944`, `8030:246031`, `8085:252754`, `8085:252946`, `8085:253138`, `8085:253241`. | measured |

### Standing check after the second round

5151 top-level nodes; the hash of the first 5146 ids is still `5ffd562d`, followed by the same five frames. Hash of all 5151 ids: `b613eaba`. Descendant counts per top-level node were **not** compared block by block this time: the avatar change adds nodes to several hundred frames, and the plugin failed on the full count.

On the Report Detail, between-weeks and past contest frames: no visible text under 12px, none outside its frame, no overlap with another top-level node (measured).

## Third round: search tab states and usernames (2026-12-27)

The founder's instruction: draw the three search states and change the remaining full names to usernames, on the same pull request.

### 4. Search tab states

| Frame | State |
|---|---|
| `8563:296580` | Trending, nothing typed (topics), desktop |
| `8563:299052` | Trending, searched (posts), desktop |
| `8563:301551` | News, desktop |
| `8563:304037` | Sport, desktop (the app has no Sport tab on phones) |
| `8564:297032` | Trending topics, mobile |
| `8564:297176` | Trending posts, mobile |
| `8564:297347` | News, mobile |

Drawn from `TrendingTab.tsx`, `NewsTab.tsx`, `SportTab.tsx` and `PostRow.tsx`, with made-up sample content. The three placeholder "#" tags on the "Trends for you" card of `2876:4628` now read as tags. Checked: opened both (all seven); measured (paints bound to existing variables).

### 5. Full names to usernames

Where the web app shows another person's name it shows the username, so the sample data now does too: post and comment authors, message lists and headers, leaderboard and competition rows, rosters, follower and suggested lists, notification lines and the drawer and settings identity blocks. About 820 text layers changed, and also:

- 13 message delete dialogs used a first name; the app puts the whole username there.
- 6 competition podium rows used a first name.
- 110 sender lines in the report-a-message context step lost an "@" the app does not draw.
- The "@handle" line in the open navigation drawer is hidden as `ARCHIVED` (the app has none).

**Kept on purpose:** admin console screens (they show full names), email, guardian and consent screens, the Old frames, name fields you type into (Edit Profile, Contact Us, sign-up), the first-name line under your own profile name, words people typed, and footballers, teams and places.

Checked: measured (no changed line wraps, leaves its frame or runs into a neighbour; no admin screen with a changed username among the 30 candidates found); opened both (a sample of five frames).

### Standing check after the third round

5158 top-level nodes; the hash of the first 5146 ids is still `5ffd562d`. The twelve after them are the five from the first round and the seven search frames above. Hash of all 5158 ids: `8f96747b`. Per-node descendant counts were not compared block by block.

## For the founder

1. **Follower and following lists** exist only on your own profile (already noted by FX13).
