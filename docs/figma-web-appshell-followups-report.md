# Web app shell follow-ups (Figma half): States frames, header widths, search overrides, 90-tall auth bars, Back to top over the footer, motion variables

Figma and docs only. No application code, test or colour changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log **#792**, register Section **332** (the numbers pre-assigned in the brief; `origin/main` was at #790 and Section 330 when this was written). The Dev half (`sprint-6/web-appshell-followups`) runs in parallel.

## Read this first

**The Dev half had not landed when this was drawn, and again when this was finished.** `docs/screens/web-appshell-followups/` does not exist on `origin/main`, and there is no `sprint-6/web-appshell-followups` branch on `origin`. So:

- Nothing here was compared with an A6-A screenshot. Where the brief gives a value ("the active bar is now navy", "search 342", "compact layout at 1200: search 240, gap 4") I drew the brief's value and said so on the frame or here.
- The only code screenshots I opened are the ones from the earlier shell pass in `docs/screens/web-appshell-premium/` (named in "Screenshots opened"). Those predate the follow-up, and one of them contradicts the brief: **they show the active nav bar green, and `Header.css` on `main` still sets `background-color: var(--sn-brand-green)`.** The brief says the Dev half changes it to navy. I drew navy (the brief's value) and wrote on the frame that those screenshots, taken before the change, still show green. When the A6-A screenshots land, re-check this one first.
- The brief asks for a comparison of the header 4 master with the Dev 1440 header screenshot and a "largest difference in px". **That was not possible and is not reported as a number.** No 1440 header screenshot exists on `main` (the shell folder has 1280, 1024, 820 and 390 only).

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

Fingerprint = instance id, width, height for every instance of every variant, sorted, hashed per variant with djb2-xor over `id:w:h` joined by `|`. (This is not the same hash definition as the earlier report, so the numbers differ from the previous report's; before and after below use the same one.) Taken before the first edit and again after the last. **Every count and hash is identical.** The file held 1,618 instances at the start (1,561 in the earlier pass; other sessions added 57, none by me).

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

**Beside the set, not inside it** (new frame `7866:184481` "Back to top — Over the footer", at x 114970, y 8400, 200px to the right of the last frame of the family; the set `7761:154598` was not extended, so no existing instance of it can change). Two specimens on a footer-navy ground (`brand/navy`): rest (an instance of State=Default plus a white 2px ring, 48px across) and focused (an instance of State=Focus: white ring, then navy ring). Drawn from the Dev screenshot `btt-focus-white-after-1280` (button over the navy footer). The focused specimen reads almost the same as the rest one, because a navy ring on a navy ground is invisible; that is what the code draws. The set's description line "Focus: 2px brand/green ring" was stale after the earlier pass and now says white ring then navy ring.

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
| Header — Widths 1100 to 1360 | `7866:184499` (x 15917, y 10497, 1480 x 421; 200px above the Skip link frame, the nearest free slot in the family's column; the other three sides were occupied) | **`Header.css` and the 1280 screenshot `header-signedin-unread0-after-1280`, not a Dev 1200 screenshot (none exists)**: search 240, nine 44px boxes with 4px gap from x 492, Messages and avatar at the right padding, side padding 32, gap 24. |
| Back to top — Over the footer | `7866:184481` | `btt-focus-white-after-1280` |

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
- `7831:177164` intro: "…Values follow the Dev brief; the Dev screenshots were not on main when this was drawn, so nothing here has been compared to one." → names the three screenshots opened and the navy/green caveat.
- `7831:177167`: "3px green bar" → "3px navy bar". `7831:177655`: "green bar under the icon" → "navy bar under the icon". `7831:178123`: "3px green bar" → "3px navy bar".
- `7831:178124`: "…bound to semantic/alert with a white ring. The shipped code on main still fills it brand/green; the Dev half changes it." → "…semantic/alert red, 9px, with a white 1.5px ring at the top right of the circle. The avatar shows initials (here CO) on brand/green-tint." (The code on `main` already draws the red dot with the ring: `.sn-header__avatar-dot`.)
- `7831:177858`: "Hover — no separate hover style in the shipped code, so it draws as default" → the search border hover with the colour caveat and 150ms.
- `7831:178111`: the same old text → "Hover — 1px lift, elevation 1 (shadow), 150ms".
- Avatar initials "AC" → "CO" (code string).

Frame `7840:176666`: `7840:176669` ("…which is kept because the master cannot be resized" removed) and `7840:176670` (source now names only the 1024 screenshot, which I opened; it used to say "-820" as well).

Account menu `7831:178441`, Drawer `7833:176350` and `7833:176431`, Footer `7833:176436`: as above. Strings checked against the code (`Header.tsx`): the search placeholder "Search Soccernity" and the Login label are right in every header frame touched.

## Screenshots opened and compared

All from `docs/screens/web-appshell-premium/`: `header-signedin-unread0-after-1024`, `header-signedin-unread0-after-1280`, `header-signedin-unread3-after-1280`, `header-active-composite-after-1280`, `focus-avatar-after-1280`, `header-signedin-unread0-after-390`, `menu-open-rest-after-1280`, `drawer-open-signedin-after-390`, `footer-home-after-390`, `btt-focus-white-after-1280`, `btt-focus-dark-after-390`. Compared by eye at 1x; not pixel matched. From the Figma side I viewed each edited frame after the change.

## Not matched or not checked

1. **All A6-A screenshots** (`docs/screens/web-appshell-followups/`): none existed. The active bar colour, the search width at wide widths and the compact layout at 1200 follow the brief's values only.
2. **Header 4 master vs the Dev 1440 header (largest difference in px): not measured.** No 1440 screenshot exists. For what it is worth the master draws the search at 342 from x 222 and the icon list 566 wide; the 1280 code draws 240 from x 224 and the icons from x 492. That is a difference of the A6-A decision, not a measurement.
3. **Decision 2's other values** (the breakpoint, "the roomier icon row", the gap before Messages) are not known to me: the Dev report does not exist yet. The 1100 to 1360 frame uses 1100 and 1360 as the brief names them.
4. The hover colour for the search border is the nearest variable, not the exact mix.
5. The Drawer frame still differs from the code (see "Figma only"), the Skip link frame and "Header — States and Rules — Mobile" `7831:178144` were not in this brief's list: the Mobile one still says "the Dev screenshots were not on main" and probably draws a photo avatar. I did not open its Figma frame beside `header-signedin-unread0-after-390`.
6. Copy of the 11 grown frames was not re-compared with the code (only the bar and the positions changed).
7. Tablet frames of this family (700 to 999 wide) were not searched for or restyled (the earlier report also left them). I found no tablet frame in the family while looking for the States frames; I did not run a search for one. There is no Dev screenshot at 820 that I opened (`header-signedin-unread0-after-820` exists and was not opened).
8. The Back to top focused specimen looks the same as the rest one (navy on navy); it does not show what the navy ring would do over a page.
9. Footer frames: the code's extra bottom padding (76 / 92px) is not drawn ("code only").
10. Not run: pixel diff, Dark mode, the Build Plan docx (no #792 row added; it is a binary file).
11. The branch name: the brief names `figma/web-appshell-followups`; this session's required development branch was `claude/elegant-gates-x3o0lc`, so the work is on that one.

## Ids touched

Edited in place (ids unchanged): `7831:177161`, `7840:176666`, `7831:178439`, `7833:176348`, `7833:176434`, `7761:154598` (description only), the 11 grown frames and their bars and panels listed in item 4, and the 13 Navbar instances listed in item 3. Variables: `VariableID:7865:184437`, `VariableID:7865:184438`.
