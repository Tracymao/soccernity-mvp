# Figma: the Report dialog frames, premium look and state check (A11-B)

Decision Log #818, register Section 355. Branch `claude/confident-meitner-mocqfd` (the brief names `figma/web-report-dialog`; the session harness fixes the branch). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, test, copy string, route or colour changed. Not merged.

**Counts.** `states in scope 31; opened both 22; measured 9; rule only 0; not reached 0; frames changed 40; frames drawn 18; layers archived 18`.

**How this was done, in two passes.** Pass 1 restyled the 40 frames from the shipped code and the look values in the brief, because the Dev half (A11-A, `docs/screens/web-report-premium/`) was not on `main` yet. Dev then landed. Pass 2 (this version of the report) merged `main`, read the Dev CSS and report, opened the Dev screenshots beside the frames, corrected the frames to the measured Dev values, and drew the Dev-listed code-only states that belong to this family. `opened both` means the Dev PNG and the Figma frame (screenshot, 1000px or less) were both looked at and compared; `measured` means the values were read from the frame by script and compared to the shipped CSS and strings, with no Dev picture for that state.

## 1. Standing check, before and after

| Check | Before | After |
|---|---|---|
| Hash of the first 2027 top-level ids after filtering `7230:71662` (djb2-xor, start 5381) | 3527024778 | 3527024778 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3450 | 3546 |

The count rose by 96: 26 are mine (18 new frames and 8 label strips, indexes 3516 to 3541, all at the end of the page) and 70 are other builders' frames added to the shared file in the same window (Settings, Grassroots, Tournaments frames sit in the same tail; none in this family). Nothing was deleted.

