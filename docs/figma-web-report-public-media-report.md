# Figma: the public Report page and the Post media report frames (A11-C)

Counts line: states in scope 32; opened both 5; measured 27; rule only 0; not reached 0; frames changed 28; frames drawn 4; layers archived 14.

Branch `claude/blissful-volta-68mwhf` (the brief names `figma/web-report-public-media`; the session harness fixes the branch). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log #819, build-register Section 356. Figma and docs only: no application code, test, migration, route, app copy or colour change.

**Ledger.** Nothing was left unreached and nothing is `rule only`. The Dev half (A11-A) landed on `main` while this pass was running (`docs/screens/web-report-premium/` and `docs/web-report-premium-report.md`), so the 10 public frames were first restyled from the brief, then re-set to the shipped values and compared with the Dev PNGs. 32 states are in scope: the 28 frames the brief names plus 4 states that are on the Dev "code only" list (Section 6 of `docs/web-report-premium-report.md`) and that were drawn (child safety chosen and sending, desktop and mobile).

- **`opened both` (5):** Menu picture desktop and mobile (`6849:29863`, `6849:30022`) and Form 01 desktop and mobile (`6849:30010`, `6849:30169`), each against the Dev PNG pair, and the mobile Daily limit frame (`6858:30747`) against `media-limit-sheet-after-390.png`.
- **`measured` (27):** the Figma side was read through the Plugin API (positions, sizes, text styles, paints) and the Dev side from the PNG (pixel-run offsets, and the image itself for the desktop child-safety and sending shots), not looked at side by side as pictures, because the Figma screenshot URL could not be downloaded from this container. That covers all 10 public frames and the 4 new frames, the Daily limit desktop frame, and the 12 media frames that have no Dev screenshot (checked against my render of the shipped CSS instead).
- **`rule only` 0, `not reached` 0.** The 2 reference frames (`7748:147975`, `7748:148019`) were opened and left as they are.

## Pair table

Frame ids are in the Figma file. "CSS render" is my render of the shipped CSS, not a Dev screenshot. The Dev shots are in `docs/screens/web-report-premium/` (public page, media panel, limit sheet) and `docs/screens/web-social-community/` (Menu, older Form 01 shots).

### Public Report page (10)

| State | Dev shots (1280 / 390) | Figma id (desktop / mobile) | How checked | Result |
|---|---|---|---|---|
| 01 Empty, nothing chosen | `public-empty-after-1280/390.png` | `6947:39713` / `6947:40539` | measured | frame 1576 / 1690 tall (Dev 1576 / 1690); first option row +433 below the card top, textarea +949 and 96 tall, checkbox row +1093 and 92 tall (132 on mobile), button +1238 (Dev the same); submit drawn disabled on the inactive fill with primary text, as the Dev CSS |
| 02 Category chosen, details optional | `public-filled-after-1280/390.png` | `6947:39889` / `6947:40628` | measured | same offsets as 01; selected row on the green tint with the field-border stroke; enabled navy button |
| 03 Other chosen, details required | `public-other-needs-details-after-1280/390.png` | `6947:40066` / `6947:40718` | measured | frame 1604 / 1718 (Dev 1604 / 1718); button disabled; "Details (required)" |
| 04 Send error | `public-error-after-1280/390.png` | `6947:40244` / `6947:40809` | measured | frame 1622 / 1736 (Dev 1622 / 1736); error is one Medium 14/22 line above the button, as `.report-page__error` |
| 05 Sent | `public-success-after-1280/390.png` | `6947:40427` / `6947:40905` | measured | column padding 48 / 24, gap 16, one 48-tall button. The Dev PNG is 900 / 844 tall because the page has a minimum height; the frame here is content height (482 / 504) |
| 06 Child safety concern chosen (drawn) | `public-childsafety-after-1280/390.png` | `7946:194520` / `7946:194880` | measured | new frame; "Child safety concern" selected, "This involves a child" ticked and locked, enabled button; same offsets as 02 |
| 07 Sending (drawn) | `public-sending-after-1280/390.png` | `7946:194705` / `7946:194978` | measured | new frame; "Spam or scam" selected, details and button on the inactive fill, "Submitting…", checkbox at half opacity |

### Post media report (18)

