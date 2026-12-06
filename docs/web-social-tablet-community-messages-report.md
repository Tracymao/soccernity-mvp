# Tablet review of Community and Messages (prompt A4)

Decision Log #778, register Section 326, 2026-12-06 (the brief said #746 and Section 313; `main` had taken both, and the last used on `origin/main` `828cd0f` were #777 and Section 325, so the numbers moved). CSS and docs only. No copy, route, API, schema, colour or dependency change; no new breakpoint; light mode (plus forced colours for the one fix).

**Branch.** The brief named `sprint-6/web-social-tablet-community-messages`. The harness assigned `claude/jolly-hawking-aesvgr`, so the work is there. A pull request is opened; it is not merged.

**Result in one paragraph.** All 178 tablet screenshots (68 states at 768, 820 and 1024) were re-taken from `main` and every one was opened at full size. The layout was right in all of them: no overflow, no clipped control, no overlap that is not by design, no horizontal scroll (a script checked every shot too). One real defect turned up in the extra states the previous round took at 1024: in forced colours (Windows High Contrast, which some tablets use) the conversation menu, the dialogs and the chat window lose their shadow, so they have no edge and the page's own outlines run through them. That is fixed with a 1px `CanvasText` border, inside the forced-colors media query of two sheets. Nothing else was changed.

Screenshots: `docs/screens/web-social-tablet-community-messages/` (219 files, all opened at full size: 190 BEFORE and 29 AFTER; names `<state>-before|after-<width>.png`).

---

## 1. What was done

1. **Re-taken from `main`.** A throwaway Chromium harness (not committed) with every API call answered by `page.route`, reduced motion on, a fresh session per shot. The same pages and states as `docs/screens/web-social-fixes-community-messages/`: Community feed, composer, comments, own-post and Report menus, the Post page, the inbox, new message, the conversation (menus, dialogs, load errors, retries, under-16) and the chat tray at 1024. Widths 768 and 820 (one column, no rail, no tray) and 1024 (feed plus the 320px rail, and the tray).
2. **Opened every one at full size** and wrote one line each (section 2).
3. **Fixed** what was real (section 3).
4. **Took AFTER** shots for the two changed surfaces at 768, 820, 1024, 1280 and 390 and opened them (section 4).

Breakpoints, re-verified by script on `main` and again after the fix: **560, 600, 820 and 1080, all `max-width`**. `CommunityPage.css` has 1080, 820 and 560; `FinalWeekCarousel.css` and `SensitiveMedia.css` 820; `MediaUpload.css`, `MessagesPage.css` and `messageActions.css` 600; `CommunityMessages.css` none. No sheet gained one. `useIsMobile` (820) is the JS twin of the 820 query that hides the right rail and the tray.

Where the layout changes, so the lines below are readable: above 1080 three columns; 821 to 1080 two (the feed and a 320px rail, the left rail hidden); 820 and below one column, rail and tray hidden. `.messages-page` and `.conversation-page` are a centred 640px column at every tablet width. The tray is a 388px window fixed at the bottom, `right: calc(max(32px, (100vw - 1180px) / 2) + 336px)`, which puts it in the gutter left of the rail.

Harness notes: the first conversation shots used a deep link (so no router state: the header read "Conversation" and the avatar "?") and a thread in the wrong order. That was the harness, not the page. The conversation shots were re-taken by opening the thread from the inbox, with the thread newest-first as the API returns it. The first takes were discarded and are not counted. The previous round also took 14 other state names at 1024; of those, `own-popover-delete` and `own-popover-settings` are `post-own-menu-delete` and `post-own-menu-settings` here, `tray-delete-confirm2` and `tray-delete-gone2` are `tray-chat-delete-confirm` and `tray-chat-delete-gone`, `shared-chat-tray` is `tray-chat-one`, and `tray-delete-fading` (a frame mid-fade) was not re-taken because reduced motion is on.

## 2. One line per screenshot

"ok" means the shot was opened and nothing is wrong. An asterisk marks a state with a remark. "Parked pointer" means the button shows its hover tint because the harness's pointer stays on it after the click; that is a hover state, not a defect.