Text audit over all 58 frames (the 40 restyled and the 18 new; script, hidden layers and anything under an `ARCHIVED` layer ignored; rows scrolled out of a list's clip ignored, rows at the clip edge clipped to it): 915 visible texts, 0 under 12px, 0 outside their frame, 0 overlapping. Fonts: Inter everywhere, Montserrat only on layers named `Title`, 0 wrong. Radius 999: none outside the two badge pills (`Pill — You`, `Pill — Reported message`). Premium rail check: these frames have no rail; no selected row has a solid navy fill (selected rows are the green tint with a `color/border/field` border); 0 fixed.

## 2. Ledger

Dev shots: `docs/screens/web-report-premium/<name>-after-1280.png` and `-after-390.png`. Frame ids are desktop / mobile. "Opened at" says which width pair was looked at; all other numbers in a row were read back by script.

| State | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| In-app 01 Post, nothing chosen | `post-reason` | `6946:40232` / `6946:40823` | opened both (390) | matched |
| In-app 02 Post, category chosen | `post-selected` | `6946:40301` / `6946:40892` | opened both (390) | matched |
| In-app 03 Comment, nothing chosen | `comment-reason` | `6946:40371` / `6946:40962` | opened both (390) | matched |
| In-app 04 User, nothing chosen | `user-reason` | `6946:40440` / `6946:41031` | opened both (390) | matched |
| In-app 05 Other, details required, empty | `post-other-needs-details` | `6946:40509` / `6946:41100` | opened both (390) | matched |
| In-app 06 Other, details written | no shot | `6946:40580` / `6946:41171` | measured | restyled |
| In-app 07 Submitting | `post-sending` | `6946:40650` / `6946:41241` | opened both (390) | matched |
| In-app 08 Send error | `post-error` | `6946:40720` / `6946:41311` | opened both (1280) | matched, copy fix, 2 layers archived each |
| In-app 09 Sent | `post-done`, `bants-done`, `user-done` | `6946:40796` / `6946:41387` | opened both (390) | matched, copy fix |
| In-app 10 Bants room, nothing chosen (new) | `bants-reason` | `7945:194520` / `7945:194793` | opened both (390) | drawn |
| In-app 11 Bants room, Submitting (new) | `bants-sending` | `7945:194572` / `7945:194845` | opened both (390) | drawn |
| In-app 12 Comment, Submitting (new) | no shot | `7945:194625` / `7945:194898` | measured | drawn |
| In-app 13 User, Submitting (new) | `user-sending` | `7945:194678` / `7945:194951` | opened both (390) | drawn |
| In-app 14 Post, Child safety chosen (new) | `post-childsafety-selected` | `7945:194731` / `7945:195004` | opened both (1280) | drawn |
| Message 01 Nothing chosen (no context step: Submit report) | `message-plain-reason` | `7011:57155` / `7011:56930` | opened both (390) | matched |
| Message 02 Reason chosen | no shot | `7011:57207` / `7011:56982` | measured | restyled |
| Message 03 Sending | no shot | `7011:57260` / `7011:57035` | measured | restyled |
| Message 04 Sent | `message-plain-done` | `7011:57313` / `7011:57088` | opened both (390) | matched, copy fix |
| Message 05 Could not send | no shot | `7011:57321` / `7011:57096` | measured | restyled, copy fix, 2 layers archived each |
| Message 06 Next, disabled (new, message with a context step) | `message-reason-next-disabled` | `7945:195596` / `7945:195066` | opened both (390) | drawn |
| Message 07 Next, enabled (new) | `message-reason-next-enabled` | `7945:195649` / `7945:195119` | opened both (390) | drawn |
| Context 01 Default, none selected | `message-context-default`, `message-context-long-list-default` | `7025:60129` / `7025:59162` | opened both (1280 and 390) | matched, pill order fix |
| Context 02 Some selected | `message-context-selected` | `7025:60379` / `7025:59413` | opened both (390) | matched, pill order fix |
| Context 03 Limit reached, 20 of 20 | `message-context-20-of-20` | `7025:60636` / `7025:59671` | opened both (390) | matched after fix (include button disabled; mobile buttons stacked, as the shipped wrap does) |
| Context 04 Loading | no shot (code has no such state) | `7025:60908` / `7025:59944` | measured | restyled; Figma only |
| Context 05 Could not load | no shot (code has no such state) | `7025:61013` / `7025:60050` | measured | restyled; Figma only |
| Context 06 Sent, with messages | `message-context-done-with-messages` | `7027:59171` / `7027:59162` | opened both (390) | matched, copy fix |
| Context 07 Submitting (new) | `message-context-sending` | `7945:195703` / `7945:195173` | opened both (390) | drawn |
| Context 08 Could not send (new) | `message-context-error` | `7945:195913` / `7945:195383` | opened both (390) | drawn |
| Target menu G6-1 (verify only) | no shot | `7116:69268` | measured against the shipped CSS | not changed, 3 differences (section 6) |
| Target menu G6-2 (verify only) | no shot | `7116:69318` | measured against the shipped CSS | not changed, 3 differences (section 6) |

Dev-listed states that have no frame of their own because the dialog is the same as a frame above: `bants-done` and `user-done` (opened at 390; the card is the In-app 09 card word for word), `message-plain-done` (Message 04), `message-context-long-list-default` (Context 01). Dev-listed states left out because they are not dialog frames of this family: `post-reported-note` (the plain "Reported" note that replaces the trigger; it is a post-header state, owned by the social frames), `limit-sheet-post-reason` (the daily-limit sheet, an earlier media round), and the `public-*` states (the public report page, A11-C). Interaction shots (`focus-`, `hover-`, `forced-`, `progress-`) are not drawn.

## 3. What the restyle did (every frame, ids unchanged)

Values are the shipped Dev CSS (`ReportAction.css`, `ReportFields.css`, `ReportContextStep.css`); where pass 1 used the brief's numbers and the Dev CSS differed, pass 2 followed the CSS.

- **Dialog shell** (58): radius 16 (`radius/xl`), white `color/background/surface`, padding 24, gap 16, shadow = effect style `elevation/menu` (elevation 2). Widths 440 on desktop, 358 on mobile. Frame heights follow the content. The scrim keeps its fill.
- **Heading** (58): a `Heading` frame (title and line, gap 8). Title Montserrat Semi Bold 20/28; line Inter 400 14/22, `color/text/secondary`. Legend and labels Inter 600 13/20. Required-details hint Inter 500 13/20 secondary. Counter Inter 500 12/16 secondary, right aligned.
- **Category rows**: 48 tall, radius 12, 1px `color/icon/inactive` border, gap 4, padding 14 on the sides; selected row green tint 12% with a 1px `color/border/field` border; radio a 20px ring with a 10px dot.
- **Details field**: radius 8, 1px `color/border/field`, 96 tall, white (`color/background/page`) fill, Inter 400 14/22; while Submitting the fill and text use the disabled grey (`color/icon/inactive`, navy text, no opacity).
- **Buttons**: 48 tall, radius 8, Inter 600 14/22, gap 12, padding 16, equal widths (flex 1), the wider label taking what it needs; a lone Close fills the row. Disabled (empty form, Submitting): fill and border `color/icon/inactive`, navy text, opacity 100%. Cancel while Submitting is disabled the same way.
- **Send error**: one line, Inter 500 13/20, navy, no box and no icon.
- **Context step** (12 restyled, 2 new): list region 320 tall; rows radius 12, white, 1px inactive border, padding 12 (13 plus a 2px navy border on the reported row), gap 6; reported row white with the navy 2px border and an empty 20px slot instead of a checkbox; pills Inter 600 12/16 with 2/8 padding; callout a left 3px navy border on the green tint with padding 12/14 (the old accent bar rectangle is archived); counter Inter 600 13/20; "Clear selection" Inter 500 12/16 underlined; limit line Inter 500 13/20; "Include the messages shown" a 40 tall radius 8 outline button; on mobile the bar stacks, counter on top and the button full width below it. The list is scrolled so the reported message sits in the middle.
- **Load states** (4): skeleton rows with the row radius and border; the load-error callout in Inter with a 40 tall "Try again" outline button.

## 4. Copy fixes (code wins)

| Frame ids | Old text | New text (code string) |
|---|---|---|
| `6946:40796`, `6946:41387`, `7011:57313`, `7011:57088`, `7027:59171`, `7027:59162` | Reported — thanks | Reported, thanks (`ReportAction.tsx`) |
| `6946:40720`, `6946:41311`, `7011:57321`, `7011:57096` | Couldn’t send your report / Check your connection and submit again. What you wrote is still here. | Couldn't submit that report. Please try again. (`reportSubmitErrorMessage`; one plain line, no heading, no icon) |
| the 10 context frames that carry the callout (`7025:59162`, `7025:59413`, `7025:59671`, `7025:59944`, `7025:60050`, `7025:60129`, `7025:60379`, `7025:60636`, `7025:60908`, `7025:61013`) | Our safeguarding team will see the messages you choose, and the message you are reporting. [COPY PENDING LEGAL REVIEW] | Our safeguarding team will see the messages you choose, and the message you are reporting. (`CONTEXT_WORDING.safeguarding` carries no tag; the brief says to leave the tag as the code has it) |

Layout fixes that follow the code's order (not copy): the "Reported message" badge sits on its own line above the name and time in the desktop reported rows and in all six reported rows' markup order; the limit line sits under the counter bar; the reported row has an empty slot, not a checkbox.

Strings checked and equal to the code: all nine category labels, "What’s the problem? (choose one)", "Details (optional)" and "(required)", both placeholders, "Details are required when you choose Other.", "0 / 500", "Submit report", "Next", "Submitting…", "Cancel", "Close", "Our team will review it.", the context title, subtitle, "N of 20 selected", "Clear selection", "Include the messages shown", "All shown messages included", "That’s the most we can include.", "Submit with N messages", "Back", "Reported message", "You", "N messages from the chat were included with your report.", and the titles "Report this post / comment / user / room / message".

## 5. Archived layers, new frames, pairs, "Figma only"

- **Archived (18 layers, never deleted)**, each inside a hidden layer `ARCHIVED — pre-premium layers (Decision Log #818)` at y = frame height + 400. Eight from pass 1: the error icon and the second help line of the old send-error box (`6946:40786` and `6946:40790` in `7929:190792`, frame `6946:40720`; `6946:41377` and `6946:41381` in `7929:190793`, frame `6946:41311`; `7011:57144` and `7011:57148` in `7929:190798`, frame `7011:57096`; `7011:57369` and `7011:57373` in `7929:190799`, frame `7011:57321`). Ten from pass 2: the old callout accent bar rectangle in each context frame that has a callout: `7025:59217`, `7025:59468`, `7025:59726`, `7025:59999`, `7025:60105` (mobile 01 to 05) and `7025:60183`, `7025:60433`, `7025:60690`, `7025:60962`, `7025:61067` (desktop 01 to 05).
- **New frames (18)**, drawn from the Dev report's code-only list (section 6 of `docs/web-report-premium-report.md`), each a clone of its nearest neighbour with the code's differences applied, named like the neighbour, with a label strip where the neighbours have one (the in-app set has none). They sit **to the right of their row, at the neighbours' pitch (120 apart), not below it**, because the space below every row is taken (the in-app mobile row, the public page frames and the admin frames are directly under them) and nothing may move. In-app desktop `7945:194520`, `7945:194572`, `7945:194625`, `7945:194678`, `7945:194731` (x 6120 on, y 174000) and mobile `7945:194793`, `7945:194845`, `7945:194898`, `7945:194951`, `7945:195004` (x 4590 on, y 175700); message desktop `7945:195596`, `7945:195649` (x 3400 on, y 272300) and mobile `7945:195066`, `7945:195119` (x 2550 on, y 271100); context desktop `7945:195703`, `7945:195913` (x 4080 on, y 302300) and mobile `7945:195173`, `7945:195383` (x 3060 on, y 301100). The eight label strips are `7945:195118`, `7945:195172`, `7945:195648`, `7945:195702`, `7945:195382`, `7945:195595`, `7945:195912` and `7945:196125`.
- **Older-name pairs resolved: none.** I looked at every top-level frame whose name contains "report" outside these: the media-report sheets, the email frames, the admin frames and the notes are other families or other states; none draws the same state as one of mine. No tablet (700 to 999 wide) frame exists in this family; none drawn.
- **Figma only** (drawn, the code does not ship it; not archived because each is the only frame for its state, listed for the founder): Context 04 Loading (`7025:60908`, `7025:59944`) and 05 Could not load with "Try again" (`7025:61013`, `7025:60050`). The shipped step builds its list from the thread the page already loaded, so there is no loading, no load error, no retry. The founder decides whether to keep or archive them. The archived error icon, second help line and callout accent bars above are also Figma only.

## 6. Verify only: the target menu frames

`7116:69268` (G6-1) and `7116:69318` (G6-2) were read beside `ReportAction.css` (the menu part, which A11-A did not touch) and left unchanged. Same: radius 12, white surface, 1px `color/icon/inactive` border, elevation style, items 44 tall with radius 8 and 12px side padding, Cancel in the secondary colour, labels "Report post", "Report user", "Cancel". Different: (1) menu padding is 4 in the frames and 8 in the CSS (`.report-action__menu`); (2) the items have gap 0 in the frames and 8 in the CSS; (3) item labels are Inter 500 14/22 in the frames and 13/20 in the CSS. The frame width is a fixed 220; the CSS menu takes its container's width. There is no Dev screenshot of the menu, so these are `measured`.

## 7. Not matched or not checked

- The frames draw the dialog over a plain grey scrim; the Dev shots show the live app behind it. Not matched on purpose.
- The Dev shots are viewport-sized: on a short phone the card scrolls under a sticky button row, so the form shots cut off the field and counter. The frames draw the whole card.
- The Dev context shots use "The other person" as the sender in test data; the frames use a handle (`@matthew_amuloko`) in the reported row. Data, not layout. The Dev sending and error shots show the list scrolled to its top, the frames keep the reported message in the middle (what the code does on open).
- The sample selection differs between Dev and Figma in several shots (which category is chosen, how many messages are ticked); styling matches, content does not.
- Comment Submitting has no Dev shot, so it is `measured`; In-app 06, Message 02, 03, 05 and Context 04, 05 likewise have no Dev shot. The two menu frames have none either.
- Only the pairs marked above were opened. Where a row says (390) the 1280 frame of the same state was checked by script, not by eye; where it says (1280) the 390 frame was. Context 01 was opened at both widths.
- Desktop frames for the new states were not opened beside the Dev shots except Child safety chosen.
- Mobile Context 03: the Dev shot wraps the buttons (primary above Back); the frame follows, with the list shortened to 260 so the dialog stays inside the 852 frame.
- Hover, press, keyboard focus, forced-colours and progress states are not drawn (the Dev shots that show a pointer-hovered row or a focused field are interaction states).
- The post-header "Reported" note is not a dialog frame and was not drawn.
- Tablet: no frame exists, none drawn.
- Section 3's "elevation 2" is the existing `elevation/menu` effect style; no new style, variable or hex was added.

## 8. Decision Log and register

Decision Log #818 and register Section 355 (`docs/build-register.md`, `docs/project-status-log.md`, and the Build Plan Word file row, all in this change).
