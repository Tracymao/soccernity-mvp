# Figma: Profile pages, own and other person (A12-D2)

Decision Log #838, register Section 376, row B-435. The prompt pre-assigned #829 and Section 366; `main` already held #829 to #837 and Sections 366 to 375 (R133, R134, CH-F17, A12-A, CH-F18), so this pass took the next free numbers. Branch: the session's assigned branch `claude/great-bell-339p78` (the prompt named `figma/web-profile-pages`; the session may push only to its assigned branch). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. The pull request is not merged.

**Counts:** states in scope 72; opened both 12; measured 1; rule only 59; not reached 0; frames changed 70; frames drawn 0; layers archived 33 (29 layers inside 14 rebuilt frames, plus 4 whole frames).

**Read this first.**

1. **The Dev half (A12-C2) had not landed.** `docs/screens/web-pages-sweep-account/` is not on `main` (checked at the start, again before the PR). I worked from the shipped code and its CSS. To have something to open, I ran the shipped web app locally (Vite, headless Chromium, every API call mocked, reduced motion on) and took my own screenshots at 1280 and 390 of 24 states. They are in `docs/screens/figma-web-profile-pages/` (`<state>-after-1280.png`, `-after-390.png`). In the ledger, **"opened both" means: I opened the Figma frame and my own render of the shipped code, one after the other.** It does not mean the Dev half's PNGs. The data is mock data (names, counts, no media), so only layout, type and copy are compared. Re-check against the Dev half's PNGs when they merge.
2. **`rule only` is 59, not 0.** The 50 canonical `Profile / …` frames (the CH-F6 and CH-F11 family) were restyled by one script per pattern; I opened 4 of them next to the code and not the other 46. The reason: the first half of the budget went on working out that the old `Profile — …` frames were a different (pre-code) layout, and on building the render harness. Nothing was left unreached; the 59 were not compared by eye.
3. The prompt's picture of this page (cover, avatar overlap, follow and message buttons, tiles in a Media grid, tab strip with Saved) is only partly what the code ships. See "Differences" and "Code only".

## 1. What the family was