| State | Dev shots (1280 / 390) | Figma id (desktop / mobile) | How checked | Result |
|---|---|---|---|---|
| Menu, picture | `post-media-image-after-1280/390.png` | `6849:29863` / `6849:30022` | opened both | trigger is a 32-tall underlined 12/16 link 4px under the picture; picture to divider 56 (Dev 56 at 1280, 57 at 390) |
| Menu, video | none | `6849:29912` / `6849:30071` | measured | same wrapper and trigger numbers as the picture menu; "Report this video" |
| Confirmation | none | `6849:29966` / `6849:30125` | measured | "Reported. Thanks, our team will review it." 12/16, 16 tall (CSS render: 16); desktop opened in Figma |
| Form 01 empty | `post-media-report-open-after-1280/390.png`, `media-panel-open-after-1280/390.png` | `6849:30010` / `6849:30169` | opened both | panel 432 x 280 desktop, 292 x 316 mobile; textarea 398 x 98 / 258 x 98; buttons 40 tall, radius 8 (Dev 436 outer on 1280 with shadow; textarea 398) |
| Form 02 reason entered | none | `6858:30609` / `6858:30685` | measured | panel 432 x 280 / 292 x 316 (CSS render same as empty) |
| Form 03 at 500 characters | none | `6858:30622` / `6858:30698` | measured | counter "500 / 500"; the sample text is truncated with an ellipsis after 3 lines (as does Form 02 `6858:30685` and Form 04 `6858:30711`) so the text box stays inside the 98-tall textarea; a real textarea scrolls. Found by the final overlap check and fixed |
| Form 04 send error | none | `6858:30635` / `6858:30711` | measured | panel 432 x 308 / 292 x 344 (CSS render: 308 / 344); mobile opened in Figma |
| Already reported | none | `6858:30658` / `6858:30734` | measured | the code answers a repeat as sent (`alreadyReported: true` goes to the "done" stage), so these now draw the Reported line (16 tall) |
| Daily limit | `media-limit-sheet-after-1280/390.png` | `6858:30671` / `6858:30747` | opened both (mobile), measured (desktop) | panel 510 x 178 desktop, 292 x 266 mobile (CSS render: 178 / 266); both buttons secondary. The Dev panel is 157 / 226 tall because its mock server message is the one line "You have reached today’s report limit."; the frames use the API's real message (`post-media-report.service.ts`: "Each person can send a limited number of reports in 24 hours. You can report again later.", two lines desktop, three mobile). Padding, gaps, 40-tall buttons and widths are the same |

Verify-only: `7748:147975` (616 x 902) and `7748:148019` (390 x 864) were opened beside `post-media-report-open-after-1280.png` and `-390.png`. They agree with the shipped CSS (panel 432 x 280, textarea 398 x 98, radius 12 and 8, buttons 40, counter and hint 12/16). Nothing was changed on them. The four `ARCHIVED … (before CH-F13)` Post media frames were not touched.

## Frames restyled

**Public page (all ten, in place):** `6947:39713`, `6947:39889`, `6947:40066`, `6947:40244`, `6947:40427`, `6947:40539`, `6947:40628`, `6947:40718`, `6947:40809`, `6947:40905`. The logged-out Navbar instance is as it was.

