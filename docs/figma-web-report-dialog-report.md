# Figma: the Report dialog frames, premium look and state check (A11-B)

Decision Log #818, register Section 355. Branch `claude/confident-meitner-mocqfd` (the brief names `figma/web-report-dialog`; the session harness fixes the branch). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only: no application code, test, copy string, route or colour changed. Not merged.

**What was and was not done (read this first).** All 40 frames in scope were restyled in place and every one was measured against the look values: `states in scope 40; opened both 0; measured 40; rule only 0; not reached 0; frames changed 40; frames drawn 0; layers archived 8`. `opened both` is 0 because the Dev half (A11-A) had not put `docs/screens/web-report-premium/` on `main` when I started, and it still had not when I finished (checked with `git fetch` at the start and again before writing this). I worked from the shipped code (`ReportAction.tsx`, `ReportFields.tsx`, `ReportContextStep.tsx`, `reportReasons.ts`, `moderation.ts`, `ReportAction.test.tsx`) for every string and structure, and from the look values in the brief for every size. The shipped CSS on `main` is still the pre-premium look (radius 12, Inter 20/24 title, 12px subtitle, 999px pills, 10px counter), so the frames now differ from `main` on purpose until A11-A lands. Nine frames were also looked at by eye (list in section 7) but not against a Dev picture, so none is called compared. When the Dev screenshots land, the ledger below needs one pass of "open the pair, compare"; the points most likely to move are listed in section 8.

## 1. Standing check, before and after

| Check | Before | After |
|---|---|---|
| Hash of the first 2027 top-level ids after filtering `7230:71662` (djb2-xor, start 5381) | 3527024778 | 3527024778 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3450 | 3450 (no frame added or removed) |

