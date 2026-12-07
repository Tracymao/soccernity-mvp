# Figma: the public Report page and the Post media report frames (A11-C)

Counts line: states in scope 28; opened both 4; measured 14; rule only 10; not reached 0; frames changed 28; frames drawn 0; layers archived 14.

Branch `claude/blissful-volta-68mwhf` (the brief names `figma/web-report-public-media`; the session harness fixes the branch). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log #819, build-register Section 356. Figma and docs only: no application code, test, migration, route, app copy or colour change.

**What was not reached, and what was not compared with a Dev screenshot.** Nothing was left unreached: all 28 frames were restyled, and the 2 reference frames (`7748:147975`, `7748:148019`) were opened and left as they are. But the Dev half (A11-A) had not landed when this pass started, and still had not when it ended (`origin/main` is at `95d3969`, no `docs/screens/web-report-premium/` folder, no branch carrying it). So:

- **The 10 public Report page frames are `rule only`.** The shipped `ReportPage.css` and `ReportFields.css` are still the old look (Inter 700 title, 12px card radius, 14px-padded green-tint fields, 8px-radius rows), so there is no code render to compare against. The frames were restyled from the values in the brief and checked against those values by script (see "Public page: what was checked"). They were not compared with a Dev PNG. Re-check them when the Dev half lands.
- **Of the 18 Post media frames, 4 are `opened both`**: Form 01 desktop and mobile (`6849:30010`, `6849:30169`) against `post-media-report-open-after-1280.png` and `-390.png`, and Menu picture desktop and mobile (`6849:29863`, `6849:30022`) against `post-media-image-after-1280.png` and `-390.png`, all in `docs/screens/web-social-community/` on `main`.
- **The other 14 media frames are `measured`**: no Dev screenshot exists on `main` for the reasoned-in form, error, 500 limit, daily limit, Reported line or video menu. I rendered the shipped markup with the shipped CSS (`foundations.css`, `socialControls.css`, `MediaUpload.css`, Inter, headless Chromium at 510 and 292 px media width) and compared the numbers: panel, textarea, button, line sizes. Several were also looked at in Figma (see the ledger), but not beside a Dev PNG, so they are not called compared.

## Pair table

Frame ids are in the Figma file. "CSS render" is my render of the shipped CSS, not a Dev screenshot. The Dev shots that exist are in `docs/screens/web-social-community/`.

### Public Report page (10)

| State | Dev shots (1280 / 390) | Figma id (desktop / mobile) | How checked | Result |
|---|---|---|---|---|
| 01 Empty, nothing chosen | none on main | `6947:39713` / `6947:40539` | rule only | restyled; submit button drawn disabled (navy at 60% opacity, as `.report-page__btn:disabled`) |
| 02 Category chosen, details optional | none | `6947:39889` / `6947:40628` | rule only | restyled; sample email and ID filled so the enabled button is coherent |
| 03 Other chosen, details required | none | `6947:40066` / `6947:40718` | rule only | restyled; button disabled (details empty); mobile opened in Figma |
| 04 Send error | none | `6947:40244` / `6947:40809` | rule only | restyled; error is one navy line, as `.report-page__error`; desktop opened in Figma |
| 05 Sent | none | `6947:40427` / `6947:40905` | rule only | restyled; one 48-tall button; desktop opened in Figma |

### Post media report (18)

| State | Dev shots (1280 / 390) | Figma id (desktop / mobile) | How checked | Result |
|---|---|---|---|---|
| Menu, picture | `post-media-image-after-1280/390.png` | `6849:29863` / `6849:30022` | opened both | trigger is a 32-tall underlined 12/16 link 4px under the picture; picture to divider 56 (Dev 56 at 1280, 57 at 390) |
| Menu, video | none | `6849:29912` / `6849:30071` | measured | same wrapper and trigger numbers as the picture menu; "Report this video" |
| Confirmation | none | `6849:29966` / `6849:30125` | measured | "Reported. Thanks, our team will review it." 12/16, 16 tall (CSS render: 16); desktop opened in Figma |
| Form 01 empty | `post-media-report-open-after-1280/390.png` | `6849:30010` / `6849:30169` | opened both | panel 432 x 280 desktop, 292 x 316 mobile; textarea 398 x 98 / 258 x 98; buttons 40 tall, radius 8 (Dev 436 outer on 1280 with shadow; textarea 398) |
| Form 02 reason entered | none | `6858:30609` / `6858:30685` | measured | panel 432 x 280 / 292 x 316 (CSS render same as empty) |
| Form 03 at 500 characters | none | `6858:30622` / `6858:30698` | measured | counter "500 / 500"; textarea clips at 3 rows as `rows="3"`; desktop opened in Figma |
| Form 04 send error | none | `6858:30635` / `6858:30711` | measured | panel 432 x 308 / 292 x 344 (CSS render: 308 / 344); mobile opened in Figma |
| Already reported | none | `6858:30658` / `6858:30734` | measured | the code answers a repeat as sent (`alreadyReported: true` goes to the "done" stage), so these now draw the Reported line (16 tall) |
| Daily limit | none | `6858:30671` / `6858:30747` | measured | panel 510 x 178 desktop, 292 x 266 mobile (CSS render: 178 / 266); both buttons secondary; both opened in Figma |

Verify-only: `7748:147975` (616 x 902) and `7748:148019` (390 x 864) were opened beside `post-media-report-open-after-1280.png` and `-390.png`. They agree with the shipped CSS (panel 432 x 280, textarea 398 x 98, radius 12 and 8, buttons 40, counter and hint 12/16). Nothing was changed on them. The four `ARCHIVED … (before CH-F13)` Post media frames were not touched.

## Frames restyled

