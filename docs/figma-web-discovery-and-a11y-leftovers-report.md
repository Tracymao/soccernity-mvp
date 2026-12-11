# Web discovery and accessibility leftovers: Figma pass A19-D (Decision Log #899, register Section 440)

Branch `figma/web-discovery-and-a11y-leftovers`. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only; no product code.

**This pass is incomplete. Read this paragraph first.** The Figma MCP tool-call limit for the seat was reached part-way through the legal / Blog / Article family (the last write call, which would have fixed the removed-post notice, was refused and applied nothing). Finished completely: Notifications (loading, no unread, Username Review outcomes), Clubs browse and fan page, the Which Club Do I Represent frames that Dev shows, and the Club Picker loaded and load-error states. **Not reached: the whole A16-I family (Accessibility both off / Reduce motion, the five Roles dialog states, Opt-out Done, the three Bants no-rail frames, Community narrow, the six Create article image states) and the legal / Blog / Article / hero-related / removed-content family beyond a desktop look at four frames.** The "after" standing check, the text-size / outside-frame / overlap script and the premium rail script were **not run** (no calls left). Target `not reached 0` was missed.

States in scope 52; opened both 12; measured 0; rule only 14; not reached 25; no screenshot (not built) 1; frames changed 41; frames drawn 0 (two inline controls added to existing frames); layers archived 11 (in 10 hidden `ARCHIVED A19-D` frames).

