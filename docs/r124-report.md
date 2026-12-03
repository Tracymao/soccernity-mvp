# R124: Figma sync, "← Talents" back link on the admin Talents week frames

Follow-up to R123 (PR #1052). Branch `figma/talents-week-backlink`, from `origin/main` `ae683a7`. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. The repo change is docs only; no code or tests changed.

## Result

The link is on **7** week frames. The 3 dialog frames and the list frame are untouched.

| Frame | State | Link node | Link y | Height before → after | Layers moved |
| --- | --- | --- | --- | --- | --- |
| `7501:101776` | Community draft | `7597:133900` | 176 | 2151 → 2187 | 3 |
| `7501:102170` | Contest week | `7597:133901` | 176 | 2151 → 2187 | 3 |
| `7501:102568` | Fewer than 10 | `7597:133902` | 176 | 1702 → 1738 | 4 |
| `7501:103143` | Empty shortlist | `7597:133903` | 176 | 1184 → 1220 | 3 |
| `7501:103275` | Loading | `7597:133904` | 258 | 1184 → 1220 | 10 |
| `7501:103400` | Load error | `7597:133905` | 258 | 1184 → 1220 | 1 |
| `7501:103904` | Clip stopped qualifying | `7597:133906` | 176 | 2225 → 2261 | 4 |

**Shift applied: 36px** (link 16 + gap 20). Link x is 301, size 62×16. The link takes the position of the first body layer: "Week meta" (y 176) where there is one, otherwise y 258. Each frame was extended by 36 and its Admin Shell instance resized to match.

## Untouched

- `7501:103519`, `7501:103656`, `7501:103780` (dialogs): each holds only the Admin Shell, the week title, a scrim and the dialog. There is no full week page behind the dialog.
- `7501:101595` (list page): top-level Talents page, no back link.

## How the link is built

Cloned from the "← Articles" link on the Create article frame `7122:69271` (text `7442:69480`, first child of `Content` `7442:69479`): a plain text layer named "Back link", Inter Semi Bold 13, fill bound to `brand/navy` (`VariableID:5096:4`), no box or padding, 20px gap to the next element.

**One deliberate difference: line height is Auto (16px), not the Articles 20px.** The 20px comes from `.ac-create .ac-back { line-height: 20px }` in `pages/content/content.css`, which applies to the create form only. The week page uses `.ac-page` without `.ac-create`, and no admin stylesheet sets a base line height. This was read from the CSS, not measured in a browser.

The "← Competitions" frames were also checked (text `7563:112620`). They have the same 20px gap but use Medium (500) weight, so they were not used as the text reference.

## Checks

- "← Talents" text layers on page `0:1`: exactly 7, one in each changed frame.
- Each link: Inter Semi Bold 13, `brand/navy`, opacity 1, 20px to the next layer.
- Overlaps between direct children (shell excluded) in changed frames: 0. Changed frames overlapping other top-level nodes: 0.
- Direct children: only layers below the link moved, each by 36. The title and header action buttons did not move.
- Content fingerprint (size, text, visibility, fills, nested positions) of every non-shell, non-link layer: identical before and after on all 11 frames. The Admin Shell internals are outside this fingerprint on resized frames and were checked by screenshot.
- `7501:101595` and the 3 dialog frames: full-frame fingerprint identical.
- Screenshots of all 7 changed frames were compared before and after (not committed).

## Baseline

| Reading | Before | After |
| --- | --- | --- |
| Top-level nodes | 2,536 | 2,620 |
| djb2-xor, first 2,027 ids excluding `7230:71662` | 1857274486 | 1857274486 |
| djb2-xor, first 2,536 ids | 3318162742 | 3318162742 |

**The 84 extra top-level nodes are not from this pass.** The count rose while the pass ran (2,590 at the first check, 2,620 at the next), so another session was adding frames. The new frames sampled by name are mostly Grassroots frames, none matches "Talents", and none is a text layer. This pass only added text layers inside the 7 frames. All 2,536 original ids are unchanged and in order.

## Not drawn

Nothing. Loading and load-error frames already existed and have the link.

## Differences not reconciled (found, not changed)

These predate this pass and were outside "add the link only":

1. **No search bar on the Talents frames.** The code's `AdminPageHeader` shows it on every admin screen, and the link sits below it. On the five frames with "Week meta" the link is therefore 15px under the title, whereas on Create article it sits below the search bar. On Loading and Load error it is at the same y (258) as on Create article, with an empty space where the search bar would be.
2. **Header buttons.** The frames draw "Discard draft" and "Publish week" level with the title. The code renders them in the `tl-meta` row, which is below the back link.
3. **Loading state.** The frame draws skeleton blocks. The code renders the text "Loading…".
4. **Sidebar.** The frames' Admin Shell has no "Talents" item. The code has one (`layout/adminNav.ts`).

Suggested follow-up: one Talents frame pass for items 1 to 4.
