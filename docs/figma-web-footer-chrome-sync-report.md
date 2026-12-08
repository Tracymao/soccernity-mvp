# Figma: the site footer in every web page frame (A13-A)

Branch `figma/web-footer-chrome-sync`. Decision Log #842, register Section 381, B-439. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only. Not merged.

## Counts and what was not reached

`states in scope 54; opened both 4; measured 50; rule only 0; not reached 0; frames changed 54; frames drawn 0; layers archived 324`

Nothing was left unreached. Only 4 of the 54 footers were looked at next to a Dev screenshot (the two canonical Home footers, and one Contact Us desktop and one mobile clone). The other 50 are clones of one reference footer and were checked by script only (structure, sizes, text counts, paint opacity): that is `measured`, not compared by eye. Every Dev footer shot at 1280 is a two-line legal text; the Figma desktop frames are 1440 wide, where the code draws the legal text on one line (content width 1240), so the desktop comparison is a rule and measurement match, not a pixel match.

The Dev screenshots were on `main` (`docs/screens/web-pages-sweep-public/`, `contact-empty-after-1280/820/390.png` are full-page and show the footer). Opened: `contact-empty-after-1280.png`, `contact-empty-after-390.png` (cropped to the footer). `contact-empty-after-820.png` was measured only (no tablet footer frame exists).

## What the code draws (measured from the Dev PNG, then checked against `Footer.css`)

| Width | Footer height | Padding | Notes |
|---|---:|---|---|
| 1280 (Dev) | 491 | 48 / 90 / 92 / 90 | legal text on 2 lines |
| 1440 (Figma) | 473 | 48 / 100 / 92 / 100 | legal text on 1 line; 7vw is capped at 100 |
| 820 (Dev) | 475 | 48 / 57 / 76 / 57 | bottom 76 up to 820, 92 from 821 |
| 390 (Dev) | 562 | 48 / 27 / 76 / 27 | links wrap to two rows |

Rows: wordmark 32, social links 52 (24px icon, 12px label, padding 4 / 8), legal links 44, 1px rule at navy 15% white, "Report a concern" 44, legal text 12px / 19.2. Vertical gap 28.

**The brief was wrong on two points, and the screenshot and the CSS win.** (1) The code does render a label under each social icon (12px Montserrat 600: facebook, X, Tik Tok, YouTube). They stay. (2) Everything except the wordmark is Montserrat in the code (`font: ... "Montserrat", "Inter"`), including the legal text (400) and the links (600). The brief said "everything else Inter"; the frames keep Montserrat because the code does. The wordmark is Inter 700 24px.

## What was done

The reference was already in the file from the earlier back-to-top pass: `Footer — States and Rules` (`7833:176434`) holds a desktop 1440 footer `7833:176438` (473 tall) and a mobile 390 footer `7833:176556` (562 tall), both with the code's structure and sizes. Their numbers match the Dev PNG measurements above. Two paint values were wrong there and are fixed on both: "Report a concern" is 85% and the legal text 72% of on-navy (they were 100%). No other change to that frame.

For each of the 54 footers, in place (footer frame id kept): the old children (wordmark, social bar, legal links, rule, report line, copyright) were moved into one hidden `ARCHIVED footer layers replaced by A13-A (#842)` frame inside the footer (absolute, at footer height + 400), the reference children were cloned in, the footer set to vertical auto layout, gap 28, padding as in the table, height hugging. The page frame's bottom was then moved to the footer bottom with `resizeWithoutConstraints`, so nothing else on the page moves. Pages that are auto layout grew by themselves. The Instagram and LinkedIn items stay hidden, as in the code.

### Ledger: every footer rebuilt

All 54 footers: text count 10 visible before and after (the "f" inside the Facebook icon is part of a boolean shape, not text, and is left out); texts under 12px before / after in the right-hand column; outside the frame 0 before and after; overlap 0 before and after.

