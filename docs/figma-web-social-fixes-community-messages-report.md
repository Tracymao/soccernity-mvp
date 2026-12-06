# Figma: Community and Messages fix round (3B)

Branch `figma/web-social-fixes-community-messages`. Decision Log #723, build-register Section 296. Figma and docs only: no application code, copy source, route, schema or colour was changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. PR opened, not merged.

## 0. Read this first

- **The Dev half landed after the first pass; a second pass compared the retry buttons with it.** `docs/screens/web-social-fixes-community-messages/` was not on `origin/main` when I built (`7566412`), so the first pass followed the prompt's values, the code strings in `apps/web/src` and the earlier Dev screenshots (`web-social-community/`, `web-social-messages/`, and `web-social-bants/` for one frame). It landed while the PR was open. In the second pass I opened `feed-error-after-1280.png`, `kb-tray-retry-after-1280.png` and `post-comments-error-after-1280.png` and read the Dev CSS (`CommunityPage.css` `.community-retry`, `CommunityMessages.css` `.msg-panel__link-button`, `messagesPremium` `.messages-retry`) and the Dev report section 1.4. Corrections made to the 14 retry frames: on a page the error text is 15px (was 16) and the button has 24px side padding (113x48, was 105x48); in the comments card the error text and button are 13px, 16px side padding (93x40) and left-aligned, as the Dev card button is `align-self: flex-start`; in the tray panel and chat window the error text and button are 13px, 16px padding (93x40) and the gap is 12 (was 16). Radius 8, 1px `color/border/field`, navy 600 are unchanged and match. **Not compared:** the other Dev screenshots in that folder (the retry-loading and retry-failed states, the 390 wide ones, the focus ring), and the Dev's "(500)" status suffix on the comments error, which the Dev screenshot shows and my frame does not draw.
- Code screenshots I opened (all "after" files): `web-social-community/feed-error-after-1280`, `postpage-error-after-1280`, `post-comment-error-after-1280`, `postpage-loaded-after-1280`, `composer-uploading-after-820`, `composer-uploading-after-1280`, `composer-upload-error-after-820`; `web-social-messages/inbox-load-error-after-1280`, `conv-load-error-after-1280`, `new-start-error-after-1280`, `tray-chat-load-error-after-1280`, `tray-panel-error-after-1280`; `web-social-bants/bants-post-comments-after-1280`. No other screenshot was opened and no other frame is claimed to match one. I did not open anything at 1024.
- Code strings were read from `apps/web/src` (`CommunityPage.tsx:238`, `PostPage.tsx:98`, `PostCard.tsx:207`, `MessagesPage.tsx:143`, `ConversationPage.tsx:263`, `NewConversationPage.tsx:96`, `MessagesSidebar.tsx:115`, `ChatWindow.tsx:302`).
- Screenshot URLs from the Figma tool are blocked by the sandbox proxy, so I looked at Figma screenshots inline (1000 px or less).

## 1. Standing check

| | Before | After |
|---|---|---|
| Hash of the first 2027 top-level ids (without `7230:71662`), djb2-xor | 1857274486 | **1857274486** |
| Queue `5794:8710` | 1100 × 620 | **1100 × 620** |
| Top-level count | **3168** (the prompt said 3119 at the time of writing) | **3266** |

My share of the +98 is **14**: the 14 new top-level frames in section 4. The other 84 are other builders' and sessions' frames (not proven id by id). Nothing was deleted at top level.

Scripted text audit (visible text, ignoring hidden layers, anything under `ARCHIVED`, Navbar instance texts, and overlap with an overlay that carries an effect style):

- **Before** (163 frames of my two families, 3,152 texts): green text 0, red text 4 (the four Block User rows), under 12 px 96 (all in `1306:354` 35 and `2256:11081` 61), outside frame 0, overlapping 5 (old layers of those two frames). The disabled-secondary check found 0 on the main frames; the 10 hits in the code-only band were found by the wider scan (section 3).
- **After the main changes** (same 163 frames plus the 26 code-only frames and the 14 new frames, in four runs): under 12 px 0, outside frame 0 (except three action texts of the last cropped card in `1306:354`, fixed afterwards by removing that card), overlapping 0, red 0, green 6 (the active like and saved labels, fixed afterwards).
- **After the last fix** (one more run over 49 frames: the code-only band, the 14 new frames, `1306:354`, `2256:11081`, the four Block User frames and three upload frames; 819 visible texts): green 0, red 0, under 12 px 0, outside 0. The overlap check was not re-run on those 49.

