# Social fixes round, prompt 1A: Community, Posts, Messages and the chat tray

Decision Log #737, register Section 306, 2026-12-05 (the brief said #721 and Section 294; `main` took both, so the numbers moved). Code and docs only. No copy, route, API, schema or colour change; no new hex; light mode only.

**Branch.** The brief named `sprint-6/web-social-fixes-community-messages`. The harness assigned `claude/keen-mccarthy-x1tuie`, so the work is there. Nothing merged, no pull request opened.

**What this closes.** The behaviour freeze of rounds #703 and #711 was lifted for these items only: green and red as text, the disabled look, eight missing "Try again" buttons, the own-post popover overlap, the comments exit, the "Delete chat" exit, hover on touch devices, the tablet pass. The "Open" lines in Section 288 (Delete chat, Block User red) and the "green text needs a decision" in Section 280 are answered here.

Screenshots: `docs/screens/web-social-fixes-community-messages/` (638 files: 251 BEFORE from a clean `main`, 387 AFTER; names `<state>-before|after-<width>.png`).

---

## 1. What changed, with values

### 1.1 Green is never text

Active like, active save ("Saved"), the three "Load more" buttons (feed, comments, inbox and the tray list), links and the liked hover are now navy 600 (`--sn-brand-navy`). Green stays only as a 2px underline (offset 4px), the heart fill, a dot, a bar or a border. The heart fill uses `-webkit-text-fill-color`, so the glyph is green and the number beside it is navy.

The test (`communityPremium.test.ts`, `messagesPremium.test.ts`) fails on any text `color` of `var(--sn-brand-green)`. Allowed properties: `background`, `border-color`, `text-decoration-color`, `fill`, `stroke`, `outline-color`, `accent-color`. The three tray window icons (`chat-minimise.svg`, `chat-close.svg`, `chat-expand.svg`, used only by `ChatWindow.tsx`) were green strokes; they are navy now and a test reads the files.

Contrast, computed from `colors.light` in `@soccernity/shared`:

| Pair | Ratio |
|---|---|
| Green text on white (before) | 2.38:1 |
| Green text on green tint (before) | 2.16:1 |
| Navy on white | 12.58:1 |
| Navy on green tint | 11.42:1 |

### 1.2 Red is never text

"Block User" in the conversation menu: label navy, icon red (`.msg-menu__item--alert .msg-icon`). The Block confirm button stays navy. Every sheet in scope was searched for `semantic-alert` and `#FA0606`; none is left on text. The red icon is a non-text graphic: `#FA0606` on white is 4.12:1, which meets the 3:1 rule for graphics.

### 1.3 Disabled

Navy text on the grey fill (`--sn-icon-inactive`), `cursor: not-allowed`, no opacity change. Computed: **navy on that grey is 9.54:1**. (Secondary text on it would be 4.35:1, which is why the label is navy.) One recipe, applied to: Post, Reply, Send, the retry buttons, "Load more" (feed, comments, inbox, tray), the recipient result buttons, "Load older", the message menu items, edit Cancel, the edit input, the Final week arrows, the locked actions. `.post__action:disabled` keeps `cursor: progress` because it is busy, not forbidden.

### 1.4 "Try again" on eight load errors

| # | Error | Result |
|---|---|---|
| 1 | Community feed | **new** (`CommunityPage.tsx`), 48px |
| 2 | Post page | **new** (`PostPage.tsx`), 48px |
| 3 | Comments load, inside a post | **new** (`PostCard.tsx`), 40px |
| 4 | Messages inbox | **new** (`MessagesPage.tsx`), 48px |
| 5 | Conversation thread | **new** (`ConversationPage.tsx`), 48px |
| 6 | New-conversation recipient search | **new** (`NewConversationPage.tsx`), 48px |
| 7 | Tray inbox | **already had one** (`MessagesSidebar`, `.msg-panel__link-button`). Restyled to the 40px spec; behaviour untouched |
| 8 | Tray thread | **already had one** (`ChatWindow.tsx`, `.chat-window__retry`). Restyled; behaviour untouched |

Spec: 48px on a page, 40px in a card or panel; radius 8; `--social-border`; navy 600; 44px hit area (`::after`, so it does not depend on the padding box); the navy 2px focus ring. The button re-runs the same request, the error text stays until the request succeeds or fails again, and the button is disabled while it runs. Tests, one per new retry: a click makes a new request; success replaces the error; failure keeps it. The two old retries kept their existing tests ("shows a load error with a working Try again").

### 1.5 Own-post popover

The Report and own-post menus are placed from `.post__head` (relative): absolute, right 0, `top: calc(100% + 4px)`, 220px wide, `max-width: 100%`. They open downward, right-aligned, and flip up through the new `usePopoverFlip.ts` (a MutationObserver plus a viewport check) when there is not enough room below; `.post__report--flip` is the bottom variant. Escape closes both menus and returns focus to the trigger; focus moves into the menu on open (`OwnPostMenu.tsx`, `ReportAction.tsx`).

Measured overlap of the popover with the author name and the time, in px² (Chromium, throwaway harness):

