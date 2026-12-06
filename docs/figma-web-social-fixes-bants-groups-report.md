# Figma: web social fixes, Bants and Groups

Decision Log #724, build register Section 297. Branch: the harness branch `claude/exciting-fermi-cx85w2` (the brief named `figma/web-social-fixes-bants-groups`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, copy source, route, schema or colour was changed. No new hue or hex: every fill, stroke and text colour I set is bound to a `Soccernity Theme` variable. No `[COPY PENDING LEGAL REVIEW]` tag was added or removed. PR opened, not merged.

## 0. What was matched to what (read this first)

- **The Dev half landed while the PR was open, and I re-checked against it.** `docs/screens/web-social-fixes-bants-groups/` and the Dev report `docs/web-social-fixes-bants-groups-report.md` (Decision Log #722, Section 295) were not on `origin/main` when I built the frames. They arrived after the PR was opened (found when I merged `main` into the branch). I then opened 9 screenshots (section 15) and changed two things because of them: the mobile composer layout (section 5) and a missing frame pair (the room posts error, section 7). The frames were built before from the earlier screenshots, the code and the brief's values. A frame is called matched only where section 15 names its screenshot.
- **The brief says Bants has two tablet frames. It has none.** I listed every top-level frame 700 to 999 wide (104 of them) and every top-level node named tablet, 820 or 1024: none belongs to the Bants or Groups families (the matches are Community post-card and note frames at 760 to 900 wide). The Groups report and the earlier Bants report (section 8, "Tablet frames: none exist") said the same. So item 9 is not done: there was nothing to compare with the 820 and 1024 screenshots, and I did not draw tablet frames the brief did not name. If the founder means two frames I cannot see, send their ids.
- Frame ids come from `docs/figma-web-social-bants-report.md` (57 restyled + 2 new) and `docs/figma-web-social-groups-report.md` (12 restyled + 26 new): 97 frames in the two families, plus the 4 new ones in section 7.

## 1. Standing check, before and after

| Check | Before | After |
|---|---|---|
| djb2-xor hash of the first 2027 top-level ids (without `7230:71662`) | 1857274486 | **1857274486** |
| Queue `5794:8710` | 1100 x 620 | **1100 x 620** |
| Top-level count | **3170** | **3317** |
| Text audit over the frames I touched (scripted: visible text only, nothing under `ARCHIVED`, instance children included) | see section 9 | 0 under 12px, 0 outside its frame |

3170 to 3317 is +147. +12 is mine (6 new frames, 6 labels; the last two frames were added after the Dev half landed). The other +135 are other builders' frames added on the same page during the round; I did not touch them. The hash covers the first 2027 ids, which did not move (my frames are appended at the end).

## 2. Item 1: the six old Bants frames with text beyond the frame (done)

Found by script (visible text whose bounds leave the frame, hidden and `ARCHIVED` layers ignored). Exactly the six the last report named. Each frame and its scrim were resized to the same height so the page behind the scrim is fully inside; top-left and width kept; nothing clipped. The frame is a plain `layoutMode NONE` frame on desktop, so I snapshotted every child's x, y and size first and re-asserted them after the resize (the constraint gotcha in `CLAUDE.md`). The hidden `ARCHIVED` layer in each was moved to the new height + 400.

| Frame id | Name | Old height | New height | Scrim id |
|---|---|---|---|---|
| `2459:7671` | Bants homepage - search filter | 900 | 1062 | `7734:148937` |
| `2459:10083` | Bants homepage - search filter - categories - All feed | 900 | 1062 | `7734:149163` |
| `2355:2137` | Bants - create topic | 900 | 1062 | `7734:149544` |
| `2256:8925` | Bants - create topic with attachment | 900 | 1062 | `7735:146462` |
| `5651:8166` | Bants — Create Topic — Mobile | 844 | 2804 | `7735:147595` |
| `5651:8207` | Bants — Create Topic with Attachment — Mobile | 844 | 2804 | `7735:147801` |

1068 and 2810 were the heights after the first resize; the tab strip change in item 3 shortened the page behind each by 6px, so they were re-fitted to 1062 and 2804. The dialogs and sheets stay where they were. After the change: 0 text outside its frame in all six. I viewed `2459:7671` in a screenshot.

## 3. Item 2: phone order (done)

The page was left column (profile card, Trending News), then centre, then right. Now the centre column is first: hero, search and filters, category tabs, room list (or the result line, active chips or empty row, whichever the state has), then the profile card, then Trending News, then Fixtures and Suggested (the right column stays last; the brief names nothing about it, and the code's own 390 screenshot of the old order put it last). Done by reordering the three column children of `Bants page (code layout)` in each frame; no size changed.

Reordered (8): `5650:8074`, `5650:8161`, `5650:8221`, `5650:8314`, `5651:8166`, `5651:8207`, `5803:8917`, `5980:10881`. `5803:8876` (Search Filter, dialog only) has no page behind it, so nothing to reorder. Desktop frames unchanged. There is no Bants tablet frame (section 0).

## 4. Item 3: tab strip (done)

Every Bants frame that draws the strip (16: the 8 desktop and the 8 mobile list frames with a page, including those behind a scrim; the new error frames are clones, section 6) now matches the Community composer's strip and the code's `.banter-category`:

- Strip 40 tall with a 1px `color/icon/inactive` rule inside the bottom edge (it was 46).
- Each tab 40 tall, 12px side padding (they were 26 and 71 wide with 4px padding; the code and the Dev screenshot show 42 and 87), gap 8.
- The 2px green bar is now a separate rectangle `Active Underline` (bound to `brand/green`) at the bottom of the active tab, as in the Community strip; it was a 2px stroke on the tab frame. It sits over the rule, as the code does.
- Active label Inter Semi Bold 14 navy; inactive Inter Medium 14 secondary (the code is 500; the frames had Semi Bold).
- The strip is 6px shorter, so the content below moves up 6px.

Not touched: the top-level component `2459:4841` "Filter Tabs (All / My Bants)" (524 x 104, an old component, not in either report's id list) and the older text "Bants" `2256:13242`. They are outside the two lists.

## 5. Item 4: room composer Post button (done)

The 42 room-page frames (21 desktop, 21 mobile) drew "Button — Post (disabled until text)" as a green fill at 60% opacity, 71 x 40 (desktop) or 316 x 40 full width (mobile). Now it is the Community composer's submit (`Button — Post`, `7735:152101`): 40 tall, radius 8, 22px side padding, text Inter Semi Bold 14 with a 22px line, 75 x 40.

- **Disabled** (every room frame draws the empty composer, so this is the only state drawn there): fill `color/icon/inactive`, text `color/text/primary` navy, no opacity, no stroke.
- **Enabled** (navy fill, `color/text/on-navy`): drawn in the two dialogs that already had it (`2256:8925` and `5651:8207`, 79 x 48 and 342 x 48, the Create room dialog's own Post, not the composer's). I did not draw an enabled room-composer frame; none existed and the brief names none. Say if you want one (the Dev screenshot `room-composer-typed-after-1280.png` shows it).
- The two disabled dialog Posts (`7734:149536`, `7735:147613`) got navy text on the grey fill; their size and padding are unchanged (24px).
- **Mobile layout: kept as the code has it.** I first changed the mobile composer row to Picture, Video and a 75-wide Post on one line, as the Community composer does. The Dev screenshot `room-typed-after-390.png` shows the code stacking a full-width Post (40 tall) under Picture and Video, so I put the stack back (22 frames, including the new posts-error mobile frame). The button itself is the Community submit style (40 tall, radius 8, Inter 600 14); on mobile it is full width, on desktop 75 wide.

## 6. Item 5: green text, red text, disabled text (done; green and red were already clear)

Script find, change, find again, over all 63 Bants frames and 38 Groups frames (visible, not under `ARCHIVED`, instances included):

| Find | Before | After |
|---|---|---|
| Text filled `brand/green` (or the hex) | 0 | 0 |
| Text filled `semantic/alert` (or the hex) | 0 | 0 |
| Secondary text on the grey `color/icon/inactive` fill | 20 text layers | 0 |
| Disabled or busy look made with opacity (not counting scrims) | 58 nodes (42 Post, 8 Groups buttons, 8 Bants busy nodes) | 0 |

The earlier passes had already made every green and red text navy, so nothing was changed for those. What the script found and fixed:

- **Secondary text on grey, now `color/text/primary`:** the disabled dialog Post (2), "Add topic" disabled (8), "Adding…" (2), "Deactivating…" (2), the "Inactive" pill (6 frames, text moved to primary navy as the Dev CSS did).
- **Opacity used for disabled, replaced with grey fill and navy text, no opacity:** the 44 Post buttons (section 5); the 8 Groups busy buttons: "Loading…" on Load more (`7755:148692`, `7755:149610`) and Load more members (`7755:150847`, `7755:151838`), "Joining…" (`7755:150335`, `7755:151507`), "Creating…" (`7755:152249`, `7755:152565`), which were 60 to 70% opacity of the normal button and lose their stroke; the Bants Cancel buttons while saving (`7735:155270`, `7736:147708`, `7736:149505`, `7736:149879`); the Bants topics form while saving (`7736:147704`, `7736:149875`: its input goes grey); and the chip being removed (`7736:148104`, `7736:150285`: grey fill).
- Not in these frames, so nothing to do: the Block User row, active like and save, "Saved", "Load more comments", "Load more posts" (Community PostCard, not part of the Bants room frames, which draw the empty feed). The Bants list "Load more" is already an outline button with navy text and the navy-60% border.
- **Background (a colour change the screenshot forced):** 54 frames (the 42 room frames, the 9 mobile list frames, 3 of the new frames) had an off-white root fill (`brand/off-white`); every code screenshot I opened shows a white page. Their root fill is now `color/background/page` (white). The desktop list frames were already white. The cards on them keep their borders.

## 7. Item 6: retry buttons

Drawn as the brief specifies: label "Try again", outline, radius 8, 1px `color/border/field` stroke inside, navy 600 Inter 14 on a 22px line, side padding 24 (113 wide). 48 tall on a page, 40 tall in a card or panel. The idle state only; no "retrying" variant, because no frame has a loading variant of these errors. This is the Dev report's list (section 3 of `docs/web-social-fixes-bants-groups-report.md`): Bants rooms list, room page, room posts, Groups browse, group page, members. The first pass used the prompt's five; the room posts error was added after the Dev report landed.

| Error | Frames | Button ids | Height |
|---|---|---|---|
| Groups browse error | `7755:149026`, `7755:149749` | `7761:157229`, `7761:157231` | 48 (page) |
| Group page error | `7755:151258`, `7755:152070` | `7761:157233`, `7761:157235` | 48 (page) |
| Members error | `7755:151024`, `7755:151926` | `7761:157237`, `7761:157239` | 48 (page) |
| Bants rooms list error | **new** `7761:163326` (desktop), `7761:165617` (mobile) | `7761:165614`, `7761:165882` | 40 (inside the alert panel) |
| Bants room page error | **new** `7761:165885` (desktop), `7761:166082` (mobile) | `7761:166079`, `7761:166196` | 48 (page) |
| Bants room posts (feed) error | **new** `7793:168774` (desktop), `7793:168970` (mobile) | `7793:168967`, `7793:169083` | 48 (page) |

In the Groups frames the button sits inside the existing `Error` frame under the message, gap 16; the frames grow by 64px (they hug).

**The six Bants frames are new.** The Bants family had no frame for the rooms-list, room-page or room-posts load errors, so the retry had nowhere to go. All three states are in the code (`BanterPage.tsx` line 373, `BanterRoomPage.tsx` lines 230 to 240 and 354 to 358). Each is a clone of an existing frame, with the archive copy removed from the clone (the originals are untouched):

| Frame id | State | Cloned from | Follows |
|---|---|---|---|
| `7761:163326` | Rooms list, load error, desktop 1440 x 934 | `2256:6802` | `rooms-load-error-after-1280.png` (opened): tint panel, 3px alert-red left bar, navy 500 text "Couldn’t load rooms. Please try again shortly." |
| `7761:165617` | Same, mobile 390 | `5650:8074` | `rooms-error-after-390.png` (opened): same order (hero, search, tabs, error panel, then profile, Trending, Fixtures, Suggested) |
| `7761:165885` | Room page, load error, desktop 1440 x 429 | `7002:55068` | `room-load-error-after-1280.png` (opened): back link, centred secondary text "Couldn’t load this room. Please try again shortly.", 48 tall button |
| `7761:166082` | Same, mobile 390 x 369 | `6998:54688` | the code and the 1280 screenshot; `room-load-error-after-390.png` was not opened |
| `7793:168774` | Room posts load error, desktop 1440 x 842 | `7002:55068` (viewer, not in My Bants) | `room-feed-error-after-1280.png` (opened): the room header, composer with the grey Post, then "Couldn’t load this room’s posts." in secondary 16 and a 48 tall Try again |
| `7793:168970` | Same, mobile 390 x 846 | `6998:54688` | the code and the 1280 screenshot; `room-feed-error-after-390.png` was not opened |

Each has a label above it (`7761:165616`, `7761:165884`, `7761:166081`, `7761:166198`, `7793:168969`, `7793:169085`). They sit below or beside their base frames in free canvas (the page is spread over a very large area; I tested for overlap before placing). Not drawn: the "retrying" (disabled) variant of any of them (no frame has a loading variant of these errors), and the under-16 variant of the messages (the Dev report says it has no retry by design).

Not given a retry: the Groups "Load more error" frames (`7755:148819`, `7755:149649`), because the Load more button is itself the retry and the brief does not list them; the Bants deactivate, add-topics and remove-topic errors, which already carry their own "Try again" (navy dialog and form buttons, kept as they are).

## 8. Items 7 and 8: no change

- **Item 7, report trigger on room rows.** The hit area is not drawn in any frame, so nothing changed. (Rows draw the "Report" text link only.)
- **Item 8, Groups search placeholder at 360 and 320.** The Groups family has no frame at 360 or 320 (desktop 1440, mobile 390), so there is nothing to change.

## 9. Item 10: text audit over both families

Scripted over the 63 Bants frames (2,605 visible text layers) and the 38 Groups frames (717): visible nodes only, nothing under an `ARCHIVED` layer, instance children included.

- **Under 12px:** 0 in both.
- **Outside its frame:** 0 in both. Before this pass it was 6 frames (section 2).
- **Green or red text:** 0 in both. **Secondary text on grey:** 0 in both. **Opacity used for disabled:** 0 in both.
- **Overlapping text:** Groups 0. Bants: 27 frames report overlapping pairs, all deliberate, none changed:
  - 18 are dialogs or sheets drawn over the page behind a scrim, which covers the page text as in the code: the six overlay frames of section 2, `2459:12447`, the desktop deactivate error `7002:55897`, and the ten mobile sheets `6998:54845`, `6999:55020`, `6999:55112`, `6998:54937`, `6999:55368`, `6999:55486`, `6999:55604`, `6999:55725`, `6999:55842`, `6999:55949`.
  - 9 are popovers or menus with no scrim over the composer or the empty-feed line: desktop add-topics `7002:56398`, `7002:56591`, `7002:56786`, `7002:56981`, `7002:57179`, `7002:57373`, `7002:57557` (2 pairs each) and the mobile room menus `6999:54842`, `6999:54930` (1 pair each): the 16 pairs the earlier Bants report listed. The code does the same.
  I did not move any of them; moving a popover off the composer would no longer match the code.
- The new Bants error frames are in the audit (clean).

## 10. Frames restyled (ids unchanged), by change

- **Item 1 (resize):** `2459:7671`, `2459:10083`, `2355:2137`, `2256:8925`, `5651:8166`, `5651:8207`.
- **Item 2 (phone order):** `5650:8074`, `5650:8161`, `5650:8221`, `5650:8314`, `5651:8166`, `5651:8207`, `5803:8917`, `5980:10881`.
- **Item 3 (tab strip, 16):** `2256:6802`, `2459:5234`, `2448:2179`, `2459:7671`, `2459:10083`, `2459:12447`, `2355:2137`, `2256:8925`, `5650:8074`, `5650:8161`, `5650:8221`, `5650:8314`, `5651:8166`, `5651:8207`, `5803:8917`, `5980:10881`. The hidden archive layer of each list frame was moved to height + 400 where the height changed.
- **Items 4 and 5 (Post, disabled text, opacity):** the 42 room frames (`7002:55068`, `7002:55222`, `7002:55385`, `7002:55553`, `7002:55725`, `7002:55897`, `7002:56072`, `7002:56242`, `7002:56398`, `7002:56591`, `7002:56786`, `7002:56981`, `7002:57179`, `7002:57373`, `7002:57557`, `7002:57738`, `7016:60416`, `7016:60582`, `7016:60748`, `7736:148181`, `7736:148410`; mobile `6998:54688`, `6999:54768`, `6998:54762`, `6999:54842`, `6999:54930`, `6998:54845`, `6999:55020`, `6999:55112`, `6999:55207`, `6999:55292`, `6998:54937`, `6999:55368`, `6999:55486`, `6999:55604`, `6999:55725`, `6999:55842`, `6999:55949`, `6999:56053`, `7016:60157`, `7016:60243`, `7016:60329`), the two dialog frames `2355:2137` and `5651:8166`, and the Groups busy frames `7755:148613`, `7755:149550`, `7755:150320`, `7755:150791`, `7755:151492`, `7755:151783`, `7755:152214`, `7755:152530`.
- **Background to white:** the 54 frames with an off-white root: the 42 room frames, the 9 mobile list frames (`5650:8074`, `5650:8161`, `5650:8221`, `5650:8314`, `5651:8166`, `5651:8207`, `5803:8876`, `5803:8917`, `5980:10881`) and the new `7761:165617`, `7761:165885`, `7761:166082`.
- **Item 6:** the six Groups error frames of section 7.

## 11. Archived layers and frames

None this round. No layer was moved into an `ARCHIVED` group and no frame was archived. The old stroke-based tab underline was a stroke property on the tab frames, replaced by the rectangle (not a layer). In the four new frames I removed the cloned `ARCHIVED` layer and, in the two list clones, the room rows and Load more; those are copies in new frames, and the original frames still hold everything.

## 12. Older-name pairs resolved

None. The pairs from the earlier reports stand (`2459:7671` / `2459:10083` / `2459:12447` are the Filter dialog over a list page; "Bants homepage - All feed" and "All Feed — Mobile" are the same state).

## 13. "Figma only" list (drawn in Figma, not in the code)

Nothing new. The earlier lists stand (Bants: the side-card sample content and counts as placeholders; Groups: the six items in section 6 of its report). In the new frames I drew only what the code renders.

## 14. Copy fixes (frame, old text, new text)

None to existing text. New strings, checked against the code: "Couldn’t load rooms. Please try again shortly." (`BanterPage.tsx` line 373), "Couldn’t load this room. Please try again shortly." (`BanterRoomPage.tsx` line 236), "Try again" (the brief). I read no code string that differs from a frame.

## 15. Code screenshots opened and compared

From the fix-round folder `docs/screens/web-social-fixes-bants-groups/` (opened after it landed): `rooms-error-after-1280.png` and `rooms-error-after-390.png` (the new rooms-list error frames and the phone order), `room-load-error-after-1280.png`, `room-feed-error-after-1280.png`, `room-typed-after-390.png` (the full-width mobile Post), `groups-error-after-390.png` (the Groups retry on mobile), `tabs-mine-after-1280.png` (the tab strip: 42 and 87 wide, the green bar). Not opened: every 768, 820 and 1024 image, the `forced-*` images, `*-retry-loading-*`, and the rest.

From the earlier folders (before the fix round landed):

- `docs/screens/web-social-bants/`: `rooms-load-error-after-1280.png`, `room-not-found-after-1280.png`, `room-composer-typed-after-1280.png` and `-390.png`, `room-deactivate-error-after-1280.png`, `rooms-all-after-390.png`.
- `docs/screens/web-social-groups/`: `group-members-error-after-1280.png`.
- Code files read: `BanterPage.css` (tab strip, `.banter-status`, `.banter-status--inline`, the 900px rule), `BanterPage.tsx`, `BanterRoomPage.tsx`, `CommunityPage.css` (`.composer__submit`, its disabled rule), `ReportAction.css` (disabled).
- I viewed my own Figma screenshots of `2459:7671`, `7002:55222`, `6998:54762`, `5650:8074`, `7755:149749`, `7755:151024`, `7761:163326`, `7761:165885` and the tab strip of `2256:6802`.

## 16. Not matched or not checked

- **Item 9 (tablet frames) not done; none exist** (section 0). Nothing was compared with an 820 or 1024 screenshot.
- **Most of the new Dev screenshots were not opened** (9 of 340; section 15). Every frame is built from the code and the brief; only the ones section 15 names were compared with a render. In particular: the Post button, the other disabled-control restyles, the tab strip on every frame, the Groups members and group-page errors at 390, and every overlay frame were not checked against a fix-round image.
- **Retry button width (113, hugging) and placement** follow the screenshots I opened: left-aligned in the alert panel, centred under the message on a page.
- **Item 9 and the Dev tablet screenshots.** The Dev report has 93 tablet frames (768, 820 and 1024) and says it opened 20. Neither family has a Figma frame at those widths; no tablet frame was drawn or compared.
- **Room composer, enabled and typed states not drawn.** Only the empty (disabled) composer exists in the room frames. The enabled state is shown only by the two dialog Posts.
- **Tab strip:** the Community strip draws an underline rectangle on every tab (fill empty on inactive ones); I draw it on the active tab only. The code's underline overlaps the strip rule by 1px; mine sits on it. Hover and focus states are not drawn.
- **The room posts and room page error frames** show an empty composer (the grey Post), not the typed one, because the base frames do.
- **Off-white to white** was applied to every Bants frame whose root was off-white, from the screenshots I opened (list, room, composer); I did not open a screenshot for every state to confirm the page is white in each.
- **Disabled and busy looks** (Cancel while saving, the topics form, the removing chip, the Groups busy buttons) are drawn as grey fill and navy text; the contrast was not scripted. The grey is navy at 15%; navy text on it is well above 4.5:1 by inspection, not measured.
- **Overlapping text** in the 27 overlay frames is reported, not changed (section 9).
- **The Bants older components and the post pages** (`2256:11081`, `5651:8253`, `2459:4841`, `2256:13242`) are outside the id lists and were not touched.
- `Navigation` on the six overflow frames sits at x -1, as it did before; not changed.
- The Build Plan docx has no #724 row. No earlier Decision Log entry is resolved or superseded (this builds on #707 and #710), so no forward pointer was added.

## 17. Decision Log and register numbers

Decision Log #724, build register Section 297 (both pre-assigned; both free on `origin/main` when checked: the last register section on `main` is 293). Written to `docs/build-register.md` (Section 297) and `docs/project-status-log.md`. No counter changed (Figma and docs only, no new B-row).
