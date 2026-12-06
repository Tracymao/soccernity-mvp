# Web app shell follow-ups (Figma half): States frames, header widths, search overrides, 90-tall auth bars, Back to top over the footer, motion variables

Figma and docs only. No application code, test or colour changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log **#796**, register Section **333** (the brief said #792 and Section 332; `origin/main` already had #795 and Section 332 for the Dev half A6-A when this was re-checked, so these are the next free numbers). The Dev half landed after the first version of this report; every comparison below was redone against its screenshots in `docs/screens/web-appshell-followups/`.

## Read this first

The Dev half (Decision Log #795, Section 332) landed on `main` while this was open, so the work was re-checked against its screenshots. What that changed:

- **The active bar is navy in the code now** (`Header.css`, Decision Log #795). The frames draw navy; the earlier caveat about a green bar is closed.
- **The header 4 master was measured against `header-signedin-after-1440.png`** and fixed where it was more than 4px off (side padding 20 to 32, gap logo to search 32 to 24); the numbers are in "Item 2" below. The nine nav glyphs are still up to 11px off the code's box centres and were not fixed (reason there).
- **The 1100 to 1360 frame was compared with `header-signedin-after-1200.png`**; Community is now drawn active with the navy bar and the other icons at 70% as in the screenshot.
- **The Over the footer frame was compared with `backtotop-navy-rest-after-1280.png` and `backtotop-navy-focus-after-1280.png`**; the focused specimen had a single white ring and now shows white, navy, white bands (6px) as the code does after #795's focus-ring change.
- Not compared to a screenshot: anything outside the list above; see "Not matched or not checked".

## Standing checks

| Check | Before | After |
|---|---|---|
| Hash (djb2-xor, ids without `7230:71662`, first 2027, no separator) | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3410 | 3412 (my two new frames; nothing else changed it) |
| Text under 12px, text outside its frame, overlapping text (visible layers only, nothing under an `ARCHIVED` layer) | n/a | 0 / 0 / 0 in the 18 frames I edited or created and in the 13 frames holding reset Navbar instances, except the 2 known flags below |
| Top-level overlap of new or grown frames | n/a | 0 new overlaps (one pre-existing containment, below) |

The 2 text-overlap flags are the existing "f" glyph box overlapping the "facebook" label by 3px in the Footer States frame `7833:176434` (a masked glyph, in the canonical footer copies; unchanged and not visible).

The pre-existing containment: `7799:171778` (Signup / Guardian details — relationship) already sat inside the bounding box of the `TOURNAMENT (phase 3)` section `7820:169720` (128000, 0, 4840 x 68700). Growing it by 26px (to 1389) stays inside that box and touches nothing new.

## The one risk: Navbar instances (set `2824:4309`)

Fingerprint = instance id, width, height for every instance of every variant, sorted, hashed per variant with djb2-xor over `id:w:h` joined by `|`. (This is not the same hash definition as the earlier report, so the numbers differ from the previous report's; before and after below use the same one.) Taken before the first edit, again after the last, and again around the header 4 master change in item 2 (the script threw and rolled back if any hash had moved). **Every count and hash is identical.** The file held 1,618 instances at the start (1,561 in the earlier pass; other sessions added 57, none by me).

| Variant | Before = after (count) | Hash before = after |
|---|---|---|
| `2838:3502` header 4 | 741 | 4217597697 |
| `2841:4104` header 7 | 91 | 2088568748 |
| `5386:6575` header 7 mobile | 60 | 1995708769 |
| `5386:6576` header 4 mobile | 707 | 3869506637 |
| `6793:29280` header 7 mobile menu | 5 | 4139060653 |
| `6961:45993` header 4 initials | 7 | 2689894188 |
| `6961:46102` header 4 initials mobile | 7 | 797925342 |
| Total | 1,618 | |

Instances added by me: none. Instances detached: none. I did not detach anything. The two new frames contain new instances of the **Avatar - Initials** component set (`6959:45993`, `6959:45996`) and of the Back to top variants, none of them Navbar instances. The 1200 and 1024 headers are built from clones of the existing drawn header pieces (groups and frames), not from Navbar instances.

## Item 2: the header 4 master against the Dev 1440 header, and the 1100 to 1360 frame

**Method.** Screenshot of the initials variant `6961:45993` at 1440 x 90 from Figma, and `header-signedin-after-1440.png` from the Dev half, both opened. I measured the left and right edges of every group of marks (logo, wordmark, search, nine nav glyphs, Messages, avatar) along the row. The two images draw different artwork for the nav glyphs (the code's are 20px muted icons in 44px boxes, the master's are the original 31 to 49px glyph groups), so for the glyphs I compared centres.

| Element | Before (master minus Dev, px) | After |
|---|---|---|
| Logo mark left edge | -12 | 0 |
| Wordmark | -10 / -11 | +2 / +1 |
| Search box left and right edge | -2 / -2 | +2 / +2 |
| Messages | +13 / +14 | +1 / +2 |
| Avatar | +12 / +12 | 0 / 0 |
| Nine nav glyph centres | 0 to 13 | -11 to +9.5 (not fixed) |

**Fixed in the masters** `2838:3502` (header 4) and `6961:45993` (header 4 initials): side padding 20 to 32, and the gap between logo, search and icon row (frame `2841:4420` / `6961:45994`) 32 to 24, which is what `Header.css` has. These are property changes only; no layer was added, removed or renamed. The script computed the Navbar fingerprint before and after and was written to throw (rolling back) on any difference; it did not throw: 1,618 instances, every per-variant hash identical, so no instance changed width or height and none was detached. 748 instances (741 + 7) follow the master; those that had overridden the padding or gap keep their override.

**Largest difference left in px: 11** (the Academy glyph centre; the Bants centre is 9.5 and the Community centre 5.5). **Not fixed.** The master draws nine glyph groups of different widths (31 to 49) on a 30px gap; the code draws uniform 44px boxes with a 23px gap at 1440, so the centres cannot be brought within 4px by changing the gap: the best single gap and start I could find leaves 8.7px. Getting there means wrapping each glyph in a 44px box inside the master, which adds layers and would orphan the nested overrides on the 741 instances (the fingerprint rule forbids that risk). That is a decision for the founder; it is in "Not matched".

**The 1100 to 1360 frame** `7866:184499` (frame `7866:184505`, 1200 x 90) was compared with `header-signedin-after-1200.png`: logo, search (224 to 463 in both), the boxes, Messages and avatar within 3px. Two differences found and fixed: the screenshot has Community active (full opacity, 16 x 3 navy bar) and the other icons at 70%; the frame drew all nine alike. The frame's note now says so. The glyph artwork itself differs (the frame reuses the master's art, which is larger and darker than the code's 20px icons); that is the same difference as in the 1440 master and was not changed.

## Item 3: stale overrides on the search field

Measured first, on every instance of the three desktop variants, with `instance.overrides`. **The old report's numbers (19 / 19 / 57 / 66) were mostly stale values by now**; most of those overrides carry the master's own value.

| What | Count (header 4 `2838:3502`) | State | Action |
|---|---|---|---|
| Search frame fill override | 57 | value equals the master (`brand/green-tint` 12%) | left: nothing to reset; the flag cannot be cleared per node |
| Placeholder fill override | 66 | value equals the master (`color/text/secondary`, which resolves to navy 70%; the master's stored 0.4 grey is a stale cache of the same binding) | left, same reason |
| Placeholder characters and styled segments | 19 | already read "Search Soccernity" in Inter Regular 14 | left |
| Placeholder stroke / stroke weight | 1 (`7755:148400`) | value equals the master | left |
| Icon vector stroke override | 66 | the icon is outside the reset list | left, as told |
| Search frame radius, padding right, sizing mode | **19** | real difference: width 234, right padding 77, hug sizing (the 19 "Change guardian email" frames) | **reset 13**; 6 left (below) |
| Header 7 `2841:4104`, header 4 initials `6961:45993` | 0 overrides | n/a | none |

**Reset (13)**, padding to the master's 10, sizing mode to fixed, search frame width to the master's 342; radius, stroke, fill and placeholder already matched: `7721:147976` (trial, checked by eye before and after), `7688:146099`, `7761:149424`, `7761:149102`, `7721:147662`, `7721:147820`, `7721:147186`, `7721:147506`, `7721:147346`, `7761:148781`, `7761:148941`, `7761:149263`, `7761:148621`. Each script compared the instance's own size before and after and reverts on any difference; none reverted; the full fingerprint after is identical. Each of those headers' search field is now 342 wide, so the icon row inside the header shifts right by 108px (it still ends at x 1077 of 1440, and the logo, nav icons, Messages, avatar and Login were not reset).

**Left (6)**, the same override in instances under an `ARCHIVED —` frame (the before-state backups): `7799:170101`, `7799:169881`, `7799:170321`, `7799:169661`, `7799:169233`, `7799:169447`.

**Left, no children (66)**: 32 header 4 and 34 header 7 instances (for example `5542:7345`, `2841:6837`, `6541:23745`) have no child nodes at all, so there is no search frame to reset. I did not investigate why.

How many instances reset: **13**. Left: 6 archived with a real override, 66 with no search frame, and the equal-value override flags above.

## Item 4: the 12 mobile auth top bars at 64

Result: **11 grown to 90; 1 left (a hidden duplicate).** For each Guardian-style frame: parent +26, bar 64 to 90, panel and parent +26, everything in the panel (it all sat at y 130 or lower, below the bar) +26, and the one other sibling below the bar (the COPY PENDING tag in Guardian Consent 1) +26. For the two Clubs frames (vertical auto-layout) the bar became 90 tall and the layout pushed the content; the frame grew by 26 by itself. The logo is centred at y 31 (29.2 tall) like the reference bar `7588:123517`.

| Frame (id) | Bar id | Old height | New height | Siblings / panel children moved |
|---|---|---|---|---|
| Guardian Consent — 1 Age Gate — Mobile `5539:7264` | `5539:7303` | 872 | 898 | 6 (5 in the panel, the tag) |
| Guardian Consent — 1a Age Gate — Below M… `5539:7314` | `5539:7343` | 718 | 744 | 5 |
| Guardian Consent — 2 Guardian Details Ca… `5539:7354` | `5539:7400` | 1171 | 1197 | 5 |
| Signup guardian details / Other — Box fo… `7761:150355` | `7761:150384` | 1299 | 1325 | 5 |
| Signup guardian details / Other — Box fi… `7761:150400` | `7761:150429` | 1299 | 1325 | 5 |
| Signup guardian details / Other — Box er… `7761:150445` | `7761:150474` | 1343 | 1369 | 5 |
| Signup guardian details / Other — Box er… `7761:150492` | `7761:150521` | 1343 | 1369 | 5 |
| Signup guardian details / Other — Box er… `7761:150539` | `7761:150568` | 1363 | 1389 | 5 |
| Signup / Guardian details — relationship `7799:171778` | `7799:171814` | 1363 | 1389 | 5 |
| Clubs — Browse — Mobile `5841:9306` | `5841:9307` | 938 | 964 | 1 (the Content frame, by layout) |
| Club — Fan Page — Mobile `5841:9431` | `5841:9432` | 1077 | 1103 | 1 (the Content frame, by layout) |
| Guardian Consent — 8 Consent Declined `5501:8289` | `5501:8331` (**hidden**) | 844 | 844 (unchanged) | 0 |

`5501:8331` is a hidden layer. The frame already shows a visible 90-tall bar `7588:123517` and the content under it; the hidden 64 bar is the old copy. I left it and did not grow the frame. Checked by script (every visible child inside its frame, no text clipped, bar 90, logo 29.2 at y 31, no new top-level overlap) and by eye on `5539:7264` and `5841:9306`.

**A mistake caught and fixed**: resizing the absolute-layout bars scaled the logo group by 90/64 vertically (41 tall wordmark box). I resized each logo group back to 163.7 x 29.2 and re-read the geometry; the nine absolute-layout bars now match the reference bar. (A hidden 6.7px text inside the logo art is hidden in the reference bar too and is ignored by the text rule.)

None of the bars sits inside a component or instance.

## Item 5: Back to top over the footer

**Beside the set, not inside it** (new frame `7866:184481` "Back to top — Over the footer", at x 114970, y 8400, 200px to the right of the last frame of the family; the set `7761:154598` was not extended, so no existing instance of it can change). Two specimens on a footer-navy ground (`brand/navy`): rest (an instance of State=Default plus a white 2px ring, 48px across) and focused (an instance of State=Focus plus a second white 2px ring, 56px across: white, navy, white bands, 6px in all). Compared with `backtotop-navy-rest-after-1280.png` (one white ring) and `backtotop-navy-focus-after-1280.png` (two white rings with a gap, because the navy band is invisible on navy). **The first version of the focused specimen had a single white ring and did not match the focus screenshot; it was corrected after opening it.** The hover state over the footer (green fill, navy chevron, white ring, `backtotop-navy-hover-after-1280.png`) is not drawn: the brief asked for rest and focus.

**Not changed, noted:** the Focus variant master in the set `7761:154598` still has two bands (white 2px, navy 2px at a 2px offset). The code now has a third, outer white band; it is invisible on a white page and shows only over a dark ground, which is why it is drawn on the footer frame only. Changing the master was outside this brief.

**Code only** (the footer frames do not draw it and I did not change their layout): the footer adds bottom padding, 76px on phones and 92px from 821px wide, so the last line clears the button. It is also written on the new frame.

## Item 6: Motion variables

Added to `Soccernity Motion` (`VariableCollectionId:7188:2`): `motion/fast` = 150 (`VariableID:7865:184437`) and `motion/enter` = 240 (`VariableID:7865:184438`), scopes none and descriptions in the same style as the seven existing ones. The seven existing (`duration/fast` 120, `duration/base` 200, `duration/slow` 320, `distance/sm` 4, `distance/md` 8, `distance/lg` 16, `stagger/step` 40) are unchanged and nothing was rebound.

## Item 1: the shell States frames

**"Header — States and Rules — Desktop" `7831:177161`** (size unchanged, 1440 x 1706):
- Active bar navy (`brand/navy`), both on the header copy `7831:177589` and the Active specimen `7831:177654`; the three texts that said green now say navy.
- Hover of the search field drawn: border `color/text/secondary` (navy 70%). **No variable holds the code's `--social-border-hover` (navy 80% mixed with white); `color/text/secondary` is the nearest (about 34 off in RGB against 68 for `color/border/field` or `color/text/primary`), so I used it and said so on the frame.**
- Hover of Login drawn: the button 1px up and the existing `elevation/card` effect style (0 / 1 / 3 at the ambient shadow, which is `--sn-elevation-1`).
- Avatar rows: the four photo avatars replaced by instances of **Avatar - Initials** showing "CO" (`7866:184246`, `7866:184249`, `7866:184252` with the dot, `7866:184256`); the unread dot is 9px with a 1.5px ring (the component draws 12px and 2px; changed on the instances only, not on the component). The header copy's initials "AC" are now "CO".
- The unread-dot rule rewritten (red `semantic/alert`, 9px, white 1.5px ring, initials). The intro no longer says nothing was compared to a screenshot; it names the three Dev screenshots I opened.

**"Header — Widths 821 to 1100" `7840:176666`**: the signed-in header at 1024 redrawn from `header-signedin-unread0-after-1024`: nine 44px boxes with 4px gaps (row 428 wide, from x 210), then search icon, Messages and avatar in 44px boxes (x 866 to 1006), the avatar showing "CO". The sentence "which is kept because the master cannot be resized" is gone.

**Footer `7833:176434`, Drawer `7833:176348`, Account menu `7831:178439`**: text only. The "Dev screenshots were not on main" lines are replaced by what I compared (below); the Drawer's motion line now names `motion/enter` 240 and `motion/fast` 150 and no longer says the Dev report was not available.

## New frames

| Frame | Id | Follows |
|---|---|---|
| Header — Widths 1100 to 1360 | `7866:184499` (x 15917, y 10497, 1480 x 421; 200px above the Skip link frame, the nearest free slot in the family's column; the other three sides were occupied) | `header-signedin-after-1200.png` (A6-A), checked after drawing; geometry from `Header.css` and `header-signedin-unread0-after-1280`: search 240, nine 44px boxes with 4px gap from x 492, Messages and avatar at the right padding, side padding 32, gap 24; Community active. |
| Back to top — Over the footer | `7866:184481` | `backtotop-navy-rest-after-1280.png` and `backtotop-navy-focus-after-1280.png` (A6-A) |

## Archived layers (hidden, never deleted)

- `7866:184245` "ARCHIVED — avatar photos (replaced by initials)", inside `7831:177161` at y 2106: the four photo Avatar instances `7831:178065`, `7831:178070`, `7831:178076`, `7831:178082`.
- `7866:184370` "ARCHIVED — nav and right group on master spacing", inside the 1024 header `7840:176672` at y 490: the original nav frame `7840:176898`, right group `7840:176984` and search icon link `7840:176995`, intact.

No whole frame was archived. No existing frame was deleted.

## Older-name pairs resolved

None. No older-name duplicate pair sits in this family's frames.

## Figma only (drawn, not shipped in code; not archived because outside this brief's scope)

In the Drawer States frame `7833:176348`, compared with `drawer-open-signedin-after-390`: the user block shows "AC / Adeniyi Christiana / @christine001" where the code shows an initials circle "C" and the username "christine001"; the rows carry small dot markers and the logo mark is a green dot where the code draws no row markers and the star logo. The brief limited this frame to text fixes, so I left it. The founder can decide whether to restyle it.

## Copy fixes (code wins)

Frame `7831:177161` (Header States Desktop):
- `7831:177164` intro: "…Values follow the Dev brief; the Dev screenshots were not on main when this was drawn, so nothing here has been compared to one." → names the screenshots opened (including A6-A `header-signedin-after-1440`) and says the bar is navy as in the code, older screenshots show green.
- `7831:177167`: "3px green bar" → "3px navy bar". `7831:177655`: "green bar under the icon" → "navy bar under the icon". `7831:178123`: "3px green bar" → "3px navy bar".
- `7831:178124`: "…bound to semantic/alert with a white ring. The shipped code on main still fills it brand/green; the Dev half changes it." → "…semantic/alert red, 9px, with a white 1.5px ring at the top right of the circle. The avatar shows initials (here CO) on brand/green-tint." (The code on `main` already draws the red dot with the ring: `.sn-header__avatar-dot`.)
- `7831:177858`: "Hover — no separate hover style in the shipped code, so it draws as default" → the search border hover with the colour caveat and 150ms.
- `7831:178111`: the same old text → "Hover — 1px lift, elevation 1 (shadow), 150ms".
- Avatar initials "AC" → "CO" (code string).

Frame `7840:176666`: `7840:176669` ("…which is kept because the master cannot be resized" removed) and `7840:176670` (source now names only the 1024 screenshot, which I opened; it used to say "-820" as well).

Account menu `7831:178441`, Drawer `7833:176350` and `7833:176431`, Footer `7833:176436`: as above. Strings checked against the code (`Header.tsx`): the search placeholder "Search Soccernity" and the Login label are right in every header frame touched.

## Screenshots opened and compared

A6-A (`docs/screens/web-appshell-followups/`): `header-signedin-after-1440.png` (beside the Figma master screenshot, and measured), `header-signedin-after-1200.png` (beside the Figma 1200 frame, and measured), `backtotop-navy-rest-after-1280.png`, `backtotop-navy-hover-after-1280.png`, `backtotop-navy-focus-after-1280.png`, `backtotop-navy-rest-after-390.png` and `backtotop-navy-focus-after-390.png` (3x contact sheet, 84px crops). From the earlier pass (`docs/screens/web-appshell-premium/`): `header-signedin-unread0-after-1024`, `header-signedin-unread0-after-1280`, `header-signedin-unread3-after-1280`, `header-active-composite-after-1280`, `focus-avatar-after-1280`, `header-signedin-unread0-after-390`, `menu-open-rest-after-1280`, `drawer-open-signedin-after-390`, `footer-home-after-390`, `btt-focus-white-after-1280`, `btt-focus-dark-after-390`. Compared by eye at 1x, plus the edge measurements in item 2; not a pixel diff. From the Figma side I viewed each edited frame after the change.

## Not matched or not checked

1. **A6-A screenshots not opened:** `header-signedin-after-1280`, `-1360`, `-1600`, `-390`, the signed-out headers, the footer shots (`footer-home-end-*`, `footer-shortpage-end-*`), the Back to top white and dark grounds, the Push and Privacy shots. The States frames for header, footer, drawer and account menu were checked against the earlier pass's screenshots plus the Dev report's text, not against these. The wide layout above 1360 (search 342 and the 23px icon gap) is checked only through the 1440 master measurement.
2. **Header 4 master vs the Dev 1440 header: largest difference 11px, not fixed** (the nine nav glyph centres; see item 2 for why). Logo, search, Messages and avatar are within 2px.
3. The hover colour for the search border is the nearest variable, not the exact mix.
4. The Drawer frame still differs from the code (see "Figma only"); the Skip link frame and "Header — States and Rules — Mobile" `7831:178144` were not in this brief's list: the Mobile one still says "the Dev screenshots were not on main" and probably draws a photo avatar. I did not open its Figma frame beside `header-signedin-unread0-after-390`.
5. Copy of the 11 grown frames was not re-compared with the code (only the bar and the positions changed).
6. Tablet frames of this family (700 to 999 wide) were not searched for or restyled. I found no tablet frame in the family while looking for the States frames; I did not run a search for one. `header-signedin-unread0-after-820` exists and was not opened.
7. The Back to top Focus variant master has two bands, not three (see item 5); the hover state over the footer is not drawn.
8. Footer frames: the code's extra bottom padding (76 / 92px) is not drawn ("code only").
9. Not run: pixel diff, Dark mode, the Build Plan docx (no #796 row added; it is a binary file).
10. The branch name: the brief names `figma/web-appshell-followups`; this session's required development branch was `claude/elegant-gates-x3o0lc`, so the work is on that one.

## Ids touched

Edited in place (ids unchanged): `7831:177161`, `7840:176666`, `7831:178439`, `7833:176348`, `7833:176434`, `7761:154598` (description only), the header 4 masters `2838:3502` and `6961:45993` (padding and gap), the 1200 frame's nav boxes and its note (`7866:184613`, `7866:184503`) and the Over the footer frame's focused specimen (`7866:184491`, one ring added), the 11 grown frames and their bars and panels listed in item 4, and the 13 Navbar instances listed in item 3. Variables: `VariableID:7865:184437`, `VariableID:7865:184438`.
