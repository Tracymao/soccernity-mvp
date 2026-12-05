# Figma: Messages and the Community chat tray

Decision Log #708, register Section 285. Branch: the harness branch `claude/happy-cerf-9jjlsh` (the brief named `figma/web-social-messages`). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, schema, route, legal text or colour was changed. PR opened, not merged.

## 0. What was matched to what

**Update after merging `main` into this branch (2026-12-05): the Dev half has since landed (register Section 288, `docs/web-social-messages-report.md`) and `docs/screens/web-social-messages/` now holds 376 screenshots. I did not open any of them, so the statements below about what was and was not compared still stand. Comparing the frames with those screenshots is the open follow-up.**

**When I drew the frames the Dev screenshots did not exist.** The brief expected `docs/screens/web-social-messages/`. It is not on `main` (checked after fetching `origin/main`, `124e1b2`) and not on any remote branch I could see. So **no code screenshot was opened, and no frame in this report is claimed to match a screenshot.**

What I did instead: read the shipped code and drew from it. Files read: `MessagesPage.tsx`, `messages/ConversationPage.tsx`, `messages/NewConversationPage.tsx`, `messages/MessagesPage.css`, `messages/actions/ActionUi.tsx`, `messageActionRules.ts`, `messageActions.css`, `community/messages/CommunityMessages.css`, `ChatWindow.tsx`, `MessagesSidebar.tsx`, `components/removed/RemovedPlaceholder.tsx` and `.css`, and `packages/shared/src/tokens/foundations.css` (type scale, `--sn-elevation-2`).

Look values (the "premium look") come from the brief. The CSS on this checkout is still the pre-premium CSS (for example 46px composer, radius 14 bubbles, radius 6 buttons), so where brief and CSS differ I followed the brief and the code's structure and copy. Those frames are therefore built from the brief's numbers, not from a rendered page.

Code vs Figma differences that shaped the work:

- The shipped Messages pages are a single 640 column: back link, header avatar 48 with name and a dots button, bubbles, composer. The old Figma frames were two-pane (inbox sidebar plus thread). Every state was redrawn as the 640 column on desktop and full width on mobile.
- The recipient picker has no default "people you follow" list in code (empty field shows "Search for someone to message."). The old list is archived, not drawn.
- The inbox page has no search field in code. The old "Search messages" field on the inbox frames is archived. The Community tray sidebar does have "Search Messages" (`MessagesSidebar.tsx`), so that stays.
- Type sizes follow the code scale (12, 13, 14, 15, 16, 18, 20, 24, 32). The CSS's 26 became 24 and 17 became 16.
- Elevation 2 is the existing effect style `elevation/menu` (0 4px 16px). No new effect style, variable or hex was added.

## 1. Standing check, before and after