## 2. What was done, by item of the prompt

### 1. `2256:11081` "Bants - post page with all comments"

Decision: it is a **Post page opened from a Bants room** (the code screenshot `bants-post-comments-after-1280` is the shared Post page with the line "Posted in a Banter Room"). The canonical Post page frame `1620:20139` has no Bants-context line, so `2256:11081` is the only frame for that state: **kept, not archived**. Restyled in place (id kept, height 1820 to 900): all 82 old layers moved into a hidden `ARCHIVED — pre-web-social layers (Decision Log #723)` layer (`7761:155717`, at y + height + 400); the Navbar instance kept; a copy of the canonical Post page card of `1620:20139` placed at the same position (`7761:155718`) with the code's Bants strings (below). The room header ("English Premier League Room", replies and views, "Created by ArsenalChief"), the Trends, Fixtures, Trending News and Suggested rails, nested replies and the old comment bar are in the archive.
Text fixes: "Emeka John" → "Marcus Obi" (initials MO), "@mekusa · 2m" → "1 Dec", body → "Big win tonight! That second half was something else, the whole bench was on its feet.", "25 / 124 / 345" icon counts → "♥ 4 likes", "💬 2 comments", "🔖 Save", comments → "Ada Eze · 1 Dec" "Great post, couldn’t have said it better." and "Agreed, the bench made the difference.", "Write a comment..." → "Write a comment…" and "Reply", new line "Posted in a Banter Room" (`7761:155779`, Inter 12/16 secondary). Min text 12.

### 2. `1306:354` background feed

91 old visible background layers moved into hidden `ARCHIVED — old background feed (Decision Log #723)` (`7761:155780`). New feed built from **copies** of the restyled nodes of `2008:655`: the Trends aside (`7761:155781`) and the centre column with the composer and post cards (`7761:155800`). The last post card was removed from my copy because the frame crops it (three texts outside the frame). Kept in place and on top: the Navbar `2841:4960`, the Messages sidebar `1306:2548` (1040,96), the chat popup `1456:8885` (632,367) and the minimised bar `1456:8930` (632,926); positions compared before and after: identical. Text under 12 px in the frame: 35 before, 0 after.

### 3. Green, red and disabled text

Listed before changing, listed again after (empty).
- **Green text:** none in the 163 older frames (earlier rounds had already cleared it). 6 green texts found in the code-only band: "12 likes" in `7744:147975`, `7744:148045`, `7746:148022`, `7746:148120` and "Saved" in `7744:147975`, `7744:148045`. Now `color/text/primary` (Inter Semi Bold 13 kept). The liked heart icon (4 frames, vectors in the "Heart (liked, solid)" frames) is filled `brand/green` with a navy 1.5 px stroke.
- **Red text:** the 4 "Block User" labels (`7736:148857` in `5706:8270`, `7735:149211` in `5709:8461`, `7735:154018` in `7016:58904`, `7735:154559` in `7016:59066`) are now `color/text/primary` Inter Semi Bold 14; the `icon/ban` icon in each row has its stroke and fill bound to `semantic/alert`. No Block confirm button exists in these two families (searched by frame name and by text), so nothing was changed for it.
- **Disabled controls:** the frames drew disabled with layer opacity 0.4 to 0.6 on a navy fill with white text. 125 frames or nodes (126 texts) now have opacity 1, fill `color/icon/inactive` and text `color/text/primary`: Button — Post 40, Send 35, Submit entry 14, Reply 7; "Post (disabled)" 6 and "Reply (disabled)" 4 (these had secondary text on grey); Deleting… 4, Cancel 4, Saving… 2, Save 1; Edit input 2; Menu item — Edit 1; Action 3 (pre-reveal pinned entry, `6709:26922`); Arrow previous (disabled) 2. Judgement call: I applied the same grey-fill rule to the in-flight "Deleting…", "Saving…", "Cancel", the disabled edit input, the unavailable Edit menu row, the locked actions and the carousel arrow, because the prompt says not to show disabled with opacity. Left alone: "Comment (hidden)" at 0.6 (a hidden comment is dimmed content, not a disabled control).

### 4. Retry buttons

