# Tablet review of Bants and Groups (Dev only)

Branch `sprint-6/web-social-tablet-bants-groups`. Decision Log #779, register row B-407, register Section 327 (see "Numbering" below). Web CSS, one test, docs and screenshots. No component, copy, route, API call or safeguarding behaviour changed.

## 1. What this pass did

The earlier round (Decision Log #722, `docs/web-social-fixes-bants-groups-report.md`) opened 20 of 93 tablet frames one at a time. This pass drew every Bants and Groups page and state at 768, 820 and 1024 from `main`, opened every one at full size (a few identical ones excepted, counted below), fixed what was wrong in the Bants and Groups sheets, then drew the same states again at 768, 820, 1024, 1280 and 390.

Defects found and fixed (all CSS):

| # | Where | Found | Fix |
|---|---|---|---|
| D1 | Bants list, 701 to 900px wide (768 and 820 tablets) | Each room was drawn as a stacked phone card in a 700px column: Join or Leave stretched to about 660 to 700px, Report on its own line, row about 110px tall. | Side by side again from 900px down to 701px: row layout, Join 96px wide at the right. 700px and under keeps the stacked phone row. |
| D2 | Bants list, any width | An unbroken room name (78 characters) ran to the card edge at 768, and at 1024 ran 260px out of the card over the right column. At 390 it made the page 728px wide. | `.banter-room__name` can shrink and breaks anywhere. |
| D3 | Add topics popover, 1024 and up | The popover was 320px wide, its input 272px, so the 16px placeholder was cut at "Transfer w". | Popover 400px wide (input 352px); inputs cut with an ellipsis if still too narrow. |
| D4 | Groups cards and group page, 768, 820, 390 | A long unbroken city or position pushed its chip out of the card and made the page wider than the screen (800 at 768, 828 at 820, 460 and 556 at 390). | Chips wrap inside their card. |
| D5 | Bants list, every width | Two tap targets under 44: the "All" tab was 42px wide, the room link 40px tall. | 44px hit areas (nothing drawn, no pixel moves). |

## 2. Numbering

The brief pre-assigned Decision Log #747 and register Section 314. Both are already taken on `main` (TRN-3A has #746 to #757; Section 314 is another pass). The branch was first numbered #773, B-405 and Section 321 (the last on `main` then were #772 and Section 320). While the PR was open `main` moved to #778, B-406 and Section 326 (APPSHELL A1 to A4), so after merging `main` in, this pass uses **Decision Log #779, register row B-407 and Section 327**. The screenshots were drawn from the earlier base, so the shell parts of them (header, drawer, back-to-top) predate APPSHELL A1 to A4; only the Bants and Groups content is what this pass reviews.

The brief names the Groups sheet as `pages/groups/**`. That folder does not exist; the Groups sheet is `apps/web/src/pages/community-groups/CommunityGroupsPage.css` and I treated that as the file the brief meant.

## 3. Counts

- Screenshots in `docs/screens/web-social-tablet-bants-groups/`: 480. BEFORE at 768, 820, 1024: 144 (`<state>-<width>.png`). BEFORE at 1280 and 390: 96 (`<state>-before-<width>.png`). AFTER at the five widths: 240 (`<state>-after-<width>.png`). 48 states: 31 Bants (rooms list and room page) and 17 Groups.
- BEFORE tablet shots (144): **138 opened one at a time at full size.** 6 were not opened a second time because they have the same bytes (md5) as a file I had opened: `tabs-all-768/820/1024` equals `rooms-loaded-*`, and `tabs-mine-after-resize-768/820/1024` equals `tabs-mine-*`. None were seen only on a contact sheet.
- AFTER shots (240): 207 have the same bytes as their BEFORE shot (for 768, 820 and 1024 that is a shot I opened; for 1280 and 390 it is a BEFORE shot that I never opened by itself). 33 differ. **Of the 33 that differ, 27 were opened one at a time at full size and 6 were not** (3 differ only in the header logo pixels, 3 show the same layout as a sibling I opened; listed below). **The 87 AFTER shots at 1280 and 390 that are identical to their BEFORE were seen only on contact sheets** (8 sheets, each page cropped to its first 900px and scaled to 190 to 420px wide; nothing on them was readable below the headings). I did not open those 87 at full size.
- BEFORE at 1280 and 390 (96 files): none opened one at a time. 87 of them have the same bytes as an AFTER shot that I saw on a contact sheet; the other 9 are the states this pass changed, and for those I have the harness numbers (page width) and the AFTER shot, not a look at the BEFORE.
- Totals: **165 files opened one at a time at full size** (138 BEFORE tablet + 20 AFTER tablet + 7 AFTER at 1280 and 390). **87 AFTER shots at 1280 and 390 seen only on a contact sheet.** **6 changed AFTER shots not opened** (section 5). The remaining files are byte-identical to a file counted above.

## 4. Per-screenshot lines: BEFORE (from `main`), 768, 820, 1024

D1 to D3 are the defects above. "Harness hover" means the mouse the harness leaves on screen; it is not a defect.

- `rooms-loading-768.png`: ok
- `rooms-loading-820.png`: ok
- `rooms-loading-1024.png`: ok
- `rooms-loaded-768.png`: DEFECT D1 - each room is a stacked phone card in a 700px column: Join/Leave stretched to ~660px wide, Report on its own line (row height 110px vs 70px at 1280)
- `rooms-loaded-820.png`: DEFECT D1 same (Join 700px wide)
- `rooms-loaded-1024.png`: ok (rooms column 456px, stacked row by the earlier 1100px rule, names on one line; Join 418px wide is by design)
- `rooms-chips-768.png`: D1 again; chips (League x, "arsenal" x, Clear all) fit on one line, 24px tall; first row shows hover/focus from the harness mouse, not a defect
- `rooms-chips-820.png`: D1 again; chips ok
- `rooms-chips-1024.png`: ok (chips on one line in the 456px column, stacked rows by design)
- `rooms-error-768.png`: ok (error panel left aligned with the Try again button under its text, 40px tall, red 3px bar)
- `rooms-error-820.png`: ok
- `rooms-error-1024.png`: ok (panel fills the 456px column)
- `rooms-error-load-more-768.png`: D1 again; Load more (48px) and its error panel fit; AppShell back-to-top circle sits over the first letter of "Trending News" (shell, not mine, see Noted)
- `rooms-error-load-more-820.png`: D1 again; same back-to-top overlap (shell)
- `rooms-error-load-more-1024.png`: ok (Load more full width of the 440px column, error under it)
- `rooms-retry-loading-768.png`: ok (Try again disabled: navy text on grey fill, error text kept)
- `rooms-retry-loading-820.png`: ok
- `rooms-retry-loading-1024.png`: ok
- `rooms-retry-failed-768.png`: ok (same as rooms-error; button re-enabled)
- `rooms-retry-failed-820.png`: ok
- `rooms-retry-failed-1024.png`: ok
- `rooms-under16-768.png`: ok (message in the same panel, no Try again by design, 3px red bar)
- `rooms-under16-820.png`: ok
- `rooms-under16-1024.png`: ok
- `tabs-all-768.png`: same bytes (md5) as rooms-loaded-768.png, so not opened a second time. Verdict as for rooms-loaded-768. Underline measured: bar x0 w42 = tab x0 w42.
- `tabs-all-820.png`: same bytes (md5) as rooms-loaded-820.png, so not opened a second time. Verdict as for rooms-loaded-820. Underline measured: bar x0 w42 = tab x0 w42.
- `tabs-all-1024.png`: same bytes (md5) as rooms-loaded-1024.png, so not opened a second time. Verdict as for rooms-loaded-1024. Underline measured: bar x0 w42 = tab x0 w42.
- `tabs-mine-768.png`: D1 again; underline measured at x49 w87 exactly under My Bants (tab x49 w87); the tab's green tint is the harness mouse hover
- `tabs-mine-820.png`: D1 again; underline aligned (x49 w87)
- `tabs-mine-1024.png`: ok; underline aligned
- `tabs-mine-after-resize-768.png`: same bytes (md5) as tabs-mine-768.png (resize to 1024 or 820 and back), so not opened a second time. Underline stays aligned (x49 w87).
- `tabs-mine-after-resize-820.png`: same bytes (md5) as tabs-mine-820.png (resize to 1024 or 820 and back), so not opened a second time. Underline stays aligned (x49 w87).
- `tabs-mine-after-resize-1024.png`: same bytes (md5) as tabs-mine-1024.png (resize to 1024 or 820 and back), so not opened a second time. Underline stays aligned (x49 w87).
- `rooms-filter-dialog-768.png`: ok (full-screen filter panel, fields 664px wide, chips on one row, three full-width 52px buttons, nothing off screen)
- `rooms-filter-dialog-820.png`: ok (same panel, 716px wide fields)
- `rooms-filter-dialog-1024.png`: ok (centred modal 480px wide, y 184-716 inside the 900px viewport; the overlay only shades the first 900px of the full-page capture, a screenshot artefact of a fixed overlay)
- `rooms-create-dialog-768.png`: ok (bottom sheet across the full 768px, anchored to the viewport bottom, title field 48px, Post disabled grey with navy text; sheet is wide but intentional at 820 and under)
- `rooms-create-dialog-820.png`: ok (same)
- `rooms-create-dialog-1024.png`: ok (centred modal 440px, y 181-719 inside the viewport, Post right aligned)
- `rooms-long-names-768.png`: DEFECT D2 - the 78-character unbroken room name runs to the card's right edge (x=728 of a 736 edge, no padding), spaced long name wraps onto 2 lines fine; D1 again
- `rooms-long-names-820.png`: D2 borderline (unbroken name ends 8px inside the card), spaced name wraps on 2 lines; D1 again
- `rooms-long-names-1024.png`: DEFECT D2 - unbroken name is not wrapped or clipped and runs out of the card, 260px over the right column ("Everywhere_2026" paints over the Suggested card); spaced name wraps on 3 lines
- `rooms-empty-768.png`: ok (centred secondary-grey "No rooms match that search." 16px; no Try again needed)
- `rooms-empty-820.png`: ok
- `rooms-empty-1024.png`: ok
- `rooms-load-more-768.png`: D1 again; Load more 48px, full column width, fine
- `rooms-load-more-820.png`: D1 again; Load more fine
- `rooms-load-more-1024.png`: ok; Load more under the 8th room, fine
- `room-feed-loaded-768.png`: ok (In My Bants 40px bar full width, composer 48px Post, post cards with Follow/Report inside, 48-char unbroken username fits beside Follow)
- `room-feed-loaded-820.png`: ok
- `room-feed-loaded-1024.png`: ok (760px column, In My Bants right aligned by the 900px rule)
- `room-empty-768.png`: ok ("No posts in this room yet." centred secondary grey, composer intact)
- `room-empty-820.png`: ok
- `room-empty-1024.png`: ok
- `room-creator-768.png`: ok (kebab beside the title, topic pills with x and dashed + Add topic on one row)
- `room-creator-820.png`: ok
- `room-creator-1024.png`: ok
- `room-typed-768.png`: ok (Post navy fill, white text, textarea focus ring 2px navy)
- `room-typed-820.png`: ok
- `room-typed-1024.png`: ok
- `room-sending-768.png`: ok (Posting... grey fill navy text, nothing shifts)
- `room-sending-820.png`: ok
- `room-sending-1024.png`: ok
- `room-composer-error-768.png`: ok (error bar inside the composer card under the buttons, red 3px bar, text navy; the word "boom" is my mock's server message)
- `room-composer-error-820.png`: ok
- `room-composer-error-1024.png`: ok
- `room-load-error-768.png`: ok (message and Try again centred on the page, 48px button, Back link top left)
- `room-load-error-820.png`: ok
- `room-load-error-1024.png`: ok
- `room-feed-error-768.png`: ok (centred secondary-grey message and a centred Try again under the composer)
- `room-feed-error-820.png`: ok
- `room-feed-error-1024.png`: ok
- `room-retry-loading-768.png`: ok (Try again disabled grey, centred)
- `room-retry-loading-820.png`: ok
- `room-retry-loading-1024.png`: ok
- `room-feed-retry-loading-768.png`: ok (disabled grey Try again, composer intact)
- `room-feed-retry-loading-820.png`: ok
- `room-feed-retry-loading-1024.png`: ok
- `room-creator-menu-768.png`: ok (kebab 36px visible with 44 hit area, "Deactivate room" popover 200px wide opens under the kebab and covers the description's end, normal popover overlap, inside the screen)
- `room-creator-menu-820.png`: ok
- `room-creator-menu-1024.png`: ok
- `room-add-topics-768.png`: ok (bottom sheet across 768px, 48px input, chips, Add topic grey disabled, Cancel 48px, nothing off screen)
- `room-add-topics-820.png`: ok
- `room-add-topics-1024.png`: DEFECT D3 - popover is 320px wide; its input is 272px so the 16px placeholder "Type a topic, for example Transfer window" is cut at "Transfer w" (clipped text); popover also sits over the composer by design
- `room-deactivate-dialog-768.png`: ok (centred 440px card, two stacked 52px buttons, inside viewport; the overlay shades only the first 900px of the full-page capture, an artefact)
- `room-deactivate-dialog-820.png`: ok
- `room-deactivate-dialog-1024.png`: ok (side by side buttons, right aligned)
- `room-long-name-768.png`: ok (96-char name wraps on 3 lines, 96-char unbroken description breaks across 2 lines, 4 topic pills fit one row, composer placeholder wraps; the status dot centres on the middle line of the 3-line title, cosmetic, left)
- `room-long-name-820.png`: ok (title 3 lines, unbroken description ends 4px inside the edge)
- `room-long-name-1024.png`: ok (title 2 lines, unbroken description ends 9px inside the 892px edge, Add to My Bants right aligned)
- `room-inactive-768.png`: ok (ring dot, grey Inactive pill on its own line, kebab beside the title)
- `room-inactive-820.png`: ok
- `room-inactive-1024.png`: ok
- `groups-loaded-768.png`: ok (2 cols, chips wrap cleanly, header/Create button fit, filters 3 across)
- `groups-loaded-820.png`: ok
- `groups-loaded-1024.png`: ok (3 cols; titles wrap to 2 lines at ~140px, no clipping)
- `groups-loading-768.png`: ok (spinner centred under filters)
- `groups-loading-820.png`: ok
- `groups-loading-1024.png`: ok
- `groups-load-more-768.png`: ok (Load more centred, 48 high)
- `groups-load-more-820.png`: ok
- `groups-load-more-1024.png`: ok (centred, 3 cols)
- `groups-load-more-loading-768.png`: ok (grey disabled "Loading..." button same size as Load more, centred)
- `groups-load-more-loading-820.png`: ok
- `groups-load-more-loading-1024.png`: ok
- `groups-error-768.png`: ok (message centred, Try again centred under it)
- `groups-error-820.png`: ok
- `groups-error-1024.png`: ok
- `groups-retry-loading-768.png`: ok (Try again greyed/disabled, same size/position)
- `groups-retry-loading-820.png`: ok
- `groups-retry-loading-1024.png`: ok
- `groups-empty-768.png`: ok (empty card full width, icon + text centred)
- `groups-empty-820.png`: ok
- `groups-empty-1024.png`: ok
- `groups-long-names-768.png`: WRONG (D4) page widens to ~800px (horizontal overflow ~32px): second card's long city chip (one unbreakable word) sticks out of the card and past the right margin; 4-line title otherwise fine
- `groups-long-names-820.png`: WRONG (D4) same, page ~828px wide; chip pokes ~40px out of card
- `groups-long-names-1024.png`: WRONG (D4/D5) first card title squeezed into a ~140px column, 9 lines tall with the avatar mid-height; second card chip runs under the next card (cut at 656px); card heights uneven
- `group-page-768.png`: ok (Joined badge wraps to its own line, Leave group 200 wide, Follow buttons right aligned, long member name fits)
- `group-page-820.png`: ok
- `group-page-1024.png`: ok
- `group-not-joined-768.png`: ok (green Join group 200 wide, chips + count on one line)
- `group-not-joined-820.png`: ok
- `group-not-joined-1024.png`: ok
- `group-error-768.png`: ok (message and Try again centred, back link left)
- `group-error-820.png`: ok
- `group-error-1024.png`: ok
- `group-retry-loading-768.png`: ok (Try again greyed, centred)
- `group-retry-loading-820.png`: ok
- `group-retry-loading-1024.png`: ok
- `group-members-error-768.png`: ok (message + Try again centred under Members; button 40 tall compact - check 44 hit area in metrics)
- `group-members-error-820.png`: ok
- `group-members-error-1024.png`: ok
- `group-members-loadmore-768.png`: ok (Load more members centred, 48 tall, below last row)
- `group-members-loadmore-820.png`: ok
- `group-members-loadmore-1024.png`: ok
- `group-members-retry-loading-768.png`: ok (Try again greyed, same box)
- `group-members-retry-loading-820.png`: ok
- `group-members-retry-loading-1024.png`: ok
- `create-group-768.png`: ok (fields full width, type segmented 3 across 48 tall, Create group disabled grey, notice card fits)
- `create-group-820.png`: ok
- `create-group-1024.png`: ok
- `group-long-name-768.png`: ok (4-line title, three long chips wrap onto 2 rows inside the column, avatar centred against header; nothing clipped)
- `group-long-name-820.png`: ok
- `group-long-name-1024.png`: ok (title 3 lines; chips fit)

## 5. Per-screenshot lines: AFTER

AFTER shots whose bytes differ from the BEFORE, opened at full size (27):

- `groups-long-names-after-768.png`: ok. The long city chip wraps inside its card, the page is 768 wide (was 800).
- `groups-long-names-after-820.png`: ok. Page is 820 wide (was 828).
- `groups-long-names-after-1024.png`: ok for the chip (wraps inside the card, nothing runs under the next card). The 9-line title in a 140px column is unchanged, see Noted but left out.
- `groups-long-names-after-1280.png`: ok, same as 1024.
- `groups-long-names-after-390.png`: ok. Chip wraps; page is 390 wide (was 460).
- `group-long-name-after-390.png`: ok. Page is 390 wide (was 556); the three long chips wrap into rounded blocks, title is 9 lines, nothing clipped.
- `rooms-loaded-after-768.png`: ok. Rooms sit side by side: name and meta left, Join 96x40 and Report right; row about 70 tall (was about 110). Profile card, then Trending News after the list, as on a phone.
- `rooms-loaded-after-820.png`: ok, same.
- `rooms-long-names-after-768.png`: ok. The 78-character unbroken name and the spaced long name wrap to two lines; Join and Report stay at the right.
- `rooms-long-names-after-820.png`: ok.
- `rooms-long-names-after-1024.png`: ok. The unbroken name wraps inside the card (it ran 260px out over the right column). Row is stacked at this width (1100px rule), Report sits alone under the full-width Join, see Noted but left out.
- `rooms-long-names-after-1280.png`: ok. Unbroken name wraps to three lines beside Join and Report.
- `rooms-long-names-after-390.png`: ok. Page is 390 wide (was 728); phone stacked row unchanged.
- `room-add-topics-after-1024.png`: ok. Popover is 400 wide, the placeholder "Type a topic, for example Transfer window" shows whole. The popover now also covers the "In My Bants" pill, see Noted but left out.
- `room-add-topics-after-1280.png`: ok, same.
- `room-add-topics-after-390.png`: ok. Bottom sheet, unchanged.
- `rooms-chips-after-768.png`: ok. Chips on one line, rows side by side.
- `rooms-chips-after-820.png`: ok.
- `rooms-create-dialog-after-768.png`: ok. Sheet unchanged; the rooms behind it are side by side.
- `rooms-create-dialog-after-820.png`: ok.
- `rooms-error-load-more-after-768.png`: ok. Load more and the error panel under the list. (AppShell back-to-top overlap, see Noted.)
- `rooms-error-load-more-after-820.png`: ok.
- `rooms-load-more-after-768.png`: ok.
- `tabs-mine-after-resize-after-768.png`: ok. Underline under My Bants after the resize.
- `tabs-mine-after-resize-after-820.png`: ok.
- `tabs-all-after-768.png`: ok. Underline under All.
- `tabs-mine-after-820.png`: ok. Underline under My Bants (x49 w87).

AFTER shots whose bytes differ from the BEFORE and which I did **not** open at full size (6):

- `groups-loading-after-1280.png`, `rooms-empty-after-1024.png`, `rooms-error-after-1280.png`: the pixel difference from the BEFORE is only in the header band (rows 36 to 61, the logo), which this pass does not touch. Not opened.
- `rooms-load-more-after-820.png`, `tabs-all-after-820.png`, `tabs-mine-after-768.png`: the same layout as `rooms-load-more-after-768.png`, `tabs-all-after-768.png` and `tabs-mine-after-820.png`, which I opened. Not opened.

AFTER shots identical (same bytes) to their BEFORE: 207. They are the states that do not draw a changed rule: every room page state at every width except Add topics (the room page has no room rows, chips or Groups cards), every Groups state except long names, the loading, retry, under-16 and filter states of the list, and every 390 list state (the phone layout is unchanged on purpose). For 768, 820 and 1024 the BEFORE line in section 4 is the verdict. For 1280 and 390 the verdict is from the contact sheets only.

Measured with the throwaway harness on every AFTER shot (240): no page wider than its viewport (`scrollWidth` equals the viewport everywhere; BEFORE there were three, all at 390: `rooms-long-names` 728, `groups-long-names` 460, `group-long-name` 556), no text under 12px, and the tab underline's bar matches its tab (x and width) at every width, including after a resize. These are numbers from the harness, not a visual check.

## 6. Values set (file, rule, before and after)

`apps/web/src/pages/banter/BanterPage.css`
- New `@media (max-width: 900px)` block after the existing 900px one: `.banter-room` `flex-direction` column to row, `align-items` stretch to center; `.banter-room .banter-join` `align-items` stretch to flex-end; `.banter-room .banter-join__button` `width` 100% to auto, `min-width` 0 to 96px. Effect at 768: Join about 660px wide to 96px, room row about 110px to about 70px.
- `@media (max-width: 700px)` gains `.banter-room` `flex-direction: column; align-items: stretch`, `.banter-room .banter-join` `align-items: stretch`, `.banter-room .banter-join__button` `width: 100%; min-width: 0`. This puts the stacked phone row back, so a phone is unchanged (AFTER 390 shots are the same bytes as BEFORE).
- `.banter-room__name`: added `min-width: 0` and `overflow-wrap: anywhere` (before: neither). The unbroken name wraps instead of running 260px out of the card at 1024.
- `.banter-category::after`: `inset` -2px 0 to -2px. The "All" tab is 41 to 42px wide, so its hit area goes from 42 to 46px wide; 44px tall stays. The 8px gap between tabs keeps two tabs' areas apart.
- `.banter-room__link`: added `position: relative` and a `::after` with `inset: -2px 0`. The link is 40px tall; the hit area is 44px, inside the row's 14px padding. Nothing visible changes (25 rooms-loaded and tabs shots re-taken after this change are byte-identical to the ones before it).

`apps/web/src/pages/banter/BanterRoomControls.css`
- `.banter-modal--popover`: `width` 320px to 400px (`max-width: calc(100vw - 32px)` unchanged). The input inside goes from 272px to 352px wide.
- `.banter-modal__input`: added `text-overflow: ellipsis`. Every Bants dialog input now ends a too-long placeholder or value with an ellipsis instead of cutting a letter.

`apps/web/src/pages/community-groups/CommunityGroupsPage.css`
- `.groups-chip` and `.groups-badge`: `padding` 0 14px to 6px 14px, added `max-width: 100%` and `overflow-wrap: anywhere`. 6 + the 20px body-sm line + 6 is the 32px `min-height` it already had, so a one-line chip stays 32px. A long word wraps inside the chip.
- `.groups-card__badges .groups-chip`: `padding` 0 12px to 4px 12px (4 + the 16px caption line + 4 = the 24px it already had).

`styles/socialControls.css` was not touched: nothing in this pass should change for every user of it. No breakpoint value was added; the new 900px block and the lines in the 700px block use values the sheet already had.

The social premium values still hold on the touched sheets: 48px controls, 40px inline with a 44px hit area, radii 8, 12, 16 and 6, navy rings, `:hover` only inside `@media (hover: hover)`, motion on transform and opacity with the reduced-motion blocks, no text under 12px, no hex.

## 7. States restyled

Restyled (pixels differ): the Bants rooms list in every state that shows room rows at 768 and 820 (`rooms-loaded`, `rooms-chips`, `rooms-error-load-more`, `rooms-load-more`, `rooms-create-dialog` behind its sheet, `tabs-all`, `tabs-mine`, `tabs-mine-after-resize`); the Bants list with long names at 768, 820, 1024, 1280 and 390; the Add topics popover at 1024 and 1280; the Groups long-names list at all five widths and the long-name group page at 390. All other states are unchanged except for the hit areas.

## 8. Computed contrast

From the light tokens (`packages/shared/src/tokens/index.ts`), sRGB relative luminance, the 12% green tint composed over white. No colour was added or changed; these are the pairs the changed rules draw.

| Pair | Ratio |
|---|---|
| Navy on the green tint (Groups chips, wrapped chip text) | 11.42:1 |
| Navy on white (room names) | 12.58:1 |
| Secondary text on white (room meta, Report) | 5.01:1 |
| Secondary text on the green tint (placeholder in a field) | 4.79:1 |
| Navy on the brand green (Join) | 5.28:1 |

The earlier report gives navy on the tint as 11.45:1; the 0.03 difference is how the tint is rounded when composed over white. Both are far above 4.5:1.

## 9. Code only

Things the code now draws that I believe Figma has no frame for, because the file has desktop and phone frames and no tablet frames. I did not check this against the Figma file in this pass.

- The rooms row side by side on a 701 to 900px single column: `rooms-loaded-after-768.png`, `rooms-loaded-after-820.png`.
- Chips that wrap onto two or three lines inside a card or the group header: `groups-long-names-after-768.png`, `groups-long-names-after-1024.png`, `group-long-name-after-390.png`.
- The 400px Add topics popover: `room-add-topics-after-1024.png`, `room-add-topics-after-1280.png`.
- Two Groups columns on a tablet (`groups-loaded-768.png`, `groups-loaded-820.png`), the full-screen filter panel at 768 and 820 (`rooms-filter-dialog-768.png`), and a bottom-sheet Add topics at 768 and 820 (`room-add-topics-768.png`): drawn by earlier passes, listed because they are tablet-only layouts.

## 10. Not checked

- A real phone or a real tablet. All shots are headless Chrome at the stated widths, reduced motion on, with every API call mocked.
- Firefox and Safari (WebKit).
- A screen reader, and keyboard-only use. Focus rings are covered by the CSS test, not by walking the pages.
- Forced colours (Windows High Contrast): not re-taken this pass.
- Real API responses and real data volumes (hundreds of rooms, thousands of members, names in other scripts, right-to-left text).
- Dark mode.
- Landscape phones and widths between the five I drew (for example 700 to 767, 901 to 1023).
- Whether the room link and tab hit areas work under a finger: I measured the declared box in the browser (no small-target warnings from the harness probe on `rooms-loaded` and the tab states at the five widths); the probe samples points and is accurate to about 1 to 3px.
- The full web suite, the API tests, the build and the e2e run, by instruction. Only lint and typecheck of `apps/web` and the touched tests ran, in one process.

## 11. Noted but left out

- The AppShell "back to top" circle sits over the first letter of "Trending News" at 768 and 820 (`rooms-error-load-more-768.png`). It belongs to the shell, which this pass does not touch.
- At 1024 the room row is still the stacked phone row (the 1100px rule from #722), so Report sits alone on the left under a full-width Join (`rooms-loaded-1024.png`, `rooms-long-names-after-1024.png`). That was a deliberate #722 decision for the narrow rooms column; I left it.
- Groups cards are three across at 1024 and 1280 with a title column of about 140px. A normal name wraps onto two lines, but a 103-character name is 9 lines tall (`groups-long-names-after-1024.png`). Fixing that means two columns on desktop, which changes the desktop look, so it is a design decision, not done here.
- A wrapped chip keeps the full pill radius, so a three-line chip is a large rounded block (`group-long-name-after-390.png`). There is no radius token between the pill and 16px that is right for it; left.
- The 400px Add topics popover now also covers the "In My Bants" pill at 1024 (it already covered the composer). It is a popover that closes on Cancel or Escape.
- On the room page the status dot centres against the middle line of a three-line title (`room-long-name-768.png`). Cosmetic.
- In the old folder `docs/screens/web-social-fixes-bants-groups/` the forced-colours shots are 16 more states; this pass did not redraw them.
- The Build Plan docx has no #779 row (docx not edited here).

## 12. Checks that ran

- `eslint` for all of `apps/web` (`npm run lint`): clean.
- `tsc --noEmit -p apps/web`: clean.
- `vitest run` on `socialTabletBantsGroups.test.ts`, `banterPremium.test.ts` and `groupsPremium.test.ts` together: 3 files, 238 tests passed. The new test file has 38 of them. Run against the CSS from `main` the new file has 9 failures (the room-row, name, popover and chip rules), so it does guard the change.
- No full suite, no API test, no build, no e2e. The harness and Chrome were not committed and Chrome was stopped afterwards.