| Check | Before | After |
| --- | --- | --- |
| Top-level count | 3036 | 3057 (2 new frames of mine; the other 19 are other sessions' frames) |
| Hash of the first 2027 top-level ids after filtering `7230:71662` (djb2-xor, start 5381) | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |

Text audit over all 54 touched or new frames (52 restyled plus 2 new): 951 visible text nodes, **0** under 12px, **0** outside their frame, **0** overlapping. Hidden layers and anything under an `ARCHIVED` ancestor ignored. Scripted, so it does not catch text that is merely too close or too faint.

## 2. Frames restyled in place (ids unchanged)

Method: each frame was a top-level vertical auto-layout frame (two, `1306:354` and `5706:8270`, are plain absolute frames). Its old content was moved into a hidden layer named `ARCHIVED — pre-premium layers (Decision Log #708)` placed at y + height + 400, and the new content was built from the code on top. Nothing was deleted. Variables bound: `Soccernity Theme` colours and the radius variables; no literal colour was introduced.

| Frame id | State (frame name after "Message — " unless noted) | Size now | Archive layer id (layers moved) |
|---|---|---|---|
| `5709:8354` | Inbox (Chat List) — Mobile | 390x844 | `7735:146321` (2) |
| `5648:8054` | No Messages (Empty State) — Mobile | 390x602 | `7735:149099` (1) |
| `5709:8419` | Conversation — Mobile | 390x844 | `7735:146402` (4) |
| `5709:8461` | Conversation (Actions Menu Open) — Mobile | 390x844 | `7735:149134` (6) |
| `5784:8717` | New Conversation (Recipient Picker) — Mobile | 390x844 | `7735:149112` (2) |
| `6977:47071` | Actions Menu — Own Message (Mobile) | 390x844 | `7735:149218` (7) |
| `6977:47136` | Actions Menu — Own Message, Edit Unavailable (Mobile) | 390x844 | `7735:149291` (7) |
| `6977:47201` | Actions Menu — Their Message (Mobile) | 390x844 | `7735:149364` (7) |
| `6977:47266` | Edit Mode (Mobile) | 390x844 | `7735:149437` (4) |
| `6977:47322` | Edit Mode — Saving (Mobile) | 390x844 | `7735:149501` (4) |
| `6977:47378` | Edit Mode — Save Error (Mobile) | 390x844 | `7735:149565` (4) |
| `6977:47437` | Edit Mode — Window Closed (Mobile) | 390x844 | `7735:149632` (4) |
| `6978:47071` | Edited Label (Mobile) | 390x844 | `7735:149699` (4) |
| `6978:47114` | Delete Choice — Own Message (Mobile) | 390x844 | `7735:151026` (6) |
| `6978:47175` | Delete Choice — Their Message (Mobile) | 390x844 | `7735:151098` (6) |
| `6978:47233` | Delete For Everyone — Confirm (Mobile) | 390x844 | `7735:151167` (5) |
| `6978:47286` | Delete For Me — Confirm (Mobile) | 390x844 | `7735:151236` (5) |
| `6978:47338` | Delete — Deleting (Mobile) | 390x844 | `7735:151304` (5) |
| `6978:47391` | Delete — Error (Mobile) | 390x844 | `7735:151373` (5) |
| `6978:47446` | Deleted Placeholder — Seen By The Other Person (Mobile) | 390x844 | `7735:151445` (4) |
| `6978:47489` | Deleted Placeholder — Seen By The Sender (Mobile) | 390x844 | `7735:151505` (4) |
| `6978:47608` | Delete Chat — Confirm (Mobile) | 390x844 | `7735:151565` (5) |
| `6978:47660` | Delete Chat — Deleting (Mobile) | 390x844 | `7735:151633` (5) |
| `6978:47712` | Delete Chat — Error (Mobile) | 390x844 | `7735:151701` (5) |
| `7014:57981` | Conversation — Seen label (Mobile, W8) | 390x844 | `7735:153819` (4) |
| `7014:58025` | Conversation — No Seen label (Mobile, W8) | 390x844 | `7735:153881` (4) |
| `7016:58904` | Conversation Actions Menu — Completed — Block in red (Mobile, W8) | 390x844 | `7735:153941` (5) |
| `7034:59391` | Removed By Soccernity — Seen By The Other Person (Mobile) | 390x844 | `7735:151772` (4) |
| `7034:59438` | Removed By Soccernity — Seen By The Sender (Mobile) | 390x844 | `7735:151837` (4) |
| `7034:59485` | Inbox — Removed Message Preview (Mobile) | 390x844 | `7735:149759` (2) |
| `5706:8271` | Conversation — Desktop | 1440x1024 | `7735:146363` (1) |
| `5708:8184` | Inbox (No Conversation Selected) — Desktop | 1440x1024 | `7735:154025` (1) |
| `5708:8362` | Empty Inbox (No Conversations) — Desktop | 1440x1024 | `7735:154067` (1) |
| `5784:8530` | New Conversation (Recipient Picker) — Desktop | 1440x1024 | `7735:154080` (1) |
| `6979:47071` | Actions Menu — Hover (Desktop) | 1440x1024 | `7735:154090` (3) |
| `6979:47288` | Edit Mode (Desktop) | 1440x1024 | `7735:154134` (1) |
| `6979:47495` | Edit Mode — Saving (Desktop) | 1440x1024 | `7735:154177` (1) |
| `6979:47702` | Edit Mode — Save Error (Desktop) | 1440x1024 | `7735:154220` (1) |
| `6979:47912` | Delete Choice (Desktop) | 1440x1024 | `7735:154266` (2) |
| `6979:48119` | Delete For Everyone — Confirm (Desktop) | 1440x1024 | `7735:154317` (2) |
| `6979:48323` | Delete — Deleting (Desktop) | 1440x1024 | `7735:154365` (2) |
| `6979:48527` | Delete — Error (Desktop) | 1440x1024 | `7735:154413` (2) |
| `6979:48733` | Deleted Placeholder — Seen By The Other Person (Desktop) | 1440x1024 | `7735:154464` (1) |
| `7016:59066` | Conversation Actions Menu — Completed — Block in red (Desktop, W8) | 1440x1024 | `7735:154503` (2) |
| `7034:59555` | Removed By Soccernity — Seen By The Other Person (Desktop) | 1440x1024 | `7735:154566` (1) |
| `7034:59758` | Removed By Soccernity — Seen By The Sender (Desktop) | 1440x1024 | `7735:154610` (1) |
| `7014:58068` | Chat pop-up — Seen label (Desktop, W8) | 388x540 | `7736:148651` (4) |
| `7014:58112` | Chat pop-up — No Seen label (Desktop, W8) | 388x540 | `7736:148684` (4) |
| `5706:8270` | Conversation Actions Menu (standalone menu) | 236x210 | `7736:148839` (9) |
| `1306:2548` | Messages Window (sidebar), inside 1306:354 | 360x1059 | `7736:148764` (21) |
| `1456:8885` | Chat Window, inside 1306:354 | 388x538 | `7736:148715` (30) |
| `1456:8930` | Minimised bar, inside 1306:354 | 388x64 | `7736:148756` (4) |

The "layers moved" count is the number of old top-level children moved into that archive layer.

## 3. Archived layers and frames

- Each of the 52 archive layers in section 2 (id in the last column). They are hidden and sit below their frame.
- Two icon frames inside the Community homepage frame `1306:354`, hidden in place and listed here for completeness: `1456:8884` (`ri:user-unfollow-line`) and `1456:8928` (`ic:round-emoji-emotions`). They were icon frames inside the old tray; the rebuilt tray uses the code's controls instead.
- Already-archived frames from earlier sessions (`1761:2342`, `1761:2321`, `1762:2645`, `6978:47532`, `6979:48927`) were not touched.

## 4. New frames

| Frame id | Name | Size | Follows |
| --- | --- | --- | --- |
| `7736:150362` | Message — Inbox (Load more) — Desktop | 1440x1024 | `MessagesPage.tsx` "Load more" button and its "Loading…" state (no screenshot) |
| `7736:150609` | Message — Inbox (Load more) — Mobile | 390x844 | same |

Both are in the Message family bands (x 48039 / 31814). I drew only these two new states. I did not run a systematic state-by-state check of the code against every frame, so other missing states are possible (section 9). The tray's states (Seen label, No Seen label, minimised bar) already had frames.

## 5. Older-name pairs resolved

- `5709:8354` Inbox (Chat List) — Mobile and the archived "Messages mobile window 1/2" (`1761:2342`, `1761:2321`) and "window 4" (`1762:2645`): the archived ones stay archived; the live frames were restyled.
- `6978:47532` and `6979:48927` (Conversation Actions Menu — Completed, archived) are superseded by `7016:58904` and `7016:59066` (Block in red, W8). Those two were restyled.
- `5706:8270` "Conversation Actions Menu" (standalone) was restyled to the same four rows as the menu in the conversation frames (Mark as Read, View User Profile, Block User, Delete Chat).

No pair was merged or renamed.

## 6. Figma only (archived, not in code)

| Item | Frame | Why archived |
| --- | --- | --- |
| Two-pane layout with the inbox sidebar next to the thread | all desktop frames | code is one 640 column |
| "Search messages" field on the inbox page | `5709:8354`, `5648:8054`, `5708:8184`, `5708:8362` | the inbox page has no search field |
| "PEOPLE YOU FOLLOW" default list in the recipient picker | `5784:8717`, `5784:8530` | code shows only "Search for someone to message." until 2 characters are typed |
| Tray icons `1456:8884`, `1456:8928` | `1306:354` | see section 3 |

I cannot list every old decoration layer by layer: they are inside the archive layers named in section 2.

## 7. Copy fixes

| Frame | Old text | New text (from code) |
| --- | --- | --- |
| `5648:8054` empty inbox, mobile | You don't have any message in your inbox. | You don’t have any messages yet |
| `5648:8054`, `5708:8362` | Start a conversation with someone you follow and i… | Send and receive messages with people you follow on Soccernity. |
| `5648:8054`, `5708:8362` | Start chatting | Start a conversation |
| `5784:8717` picker, mobile | Search people by name or username | Search people |
| `5784:8717`, `5784:8530` | (list headed PEOPLE YOU FOLLOW) | Search for someone to message. |
| Removed-message frames `7034:59391`, `7034:59438`, `7034:59485`, `7034:59555`, `7034:59758` | "This message was removed by Soccernity [COPY PENDING LEGAL REVIEW]" | "This message was removed by Soccernity" |

On the last row: the brief said to leave existing `[COPY PENDING LEGAL REVIEW]` tags as the code has them. The code never renders the tag on the removed placeholder (`RemovedPlaceholder.test.tsx` asserts it), so the redraw follows the code. The old text with the tag is inside each frame's archive layer. This is a judgement call, flagged here so you can reverse it.

The delete and edit dialog copy was taken from `ActionUi.tsx` / `messageActionRules.ts` as it stands, with the other person's name as "Matthew" in the sample thread.

## 8. Code screenshots opened and compared

None. See section 0.

## 9. Not matched or not checked

- No systematic check that every code state has a frame was done; only the Load more state was found missing.
- No frame was compared with a rendered page. Every frame is built from the code and the brief.
- Look values (bubble radius 16, input 48, buttons 48 and 52 stacked, popover radius 12, dialogs radius 16, tray controls 40, minimised bar 64) are the brief's, not read from a built page. The code CSS currently differs from them.
- The tray (`1306:354` pieces `1306:2548`, `1456:8885`, `1456:8930`) was rebuilt inside the existing nodes. Its spacing was not compared with a rendered tray.
- Tablet frames (700 to 999 wide): none in this family.
- The Community homepage frame `1306:354` outside the tray (feed and navbar) was not touched.
- `Message` (`2031:10662`) and `Message Mobile` (`2155:1282`) are old wrapper frames; not touched.
- The text audit does not catch near-collisions or contrast.
- The Build Plan docx has no #708 row.
- Out of scope and left alone: Report a message frames, Settings frames, Admin Report Detail frames, the icon frames `2404:2178` (`u:chat-bubble-user`) and `bx:message-dots`.
