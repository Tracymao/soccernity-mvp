# Figma: Community and Posts, restyled to the shipped pages and the premium look

Branch `claude/hopeful-gauss-4ilhw4` (the brief named `figma/web-social-community`; the harness assigned this branch). Decision Log #705, build-register Section 282. Figma and docs only: no code, copy source, route, schema or colour change. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

## 0. Read this first

- **The Dev screenshots were not available while I worked.** `docs/screens/web-social-community/` was not on `main` at `124e1b2` (checked at the start and before the first commit). They arrived with the web social round (Sections 280 and 281, Decision Log #703 and #704) while this PR was open, and that round also changed the Community and Post code after I had read it. So the frames follow the code as it was at `124e1b2`, not the code now on `main`. After merging `main` I opened two AFTER screenshots, `post-default-after-1280.png` and `postpage-loaded-after-1280.png`, and compared them with the frames by eye only: the same structure (header with name, time, Follow and Report; text actions with a count; comment rows with a small avatar; a 48-tall comment field with a Reply button; the Trends aside on the left). I did not measure, and I did not re-screenshot `1620:20139` against it. The other 298 screenshots were not opened; no other frame is claimed to match a screenshot. A full compare against the new code is still to do.
- No whole frame was archived, and no frame was added at the top level. Every frame was restyled in place so ids stay. The replaced layers sit in hidden `ARCHIVED — … (before the web social round)` frames inside each frame, at y + height + 400 (positions reset at the end of the pass, 127 of 153 moved).
- A temporary library frame (`7733:147959`, the builder code kept as text in the file) was used during the pass and deleted at the end.

## 1. Standing check

| | Before | After |
|---|---|---|
| Hash of the first 2027 top-level ids (without `7230:71662`), djb2-xor | not carried across a context reset in the pass; not recorded | **1857274486** (equals the expected value) |
| Queue `5794:8710` | not carried, as above | **1100 × 620** |
| Top-level node count | **3036** | **3057** |

The +21 are not mine: I created no top-level frame (my helper frames were reparented or deleted, two orphan helper frames removed), and the last top-level frames in the file are Community Groups, Bants and Message Inbox frames from other passes. I did not prove it id by id.

Scripted audit over the 107 touched frames, after the fixes: **no visible text under 12 px, none outside its frame, no text overlapping another**. Excluded from the audit: the Navbar instance texts, hidden layers, anything under `ARCHIVED`, and overlap between an overlay (popover, menu, dialog, navigation drawer, which carries an effect style) and the page behind it, which is by design. The first run found 105 texts under 12 px (legacy rails in 13 desktop frames) and two video-duration chips at 10 px; the rails were replaced (section 5) and the chips set to Inter 600 12.

## 2. Frames restyled (107, ids kept)

- **Desktop full-page (14):** `949:73` (Post's comment section expanded), `1620:20139` (View post's page), `2008:655` (Create a post), `2009:5168` (with attachment), `2009:2913` (For Contest), `2496:4462` (feeds with pinned contest post), `2565:3951` (feeds with normal pinned post), `6171:14797`, `6171:16994`, `6660:28736`, `6660:31044`, `6660:33353` (Create Post — Desktop, 5 states), `6661:26929` (Final Week Showcase — Desktop), `6836:29397` (Final Entry — Desktop).
- **Mobile feeds (5):** `5701:8239`, `5703:8250`, `5818:9031`, `5956:12797`, `6661:29200`.
- **Mobile Create Post (8):** `5701:8328`, `5818:8962`, `5818:8997`, `5982:10905`, `5982:10932`, `6660:35662`, `6660:35699`, `6660:35737`.
- **Mobile post and profile (6):** `5779:8490` (Post View), `7035:59629` (Removed Comment), `5780:8581` (Search & Trending), `6709:26922`, `6709:27056` (pinned final entry, before and after the reveal; only the Feed block), `6836:29312` (Final Entry).
- **Composer upload states (34):** desktop `6847:29675`, `29730`, `29794`, `29860`, `29922`, `29989`, `30053`, `30117`, `30176`, `30235`, `30294`; mobile `6848:29675`, `29723`, `29780`, `29839`, `29894`, `29954`, `30011`, `30068`, `30120`, `30172`, `30224`; Final Week desktop `6850:29675`, `29719`, `29769`, `29820`, `29871`; Final Week mobile `6850:29921`, `29971`, `30027`, `30084`, `30141`; submitted `6862:30628`, `6862:30679`.
- **Author view of media under review and rejected (4):** `6849:29675`, `6849:29719`, `6849:29769`, `6849:29813`.
- **Media report menu, confirmation, limit, already reported (10):** `6849:29863`, `29912`, `29966`, `30022`, `30071`, `30125`; `6858:30658`, `6858:30671`, `6858:30734`, `6858:30747`.
- **Sensitive media (10):** `6983:49485`, `49621`, `49759`, `49895`, `50019`, `50150`, `50197`, `50246`, `50293`, `50328`.
- **Not available and removed (5):** `7015:58735`, `7015:58744`, `7035:59686`, `7035:59699`, `7035:59818`.
- **Post menus (11):** `7116:69268`, `7116:69318`, `7119:69271`, `7119:69321`, `7119:69378`, `7119:69439`, `7119:69503`, `7119:69560`, `7119:69617`, `7119:69677`, `7119:69734`.

There are no tablet frames (700 to 999 wide) in this family; none were drawn.

**Not touched, out of scope:** the Report form frames `6849:30010`, `6849:30169`, `6858:30609`, `6858:30622`, `6858:30635`, `6858:30685`, `6858:30698`, `6858:30711`; the notes frame `7117:69267`; five text nodes named "Create Post overlay context" (`5933:10771` to `5933:10773`, `5982:10959`, `5982:10960`), which are annotations, not frames. Bants, Messages, Community Groups, other Profile frames, Edit Profile, Saved, Notification Centre, Leaderboard, Settings, Live Commentary, every Admin frame: not touched.

## 3. What the standard is, and how it was applied

Controls 48, inline buttons 40, chips 32; radius 8 controls, 12 rows and menus, 16 composer, post card, aside and dialogs, 6 small inline items, full on pills and badges; control borders `color/border/field`, card and row borders `color/icon/inactive`; titles Montserrat 600, all else Inter; only type-scale sizes (12/16, 13/20, 14/22, 15/20, 16/24, 18/28, 20/28 and up); no shadow at rest, `elevation/menu` (0 4 16, the code's elevation 2) on menus, popovers and dialogs. All colours are bound to `Soccernity Theme` variables; no new hue or hex. Structure and text come from the code files `PostCard.tsx`, `PostComposer.tsx`, `OwnPostMenu.tsx`, `SensitiveMedia.tsx`, `PostMedia.tsx`, `MediaAttach.tsx`, `MediaUploadTray.tsx`, `FinalWeekPanel.tsx`, `PinnedEntry.tsx`, `ReportAction.tsx`, `PostPage.tsx`, `CommunityPage.tsx`, `SearchTrendingPage.tsx`, `components/removed/*` and their CSS.

Where the code CSS is below the brief's minimum the frame is drawn at 12: comment time 11, composer note 11, upload counter 11, duration chip 11, removed-placeholder tag 9. Dev CSS is unchanged (see section 8).

## 4. Older-name pairs

Both frames of each pair were restyled to the same standard; none was archived (never archive the only frame for a state, and I could not tell which of a pair the founder wants to keep). A merge is a founder call.

| Older name | Newer / sibling | Same state |
|---|---|---|
| `2008:655` Create a post | `6171:14797` Create Post — Desktop — Active Contest | composer open, active contest, Post tab |
| `2009:2913` Create a post - For Contest | no desktop twin with the Contest tab selected (nearest `6660:28736` is Final Week) | Contest tab |
| `2009:5168` Create a post with attachment | `6847:29922` Upload — 05 Approved (cropped to the composer) | one approved image attached |
| `2496:4462`, `2565:3951` feeds with a pinned post | mobile `5818:9031`, `5956:12797` | pinned feed (Figma only, see section 6) |
| `1620:20139` View post's page | `5779:8490` Post View — Mobile, `7035:59818` Removed Comment | post page with comments |
| `949:73` Post's comment section expanded | `5779:8490` Post View — Mobile | comments open under a post |
| `6660:31044`, `6660:33353` Final Week closed, desktop | `6660:35699`, `6660:35737` mobile | closed states |

## 5. Code-only items drawn, and Figma-only items archived

Drawn (new layers inside existing frames): the "Trends for you" aside with its "Sample, not yet personalised" caption (left rail of the 13 desktop frames, the code's only left-rail content); the inline composer replacing the modal in every desktop and mobile page frame; the comment form ("Write a comment…", "Reply", 48 and 40 tall) and the Hide and Report triggers under comments; the "PINNED" label above the pinned entry; the locked-engagement note and disabled icons on the pre-reveal pinned entry; the "Final week" closed and upload banners at the code's strings; the code's search field, filter chips and "Posts" result rows on `5780:8581`.

Archived as Figma only (kept inside each frame's `ARCHIVED` layer):
- Modal composer, "Modal stack", scrim, and the mobile app-bar composer ("Create Post", "POST", "Start writing your post…", "Attach photos or videos", "Add to your post"): the code draws the composer inline. Frames: the 10 desktop frames in the Create a post and Create Post — Desktop sets, and the mobile Create Post frames.
- Left rail Profile card, Trending News, Suggested (13 desktop frames; 75, 75 and 74 loose layers in `949:73`, `1620:20139`, `6661:26929`) and right rail Trends, Fixtures and footer links. The code's right rail is the message sidebar (the Messages pass), so the right rail is left as an empty column here, not redrawn.
- Nested replies and per-comment like counts in "Comments and Replies" (`1620:22286`, `1178:38`, archived inside `1620:20139` and `949:73`).
- The "Comments · N" header and the bottom "Add a comment…" bar on mobile Post View, Removed Comment and Final Entry frames; handles ("@mekusa", "@christine001 · 2m"), retweet and share counts on every post card.
- Dashed upload tile, "Under review" chip and row, in-image report control and menu (author-view and report frames, as drawn before).

## 6. "Figma only" list (frames drawn for a state the code does not render)

Kept, restyled, not archived: `2496:4462`, `2565:3951`, `5818:9031`, `5956:12797` (a "Pinned post" or "Contest post" pin in the home feed: the code pins only on the profile through `PinnedEntry`); `6660:33353`, `6660:35737` (Final Week closed after the deadline: `FinalWeekPanel` renders not-a-finalist, the upload form and "Your final entry is in"); `6858:30658`, `6858:30734` (media "Already reported": the code shows a 404 error line, not a state); `5780:8581` feed under the chips (the code shows an idle line or the People, Clubs, Posts groups; the frame keeps one Posts group); `6661:26929` and `6661:29200` carousel module (not changed beyond fonts).

## 7. Copy fixes

Computed by comparing each touched frame's archived text with what is visible now (distinct strings, with frame counts). Old text → text now drawn:

- "Add to your post" (27 frames), "Upload file" (18), "Start writing your post…" (15), "Create Post" and "POST" (25 each, app bar): archived; the code toolbar is "📷 Picture", "🎥 Video", "🎥 Upload a video" (contest), and the submit label is "Post" or "Submit entry".
- "Post" in the contest composer → "Submit entry".
- Final Week text with an en dash, "days 22–24" (7 + 7 frames) → "days 22 to 24", the code string; "Choose your final video" and the MP4, WebM or MOV note added from `FinalWeekPanel`.
- "Only the finalists can upload to the Contest tab during the Week 4 upload window (days 22–24)." → "(days 22 to 24)."
- "Checking… only you can see this until it has been checked." (8 frames), "Checking" (6), "Approved" (4): replaced with the code strings of `MediaUploadTray` ("Upload failed", "Keep this window open until it finishes.", "It didn’t meet our community guidelines.", "Remove it to continue, or choose a different picture.", "Uploads aren’t available right now. You can still post text. …").
- Post counts "25 / 124 / 345" icons → "♥ 124 likes", "💬 25 comments", "🔖 Save" (text actions, as the code renders them); "12 likes · 3 comments" and "2 hours ago" on sensitive-media frames → "♥ 12 likes", "💬 3 comments" and the name-and-time header.
- "Add a comment…" (3), "Write a comment..." (2) → "Write a comment…" and "Reply".
- "Report post", "Cancel" (4 frames, media report menu) → the code's media report panel ("Report this picture? Our team will review it.").
- "@christine001 · 2m", "@mekusa · 2m", "Chidera O. · 1m", "Emeka John · 2m": handle form → name then time as separate runs (the code prints `publicName` and a relative time).
- "Comments · 25" (3) archived.
- Pinned entry (before the reveal, `6709:26922`): the card body was briefly the locked-note line after the swap; restored to "My final-week entry: the one-touch dribble drill we ran at Sunday training."
- The `[COPY PENDING LEGAL REVIEW]` tags were left as the frames had them (removed comment, removed post, locked note); in the removed comment the tag is drawn at 12 instead of 9.

The full list of removed and added strings is longer than this (105 strings leave a frame, 100 arrive); nothing else differs from the code string. Per-frame texts before the context reset were compared the same way, not individually logged, so this list is by string, not by frame.

## 8. Not matched or not checked

- **Only two code screenshots were opened, by eye** (section 0); the code also changed after my pass. My own Figma screenshots (at 1000 px or less) were opened for: `5818:8997`, `6660:35662`, `6660:28736`, `2009:5168`, `949:73`, `6661:26929`, `5780:8581`, `6709:26922`, `6836:29397`, `7035:59629`, `7035:59818`, `7035:59686`, `6660:35737`, `6858:30747`, and the mobile feed `5818:9031`. The other touched frames were checked by the scripted audit and by structure, not by eye.
- **Judgement calls to confirm:** popover width 220 (menu) and 280 (panel) where the CSS gives 220 and no surface; post body Inter 16/24; 40-tall hit areas on small triggers are not drawn; action icons are the emoji glyphs the code renders; on mobile the upload buttons stack under the row where the code keeps one row; comment rows carry a 32 avatar from the brief although the code's comment has none; Search & Trending is drawn to the brief (field 48 tall, radius 8, chips 32) over the code's structure, while its CSS (`SearchTrendingPage.css`) still has a 36-tall field, radius 10, Montserrat in the result rows and 10 px text in the side panels; the removed placeholder keeps the code's Montserrat Medium 14 and the heading 700 22 (22 is not on the type scale).
- **Code states with no frame (not drawn):** the post page loading, error and not-found states; "Comments are turned off for this post."; "No comments yet. Be the first."; "Load more comments"; the hidden-comment note and the Unhide state; comment send error and refusal notice; the Search People and Clubs groups and "No results".
- **Not matched on purpose:** the right rail (message sidebar, other pass); the Final Week carousel module beyond fonts; the rest of the two pinned-profile frames (profile layout is out of scope); frame heights of the desktop Create Post frames grew (about 2200 to 2500) because the cards are the code's size.
- The right rail is empty here; the shipped page draws the Messages sidebar there (the Messages pass).
- The audit ignores Navbar instance texts and overlay-over-page overlaps.
- The Build Plan docx was not edited; Decision Log #705 is recorded in `docs/build-register.md` Section 282, `docs/project-status-log.md` and this report, as the earlier Figma passes did.

## Appendix: ARCHIVED containers per frame

Each frame's `ARCHIVED — <label> (before the web social round)` frame, id then label code and the number of layers it holds. Labels: L1 Post card; L2 Old composer and expanded comments; L3 Left and right rail cards (Figma only); L4 Modal composer, scrim and old composer card; L5 Comments and Replies (nested, per-comment likes); L6 Composer bar; L7 App bar and old composer; L8 App bar, post card and comment bar; L9 Search field, chips and result cards; L10 Figma-only layers; L11 App bar, tabs, banner and author block; L12 Old composer; L13 Entry column; L14 Composer modal; L15 App bar; L16 Post column; L17 Popover; L18 Menu. The two not-available frames (`7015:58735`, `7015:58744`) hold an earlier "old not-found column" archive; `7035:59699` was restyled with no archive (a bar was added).

```
949:73: 7739:148651=L1x3 7739:148682=L2x5 7740:148426=L3x75
2008:655: 7737:148468=L4x3 7737:148484=L1x4 7740:148236=L3x2
2009:5168: 7737:148566=L4x3 7737:148582=L1x4 7740:148257=L3x2
2496:4462: 7737:148746=L4x1 7737:148764=L1x4 7740:148278=L3x2
2565:3951: 7737:148837=L4x1 7737:148855=L1x4 7740:148299=L3x2
2009:2913: 7737:148657=L4x3 7737:148673=L1x4 7740:148320=L3x2
1620:20139: 7739:148545=L5x1 7740:148445=L3x75
5701:8239: 7736:148881=L6x1 7736:148901=L1x2
5701:8328: 7736:150787=L7x3
5703:8250: 7736:148936=L6x1 7736:148956=L1x2
5779:8490: 7739:148132=L8x3
5780:8581: 7740:148010=L9x4
5818:8962: 7736:150904=L7x3
5818:8997: 7736:150818=L7x3
5818:9031: 7736:149002=L6x1 7736:149003=L10x2 7736:149025=L1x2
5956:12797: 7736:149071=L6x1 7736:149072=L10x1 7736:149092=L1x2
5982:10905: 7736:150847=L7x3
5982:10932: 7736:150865=L7x2
6171:14797: 7737:148054=L4x3 7737:148070=L1x4 7740:148341=L3x2
6171:16994: 7737:148132=L4x3 7737:148148=L1x4 7740:148362=L3x2
6660:28736: 7737:148223=L4x3 7737:148239=L1x4 7740:148383=L3x2
6660:31044: 7737:148301=L4x3 7737:148317=L1x4 7740:148404=L3x2
6660:33353: 7737:148379=L4x3 7737:148395=L1x4 7740:148425=L3x2
6660:35662: 7736:150934=L7x4
6660:35699: 7736:150951=L7x4
6660:35737: 7740:148215=L11x4
6661:26929: 7739:148711=L12x13 7739:148729=L1x4 7740:148464=L3x74
6661:29200: 7736:149127=L6x1 7736:149128=L10x2 7736:149150=L1x2
6709:26922: 7740:148137=L1x2
6709:27056: 7740:148172=L1x2
6836:29312: 7740:148063=L8x3
6836:29397: 7740:148116=L13x1
6847:* (11 frames): one L14x1 each: 7735:152103 7735:151025 7735:152142 7735:152181 7735:152218 7735:152260 7735:152303 7735:152344 7735:152385 7735:152426 7735:152456
6848:* (11 frames): one L14x3 each: 7735:152484 7735:152525 7735:152564 7735:152603 7735:152640 7735:152682 7735:152725 7735:152766 7735:152807 7735:152848 7735:152878
6849:29675: 7734:148207=L10x2 7734:148225=L1x1
6849:29719: 7734:148256=L10x5 7734:148274=L1x1
6849:29769: 7734:148228=L10x2 7734:148246=L1x1
6849:29813: 7734:148284=L10x5 7734:148302=L1x1
6849:29863: 7734:148305=L10x2 7734:148325=L1x1
6849:29912: 7734:148351=L10x2 7734:148371=L1x1
6849:29966: 7734:148397=L10x2 7734:148417=L1x1
6849:30022: 7734:148328=L10x2 7734:148348=L1x1
6849:30071: 7734:148374=L10x2 7734:148394=L1x1
6849:30125: 7734:148420=L10x2 7734:148440=L1x1
6850:29675 29719 29769 29820 29871 (desktop, L14x1): 7735:152908 7735:152949 7735:152988 7735:153026 7735:153068
6850:29921 29971 30027 30084 30141 (mobile, L14x4): 7735:153116 7735:153157 7735:153196 7735:153234 7735:153276
6862:30628: 7735:153086=L14x1
6862:30679: 7735:153294=L14x4
6983:49485 49621 49759 49895 50019 50150 50197 50246 50293 50328 (L1x1 each): 7735:146124 7735:146144 7735:146164 7735:146184 7735:146204 7735:146224 7735:146244 7735:146264 7735:146284 7735:146304
7035:59629: 7739:148180=L8x3
7035:59686: 7740:148194=L15x1
7035:59818: 7739:148228=L16x1
7116:69268: 7734:148170=L1x1 7734:148178=L17x1
7116:69318: 7734:148196=L1x1 7734:148204=L17x1
7119:69271: 7733:148004=L1x1
7119:69321: 7733:147978=L1x1 7733:147986=L18x1
7119:69378: 7733:148020=L1x1 7733:148036=L17x1
7119:69439: 7733:148052=L1x1 7733:148071=L17x1
7119:69503: 7733:148087=L1x1 7733:148095=L17x1
7119:69560: 7733:148111=L1x1 7733:148119=L17x1
7119:69617: 7733:148135=L1x1 7733:148146=L17x1
7119:69677: 7733:148162=L1x1 7733:148170=L17x1
7119:69734: 7733:148186=L1x1 7733:148194=L17x1
```
