# Web app shell, premium pass (Figma half): header, account menu, drawer, footer, back to top, auth top bar

Figma and docs only. No application code changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log **#772**, register Section **320** (the brief said #743 and Section 310; both were already used by CH-F12, and `origin/main` was at #771 and Section 319, so the next free numbers were taken).

**Read this first.** The Dev half (`sprint-6/web-appshell-premium`) and its screenshots in `docs/screens/web-appshell-premium/` were **not on `main`** when this pass started or ended (there is no such branch on the remote and the folder does not exist). So nothing in this report was compared to a code screenshot. Every value comes from the brief and from the shell code that is on `main` today (`apps/web/src/layout/*.css`, `components/BackToTop/BackToTop.css`), which is the code *before* the Dev half. Where the two disagree the brief's value was applied and the difference is listed. Re-run the compare when the Dev half lands.

## Standing checks

| Check | Before | After |
|---|---|---|
| Hash (djb2-xor, ids without `7230:71662`, first 2027, no separator) | 1857274486 | 1857274486 |
| Queue content `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 3393 | 3399 (six new frames, nothing else) |
| Text under 12px, text outside its frame, overlapping text | n/a | 0 under 12 in 358 touched frames and 6 new frames; see "Not matched" for the 2 flags |

## The one risk: Navbar instances (set `2824:4309`)

The brief said 1,448 instances; the file held **1,561** at the start (other sessions added more). I took a fingerprint (instance id, width, height for every instance of every variant, hashed per variant) before the first edit and again after the last. **Every variant's hash and count are identical.** Each edit script re-ran the fingerprint inside itself and was set to revert on any difference; none fired.

| Variant | Master | Instances before = after | Instance sizes before = after |
|---|---|---|---|
| `2838:3502` header 4 | 1440 x 90 | 715 | 715 x 1440x90 |
| `2841:4104` header 7 | 1440 x 90 | 91 | 91 x 1440x90 |
| `5386:6576` header 4 mobile | 428 x 64 | 677 | 673 x 390x64, 3 x 428x64, 1 x 375x64 |
| `5386:6575` header 7 mobile | 428 x 64 | 60 | 56 x 390x64, 1 x 428x64, 1 x 375x64, 2 x 175x64 |
| `6793:29280` header 7 mobile menu | 428 x 64 | 4 | 4 x 390x64 |
| `6961:45993` header 4 initials | 1440 x 90 | 7 | 7 x 1440x90 |
| `6961:46102` header 4 initials mobile | 428 x 64 | 7 | 2 x 390x64, 4 x 390x90, 1 x 428x64 |

Per-variant hashes, identical before and after: 270711434, 2088568748, 317941639, 1995708769, 2346443187, 2689894188, 797925342. No instance was detached, edited or resized. **One qualification:** the new States frames contain *fresh* instances of the masters that were detached inside the new frame (so the frame can be annotated); they are not counted among the 1,561 (detached copies are frames) and no existing instance was touched.

**Instances that override what I changed (left alone, as the rule says).** Checked with `instance.overrides` over all 1,561: nothing overrides height, x or y of any node I edited. But 57 instances carry their own search-frame fill; 66 carry their own placeholder fill; 19 carry their own search-frame corner radius, padding and width; 19 carry their own placeholder characters (and so keep "Search" instead of "Search Soccernity", and keep their old font); 19 carry their own wordmark font size. Those instances will not show the new radius or placeholder. Listing them was cheap; changing them was not allowed.

## Frames restyled (in place, ids unchanged)

**Navbar masters** (set `2824:4309`):
- Search frame, in `2838:3502` (`2838:3582`), `2841:4104` (`2841:4111`), `6961:45993` (`6961:46001`): height 31 to **40**, radius 3 to **8** (bound to `radius/md`), added a 1px inside stroke bound to `color/border/field`; placeholder text style set to `Web/Body` (Inter Regular 14, was Montserrat Medium 14), colour bound to `color/text/secondary` (header 7 had it at 70% opacity). Width kept at the drawn **342** (the brief said 240; the code says 240; the masters draw 342 and the brief's own rule, "the component layout does not move", won). The 40px frame sits centred in the 90px header (frame `y` 25).
- Login button in `2841:4104` (`2631:3972`), `5386:6575` (`5387:6578`), `6793:29280` (`6793:29290`): 76 x 41 to **76 x 40**, radius 6 to **8** (bound to `radius/md`).
- Unread dot: no change needed. It is `Ellipse 98` in Avatar `Has Unread=true` (`2819:4089`, set `5685:9241`), already bound to `semantic/alert`; no variant draws it green. Its ring is **2px**, the brief says to keep a 1.5px ring and the code draws 1.5px, so the Figma ring is 0.5px heavier than the code. Not changed (the Avatar component is not on my list).
- Nav icon tiles and icons: unchanged.
- Wordmark: header 4 is **Inter Bold 24**, and the other six Navbar masters already use it. No change.

**Drawers**: `5870:10689` and `6793:29321`. Nav rows 44 to **48** (14 rows; radius 8 now bound to `radius/md`); Login and Sign up (`6793:29304`, `6793:29306`) 44 to **48**, radius 6 to **8**; the Log out row (`5870:10733`) 44 to **48**. Outer size stays 390 x 844 and the three drawer instances (`5874:10690`, `7800:171797` in an archived frame, `6794:29313`) are all still 390 x 844. Panel content ends at y 734 (signed in) and 415 (signed out), inside 844. Checked by eye: `5703:8250` and `6785:29485`.

**Account menu**: `2841:5361` and `2841:5363`. Rows 34 to **44**; the unread count pill (`2841:5376`) from radius 2 to **full** (`radius/full`) and 20 x 20; the menu itself hugs its height (146 x 176 to 146 x 228). Both had zero instances. Radius 12 already.

**Footers**: **60 live copies** restyled; **60 found live** (by the name prefix "Footer" and by the structure: navy fill, wordmark, socials, three legal links, "Report a concern"). Another 68 sit inside top-level `ARCHIVED —` frames (128 found in all); those were **not** touched, because they are the before-state backups the archive rule exists to keep. So changed = found for the live set. The restyle: wordmark Montserrat SemiBold 20 to **Inter Bold 24** (text set to hug its width, because the mobile ones were fixed at 108 and would have wrapped). The rest already matched the brief in Figma: social labels were already 12px, the legal line was already 12px, the legal links and Report a concern are drawn 40 tall with no extra hit area. Footer heights are unchanged (desktop 27 x 358, 2 x 361, 1 x 383; mobile 27 x 442, 2 x 445, 1 x 489, the same as before) and no host frame changed height. Ids: `7451:89818, 7451:89409, 5213:6816, 5543:7662, 6143:2457, 6143:2533, 6158:111, 6158:246, 6158:1748, 6158:1815, 6158:392, 6158:527, 6158:1891, 6158:1958, 6158:673, 6158:808, 6158:954, 6158:1089, 6158:1235, 6158:1370, 6158:2034, 6158:2101, 6158:2177, 6158:2244, 6158:2320, 6158:2387, 6477:20173, 6477:20416, 6477:20711, 6477:20778, 6884:32032, 6885:32023, 6885:32210, 6885:32400, 6885:32590, 6885:32760, 6886:32432, 6886:32550, 6886:32650, 6886:32753, 6886:32856, 6886:32939, 7050:63483, 7050:63579, 7050:63762, 7050:63955, 7050:64050, 7050:64145, 7141:70328, 7141:70493, 7141:70580, 7141:70658, 7490:104146, 7490:104681, 7490:105193, 7490:105700, 7490:106143, 7490:106563, 7761:154665, 7761:154992`.

**Back to top** set `7761:154598`: the Focus variant (`7761:154594`, zero instances) now draws two rings: the existing 52 x 52 ring (`7761:154597`) is **navy** 2px (was green), and a new 48 x 48 **white** 2px ring (`7831:176670`) sits against the button. Default and Hover unchanged. Frames `7761:154599`, `7761:154941`, `7761:155340`, `7761:156035` hold only Default instances and were not edited.

**Auth top bar**: the component frame `5146:6636` and **275** live copies (found by the name prefix "Top Bar", not under an `ARCHIVED` ancestor): wordmark to **Inter Bold 24**, vertically centred on the mark; none reverted by the overlap guard. Ids are listed at the end of this file.

## Wordmark: old and new

Reference: header 4 `2838:3512`, Inter Bold 24 (the code on `main` says Inter 700 **20**, see "Not matched").

| Where | Old | New | Count |
|---|---|---|---|
| Navbar masters (7) | Inter Bold 24 | unchanged | 7 |
| Footer (live) | Montserrat SemiBold 20 | Inter Bold 24 | 60 |
| Auth top bar, 1440 x 90 | Montserrat SemiBold 17.6 | Inter Bold 24 | 138 |
| Auth top bar, 390 x 90 | Montserrat SemiBold 17.6 | Inter Bold 24 | 125 |
| Auth top bar, 390 x 64 | Montserrat SemiBold 17.6 (10), Inter Semi Bold 18 (2) | Inter Bold 24 | 12 |
| Drawer masters `5870:10695`, `6793:29301` | Inter Semi Bold 18 | Inter Bold 24 | 2 |

The brief said to match the drawer to 18px if the Dev report says so; there is no Dev report, so the drawer follows the main rule (24). If the Dev drawer is 18px, set those two text nodes back to size 18. Left alone as the brief says: the Settings top bar `6360:16337` (Inter Semi Bold 18), Match Centre header `5819:8976`, the two Reserved (Native App) frames, Admin Shell, and the hidden 6.7px "Soccernity" texts inside the auth top bars (hidden, so not drawn).

## New frames (all top level, none overlap anything)

None of these follows a code screenshot (see the first section). All were drawn from the masters plus the brief's values.

| Frame | Id | Position | Size | Notes |
|---|---|---|---|---|
| Header — States and Rules — Desktop | `7831:177161` | 14277, 11118 | 1440 x 1706 | Signed-in header with Leaderboard active (3 x 16 green bar, radius 2); signed-out header; rows: nav icon default / hover / focus / active, search default / hover / focused / with text, avatar default / focus / unread / open (menu showing), Login default / hover / focus; rules text. Hover for search and Login is drawn as the default, with a caption saying the shipped code has no separate hover style. |
| Header — States and Rules — Mobile | `7831:178144` | 14001, 13105 | 390 x 1012 | Seven 390 x 64 headers: signed in at rest, focus on search, messages, avatar; signed out at rest, focus on search, menu button. |
| Account menu — States and Rules | `7831:178439` | 14591, 13105 | 960 x 648 | At rest, unread pill, hovered row (`brand/green-tint`), focused row (inset navy 2px); 12px radius, 44px rows. |
| Navigation Drawer — Mobile — States | `7833:176348` | 14591, 14153 | 940 x 1228 | Signed in with a focused row; signed out with a focused Sign up button; the slide described in text. |
| Footer — States and Rules | `7833:176434` | 15751, 13105 | 1520 x 1284 | Desktop (1440) and mobile (390) copies of the restyled footer with a legal link and a social link focused (green 2px, radius 8). |
| Back to top / Focus over a dark photo / Mobile | `7831:176671` | 113880, 19200 | 390 x 844 | The focused arrow (two-tone ring) over a dark rectangle standing in for a video poster (`brand/navy`, no new colour). |

Placement: the five States frames sit to the right of and below the Navbar set, each at least 200 from every other top-level node (scripted: zero overlaps; minimum gap 200). The Back to top frame sits in its own family row, 1,490 right of `7761:156035` because the nearer slots are occupied, also 200 clear.

## Copy fixes

| Frame | Old | New |
|---|---|---|
| Search placeholder in `2838:3516`, `2841:4114`, `6961:46004` | `Search ` | `Search Soccernity` (the code's placeholder) |

Everything else matched the code: nav labels, "Account menu" items (Profile, Notification, Settings, Groups, Log out), Login, Sign up, Log out, the four social labels (facebook, X, Tik Tok, YouTube), Terms of Service, Privacy Policy, Contact Us, Report a concern, and the footer legal sentence (compared string for string in all 60 live footers; 0 missing).

## Older-name pairs resolved

None. I did not open or archive any older-named duplicate frame; the work was on components, footers and top bars.

## Figma only (not shipped by the code; left in place, nothing deleted)

- Hidden `Message` row in both Account menu masters (`2819:4074`, `2841:5366`).
- Hidden `instagram` and `LinkedIn` social frames in every footer (60 copies each): the code renders only facebook, X, Tik Tok and YouTube because the other two have no link yet.
- Hidden `home` group in the header masters (`2838:3518` and its twins).
- Unread dot ring 2px against the code's 1.5px (above).

## Code screenshots opened and compared

**None.** `docs/screens/web-appshell-premium/` does not exist on `main`. What I did open: `apps/web/src/layout/Header.css`, `Footer.css`, `NavDrawer.css`, `AccountDropdown.css`, `AuthTopBar.css`, `AuthChrome.css`, `Header.tsx`, `Footer.tsx`, `AccountDropdown.tsx`, `navigation.ts`, and `components/BackToTop/BackToTop.css`. Those are the pre-Dev-half code.

## Not matched or not checked

1. **The skip link frame ("Skip link — States") is not drawn.** There is no skip link anywhere in `apps/web/src` on `main`, its label text is unknown and the Dev screenshots are missing; drawing it would mean inventing copy and a look. Nothing in the file draws one.
2. **"Header — Widths 821 to 1100" is not drawn.** The brief says draw it only if the Dev report says the header changed in that range; there is no Dev report, so I could not tell.
3. **No code screenshot was compared** for any frame (above). The hover state of search and Login is drawn as the default; the shipped code has none, and the Dev half may add one.
4. **Search width.** Brief and code say 240; the masters draw 342 and I kept 342. This will look different from the code until someone decides which is right.
5. **Wordmark size.** Header 4 draws 24px; the shipped code draws 20px (header and footer), Montserrat 600 in the footer, 17.5 in the auth bar, Inter 600 18 in the drawer. I followed the brief ("read header 4") so every Figma wordmark is now Inter Bold 24; the code on `main` is not.
6. **Auth top bar at 390.** The brief says the mobile flow frames draw it at 90. Of 137 live 390-wide bars, **125 are 90 tall and 12 are 64 tall** (ids below). The 12 that are 64 tall (bar id in frame): `5501:8331` in Guardian Consent 8, `5539:7303` in Guardian Consent 1, `5539:7343` in 1a, `5539:7400` in 2, `5841:9307` in Clubs — Browse — Mobile, `5841:9432` in Club — Fan Page — Mobile, `7761:150384`, `7761:150429`, `7761:150474`, `7761:150521`, `7761:150568` in the Signup guardian details "Other" frames, and `7799:171814` in Signup / Guardian details — relationship. Confirmed and reported, not resized, because resizing moves the content below them.
7. **Motion.** The brief says the drawer slide is "240 / 150ms". The `Soccernity Motion` variables in this file are 120 / 200 / 320ms. The Drawer States frame states the brief's numbers and the mismatch; which is open and which is close was not decidable without the Dev report.
8. **Archived footers.** 68 footers (and 72 wordmark texts) inside `ARCHIVED —` frames still show the old wordmark by design.
9. **Overlap flag in every footer.** The "f" glyph text inside the facebook icon has a 29px text box that overlaps the label's box by 3px (not visible; the glyph is masked). It was there before and is not new; not changed.
10. **Tablet frames (700 to 999 wide) in the family** were not searched for or restyled.
11. **The 30-page-frame before/after screenshot sample was not done.** I did not capture "before" images, so a before/after comparison was impossible. What I did instead: 24 page frames (3 each from Home, Sports Hub, Blog, Community, Leaderboard, Bants, Profile, Settings; Clubs and Admin frames carry no Navbar instance) were read numerically after the change: every desktop header instance is 1440 x 90 with a 342 x 40 search box reading "Search Soccernity", every mobile header is 390 x 64. Two header bands were opened visually (header 4 master and the Home frame's header instance). The full 1,561-instance size fingerprint above is the stronger evidence.
12. Dark mode was not drawn or checked (light only, as in the brief).
13. The header avatar rule frame `6962:45997`, the Match Centre header and the Settings top bar were not opened or changed.
14. No backups of the edited masters were cloned: every edit was a property change on an existing node and the old values are in this report. If the founder wants them reverted, the old values are: search 342 x 31 radius 3 no stroke, Login 76 x 41 radius 6, drawer rows 44 radius 8, buttons 44 radius 6, menu rows 34, pill radius 2, Focus ring green single.
15. The Build Plan docx was not edited; Decision Log #772 is recorded in Section 7 of `docs/build-register.md` only, as the last several Figma passes did.

## Extra checks

- Instance-size check before and after: counts and sizes identical (above).
- Footer copies: found 60 live, changed 60 live (68 archived left alone, listed).
- Page-frame header sample: 24 read, 2 viewed, 0 before-screenshots (above).

## Ids of the 275 restyled auth top bars

`6172:14977,6172:14988,6172:14999,6172:15021,6225:14767,7595:126565,6172:15043,6172:15087,6172:15054,6225:14778,6172:15065,7595:126532,7595:126554,7632:146265,5146:6636,5146:6649,5146:6662,5146:6675,5146:6688,7595:126543,6172:15010,6172:15076,5488:7165,5488:7207,5501:8278,5501:8331,7588:123517,7632:146281,5533:7265,5533:7337,5539:7303,5539:7343,5539:7400,5645:8024,5645:8083,5645:8142,5646:8024,5646:8045,6172:15032,6172:15098,7595:126587,5784:8819,5784:8849,5841:9241,5841:9307,5841:9366,5841:9432,7595:126598,7595:126576,6654:3,6654:31,6654:58,6654:92,6654:119,6654:147,6654:26728,6654:26756,6654:26783,6654:26817,6654:26844,6654:26872,7615:139567,7615:139649,6711:27531,6711:27591,6711:27618,6712:27525,6712:27585,6712:27612,7632:146297,7632:146313,6750:29379,6750:29430,6750:29481,6750:29532,6750:29583,6750:29634,6820:29313,6820:29347,6827:29313,6827:29344,6827:29381,6827:29412,6912:34767,6912:34796,6913:34767,6913:34797,6913:34827,6913:34861,6913:34895,6913:34929,6913:34963,6913:34986,6913:35009,6913:35032,6913:35055,6913:35082,6913:35109,6913:35130,6913:35151,6913:35174,6914:34767,6914:34795,6914:34823,6914:34851,6914:34879,6914:34903,6914:34927,6914:34951,6914:34975,6914:34997,6914:35019,6914:35041,6914:35063,6914:35085,6914:35107,6914:35141,6915:34767,6915:34803,6915:34825,6915:34850,6915:34872,6915:34894,6915:34930,6915:34952,6915:34977,6915:34999,6956:44131,6956:44156,6956:44188,6956:44220,6956:44246,6956:44272,6956:44299,6956:44325,6956:44348,6956:44383,6956:44592,6956:44791,6956:44997,6956:45203,6956:45403,6956:45603,6956:45804,6956:46004,6956:46201,6956:46410,7111:68250,7111:68292,7114:68250,7114:68292,7502:102812,7638:146284,7502:102845,7502:102863,7588:123546,7588:123571,7588:123596,7588:123611,7588:123626,7588:123642,7588:123658,7588:123674,7588:123690,7588:123706,7588:123722,7588:123737,7588:123752,7588:123775,7588:123798,7588:123822,7588:123846,7588:123870,7588:123894,7588:123911,7588:123928,7588:123948,7588:123968,7588:123985,7588:124002,7588:124021,7588:124040,7588:124057,7588:124074,7588:124091,7588:124108,7588:124125,7632:146329,7632:146345,7632:146361,7632:146378,7632:146395,7632:146412,7607:138419,7607:138447,7607:138475,7607:138503,7615:139907,7615:140170,7615:140258,7615:140271,7626:154689,7626:154717,7672:145162,7672:145199,7672:145231,7672:145268,7674:145640,7674:145665,7674:145691,7674:145716,7694:146825,7694:146875,7694:146925,7694:146976,7699:146827,7699:146895,7699:146956,7699:147025,7699:147087,7699:147156,7699:147218,7699:147284,7699:147343,7699:147412,7701:146946,7701:147084,7701:147222,7701:147356,7701:147490,7701:147624,7701:147758,7701:147892,7703:146825,7703:146848,7703:146871,7703:146887,7703:146903,7703:146925,7703:146947,7703:146961,7703:146975,7703:146997,7761:150065,7761:150132,7761:150199,7761:150268,7761:150337,7761:150384,7761:150429,7761:150474,7761:150521,7761:150568,7799:171767,7799:171814,7824:173511,7824:173572,7824:173634,7824:173707,7824:173781,7824:173846,7824:173912,7824:173928,7824:173945,7824:173962,7824:173980,7824:173997,7824:174015,7824:174032,7824:174050,7824:174070,7824:174091,7824:174108,7824:174126,7824:174143`