| Width | BEFORE name / time | AFTER name / time |
|---|---|---|
| 320 | 283 / 224 (own), 30 to 40 / 398 (Report) | 0 / 0 |
| 360 | 283 / 224 (own), 46 to 60 / 398 (Report) | 0 / 0 |
| 390 | 63 / 224 (own), 789 / 224 (Report) | 0 / 0 |
| 560 | 0 / 0 (own), 0 / 0 (Report), 889 / 224 (Report with a long name) | 0 / 0 |
| 820 | 0 / 0 in all five cases | 0 / 0 |

So at 560 and 820 the own-post menus did not overlap before; only the long-name Report case at 560 did. All 25 cases AFTER (own menu, own settings, own delete, Report menu, Report with a long name, at 5 widths) read 0 and 0, 220px wide, inside the viewport horizontally, with no horizontal page scroll. The Report cases also read 0 against the Follow button (BEFORE 1065 to 1505, at every width). The flip up was proven near the bottom edge at 1280 and 390 (`popover-flip-up-before|after-*`).

### 1.6 Comments close

150ms (opacity to 0, 4px down), then unmount (`COMMENTS_EXIT_MS = 150`, `closeComments` in `PostCard.tsx`). Reduced motion closes at once. A repeated click does not stack timers (tested: one timer at a time, the earlier one is cleared). Focus returns to the comments button. Screenshots: `comments-closing-*`, `comments-closing-reduced-*`.

### 1.7 "Delete chat" in the tray

After the confirm and a successful delete call: the window fades 150ms with the 8px drop, and the conversation leaves the list as before (`chatDeleted` in `CommunityMessages.tsx` removes the row and calls `closeChat`, which keeps the existing 160ms close). Reduced motion removes it at once. On failure the window stays and shows the existing error. Three tests in `trayMotion.test.tsx`.

### 1.8 Live arrival

One test (`messagesPremium.test.ts`): a message that arrives through the existing hook takes the fade class and no transform. **This cannot be seen yet**: no polling or socket exists and none was added, so nothing arrives live. The same is true of a post pushed into the feed.

### 1.9 Hover

Every `:hover` in the touched sheets is inside `@media (hover: hover)`. A test in each premium test file parses the CSS with postcss and fails on an unwrapped one (`rulesOf`, `mediaParamsOf`).

---

## 2. States and screenshots

BEFORE and AFTER at 1280, 1024, 820, 768 and 390 for every changed state: feed (loaded, empty, error, retry loading, retry failed, liked and saved), composer (empty, focus, typed, Contest tab), Post page (loaded, error, retry states, comments open, empty, error, more, own hide), own-post menu (menu, settings, delete), Report menu, inbox (list, empty, error, retry states, load more, under 16), conversation (thread, menu, Block confirm, Delete chat confirm, under 16, load earlier, retry states), new conversation (focus, results, empty, error, retry states), tray (panel list, error, load more, under 16, chat one and two, minimised, menu, delete confirm and error, retry states). Popover open at 320, 360, 390, 560 and 820 (`own-popover-*`, `report-popover-menu`). Comments closing. Delete chat: confirm, fading, gone. Keyboard focus on like, save, comment, Follow, Report trigger, composer tab, composer submit and the tray controls (`kb-*`). Forced-colours versions of the feed, composer, tray (`forced-*`).

---

## 3. Keyboard walk

Tab and Shift+Tab on the feed (1280 and 390), the Post page, the inbox, a conversation, the new-conversation page and the tray (chat open), with the open menus, popovers and dialogs. Method: a throwaway Playwright script reads, at each stop, the element, its accessible name and its computed outline.

- Every stop in the page content shows a 2px solid navy ring with a 2px offset. No ring is clipped by an `overflow: hidden` parent (checked at each stop by walking the ancestors).
- Escape closes: the Report menu, the own-post menu and its settings and delete confirm, the conversation options menu and the Delete chat dialog. Focus returns to the trigger in all six (the script prints `closes=true; focus returns to trigger=true`).
- The tray controls (`Conversation options`, `Minimise chat`, `Close chat`) all show the ring.
- **Flagged by the script, not changed here:** the AppShell header links (logo, search, the nine nav links, Messages) report no outline. AppShell is outside this round and was not touched; this is a finding for whoever owns it. One more "no ring" line, "Search people" on the new-conversation page, is a script artefact: the ring is drawn on the wrapper (`.messages-search:focus-within`) and the script reads only the focused input. The rule is in `MessagesPage.css`.

---

## 4. Forced colours

`forcedColors: 'active'` in Playwright. **Chromium's emulation only flips the media query; it does not re-colour the page.** So it was checked by computed style, not by looking: `@media (forced-colors: active)` blocks were added at the end of `CommunityPage.css`, `MessagesPage.css`, `CommunityMessages.css` and `MediaUpload.css`. They give the sliding tab bar, the active heart, the unread dot, the upload progress fills and other background-only marks a system-colour border or fill (`Highlight`, `CanvasText`, `ButtonText`) under `forced-color-adjust`. The screenshots `forced-*` exist but look like the normal page for that reason. **Not tested: real Windows High Contrast.**

---

## 5. Accessibility tree

