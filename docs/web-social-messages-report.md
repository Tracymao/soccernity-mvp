# Messages and the Community chat tray, premium pass (Decision Log #711, register Section 288)

Branch: `sprint-6/web-social-messages` in the brief; the harness assigned `claude/festive-cannon-f2e0vr`, which is where this was pushed.
Numbering: the brief said Decision Log #707 and register Section 284. Both were taken on `main` before this merged (the Bants Figma half), and #708 to #710 and Sections 285 to 287 belong to other open PRs, so this is #711 and Section 288. The Figma half of this work (PR 1090, #708) may still name #707 as its Dev half.
Scope: **visual and layout only.** No change to routes, API calls, validation, wording, element order or copy (the `[COPY PENDING LEGAL REVIEW]` strings are untouched). No new colour, no new dependency, no new breakpoint (the existing 600px stays). Safeguarding behaviour (block and report, sensitive-media blur, the under-16 message, "removed by Soccernity", who-can-message, private profiles) is untouched: no component logic changed except the presentational motion hook and one class on the unread badge text (section 5).

## 1. What changed

| File | Change |
| --- | --- |
| `apps/web/src/styles/socialControls.css` (new) | The shared control values, exact brief content. Imported from five components as `import "../styles/socialControls.css";` ahead of the page sheet, never `@import`ed in CSS. |
| `apps/web/src/pages/messages/MessagesPage.css` | Inbox, new-message page and conversation page. Token-only radii and type, Montserrat 600 titles, hit areas, entrance classes, reduced-motion block. |
| `apps/web/src/pages/messages/actions/messageActions.css` | Hover menu, action sheet, edit mode, delete choice and confirmations, delete chat, toast. |
| `apps/web/src/pages/community/messages/CommunityMessages.css` | The tray panel, chat windows and minimised bars. |
| `apps/web/src/pages/messages/actions/useMessageMotion.ts` (new) | Presentational hook: which bubbles animate. Reads the message list, calls nothing, changes nothing. |
| `MessagesPage.tsx`, `ConversationPage.tsx`, `ChatWindow.tsx`, `NewConversationPage.tsx`, `ActionUi.tsx`, `CommunityMessages.tsx` | Import of the shared sheet; the `useMessageMotion` call, class names for the motion states and a `key` on the bubble text so an edit remounts it and cross-fades; a module flag so the inbox entrance plays once per page load; a visually hidden " unread" in the badge (the `aria-label` is kept). |
| `apps/web/src/pages/messages/messagesPremium.test.ts` (new) | 117 tests that read the CSS and the hook (section 6). |
| `apps/web/src/pages/community/messages/trayMotion.test.tsx` (new) | 6 component tests for the tray stagger and the chat window close (section 6). |

## 2. Values set