- Page: white page fill (the page-background variable, as the reference), content padding 32, header gap 8, card gap 24. Title: Montserrat SemiBold 24/32 (the type scale's "title" size, which the Dev half also used), the only Montserrat text on the page apart from the navbar instance. Lede Inter 16/24 secondary. Labels Inter Semi Bold 13/20. Field text Inter 16/24 (placeholders keep the secondary paint, values the primary paint). Hints Inter Medium 13/20, the details counter Medium 12/16 right-aligned (it was 10), option labels Inter Medium 14/22, checkbox title Semi Bold 14/22 and hint 13/20 (2px between them), buttons Inter Semi Bold 16/24. The support e-mail link is underlined, as in the code.
- Fields: 48 tall, radius 8, page-fill surface and the `color/border/field` bound stroke (copied from the media textarea `7748:147998`, so the binding is the same). Textarea 96 tall, 14/22 text, padding 16 x 12, clipped.
- Card: radius 16, 1px border, padding 28 on desktop and 24 on mobile. Option rows 48 tall, radius 12, a 1px `color/icon/inactive` border (selected rows use the field-border stroke on the green tint). The "This involves a child" row radius 12 with a 20px checkbox (was 18).
- Buttons: 48 tall, radius 8, full width of the column, navy fill with the on-navy text paint copied from `7748:148002` and `7748:148003`. Disabled (states 01 and 03, and Sending) uses the inactive fill and stroke with the primary text colour at full opacity, as the Dev CSS does; it was navy at 60% opacity in my first pass, from the old CSS.
- Send error (04, desktop and mobile): the bordered box with a red icon and two lines became a single Medium 14/22 line (`Send error line`).
- Sent (05): lede, title and a 48-tall "Back to Soccernity", column padding 48 / 24 and gap 16; the email in the lede is Bold (the code's `<strong>`). The success disc is as it was (56, green tint, navy check).

**Public page, drawn (4 new top-level frames, cloned from state 02 and 01):** `7946:194520` (Desktop 06, child safety concern chosen, box ticked and locked, at x 8200), `7946:194705` (Desktop 07, sending, x 9840), `7946:194880` (Mobile 06, x 2550), `7946:194978` (Mobile 07, x 3060). The tick is a drawn 2px stroke vector on the inactive fill; the locked state and the sending state are the Dev shots' `public-childsafety` and `public-sending`. The Skip link seen in the sending shot is a keyboard focus artefact and is not drawn.

**Post media, redrawn in place (12, ids unchanged):** `6849:30010`, `6849:30169`, `6858:30609`, `6858:30622`, `6858:30635`, `6858:30658`, `6858:30671`, `6858:30685`, `6858:30698`, `6858:30711`, `6858:30734`, `6858:30747`. Each used to be a 560 or 390 wide dialog on a dimmed page. Each is now the shipped inline panel inside a post card, cloned from the references (`7748:147975` for desktop, which makes the desktop frames 616 wide instead of 560; `7748:148019` for mobile, 390 wide, taller). The card shows the Community reference's stand-in picture ("Photo stand-in") and "Sofia Mendes", not the Menu frames' photo and "Emeka John".

**Post media, adjusted in place (6):** `6849:29863`, `6849:29912`, `6849:29966`, `6849:30022`, `6849:30071`, `6849:30125`. The picture and the report trigger (or the Reported line) are now inside a `Post media` auto-layout wrapper (gap 4, 8 padding top and bottom, as the reference), the trigger is 32 tall instead of 40, and the Reported line 16 tall instead of 40. The card's total height is unchanged; the picture moved down 8 and the trigger up.

**Notes:** a one-line `Shipped line` was added under `6853:30603` (Pass Q) and `6859:30608` (Pass R). Their existing text is unchanged.

**Positions:** the five mobile form frames in the row at y 116,700 (`6858:30685`, `6858:30698`, `6858:30711`, `6858:30734`, `6858:30747`) were moved down 120 to y 116,820, because the redrawn desktop frames above them are up to 930 tall and the old row spacing was 900. Nothing else moved; the desktop frames kept their x, so the 616 wide frames still clear their neighbours (64 gap).

## Archived layers (14, none deleted)

Each is a hidden frame named for what it holds, placed at y + height + 400 of its frame, inside that frame.

- `ARCHIVED — Send error box (before A11-C)` in `6947:40244` and `6947:40809`: the error box with the red icon, "Couldn’t send your report" and "Check your connection and submit again. What you wrote is still here."
- `ARCHIVED — Dialog on dimmed page (before A11-C)` in each of the 12 redrawn media frames: the old 440 x (244 to 375) Montserrat dialog, its pill buttons and the dimmed backdrop's content.

No whole frame was archived.

## Figma only (archived, not built in code)

- The send-error box with a red icon, a title and a second "what you wrote is still here" line (`6947:40244`, `6947:40809`). The code shows one line, the server's own message.
- The "You’ve already reported this picture / Our team already has your report. You don’t need to send it again." dialog (`6858:30658`, `6858:30734`). The code treats a repeat report as sent and shows "Reported. Thanks, our team will review it." The two frames now draw that line and say so in their names. If the founder wants a distinct "already reported" message, it is a code change first.
- The title "Report this picture", the sub-line "Tell us what’s wrong. Our team will review it.", the label "Reason (optional)", the placeholder "Add anything that would help our team look into it." and "· character limit reached" after the 500 counter (all 12 old dialogs). The shipped panel has none of them.
- A navy filled "Close" button on the limit sheet (`6858:30671`, `6858:30747`): in the code both buttons are secondary.

## Copy fixes (frame, old text, new text)

| Frames | Old | New (code) |
|---|---|---|
| `6947:39713`, `6947:39889`, `6947:40066`, `6947:40244`, `6947:40539`, `6947:40628`, `6947:40718`, `6947:40809` | "… account on Soccernity — including anything …" | "… account on Soccernity, including anything …" |
| `6947:40244`, `6947:40809` | "Couldn’t send your report" and "Check your connection and submit again. What you wrote is still here." | "Couldn't reach the Soccernity server." (the API layer's own string, with the straight apostrophe the code has) |
| the 12 redrawn media frames | "Tell us what’s wrong. Our team will review it." | "Report this picture? Our team will review it." |
| same | "Reason (optional)" | "Why are you reporting it? (optional)" |
| same | placeholder "Add anything that would help our team look into it." | none (the textarea has no placeholder) |
| `6858:30622`, `6858:30698` | "500 / 500 · character limit reached" | "500 / 500" |
| `6858:30635`, `6858:30711` | "Couldn’t send your report / Check your connection and submit again. What you wrote is still here." | "Couldn't reach the Soccernity server." |
| `6858:30658`, `6858:30734` | "You’ve already reported this picture / Our team already has your report. You don’t need to send it again." | "Reported. Thanks, our team will review it." |
| `6858:30671`, `6858:30747` | Close drawn as a navy button | Close as a secondary button, as the code |
| `6947:40427`, `6947:40905` | email in the lede in regular weight | email Bold |

Sample data, not code strings: the email `parent@example.com` and the ID `post-8841` (as in the Dev shots) now fill the fields in states 02, 03 and 04 (before, the frames showed placeholders next to an enabled button). The sample reason text on the media frames is the old frames' text.

## Older-name pairs resolved

None found in scope. No Public page or Post media frame has an older-named duplicate; the four `ARCHIVED … (before CH-F13)` media frames were left as they are.

## Code only (not drawn)

The Dev "code only" list is Section 6 of `docs/web-report-premium-report.md`. The states on it that belong to these families are drawn (child safety and sending, see above). What stays undrawn:

- Public page: "A comment", "A user account" and "A Bants room" in the select; the other server error lines (the 429 "You're sending reports too quickly …", 401, 400, 500); focus rings.
- Post media: "Sending…" while the report is going; the 404 line "That file isn’t available to report any more."; the urgent step (the in-app report dialog from "Report the post or person"), which is another family; focus on "Report the post or person" when the sheet opens; hover and reduced-motion.
- Interaction shots (`focus-`, `hover-`, `forced-`, `progress-`) are code only by the brief.

## Checks

- Standing check, before and after: hash **3527024778** before and after; queue `5794:8710` **1100 x 620** before and after; top-level count **3542 at the final check before drawing, 3546 after** (the 4 new frames are the only top-level additions; 3450 was the count when this pass first read the page, other passes added the difference).
- Texts: 631 visible texts in the 32 frames (28 restyled plus 4 drawn), none under 12px, none outside its frame, no overlapping texts (archived hidden layers excluded). The long reason text in three clipped media textareas is now truncated to 3 lines so that it stays inside the frame. Montserrat appears only in the two titles and the logged-out Navbar instance.
- Premium rail: none of the 28 frames has a Settings rail, and none has a selected row with a solid navy fill. Zero fixed.
- Public page: scripted offsets on all 8 form frames match the Dev PNGs (card top to first option row 433 desktop / 489 mobile, textarea 949 / 1005, checkbox row 1093 / 1149, button 1238 / 1330 on the form states; card 1214 / 1306 against Dev 1213 / 1306 within 1px). Column 640 on desktop, card radius 16, padding 28 / 24, 1px border; every input 48 and every textarea 96 tall, radius 8, 1px stroke bound to `color/border/field`; option rows 48 tall; button 48 tall radius 8; title Montserrat SemiBold 24/32.
- Media panel numbers, Figma against the CSS render: desktop panel 432 x 280 (open), 432 x 308 (error), 510 x 178 (limit); mobile panel 292 x 316, 292 x 344, 292 x 266; textarea 398 x 98 and 258 x 98; buttons 40 tall, radius 8 (widths within 1 to 3 px, font rendering); Reported line 16; trigger 32. All equal. One mismatch found and fixed on the way: the wrapped button rows had no 8px row gap (mobile limit panel was 258, now 266).
- Fonts and colours: Inter and Montserrat only; no new hue or hex; paints are copied from the reference frames (white surface, navy, `color/border/field` bound; the panel keeps the `elevation/menu` effect style).

## Not matched or not checked

- The public frames and the 4 drawn frames were compared with the Dev PNGs by numbers, not as pictures: the Figma screenshot URL could not be downloaded from this container, so no side-by-side image check was made. A person should look at `6947:39889` and `7946:194520` beside `public-filled-after-1280.png` and `public-childsafety-after-1280.png`.
- The Success frames are content height (482 / 504); the Dev PNGs are 900 / 844 because the page has a minimum height.
- The Daily limit frames use the API's real message, so they are taller than the Dev shots, which used a one-line mock message (see the pair table).
- Mobile pixel offsets of the Dev child-safety and sending shots were read from the PNG; only the desktop pair was looked at as pictures.
- The checkbox tick colour on the locked state is the inactive stroke paint, not the browser's native grey (Dev: the browser draws the disabled checked box itself); the sending checkbox is the same box at 50% opacity. Both stay inside the two-colour palette.
- Tablet: the brief lists no tablet frames for these families, and none exists; nothing was drawn. The Dev screenshots at 820 for the media panel are not for these frames.
- Dark mode, hover and focus states are not drawn. The in-flight (Sending) state is drawn for the public page only.
- The redrawn media frames show the Community reference's post (stand-in picture, "Sofia Mendes"), not the Menu frames' photo and "Emeka John", so the two groups of frames show different sample posts.
- The video form is the same panel titled "Report this video"; it is not drawn (as Pass R noted). Only the video Menu frames exist.
- The Build Plan Word file (`.docx`) has no row for #819; add it from the register row, as the earlier passes did.
- Not looked at on a real device. Pull request not merged.