The Figma file had **no frame** for any of these load-error states, so each is a code-only item and I drew new frames (section 4 below). The button is as specified: label "Try again", outline, radius 8 (`radius/md` bound), 1 px `color/border/field`, navy 600 Inter 14 (`color/text/primary`), **48 tall on a page, 40 tall in the comments card and in the tray panel and popup**. Drawn for: Community feed error, Post page error, comments error ("Couldn't load comments."), Messages inbox error, conversation error, new-conversation search error ("Couldn't search right now."), tray inbox error, tray thread error. Idle state only: no frame has a loading variant of these errors, so no "retrying" variant was drawn.
**Not drawn (no load error, so no retry):** the comment send error ("Couldn't add that comment.", `post-comment-error`), the new-conversation start error ("User not found", `new-start-error`), the conversation and tray send errors. The Dev report for this round, which names the states that got a button, was not available to confirm the list.

### 5. Own-post popovers

The 11 older popover frames (`7116:69268`, `7116:69318`, `7119:69271` to `7119:69734`) already sit 3 px under their trigger, right-aligned (popover right edge 816, trigger right edge 815), and cover no author text: left as they are (checked by script for overlap with "Name" and "Time" texts). In the six code-only frames the popover sat on top of its trigger (y 73 with the trigger at 57 to 89). Moved down to 4 px under the trigger, right edge kept at the trigger's right edge: `7747:147975`, `7747:148031`, `7747:148087`, `7747:148143`, `7747:148199`, `7747:148265` (popover y 73 → 93 desktop, 69 → 89 mobile).

### 6. Tablet frames (700 to 999 wide)

The only frames in my two families in that range are the 876-wide composer and post-card frames (`6847:*` 11, `6849:*` 8, `6850:29675 29719 29769 29820 29871` 5, `6862:30628`, the 11 popover frames `7116:*` and `7119:*`); the Message family has none. I opened the Dev screenshots at 820 for `composer-uploading` and `composer-upload-error` (and the 1280 version of the first) and compared them with `6847:29730` and `6847:30053`. They differed: the code draws the upload tray **below** the Picture / Video / Post toolbar and the frames drew it above. Fixed in all 22 upload-state frames of `6847:*` and `6848:*` (18 trays moved: `Media item — …` now after `Foot` in the composer field). The Remove and Cancel outline buttons in the tray (12) now use `color/border/field` as in the screenshot. The 6850 Final Week upload frames use `FinalWeekPanel`, not the tray, and were not reordered. Not compared at 820 (not opened): the author-view, media report, sensitive and popover frames.

### 7. Motion

"Delete chat" and the comment-close animations are motion: nothing drawn.

### 8. Text beyond frames

Audit over every frame of both families, the 26 code-only frames and the new frames: see section 1. Everything it found is fixed.

### Other change found while comparing