| Family | Footers (ids) | Width | Height before > after | Under 12px before > after | How checked |
|---|---|---|---|---|---|
| Home canonical | `5213:6816`, `5543:7662` | 1440, 390 | 383 > 473, 489 > 562 | 0 > 0 | opened both (against `contact-empty-after-1280/390`) |
| Blog page | `6158:111`, `6158:246` (d), `6158:1748`, `6158:1815` (m) | 1440, 390 | 358 > 473, 442 > 562 | 5 > 0 | measured |
| Article detail | `6158:392`, `6158:527` (d), `6158:1891`, `6158:1958` (m) | 1440, 390 | 358/361 > 473, 442/445 > 562 | 0 or 5 > 0 | measured |
| Blog article / Back to top | `7761:154665` (d), `7761:154992` (m) | 1440, 390 | 361 > 473, 445 > 562 | 0 > 0 | measured |
| Contact Us (22) | `6158:673` (opened both), `6158:808`, `6158:2034` (opened both), `6158:2101`, `6884:32032`, `6885:32023`, `6885:32210`, `6885:32400`, `6885:32590`, `6885:32760`, `6886:32432`, `6886:32550`, `6886:32650`, `6886:32753`, `6886:32856`, `6886:32939`, `7050:63483`, `7050:63579`, `7050:63762`, `7050:63955`, `7050:64050`, `7050:64145` | 1440 (11), 390 (11) | 358 > 473, 442 > 562 | 5 > 0 | measured (2 opened both) |
| Terms and Privacy (8) | `6158:954`, `6158:1089`, `6158:1235`, `6158:1370` (d), `6158:2177`, `6158:2244`, `6158:2320`, `6158:2387` (m) | 1440, 390 | 358 > 473, 442 > 562 | 5 > 0 | measured |
| Coming soon (8) | `6477:20173`, `6477:20416`, `7974:207140`, `7974:207317` (d), `6477:20711`, `6477:20778`, `7974:207483`, `7974:207571` (m) | 1440, 390 | 358 > 473, 442 > 562 | 5 > 0 | measured |
| 404 (4) | `7141:70328`, `7141:70493` (d), `7141:70580`, `7141:70658` (m) | 1440, 390 | 358 > 473, 442 > 562 | 5 > 0 | measured |

Each page frame's bottom moved by the footer's growth: desktop +115 (from 358) or +112 (from 361), mobile +120 (from 442) or +117 (from 445), Home +90 (desktop) and +73 (mobile). Nothing else on a page moved.

Total texts under 12px in the footers: 50 before, 0 after.

### Footers found and not touched

- Sports Page footers `7451:89818`, `7451:89409` and the Sports / Livescores footers `6143:2457`, `6143:2533` (390 x 442): Sports Hub is out of scope this round. They still carry the old 358 / 442 clone.
- Dialog footers named Footer in Club Picker, Which Club Do I Represent, Community and Final week carousel frames (316 x 48, 760 x 48 and similar): these are dialog button rows, not the site footer.
- `Footer — States and Rules` itself: kept as the reference (opacity fix only).
- No tablet (700 to 1100) frame has a footer, and no Home variant other than the canonical pair does. A text search for the legal links row found none besides legal page headings and a Search list item.

### Code and Figma differ (listed, not changed)

- Terms and Privacy: the 8 frames draw the footer, but `/terms` and `/privacy` sit outside `FooterLayout` and the Dev shots show none. Needs a founder decision (draw no footer, or add the route to `FooterLayout`).
- Home page frames have the footer as the last element, as in the code. No frame has a back-to-top button above the footer except the three `Back to top — Over the footer` documentation frames.
- Icon artwork: the YouTube icon in the frames is a wide outline play box (19 x 14); the code's icon is a 24px rounded square with a play triangle. The Facebook icon is close. Not redrawn (no SVG access).
- `7761:154992`: the article content frame ends 9px below the top of the footer (it did before the change too).

### Navbar clones

All 54 page frames carry the navbar as an INSTANCE (not a detached copy); texts under 12px in those instances: 0.

### Copy fixes

None. Every footer string matched the code (three legal links, "Report a concern", the copyright line, social labels). The footers in the file already had no "Privacy Settings" link and no `[COPY PENDING LEGAL REVIEW]` tag; none was added.

### Premium rail check

Not applicable (no selected rail row in these frames). 0 fixed.

## Standing check

- Hash (top-level ids with `7230:71662` removed, first 2027, djb2-xor): 3527024778 before and after.
- Queue content `5794:8710`: 1100 x 620 before and after.
- Top-level count: 3756 at the first read, 3865 at the last. I added no top-level frame; other sessions added the difference.
- Text checks over all 54 footers, hidden layers and ARCHIVED holders ignored: nothing under 12px, nothing outside its footer, no overlapping text.

## Not matched or not checked

- 50 of 54 footers were not opened next to a Dev screenshot (measured only).
- No 820 tablet frame exists; the code's 820 and 1024 layouts are not drawn (brief: no new frames).
- Icon artwork differences above.
- The Build Plan docx has no #842 row (this repo change edits the markdown logs only).