Which side: Dev screenshots from `main` at `42e0c30` (Merge of PR 1266, Decision Log #896, register 436, `docs/screens/web-states-sweep-3/`, INDEX.md read first). The earlier folders `web-pages-sweep-public` / `web-pages-sweep-account` were not opened.

## Standing check

| | Before | After |
| --- | --- | --- |
| Hash (without `7230:71662`, first 2027 ids, djb2-xor) | 3527024778 | **not taken** (tool limit). Nothing I did reorders, adds or removes top-level frames; I made one temporary top-level frame and deleted it in the same session |
| Queue content `5794:8710` | 1100 x 620 | not re-read |
| Top-level count | 4431 | 4447 when last read mid-session (+16 that I did not draw: other sessions) |
| Text <12px / outside frame / overlap script | not run | not run |

## Ledger

`how checked` uses only: opened both, measured, rule only, not reached. "Desktop / mobile" are the Figma ids.

| State | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
| --- | --- | --- | --- | --- |
| Notifications, loading | `notifications-loading` / yes | `7966:203256` / `7966:203638` | opened both | changed (below) |
| Notifications, no unread | `notifications-no-unread` / yes | `7966:203932` / `7966:204313` | opened both | changed |
| Notification Username Review outcomes | `notifications-username-review-declined` (desktop), `-reinstated` (mobile) | `6956:46618` / `6956:47034` | opened both | changed; desktop not re-opened after the last two small edits (title font, button y) |
| Clubs, loading | `clubs-loading` | `7966:213413` / `7966:214846` | opened both | desktop no change; mobile navbar width |
| Clubs, error | `clubs-error` | `7966:213541` / `7966:214909` | opened both | changed |
| Clubs, filter empty | `clubs-filter-empty` | `7966:213796` / `7966:215034` | opened both | typed text only |
| Fan page, not found | `club-fan-page-not-found` | `7966:213922` / `7966:215095` | opened both | changed |
| Fan page, error | `club-fan-page-error` | `7966:214184` / `7966:215225` | opened both | no change (mobile navbar width) |
| Which Club, selector | `which-club-do-i-represent` | `5570:7813` / `5570:7887` | opened both | desktop no change; mobile top bar was stale, replaced (mobile re-opened only on the none-joined sibling) |
| Which Club, none joined | `which-club-do-i-represent-none-joined` | `7763:156883` / `7763:158146` | opened both | mobile top bar replaced; matches |
| Which Club, changed selection, saving, saved, save failed, load failed | **none in INDEX; the code has all five** (`ClubRepresentationPage.tsx`: Saving…, Saved. You now represent …, Couldn't save …, Couldn't load your clubs.) | `7763:155621`, `7769:158003`, `7763:156039`, `7763:156458`, `7763:157269` / `7763:157697`, `7769:158202`, `7763:157844`, `7763:157992`, `7763:158261` | rule only | mobile top bar replaced; desktop untouched. **Dev gap: a state the code has but INDEX does not show; this is a failure of the Dev half, not of these frames** |
| Club Picker, loaded list | `club-picker-signup` | `5146:6635` / `5645:8023` | opened both | card rule changed after the desktop look (not re-opened) |
| Club Picker, load error | `club-picker-signup-error` | `7699:146955` / `7699:147024` | opened both | "Try again" drawn |
| Club Picker, initial loading (spinner) | `club-picker-signup-loading` | **no frame** | not reached | code only, not drawn |
| Club Picker: joined, join failed, no match, load more loading, no clubs yet, search focused, verify email, joining, confirmation | none in INDEX (the code has the join and search states in `ClubPickerStep.tsx`) | `5146:6648`, `5146:6661`, `5146:6674`, `5146:6687`, `5784:8818`, `7699:146826`, `7699:147086`, `7699:147217`, `7699:147342` / `5645:8082`, `5645:8141`, `5646:8023`, `5646:8044`, `5784:8848`, `7699:146894`, `7699:147155`, `7699:147283`, `7699:147411` | rule only | card, logo and placeholder rules only. Same Dev gap as above |
| Club Picker on the profile | `club-picker-profile-picker`: NOT CAPTURED (route does not exist) | none | no screenshot (not built) | nothing to archive: no frame exists |
| Terms | `terms-signed-in` | `6114:14222` / `6116:14627` | not reached | desktop top of page opened (see Not matched); mobile not opened |
| Privacy | `privacy-signed-in` | `6114:14471` / `6116:14734` | not reached | not opened |
| Blog results | `blog-results-signed-in` | `5953:10771` / `5956:10960` | not reached | desktop opened: **differs, not fixed** (below) |
| Article | `article-signed-in` | `5997:10905` / `6000:11346` | not reached | not opened |
| Blog hero / Related "With image" | `blog-hero-with-image`, `article-hero-and-related-with-image` | `7478:83183`, `7478:83202` | not reached | not opened |
| Removed post notice | `removed-post-notice` | `7035:59699` / `7035:59686` | not reached | desktop opened, differences found, fix refused by the tool limit |
| Removed comment | `removed-comment` | `7035:59818` / `7035:59629` | not reached | desktop opened, differences found, not fixed |
| Accessibility both off | `settings-accessibility-both-off` (1280 only) | `6304:15181` | not reached | |
| Reduce motion on | `settings-accessibility-reduce-motion-on` (1280 only) | `8117:252676` / `8117:252868` | not reached | |
| Roles dialog Removing, Could not remove, Blocked own, Blocked last super admin, Done | `admin-deactivate-removing`, `-error`, `-blocked-own`, `-blocked-last-super-admin`, `-done` | `6991:56752`, `6991:56951`, `6991:57150`, `6991:57349`, `6991:57548` | not reached | 5 states |
| Opt-out Done | not located in INDEX by me | `8046:247415` / `8046:247535` | not reached | |
| Bants no rail | `bants-post-page`, `bants-room` (INDEX: the post page has no side rails) | `2256:11081`, `5651:8253`, `5803:8876` | not reached | not decided whether the code ever renders a no-rail Bants list; INDEX says the post page does |
| Community narrow | `community-narrow-820` (820 only) | `8094:255026` | not reached | |
| Create article Images with rows / without rows | `admin-article-images-three-placed`, `-uploading`, `-no-rows` | `8042:248074`, `8042:248462` / `8042:247357`, `8042:247715`, `8042:248896`, `8042:249275` | not reached | 6 states |

Notification Centre frames found by script (names containing "Notification Centre", visible, not archived), all 14: feed `5640:7815` / `5643:8003`; empty `5642:7898` / `5642:7997`; error `7966:202584` / `7966:202964`; loading `7966:203256` / `7966:203638`; no unread `7966:203932` / `7966:204313`; Username Review outcomes `6956:46618` / `6956:47034`; Grassroots roster rows `7589:123370` / `7589:123544`. The brief's 12 are the first six pairs; the roster rows frames belong to Grassroots and were not touched. Feed, empty and error belong to A16-E and are outside my list: I changed them once by mistake (disabled button) and **reverted** the four of them in the same session.

## Frames restyled (id: old to new)

Notifications
- `7966:203263`, `7966:203644`, `7966:203939`, `7966:204319`: disabled "Mark all as read" button opacity 0.5 to 1, tint 14% to 16% (the code's disabled state is a navy tint with full-strength navy text).
- `7966:203256`, `7966:203638`, `7966:203932`, `7966:204313`: title line height 40 to 41.6, subtitle 19 to 24 (code: 1.3 and 1.5), page gap 24 to 20. Mobile title 24 to 32 and subtitle 14 to 16 (the code does not shrink type on a phone), tab gap 24 to 28, mark-all gap fixed.
- `7966:203263`, `7966:203939`, `6956:46625`: desktop button y 20 to 0 (top aligned with the title, as the code's flex-start).
- `6956:46618` desktop outcomes: page fill off-white `#f4f5fb` to white; title 34 to 32 and Inter to Montserrat 600; subtitle "…results and Contest updates." to "…results, Contest wins and competitions."; button 150 x 42 radius 6 to 150 x 46 radius 8, white with the feed's border; Unread badge 15 to 2; row text "…approved. @adab is back on your account. [COPY PENDING LEGAL REVIEW]" to "Your username review was approved. Your username is back on your account." and "…decided. The username stays removed. [COPY PENDING LEGAL REVIEW]" to "Your username review was decided. The username stays removed." (subject bold, rest regular, 16/22; **the code renders no legal tag here, so it is gone from the frame**); times "Just now" / "2 hours ago" to "8 Dec, 17:29" / "8 Dec, 16:44" (the code's format); row 88 to 78 high; frame height 597 to 542.
- `6956:47034` mobile outcomes: same copy and page fill changes; header rebuilt as the title block (button below the subtitle, as the code) instead of "Mark all as read" text in the tab row; the old text and spacer are archived; side padding 20 to 32; rows 350 to 326 wide with 44 avatars and 10 dots; "NEW" 11 to 12px (no text under 12).

Clubs
- `7966:213541` and `7966:214909`: "Try again" 110 x 48 with navy-60% border and 20px padding to 82 x 50, 1px light border, 6px padding (code: `.clubs-load-more`, height 50, default button padding); gap to the message 12 to 4. Mobile: message stays on one line and the button wraps below, as Dev.
- `7966:213796`, `7966:215034`: typed filter text "Riverside" to "zzzz" (the Dev fixture).
- `7966:213922`, `7966:215095`: "Back to all clubs" from bold navy with a green 2px rule to a plain underlined link in the message colour; mobile message on one line. Green rules archived.
- `7966:214846`, `7966:214909`, `7966:215034`, `7966:215095`, `7966:215225`: navbar instance 428 to 390 wide (it overflowed the 390 frame and clipped the avatar).

Which Club Do I Represent
- `5570:7887`, `7763:157697`, `7763:157844`, `7763:157992`, `7763:158146`, `7763:158261`, `7769:158202`: the stale "Settings Top Bar — Mobile" (green blob and wordmark, no icons or avatar) replaced by the current mobile navbar; old bar archived.

Club Picker
- All 64 cards in 16 frames: info gap 2 to 3, card padding 16 to 17 so the card is 106 tall as in the code (`.club-picker__item`: 16 + 72 + 16 + 2 border). Texts were already 16/24 and 14/21.
- `7699:146955`, `7699:147024`: the inline "Try again" button the code renders next to the load-error message (81 x 48, 1px field border, radius 8, Inter 600 15), the red bar now 48 tall.
- Mobile picker frames (11): logo x 40 to 16; search placeholder `#000000` to the desktop placeholder colour in nine of them.

## Archived layers and frames

Ten hidden frames named `ARCHIVED A19-D …`, each placed at y + height + 400 inside its frame: old mobile Settings top bar (7, one in each Which Club mobile frame above); old mobile outcome header (Mark all text `6956:47049` and spacer `6956:47048`, in `6956:47034`); green link rule (two, in `7966:213922` and `7966:215095`). No whole frame archived.

## Older-name pairs resolved
None this pass.

## Figma only
- `6956:46618` / `6956:47034`: the `[COPY PENDING LEGAL REVIEW]` tag on the outcome rows (the code has no tag there). Removed from the text, not archived as a layer (text edit).
- Removed-post notice `7035:59699` / `7035:59686`: tag on "Soccernity removed this post." The code's `removedContent.ts` tags only M1 to M3. **Not yet removed** (tool limit).

## Code only (not drawn)
- Club picker initial loading spinner (`club-picker-signup-loading`).
- Blog results: the three-card grid under each featured article and the second category section (Grassroots) that `blog-results-signed-in` shows; the chips in Dev are All / Grassroots / Fitness (fixture). `5953:10771` draws only one featured card.
- Interaction shots (`focus-`, `hover-`, `forced-`, `progress-`) by name only.

## Copy fixes
Listed under the outcome frames above (3 strings, 2 timestamps); filter text "Riverside" to "zzzz".

## Dev screenshots opened and compared (name)
`notifications-loading` (1280, 390), `notifications-feed` (1280, for the style reference), `notifications-no-unread` (1280, 390), `notifications-username-review-declined` (1280), `notifications-username-review-reinstated` (390), `clubs-loading` (1280, 390), `clubs-error` (1280, 390), `clubs-filter-empty` (1280, 390), `club-fan-page-not-found` (1280, 390), `club-fan-page-error` (1280, 390), `which-club-do-i-represent` (1280, 390), `which-club-do-i-represent-none-joined` (1280, 390), `club-picker-signup` (1280, 390), `club-picker-signup-error` (1280, 390), `terms-signed-in` (1280, top 700 px and pixel runs), `blog-results-signed-in` (1280), `removed-post-notice` (1280), `removed-comment` (1280). Figma frames were opened beside each.

## Not matched or not checked
1. Everything marked `not reached` above: the whole A16-I family, Terms mobile, Privacy, Article, hero / related variants. Reason: the Figma tool-call limit.
2. **Standing check "after", text-size / outside-frame / overlap script and the premium rail script: not run.** The shipped navy selected rail rows were not scanned in my frames.
3. Blog results `5953:10771` differs from `blog-results-signed-in`: no card grid, no second section, different chips. Not fixed.
4. Removed post notice `7035:59699`: tag the code does not show; column 796 wide at x 322 where the code's is 780 wide at x 330; the mobile frame `7035:59686` still has the old 52px app bar and no navbar. A fix was written and refused by the tool limit; **nothing was applied**.
5. Removed comment `7035:59818`: different fixture and structure (header actions are "Follow" and "Report" in the code, "Post options" in Figma; the code lists the visible comment before the removed one; the removed row has no tag in Dev; comment actions are "Report" only). Not fixed.
6. Terms `6114:14222`: banner 132 high against about 130 in Dev; everything else at the top of the page matches by eye. Rest of the page not compared.
7. Shared navbar instance (`Navbar (instance: header 4 — logged in)` and the A16-E one) differs from the Dev header in every frame: Figma draws shadowed tiles for the icons and a photo avatar, the code draws flat icons on a green tint, initials "SO" and a 3px green line on top, and marks the active page (Clubs shows an underline). Not changed: it is one shared instance and I did not have budget to rework it.
8. Desktop `6956:46618` and mobile `7966:204313` were not re-opened after the last small edits; `5570:7887` and the picker desktop cards were not re-opened after the changes.
9. Picker rows: Dev fixture shows five clubs in a scrolling list with no "Load more"; Figma draws four and a Load more button. Treated as fixture, not code, not changed.
10. Dev gaps for the Decision Log: the INDEX has no shot for Which Club changed selection, saving, saved, save failed, load failed, nor for the picker's joined, join failed, no match, load-more, search focus, verify email, joining and confirmation states, nor the initial loading state's frame. The code renders them.