`1620:20139` (View post's page) still carried the Trends rail on the left; the shipped Post page (`postpage-loaded-after-1280`) has none. The rail was moved into the frame's existing archive layer `7740:148445` (hidden). The post column is already centred at 322 to 1118 (the code's column is 780 wide; the frame's is 796, not changed).

## 3. Archived layers and frames

No whole frame was archived. Archived layers: `7761:155717` (82 layers, inside `2256:11081`), `7761:155780` (91 layers, inside `1306:354`), the Trends rail of `1620:20139` moved into `7740:148445`. Hidden `ARCHIVED …` layers that were cloned into my new frames along with their sources (19) were removed from the copies only; the originals are untouched.

## 4. New frames (14, top level, x 0 to 5700, y about 604864 to 607264)

They sit far below the rest of the canvas because the canvas bottom was already at about y 604,264 and this band is placed 600 below it. Move them into the family bands if you want.

| Id | Name | Size | Follows |
|---|---|---|---|
| `7761:157320` | Community — Feed — Load error — Desktop | 1440×900 | `feed-error-after-1280` (clone of `2008:655`, no right rail) |
| `7761:158003` | Community — Feed — Load error — Mobile | 390×844 | `CommunityPage.tsx`; no mobile screenshot opened |
| `7761:158151` | Community — Post page — Load error — Desktop | 1440×900 | `postpage-error-after-1280` |
| `7761:160467` | Community — Post page — Load error — Mobile | 390×844 | `PostPage.tsx` (no mobile screenshot opened) |
| `7761:160580` | Community — Post page — Comments load error — Desktop | 1440×900 | `PostCard.tsx:207`, no screenshot exists for this state |
| `7761:162896` | Community — Post page — Comments load error — Mobile | 390×844 | same |
| `7761:156377` | Message — Inbox — Load error — Desktop | 1440×1024 | `inbox-load-error-after-1280` |
| `7761:156525` | Message — Inbox — Load error — Mobile | 390×602 | `MessagesPage.tsx` |
| `7761:156581` | Message — Conversation — Load error — Desktop | 1440×1024 | `conv-load-error-after-1280` |
| `7761:156817` | Message — Conversation — Load error — Mobile | 390×844 | `ConversationPage.tsx` |
| `7761:156923` | Message — New Conversation — Search error — Desktop | 1440×1024 | `NewConversationPage.tsx:96`, no screenshot exists |
| `7761:157140` | Message — New Conversation — Search error — Mobile | 390×844 | same |
| `7761:163009` | Community tray — Messages panel — Load error | 360×340 | `tray-panel-error-after-1280` |
| `7761:163191` | Community tray — Chat window — Load error | 388×538 | `tray-chat-load-error-after-1280` |

Each is a clone of the restyled frame for the nearest state with the content swapped (nothing redrawn by eye). The tray frames are desktop only (the tray does not exist on mobile).

## 5. Older-name pairs

No new pair was resolved. `2256:11081` against `1620:20139` and `949:73` (the Post page): both kept, because `2256:11081` is the only frame with the Bants context line.

## 6. "Figma only" (archived, not in the code)

For the founder to decide whether to build: in `2256:11081`'s archive (`7761:155717`), the Bants room header with "12k Replies · 5k Views" and "Created by ArsenalChief", nested replies and per-comment likes, the left profile card, Trending News and Suggested, and the right Trends and Fixtures rails; in `1306:354`'s archive (`7761:155780`), the old profile card, Trending News, Suggested, Trends and Fixtures cards, the handles ("@mekusa"), retweet and share counts and the old composer; in `1620:20139`'s archive, the Trends rail.

## 7. Copy fixes

Only in `2256:11081` (see item 1 above). The error strings in the 14 new frames are the code strings, typed as the code types them (the search error and "Couldn't load comments." use a straight apostrophe in the code; the others use ’).

## 8. Not matched or not checked

- Compared in the second pass with three Dev screenshots and the Dev CSS only (see section 0). Still open: the retry-loading and retry-failed variants (disabled grey fill while the request runs), the 390 wide Dev screenshots, the navy 2px focus ring, and the "(500)" suffix on the comments error. The tray's text link is now the 40px button in the Dev code and the frame draws the button.
- The 14 new frames: only desktop screenshots 1280 were compared, by eye, for feed, inbox, conversation and the two tray frames; the mobile frames and the comments and search errors follow the code and the earlier frames only. The feed-error and comments-error frames have no Messages sidebar on the right (the earlier frames of this family leave the right rail empty). Backgrounds are inherited from the source frame (the inbox and conversation frames carry the family's off-white fill; the code screenshot is white).
- `2008:655` and the other older Community desktop frames keep their grey page fill; the code screenshots show white. Not changed (outside this prompt's list).
- Upload tray at 820 and 1280 still differs from the screenshot in details: the code's thumbnail is a 56 px gradient tile, the frames draw an emoji tile; the contest tabs row shows in the frames and not in the 820 screenshot (a state difference, not wrong); mobile upload buttons stack under the row in the frames.
- The saved icon is the 🔖 emoji glyph as in the code; it cannot be "filled green with a navy stroke", only the heart was.
- `7016:60071` (Community — Profile — Other User — Block in red — Mobile) and its label are profile frames, out of scope, and were not touched; they may carry the same red Block text.
- `949:73` was not inspected for a Trends rail.
- The audit does not catch contrast, near-collisions or the grey-on-grey look of a disabled control; the disabled fill is `color/icon/inactive` (navy 15%) under navy text, which is a contrast question for the founder, not measured here.
- Tablet (820 and 1024): only the two screenshots named in section 6 were opened; 1024 was not opened.
- The Build Plan docx was not edited; Decision Log #723 is recorded in `docs/build-register.md` Section 296, `docs/project-status-log.md` and this report.