* 54 frames `Profile / Own …`, `Profile / Own Media …`, `Profile / Other person …` (ids `7586:117178` to `7586:123617`, plus `7761:154201`, `7761:154285`): already Inter-only and already the code's layout (built in CH-F6 and CH-F11). They needed the pattern pass in section 2.
* 18 older `Profile — …` and `Community — Profile — …` frames (ids in the ledger): drawn in Montserrat, with a cover photo, `@handle`, follower counts and three sidebars (Trending news, Suggested, Fixtures). The code ships none of those (the page's own header comment says so). Six were rebuilt in place from the canonical frames, the rest restyled or redrawn, see section 3.
* Not in the count: `Profile Picture`, `Cover Photo`, `Edit Profile` (A12-D3); `Profile — Block Confirmation Dialog` is **included** (it is the profile's block menu state, code `BlockUserDialog`).

## 2. Pattern pass on the 54 canonical frames (script, then spot checks)

* Fonts: `Bold` to `Semi Bold` on the name, the avatar initials and the other bold texts (the page's own CSS uses 600), Inter everywhere; 0 Montserrat in these frames.
* Radius 12 to 16 on `Profile header`, `About`, `Post card` (the code's `--sn-radius-xl`).
* Buttons: `Edit Profile`, `Follow` 44 to 40 tall; `Message`, `More options` 44 to 40 x 40; `Try again` and `Load more` 32 to 40 tall and drawn the way the code draws them (`.profile-load-more`: navy 600 13px text, 2px green underline, no border). `Try again` was green text: now navy. 
* Tabs: inactive tab text navy, 500; selected tab navy, 600, with the 2px navy underline (underline width follows the text).
* Post card: top and bottom padding 20; `Post actions` row 40 tall, 12px side padding, 13px 500.
* `Post options`: 13px 500, 12px right padding (code: the text ends 12px inside the card).
* **Other person Posts and Media frames:** the post header carries a `Follow` pill (32 tall, navy 1px outline, 13px 600) and `Report` instead of `Post options`, as the code shows on someone else's posts (32 header nodes in 16 frames). Own frames keep `Post options`.

## 3. Older frames

| frame | what was done |
|---|---|
| `6747:29094`, `6747:29291`, `6747:29642`, `6747:29709` (Own Posts and Media, desktop and mobile) | archived whole (`ARCHIVED — … (superseded by 7586:…, A12-D2)`, hidden, moved to y + height + 400): the canonical frames `7586:117178`, `7586:118806`, `7586:117371`, `7586:119001` draw the same states from the code. |
| `6747:29445`, `5778:8567` (Own Saved) | no other frame draws Saved, so rebuilt in place: old `Body` archived, a copy of the Own Posts page put in, Saved tab selected. |
| `7015:59532`, `7015:58666` (Own, private profile note) | rebuilt in place from Own Posts; the line "Only people who follow you can see your profile." sits under "Member since", where the code puts it. |
| `7016:59292`, `7016:60071` ("Block in red") | rebuilt in place from Other person Posts with the menu open: 220 wide, radius 8, `elevation/menu` effect style, items "Copy Profile Link" and "Block kemi_gk", 14px 500 navy. **No red anywhere**: the code's menu has no red and no icon. The frame names still say "Block in red" (not renamed, ids kept). |
| `6707:26595`, `6706:26750` (Blocked by you) | rebuilt in place: header card without buttons, and the notice card with the 3px alert bar on the left (bound to `semantic/alert`), title, sentence and the `Unblock kemi_gk` text link, as the code draws it. The old frames had Message and Unblock buttons in the header and a green box. |
| `6655:27355`, `6655:29600` (Block dialog) | backdrop replaced with a copy of the Other person page (the old backdrop was the old 2710px page); dialog redrawn from `BlockUserDialog` and its CSS: 350 wide, radius 12, `elevation/overlay`, 22px title, 14px body and list, reason field 48 tall radius 8 with the `color/border/field` stroke, `Cancel` as the underline link, `Block` 40 tall navy. Old dialog archived. The `[COPY PENDING LEGAL REVIEW]` tag was kept (the code has none; the brief says neither add nor remove). |
| `6707:26727`, `6707:26938`, `6709:26922`, `6709:27056` (Pinned Final Entry) | rebuilt in place from Own Posts: `PINNED` label (12px 600, upper case, 4% tracking), the post card with the "Contest post" pill, a video block with a play badge, and, before the reveal, the locked note (3px navy bar, green tint, 8px radius) and three disabled 40px actions. The tag in the locked note was kept as above. |
| `7015:58750`, `7015:58577` (Private, seen by a non-follower) | already match the code; only audited. |
| `6738:30391`, `6738:30526` (Not found) | layout already matches the 404 page. Fonts: all Inter except the title, Montserrat 600. **The code's 404 page uses Montserrat for the title (800), the body, the button and the links**: not matched on purpose, see section 6. |
| `7015:58666` (moved), `6709:26922`, `6709:27056` | grew taller than their old neighbours; moved with its label `7015:58734` to a free row below the page (y 684100, x 0, 490, 980) so nothing overlaps. |

Older-name pairs resolved: the four archived Own frames above against the canonical ones. No pair of the "Bants homepage" kind exists in this family.

## 4. Ledger

| state | my code render (1280 / 390) | Figma frame id (desktop / mobile) | how checked | result |
|---|---|---|---|---|
| Own Posts — Populated | own-posts-after-1280 / -390 | 7586:117178 / 7586:117371 | opened both (desktop) | restyled |
| Own Posts — Loading | own-posts-loading-after-1280 / -390 | 7586:117475 / 7586:117641 | rule only | restyled |
| Own Posts — Empty | own-posts-empty-after-1280 / -390 | 7586:117718 / 7586:117882 | rule only | restyled |
| Own Posts — Error | own-posts-error-after-1280 / -390 | 7586:117957 / 7586:118123 | opened both (desktop) | restyled |
| Own Posts — Load more | own-posts-more-after-1280 / -390 | 7586:118200 / 7586:118395 | rule only | restyled |
| Own Posts — Load more error | own-posts-moreerror-after-1280 / -390 | 7586:118501 / 7586:118698 | rule only | restyled |
| Own Media — Populated | own-media-after-1280 / -390 | 7586:118806 / 7586:119001 | opened both (desktop) | restyled |
| Own Media — Loading | (none: media tab uses the same list; see note 3) | 7586:119107 / 7586:119273 | rule only | restyled |
| Own Media — Empty | own-media-empty-after-1280 / -390 | 7586:119350 / 7586:119514 | rule only | restyled |
| Own Media — Error | (none: media tab uses the same list; see note 3) | 7586:119589 / 7586:119755 | rule only | restyled |
| Own Media — Load more | (none: media tab uses the same list; see note 3) | 7586:119832 / 7586:120029 | rule only | restyled |
| Own Media — Load more error | (none: media tab uses the same list; see note 3) | 7586:120137 / 7586:120336 | rule only | restyled |
| Other person Posts — Populated | other-posts-after-1280 / -390 | 7586:120446 / 7586:120615 | rule only | restyled |
| Other person Posts — Loading | other-posts-loading-after-1280 / -390 | 7586:120695 / 7586:120837 | rule only | restyled |
| Other person Posts — Empty | other-posts-empty-after-1280 / -390 | 7586:120890 / 7586:121030 | rule only | restyled |
| Other person Posts — Error | other-posts-error-after-1280 / -390 | 7586:121081 / 7586:121223 | rule only | restyled |
| Other person Posts — Load more | other-posts-more-after-1280 / -390 | 7586:121276 / 7586:121447 | rule only | restyled |
| Other person Posts — Load more error | other-posts-moreerror-after-1280 / -390 | 7586:121529 / 7586:121702 | rule only | restyled |
| Other person Media — Populated | other-media-after-1280 / -390 | 7586:121786 / 7586:121957 | rule only | restyled |
| Other person Media — Loading | (none: media tab uses the same list; see note 3) | 7586:122039 / 7586:122181 | rule only | restyled |
| Other person Media — Empty | other-media-empty-after-1280 / -390 | 7586:122234 / 7586:122374 | rule only | restyled |
| Other person Media — Error | (none: media tab uses the same list; see note 3) | 7586:122425 / 7586:122567 | rule only | restyled |
| Other person Media — Load more | (none: media tab uses the same list; see note 3) | 7586:122620 / 7586:122793 | rule only | restyled |
| Other person Media — Load more error | (none: media tab uses the same list; see note 3) | 7586:122877 / 7586:123052 | rule only | restyled |
| Own — Minor, guardian contact | own-minor-after-1280 / -390 | 7586:123138 / 7586:123336 | opened both (desktop) | restyled |
| Other person — Minor, guardian contact | other-minor-after-1280 / -390 | 7586:123445 / 7586:123617 | rule only | restyled |
| Own Posts — Followers link hover / Following link focus (desktop only) | none (hover/focus: code only) | 7761:154201 / 7761:154285 | rule only | restyled (ring radius 10 to 8) |
| Own — Saved | own-saved-after-1280 / -390 | 6747:29445 / 5778:8567 | opened both (mobile); desktop rule only | rebuilt in place from the Own Posts frame, Saved tab active |
| Own — Private profile note | own-private-note-after-1280 / -390 | 7015:59532 / 7015:58666 | opened both (desktop); mobile rule only | rebuilt in place, note line added |
| Other person — Menu open (Copy Profile Link, Block) | other-menu-after-1280 / -390 | 7016:59292 / 7016:60071 | opened both | rebuilt in place; popover drawn per code |
| Other person — Blocked by you | other-blocked-after-1280 / -390 | 6707:26595 / 6706:26750 | opened both (desktop); mobile rule only | rebuilt in place |
| Other person — Private, seen by a non-follower | other-private-after-1280 / -390 | 7015:58750 / 7015:58577 | opened both (desktop, before; no change needed); mobile measured | audit only; already matches the code |
| Other person — Block dialog | other-block-dialog-after-1280 / -390 | 6655:27355 / 6655:29600 | opened both (desktop); mobile rule only | dialog redrawn per code, backdrop replaced |
| Own — Pinned Final Entry, before the reveal | none (needs contest data; CSS and PostCard read) | 6707:26727 / 6709:26922 | rule only | rebuilt in place |
| Own — Pinned Final Entry, after the reveal | none (as above) | 6707:26938 / 6709:27056 | rule only | rebuilt in place |
| Not found (blocked by the profile owner) | other-notfound-after-1280 | 6738:30391 / 6738:30526 | opened both (desktop); mobile rule only | fonts only (title kept Montserrat 600) |

Notes: (1) `own-…-1280` and `-390` exist for every state listed; the file names are `<state>-after-<width>.png`. (2) Interaction shots are "code only", not drawn. (3) The code's Media tab lists the person's posts that carry media as ordinary post cards; there is no tile grid, no play badge and no load-more button of its own, so the Media frames keep the post-card drawing and the tile styling in the brief was not applicable.

## 5. Copy fixes (code wins)

| frame | old | new |
|---|---|---|
| Other person Posts and Media frames (16) | `Post options` | `Follow` pill and `Report` |
| `7016:59292`, `7016:60071` | menu rows with red `Block …` | `Copy Profile Link`, `Block kemi_gk`, navy |
| `6707:26595`, `6706:26750` | header button `Unblock christine001`, "You blocked christine001" in a green box | text link `Unblock kemi_gk`; title `You blocked kemi_gk`; the code's sentence |
| `6655:27355`, `6655:29600` | `Block christine001?` and a bullet list typed as one text | `Block kemi_gk?`, `Blocking kemi_gk:`, the three bullets and the closing sentence as in `BlockUserDialog.tsx`; `Reason (optional)`; `Add a note for yourself` |
| `7015:59532`, `7015:58666` | no line | `Only people who follow you can see your profile.` |
| Own frames | `Edit Profile` button and tab labels | unchanged (they already read as the code does) |

## 6. Differences, Figma only, code only, not matched

**Figma only (archived, not deleted):** the sidebars (Trending news, Suggested, Fixtures), the cover photo band, `@handle` line and "5,500 Followers / 250 Following / 124 Posts" counts of the old frames (inside the 4 archived frames and the archived `Body` layers); the old Message-and-Unblock header buttons of the Blocked frames; the red Block text (and its red icon) in the menu frames. Layer ids: `6765:29345`, `5778:8568`, `5778:8572`, `5778:8575`, `7015:59620`, `7015:58667`, `7015:58671`, `7015:58674`, `7016:59383`, `7016:60072`, `7016:60076`, `7016:60079`, `7016:60144`, `6707:26706`, `6706:26751`, `6706:26755`, `6706:26758`, `6828:29312`, `6655:29589`, `6706:26841`, `6655:29669`, `6707:26838`, `6707:27049`, `6709:26923`, `6709:26927`, `6709:26930`, `6709:27057`, `6709:27061`, `6709:27064`; frames `6747:29094`, `6747:29291`, `6747:29642`, `6747:29709`. The `[COPY PENDING LEGAL REVIEW]` tags in the Block dialog and the locked note exist in Figma but not in the code: kept, for the founder to decide.

**Code only (no frame, not drawn, no prompt line asked for them):** the Followers and Following list panel (`own-followers-after-*`); Saved loading, empty, error and load-more states; Private profile with the menu open (`other-private-menu`) and private and blocked (`other-private-blocked`); the "Following" state of the Follow button; the "Profile link copied." and action-error lines; the sensitive-media cover and video states inside a post card (they belong to the Community post card). Interaction shots (hover, focus, forced, progress): code only.

**Not matched or not checked:**
* Post action icons: the code shows a heart, a speech-bubble emoji and a bookmark emoji before the labels; the Figma rows are text with a `♥` only (not changed, the emoji have no vector in the file).
* Heights: the code at the time of writing draws `Edit Profile`, `Follow` and the icon buttons 44 tall; the prompt's 40 was used. The Dev half may land on 40; if not, these frames are 4px short.
* Tab text: the prompt asks inactive tabs navy; the code draws them in the secondary colour.
* `Load more`: the prompt says navy outline; the code draws an underline text link; the code was followed.
* Off the type scale but equal to the code: the 15px post and bio text, the 40px avatar initial, the 13px post actions. The 404 title and its code use Montserrat for the body too; the frames keep Inter for the body per the standing rule.
* At 390 the code's open menu is clipped by the left screen edge (it is right-aligned to a button that sits on the left); the Figma mobile menu frame draws it fully inside the screen. Treat as a code defect to raise with Dev.
* The mobile frames `6655:29600`, `6706:26750`, `6709:26922`, `6709:27056`, `6747:29445` were not opened after the rebuild.
* No dark mode, no tablet frame exists in this family (nothing to restyle at 700 to 999).
* The premium rail check: no selected rail row exists in these frames (the profile has no left rail). Zero fixed.

## 7. Standing check and text checks

| check | before | after |
|---|---|---|
| hash of the first 2027 ids (minus `7230:71662`) | 3527024778 | 3527024778 |
| queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| top-level count | 3631 (at the first read; 3632 and then 3715 as other sessions added frames) | 3715; this pass added no top-level frame |

Audit over the 80 visible, non-archived frames in the family (54 canonical, 18 older, 8 notes and labels), visible layers only, header (`Navbar`) layers counted separately:

| measure | before (visible-only audit, after the canonical pass) | after |
|---|---|---|
| texts under 12px | 72 | 0 |
| Montserrat texts | 297 | 3 (the 404 title in the two Not found frames, one more title text in the mobile one: titles only) |
| green text fill | 8 frames carried one (the `Try again` button of the Error frames) | 0 |
| red text fill | 1 (`Block` in `7016:59292`) | 0 |
| text outside its frame | 47 | 0 |
| overlapping texts | 25 | 17: 15 are the dialog on the dimmed page, 2 are the open menu over the tab row |
| radius 10 (not a bar) | 1 (focus ring `7761:154587`) | 0 |
| radius 2 (not a bar) | 0 | 0 (141 and 145 are in the header's icons, not touched) |

The "before" column comes from the first audit that counted only visible layers (run after the canonical-frame pass); an earlier run counted hidden layers too and is not comparable.

## 8. Not done

* A Decision Log row in the Build Plan docx (the docx is not edited here); the register and status log carry the entry.
* A second look at the 46 canonical frames not opened.
