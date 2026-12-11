# Figma: legal, Blog, Article, removed content, Which Club, Club Picker, profile gaps (A20-C)

Branch `figma/legal-blog-clubs-finish`. Decision Log #907, register Section 448 (taken from `main` after a merge: `main` held #906 / 447; another A20 builder may take the same numbers, renumber at merge). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

**Target missed (first paragraph, as asked).** `rule only 0` and `not reached 0` were not reached.

- `rule only 1`: Pinned final entry BEFORE the reveal (`6707:26727`, `6709:26922`): only the like glyph and the locked-note string were set from the code; I did not open its Dev shot (`profile-own-pinned-final-entry`).
- `not reached` is 0 as a state count, but one piece was not drawn: the initial loading (spinner) frame exists for desktop only (`8152:1126`); there is no mobile loading frame.
- 16 of 27 rows are `measured` (text, sizes and structure were checked by script and by the Dev shot, but I did not open the Figma frame after the fix, or only one width).
- Privacy (both widths) and Terms mobile are `measured` and **do not match** (heights differ, below). Not fixed.

Counts line: `states in scope 27; opened both 9; measured 16; rule only 1; not reached 0; no screenshot (not built) 1; frames changed 38; frames drawn 1; layers archived 25 (groups)`.

I worked from the Dev screenshots, which were on `main` (A20-A, Decision Log #903, commit `115b974`) when I started. Dev numbers seen: #903 (Which Club and Club Picker and profile shots), #899 (A19-D leftovers report), #901 (latest register Section 442).

## 1. Standing check

| | start of run | end of run |
|---|---|---|
| Top-level hash (id `7230:71662` removed, first 2027 ids, djb2-xor) | 3527024778 | 3527024778 |
| Queue `5794:8710` | 1100 × 620 | 1100 × 620 |
| Top-level count | 4453 | 4454 (+1 = `8152:1126`) |

Note: my first draw of `8152:1126` landed on the page "soccernity Cover page" because the session's current page had reset; I moved it to `0:1` (it is the only node moved). The hash did not move at any reading.

Text script (ignores hidden layers, `ARCHIVED` layers and text clipped out of a clipping list) over the 45 frames I touched: nothing under 12px, nothing outside its frame, no overlapping text. (An earlier run without the clip rule flagged picker cards that are clipped by the 480px list; those are clipped by design, as in the code.)

Premium rail check: none of these frames has a settings rail; 0 fixes.

## 2. Ledger

`how checked` uses only the four allowed words (plus `no screenshot (not built)`).

| State | Dev shots (1280 / 390) | Figma frame (desktop / mobile) | How checked | Result |
|---|---|---|---|---|
| Terms signed in | `terms-signed-in` | `6114:14222` / `6116:14627` | measured | Desktop: top 700px opened beside Dev; banner, headings and body wrap match, content height 10476 equals Dev (10636 − 130 − 30). Mobile: Figma content 23306 against about 22876 in Dev, **not matched, not opened** |
| Privacy signed in | `privacy-signed-in` | `6114:14471` / `6116:14734` | measured | Figma content 17100 against about 16809 (desktop) and 40984 against about 39883 (mobile): copy drift (Figma prints `**[v0.18 CHANGED …]**` markers and a 4118px table). **Not matched, not fixed** |
| Blog results | `blog-results-signed-in` | `5953:10771` / `5956:10960` | opened both | Rebuilt to the code: chips All / Grassroots / Fitness, featured card, 3-card grid, second Grassroots section; page 2711 (Dev 2693 at 1280); mobile 4282 (Dev 4278) |
| Article signed in | `article-signed-in` | `5997:10905` / `6000:11346` | opened both | Placeholder hero, two cover related cards, one placeholder card, copy to the fixture |
| Blog hero "With image" | `blog-hero-with-image` | `7478:83183` | opened both | 1040 × 526, radius 16, matches; cover is a fixture pattern in Dev and a photo in Figma (see §6) |
| Related "With image" | `article-hero-and-related-with-image` | `7478:83202` | opened both | 328 wide, cover 207, title 20/28, excerpt 14, date 13: matches |
| Removed post notice | `removed-post-notice` | `7035:59699` / `7035:59686` | opened both | Tag removed, column 780 at x 330, bar at y 122; mobile now has the navbar and the 32px gutter |
| Removed comment | `removed-comment` | `7035:59818` / `7035:59629` | opened both | Fixture, Follow pill and Report, visible comment first, tag removed, mobile navbar added |
| Which Club changed selection | `which-club-changed-selection` | `7763:155621` / `7763:157697` | measured | Two-club fixture, Riverside FC represented, Lagos Lions selected |
| Which Club saving | `which-club-saving` | `7769:158003` / `7769:158202` | measured | Mobile opened after the fix (grey "Saving…" full width); desktop not opened |
| Which Club saved | `which-club-saved` | `7763:156039` / `7763:157844` | measured | Mobile opened (screenshot taken before the last text edit); text is now "Saved. You now represent Lagos Lions." |
| Which Club save failed | `which-club-save-failed` | `7763:156458` / `7763:157992` | measured | Desktop opened (red bar, code string); mobile not opened |
| Which Club load failed | `which-club-load-failed` | `7763:157269` / `7763:158261` | measured | Dev top crop opened; Figma checked by position only (line centre 182 against 179 in Dev) |
| Club Picker joined | `club-picker-joined` | `5146:6648` / `5645:8082` | opened both | Five-club fixture; mobile opened after rebuild; Joined chip stroke removed (see below) |
| Club Picker join failed | `club-picker-join-failed` | `5146:6661` / `5645:8141` | opened both | Error on card 1, button "Skip for now" |
| Club Picker no match | `club-picker-no-match` | `5146:6674` / `5646:8023` | measured | Search text `zzzz` |
| Club Picker load more loading | `club-picker-load-more-loading` | `5146:6687` / `5646:8044` | measured | Busy line added |
| Club Picker no clubs yet | `club-picker-no-clubs-yet` | `5784:8818` / `5784:8848` | measured | Text already equal to code; not opened |
| Club Picker search focused | `club-picker-search-focused` | `7699:146826` / `7699:146894` | measured | Rows to the fixture; **focus ring not checked** |
| Club Picker verify email | `club-picker-verify-email` | `7699:147086` / `7699:147155` | measured | Desktop opened (matches); mobile not opened |
| Club Picker joining | `club-picker-joining` | `7699:147217` / `7699:147283` | measured | Joining… on card 1, busy line added |
| Club Picker confirmation | none (`not rendered`, INDEX) | `7699:147342` / `7699:147411` | no screenshot (not built) | Left untouched and listed under "Figma only" |
| Club Picker initial loading | `club-picker-signup-loading` | `8152:1126` (new) / **no mobile frame** | opened both (desktop) | Drawn from `5784:8818`: spinner in the status box, 3px busy line |
| Minor with guardian contact, own | `profile-own-minor-posts-populated` | `7586:123138` / `7586:123336` | measured | Email `parent.sam@example.com`, third post, outline heart; desktop opened before the edit |
| Minor with guardian contact, other | `profile-other-minor-posts-populated` | `7586:123445` / `7586:123617` | measured | Desktop opened (matches); heart glyph only |
| Pinned final entry BEFORE reveal | `profile-own-pinned-final-entry` | `6707:26727` / `6709:26922` | rule only | Heart glyph and locked-note string; Dev shot not opened |
| Pinned final entry AFTER reveal | `profile-own-pinned-final-entry-revealed` | `6707:26938` / `6709:27056` | measured | Pinned card now "♡ 3 likes · 💬 1 comment" (was 123 / 25); desktop opened before the edit |

## 3. Frames restyled or fixed (ids)

Blog `5953:10771`, `5956:10960`; Article `5997:10905`, `6000:11346` (instances switched to `Cover=Placeholder`, content frames `7478:83203`, `7478:83275`); removed post `7035:59699`, `7035:59686`; removed comment `7035:59818`, `7035:59629`; Which Club `7763:155621`, `7769:158003`, `7763:156039`, `7763:156458`, `7763:157697`, `7769:158202`, `7763:157844`, `7763:157992`; Club Picker desktop `5146:6648`, `5146:6661`, `5146:6674`, `5146:6687`, `7699:146826`, `7699:147086`, `7699:147217`, mobile `5645:8082`, `5645:8141`, `5646:8023`, `5646:8044`, `7699:146894`, `7699:147155`, `7699:147283`; profile `7586:123138`, `7586:123336`, `7586:123445`, `7586:123617`, `6707:26727`, `6707:26938`, `6709:26922`, `6709:27056`. Page footers were moved down with the content on the Blog and Article frames, nothing else about them changed.

## 4. Archived layers and new frames

New frame: `8152:1126` "Club Picker — 1 Loading (spinner)", follows `club-picker-signup-loading-after-1280.png` (cloned from `5784:8818`, spinner ring and green arc drawn from existing greens, 3px green busy line).

Archived (hidden `ARCHIVED …` frames inside each frame, at y + height + 400):
- Removed comment `7035:59818`, `7035:59629`: the "[COPY PENDING LEGAL REVIEW]" tag (the code shows none) and the "Hide" action (code has Report only).
- Which Club, all eight frames: the third fixture row (Harbour Athletic; the code fixture has two clubs).
- Club Picker, twelve frames: the old fixture cards (each holds the four replaced cards).
- `8152:1126`: the "No clubs available yet." text, replaced by the spinner.
- Not archived but removed: in `7035:59699` and `7035:59686` the heading text lost its " [COPY PENDING LEGAL REVIEW]" suffix by overwrite (old string: `Soccernity removed this post. [COPY PENDING LEGAL REVIEW]`). I did not keep a copy.

Joined chips (`5645:8082`): the 1px green outline was removed (code: `border: 1px solid transparent`). On desktop `5146:6648` the same script also removed the card border by mistake; I restored it from the idle card (`8151:1125`, `5148:6642`).

## 5. Copy fixes (frame, old, new)

- `5997:10905`, `6000:11346`: title `The 4-3-3 that changed Sunday league` → `Referees on the touchline: a short guide`; byline `Posted by Soccernity Team · 07/12/2026 · 17:34` → `Posted by Soccernity Editorial · 02/12/2026 · 10:00`; body `First paragraph of the article body.` → `Warm up properly. Start light and build up.`; `Second paragraph keeps going…` → `Keep the drills short, keep the groups small, and finish with a game.`; related titles, excerpt `A short read on how grassroots clubs are getting more out of their weekends.`, dates `02/12/2026`.
- `5953:10771`, `5956:10960`: chips Tactics / Training → Grassroots / Fitness; featured badge, title `Five drills for a wet Sunday morning`, excerpt, date `02/12/2026`; card titles `How a Sunday league club found its first sponsor`, `Referees on the touchline: a short guide`, `Why your warm-up matters more than you think`.
- `7035:59818`, `7035:59629`: `AC` → `A`; `Adeniyi Christiana` → `ade_b`; `2m` → `1 Dec`; post body → `Cone ladder, ten minutes, no excuses.`; `Post options` → `Follow` pill plus `Report`; `♥ 124 likes` → `♡ 3 likes`; `💬 25 comments` → `💬 1 comment`; comment `Chidera O.` / `1m` / `Safe travels! Post the result when you can.` → `ade_b` / `1 Dec` / `Great drill, trying it on Saturday.`.
- Which Club (8 frames): `Northgate Rovers` / `Riverside United` → `Riverside FC` / `Lagos Lions`, meta `Sunday League Division 1 • England` and `… 2 • England`, `120 members`, `157 members`; saved line → `Saved. You now represent Lagos Lions.`; error `Couldn't save your represented club. Try again.` → `Couldn't update your represented club (500).`; saving button → `Saving…` on a navy 15% fill.
- Club Picker (14 frames): clubs → Riverside FC, Northgate Rovers, Harbour Town, Eastfield United, St Mary's Athletic with `Sunday League Division n • England` and 120, 157, 194, 231, 268 members; failed-state footer `Continue to Soccernity` → `Skip for now`; no-match search `wolverhamp` → `zzzz`.
- Profile: own minor email `parent@example.com` → `parent.sam@example.com`; `♥ n likes` → `♡ 3 likes`; pinned `♥ 123 likes` / `25 comments` → `♡ 3 likes` / `💬 1 comment`; locked note to the full code string.

## 6. Figma only (open: is this a feature?)

- Club Picker "Confirmation View" `7699:147342`, `7699:147411` (INDEX: `confirmationMessage` is never passed). Left untouched; the A20-C brief says to archive a no-screenshot frame, the standing rules say to leave and list it, so I left it.
- Club Picker annotation notes inside frames (`Note — Behaviour`, `Note — OPEN DECISION`, `Note — DESIGN`).
- The "Load more" idle button in every picker frame except the loading one: the code only shows it when another page exists; no Dev fixture shows it.
- Blog and Article covers are stock photos in Figma; Dev draws a fixture pattern. Not a design difference; left.

## 7. Dev screenshots opened and compared

`terms-signed-in` (1280), `privacy-signed-in` (heights only), `blog-results-signed-in` (1280, 390), `blog-hero-with-image` (1280), `article-signed-in` (1280), `article-hero-and-related-with-image` (1280), `removed-post-notice` (1280, 390), `removed-comment` (1280, 390), `which-club-changed-selection` (1280, 390), `which-club-saving` (1280, 390), `which-club-saved` (1280, 390), `which-club-save-failed` (1280, 390), `which-club-load-failed` (1280, 390), `club-picker-joined`, `-join-failed`, `-verify-email`, `-no-match`, `-load-more-loading`, `-no-clubs-yet`, `-search-focused`, `-joining` (1280; 390 for the first four), `club-picker-signup-loading` (1280), `profile-own-minor-posts-populated`, `profile-other-minor-posts-populated`, `profile-own-pinned-final-entry-revealed` (1280). Dev shots not opened: Terms 390, Privacy, `profile-own-pinned-final-entry`, Which Club desktop saving / saved / changed beside their Figma frame.

## 8. Not matched or not checked

1. Privacy (both widths) and Terms mobile: heights differ, copy drift not traced. Not fixed.
2. The shared navbar instance still draws shadowed tiles and a photo avatar where the code draws flat icons on a green tint and initials "SO" (already listed by A19-D). Not touched; the mobile frames where I added a navbar copied the existing one.
3. No mobile initial-loading frame.
4. Search-focused frames: the focus ring was not verified.
5. Which Club `save-failed-network` and `none-joined`, Club Picker `signup` / `signup-error` / `signup-loading` mobile: Dev shots exist, no frame in my list; "code only" for this task.
6. Interaction shots (`focus-`, `hover-`, `forced-`, `progress-`) are code only and were not drawn.
7. Many frames were not re-opened after the last small edits (rows `measured` above).
8. No Decision Log entry is superseded.
