# Figma: web social, Bants (premium restyle of the Bants list and room frames)

Decision Log #707, register Section 284 (renumbered from #706 / Section 283 when `main` took those for the Dev half, `docs/web-social-bants-report.md`). Branch: the harness branch `claude/festive-feynman-7h0szl` (the brief named `figma/web-social-bants`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, copy source, route, schema or colour was changed. No new hue or hex: every fill, stroke and text colour is bound to a `Soccernity Theme` variable, every spacing and radius to `Soccernity Spacing & Radius` where a variable exists (spacing 3, 5, 9 and 13 do not, and were not used).

## 0. What was matched to what (read this first)

- **The Dev screenshots were not on `main` when I built the frames, so the frames were built from the code files and the brief. They landed on `main` (`docs/screens/web-social-bants/`, 294 files) while the PR was open. I then opened 5 of them and compared** (section 7a). I did not open the other 289. Where the code files were read for the build, that is not a comparison with a render; only section 7a is.
- Code files read for the build: `BanterPage.tsx`, `BanterRoomPage.tsx`, `banter/BanterPage.css`, `BanterRoomPage.css`, `BanterRoomControls.css`, `BanterFilterForm.tsx/.css`, `CreateTopicDialog.tsx/.css`, `EmojiPicker.tsx/.css`, `RoomStatusControls.tsx`, `RoomTopicsEditor.tsx`, `AddTopicsSheet.tsx`, `BanterJoinButton.tsx`, `banterData.ts`, `banterFilters.ts`, `ReportAction.css`, `MediaAttach.tsx`. The Dev CSS changed after I read it (Dev report `docs/web-social-bants-report.md`); I re-read none of it beyond what the five screenshots show and the status-dot CSS.
- Look values used (from the brief): controls 48 (search bar, composer input, Create a room, Load more), inline buttons 40 (Filters, Join/Leave, kebab, submit), chips 32 with a 24px remove button, radius 8 controls, 12 rows, cards and menu popovers, 16 composer, aside cards and dialogs, 6 small items, full on pills and chips, avatars round (list-row avatar radius 8, 40px). Control borders `color/border/field`. Titles Montserrat 600, the rest Inter, nothing under 12px. No shadow at rest; menus, popovers, dialogs and sheets use the `elevation/overlay` effect style (the brief's "elevation 2"). Status dot drawn as is (8px, green when active, `color/text/inactive` when not).
- The shipped code is a **room list** (a card per room with avatar, name, scope, member count, Join or Leave, Report), not the post feed the old mock drew. The old mock's replies, views, "Created by", dates, post cards and comment threads have no counterpart in the code. They were archived, not deleted (section 2), and the bodies were redrawn from the code. The code room page is an identity block, the topics, the Add to My Bants button, a composer, and then the room feed, where each post is the Community `PostCard` (author, Follow, Report, likes, comments, Save). **I wrongly said earlier that the room page has no replies or comments; the Dev screenshot `room-creator-controls-after-1280.png` shows post cards.** My room frames draw the empty feed state only ("No posts in this room yet."); the posts state is not drawn here (PostCard belongs to the Community family).
- The desktop layout is the code's 260 / 1fr / 260 grid at max-width 1160 (left column 260, centre 592, right column 260, gaps 24). Below 900px the code is a single column in DOM order (left column, centre, right column); the mobile frames follow that order.

## 1. Frames restyled in place (ids kept), 57

Each old layer set is hidden inside a frame named `ARCHIVED — pre-premium layers (2026-12-04)`, moved to `y = old height + 400` inside its own frame, `visible = false`. Nothing was deleted. The "Layers" column is how many direct children moved into that archive frame.

### 1a. Bants list, desktop (8)

| Frame id | Name (old name kept) | Archive id | Layers | Height now | What the frame now shows |
|---|---|---|---|---|---|
| `2256:6802` | Bants homepage - All feed | `7734:147968` | 52 | 1148 | All tab, six room rows, Load more |
| `2459:5234` | Bants homepage - User's own created bants | `7734:148441` | 52 | 928 | My Bants tab, "Filter your rooms by name" |
| `2448:2179` | Bants - search result | `7734:148570` | 89 | 928 | "Result showing for “Arsenal” (3)" line, three rooms |
| `2459:7671` | Bants homepage - search filter | `7734:148712` | 54 | 900 | Filter dialog open over the All list |
| `2459:10083` | Bants homepage - search filter - categories - All feed | `7734:148938` | 54 | 900 | Filter dialog, Categories row, over All |
| `2459:12447` | Bants homepage - search filter - categories - User's own | `7734:149164` | 54 | 900 | Same dialog over My Bants |
| `2355:2137` | Bants - create topic | `7734:149340` | 55 | 900 | Create room dialog |
| `2256:8925` | Bants - create topic with attachment | `7734:149545` | 59 | 900 | Create room dialog with the emoji picker open in flow (the code puts the picker in flow, not as a popover) |

### 1b. Bants list, mobile (9)

Root frames are vertical auto-layout (Navbar + Content), as before. Each archived the old content group (1 layer).

| Frame id | Name | Archive id | Height now |
|---|---|---|---|
| `5650:8074` | All Feed — Mobile | `7735:146535` | 2810 |
| `5650:8161` | User's Own Created Bants (My Bants) — Mobile | `7735:146714` | 2074 |
| `5650:8221` | Search Filter (Categories) — Mobile | `7735:146843` | 2122 |
| `5650:8314` | Search Result — Mobile | `7735:147117` | 2278 |
| `5651:8166` | Create Topic — Mobile | `7735:147416` | 844 |
| `5651:8207` | Create Topic with Attachment — Mobile | `7735:147622` | 844 |
| `5803:8876` | Search Filter — Mobile | `7735:147367` | 793 (was 633; buttons stacked, see 7a) |
| `5803:8917` | No Results (Empty State) — Mobile | `7735:147259` | 1856 |
| `5980:10881` | Search Filter (Categories) — My Bants — Mobile | `7735:146979` | 2180 |

### 1c. Room page, desktop (19)

Archive column is the id of the `ARCHIVED …` layer inside the frame (layers moved in brackets). Heights of the add-topics frames were extended so the popover bottom plus 40px fits (863, 923, 891, 799).

| Frame id | State | Archive id (layers) | Height |
|---|---|---|---|
| `7002:55068` | Viewer, not in My Bants | `7735:155024` (2) | 774 |
| `7002:55222` | Creator, controls visible | `7735:155062` (2) | 774 |
| `7002:55385` | Creator, room menu (deactivate) | `7735:155110` (3) | 774 |
| `7002:55553` | Deactivate, confirm | `7735:155161` (4) | 774 |
| `7002:55725` | Deactivate, saving | `7735:155218` (4) | 774 |
| `7002:55897` | Deactivate, error | `7735:155275` (4) | 774 |
| `7002:56072` | Creator, room inactive, menu (reactivate) | `7735:155334` (3) | 792 |
| `7002:56242` | Viewer, room inactive | `7735:155387` (2) | 784 |
| `7002:56398` | Add topics, default | `7735:155427` (3) | 863 |
| `7002:56591` | Add topics, one typed and one picked | `7735:155500` (3) | 863 |
| `7002:56786` | Add topics, saving | `7736:147639` (3) | 863 |
| `7002:56981` | Add topics, could not save | `7736:147713` (3) | 923 |
| `7002:57179` | Add topics, name not accepted | `7736:147789` (3) | 891 |
| `7002:57373` | Add topics, existing topics loading | `7736:147863` (3) | 799 |
| `7002:57557` | Add topics, existing topics did not load | `7736:147930` (3) | 799 |
| `7002:57738` | Creator, no topics yet | `7736:147994` (2) | 774 |
| `7016:60416` | Remove topic, default (W8) | `7736:148035` (2) | 774 |
| `7016:60582` | Remove topic, removing (W8) | `7736:148083` (2) | 774 |
| `7016:60748` | Remove topic, could not remove (W8) | `7736:148131` (2) | 810 |

### 1d. Room page, mobile (21)

Overlay frames (dialogs and sheets) are cropped to the 780px viewport with the sheet at the bottom edge and a scrim behind; the others are 830 to 866 tall. Roots are vertical auto-layout; scrims, sheets and menus are `layoutPositioning = ABSOLUTE`.

| Frame id | State | Archive id (layers) | Height |
|---|---|---|---|
| `6998:54688` | Viewer, not in My Bants | `7736:149168` (1) | 830 |
| `6999:54768` | Viewer, in My Bants | `7736:149206` (1) | 830 |
| `6998:54762` | Creator, controls visible | `7736:149244` (1) | 830 |
| `6999:54842` | Creator, room menu (deactivate) | `7736:149292` (2) | 830 |
| `6999:54930` | Creator, room menu (reactivate) | `7736:149343` (2) | 854 |
| `6998:54845` | Deactivate, confirm | `7736:149396` (3) | 780 |
| `6999:55020` | Deactivate, saving | `7736:149453` (3) | 780 |
| `6999:55112` | Deactivate, error | `7736:149510` (3) | 780 |
| `6999:55207` | Creator, room inactive | `7736:149569` (1) | 854 |
| `6999:55292` | Viewer, room inactive | `7736:149619` (1) | 854 |
| `6998:54937` | Add topics, default | `7736:149659` (3) | 780 |
| `6999:55368` | Add topics, one typed and one picked | `7736:149734` (3) | 780 |
| `6999:55486` | Add topics, saving | `7736:149810` (3) | 780 |
| `6999:55604` | Add topics, could not save | `7736:149886` (3) | 780 |
| `6999:55725` | Add topics, name not accepted | `7736:149964` (3) | 780 |
| `6999:55842` | Add topics, existing topics loading | `7736:150040` (3) | 780 |
| `6999:55949` | Add topics, existing topics did not load | `7736:150109` (3) | 780 |
| `6999:56053` | Creator, no topics yet | `7736:150175` (1) | 830 |
| `7016:60157` | Remove topic, default (W8) | `7736:150216` (1) | 830 |
| `7016:60243` | Remove topic, removing (W8) | `7736:150264` (1) | 830 |
| `7016:60329` | Remove topic, could not remove (W8) | `7736:150312` (1) | 866 |

## 2. Archived layers and frames

- Every restyled frame above holds one `ARCHIVED — pre-premium layers (2026-12-04)` child (ids in the tables), hidden and moved to `y = old height + 400`. 57 archive layers, all hidden. What they hold: the old post cards, reply and view counters, "Created by …", the comment thread and composer, the old footer and the old side-card and header content that differed from the code.
- Two whole frames were already archived by an earlier pass and stay as they were: `6999:56133` (mobile) and `7002:57898` (desktop), both "SCOPE OPEN, remove a topic (no endpoint…)". The W8 remove-topic frames above (`7016:*`) are the live versions of that state.
- **No frame was deleted or archived whole in this pass.**
- The old footer (Terms of Service, Contact Us, Privacy, © 2022) was archived on the list frames: `router.tsx` and `FooterLayout.tsx` state that Banter has no footer.

## 3. New frames (2)

Both are desktop room-page states the code can reach and the family lacked. Neither follows a code screenshot (none was available); both follow `BanterRoomPage.tsx` and `BanterJoinButton.tsx` as read.

| Frame id | State | Follows |
|---|---|---|
| `7736:148181` | Room Page — Desktop — Viewer, in My Bants (joined, "In My Bants" tint bar, no controls) | `BanterRoomPage.tsx` / `BanterJoinButton.tsx` joined state; same layout as `7002:55068` |
| `7736:148410` | Room Page — Desktop — Creator, room inactive | `RoomStatusControls.tsx` inactive state; same layout as `7002:56072` without the menu open |

Each has a `Label — D…` text node beside it, in the same style as the family's other labels.

## 4. Older-name pairs resolved

- Desktop "search filter" `2459:7671`, "search filter - categories - All feed" `2459:10083` and "…- User's own" `2459:12447`: all three are the **Filter dialog** (`BanterFilterForm`) over a list page. The first is over All; the other two are the same dialog over All and over My Bants. The Categories row (All, Club, League, Country, Topic pills) is part of every dialog; the old name only said which tab sat behind it.
- Mobile "Search Filter" `5803:8876` is the dialog on its own; "Search Filter (Categories)" `5650:8221` and its My Bants twin `5980:10881` are **list pages with an applied "League" chip**, a "Clear all" link and the count line. The My Bants twin carries the code's inline "Filters apply to All rooms." status.
- "No Results (Empty State)" `5803:8917` is the code's empty row ("No rooms match that search." on All, "You haven't joined any rooms yet." on My Bants).
- "Create topic with attachment" (desktop `2256:8925`, mobile `5651:8207`) is the Create room dialog with the **emoji picker open**, in flow.
- "Bants homepage - All feed" and "All Feed — Mobile" are the same state as the code's All tab. The code is a room list, not a feed; names were kept so ids and references stay stable.

## 5. "Figma only" (drawn in Figma, not in the code)

- Side-card content: Trending News (Ronaldo, Manchester United, Alex Ferguson), Fixtures, Suggested accounts, and the profile card's name and "View profile". The code renders these as sample content too, and each card carries a "Sample content" note, so I kept the note. Frames: all list frames in 1a and 1b.
- The profile card's Followers / Posts / Following show "—" with "Follower/post counts aren't part of Bants yet." as in the code; they are placeholders, not data.
- Nothing from the old mock (replies, views, created-by, comments) was kept; it is archived only.
- Code-only items drawn: Filters (n) button, active-filter chips with Clear all, the result line, the inline status, Load more, the "In My Bants" bar, status dot, the deactivate, reactivate and add-topics flows and the remove-topic states.

## 6. Copy fixes (old text in the Figma frame, new text from the code)

Counts are the number of archived text layers that carried the old text; the new text is what the live frames now say.

| Frame(s) | Old text | New text |
|---|---|---|
| All desktop list frames (8 × `1a`) | "Search Banter" (11 layers) | "Search rooms by name" (All), "Filter your rooms by name" (My Bants) |
| `1a` and `1b` | "Have Fun, Create and Engage in Conversations around your favourite teams…" | "Have fun, create and engage in conversations around your favourite teams, events and players." |
| `1a`, `2355:2137`, `2256:8925` | "Create New Topic" (6) | "Create a room" (button) per `BanterPage.tsx` line 288; the dialog keeps the code's own title |
| `1a` | "FILTER BY CATEGORY" (2) | "Categories" |
| `2448:2179`, `5650:8314` | "Result showing for Arsernal" | "Result showing for “Arsenal” (3)" |
| Room page frames | "‹  Banter Rooms" (19) | "← Bants" back link |
| Room page frames | "Write a comment…" (19), "Add your reply…" (21), "Reply" (40) | the code composer placeholder "Say something to <room name>…" and a "Post" button |
| Room page frames | "12k Replies · 30k Views" and similar, "Created by ArsenalChief", dates | removed (not in the code) |
| List rows | the old post-card titles ("Kane joins 250 club after heading Spurs past Wolves") | room names from the code's `banterData.ts` sample rooms ("English Premier League Room" etc.) |
| Room page, add-topics sheets | none in the old frames | "Add topics", "Topic", "Or pick an existing topic", "Show more topics", "Add 2 topics", "Cancel" |

The five `[COPY PENDING LEGAL REVIEW]` tag chips found in the old frames (archived layers) are not in the code and were not redrawn. I added none.

## 7. Standing check

| Check | Before | After |
|---|---|---|
| Hash of the first 2027 top-level ids (without `7230:71662`), djb2-xor | not recorded at the start; the brief gives 1857274486 | **1857274486** (matches) |
| Queue `5794:8710` | 1100 × 620 | **1100 × 620** |
| Top-level count | 3036 (the brief's figure; I did not take my own count before the first edit) | **3109** at the last check (3057 earlier; other builders keep adding frames) |

The rise is not mine. I added 2 frames (`7736:148181`, `7736:148410`) and their 2 labels; the rest are frames from the other builders working in this round on the same page (`Message — Inbox (Load more)`, `Community Groups — 13/14 …`, the Admin two-factor frames and others, all ids near `6900:` to `7736:`). Because the first 2027 ids are unchanged and in order, the hash holds.

Scripted audit over every frame that holds an `ARCHIVED — pre-premium layers (2026-12-04)` child (74 frames, 2,559 visible text layers, of which 17 frames, the emails and the guardian email blocks, belong to another pass): **no visible text under 12px.** No text outside its frame except in six frames where the page behind a scrim is longer than the frame (`2459:7671`, `2459:10083`, `2256:8925`, `2355:2137`, `5651:8166`, `5651:8207`): the frame clips it, as a viewport would, and the scrim covers it. **Overlaps**: none between normal content. Sixteen text pairs overlap on purpose, where a popover or menu sits over page content with no scrim: the two mobile room-menu frames (`6999:54842`, `6999:54930`) and seven desktop add-topics frames (`7002:56398`, `7002:56591`, `7002:56786`, `7002:56981`, `7002:57179`, `7002:57373`, `7002:57557`) (the popover covers the composer or the empty-feed line). The code does the same. I did not change them.

## 7a. Dev screenshots opened and compared (5 of 294)

Opened from `docs/screens/web-social-bants/` after they landed on `main`, each against the Figma frame named. Sample data (room names, member counts, the signed-in name) differs by design and is not counted as a difference.

| Dev screenshot | Figma frame | Result |
|---|---|---|
| `rooms-all-after-1280.png` | `2256:6802` | Same structure: hero, search bar 48 with Filters 40, All and My Bants tabs with a green underline, room rows with a 40 avatar, Join or Leave 40, Report, Load more 48, the three side cards. Differences: the inactive status dot is a ring in the code and was a grey fill here (**fixed**, section 7b); the code has eight rows and the frame six; the header nav icons differ (not fixed, section 8). |
| `join-joined-after-1280.png` | `2256:6802` | The joined row shows **Leave** (outline), so the Leave state I drew is right. The code also shows a darker navy border on the row just joined; that row state is not drawn. |
| `filter-open-after-1280.png` | `2459:7671` | Same dialog contents and order: Filter, Categories pills, Date From and To, Tag, Search, then Search, Clear all and Cancel. Differences: the selected category pill has a check in the code (**fixed** on `2459:7671`, `2459:10083`, `2459:12447`); the code dialog sits near the top of the page (about y 184 of 900) and mine is vertically centred (not fixed); the date fields show the browser's `mm/dd/yyyy` and a calendar icon, mine show `dd/mm/yyyy` and no icon (not fixed). |
| `filter-open-after-390.png` | `5803:8876` | The code wraps the category pills onto two rows and stacks Search, Clear all and Cancel at full width, 48 tall. Fixed here: pills now wrap, the three buttons are stacked at 48, frame height 633 to 793. Not fixed: the code insets the form about 52px from the edge (mine 20), and the Back link has a green underline. |
| `room-creator-controls-after-1280.png` | `7002:55222` | Same order: back link, avatar 72 with the dot and title, scope and members, topic chips with remove and the dashed Add topic, the Add to My Bants button right-aligned, divider, Room feed title, composer. Differences, **not fixed**: the code shows an optional description line under the title; the code composer is a taller textarea (about 92) and mine a 48 input; the code is the not-joined creator and shows the outline "+ Add to My Bants", while my `7002:55222` shows the joined "In My Bants" bar (a different, valid state; `7002:55068` is the not-joined one); the code feed shows post cards below the composer, which I do not draw. |

## 7b. Changes made after comparing

- Status dot (all 59 touched or new frames, 69 active and 37 inactive dots, none under `ARCHIVED`): inactive is now a ring (no fill, 2px inside stroke bound to `color/border/field`), active gets a 1px hairline in the same colour, as `.banter-status-dot--active` and `--inactive` in `BanterPage.css` say.
- Selected category pill gets a check in the Filter dialog on `2459:7671`, `2459:10083`, `2459:12447` and `5803:8876`.
- `5803:8876`: category pills wrap, three buttons stacked at 48, frame hugs the content (793 tall), archive layer `7735:147367` moved to y 1193. While doing this I first altered the wrong `Actions` group (the navbar's) and restored it from the sibling frame `5803:8917` (gap 18, icons 24, 25 x 22 and 32, fixed size, hug); the navbar now measures 121 x 32 against 117 x 32 on the sibling, a 4px difference I did not chase.
- The standing check was re-run after these edits: hash 1857274486, Queue 1100 x 620, no text under 12px in `5803:8876`. The full frame audit of section 7 was not re-run after the dot and chip edits.

## 8. Not matched or not checked

- **289 of the 294 Dev screenshots were not opened**, including every other room-page state (menu, deactivate, add topics, remove topic), the emoji picker, create room, the empty and error states and all 820px frames. Those frames were checked against the code files only, not against a render.
- Open differences from section 7a, not fixed: filter dialog position and date field look (desktop), mobile filter side inset and Back link underline, optional room description line not drawn, room composer as a textarea (code about 92 tall, frame 48), the room feed with post cards (Community `PostCard`) not drawn, the darker border on a just-joined row, the header nav icons (the frames keep the older nav instance; the code has ten icons and a "TA" avatar), eight rows in the code list against six drawn.
- Dev CSS details I have not verified frame by frame: the "Inactive" pill text colour (code moved it to primary navy; I drew secondary), hover, focus and press states, entrance motion (not a Figma matter), dialog buttons radius 8 (drawn at 8).
- I viewed my own Figma screenshots for the list pages and for room frames, including `2459:7671`, `5803:8876`, `6999:55368` and `6999:54842`. Not every frame was viewed: for example `7002:55385`, `7002:55553` and `7002:55897` and most of the 21 mobile room frames were checked by script and layout values only.
- Mobile single-column order (left column, centre, right column) follows the CSS and DOM order; it was not checked against a rendered page.
- "Joined": the code shows Leave on a joined row (confirmed by `join-joined-after-1280.png`); no separate "Joined" label exists. The Dev report lists "a check on the list's Leave state" as not built.
- `PostCard`, the post page and the post-menu component were not touched (outside the list).
- Busy and error states beyond those the code lists were not drawn. Tablet frames: none exist in the Bants family; none drawn.
- Build Plan docx: no row was added for #707 (the docx is not edited by this pass). No earlier Decision Log entry is resolved or superseded, so no forward pointer.
- The brief says to open a PR; the harness rule said not to unless asked. The user then said to go ahead, and the PR is [Tracymao/soccernity-mvp#1096](https://github.com/Tracymao/soccernity-mvp/pull/1096).
