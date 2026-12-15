# A31: Figma, archive Flagged Images, raise two text styles to 12px, fix three component sets, report

**All three jobs were reached. No live code screen matches any of the seven Flagged Images frames, so all seven were archived. Both text styles are now 12 / 16. Of the three component sets, two were raised to 12px and one (Calendar for scheduled task) was left untouched as Figma only.** The brief's whole-page target ("only the three documentation frames plus Figma only left") is **not** met as written: 199 frames already named `ARCHIVED …` and 98 `NOTE …` annotation text nodes still hold text under 12px. They belong to earlier rounds, are outside this prompt's named frames, and were not touched (details under "Whole-page scan").

Decision Log #933, register Section 474. Branch `figma/a31-flagged-archive-text-styles`. No code changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

- **Dev numbers seen on `main`** (fetched at the start): `main` was at `73c791b` (PR #1312, the default avatar). The highest Decision Log number was **#932** and the highest register section **473**, so #933 / Section 474 are the next free. Others may renumber.
- **Figma versions saved:** `A31 job 1`, `A31 job 2`, `A31 job 3`.
- **Standing check:** before and after, hash **3527024778**, top-level count **4516**, queue `5794:8710` **1100 x 620**. Checked at the start, after Job 1, and after Job 3 (twice). Nothing was drawn or reordered. One temporary clone was made for a screenshot and deleted in the same call (count stayed 4516).

## Ledger

`items 15 (7 archived frames, 2 styles, 3 sets, 3 instance-frame groups); opened both 3; measured 5; rule only 0; not reached 0; no screenshot 7`

| Item | Kind | How checked |
|---|---|---|
| `6647:24318` Admin, Flagged Images | archived frame | opened both (old frame next to new queue `6851:29675`, and the code page `MediaReviewQueuePage.tsx`) |
| `6647:24566`, `6647:24833`, `6647:25103`, `6647:25320` | archived frames | no screenshot (code searched, no such screen; I did not open each frame before hiding it, and a hidden frame renders blank) |
| `6650:25224`, `6650:25228` | archived notes | no screenshot (same) |
| `Community/Meta` | style | measured (read back 12 / 16, specimen screenshot opened) |
| `Community/Caption` | style | measured (same) |
| `2074:5914` Video Thumbnail Hover State | set | opened both (set, and `ContestEntriesSection.tsx`, `ContestVotingPage.tsx`, `VoteToggle.tsx`, `MatchCentreTabs.css`) |
| `6563:23341` Group 403 Room Row | set | opened both (set, and `BanterPage.tsx`, `api/banter.ts`, `BanterPage.css`; no Dev shot) |
| `2365:2033` Calendar for scheduled task | set | no screenshot (no code screen exists) |
| Video instance frame `8025:242713` (visible, 6 instances) | instance-frame group | measured |
| Video instance frame `2072:5584` (hidden, 6 instances) | instance-frame group | measured |
| Room Row instance frames (11 frames, 17 instances each) | instance-frame group | measured |

## Job 1: Flagged Images archived (7 top-level frames)

**Code check first (nothing live matches).** Searched `apps/admin/src`, `apps/web/src`, `packages/shared/src` and `services/api/src` for `Flagged images`, `flagged-images`, `/moderation/flagged` (case-insensitive, with and without the hyphen or space): **0 hits**. The admin screen that exists is **Media review**: `apps/admin/src/pages/media-review/MediaReviewQueuePage.tsx` (title "Media review", header comment "Figma pass Q admin frames 6851:29675 …") and `MediaReviewItemPage.tsx`, routes `moderation/media` and `moderation/media/:id` in `apps/admin/src/app/routes.tsx`. No live code screen still matches any of the seven, so the stop condition did not apply.

**Side by side:** the new Media review queue `6851:29675` replaces the old Flagged images queue `6647:24318`: same admin shell, but the new one covers pictures and videos with source, uploader, type, age, a 7-day statistics card and a Review action, where the old one listed three avatar and cover rows with inline Approve and Reject buttons.

| Id | Old name | New name | Old y | New y |
|---|---|---|---|---|
| `6647:24318` | Admin — Flagged Images | `ARCHIVED A31 — Admin — Flagged Images` | -11700 | -10116 |
| `6647:24566` | Admin — Flagged Images — Reject Dialog | `ARCHIVED A31 — Admin — Flagged Images — Reject Dialog` | -11700 | -10116 |
| `6647:24833` | Admin — Flagged Images — Reject Dialog — Validation | `ARCHIVED A31 — Admin — Flagged Images — Reject Dialog — Validation` | -11700 | -10116 |
| `6647:25103` | Admin — Flagged Images — Empty | `ARCHIVED A31 — Admin — Flagged Images — Empty` | -11700 | -10116 |
| `6647:25320` | Admin — Flagged Images — Load Error | `ARCHIVED A31 — Admin — Flagged Images — Load Error` | -11700 | -10116 |
| `6650:25224` | NOTE — Flagged images (B-012, #371) (W0 pass C) | `ARCHIVED A31 — NOTE — Flagged images (B-012, #371) (W0 pass C)` | -10492 | -9992 |
| `6650:25228` | NOTE — Flagged images — reject dialog (B-012) (W0 pass C) | `ARCHIVED A31 — NOTE — Flagged images — reject dialog (B-012) (W0 pass C)` | -10492 | -10013 |

Each is still a top-level frame with the same id (not wrapped, not grouped, not reordered), `visible = false`, moved to `y + height + 400`. The order of all 4516 top-level ids is identical before and after.

**What pointed at them** (visible text scanned over all 4516 top-level nodes for `Flagged images`, `6647:`, `B-012`; the Admin patterns frame `7230:71662` was included in this scan):
- `6650:25260` Admin — W0 Pass C — Design Notes, texts `6650:25263`, `6650:25267` ("Flagged images — no endpoint or model exists (Decision Log #371); columns inferred from the decision text."), `6650:25278` (Flagged images callout and reject dialog line). **This note says in words that the Flagged Images frames are on the page. Not edited; flagging it to you.**
- `B-012` mentions that are about other B-012 screens (held investigations, revoke username, user detail), not Flagged Images: `6637:21610`, `6637:21611`, `6637:21612`, `6650:25217`/`25218`, `6650:25221`/`25222`, `6650:25231`/`25232`, `6650:25235`/`25236`, `6650:25238`/`25239`, `6650:25241`/`25242`. Not edited.
- `6951:41187` (a note inside "NOTE — Under-16 flag 3") and `7230:71744` (inside the Admin patterns frame) mention `6647:25540`/`6649:…` and `6647:25789` (a different admin dialog frame, not one of the seven). Not edited, not related.
- The B-012 row in `docs/build-register.md` stays as it is. The earlier "Left as Figma only" item for Flagged Images (Section 472, A30-A) gets a forward pointer.

## Job 2: the two text styles

| Style | Id | Before | After |
|---|---|---|---|
| `Community/Meta` | `S:242aa030967e1373aabf37f8d14bb60cc6bc2316,` | Montserrat SemiBold 10, line height 12 px | Montserrat SemiBold **12**, line height **16 px** |
| `Community/Caption` | `S:4b40cd629bcf191a1f83a9f58ce7ac8597c00fd2,` | Montserrat Regular 8, line height 10 px | Montserrat Regular **12**, line height **16 px** |

Names, font family, weight, letter spacing and colour unchanged; no node detached. They were the only two of the file's 37 local text styles under 12px (confirmed).

**Every node that used either style (read before the change):** **811 nodes in 86 top-level frames. 2 visible with every ancestor visible, 809 hidden** (inside hidden `ARCHIVED …` layers).

| Group | Frames | Nodes | Visible |
|---|---|---|---|
| `6671:27364` Components, Admin and Shared (Pass F2): specimen texts `6671:27623` (Caption, was 8) and `6671:27625` (Meta, was 10) | 1 | 2 | **2** |
| Create a post family, 45 each: `2008:655`, `2009:5168`, `2496:4462`, `2565:3951`, `2009:2913`, `6171:14797`, `6171:16994`, `6660:28736`, `6660:31044`, `6660:33353` | 10 | 450 | 0 |
| Upload and report frames (1 to 2 each): `6847:29675`, `6847:29730`, `6847:29794`, `6847:29860`, `6847:29922`, `6847:29989`, `6847:30053`, `6847:30117`, `6847:30176`, `6847:30235`, `6848:29675`, `6848:29723`, `6848:29780`, `6848:29839`, `6848:29894`, `6848:29954`, `6848:30011`, `6848:30068`, `6848:30120`, `6848:30172`, `6849:29675`, `6849:29719`, `6849:29769`, `6849:29813`, `6849:29863`, `6849:29912`, `6849:29966`, `6849:30010`, `6849:30022`, `6849:30071`, `6849:30125`, `6849:30169`, `6850:29675`, `6850:29719`, `6850:29769`, `6850:29820`, `6850:29871`, `6850:29921`, `6850:29971`, `6850:30027`, `6850:30084`, `6850:30141`, `6858:30609`, `6858:30622`, `6858:30635`, `6858:30685`, `6858:30698`, `6858:30711`, `6862:30628`, `6862:30679` | 50 | 68 | 0 |
| Post card frames, 1 each: `7116:69268`, `7116:69318`, `7119:69271`, `7119:69321`, `7119:69378`, `7119:69439`, `7119:69503`, `7119:69560`, `7119:69617`, `7119:69677`, `7119:69734` | 11 | 11 | 0 |
| `ARCHIVED …` post card and report frames: `7814:170157`, `7814:170221`, `7814:170307`, `7814:170378`, `7814:170454`, `7814:170755`, `7814:170827`, `7814:170908` | 8 | 10 | 0 |
| Create Post, 45 each: `8025:242826`, `8025:245829` (not archived, "Contest Mode — Entry"), `8027:244081`, `8029:244535`, `8085:253344`, `8085:253887` | 6 | 270 | 0 |

(Group sums: 2 + 450 + 68 + 11 + 10 + 270 = 811 nodes in 1 + 10 + 50 + 11 + 8 + 6 = 86 frames, which equals the three scan ranges, 520 + 11 + 280. Of the 86 frames, 1 is visible with a visible node and 85 hold only hidden nodes.)

Because 809 of the 811 sit in hidden layers, the visible effect is limited to the specimen sheet. That matches your scan; the old "65 frames to recheck" estimate was wrong, as you said. **No other node was visible with every ancestor visible, so there was no other frame to check before and after.**

**The sheet `6671:27364`:** the specimen rows are in a vertical auto-layout column (`Specimen` `6671:27610`, gap 10), so they flowed: the Caption row is 338 x 16 (was 225 x 10), the Meta row 331 x 16 (was 276 x 12), the column 731 x 525 became 731 x 535, the sheet 3600 x 3812 became 3600 x 3822 (the Text styles section is the last one). Nothing clipped, no overlap (screenshot opened). **Texts edited in the sheet: 0.** No visible text in the sheet states the old sizes: the only size numbers in it are button, field and dialog paddings and 13/14 px cell sizes (`6671:27369`, `6671:27481`, `6671:27536`, `6671:27572`), which are unrelated to these two styles. The specimen rows say "Community/Caption — The quick brown fox, 0123456789" and name no size.

**The code's caption and meta sizes:** `packages/shared/src/tokens/foundations.css` lines 21 to 22: `--sn-text-caption-size: 12px; --sn-text-caption-line: 16px;`, used by 136 declarations in `apps/web/src`. **The code already uses 12 / 16 for the caption.** There is no separate "meta" token; the web uses the caption token with weights 400 or 500 (for example `RemovedPlaceholder.css`, `ReportContextStep.css`), whereas the Figma `Community/Meta` is SemiBold (600). Listed, not changed. `apps/web/src` and `apps/admin/src` have 0 `font-size` literals under 12px.

**Final style check:** visible nodes using either style under 12px: **0** (the two specimens read 12 / 16; the 809 hidden nodes follow the style and read 12 as well).

## Job 3: the three component sets

Reading used here: "the code has the matching screen" means the code has the screen the component sits on and a same-kind element there. For Room Row and Video hover the screen exists but shows different fields, so I treated them as matched with differences listed. **This is a judgment call.** If you read the test as "same fields", both move to Figma only; the before values are below so either change can be undone.

### 1. `2074:5914` Video Thumbnail Hover State: matched with differences, changed

Figma set: two variants (291 x 262 and 165 x 262), a contest entry card on navy: avatar, name, club line "Sportkings", age "3h", caption with hashtag, a Vote button and "68 Votes". Code compared: the shipped Contest Voting entry card (`ContestVotingPage.tsx`, `contest/VoteToggle.tsx`: name link, caption, "Vote" / "Voted", `pluralVotes` → "N Votes"), the Entries list (`ContestEntriesSection.tsx`: thumbnail, public name, caption, a hover that only tints the row) and the Sports Hub video card (`MatchCentreTabs.css`: a hover that shows a play icon).

- **Changed:** the one text in each variant that held the name and club (`2074:5826`, `2072:5785`): first line 11, second line 7, both now **12**; the box was a fixed 96 x 12 holding two lines, now hug-sized (84 x 30) and re-centred on the 27 px avatar (y 21 to 15.5, and 22 to 16.5). 2 nodes. No colour, fill or font change. The other texts (name 12, "3h", caption, Vote, count) were already 12.
- **Differences, listed not fixed:** the code shows **no club line** (`ContestEntriesSection.tsx` says in its header that the entry view has no club field) and **no age** on the entry cards; the hover on the code's cards does not reveal a Vote button; the Entries list shows no vote counts on purpose (spec 12); the voting card is light, not navy.
- **Instances (before):** 12 instances in 2 frames: `2072:5584` Contest — Entries so far — Desktop, 6, hidden (inside `Group 388`, hidden); `8025:242713` ARCHIVED — Contest - content entries and ranking page (before…), 6, **visible** (the frame is named ARCHIVED but still visible). **After:** all 12 instances read a 12px minimum; in the visible frame all 6 name texts sit inside their cards (checked by bounding box), no overlap; screenshot of the set and of instance `8025:242758` opened. Instances changed: 12; frames broken: 0.

### 2. `6563:23341` Group 403 — Room Row: matched with differences, changed

Figma set: two variants (Status = active / inactive), a list row: room name with a status dot, a date line, replies, views, "Created By:" and the creator. Code compared: the Bants room row in `BanterPage.tsx` (`banter-room`: monogram, `BanterStatusDot`, name, "scope · N members", Join, Report), `api/banter.ts` (`BanterRoom` has `createdBy`, `status`, `memberCount`), `BanterPage.css`.

- **Changed:** 10 texts (5 per variant: `2353:1599`, `2353:1601`, `2353:1604`, `2353:1602`, `2353:1603`; `6563:23326`, `6563:23330`, `6563:23331`, `6563:23334`, `6563:23335`), all Montserrat Regular **10 → 12**, set to hug their text. The row frames are auto-layout hug frames, so they grew: name column 32 to 35 high, right-hand columns 31 to 37, row `Frame 5760` 47 to 52 high, width unchanged at 771 (the date line widened 140 to 146; the other three columns got 0 to 9 px narrower because they now hug). No overlap between sibling texts (bounding-box check on both variants); the row was also checked in a temporary unclipped clone screenshot (deleted at once). The nominal variant size 667 x 32 was not changed (the real row content already overflowed it, 771 x 47, before this pass).
- **Differences, listed not fixed:** the code row has **no date line, no replies count, no views count and no "Created By"** (the API has no reply or view counts); it has a monogram, a member count and Join and Report, which the Figma row does not.
- **Instances (before):** 187 instances in 11 frames (17 each): `2256:6802`, `2459:5234`, `2459:7671`, `2459:10083`, `2459:12447`, `2448:2179`, `8124:253205`, `8124:255599`, `8161:256919`, `8161:259306`, `8161:261696`. **All are inside hidden "ARCHIVED — pre-premium layers" and none is visible with every ancestor visible.** The instances have no child layers in the API (0 children, 0 text nodes in all 11 frames), so nothing renders and nothing could break. Frames affected: 0 visible.

### 3. `2365:2033` Calendar for scheduled task: Figma only (open: is this a feature?), left untouched

- **Code:** `apps/web/src/pages/GrassrootsScheduleFixturePage.tsx` says in a comment: "The Figma reuses the shared 'Calendar for scheduled task' component (date-only), but that component has no React equivalent in this app — native `<input type="date">` + `<input type="time">` are the honest equivalent". `PostComposer.tsx` has no scheduling at all. The only date controls in `apps/web/src` are native inputs (`DateControls.tsx`, `BanterFilterForm.tsx`, the fixture page). No custom calendar or time-wheel exists.
- **Figma:** 3 variants (calendar 1, calendar 2, calendar 2 mobile), 28 visible small texts, all the weekday labels (10px). They are Montserrat text shown as SUN to SAT by case setting, and the brief's rule says to leave uppercase labels alone. I did not touch it, so that conflict did not need resolving.
- **Instances (not changed, for the record):** 26 instances in 26 frames (one each). 8 are visible with every ancestor visible, all inside top-level frames named `ARCHIVED — Grassroots — … Schedule Fixture …` that are themselves still visible (`7590:123594`, `7590:123661`, `7590:124154`, `7590:124213`, `7607:134399`, `7607:134466`, `7607:134525`, `7607:134578`). The rest are in hidden layers. This set remains visible with 28 texts under 12px.
- Not archived, not guessed.

**Figma only (open: is this a feature?) list for this prompt:** `2365:2033`. Nothing else was added.

## Standing check and whole-page scan

- **Standing check:** hash 3527024778 before and after; count 4516; queue 1100 x 620.
- **Whole-page scan** (all 4516 top-level nodes, chunks of 400, visible with every ancestor visible, mixed runs read with `getStyledTextSegments`, per-frame try/catch): **0 frames errored.** (Two earlier wider calls returned an "unsupported type" and a "null" error from the tool before any result; each was rerun in smaller ranges with no error. Hidden top-level nodes skipped: 212.)

| Bucket | Frames | Nodes under 12px | Notes |
|---|---|---|---|
| Other frames | **4** | 48 | `2365:2033` Calendar (28, Figma only), and the three documentation frames `6278:16383` (1), `6459:18580` (12), `6962:45997` (7). These are exactly the brief's expected leftovers. |
| `ARCHIVED …` frames | 199 | 4553 | Named `ARCHIVED` by earlier rounds (CH-F4, CH-F5, CH-F6 and similar), still visible, moved aside. **Not touched, not in this prompt.** |
| `NOTE …` annotation text nodes (top level) | 98 | 98 | The 93 `NOTE —` nodes and the 5 `Create Post overlay context` nodes A30-A already listed. **Not touched.** |

So the brief's target (only the three documentation frames plus Figma only) is met for every frame that is not already named `ARCHIVED` and is not a `NOTE` annotation. The 297 archived or annotation nodes are the open item; they were outside the named frames. A30-A's older list of other frames (`Contact Us`, `Which Club`, `6647:24060`, Room Row, Video hover) no longer appears in the "Other frames" bucket: Room Row and Video hover are fixed here; the `Contact Us` frames now appear among the `ARCHIVED` ones; `6647:24060` ("Admin — Held Investigations — Load Error") is visible and has no small text left; I did not trace the `Which Club` frames one by one.
- Frames I created or changed that now show 0 small text: the two changed sets, the sheet `6671:27364`, and the seven archived frames (hidden).

## String check

- **Job 2 sheet edits:** 0 edits, so 0 strings.
- **Job 3 sets (visible strings of 12 or more characters, ’ and ' normalised, templates as wildcards):** 5 strings: "Amet minim mollit non deserunt ullamco est sit aliqua dolor do amet sint. #contesthashtag", "English Premier League Room", "20:00 29th January 2023", "1.2k Replies", "ArsenalChief". **5 do not match the code:** 3 are sample data the API would fill (the caption with hashtag, the room name, the creator name); 2 are a format or field the code does not show ("20:00 29th January 2023" date line and "1.2k Replies"; the code row has neither). Shorter strings that do match: "68 Votes" against the `${count} Votes` template in `pluralVotes`, "Vote". The Calendar set has no string of 12 or more characters.

## Not matched or not checked

1. **Six of the seven archived frames were not opened before they were hidden** (the reject dialog, validation, empty and load-error screens, and the two notes). The decision rests on the code search and the queue frame pair. A hidden frame renders blank, so I could not open them afterwards. The new frames `6852:30985` / `6852:31327` (reject dialogs) exist and were not compared line by line.
2. **Room Row and Video hover are judgment calls** (see Job 3). Room Row has no instance that is visible, so changing it moves nothing on screen; the row's nominal 667 x 32 size does not match its content and was left as it was.
3. **The 297 visible `ARCHIVED` frames and `NOTE` nodes still hold text under 12px** (above). Whether another round owns them is open.
4. **No Dev screenshot** was opened for the Bants room row or the contest entry cards; the code was read instead.
5. **Instance spot checks:** Room Row instances could not be checked for text because they have no child layers in the API. Calendar instances were listed only.
6. **The Decision Log table in the Build Plan (docx)** is not edited here, matching #860 onward; the register section is the record.
