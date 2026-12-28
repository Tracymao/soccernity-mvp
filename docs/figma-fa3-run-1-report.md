# FA-3 run 1 (2026-12-28)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

## Totals

| | Admin ledger | Web ledger |
|---|---|---|
| Rows done this run | 121 | 9 |
| drawn | 60 | 0 |
| fixed | 28 | 9 |
| exists | 29 | 0 |
| not needed (state cannot be seen) | 4 | 0 |
| **Rows left "to check"** | **697** of 1,068 | **1,585** of 1,594 |

- New frames: **60** (the cap), each with a label 48px above, named `Admin — <page> — <state> (FA)`.
- Fixed frames: 29 admin frames (28 with a ledger row, plus the appeal review frame `6870:30808`), and 20 web frames (10 desktop, 10 at 390px) behind the 9 web rows.

## Families covered

Admin: Activity (audit log), Add role, Age-proof review, Appeal review, Create article (with images), Articles, Add category, Clubs (all but "load more busy"), and one No access frame.
Web: the age-proof page only, done early because its wording was known to be stale. Its remaining rows (signed out, loading, error, drag-over and others) are still "to check".

## How each row was checked

| Method | Rows |
|---|---|
| opened both (frame screenshot beside the shot) | 126 |
| code read (no shot, state cannot be seen) | 4 |
| measured | 0 |
| rule only | 0 |

- The per-row method is in the note column of each ledger.
- The side-by-side pictures are 500px wide each. That shows layout, wording and state, not 1px differences.
- Shots and frames use different sample names, clubs and dates. Those were not treated as differences.
- The 60 new frames were also scripted-checked: no text under 12px, no text outside its frame, no top-level overlaps, names and labels correct, and every solid fill and stroke bound to a variable except one layer (item 1 below).

## Standing check

- Top-level nodes: 5,158 before, 5,278 after. The 120 extra are the 60 new frames and their 60 labels.
- Hash of the original 5,158 top-level ids, in order: `4037840619` before and after. No top-level node was removed or moved in order.
- **Total node count: inconclusive.** It read 842,042 before, but Figma's count of hidden layers inside instances does not repeat: one block of 100 frames read 12,155 before, 10,188 later with the same setting, and 12,262 with hidden layers forced in. Blocks this run never touched also read differently. A stable replacement count was tried and Figma returned errors.
- Layers replaced inside existing frames are kept in a hidden `ARCHIVED` layer in the same frame.
- One exception: on `7404:69304` layers were removed before being archived. The original was rebuilt by hand into hidden `8583:299627`, so that archive is a reconstruction.

## For the founder

1. The sidebar's active-item bar (`Rectangle 223`, inside the Admin Shell component) is a literal navy, not a variable. It is in every admin frame. Binding it means editing the shared component.
2. Add role: the "You aren't allowed to add accounts" card cannot be reached by an editor, because the route shows the No access page first. Frame `7404:69892` left as it is.
3. Audit log: the "load more" error box has no green tint in the shot, unlike most admin error boxes. The frame follows the shot.
4. Admin buttons that are disabled: the code fades them (40% opacity). Some older age-proof review frames use the library's grey Disabled button instead. Left as they are.
5. Four states cannot be seen, so they have no frame of their own: "Category name is required." and "Title, article body, and category are all required." (the button stays disabled), image alt text over the limit (the field stops at the limit), and "Image moved to position N" (screen readers only).
6. Older Clubs frames from before Refresh and the Status filter are still on the page (for example `7955:218821`, `7955:220843`, `8262:259391`). The ledger now points to the current ones. Whether to archive the old ones is your call.
7. Faded borders and disabled fills in the article image frames were literal navy at 12%. They now use `color/icon/inactive` (15%), which is what the CSS uses.

## Not done

- `admin-clubs-load-more-busy` needs a new frame and the cap was reached.
- No frame was checked in dark mode.

## Next run

Start at `admin-clubs-load-more-busy`, then `admin-competition-create-clock-gap` onwards.
