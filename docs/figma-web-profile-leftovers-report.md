# Figma: profile family leftovers (A19-B)

Branch `figma/web-profile-leftovers`. Decision Log #898, register Section 439 (the brief said #895 / 435; `main` already held #895 / 435, #896 / 436, #897 / 438 and a CH-H55 Section 437, so the next free numbers are #898 and 439). File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Date 2026-12-11. Figma only: no product code changed.

**Target missed (first paragraph, as asked).** `rule only 0` and `not reached 0` were not reached. `not reached` is 0, but 2 states are `rule only`: the own profile of a minor (guardian contact line) and the own pinned entry after the reveal. Both exist in the code and have no Dev shot, so the Dev half failed (see below). 3 states are `no screenshot (not built)`. 26 states are `measured`, not `opened both`: for those I compared numbers from the code and the Dev shot, or opened only the Dev side. The 5 Own Posts and Own Media non-populated states and the other-person equivalents are the biggest group.

**A state the code has but INDEX does not show is a failure of this task (and of A19-A).** Two such states: the own minor profile (`ProfilePage.tsx` line 239 renders the guardian contact; INDEX has only the other-person minor shots) and the own pinned entry after the reveal. They are listed as failures of the Dev half, not skipped.

Counts line: `states in scope 58; opened both 27; measured 26; rule only 2; not reached 0; no screenshot (not built) 3; frames changed about 110; frames drawn 20; layers archived 28`

## 1. Standing check

| | start of run | end of run |
|---|---|---|
| Top-level hash (id `7230:71662` removed, first 2027 ids, djb2-xor) | 3527024778 | 3527024778 |
| Queue `5794:8710` | 1100 × 620 | 1100 × 620 |
| Top-level count | 4431 | 4453 |

The hash covers the first 2027 ids, so it is unchanged because every new frame was appended after them. I drew 20 frames; 4431 + 20 = 4451, so 2 of the 22 new top-level nodes were added by another session or by a clone I did not count. I did not trace them.

Text script (ignores hidden layers and anything under `ARCHIVED`), over every visible top-level frame whose name matches Profile, Muted, Cover Photo, Not found, Saved, Private, Blocked, Menu, Create Profile or Illustration (334 frames): after the fixes below, in the frames I touched there is no text under 12px, no text outside its frame, and no overlapping text, except the allowed ones: popover menus over page text (`7016:59292`, `7016:60071`, "Winger. Week" under "Copy Profile"). Seen but not mine and not touched: `5702:8317` (Community — Edit Profile — Mobile) has two 11px texts (`6806:29317`, `6697:27471`); the 404 frames `7141:*` have "f" over "facebook"; the Admin, Message and Bants frames have menu-on-page overlaps. These are outside the A19-B list.

Fixed by the script: block dialog frames `6655:27355` and `6655:29600` had a third post card below the frame (text outside); it is now archived. Own pinned mobile frames `6709:26922` and `6709:27056` had "Contest post" over "Post options"; the badge now wraps under the name as in the Dev shot. The mobile Bio value overflowed its field in `6709:26922`, `6709:27056`, `7015:58666`, `7586:123336`; it now wraps.

Premium rail check: profile frames have no rail; 0 fixes.

Dev numbers seen (1280 / 390 shots): own load-more error: last card to message about 86px, Load more about 190px below it; media drawn 640 × 360 on desktop and 292 × 164 on mobile; blocked notice 214 / 142 tall; private header 222 tall on mobile; 404 mobile column y 136 / 176 / 228 / 296 / 372; illustration pane 640 × 1456 at 1280 (cover fit of a 720 × 900 SVG, scale 1.618, x offset −262).

## 2. Ledger

Own profile (20 states)

| State | Dev shots | Figma frames | How checked | Result |
|---|---|---|---|---|
| Own Posts populated, load-more | `profile-own-posts-*` (1280 / 390) | 12 Own Posts frames `7586:117178 … 7586:120336` | opened both | Mobile card padding 16, action row; the 2-post Figma "Populated" frame has no matching Dev shot (Dev has 3 posts plus a cursor) |
| Own Posts empty, error, loading, load-more error | Dev 1280 / 390 | same frames | measured | Error line 14px; load-more error 15px centred, 63px padding; third post added |
| Own Media populated | Dev 1280 / 390 | Own Media frames | opened both | Photo 640 × 360 left (desktop), 292 × 164 fill (mobile); captions to the fixture |
| Own Media empty, error, loading, load-more, load-more error | Dev 1280 / 390 | same | measured | Text and sizes only |
| Saved populated | `profile-own-saved-populated` | `6747:29445`, `5778:8567` | opened both | Posts are ade_b with Follow and Report; mobile header fits one row |
| Saved empty | `profile-own-saved-empty` | `8132:255062`, `8132:255927` (new) | opened both | Drawn: "You haven’t saved any posts yet. Use Save on a post to keep it here." |
| Link hover, link focus | none (interaction) | `7761:154201`, `7761:154285` | measured | Focus moved to Followers with the underline; hover already matched |
| Private note | `profile-own-private-note` | `7015:59532`, `7015:58666` | opened both | Third post added |
| Minor, guardian contact | **none (INDEX gap)** | `7586:123138`, `7586:123336` | rule only | Bio wrap fixed on mobile |
| Pinned final entry, before reveal | `profile-own-pinned-final-entry` | `6707:26727`, `6707:26938`, `6709:26922`, `6709:27056` | opened both | Body text, locked note, 40 × 40 buttons, badge wraps on mobile |
| Pinned final entry, after reveal | **none (INDEX gap)** | same frames | rule only | |

