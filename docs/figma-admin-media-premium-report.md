# Figma: Admin Media premium restyle and Dashboard "Load more" check (S-MEDIA, Decision Log #629)

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Figma and docs only; no code changed. Source of truth: `origin/main` `43b30a5`.

## Part A: Dashboard "Load more"

None of `6990:56075`, `6990:56299`, `6990:56357` or `6990:56415` draws the button (no "Load more" text on any, hidden layers
included). As briefed, none was added and the four frames are unchanged. Before and after: height 1184 on all four.

The founder decision stands for the code PR: row-button size, 32 high, padding 5/12, 13 Medium. It supersedes the
"stays at the code's small size" judgment call in `docs/figma-admin-dashboard-articles-premium-report.md`.

## Part B: frames

Four non-review media frames were found. The brief listed three; the preview frame exists too and was rebuilt, since
`/media/preview/:id` is a live route.

| Frame | Name | Size | Code state drawn | Last block bottom |
| --- | --- | --- | --- | --- |
| `361:553` | Media | 1440x1184 | Library, "All" tab, 8 rows | 774 |
| `916:2362` | Media - Media Upload - step 1 | 1440x1184 | Upload, nothing selected | 450 |
| `917:24` | Media - Media Upload - step 2 | 1440x1184 | Upload, 3 files "Ready" | 602 |
| `396:442` | Media - Media Preview | 1440x1184 | Preview, image | 754 |

Step 1 and step 2 are two states of the one upload page, so both stay. `Admin — Media review —` frames and the Notes
frames `6853:30622` and `6973:47059` were not touched.

## Before and after

| Item | Before | After |
| --- | --- | --- |
| Frame fill | white | `brand/off-white` |
| Title | "Uploaded Media", ExtraBold 32 at (428,135), all four | "Media", "Upload media", "Media preview", Montserrat SemiBold 24 at x301 |
| Content | x428, 912 wide, grey panel | x301 y258 (upload y274), library and details card 1098 wide |
| Library action | Shell action button | tabs All, Images, Videos at y260; "Add Media" 40 high, radius 8, right edge 1399 |
| Table | 65-high white rows, 16 SemiBold | radius 12; header 40 green tint, 12 Medium; rows 52, hairline, 14/22 |
| Type | not shown | 24-high pill, 12 Medium |
| Upload | modal over the list, pill button | full page: back link, drop zone, file rows, 40-high radius 8 button |
| Preview | overlay with close and arrows | full page: back link, 480x300 image box, details card radius 12, padding 20 |

## Changed to follow the code

- Removed the row thumbnails and the download, preview and delete icons: the library has none of them. The name is the row link.
- Added the Type column and the three tabs.
- Names are the stored form (`<uuid>-<file name>`), as `displayNameFromUrl` shows them. Dates use the code's en-GB date and time.
- Upload is a page, not a modal. "Upload a new media." and "Click here to select up to 5 media files..." are replaced by
  "Select up to 5 media files (each no larger than 50 MB)." and the native file input.
- Upload is disabled (55%) with nothing selected, as `.med-btn:disabled` sets it.
- Preview has no close button, no previous/next arrows and no list behind it.
- Upload frames: back link at y129, title y145, search bar y198, content y274. Library and preview: search bar y182, content y258.

## Values kept from the code, not the premium list

- Drop zone: 480 wide, padding 32, radius 10, 1px dashed `icon-inactive`, green tint.
- Preview box: 480x300, radius 10, green tint, image contained.
- File rows: radius 6, padding 8/12, surface, 480 wide. "Selected files" is Inter SemiBold 14 with no gap above the first row.
- The code has no thumbnails and no progress bar, so none is drawn.

## Judgment calls (founder-veto-able)

- Cards and the table use the white surface, as the other restyled admin pages do.
- Table name cells are Medium (code: 600), matching the other lists.
- The preview frame reuses the image fill from the old frame as sample content.
- "Load more" is not drawn on the library: 8 rows with a page size of 50 gives no next cursor.
- The "Choose Files" control is a drawing of the browser's native input; its look varies by browser.

## Archive list

No frame was archived: all four match a current page or state. In each, the old layers are in "ARCHIVED Content", hidden,
at y1584. Node ids: `7462:81221` to `7462:81224`. Nothing deleted. The Shell action button was switched off on all four
(it was already off on three).

## Open items for the code PR

- `.med-card`, `.med-table`: radius 10 to 12.
- `.med-table__row--head`: remove `text-transform: uppercase`; 40 high, navy 70%. Rows min 52 with a hairline, cells 14/22.
- `.med-tab`: weight 600 to 500.
- `.med-pill`: 24 high. It keeps `text-transform: lowercase`.
- `.med-btn`: radius 6 to 8, 40 high. `.med-btn--sm`: 32 high, 5/12, 13 Medium.
- `.med-error`: callout style (radius 6, green tint, 3px alert bar, 12/14, 13/20, no border).
- Dashboard "Load more": 32 high, 5/12, 13 Medium.
- Founder question: drop zone and preview box radius 10 are outside the 6, 8 and 12 steps. Frames follow the code.
- Founder question: the old frame offered download and delete per file. The code has neither.

## Code states with no frame (not drawn in this pass)

- Library: loading, error with Retry, "No media yet", Images and Videos tabs selected, Load more and "Loading…".
- Upload: more than 5 files note, uploading, all done ("Back to Media"), failed row (over 50 MB or server message).
- Preview: video, loading, "File not found" (not found and load error text).
- No field sets `aria-invalid`; the pages have no invalid-input style.

## Checks

- Top-level count 2049; hash of the first 2027 filtered ids 1857274486 (baseline, unchanged).
- Queue content `5794:8710` 1100x620; Report Detail Content 1098x1282; Appeal Review Content 1098x1455.
- All four touched frames: 1440x1184, no overlapping blocks or frames, only unbound solid fill "Rectangle 223",
  no unbound strokes, minimum text 12, no uppercase labels, no "[COPY PENDING", one search bar each (the code renders one).
- No prototype links from any of the four frames. Inbound links were not scanned (the page-wide scan failed); nothing was archived.