- `feed-loaded` 768 ok (long name ellipsised, unbroken link wraps) | 820 ok | 1024 ok (feed col 616, rail 320=31%; shell header 8th nav icon sliver at right edge = shell, out of scope)
- `feed-empty` 768 ok | 820 ok | 1024 ok (text wraps to 2 lines in 616 col, centred)
- `feed-error` 768 ok | 820 ok | 1024 ok (Try again 48 tall, centred)
- `feed-liked-saved` 768 ok | 820 ok | 1024 ok (green heart + navy count, Saved tint chip)
- `feed-retry-failed` 768 ok | 820 ok | 1024 ok (button shows hover tint because the pointer is parked on it after the click; not a defect)
- `feed-retry-loading` 768 ok | 820 ok | 1024 ok (disabled grey, navy label)
- `composer-empty` 768 ok | 820 ok | 1024 ok
- `composer-focus` 768 ok | 820 ok | 1024 ok (2px navy ring + offset, not clipped by card)
- `composer-typed` 768 ok | 820 ok | 1024 ok (4 lines in 96px textarea scrolls natively; first line partly cut at 1024 because it is scrolled; counter and Post button aligned)
- `composer-contest-tab` 768 ok* | 1024 ok* (*mock cannot enable the Contest tab: callerCanEnter false, so shot equals composer-empty; Contest tab itself NOT seen at tablet = Not checked)
- `composer-contest-tab` 820 ok* (same as above)
- `loadmore-idle` 768 ok | 820 ok | 1024 ok (button left-aligned, 48 tall; long name ellipsised, time wraps under name with ~7px leading gap = cosmetic)
- `loadmore-loading` 768 ok | 820 ok | 1024 ok (disabled grey, navy 'Loading...')
- `post-comments-open` 768 ok | 820 ok | 1024 ok (comment rows, long name fits at 768 without wrapping; unbroken link wraps; "0 comments" label vs 3 comments is mock data, not a defect)
- `post-comments-empty` 768 ok | 820 ok | 1024 ok (small italic note ~12px)
- `post-comments-error` 768 ok | 820 ok | 1024 ok (error text + 40px Try again left aligned, above the form)
- `post-comments-more` 768 ok | 820 ok | 1024 ok (scrolled to Load more; rail scrolls away with page, not sticky: check CommunityMessages.css:28)
- `post-comments-retry-failed` 768 ok | 820 ok | 1024 ok (hover tint on parked pointer)
- `post-comments-retry-loading` 768 ok | 820 ok | 1024 ok (disabled grey)
- `post-comment-own-hide` 768 ok | 820 ok | 1024 ok (Hide/Unhide/Report rows fine; hidden row at opacity .6 via inline style in PostCard.tsx:493 => pale text, not tablet specific, TSX out of scope => Noted but left out)
- `post-own-menu` 768 ok | 820 ok | 1024 ok (220px popover right-aligned under head, floats over the post text and card edge as designed; inside the viewport)
- `post-own-menu-settings` 768 ok | 820 ok | 1024 ok (settings popover 220px, checkbox, select, Done fit; 12px labels)
- `post-own-menu-delete` 768 ok | 820 ok | 1024 ok (confirm popover 220px, text 12px, buttons side by side)
- `post-report-menu` 768 ok | 820 ok | 1024 ok (menu under head, Following pill stays visible, inside viewport)
- `report-popover-menu` 768 ok | 820 ok | 1024 ok (4th post; popover bottom touches next card's top edge by 1px at 768, no overlap of controls)
- `own-popover-menu` 768 ok | 820 ok | 1024 ok (long own name fits on a line at 768/820; at 1024 time wraps under name; menu clear of name)
- `postpage-loaded` 768 ok | 820 ok | 1024 ok (card full width at 768/820, 780 centred at 1024; back arrow inset is its 44px hit box)
- `postpage-error` 768 ok | 820 ok | 1024 ok (message + 48px Try again centred)
- `postpage-retry-failed` 768 ok | 820 ok | 1024 ok (hover tint)
- `postpage-retry-loading` 768 ok | 820 ok | 1024 ok (disabled grey)
- `inbox-list-unread` 768 ok | 820 ok | 1024 ok (640px centred column at every tablet width, rows 2 lines, long name wraps to 2 lines, preview ellipsised, unread tint + badge; narrower than screen but intended)
- `inbox-empty` 768 ok | 820 ok | 1024 ok (card centred, CTA 48)
- `inbox-load-error` 768 ok | 820 ok | 1024 ok (centred error + 48px Try again)
- `inbox-under-16` 768 ok | 820 ok | 1024 ok (plain centred line under the header, same style as other statuses; no card)
- `inbox-load-more-idle` 768 ok | 820 ok | 1024 ok (Load more 200x48 centred under the list; fits 800 viewport at 1024)
- `inbox-load-more-loading` 768 ok | 820 ok | 1024 ok (disabled grey)
- `inbox-retry-failed` 768 ok | 820 ok | 1024 ok (hover tint)
- `inbox-retry-loading` 768 ok | 820 ok | 1024 ok (disabled grey)
- `new-focus` 768 ok | 820 ok | 1024 ok (ring on wrapper, 2px navy offset 2; back link top-left, title right aligned = existing header layout, same at 1280)
- `new-results` 768 ok | 820 ok | 1024 ok (4 rows 66px, Message button 40 tall w/ hit area, long name wraps 2 lines; native search clear X is tiny (browser default) = left out)
- `new-empty-search` 768 ok | 820 ok | 1024 ok
- `new-search-error` 768 ok | 820 ok | 1024 ok (centred text + 48 Try again)
- `new-retry-failed` 768 ok | 820 ok | 1024 ok (hover tint on parked pointer)
- `new-retry-loading` 768 ok | 820 ok | 1024 ok (disabled grey)
- `conv-thread` 768 ok* | 820 ok* | 1024 ok* (*bubbles fit: max ~75% width, long unbroken string wraps (overflow-wrap anywhere), times 12px. FINDING NOT FIXED: composer is not sticky and the page does not scroll to newest, so at 1024x800 the composer and newest messages are below the fold; same at 1280 and 390 => needs TSX (scroll to newest) + layout decision => Noted but left out)
- `conv-composer-typed` 768 ok | 820 ok | 1024 ok (long typed text scrolls inside the single-line input, navy focus ring clear; per-message "..." button shows beside hovered bubble)
- `conv-menu` 768 ok | 820 ok | 1024 ok (menu anchored under the header "..." button, 4 rows, fully inside the viewport, overlaps bubbles as a popover should)
- `conv-block-confirm` 768 ok | 820 ok | 1024 ok (dialog centred, scrim covers page, copy fits, Cancel/Block aligned)
- `conv-menu-message-theirs` 768 ok | 820 ok | 1024 ok (Report / Delete for me popover under the bubble, left aligned, 2 rows, within viewport; 1024 clipped at the fold only because the viewport is 800 high)
- `conv-delete-chat-confirm` 768 ok | 820 ok | 1024 ok (dialog centred, full-width stacked buttons, copy fits)
- `conv-load-earlier` 768 ok | 820 ok | 1024 ok (outlined "Load earlier messages" button centred above the thread, 40px high, clear of the header)
- `conv-load-error` 768 ok | 820 ok | 1024 ok (centred message + Try again button; header shows only Back link because identity is not rendered in the error state - existing behaviour, not a layout fault)
- `conv-retry-failed` 768 ok | 820 ok | 1024 ok (same page after a second failure; Try again shows hover tint from the parked pointer)
- `conv-retry-loading` 768 ok | 820 ok | 1024 ok (Try again disabled grey while the retry runs)
- `conv-under-16` 768 ok | 820 ok | 1024 ok (single centred line "This isn't available for your account yet." under the Back link; no composer)
- `tray-panel-list` 768 ok (no rail by design: one column, composer + feed) | 820 ok (same) | 1024 ok (Messages rail beside feed: title, compose icon, search 40px, Inbox chip, 6 rows, previews ellipsise, unread dots align, long name ellipsises)
- `tray-panel-load-more` 1024 ok (outlined Load more centred under 6 rows, inside the panel)
- `tray-panel-error` 1024 ok (message wraps to 2 centred lines, Try again below, panel shrinks to content)
- `tray-panel-under-16` 1024 ok (single centred line, no retry)
- `tray-retry-failed` 1024 ok (as error; Try again hover tint from parked pointer)
- `tray-retry-loading` 1024 ok (spinner centred in the panel)
- `tray-chat-one` 1024 ok (388px chat window floats in the gutter left of the rail, over the feed composer by design; header avatar/name/menu/minimise/close aligned; bubbles wrap; scrolled to newest so the oldest bubble tail "aa" is clipped under the header = scroll position, not a fault; selected row in the rail has navy outline)
- `tray-chat-two` 1024 ok (expanded Emeka above, minimised Kingsley bar docked flush at the bottom edge; first row keeps tint)
- `tray-chat-minimised` 1024 ok (two docked bars stacked, chevrons right-aligned, no overlap with the rail)
- `tray-chat-menu` 1024 ok (4-row menu under the header "..." button, inside the 388px window, covers bubbles as a popover)
- `tray-chat-delete-confirm` 1024 ok (dialog centred over the page, scrim covers chat + rail)
- `tray-chat-load-error` 1024 ok (message fits on one line in the 388px window, Try again centred, composer disabled-grey below)
- `tray-chat-retry-loading` 1024 ok (spinner centred in the message area, composer disabled)
- `tray-chat-long-name` 1024 ok (header name ellipsises "Bartholomew-Maxi...", menu/minimise/close stay on the row; rail row ellipsises)

Extra states from the previous round, taken now at 1024 only (keyboard focus, delete failure and result; the tray does not render below 821):

- `kb-tray-row` 1024 ok (2px navy ring around the focused inbox row, not clipped by the panel)
- `kb-tray-controls` 1024 ok (ring on the Minimise button in the window header, not clipped)
- `kb-tray-send` 1024 ok (the first take focused nothing, because Send is disabled while the field is empty; re-taken with text typed: ring on Send, not clipped)
- `kb-tray-retry` 1024 ok (ring on Try again in the panel, not clipped)
- `tray-chat-delete-error` 1024 ok (the confirm dialog shows the error bar, Try again and Cancel; fits)
- `tray-chat-delete-gone` 1024 ok (window gone, the row removed from the list)

## 3. The defect and the fix

**Floating surfaces have no edge in forced colours.** Seen in `forced-conv-menu-before-768.png`, `forced-conv-delete-chat-confirm-before-768.png`, `forced-tray-before-1024.png`, `forced-tray-menu-before-1024.png`, `forced-tray-two-before-1024.png` and `forced-tray-delete-confirm-before-1024.png`. The conversation menu (`.msg-menu`), the confirm dialogs (`.msg-modal`) and the chat window with its minimised bar (`.chat-window`) are told from the page by `box-shadow` alone. Forced colours remove shadows, so the bubbles' outlines, the feed's text and the rail's rows run straight through them and the dialog reads as loose text over loose boxes.

| Sheet | Change, inside `@media (forced-colors: active)` only |
|---|---|
| `messages/actions/messageActions.css` | `.msg-menu, .msg-modal` get `border: 1px solid CanvasText` (both already `box-sizing: border-box`) |
| `community/messages/CommunityMessages.css` | `.chat-window` gets `box-sizing: border-box; border: 1px solid CanvasText` (border-box so the 538px window height is kept) |

`CanvasText` is the user's own text colour, so no colour is introduced and none can be computed: the edge is as strong as the theme the person chose. In normal colours nothing changes (the rules are not outside the media query; the test says so). The Report form's dialog (`.report-dialog`) has the same gap and was left alone, as the brief says; so is the Block User dialog.

## 4. AFTER shots, all opened

| State | Widths | What the shot shows |
|---|---|---|
| `forced-conv-menu` | 768, 820, 1024, 1280, 390 | 1px edge round the 4-row menu, nothing clipped, 390 included (menu inside the viewport) |
| `forced-conv-menu-message-theirs` | 768, 820, 1024, 1280, 390 | edge round the Report / Delete for me menu |
| `forced-conv-delete-chat-confirm` | 768, 820, 1024, 1280, 390 | edge round the dialog; the bubbles' outlines no longer cross it |
| `forced-tray`, `forced-tray-menu`, `forced-tray-two`, `forced-tray-delete-confirm` | 1024, 1280 | the window, its menu, the minimised bar and the dialog each have an edge; the 388px width and the position are unchanged |
| `conv-menu`, `conv-delete-chat-confirm` | 1280, 390 | normal colours, unchanged from before |
| `tray-chat-two`, `tray-chat-menu` | 1280 | normal colours, unchanged from before |

The tray does not render at 768, 820 and 390 (one column), so it has no shot there. The normal-colour AFTER shots at 768, 820 and 1024 were taken but not opened, so they were removed rather than committed; the change is inside the forced-colors media query, which the test checks.

## 5. Tests and checks

- New `apps/web/src/pages/community/socialTabletCommunityMessages.test.ts` (28 tests): the breakpoint set is exactly 560, 600, 820 and 1080 and each sheet keeps its own; `MOBILE_MAX_WIDTH` equals the 820 query; the Community columns at each tablet width; the 640px Messages column; bubbles at 75% with `overflow-wrap: anywhere`; the composer on one row above 600 and stacked at 600 and below; 48px composer controls; the tray's position, width and height cap; the forced-colours edges (present, only inside the media query, border-box on the window); `socialControls.css` imported before the page sheet in the four components; no sheet `@import`s another.
- Ran in one process: that file with `communityPremium.test.ts` and `messagesPremium.test.ts` (291 tests pass); `tsc --noEmit` for `apps/web`; `eslint` on the new test. All clean.
- Not run, by instruction: the whole suites, the build, e2e.

## 6. Code only

Files changed: `CommunityMessages.css`, `messageActions.css`, the new test, this report, `docs/build-register.md`, `docs/project-status-log.md`, and the screenshots. No `.tsx`, no copy, no route, no API.

## 7. Noted, left out (outside the brief or a decision, not a CSS fix)

1. **The conversation's composer and newest messages are below the fold on a landscape tablet.** At 1024x800 the page opens at the top of a page-length thread; the Send field is under the fold (at 768x1024 and 820x1180 it only just fits), and the page does not scroll to the newest message. It is the same at 1280 and on a phone. A sticky composer alone would also pin the 106px stacked composer on a phone, and scrolling to the newest message needs `ConversationPage.tsx`. A layout decision plus a code change, so not here.
2. **The Block User dialog's "Cancel" is green text** (`.profile-load-more` in `ProfilePage.css`, through `components/block/BlockUserDialog.tsx`): 2.38:1 on white, seen in `conv-block-confirm-before-*.png`. It is the profile sheet's, outside this brief; it was already noted under #737.
3. A hidden comment is dimmed by an inline `style={{ opacity: 0.6 }}` (`PostCard.tsx:493`), so the text is pale; not tablet-specific and not CSS.
4. The native clear "x" in the New message search is the browser's small default; restyling it would be a new control.
5. The AppShell header clips a sliver of its eighth nav icon at 1024 (shell, out of scope; also noted under #737). The floating chat covers feed cards at 1024 (existing design, #737).
6. In the conversation's load-error state the header shows only the Back link, because the name is not rendered until the thread loads. Existing behaviour.
7. The report-menu popover at 768 touches the next card's top edge by 1px; no control overlaps.

## 8. Not checked

- The **Contest tab** of the composer at tablet widths: the mock cannot enable it (`callerCanEnter` false), so `composer-contest-tab` equals `composer-empty`. Not seen.
- **Widths between 821 and 1023** (the tray's left edge is x=65 at 821 by the formula; not seen).
- Firefox and WebKit (not installed); a real tablet; touch input; a real Windows High Contrast theme (Chromium's forced-colors emulation was used); a screen reader.
- The animations in motion (reduced motion was on; the mid-fade shots of the previous round were not re-taken).
- Dark mode (light only, as the brief says).
- The 1280 and 390 BEFORE shots taken as baselines were not opened, so they are not committed.

## 9. Numbering

The brief asked for Decision Log #746 and register Section 313. On `origin/main` `828cd0f` the last used were #777 and Section 325; the entry was first written as #772 and Section 320 on `f6b280d` and renumbered when `main` was merged in. No register row was added, so the counters (379 B-IDs) are as CH-H47 left them. The Build Plan docx has no row for #772, like #766 to #777.