Playwright's accessibility snapshot of: a liked and saved post (`button "♥ 3 likes" [pressed]`, `button "🔖 Saved" [pressed]`), a post with comments open (`[expanded]`, `Reply` `[disabled]`), the Report menu, the own-post menu, the feed and inbox errors (`alert` with `button "Try again"`), the Block User row (name unchanged), the Delete chat dialog (`dialog "Delete this chat?"`), the tray error and the tray chat window (`region "Chat with Jordan Reyes"`, `Send` `[disabled]`). Role, name and state are as intended. Two things I noticed and did not change: the header Report and every comment Report button share the name "Report" (no post or person in the name), and the Report "menu" is plain buttons inside a `menu` role. This is not a screen-reader test.

---

## 6. Tablet 768, 820 and 1024

Opened at full size: 27 of 182 tablet AFTER screenshots (11 at 768, 7 at 820, 9 at 1024). **About 155 tablet screenshots were not opened.**

Found and fixed: the tray window icons were still green at 1024 (the three SVG assets above). Found and **left alone** (existing design or outside this round):
- At 1024 the floating chat window covers the feed cards beside it (existing layout).
- At 320 the Following pill squeezes the author name and overlaps the time (it did before; the popover no longer adds to it).
- An AppShell header sliver is clipped at 1024 (AppShell not in scope).

An experiment to let the post header wrap (`flex-wrap`) was tried and reverted: at 390 it pushed Report alone onto a third line. The diff has no `flex-wrap` and no `.post__identity` change.

---

## 7. Shared-sheet impact

`CommunityPage.css` also styles the post cards in these places; each was compared BEFORE and AFTER at 1280 and 390 (all opened at full size, 16 images; the tray exists only on desktop, so it has 1280 and 1024 pairs).

- **Bants room page with posts:** the liked "3 likes" is now navy with a green heart; Follow, Report, Save and Load more unchanged. The heading width differs by a few pixels between the two runs; the sheet is untouched, so I read it as font-loading timing (inferred, not traced).
- **Club fan page:** "Saved" is navy, not green. The "← Clubs" arrow draws thinner in AFTER; it is a text glyph in `ClubFanPage.tsx` and no touched file changes it, so I read it as a font-fallback difference in that run (inferred).
- **Profile Posts tab:** the liked count is navy with the green heart. **"Load more" there is still green text** (`.profile-load-more` in `ProfilePage.css`, not in this round's files).
- **Profile Saved tab:** "Saved" and the liked count are navy; same green "Load more" as above.
- **Chat tray (1280, 1024):** the three header icons are navy, Send is the grey fill with a navy label (it was a dim blue-grey), rows and bubbles unchanged.

---

## 8. Code only (for the Figma builder)

Not drawn in Figma and now real in code: the disabled grey recipe (grey fill, navy label); the retry button (48 and 40) in idle, loading and failed-again; the popover placement and flip; the navy tray window icons; the navy active like and Saved with a green heart; the Block User row (navy label, red icon); the 150ms exits (comments close, Delete chat). The motion cannot be drawn.

---

## 9. Not checked

- Firefox and WebKit: **not checked** (not installed here).
- A real phone: not tested.
- Real Windows High Contrast, and a screen reader: not tested.
- The animations were not watched in motion; computed styles and the end-state screenshots were read.
- Live arrival is invisible (section 1.8).
- Real API volumes: all data was mocked with `page.route`.
- The Figma file was not opened.

## 10. Noted but left out

- Profile "Load more" and the Block User dialog's "Cancel" are still green text (`.profile-load-more`, `ProfilePage.css`, `BlockUserDialog.tsx`; outside the files named in the brief). They should follow the same rule.
- The AppShell header links draw no focus ring in the walk, and the header clips a sliver at 1024.
- At 320 the Following pill squeezes the author name and overlaps the time (existing).
- The floating chat covers feed cards at 1024 (existing design).
- Header Report and comment Report share one accessible name; the Report "menu" is plain buttons.
- The Build Plan docx has no #737 row (and none for #703 or #711).

---

## 11. Checks run

`tsc --noEmit` on `apps/web`: clean. `eslint src/pages`: clean. The touched tests in one process: **31 files, 792 tests, all pass**. No full suite, build or e2e (by instruction). New or extended tests: the feed, Post page, comments, inbox, thread and recipient-search retries (each: the click makes a new request and the button is disabled while it runs; success replaces the error; failure keeps it), plus "no Try again on the under-16 restriction"; comments exit; popover flip; menu Escape and focus (`ReportAction.test.tsx`, new `OwnPostMenu.test.tsx`); Delete chat fade (3); the CSS tests for green and red as text, the disabled recipe, the retry sizes, hover wrapping, live-arrival fade, forced colours and the tray icons.

**Screenshots opened by me at full size: 62.** Tablet 27, the shared-place pairs 18 (the Bants room, Club fan, Profile Posts and Profile Saved pairs at 1280 and 390, the tray pair at 1280 and the Profile Saved and tray pairs counted once each), popovers 8, keyboard and exit shots 6, retry shots 3. The other roughly 570 files were not opened one by one; they came from the same scripts and were checked by computed values, not by eye.
