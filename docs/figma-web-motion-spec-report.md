# Figma web motion spec (A12-M2)

Branch `figma/web-motion-spec`. Decision Log #834, register Section 371. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. The Dev half is A12-M1. The pull request is not merged.

**Counts:** states in scope 0 (no existing state restyled); opened both 0 (the Dev screenshots do not apply to a documentation frame); measured 0; rule only 0; not reached 0; frames changed 0; frames drawn 1; layers archived 0. Nothing was skipped. The new frame was opened in a Figma screenshot (the durations section at 900 wide, the full frame at 467 wide).

## New frame
- `7961:202588` "Motion — foundations and rules", top level, at the end of the page, 1200 wide, white (bound to `color/background/page`), padding 48, vertical auto layout with auto height (2617). Montserrat SemiBold titles (32 and 24), Inter body (14 and 16, 12 only in table headers); text colours bound to `Soccernity Theme` variables; borders `color/icon/inactive`; header rows `brand/green-tint`; the route diagram's second box also `brand/green-tint`; duration bars `brand/green` (a bar, not text). No new hue or hex.
- Sections: Durations and easings (three tables), Entrances and exits, Route changes (with the drawn three-box cross-fade diagram: frames and text, no image), Reduced motion, Rules.
- Duration bars have their width bound to the Motion variables (1 px = 1 ms); the four easing curves are text bound (`characters`) to the new STRING variables. The other numbers are plain text.
- No prototype connections, no variants, no component, no animation on any page frame.

## Variable changes (collection `Soccernity Motion`, `VariableCollectionId:7188:2`)
Compared against `packages/shared/src/tokens/index.ts` (`motion`) and `apps/web/src/styles/socialControls.css` (`--social-fast: 150ms`, `--social-enter: 240ms`).

| name | old | new |
|---|---|---|
| duration/fast, base, slow | 120, 200, 320 | unchanged (match code) |
| distance/sm, md, lg | 4, 8, 16 | unchanged |
| stagger/step | 40 | unchanged |
| motion/fast, motion/enter (from A6-B) | 150, 240 | unchanged, kept (never deleted); same values as the new social variables |
| social/fast | missing | 150 |
| social/enter | missing | 240 |
| stagger/max | missing | 6 |
| ease/out | missing | `cubic-bezier(0.22, 1, 0.36, 1)` (STRING) |
| ease/in | missing | `cubic-bezier(0.64, 0, 0.78, 0)` |
| ease/standard | missing | `cubic-bezier(0.4, 0, 0.2, 1)` |
| ease/linear | missing | `linear` |

Collection now has 16 variables. The founder may want to retire `motion/fast` and `motion/enter` later, since they duplicate `social/fast` and `social/enter`.

## Standing check
| | before | after |
|---|---|---|
| djb2-xor hash (minus `7230:71662`, first 2027 ids) | 3527024778 | 3527024778 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3631 | 3632 (+1, the new frame) |
| Text under 12px / outside frame / overlapping (112 text layers) | n/a | 0 / 0 / 0 |

One defect was found and fixed during the build: the 320 and 240 ms bars overflowed their column into the next; the Length column was widened (180/100/360/464).

## Other required lists
- Frames restyled, archived layers, older-name pairs, Figma only, copy fixes, premium rail fixes: none (zero by design).
- Code screenshots opened: none; the Dev half's screenshots are not needed for a documentation frame.

## Not matched or not checked
- The "where it is used" wording for each easing (out, in, standard, linear) and for distance/lg is my reading of the brief and the token comment, not checked against every CSS use in `apps/web`.
- The brief's wording was followed for all behaviour rules; the Dev half (A12-M1) was not read, so the frame is not confirmed against its shipped code.
- Decision Log #834 is recorded in the register section and the status log only; the Build Plan docx was not edited.
