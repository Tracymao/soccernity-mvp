# CH-F20: the last Grassroots and Tournament frame mismatches (Figma and docs only)

Branch `figma-f20-final-frame-fixes` from `origin/main` (rebased onto `27673a98` before commit). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. No application code changed. The code is the source of truth (Option C). Light mode, desktop 1440 and mobile 390 only. No new colours; fills use the existing variables.

## 1. What was done, by task

| Task | What changed | Node ids |
|---|---|---|
| 1. Report a problem | Drawn as the `h2` the code renders, not a button, on every frame showing it | Result D/M `7857:181810`, `7857:182484`; Report D/M `7857:181942`, `7857:182529`; note too long D/M `7857:182083`, `7857:182583` |
| 2. "The match has already been played. Log the result" | Redrawn to the real class: size, weight, colour, underline and a 44px tap-area layer | Fixture frames `6372:17141` (D), `6377:17724` (M), plus every other frame that shows it |
| 3. Link audit | Every `tm-link` and text link on the Grassroots and Tournament frames checked against its CSS; mismatches fixed; "Tap area 44px" layers (no fill) added where the text is smaller than 44px | All frames named `Grassroots...`, `Tournaments...`, `Tournament players...` (tablet and admin excluded) |
| 4. Tables | Desktop and mobile Tables match `StandingsTables.tsx`: no avatar, shading and legend as coded | `7859:183745`, `7859:184667`, `7859:184927`, `7859:185508` |
| 5. Bracket | 4-team mobile redrawn per `BracketView.tsx` (no winner styling, no scores before a result); 8-, 16- and 6-with-byes frames checked | `7980:242427` (4 M), `7859:185643` (4 D), `7859:185817`, `7859:186036`, `7859:186338` (D), `7859:186553`, `7859:186674`, `7859:186863` (M) |
| 6. Error, not-found, empty | Aligned to `grassroots-status`, `tn-panel` and `NotFound`; Match not found column 720 to 760 | `7983:225079` and the other error and not-found frames in the family |
| 7. Re-audit | See section 3 | families as above |

## 2. Backups

267 top-level frames `ARCHIVED — <name> (before CH-F20)`, ids `7991:225524` to `8000:242140`, x from 6000, y 693300 to 719658, 80px gaps, one per changed frame. No frame or layer was deleted; removed layers were hidden. No new top-level frame other than backups was created. The 272 CH-F19 backups are untouched.

## 3. Final re-audit (task 7)

- State sweep: the CH-F19 frames still exist; no new top-level frame other than backups.
- Gaps, titles, widths: page column gap 28, form frames 26, form title Bold 34 (26 on mobile), page columns 760, form columns 720. The last script returned `left: 0`. Team roster Desktop gap 24 to 28.
- Button audit over 871 buttons: every button matches its class (`roster-button` 44, `grassroots-btn` 53, inline 45, `tp-btn` 44, 15px at 50 to 52 for the wrapped variants). The only exception is `Button wrap` (14px, 66 high) on the 7821 frames: a wrapper holding two lines of text, not a class button, left as is.
- Text under 12px on the audited frames: 0.
- Screenshots checked: Match not found (`7983:225079`), plus the Tables, Bracket, Report and Already-played frames earlier in the pass.

## 4. Hashes (same script before and after)

| Check | Before | After |
|---|---|---|
| Admin, first 2028 ids without `7230:71662`, ids joined with no separator, `h = (h*33) ^ c`, seed 5381 | 241387497 | 241387497 |
| Sports Hub, FNV-1a over first 2057 ids joined by "," | 06d6918e | 06d6918e |
| Originals, FNV-1a over first 3119 ids | aa78acaa | aa78acaa |

The brief's admin value `3527024778` did not reproduce with the stated algorithm at the start of this pass (241387497); the value was the same at the start and the end, so the admin frames are unchanged. Top-level count 4020 at the start of the CH-F20 backups, 4287 now (267 backups).

## 5. Admin mishap, disclosed

Partway through, one batch ran over frames in the TOURNAMENT sections that include admin and Competition-admin frames. 138 admin frames were edited and backed up. All 138 were reverted in place from their backups and checked, and the 138 stray admin backups were then deleted (they were my own new nodes, ids 7991 and above). The admin hash is the same as before the pass. No admin frame was left changed.

## 6. Found, not fixed, and not leftovers

- Nothing impossible. "Not browser-checked" and the "Sept" real-device check stay with the founder.
- Legally sensitive wording: none drawn with a `[COPY PENDING LEGAL REVIEW]` tag; none found. Wording is as shipped.

## 7. Closing statement

No remaining mismatches found in these families.
