# Web social fixes, Bants and Groups (Fix prompt 2A), report

Decision Log #722, build-register Section 295. Branch `sprint-6/web-social-fixes-bants-groups`. Web only: CSS, five TSX files, tests. No route, API call, copy, schema, colour or dependency change. Safeguarding behaviour (the under-16 message, block and report, sensitive-media blur, who can post, the restricted-pending states) is untouched; the only new interaction code is keyboard focus handling and the retry buttons.

Screenshots: `docs/screens/web-social-fixes-bants-groups/` (340 files: 138 before, 170 after, 32 forced-colours). Mocked API in a throwaway headless Chrome harness that was not committed. Reduced motion on for the state shots, off for the motion probes.

## 1. What changed, by work item

| # | Item | Result |
|---|---|---|
| 1 | Green is never text | Every text and label colour in the Bants sheets and the Groups sheet is navy (or the existing secondary grey). Green stays as a dot, a bar, a fill or the 2px underline. The alert red is not used as text either. A test walks every `color` declaration in all seven sheets; a computed scan of 316 text elements across the states found none in brand green or alert red. |
| 2 | Disabled text | Disabled controls are primary text (navy) on the grey fill `--sn-icon-inactive`, `cursor: not-allowed`, no `opacity`. Covers the Join/Leave, Post, dialog buttons, Create group, emoji cells and the retry buttons while they run. A test checks that no disabled rule uses `opacity` or secondary text. |
| 3 | Sliding Bants tab underline | One `::after` on the tab strip, `transform: translateX(var(--tab-x)) scaleX(var(--tab-w))`, set by a local `useLayoutEffect` in `BanterPage.tsx` from the active tab's `offsetLeft` and `offsetWidth` (re-measured on resize and when fonts load). The transition is only on once `data-ready="true"` is set a frame after the first measure, so the bar does not slide in on first paint. No shared file edited. Measured: first paint has one transform value only; a switch from All to My Bants gives 10 distinct transforms over 400ms and ends with the bar exactly under the tab (tab `[49, 87]`, bar `[49, 87]`); after a resize to 700 it is still aligned. Reduced motion: the bar jumps, no transition. |
| 4 | Retry buttons | See section 3. |
| 5 | Bants phone order | See section 4. |
| 6 | Room composer Post button | See section 5. |
| 7 | Report trigger 44px hit area | Measured with `elementFromPoint` probing: the Report trigger on a room row is 288 x 32 visible, **288 x 44** hit area at 390 (6px above and below, nothing sideways, no layout change). The Join button is 288 x 40 with a **292 x 44** hit area. |
| 8 | Groups search placeholder | "Search groups by name" fits at 390, 360 and 320. Measured with canvas `measureText` against the input's content width: 390 px: 16px text, 180 of 210 wide; 360: 13px, 146 of 180; 320: 12px, 135 of 140. The input font steps down at 400, 360 and 340 px widths (the type scale minimum is 12). At 390 the old 16px text was already clipped, not only at 320, so the first step is at 400. |
| 9 | `:hover` in `@media (hover: hover)` | Every `:hover` rule in the seven sheets I own is inside it; `:focus-visible` and `:active` are outside it. One test per page checks this over the parsed CSS. Where a hover rule is also neutralised for reduced motion, it is nested inside the reduced-motion media. |
| 10 | Tablet checks | See section 8. |

## 2. Values and states

Controls 48 tall, inline buttons 40 with a 44px hit area, focus ring `2px solid var(--sn-brand-navy)` offset 2px, radius scale tokens only, type scale tokens only with nothing under 12px, motion is transform and opacity only with a reduced-motion rule for every sheet that animates. No new colour or hex.

States shot (each at 1280, 1024, 820, 768 and 390, before and after): rooms loading, loaded, chips, error, error with Load more failing, retry loading, retry failed, under-16; tabs All and My Bants; room page empty, with feed, creator view (menu, topics), composer typed, sending, composer error, room load error, feed error, retry states; Groups loading, loaded, load more and its loading state, error, retry loading; group page (joined, not joined), group error, members error, members load more, retry loading; create group.