**Public page (all ten, in place):** `6947:39713`, `6947:39889`, `6947:40066`, `6947:40244`, `6947:40427`, `6947:40539`, `6947:40628`, `6947:40718`, `6947:40809`, `6947:40905`. The logged-out Navbar instance is as it was.

- Title: Montserrat SemiBold 24/32 (the type scale's "title" size; the 32/40 "headline" size was not used), the only Montserrat text on the page apart from the navbar instance. Lede Inter 16/24 secondary. Labels Inter Semi Bold 13/20. Field text Inter 16/24 (placeholders keep the secondary paint, values use the primary paint). Hints Inter 12/16, the details counter 12/16 right-aligned (it was 10), option labels Inter Medium 14/22, checkbox title Semi Bold 14/22 and hint 12/16, buttons Inter Semi Bold 16/24.
- Fields: 48 tall, radius 8, white surface fill and the `color/border/field` bound stroke (copied from the media textarea `7748:147998`, so the binding is the same). Textarea 96 tall, padding 16 x 12, clipped.
- Card: radius 16, 1px border as it was, padding 28 on desktop and 24 on mobile. Option rows radius 12 (10 vertical padding, 42 tall as before). The "This involves a child" row radius 12 with a 20px checkbox (was 18).
- Buttons: 48 tall, radius 8, full width of the column (hug width with 32 padding on the Sent state), navy fill with the on-navy text paint copied from `7748:148002` and `7748:148003`. Disabled (states 01 and 03) draws the whole button at 60% opacity, as the CSS does; it was a pale navy fill before.
- Send error (04, desktop and mobile): the bordered box with a red icon and two lines became a single navy line (`Send error line`).
- Sent (05): lede, title and a 48-tall "Back to Soccernity"; the email in the lede is Bold (the code's `<strong>`). The success disc is as it was (56, green tint, navy check).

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

Sample data, not code strings: the email `parent@example.com` and the ID `8f3a21c9-5b7d-4e8a` now fill the fields in states 02, 03 and 04 (before, the frames showed placeholders next to an enabled button). The sample reason text on the media frames is the old frames' text.

## Older-name pairs resolved

None found in scope. No Public page or Post media frame has an older-named duplicate; the four `ARCHIVED … (before CH-F13)` media frames were left as they are.

## Code only (not drawn)

The Dev "code only" list was not available, and the brief draws only states on that list, so none of these was drawn.

- Public page: "This involves a child" forced on and disabled when "Child safety concern" is chosen (Decision Log #466); the "Submitting…" button; "A comment", "A user account" and "A Bants room" in the select; the other server error lines (the 429 "You're sending reports too quickly …", 401, 400, 500); focus rings.
- Post media: "Sending…" while the report is going; the 404 line "That file isn’t available to report any more."; the urgent step (the in-app report dialog from "Report the post or person"), which is another family; focus on "Report the post or person" when the sheet opens; hover and reduced-motion.
- Interaction shots (`focus-`, `hover-`, `forced-`, `progress-`) are code only by the brief.

## Checks

- Standing check, before and after: hash **3527024778** before and after; queue `5794:8710` **1100 x 620** before and after; top-level count **3450 before, 3450 after** (no top-level frame was added or removed).
- Texts: 531 visible texts in the 30 frames I touched (28 plus the two notes), none under 12px, none outside its frame (the long reason text in the clipped textarea is exempt), no overlapping texts. Montserrat appears only in the two titles and the logged-out Navbar instance.
- Premium rail: none of the 28 frames has a Settings rail, and none has a selected row with a solid navy fill. Zero fixed.
- Public page: a script over all 10 frames found no mismatch with the brief: column 640 on desktop; card radius 16, padding 28 / 24, 1px border; every input 48 and every textarea 96 tall, radius 8, 1px stroke bound to `color/border/field`; checkbox row radius 12 with a 20px box; option rows radius 12; button 48 tall radius 8; title Montserrat SemiBold 24/32.
- Media panel numbers, Figma against the CSS render: desktop panel 432 x 280 (open), 432 x 308 (error), 510 x 178 (limit); mobile panel 292 x 316, 292 x 344, 292 x 266; textarea 398 x 98 and 258 x 98; buttons 40 tall, radius 8 (widths within 1 to 3 px, font rendering); Reported line 16; trigger 32. All equal. One mismatch found and fixed on the way: the wrapped button rows had no 8px row gap (mobile limit panel was 258, now 266).
- Fonts and colours: Inter and Montserrat only; no new hue or hex; paints are copied from the reference frames (white surface, navy, `color/border/field` bound; the panel keeps the `elevation/menu` effect style).

## Not matched or not checked

- The 10 public frames were never compared with a Dev screenshot (none exists yet). Values such as the button label size (16/24), the field text size (16/24), the details counter weight (Semi Bold 12, as `.report-fields__counter` has it apart from the size) and the option row height are my reading of the brief against the current CSS; the Dev half may choose differently. The Dev half's disabled-button treatment may also differ from the 60% opacity I drew, which is what the CSS has today.
- "Title size" was read as the scale's 24/32 `title`, not the 32/40 `headline`. If the Dev half uses 32/40, the two titles change.
- Tablet: the brief lists no tablet frames for these families, and none exists; nothing was drawn. The Dev screenshots at 820 for the media panel are not for these frames.
- Dark mode, hover, focus and in-flight states are not drawn.
- The redrawn media frames show the Community reference's post (stand-in picture, "Sofia Mendes"), not the Menu frames' photo and "Emeka John", so the two groups of frames show different sample posts.
- The video form is the same panel titled "Report this video"; it is not drawn (as Pass R noted). Only the video Menu frames exist.
- The Build Plan Word file (`.docx`) has no row for #819; add it from the register row, as the earlier passes did.
- Not looked at on a real device. Pull request not merged.
