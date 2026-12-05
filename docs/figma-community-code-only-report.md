# Figma: Community and Post states that were code only (Decision Log #704)

Figma file "Soccernity-MVP" (`weZWWqggy9j13eX8bhFgs6`), page `0:1`. Branch `claude/youthful-brown-n2goq1` (the Figma half of PR 1095's code pass, Decision Log #703). Figma and docs, plus one CSS declaration added afterwards (the checkbox `accent-color`, see "Approximated").

## What was drawn

26 frames, 13 states, each at Desktop (616 wide, card 552) and Mobile (390 wide, card 326), all drawn from the geometry and computed styles dumped from the running code (not from memory) and named `Community — <state> — Desktop|Mobile`. Each has a label above it (title plus the code file and screenshot to compare), 26 labels in all. New band: Desktop at x=12000, Mobile at x=12776, to the right of the existing content, so no existing node moved.

| State (screenshot name) | y | Desktop id | Mobile id |
|---|---|---|---|
| Post card: outline heart, solid heart (liked), Saved, Following (`post-default`, `post-liked`) | 60600 | `7744:147975` | `7744:148045` |
| Comments open, 32px comment avatars (`post-comments-open`) | 61700 | `7746:148022` | `7746:148120` |
| Own comment: Hide, Unhide, hidden note (`post-comment-own-hide`) | 62800 | `7746:148072` | `7746:148170` |
| Own-post menu (`post-own-menu`) | 64000 | `7747:147975` | `7747:148031` |
| Delete confirm popover (`post-own-menu-delete`) | 64800 | `7747:148087` | `7747:148143` |
| Comment settings popover (`post-own-menu-settings`) | 65600 | `7747:148199` | `7747:148265` |
| Media report panel open (`post-media-report-open`) | 66800 | `7748:147975` | `7748:148019` |
| Sensitive-media failed (`post-media-sensitive-failed`) | 68300 | `7748:148063` | `7748:148096` |
| Plain media failed (`post-media-failed`) | 69200 | `7748:148129` | `7748:148160` |
| Composer, upload in progress (`composer-uploading`) | 70000 | `7749:147975` | `7749:148008` |
| Composer, upload done (`composer-uploaded`) | 70800 | `7749:148042` | `7749:148071` |
| Composer, upload failed (`composer-upload-error`) | 71600 | `7749:148101` | `7749:148139` |
| Final week carousel with hollow pager dots (`final-week-carousel`) | 72900 | `7750:147975` | `7750:148015` |

Built with auto layout, paints bound to the `Soccernity Theme` variables (no new colour, no literal hex), spacing and radius bound to `space/*` and `radius/*` where a token exists, the existing text styles where the code size/line pair has one, `elevation/menu` on the popovers and the report panel and `elevation/card` on the delete button. The heart is a drawn vector (outline in `color/text/secondary`, solid in `brand/green`); the tick, chevron and play triangle are drawn vectors bound to variables.

## Compared with the code

Compared by looking at the Figma frame screenshot next to the AFTER screenshot, and by comparing the frame's card height with the height the browser measured (`dump/*.txt` geometry):

| Frame | Code card | Figma card |
|---|---|---|
| Own comment hide, desktop | 478 | 478 |
| Media report open, desktop | 837.8 | 837.8 |
| Sensitive-media failed, desktop | 471 | 471 |
| Plain media failed, desktop | 291 | 291 |
| Composer uploading / uploaded / error, desktop | 308 / 292 / 312 | 308 / 292 / 312 |
| Composer uploading / uploaded, mobile | 420 / 388 | 420 / 388 |
| Composer error, mobile | 461.5 | 458 (text wraps slightly differently) |
| Final week carousel, desktop / mobile | 369.3 / 536 | 369.3 / 536 |
| Comments open, desktop | 424 | 426 (2px more) |

Not measured against the code: the like/save/follow frame, both own-post popover heights, and every mobile frame other than the ones in the table. Popover positions (desktop x=311 y=41; mobile x=89 y=37, 220 wide) come from the dumps; the mobile popover frames were looked at but I did not open `post-own-menu*-after-390.png` beside them.

## Approximated, not exact

- **Photos are placeholders.** The code's pictures are generated gradients. The Figma frames use a flat `brand/green-tint-28` (post media) or `brand/green-tint` (thumbnails) block labelled "Photo stand-in" where the picture goes. Replace with a real photo when one is chosen.
- **Plain media failed** shows the alt text only ("Picture attached to this post"). In the browser a broken-image glyph sits in front of it; that glyph is the browser's, not ours, so it is not drawn.
- **The Allow comments checkbox is drawn in `brand/green` with a white tick.** The code does not style it, so Chromium draws its native blue one (visible in `post-own-menu-settings-after-1280.png`). That blue is not in the palette. **Resolved in the same PR after review:** `accent-color: var(--sn-brand-green)` was added to `.report-action input[type="checkbox"]` in `ReportAction.css` (one declaration, plus one test in `communityPremium.test.ts`), so the code now matches the Figma frame. Not re-screenshotted in the browser, so the green tick is read from the CSS, not seen.
- Comment input and textarea placeholders use `color/text/secondary` at 55%, the nearest token mix to the browser's placeholder grey (`#7e81a3`).
- Comment actions (Report, Unhide, Hide) are drawn as text at 28px spacing with a 32px row; the code's 12px side padding on each button (the hit area) is not drawn as a box.
- Emoji (`💬 🔖 📷 🎥`) render in Figma through the system emoji font, as in the code.
- The delete and settings popovers sit over a second post card (Jordan Reyes) as in the screenshots, and are drawn as absolute-positioned children of the frame.

## Not drawn

The sliding tab underline, the like pop and the entrance motion cannot be shown statically; the feed's "Your feed is quiet…" empty line under the composer in the upload screenshots is not part of the composer frames; the tabs, trends and messages columns are not redrawn (they already exist in earlier frames). Hover, pressed and focus states were not drawn.

## Standing check (Decision Log #404, item 14)

Taken on page `0:1` before and after, by node count and an id hash, not by `get_metadata`:

- Before: 3057 top-level nodes; hash of the first 2027 ids (the exclusion of `7230:71662` applied before taking the 2027) = 1857274486.
- After: 3109 top-level nodes; same hash 1857274486; the 52 added nodes (26 frames, 26 labels) are the only ids past position 3057 and every one is mine. 3109 = 3057 + 52.
- Nothing deleted, nothing moved. Only the first 2027 ids were hashed in the baseline, so identity and order of ids 2028 to 3057 is covered by the count and the clean tail, not by a hash.
- A failed run (a Montserrat font name) rolled back completely: no partial nodes were left.
- `7740:148128`, a 3 x 20 node named "Bar" at 0,0, was already in the baseline count and is not mine; left alone.

## Found

1. The native blue checkbox in the Comment settings popover (above); fixed with `accent-color` in `ReportAction.css`.
2. Nothing else in the code needed to change for these frames.

## Figma gotchas learned here (also added to `figma-notes.md`)

- For an auto layout frame with an inside stroke, the stroke width is added to the padding. A 1px-bordered card drawn with `padding: 21` comes out at 22. Use the CSS padding value (20) and let the stroke add the 1px, which is how the code box model reads in the dump (`[21,21 ...]`).
- Montserrat's weight is "Semi Bold" (with a space) in this file, not "SemiBold".
- A `use_figma` call that throws leaves nothing behind, so a retry does not duplicate nodes.
