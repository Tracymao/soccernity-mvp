# Figma: web social, Bants (premium restyle of the Bants list and room frames)

Decision Log #706, register Section 283. Branch: the harness branch `claude/festive-feynman-7h0szl` (the brief named `figma/web-social-bants`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, copy source, route, schema or colour was changed. No new hue or hex: every fill, stroke and text colour is bound to a `Soccernity Theme` variable, every spacing and radius to `Soccernity Spacing & Radius` where a variable exists (spacing 3, 5, 9 and 13 do not, and were not used).

## 0. What was matched to what (read this first)

- **No Dev screenshots were available, so no code screenshot was opened or compared.** `main` (`124e1b2` when I finished) has no `docs/screens/web-social-bants/` folder and the remote has no Dev branch for this family (`git branch -r` shows only `main` and this branch). Every frame was built from the shipped code itself: `BanterPage.tsx`, `BanterRoomPage.tsx`, `banter/BanterPage.css`, `BanterRoomPage.css`, `BanterRoomControls.css`, `BanterFilterForm.tsx/.css`, `CreateTopicDialog.tsx/.css`, `EmojiPicker.tsx/.css`, `RoomStatusControls.tsx`, `RoomTopicsEditor.tsx`, `AddTopicsSheet.tsx`, `BanterJoinButton.tsx`, `banterData.ts`, `banterFilters.ts`, `ReportAction.css`, `MediaAttach.tsx` and the brief's look values. **So I do not claim any frame matches a screenshot.** Where this report says "follows the code" it means I read the file named above, not that I saw it rendered.
- Look values used (from the brief): controls 48 (search bar, composer input, Create a room, Load more), inline buttons 40 (Filters, Join/Leave, kebab, submit), chips 32 with a 24px remove button, radius 8 controls, 12 rows, cards and menu popovers, 16 composer, aside cards and dialogs, 6 small items, full on pills and chips, avatars round (list-row avatar radius 8, 40px). Control borders `color/border/field`. Titles Montserrat 600, the rest Inter, nothing under 12px. No shadow at rest; menus, popovers, dialogs and sheets use the `elevation/overlay` effect style (the brief's "elevation 2"). Status dot drawn as is (8px, green when active, `color/text/inactive` when not).
- The shipped code is a **room list** (a card per room with avatar, name, scope, member count, Join or Leave, Report), not the post feed the old mock drew. The old mock's replies, views, "Created by", dates, post cards and comment threads have no counterpart in the code. They were archived, not deleted (section 2), and the bodies were redrawn from the code. The code room page is a plain identity block with the composer, with no replies, views or comments.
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
| `5803:8876` | Search Filter — Mobile | `7735:147367` | 633 |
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
| Top-level count | 3036 (the brief's figure; I did not take my own count before the first edit) | **3057** |

The +21 is not all mine. This pass added 2 frames (`7736:148181`, `7736:148410`) and their 2 labels; the rest are frames from the other builders working in this round on the same page (`Message — Inbox (Load more)`, `Community Groups — 13/14 …`, the Admin two-factor frames and others, all ids near `6900:` to `7736:`). Because the first 2027 ids are unchanged and in order, the hash holds.

Scripted audit over every frame that holds an `ARCHIVED — pre-premium layers (2026-12-04)` child (74 frames, 2,559 visible text layers, of which 17 frames, the emails and the guardian email blocks, belong to another pass): **no visible text under 12px.** No text outside its frame except in six frames where the page behind a scrim is longer than the frame (`2459:7671`, `2459:10083`, `2256:8925`, `2355:2137`, `5651:8166`, `5651:8207`): the frame clips it, as a viewport would, and the scrim covers it. **Overlaps**: none between normal content. Sixteen text pairs overlap on purpose, where a popover or menu sits over page content with no scrim: the two mobile room-menu frames (`6999:54842`, `6999:54930`) and seven desktop add-topics frames (`7002:56398`, `7002:56591`, `7002:56786`, `7002:56981`, `7002:57179`, `7002:57373`, `7002:57557`) (the popover covers the composer or the empty-feed line). The code does the same. I did not change them.

## 8. Not matched or not checked

- **No code screenshot was opened for any frame** (none existed). Nothing here is checked against a render of the shipped page; it is checked against the code files and the brief only.
- I viewed my own Figma screenshots for the list pages and for desktop and mobile room frames, including `2459:7671`, `6999:55368` and `6999:54842`. Not every frame was viewed: for example `7002:55385`, `7002:55553` and `7002:55897` and most of the 21 mobile room frames were checked by script and layout values only.
- Mobile single-column order (left column, centre, right column) follows the CSS and DOM order; I did not check it against a rendered page.
- "Joined" with a check versus "Leave": the code's `BanterJoinButton.tsx` shows Join or Leave (outline); I drew Leave for joined rows and did not draw a separate "Joined" state, though the brief mentions one. If the founder wants a "Joined" label this is a code question, not a Figma one.
- `PostCard` in the room feed (Community family) and the post page and post-menu component were not touched (outside the list).
- Busy and error states beyond those the code lists (deactivate saving and error, add topics saving, could not save, name not accepted, existing topics loading and failed, remove topic removing and could not remove) were not drawn.
- The nav instance variants differ between some old frames (signed-in avatar versus not); I left each frame's nav instance as it was.
- Tablet frames: none exist in the Bants family; none drawn.
- Build Plan docx: no row was added for #706 (the docx is not edited by this pass). No earlier Decision Log entry is resolved or superseded, so no forward pointer was needed.
- The brief says to open a PR; the harness instruction for this session says not to unless the user asks, so none was opened.
