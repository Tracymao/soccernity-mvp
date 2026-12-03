# R127: Figma sync, Talents pills, Live callout wording and a Talents sidebar icon

Follow-up to R125. Branch `figma/talents-polish`, from `origin/main` `e1434db`. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. The repo change is docs only; no code or tests changed and no tests were run.

**The frames are ahead of the code until R128 merges:** `.ac-pill` still capitalises, and the Live week callout still says "Remove".

## 1. Sentence-case pills

77 pill texts changed in 9 frames. 68 pill layers named after their old text were renamed to match. All other pills already read correctly.

| Frame | State | Pill texts changed |
| --- | --- | --- |
| `7501:101776` | Community draft | 15 |
| `7501:102170` | Contest week | 5 |
| `7501:102568` | Fewer than 10 | 15 |
| `7501:103904` | Clip stopped qualifying | 5, plus the callout |
| `7607:142639` | Live | 15 |
| `7607:143068` | Ended | 1 |
| `7607:143493` | Moderator view | 1 |
| `7607:143918` | Slot changed | 15 |
| `7607:144347` | Action error | 5 |

The other 10 Talents frames have no pill text that needed changing.

- "Guardian Approved" is now "Guardian approved"; "Sudden Spike: Check First" is now "Sudden spike: check first".
- Reason chips are lower case after the number, as the server writes them: views, reactions, saves, follows, and **votes** on contest cards ("214 votes"). The brief did not list votes; `talents-admin.service.ts` writes them lower case too.
- "Sponsored", "Suggested", "Rising", "Placed 1", "Placed 2", "Summer Cup" and the status pills were already right.

All 125 visible pills in the 19 frames: height 24, padding 0/10, width equal to text width plus 20, text on one line. No chip overlaps another or leaves its row, including the 15 chip rows that wrap.

### Layout that moved

- The slot name row ("Who") is 2px narrower where it holds "Guardian approved". On contest weeks the "From the Summer Cup" text beside it moved 2px left.
- `7607:144347`: one chip row now fits on one line (height 56 → 24), so the rest of that card and the two below it moved up 32px. The shortlist card went from 963 to 931 high. The frame height did not change.

## 2. Live callout

`7501:103904` (Live week), text node `7607:138533`: "This clip no longer qualifies and is hidden from the homepage. Pull it and add a replacement." Still two lines; the callout and slot heights did not change.

No other Talents frame shows this callout, so no frame shows the draft "Remove" wording.

## 3. Talents sidebar icon

The Talents row now has Carbon `star-filled` in all 13 variants of the `Admin Shell` set (`6014:12948`). The Media row was not touched. Instances were not edited one by one.

Layer names follow the siblings: frame `carbon:star-filled` (24×24) with child `carbon:star-filled-glyph`. The glyph keeps the old fill bindings: `VariableID:5096:8` inactive, `VariableID:5182:6654` on `Active=Talents`.

**Export nodes for R128:**

| Variant | Icon frame (export this) | Glyph |
| --- | --- | --- |
| `Active=None` (`6014:12938`) | `7606:141023` | `7640:146265` |
| `Active=Talents` (`7606:141130`) | `7606:141198` | `7640:146277` |

The geometry is the Carbon path (from `api.iconify.design/carbon/star-filled.svg`) at 24/32 scale, as a single vector: x 0.96, y 1.5, 22.08×21. It reads slightly larger than its neighbours (the others are 12 to 20.56 wide). It was not scaled down.

The swap removed the old copied image glyph from each of the 13 Talents rows (a boolean group and its child layers) and added one vector in its place.

**368 `Admin Shell` instances took the new icon; none changed size.**

| Variant | All instances |
| --- | --- |
| Moderation | 124 |
| Contest | 43 |
| Users | 42 |
| None | 39 |
| Settings | 33 |
| Competitions | 24 |
| Talents | 19 |
| Username reviews | 15 |
| Articles | 10 |
| Activity | 8 |
| Dashboard | 5 |
| Media | 4 |
| Categories | 2 |
| **Total** | **368** |

349 are outside the Talents frames and 19 inside, matching R125 (360 at its component step, before its 8 new frames). All 368 hold the 22.08-wide star with the component's fill, and the id, width and height hash over them is identical before and after (`4062511093`). Count these with `skipInvisibleInstanceChildren = false`; with it on, 58 instances look as if they lack the star.

## Checks

- Screenshots, none committed: all 19 Talents frames; three other admin frames (Moderation `7092:67168`, Media `396:442`, Contest `6838:29547`); the `Active=None` and `Active=Talents` variants side by side. Talents and Media differ in the plain variant, the `Active=Talents` frames and the Moderation frame. Nothing was checked in a running browser.
- Fingerprints of the 19 frames, before and after:
  - Node counts, visibility, fills and strokes: identical.
  - Text outside pills and the callout: identical.
  - Size and position outside pills: identical in 10 frames. In the other 9, the differences are only those under "Layout that moved". To list them, the old pill text was put back briefly, which reproduced the "before" hash exactly, then the new text was re-applied, which reproduced the "after" hash.
  - The shell's inner layers were left out of the frame fingerprints; the instance check above covers them.
- Overlaps between visible direct children (shell, scrim and dialog excluded): 0. Content outside its frame: 0.
- The 19 frames overlapping other top-level nodes: 0.
- No new styles or variables, and no hardcoded colours.
- The per-node `findAll` count in the standing Figma check was not taken. Top-level ids, the frame fingerprints and the instance hash are the evidence here.

## Baseline

| Reading | Before | After |
| --- | --- | --- |
| Top-level nodes | 2,815 | 2,815 |
| djb2-xor, first 2,027 ids excluding `7230:71662` | 1857274486 | 1857274486 |
| djb2-xor, first 2,620 ids | 772336350 | 772336350 |
| djb2-xor, first 2,694 ids | 3045821661 | 3045821661 |

The count rose from R125's 2,694 before this pass began. No top-level node was added, removed or moved by this pass.

## Found but not changed

1. **Ended weeks, for R128.** The briefed wording applies to any published week, which includes Ended. The code hides the shortlist on an Ended week (`!ended` in `TalentWeekPage.tsx`), so "add a replacement" cannot be done there.
2. **Moderators, for R128.** A moderator can pull a clip but has no shortlist, so the same sentence asks them for something they cannot do.
3. The server does not handle singular counts: a chip can read "1 views" or "1 votes".
4. One status pill layer is still named "Pill - Draft" while showing "Live". Layer name only.
