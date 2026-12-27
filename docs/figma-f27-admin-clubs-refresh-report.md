# CH-F27: Figma frames for the admin Clubs Refresh button

Figma and docs only, no application code. Branch `figma-f27-admin-clubs-refresh`, base `origin/main` `137d54d0` (CH-H60, PR #1369, is merged). Decision Log #958, B-494, register Section 499 (the next free on `main`; see section 5 for the open PR that also names #957 / Section 498). The pull request is not merged. Code is the truth (Option C): wording, states and layout read from `ClubsPage.tsx`, `clubs.css` (`.cb-refresh`, the 720px rule) and `ClubsPage.test.tsx` ("ClubsPage Refresh (CH-H60)").

## 1. Where things are (page `0:1`, 1440 wide, light mode, existing variables and styles only)

Six new frames at the page end, row y 791600, 1540 apart in x, 100px from the nearest other top-level node. No existing frame was edited, so there are no ARCHIVED backups.

## 2. Node ids by task

| Task | Frame | Id | Cloned from |
|---|---|---|---|
| 1 toolbar with Refresh | Admin — Clubs — List — refresh | `8385:268392` | `8262:259391` (List — disabled club) |
| 2 Refreshing… | … — List — Refreshing — refresh | `8385:268747` | `8262:259391` |
| 3 Updated. | … — List — Updated — refresh | `8385:269102` | `8263:259877` (Club disabled — disable) |
| 4 failed Refresh | … — List — Refresh failed — refresh | `8385:269461` | `8263:260541` (Enable failed — disable) |
| 5 moderator | … — List — Moderator view — refresh | `8385:269818` | `8263:261396` |
| 5 tournament coordinator | … — List — Coordinator view — refresh | `8385:270136` | `8263:261711` |

Refresh is a clone of the "Load more" button instance in the same frame (main component "Type=Neutral, State=Default, Size=Small", `6721:28600`), named "Refresh", 40px high (the code's `min-height: 40px`), 79px wide. It sits in a new "Actions" auto-layout frame with Add club (gap 16, bottom aligned, as `.cb-toolbar` has it), so it is left of Add club at the far right. In the view-only frames Add club stays hidden as before and Refresh is the right-most item.

## 3. Wording drawn, and every difference from the brief

- "Refresh", "Refreshing…" (one ellipsis character, U+2026, checked), "Updated.", and for the failure "Couldn't load this right now. Please try again." (straight apostrophe U+0027, checked; it is the page's `LOAD_ERROR`, the same line the Enable-failed frame already had).
- Refreshing…: the button is drawn at 40% opacity with its fill removed (code: `opacity: 0.4`, `background-color: transparent`), the rows still shown, and no status line (the code clears it when a Refresh starts).
- Updated.: status line 13px on 20px, as `clubs.css`. Row 1 Members reads 4,900 (4,812 in frame 1); invented numbers only.
- Failed: old rows still shown, button back to "Refresh", the line is plain text, no alert (the code shows no `role="alert"` for a failed Refresh).
- Differences from the brief: (a) every list frame has the four disabled rows its source has, not one (the brief says "include one"); frame 3's rows differ slightly from frame 1 because its source is the "Club disabled." frame; (b) task 5 asks for one view-only frame; both the moderator and the coordinator frame were drawn because their shells differ; (c) no existing frame includes Status other than "All" in these states, so the toolbar shows Country, League and Status at their defaults.

## 4. What could not be matched

- **Phone width.** The code has a 720px rule (Refresh full width and 44px high, above Add club; filters wrap). No existing admin Clubs frame is narrower than 1440, so no 390 frame was drawn, as the brief says for that case. Open follow-up.
- The Refresh button is the file's Neutral Small instance resized to 40px; the Edit and Disable buttons stay 32px as the code has them. No focus ring, `aria-busy` or the native select list is drawn.
- The 13 R132 Clubs frames still lack the Status select and the Refresh button (not edited; CH-F25 recorded this).
- The sidebar name "Sam Adeyemi" (and "Sam Taylor" on the coordinator shell) is inherited from the clones; invented names.
- No pending-copy tag found on these pages; none drawn.

## 5. Records and numbering

Decision Log #958, register row B-494, Section 499, the "Register size" line (446 = 41 + 405), the "Updated" paragraph, a Section 7 row, a status log bullet, and "done in CH-F27" on the CH-H60 Figma follow-up (Section 498 and its status log bullet). Open PR `1370` (A32-E) also names #957 / Section 498, which CH-H60 took when it merged; that PR will need renumbering (not touched here). The Build Plan docx is not edited.

## 6. Checks

Hashes of the ids of page `0:1` top-level nodes (FNV-1a over comma-joined ids for the first two; `h = (h*33) ^ c`, seed 5381, unsigned 32-bit, ids joined with no separator, first 2028 after removing `7230:71662`, for admin; same scripts as CH-F25):

| Hash | Before | After |
|---|---|---|
| Sports Hub, first 2057 ids | 06d6918e | 06d6918e |
| Originals, first 3119 ids | aa78acaa | aa78acaa |
| Admin, first 2028 ids without `7230:71662` | 241387497 | 241387497 |

All three equal CH-F25's values too. Top-level count 4712 to 4718 (+6, 0 backups); each clone was moved to the end of the child order. Source frames unchanged: their descendant counts (350, 354, 352, 313, 219) are 3 below their clones (the Actions frame, the button and its label). On the six frames: text under 12px 0; unbound solid fills or strokes outside instances 0; nearest other top-level node 100px. Screenshots viewed: all six (toolbar, Refreshing…, Updated., failed, moderator, coordinator). Nothing checked in a browser.