Computed contrast (from the light tokens, in the tests): navy on the grey fill 9.54:1 (disabled text, Inactive pill); navy on white 12.58; navy on the green fill 5.28; navy on the green tint 11.45; white on navy 12.58. The brand green on white is 2.38:1, which is why it is never text.

## 3. Retry buttons

Added ("Try again", the existing string, on every one a person can hit by losing signal):

- Bants rooms list (All and My Bants).
- Bants room page (the room itself failed to load).
- Bants room's posts (the feed failed to load).
- Groups browse.
- Group page (the group itself).
- Group members list.

While a retry runs the button is disabled and reads the same, the error text stays until the request answers, and a second failure leaves the error and re-enables the button. Not shown under the under-16 restriction: that is a rule, not a failed load. Behavioural tests in the four page test files.

Already had one, left as it was: reactivate room "Try again"; Add topics save; Deactivate confirm "Try again"; the Create-topic membership lookup "Try again"; the "Load more" error, where the Load more button itself is the retry. The create-group submit needs none (the form keeps its values and the button is live again).

## 4. Bants phone order (900px and under)

The DOM order is now centre (hero, search, tabs, rooms), then the profile card and Trending News, then the right column. Grid areas (`"left center right"` on a wide screen, `"center" "left" "right"` at 900px and under) put the columns back on a desktop; there is no `order` property, so the keyboard order matches the visual order on a phone. Positions measured at 390, 600, 768, 820, 900 (stacked) and 901, 1024, 1280 (three columns): hero, search, tabs and list come first and profile, Trending, Fixtures follow; no horizontal overflow at any width. The profile/Trending/right-column order on the phone is the brief's; Fixtures and Suggested sit after them.

## 5. Room composer Post button

Copied, not imported, from the Community composer submit: navy fill with on-navy text, 40 tall with a 44px hit area (`::before`, `inset: -2px 0`), radius 8, a 1px lift and elevation 1 on hover (only when hover exists), a 1px press, ring 2px navy offset 2px, and grey fill with navy text and `not-allowed` when disabled (nothing to post, or sending). Measured: empty, disabled, fill `rgba(40,46,101,.15)`, text navy, opacity 1, 40 tall, radius 8; typed, fill navy, white text, 40 tall, radius 8, 600 14px Inter. `box-shadow` is in this button's transition (the Community button's own rule has it); see section 10.

## 6. Keyboard walk (Tab, Shift+Tab, Enter, Space, Escape), headless Chrome

Walked: Bants list, filter dialog, phone filter panel, Create topic dialog and emoji picker, room page, creator menu, Add topics, Deactivate dialog, Groups browse, group page, create group, at 1280 and 390. Every stop in the pages I own shows the 2px navy ring (read from the computed outline). Three real defects found and fixed:

1. Filter dialog (desktop): focus did not move into it on open and did not return to Filters on close; Tab could leave it. Now focus goes to the first field, Tab wraps inside, Escape closes, and focus returns to Filters.
2. Phone filter panel: Escape did nothing. Now Escape closes it, focus goes to "Back to rooms" on open and back to Filters on close.
3. Deactivate dialog: focus was lost on close. It returns to the kebab that opened it.

Header stops (`sn-header__nav-link`, logo, search, messages, and the "Back to top" button) show a 1px browser default or a clipped ring: those are AppShell and are not changed here (see section 10). Create topic, the emoji picker, the creator menu and Add topics already trapped and returned focus correctly. New RTL tests cover the filter dialog (focus in, Escape returns focus, Tab wrap); the phone panel and the Deactivate dialog were checked in the browser only.

## 7. Forced colours

`forced-colors: active` emulated in Chrome across 16 states (32 shots). Findings fixed: the tab strip and the Report trigger relied on background or a box-shadow only; both now have a system-colour border. Selected tab uses `Highlight`, disabled controls `GrayText`, chips and pills a `CanvasText` border, the Post button a `ButtonText` border. Remaining controls without a border or underline in that mode: the AppShell "Back to top" button (not mine) and Community-owned controls inside the room feed (see section 10). This is a Chrome emulation, not Windows High Contrast on a device.

