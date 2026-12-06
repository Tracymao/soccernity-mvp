# CH-F12: Figma follow-ups from CH-F11 and CH-H45 (Decision Log #743, B-394, Section 310)

Figma and docs only. No application code changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Code is the source of truth (Option C): every frame was read against the merged web and admin code on `origin/main` `43fa9add` (CH-H45 merged, PR #1119). Light mode, desktop 1440 and mobile 390, existing variables and styles only. Invented names only.

Backups: 38 frames cloned as `ARCHIVED — <name> (before CH-F12)` below every earlier backup row (rows start at y 620400; the last earlier backup ended at 619224; bottom edge 626521; none overlap). New frames sit at x 130000 (y -40 to 3300), one label above each row. Clones were appended at the page end.

## Standing checks

| Check | Result |
|---|---|
| Admin djb2-xor, ids joined with no separator, first 2027 ids without `7230:71662` | `1857274486`, before and after |
| Sports Hub FNV-1a, first 2057 ids joined with commas | `a33a8789`, before and after |
| Original 3119 top-level ids | FNV-1a `4935abe4`, before and after |
| Top-level count | 3317 at the start (other sessions had added 101 since CH-F11) to 3370: 53 added by this pass (38 backups, 10 frames, 5 labels) |
| Text under 12px, rendered, on the 47 frames I edited or added | none |
| Unbound solid fills or strokes in what I added or edited by hand | none |
| Overlaps among new and backup frames | none (gaps 80px or more; the only closer pairs are each label and its own row) |

## Task 1: arrow side (CH-H45)

- `Blog Article / Back to top / Mobile` `7761:154941`: the arrow `7761:155337` is now x 16, y 2184 (16px from the left and bottom edges of the 390x844 viewport at scroll 1400), renamed "Back to top (fixed, 16px from left and bottom)". Backup `7799:168707`. Desktop `7761:154599` stays bottom-right at 24px (not redrawn).
- Annotation `7761:155340`: placement line `7761:155355` now says bottom-left 16px below 821px, bottom-right 24px from 821px, and why; frame grown to 728 high. Backup `7799:169170`.
- Overlap frame `7761:156035` (renamed "Community feed / Video card + Back to top, no overlap / Mobile"): arrow `7761:156098` at x 16; the red "overlap area" rectangle `7761:156100` is hidden and renamed `ARCHIVED (overlap area) …`, not deleted. Backup `7799:169105`. Label `7800:172682`.
- **Overlap answer: the arrow and the mute button no longer overlap.** The arrow is x 16 to 60, the mute button x 308 to 352, at every scroll position. CH-H45 found no fixed element at the phone's bottom-left, so nothing was drawn above the arrow.
- New finding, not fixed (code decision): while a video's bottom edge is within 88px of the screen bottom, the arrow can still sit over the left 26px of the bar's 44px touch drag area (x 34 to 60, y 796 to 828 in `7761:156035`). The visible 3px bar is not covered. The arrow is on top (z-index 30), so a thumb dragging from the far left of the bar would hit the arrow. Decision Log candidate; nothing moved in code.

## Task 2: box label

"Their relationship, in your words" on all 22 CH-F11 Other-box frames (label layer in each "Relationship other" group); the select label stays "Their relationship to you"; helper and errors as shipped. Frames: change-guardian-email desktop `7761:148620`, `148780`, `148940`, `149101`, `149262`, `149423`; mobile `7761:149584`, `149635`, `149686`, `149738`, `149790`, `149842`; signup desktop `7761:150014`, `150081`, `150148`, `150217`, `150286`; mobile `7761:150355`, `150400`, `150445`, `150492`, `150539`. Backups `7799:169232` to `7799:170372` (22).
Correction found on the way: CH-F11 said the code gives the box no invalid styling. On signup it does (`authForm.css`: `.signup-form__input[aria-invalid="true"]`, 2px `semantic/alert` border, and the box sets `aria-invalid` on a client error). The six signup error frames (required, length, characters; desktop `7761:150148`, `150217`, `150286`, mobile `7761:150445`, `150492`, `150539`) now draw that border. Change-guardian-email has no such rule (`cge__input`), so its frames stay plain.

## Task 3: admin guardian block

`CorrectDobPage.tsx` reveals the box under "Relationship" when "Other" is chosen: label "Their relationship to the user", a plain `ud-input` (44px, `green-tint` 12%), no helper, no error line of its own, 2px alert border when `aria-invalid`. In `6752:29980` (new field `7799:171307`) and `6752:30141` (new field `7799:171444`) the select now reads "Other" and the box sits below it; in the validation frame the box is red (empty fails the pattern) and the select is no longer red (it has a value). Both frames and their shell instance grew by 84px (1277 to 1361, 1341 to 1425); the shell's bottom items followed. Backups `7799:171198`, `7799:171312`. Admin hash unchanged.

## Task 4: refusal state

`Signup / Guardian details — relationship refused / Desktop` `7799:171709` and `/ Mobile` `7799:171778`. Values kept (invented: "Ngozi Adebayo", "ngozi.adebayo@example.com", "Other", "Family mentor"), box focused (the same focus effect as the filled frame) and marked invalid (2px alert border), message "That wording is not available for their relationship to you. Please try something else." in the form's error line (3px alert bar, primary text, two lines). Label `7800:172678`. This replaces the CH-F11 "not drawn" gap.

## Task 5: video player extras (`VideoPlayer.css`)

3px inset `brand/green` rings (ring layers are named "Focus ring — …"); bar area 24px desktop, 44px on touch.

| State | Desktop (704x460) | Mobile (390x289) |
|---|---|---|
| Keyboard focus, picture | `7799:171825` | `7799:171864` |
| Keyboard focus, mute button | `7799:171835` | `7799:171876` |
| Keyboard focus, progress bar (bar 3px to 5px) | `7799:171845` | `7799:171888` |
| Hover, progress bar (5px, no ring) | `7799:171855` | not drawn (hover is desktop only) |

Reduced-motion annotation `7799:171900` (one frame, both components): no autoplay (first tap plays), no fade on the tap icon, no transition on the play icon and bar, Back to top without fade and with an instant jump instead of smooth scroll. The CSS (`vp__flash`, `vp__play`, `vp__track`, `.sn-back-to-top`) and `BackToTop.tsx` were read for each claim.

## Task 6: Blog Article frames

The CH-F11 counts were mostly hidden legacy layers. Rendered (ancestor-visible) text under 12px: 5 per frame (four footer social labels at 10px, the copyright at 11px); the rest sit in hidden layers: 2 on desktop, 85 on mobile. All four frames (`5997:10905`, `6000:11346`, `7761:154599`, `7761:154941`) now have every text under 12px set to 12 (20 rendered, 174 hidden; the page code's lowest size is 12px, `ArticleDetailPage.css`). Hidden layers keep their positions and sizes untouched, so a layer shown again may overlap. The footer grew 3px (social labels), so each root frame grew by 3 (desktop 3487, mobile 6124). The 4 unbound fills per frame are the grey `#D9D9D9` cover placeholders in hidden layers; bound to `brand/green-tint` at 12% (the code's `--sn-green-tint-12` cover background). Not bound, left as drawn: 7 vector fills per frame (the multicolour Google mark, the `#55acee` sign-in badge and a close glyph), all in hidden sign-in layers and brand marks. Backups `7800:169787`, `7800:170126`, `7800:170522`, `7800:170863` (this last one was taken after the arrow move, so it is renamed "text and fill pass"; the true pre-CH-F12 backup of that frame is `7799:168707`). Nothing could not be raised.

## Task 7: Community mobile padding

The code's phone rule (`CommunityPage.css`, 560px and below) changes `.post` only, to 16px; `.composer` stays 20px, so composers were left. `Post card` padding 20 to 16 (width 358, children fill the new inner width, height follows) on 12 cards in 7 frames: feeds `5701:8239`, `5703:8250`, `5818:9031`, `5956:12797`, `6661:29200` and Post pages `5779:8490`, `7035:59629`. Backups `7800:171617`, `171741`, `171866`, `172009`, `172150`, `172283`, `172392`. Frame heights dropped 40 (feeds) and 8 (post pages), because wider text wraps less. Left as brief's limit (post cards still 20px, 16 frames): `6709:26922`, `6709:27056`, `6836:29312`, `6849:29769`, `6849:29813`, `6849:30022`, `6849:30071`, `6849:30125`, `6983:50150`, `6983:50197`, `6983:50246`, `6983:50293`, `6983:50328`, `7116:69318`, `7119:69677`, `7119:69734`. The phone rule also tightens action buttons (6px) and gaps; not redrawn.

## Not matched, follow-ups

- Screenshots could not be downloaded in this container (the proxy blocks the screenshot host); each kind was checked with an inline `screenshot()` instead: overlap frame, signup error form, refusal desktop and mobile, admin validation guardian block, focus ring (bar and mute), feed frame, both footers.
- The arrow over the bar's touch area (Task 1) needs a code decision.
- 16 mobile frames with post cards at 20px (Task 7) are listed above.
- The refusal frames use a stand-in typed text; no trigger word is drawn. No string on these pages carries `[COPY PENDING LEGAL REVIEW]`.
- Build Plan docx not edited.