Text audit over the 40 frames (script, hidden layers and anything under an `ARCHIVED` layer ignored; rows scrolled out of the list's clip are not rendered and are ignored): 900 visible texts, 0 under 12px, 0 outside their frame, 0 overlapping (the six scrolling context frames were re-run with each row clipped to the visible list). Fonts: Inter everywhere, Montserrat only on the 40 layers named `Title`. Radius 999: none left except the two badge pills (`Pill — You`, `Pill — Reported message`). Premium rail check: these frames have no rail; no selected row has a solid navy fill (selected rows are the green tint with a `color/border/field` border); 0 fixed.

## 2. Ledger

Dev shots: `docs/screens/web-report-premium/<surface>-<state>-after-1280.png` and `-after-390.png`. None exist on `main`, so the column reads "not on main" for every row. Frame ids are desktop / mobile. `measured` here means: every number the look sets was read back from the frame by script (dialog 440 or 358 wide, radius 16, padding 24, gap 16, elevation style, Title Montserrat 600 20/28, all other text Inter, rows 48 tall radius 12, field 96 tall radius 8 with `color/border/field`, buttons 48 tall radius 8 gap 12), all strings were compared with the code, and the result was 40 of 40 frames passing with 216 of 216 rows, 24 of 24 fields and 74 of 74 buttons on spec.

| State | Dev shots (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| In-app 01 Post, nothing chosen (Submit disabled) | not on main | `6946:40232` / `6946:40823` | measured (desktop looked at) | restyled |
| In-app 02 Post, category chosen | not on main | `6946:40301` / `6946:40892` | measured | restyled |
| In-app 03 Comment, nothing chosen | not on main | `6946:40371` / `6946:40962` | measured | restyled |
| In-app 04 User, nothing chosen | not on main | `6946:40440` / `6946:41031` | measured | restyled |
| In-app 05 Other, details required, empty | not on main | `6946:40509` / `6946:41100` | measured (mobile looked at) | restyled |
| In-app 06 Other, details written | not on main | `6946:40580` / `6946:41171` | measured | restyled |
| In-app 07 Submitting (Cancel disabled, as the test asserts) | not on main | `6946:40650` / `6946:41241` | measured | restyled |
| In-app 08 Send error | not on main | `6946:40720` / `6946:41311` | measured (desktop looked at) | restyled, copy fix, 2 layers archived each |
| In-app 09 Sent | not on main | `6946:40796` / `6946:41387` | measured | restyled, copy fix |
| Message 01 Nothing chosen | not on main | `7011:57155` / `7011:56930` | measured | restyled |
| Message 02 Reason chosen | not on main | `7011:57207` / `7011:56982` | measured | restyled |
| Message 03 Sending | not on main | `7011:57260` / `7011:57035` | measured (mobile looked at) | restyled |
| Message 04 Sent | not on main | `7011:57313` / `7011:57088` | measured | restyled, copy fix |
| Message 05 Could not send | not on main | `7011:57321` / `7011:57096` | measured | restyled, copy fix, 2 layers archived each |
| Context 01 Default, none selected | not on main | `7025:60129` / `7025:59162` | measured | restyled, pill order fix |
| Context 02 Some selected | not on main | `7025:60379` / `7025:59413` | measured (desktop looked at) | restyled, pill order fix |
| Context 03 Limit reached, 20 of 20 | not on main | `7025:60636` / `7025:59671` | measured (mobile looked at) | restyled, pill order fix, limit line moved |
| Context 04 Loading | not on main | `7025:60908` / `7025:59944` | measured (desktop looked at) | restyled; Figma only (section 5) |
| Context 05 Could not load | not on main | `7025:61013` / `7025:60050` | measured (desktop looked at) | restyled; Figma only (section 5) |
| Context 06 Sent, with messages | not on main | `7027:59171` / `7027:59162` | measured (mobile looked at) | restyled, copy fix |
| Target menu G6-1 / G6-2 (verify only) | not on main | `7116:69268` / `7116:69318` | measured against the shipped CSS, not changed | 3 differences, section 6 |

## 3. What the restyle did (every frame, ids unchanged)

Order: shell, then titles and lines, then rows, then fields, then errors, then buttons, one script per pattern group over all frames of a kind.

- **Dialog shell** (40): radius 16 (`radius/xl`), white `color/background/surface`, padding 24, gap 16, shadow = effect style `elevation/menu` (elevation 2). Widths unchanged (440 on desktop at 60,60 in the 560 frame; 358 on mobile with the 16 margin). The scrim keeps its fill. Frame heights now follow the content (for example 904 to 1026 for the in-app form, because the rows are 48 tall).
- **Title** (40): Montserrat Semi Bold 20/28. **Line under the title** (and the included-messages note): Inter 400 14/22, `color/text/secondary`. **Legend and labels**: Inter 600 13/20. **Required-details hint**: Inter 400 13/20 secondary. **Counter**: Inter 400 12/16 secondary, right aligned.
- **Category rows** (216 rows in 24 frames): 48 tall, radius 12 (`radius/lg`), 1px `color/icon/inactive` border, gap 8 between rows; selected row green tint 12% with a 1px `color/border/field` border, navy text; radio is a 20px circle with a 2px navy ring and a 10px navy dot when selected; labels Inter 500 14/22.
- **Details field** (24): radius 8 (`radius/md`), 1px `color/border/field`, 96 tall, padding 12/16, Inter 400 14/22. The fill stays the green tint the frame had (the brief says fills do not change).
- **Buttons** (74): 48 tall, radius 8, Inter 600 14/22, gap 12, side by side, horizontal padding 20 (24 did not fit "Submit with 20 messages" plus Back at 358). Primary navy with `color/text/on-navy` text; disabled primary `color/icon/inactive` with navy text; secondary a 1px navy outline; Cancel while Submitting is at 60% opacity (the test asserts it is disabled).
- **Send error** (4): one line, Inter 500 13/20, navy, no box and no icon (see copy fixes).
- **Context step** (12): list region 320 tall (the shipped `.report-context__list` max-height); rows radius 12 with the same row states, 16/12 padding, gap 8, 20px navy checkbox, name Inter 600 13/20, time Inter 400 12/16, text Inter 400 14/22, badges (`You`, `Reported message`) Inter 600 12/16 (were 11); the reported row keeps the navy border (2px) and no checkbox. Callout text Inter 400 13/20 with the accent bar filling its height. Counter Inter 600 13/20; "Clear selection" Inter 500 12/16 underlined; "Include the messages shown" is a 40 tall radius 8 outline button (Inter 600 13/20, 60% opacity when disabled), the counter column shrinks beside it, so on mobile the counter wraps to two lines. The list is scrolled so the reported message sits in the middle, and the scroll thumb follows.
- **Load states** (4): skeleton rows with the row radius and border; the load-error callout in Inter, with a 40 tall radius 8 outline "Try again" button.

## 4. Copy fixes (code wins)

| Frame ids | Old text | New text (code string) |
|---|---|---|
| `6946:40796`, `6946:41387`, `7011:57313`, `7011:57088`, `7027:59171`, `7027:59162` | Reported — thanks | Reported, thanks (`ReportAction.tsx` and the test) |
| `6946:40720`, `6946:41311`, `7011:57321`, `7011:57096` | Couldn’t send your report / Check your connection and submit again. What you wrote is still here. | Couldn't submit that report. Please try again. (`reportSubmitErrorMessage`; the code shows one plain line, no heading, no icon; the same line serves a message report's 404) |

Strings checked and already equal to the code: all nine category labels, "What’s the problem? (choose one)", "Details (optional)" and "(required)", both placeholders, "Details are required when you choose Other.", "0 / 500", "Submit report", "Submitting…", "Cancel", "Close", "Our team will review it.", the context title, subtitle, "N of 20 selected", "Clear selection", "Include the messages shown", "All shown messages included", "That’s the most we can include.", "Submit with N messages", "Back", "Reported message", "You", and the included-messages line.

Layout fixes that follow the code's order (not copy): the "Reported message" badge sits on its own line above the name and time in the desktop reported rows (`7025:60129`, `7025:60379`, `7025:60636`; the mobile ones already did, and I moved the badge out of the name frame in all six so it matches `ReportContextStep.tsx`); the limit line sits under the counter bar, not inside the counter column (`7025:60636`, `7025:59671`); the list region is 320 tall, not 467 to 500.

## 5. Archived layers, new frames, pairs, "Figma only"

- **Archived (8 layers, never deleted)**, each pair inside a hidden layer `ARCHIVED — pre-premium layers (Decision Log #818)` at y = frame height + 400: the error icon and the second help line of the old send-error box. `6946:40786` and `6946:40790` in `7929:190792` (frame `6946:40720`); `6946:41377` and `6946:41381` in `7929:190793` (frame `6946:41311`); `7011:57144` and `7011:57148` in `7929:190798` (frame `7011:57096`); `7011:57369` and `7011:57373` in `7929:190799` (frame `7011:57321`).
- **New frames: 0.** The Dev report that lists "code only" states did not exist, so nothing was drawn (the brief draws only the states that list names). Candidates are in the "code only" list below.
- **Older-name pairs resolved: none.** I looked at every top-level frame whose name contains "report" outside the 40: the media-report sheets (`6849:*`, `6858:*`, `7748:*`), the email frames, the admin frames and the notes are other families or other states; no frame draws the same state as one of mine. No tablet (700 to 999 wide) frame exists in this family.
- **Figma only** (drawn, the code does not ship it; not archived because each is the only frame for its state, listed for the founder): Context step 04 Loading (`7025:60908`, `7025:59944`) and 05 Could not load (`7025:61013`, `7025:60050`) with the "Try again" button. The shipped step builds its list from the thread the page has already loaded (`ReportContextStep.tsx` header comment), so there is no loading, no load error and no retry. They were restyled because the brief names them; the founder decides whether to keep or archive them. The two archived error pieces above (icon, second line) are also Figma only.
- **Code only** (shipped, no frame, not drawn): (a) on a message report that has a context step, the first step's main button reads "Next" (frames `7011:*` draw the variant with no context step, which reads "Submit report" and can show Submitting and Could not send there); (b) the context step while Submitting (buttons, include button and checkboxes disabled, label "Submitting…"); (c) a send error shown on the context step above the buttons; (d) unchecked rows disabled at the 20 limit; (e) the plain "Reported" note that replaces the trigger after Close; (f) focus, hover, forced-colours and progress shots. If the Dev list names (a) to (c), they are each a clone of a frame in this family.

## 6. Verify only: the target menu frames

`7116:69268` (G6-1) and `7116:69318` (G6-2) were read beside `ReportAction.css` and left unchanged. Same: radius 12, white surface, 1px `color/icon/inactive` border, elevation style, items 44 tall with radius 8 and 12px side padding, Cancel in the secondary colour, labels "Report post", "Report user", "Cancel". Different: (1) menu padding is 4 in the frames and 8 in the CSS (`.report-action__menu`); (2) the items have gap 0 in the frames and 8 in the CSS (`.report-action` gap); (3) item labels are Inter 500 14/22 in the frames and 13/20 in the CSS (`--sn-text-body-sm`). The frame width is a fixed 220; the CSS menu takes its container's width.

## 7. Looked at by eye (against the code, not against a Dev picture)

In-app desktop 01 (first prototype), desktop 08, mobile 05; Message mobile 03; Context desktop 02, desktop 04, desktop 05, mobile 03 and mobile 06. Everything else was measured and read back by script only.

## 8. Not matched or not checked

- **No Dev screenshots.** Nothing is `opened both`. Choices most likely to differ from A11-A once their shots land: gap between category rows (I used 8; the old frames used 4); button widths (hugging, not equal halves); the details field fill (kept green tint); the "Include the messages shown" height (40, because it is an inline button; its class is `report-dialog__cancel`, which would make it 48); the reported row's navy 2px border; the checkbox radius (left at 4); Cancel at 60% while Submitting.
- The callout still carries the inline `[COPY PENDING LEGAL REVIEW]` text in the frames, as before; the shipped string has no tag in it. I left the tag as it was and added none.
- Mobile Context 01 to 03 show the counter wrapping to two lines beside the include button; that follows the shipped flex row (no media query) but has not been checked in a browser.
- Tablet: no frame exists, none drawn.
- Interaction shots (`focus-`, `hover-`, `forced-`, `progress-`) are not drawn.
- Section 3's "elevation 2" is the existing `elevation/menu` effect style; no new style, variable or hex was added.
- The label strips (`R1` to `R10` and the context labels) name states only and quote none of the changed copy, so none needed editing. The in-app frames have no label strips.

## 9. Decision Log and register

Decision Log #818 and register Section 355 (added in this change, `docs/build-register.md`, `docs/project-status-log.md`; the Build Plan Word file row is in the same change).