## 8. Tablet check (768, 820, 1024)

Screenshots opened at full size in the final pass: **20 distinct tablet frames** out of the 93 tablet frames (31 states x 3 widths): rooms loaded at 768, 820, 1024 (each opened as top and bottom crops); rooms error 820; room typed 820; room empty 820; room creator 768; room composer error 768; room sending 1024; room load error 768; room feed error 1024; groups loaded 768, 820, 1024; groups error 820; group page 820; group members error 768; create group 768; plus two re-opened after the fixes (groups loaded 768, rooms loaded 1024). The other 73 tablet frames were **not** opened one at a time (most repeat a layout already opened: loading and retry-loading states share the loaded page's layout); for those the only check was the scripted one (no horizontal overflow at 768, 820, 1024). Contact sheets: none were relied on.

Written down and fixed:

- Bants rooms at 1024 (and 901 to 1100): three columns leave the rooms column about 390px wide, so a room name wrapped onto three or four lines beside Join and Report ("Premier League Banter" over three lines). Fixed: up to 1100px the room row stacks as on a phone (name on top, button full width below) and the side columns shrink from 260 to 232px. Re-shot; names fit on one line.
- Groups browse at 768: three cards across at about 220px made titles wrap to two or three lines ("Women in Football Nigeria") and left the chip near the edge. Fixed: the grid minimum is 240px, so a tablet gets two columns. Re-shot; no title wraps at 768. At 820 it is now two columns too; at 1024 and 1280, three.
- Noted, fine: the room page at 820 and 768 shows Add to My Bants full width and at 1024 right-aligned (the 900px breakpoint); the Bants error text is secondary grey on the room page and navy on the Groups page (the sheets' own existing choice).

## 9. Checks run

`tsc --noEmit` clean; eslint clean on the touched files; the touched tests in one process: `banterPremium.test.ts` (153), `groupsPremium.test.ts` (47), `BanterPage`, `BanterRoomPage`, `CommunityGroupsPage` and `CommunityGroupPage` page tests, all passing. No full suite, build or e2e run, as instructed.

## 10. Code-only, Not checked, Noted but left out

**Code-only (verified by tests or computed styles, not by eye):** the reduced-motion rules for each sheet; the `@media (hover: hover)` wrap; the retry disabled state; the focus return on the Deactivate dialog; the DOM order test; the 1100px stacking and the 240px grid minimum (tests read the CSS).

**Not checked:**
- A real phone. A real touch device, iOS Safari or Android Chrome cannot be reached from here; the 44px hit areas and the layouts were measured in desktop Chrome at phone widths.
- Firefox and WebKit: not installed here, so not run.
- A screen reader. An accessibility-tree dump (`ariaSnapshot`) was taken to check roles and names; that is not a screen-reader test and must not be reported as one.
- Real API data: all states use mocks; long names, thousands of rooms and slow networks are not covered.
- Windows High Contrast on a device (only Chrome's emulation).
- The 73 tablet frames not opened (section 8).

**Noted but left out:**
- Community-owned controls in forced colours (the media-attach buttons, post actions) are in `pages/community/`, which this pass must not edit.
- AppShell header and Back to top: focus ring and forced-colours borders (not in scope).
- On a desktop the keyboard tab order is now centre first, then the profile card, then the right column (the DOM was swapped for the phone order); the visual order is unchanged.
- The under-16 error has no retry (by design).
- `box-shadow` stays in the composer Post button transition because the Community button it copies does it; strictly the brief says transform and opacity only. Judgment call: if you want it strict, drop that line and the lift's shadow appears without a fade.
- Tabs have no `aria-controls` (existing).
- Placeholder sizes 16, 13 and 12px at the three widths are a compromise; a shorter label would be a copy change, which was out of scope.
- The green-tint search field on the Groups page and create-group fields is the existing design.

Numbering: the brief said #722 and Section 295; both were free on `origin/main` (last were #720 and Section 293) and on the other open social branch (Section 296, #723). Section 294 and #721 are not used here.