Other person (23 states)

| State | Dev shots | Figma frames | How checked | Result |
|---|---|---|---|---|
| Posts populated | `profile-other-*` | `7586:120446`, `7586:120615` | opened both | ade_b posts with a Follow pill and a Report text button (A16-F note about "Post options" was wrong for sweep-3) |
| Posts empty, error, loading, load-more, load-more error | Dev | `7586:120695 … 7586:123052` | measured | Same post treatment |
| Media populated | Dev | same range | opened both | "Report this picture" link under media |
| Media empty, error, loading, load-more, load-more error | Dev | same range | measured | |
| Minor: posts populated, posts empty, media populated, media empty | `profile-other-minor-*` | `7586:123445`, `7586:123617`; new `8129:255688`, `8129:255832`, `8129:255887`, `8129:256074`, `8129:256172`, `8129:256316` | opened both | Email `parent.ade@example.com`; guardian line wraps on mobile |
| Pinned final entry | `profile-other-pinned-final-entry` | new `8131:256165`, `8131:256387` | opened both | Clones with the own pinned entry, Follow and Report |
| Menu | Dev | `7016:59292`, `7016:60071` | opened both | |
| Blocked | Dev | `6707:26595`, `6706:26750` | opened both | Notice 214 / 142 tall |
| Private | Dev | `7015:58750`, `7015:58577` | opened both | |
| Block dialog | Dev | `6655:27355`, `6655:29600` | opened both | Shipped dialog has no copy tag; Figma tag archived |
| Not found | Dev | `6738:30391`, `6738:30526` | opened both | Mobile uses the standard navbar `5386:6576`; column y exact |

Dialogs, crops, Create Profile, Muted accounts (15 states)

| State | Dev shots | Figma frames | How checked | Result |
|---|---|---|---|---|
| Cover crop | `cover-crop-dialog` | `6812:29354`, `6812:29396` | opened both | Radius 12, zoom 1.0x, disabled minus square, preview radius 12; stand-in picture stays green (the Dev picture is a test stripe) |
| Cover image too small | `cover-crop-image-too-small` | `6826:29317`, `6826:29358` | measured | Radius 12; Dev opened, Figma not screenshotted |
| Edit Profile deactivate saving | `edit-profile-deactivate-saving` | `7763:158974`; new mobile `8134:453` | opened both | 640 wide, panel input unstyled as in code, button right-aligned, no spinner, "Deactivating…" |
| Edit Profile delete saving | `edit-profile-delete-saving` | `7763:159054`; new mobile `8134:482` | measured | Same panel; "Submitting…" from the code |
| Profile picture crop | none | none in scope | no screenshot (not built) | INDEX reason |
| Username Review 06 Reinstated | none | `6956:45602`, `6956:44271` | no screenshot (not built) | Kept, listed under Figma only |
| Create Profile flagged, mobile | `create-profile-flagged` | `6672:29235` | opened both | The review card archived; fixture SO / Sam / sam_okafor / Nigeria; height matches |
| Create Profile images chosen, mobile | `create-profile-images-chosen` | `7615:140169` | opened both | Fixture and page height |
| Create Profile illustration pane | `create-profile-illustration-pane` (1280 only) | `6956:44590` | opened both | 640 × 1456, artwork scaled 1.618, x −262 (shipped cover fit). Difference left: the net and crowd tints in the shipped SVG render lighter than in the frame |
| Muted accounts all off | `muted-accounts-all-off` | `6990:55319`, `6990:55997` | opened both | Shipped toggle variants; frame cut to 900 / 844 |
| Muted accounts error | `muted-accounts-error` | new `8134:3883`, `8134:4283` | opened both | Alert bar, text, Try again |
| Muted accounts all on, some on, loading | Dev | new `8134:3321`, `8134:3507`, `8134:3693` and mobile `8134:4075`, `8134:4143`, `8134:4211` | measured | Panel heights are close, not exact (error panel 216 vs about 233 in Dev) |
| Muted accounts empty | none | none | no screenshot (not built) | INDEX reason |

Interaction shots (`focus-`, `hover-`, `forced-`, `progress-`) in these families are listed by name as code only and are not drawn. Skipped as the brief said: the two Notification Centre Username Review outcome frames `6956:46618` and `6956:47034` (A19-D). Tablet frames (700 to 999 wide): none exist in these families.