- **Type.** Titles Montserrat 600 (`--sn-font-display`): inbox and new-message page title 24/32, conversation name 20/28, modal title 20/28, empty-state title 18/28, tray panel title 16/24. Everything else Inter (`--sn-font-ui`) from the `--sn-text-*` scale; nothing under 12px (smallest: 12px/16px for time stamps, hints, the "Seen" label, the edited label and the badge).
- **Radius.** Controls 8, rows and cards 12, large panels (empty-state card, modal, tray panel, chat window) 16, small inline items 6 (back link, error strip), pills and chips `--sn-radius-full`, avatars 50%. Bubbles 16 (the bubble was already 16 on `main`, and it is a card-sized surface).
- **Controls.** Fields 48 (inbox search, composer input, edit input). Inline buttons 40 with a 44px hit area from a `::after` (new-message button, recipient "Message" button, "Load earlier messages", edit Cancel, tray compose, chat window controls and send). Icon buttons 40 with a 44px hit area (conversation "more" button, per-message "more" button, tray compose, chat window controls). Chips 32. Primary page buttons 48 (empty-state call to action, composer Send, modal buttons, inbox "Load more").
- **Borders.** Control borders `--social-border` (navy 60% on white), hover `--social-border-hover` (navy 80%). Card and row borders stay `--sn-icon-inactive`.
- **Focus.** `:focus-visible { outline: 2px solid var(--sn-brand-navy); outline-offset: 2px; }` on every interactive element in the three sheets. No outline removed without a replacement. The inbox row ring (previously the browser's black default) is now navy (`inbox-row-focus-*`).
- **Motion.** Hover and press 150ms (`--social-fast`) on transform, opacity, colour and border-colour only. Entrance 240ms (`--social-enter`) with a 40ms stagger (`--social-stagger`). Menus: fade plus 4px rise at 150ms, modal fade plus rise at 240ms, elevation 2. Every new transition and animation has its own rule in a `prefers-reduced-motion: reduce` block, and the shared sheet also zeroes the three duration variables.
- **Tray stagger and chat window close (added after review, approved).** The first 8 tray rows ease in with the same 8px rise, 240ms and 40ms stagger as the inbox, once per page load: `MessagesSidebar.tsx` keeps a module flag and a local `entering` state, adds `msg-panel__list--enter` while the entrance plays and drops it after 600ms, so searching, loading more or coming back to the page never replays it. Closing a chat with its Close button no longer unmounts the window at once: `CommunityMessages.tsx` marks it `closing`, the window gets `chat-window--closing` (fade to 0 and a 4px drop over `--social-fast`, pointer events off), and it is removed 160ms later. With `prefers-reduced-motion` it is removed at once. Opening another chat while one is leaving drops the leaving one immediately (so it never takes a slot); reopening the same chat keeps it. Not covered: "Delete chat" (it closes the window through its own path and still removes it at once).
- **Motion rules in the hook.** First 8 inbox rows fade and rise 8px over 240ms, 40ms stagger, first load of the page only (a module flag; navigating back to the inbox does not replay it). Own sent message fades and rises 8px over 150ms. A live arrival from the other person fades over 150ms with no movement. Opening a thread animates nothing (the first snapshot marks nothing, and "Load earlier messages" prepends never animate). An edited or deleted message cross-fades its new state over 150ms.

Measured geometry (from the running pages in headless Chromium, `getBoundingClientRect` and computed style; widths 1280 and 390 for the page, 1280 and 1024 for the tray):

| Element | Measured |
| --- | --- |
| Inbox row | 76px tall, radius 12 |
| New message button | 40 tall, 44 hit area |
| Inbox "Load more" | 48 (200px wide at 1280, full width at 390) |
| Composer input and Send | 48 and 48; at 390 the input is 48 and Send is 48 stacked |
| Conversation "more" | 40x40, 44x44 hit area |
| Edit input / Save / Cancel | 48 / 40 (52 at 390) / 40 with a 44 hit area |
| Menu | radius 12, items 56 and 44 tall |
| Action sheet / modal | radius 16 (top corners only at 390, where it is a bottom sheet), buttons 48 (52 at 390) |
| Tray search / chip | 40 / 32 |
| Tray compose / chat controls | 40x40 with 44x44 hit areas |
| Chat window | radius 16; minimised bar 64 tall, radius 12 |
| Chat input / send | 40 / 40 |

## 3. States restyled

All states with a screenshot pair. Page (1280, 820, 390): inbox loading, empty, list with unread rows, no selection, row hover, row focus, load error, under-16, load more (idle, loading, error); new message (empty search, focus, results, searching, no match, start error, starting); conversation (thread, empty thread, composer typed, sending, send error, load earlier idle and loading, load error, not found, under-16, removed by Soccernity, deleted by me, deleted by the other person, edited label, seen label, header focus); actions (menu on my message, menu on theirs, conversation menu, edit default, saving, save error, edit window closed, delete choice for my message, delete choice for theirs, confirm for me, confirm for everyone, deleting, confirm error, delete chat confirm, deleting, error). Tray (1280 and 1024 for the first of each group): panel list, chips, search, search focus, row hover, load more, empty, error, under-16, one chat, two chats, minimised, menu, sending, send error, seen and edited, removed and deleted, chat loading, chat load error.

Screenshots live in `docs/screens/web-social-messages/` as `<state>-before-<vw>.png` and `<state>-after-<vw>.png`: 188 before and 188 after (69 states at 1280, 50 at 820 and 390, 19 tray states at 1024). The before set was captured from a clean `main` checkout.

## 4. Contrast (computed, not eyeballed)

Computed from the real token values with the WCAG relative-luminance formula, and asserted in `messagesPremium.test.ts`:

| Pair | Ratio | Needed |
| --- | --- | --- |
| Navy text on white | 12.58:1 | 4.5 |
| Secondary text (navy 70%) on white | 5.01:1 | 4.5 |
| Secondary text on the green-tint unread row | 4.79:1 | 4.5 |
| Navy text on the brand green (own bubble, badge) | 5.28:1 | 4.5 |
| White on navy (primary button, send) | 12.58:1 | 4.5 |
| White on navy at the 0.75 disabled opacity | 5.82:1 | 4.5 |
| Disabled composer Send (secondary text on the green tint) | 4.79:1 | 4.5 |
| Control border (navy 60%) on white | 3.76:1 | 3 |
| Control border on the green tint | 3.63:1 | 3 |
| Control border hover (navy 80%) on white | 6.80:1 | 3 |
| **Block User text (alert `#FA0606`) on white** | **4.12:1** | 4.5, **fails, left as is** (section 8) |

## 5. Code only (the code ships these; Figma was not opened, so these are candidates, not confirmed)

I did not open the Figma file in this session. The list is states the code renders that I would expect a design to omit; check each against Figma before treating it as "never drawn".

- Inbox load-more error: `inbox-load-more-error-*`; load-more loading: `inbox-load-more-loading-*`.
- Inbox under-16: `inbox-under-16-*`; conversation under-16: `conv-under-16-*`; tray under-16: `tray-panel-under-16-*`.
- New message start error and starting: `new-start-error-*`, `new-starting-*`; searching: `new-searching-*`.
- Conversation load error, not found, send error, sending: `conv-load-error-*`, `conv-not-found-*`, `conv-send-error-*`, `conv-sending-*`.
- "Seen" label and the edited label: `conv-seen-label-*`, `conv-edited-label-*`.
- Edit save error, edit window closed, saving: `act-edit-save-error-*`, `act-edit-window-closed-*`, `act-edit-saving-*`.
- Confirm error and deleting: `act-confirm-error-*`, `act-confirm-deleting-*`; delete chat deleting and error: `act-delete-chat-deleting-*`, `act-delete-chat-error-*`.
- Tray chat load error and loading, send error, sending: `tray-chat-load-error-*`, `tray-chat-loading-*`, `tray-chat-send-error-*`, `tray-chat-sending-*`; tray panel error: `tray-panel-error-*`.
- The visually hidden " unread" text in the inbox badge: no screenshot (not visible). It exists so the badge number is not announced bare; the `aria-label` is kept.

## 6. Checks run

Lint, typecheck and the touched tests in one process, the way the brief asks. No full suite, no API tests, no build, no e2e.

- `tsc --noEmit` in `apps/web`: clean.
- `eslint` on `src/pages/messages`, `src/pages/community/messages`, `src/pages/MessagesPage.tsx`, `src/styles`: clean.
- `vitest run` on `src/pages/messages`, `src/pages/community/messages`, `src/pages/MessagesPage`: 11 files, 357 tests, all pass, including the 117 in `messagesPremium.test.ts` and the 6 in `trayMotion.test.tsx`: tokens only and no hex; radius and type scales; no text under 12px; transitions limited to transform, opacity, colour and border-colour on the shared durations; one reduced-motion rule per new transition, including the `:hover:not(:disabled)` and `:active:not(:disabled)` ones; focus rings; the geometry table above; hit areas and the border-aware inset; `flex: none` on the fixed-height inputs in the column layout; the tray `flex-shrink`; only the 600px breakpoint; the kept fills; the load order of the shared sheet in the five components; the exact content of the shared sheet; computed contrast; `renderHook` tests for `useMessageMotion` (initial load, own send, live arrival, prepend, edit, delete, reload), and the tray stagger and close CSS (delays 2 to 8, keyframes, `CLOSE_MS` at least 150 and within 50ms of it, `ENTRANCE_MS` at least 520). `trayMotion.test.tsx` mounts the tray: the entrance class is present on first load, dropped after it plays and absent on a remount; Close keeps the window mounted with the closing class and then removes it; a second press is ignored; reduced motion removes it at once; opening another chat or reopening the same one while it leaves behaves as above. The existing close test in `CommunityMessages.test.tsx` now waits for the removal instead of expecting it synchronously.

Browser pass (not committed): a Playwright script against a Vite dev server with every API call mocked, run once, Chrome killed afterwards. It took the 376 screenshots, measured the table in section 2, and swept a layout check (horizontal overflow, elements outside the viewport) over 12 scenes at 1280, 1024, 820, 768, 600, 390 and 320: no horizontal overflow and no element outside the viewport in any scene that rendered. Tray scenes do not render at 820 and below by design (the tray is desktop-only). The first run of three action scenes at 320 timed out because the script long-pressed a message that was below the fold; after scrolling it into view first, all three passed. That was the script, not the page.

### Defects the measurement caught (all fixed, all covered by a test)

- At 390 the edit input was 21px tall (a column flex `flex: 1` collapsed it); now 48.
- Bordered 40px buttons had 42px hit areas (an `::after` inset is relative to the padding box); now 44.
- The tray search and chip were squeezed to 34px and 27px by the panel's `max-height`; now 40 and 32.
- The composer input at 600 and below was collapsed in a column on `main`; now 48.
- Reduced-motion rules had lower specificity than the hover and press rules (missing `:not(:disabled)`), so motion would not have switched off; fixed in all three sheets.

## 7. Not checked

- A real phone (iOS or Android): touch behaviour was exercised only through Chromium touch emulation and a dispatched `touchstart` for the long press.
- Firefox and Safari: Chromium only. `color-mix` and `::after` hit areas are the likeliest places for a difference.
- A screen reader (VoiceOver, NVDA, TalkBack): nothing was listened to. Only the markup and the `aria-label` on the badge were checked in code.
- Keyboard-only use end to end: focus rings were screenshotted for the inbox row, new-message search, conversation header and tray search. Tab order across the pages and the menus was not walked.
- Forced colours (Windows High Contrast).
- Real API responses and real data volumes: every response was mocked; the longest list was ten conversations and a six-message thread. Hundreds of conversations or very long messages were not tried.
- The entrance motion by eye: nobody watched or recorded the animations. For the tray stagger and the chat window close I read computed styles in Chromium with motion enabled: rows 1 to 8 carry `msg-row-enter` with delays 0 to 0.28s and row 9 none, the class is gone after about 900ms, and 70ms into a close the window is at opacity 0.74 with pointer events off and is removed by 320ms. The other motions (inbox stagger, own send, live arrival, edit and delete cross-fades, menus, modals) are covered by the tests and the end-state screenshots only.
- **The screenshot script ran with reduced motion on** (it was set so captures are deterministic), so every screenshot shows the reduced-motion end state, never a frame mid-animation.
- The full test suite, the API tests, the production build and the e2e suite: deliberately not run (brief).
- Screenshots were taken at device scale factor 1 (the repo-size precedent), not 2.

### How many screenshots I looked at

- Every AFTER contact sheet was opened: 25 page sheets and 10 tray sheets. A sheet shows two states at all widths, downscaled to roughly half size, so fine detail (hairline borders, 12px text) is not judged from them.
- About eight individual PNGs were opened at full size.
- I did not open every BEFORE screenshot. The before set exists for comparison; specific before and after pairs were compared, not all 188.
- Later spot checks: a 320 sheet (six scenes), a 600/768/1024 sheet (six scenes), and the re-captured row focus pair, all as contact sheets.

## 8. Noted but left out

- **Block User is red at 4.12:1** on white (the alert colour `#FA0606`). The brief freezes colours, so it stays; it fails the 4.5:1 text rule. Needs a Figma or Decision Log answer (a derived darker alert, or a non-text signal plus navy text).
- **"Delete chat" still removes the window at once.** The close fade covers the Close button only; delete chat goes through its own path (confirmation, then the conversation leaves the list too), which I did not change.
- **Sticky hover on touch devices.** Hover rules are not wrapped in `@media (hover: hover)`, so a tap can leave a hover state until the next tap. The 390 captures use media emulation to avoid it, which is not what a real phone does.
- **Inbox "Load more" is 48, not 40.** The brief says inline buttons 40 and primary page buttons 48; I took the specific item (a full-width page action) over the general one. Revert to 40 if that reading is wrong.
- **Unread previews are now 600.** The brief says "keep bold preview", but on `main` the unread preview was not bold, so this adds the weight rather than keeping it.
- **Edit mode on mobile.** "Stacked 52" is done for Save only; Cancel stays beside the title at 40 with a 44 hit area, because stacking it would reorder the DOM.
- **The non-interactive "Inbox" chip** in the tray has no hit area (it is not a control).
- **Live arrivals.** The CSS and hook path for a message arriving from the other person exist and are tested, but nothing in the app pushes messages into an open thread today (no polling or socket), so it cannot be seen yet.
- **"Deleted placeholder (seen by the other person / seen by the sender)"** was read as the deleted-by-me and deleted-by-the-other-person states.
- **Hover shadow is not transitioned**, to keep to the allowed transition properties; it changes at once.
- **`CommunityMessages.tsx` has no `CommunityPage.css` import on `main`**; I did not add one (that sheet is off limits).
- No earlier Decision Log entry is resolved or superseded, so no forward pointer is needed.