## 3. What changed

Restyled in place (ids kept): the 24 Own Posts and Own Media frames; `7761:154285`; `6707:26727`, `6707:26938`, `6709:26922`, `6709:27056`; `7586:120446 … 7586:123052`, `7586:123445`, `7586:123617`; `7016:59292`, `7016:60071`; `6655:27355`, `6655:29600`; `6706:26750`, `6707:26595`; `7015:58577`, `7015:59532`, `7015:58666`; `6738:30391`, `6738:30526`; `6747:29445`, `5778:8567`; `6812:29354`, `6812:29396`, `6826:29317`, `6826:29358`; `7763:158974`, `7763:159054`; `6672:29235`, `7615:140169`; `6956:44590`; `6990:55319`, `6990:55997`.

Drawn (20): `8132:255062`, `8132:255927` (Saved empty); `8129:255688`, `8129:255832`, `8129:255887`, `8129:256074`, `8129:256172`, `8129:256316` (other-person minor, from the Dev minor shots); `8131:256165`, `8131:256387` (other-person pinned, from `profile-other-pinned-final-entry`); `8134:453`, `8134:482` (saving, mobile, from the 390 shots); Muted accounts `8134:3321`, `8134:3507`, `8134:3693`, `8134:3883`, `8134:4075`, `8134:4143`, `8134:4211`, `8134:4283`.

Archived (hidden in place, names start `ARCHIVED A19-B` or `ARCHIVED A16-F`, none deleted): own pinned video posters `8131:255401`, `8131:255418`, `8131:255434`, `8131:255451` and copy tags `8131:255402`, `8131:255435`; block dialog Copy Tag in `6655:27355` and `6655:29600`; empty blocked `Actions` `7974:207799`, `7974:207711`; 404 mobile `App Bar — Profile` in `6738:30526`; Post options in the 4 Saved post cards; Username review card `7615:139582`; deactivate and delete spinners; Muted rows in the loading and error frames (4); Saved posts in the 2 Saved empty frames; the third post card in each block dialog (`8129:256565`, `8129:256602`). One slip: while fixing the pinned mobile header I restructured a hidden author inside `6709:26922` and `6709:27056` (`6709:26991`); it is archived content and nothing renders it.

Older-name pairs resolved: the A16-F `Post options` pill is now `Follow` with a `Report button` (the archived A16-F `Report` text was restored); the focus frame is renamed `…Followers link focus / Desktop`.

**Figma only** (in a frame, not in the shipped page): the Own Media video post (second card, renamed `Photo`, now an image post; the code draws it as a picture with the A19-A fixtures); Username Review 06 Reinstated `6956:45602`, `6956:44271` (no shot); the Profile Picture crop states (not built); the Username review card in `6672:29235` (archived).

Copy fixes (frame, old, new): Own Media captions `Goal from the weekend.`, `Warm-up routine.`; other-person captions `Corner routine on camera.`, `Sprint test, 40m.`; own pinned body `My final entry: first touch, turn, strike.`; Create Profile flagged bio `An example bio the check will flag.`, club `An example club the check will flag.`; Create Profile DOB `02 / 04 / 1998` and name `Sam`; Saved posts `Cone drill ladder, ten minutes.`, `Pre-match stretch routine.`; saving buttons `Deactivating…`, `Submitting…`; other minor email `parent.ade@example.com`; 6655 post fixture K / 2h / 4 likes to A / 1 Dec / 3 likes.

Code screenshots opened (Dev folder `docs/screens/web-states-sweep-3/`): profile-own-saved-populated and -empty, profile-own-private-note, profile-own-pinned-final-entry (390 crop), profile-other-pinned-final-entry, profile-other-minor (shots), cover-crop-dialog and -image-too-small, edit-profile-deactivate-saving (1280 and a 390 crop), create-profile-flagged, create-profile-images-chosen, create-profile-illustration-pane, muted-accounts-some-on, -all-on, -loading, -error. Earlier in this task: the own posts and media, other-person, blocked, private, block dialog and not found shots.

## 4. Not matched or not checked

- The 2 `rule only` states above (no Dev shot).
- 26 `measured` states were not both opened.
- Navbar avatar: a photo in Figma, initials in the code (A13-A, still open). Post actions use emoji text in Figma and SVG icons in the code.
- Block dialog: the old frame had a legal-review tag the shipped dialog does not have. I archived it; the founder should confirm no tag is wanted.
- Create Profile illustration: net and crowd tints differ from the shipped SVG (see ledger).
- Edit Profile confirm panel input is an unstyled browser input in the code (black 1px border); I drew it that way. That looks like a code gap, not a design choice.
- Muted accounts panel heights are approximate; mobile Muted frames were not compared to the 390 shots one by one.
- Cover crop stand-in picture is a plain green panel, not the Dev stripe fixture.
- Tablet frames: none found in these families.
- The 22 new top-level nodes versus 20 drawn (see standing check).
