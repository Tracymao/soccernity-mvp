# Web app shell leftovers (Figma half, A8-D): mobile header, skip link, drawer, Back to top, the remaining A6-A comparisons, wide-header rules, empty instances, auth-bar copy

Figma and docs only. No application code, test or colour changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log **#801**, register Section **338** (the brief's numbers; `origin/main` was at Section 335 when this was written, so 336 and 337 are other open work). Branch: the brief names `figma/web-appshell-leftovers`; this session was required to develop on `claude/exciting-faraday-r6ohnt`, so that is the branch. The pull request is not merged.

This closes the "Not matched or not checked" list of `docs/figma-web-appshell-followups-report.md`.

## Read this first

- **The standing hash does not match, and the cause is not this pass.** It was 1857274486 at the start and is 3527024778 now. The top-level count went 3412 to 3425. Fifteen top-level ids that did not exist when the check was written are all "Settings - ..." frames from other sessions (one, `7880:201030` "Settings - legacy title banner", sits at index 136, inside the 2,027 ids the hash covers; the other 14 are at the end). I created and deleted no top-level node and reordered none. Leaving those 15 ids out still gives 269250772, not 1857274486, so the file's top level also changed in some other way I could not trace (3425 minus 15 is 3410, baseline was 3412). I could not re-establish the hash. Queue `5794:8710` is 1100 x 620, unchanged.
- **The Navbar set's per-variant hashes are identical on the nodes that existed before this pass.** Counts moved only where other sessions added Settings frames: header 4 went 741 to 748 (7 instances, all in other sessions' new Settings frames: `7880:197168`, `7879:188581`, `7880:197557`, `7880:194848`, `7880:197334`, `7879:185484`, `7879:188386`). Leaving those out, header 4 is 741 with hash 4217597697, equal to the start. The other six variants are identical in count and hash (header 7: 91 / 2088568748; header 7 mobile: 60 / 1995708769; header 4 mobile: 707 / 3869506637; header 7 mobile menu: 5 / 4139060653; header 4 initials: 7 / 2689894188; header 4 mobile initials: 7 / 797925342). No instance was detached or resized; no master of the set was edited.
- **Back to top set `7761:154598`**: Default 10 and Focus 2 are unchanged in hash. The Hover variant had no instance and now has one (the new hover specimen `7879:190248`, as the brief asked); Default shows 11 only because of the new dark-photo specimen `7880:201026` (an instance of the Default variant). Hashes of the instances that existed before are unchanged (Default 182181362).
- The Focus master is edited as asked (item 4); nothing else in the set changed.

## Standing checks

| Check | Before | After |
|---|---|---|
| Top-level count | 3412 | 3425 (+15 Settings frames from other sessions; see above) |
| Hash (drop `7230:71662`, first 2027 ids, djb2-xor) | 1857274486 | 3527024778 (not matched; cause above) |
| Queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| Navbar set `2824:4309` instances | 1,618 | 1,625 (+7 in other sessions' Settings frames; the instances that existed before are identical) |
| Texts under 12px, outside their frame, in the 10 touched frames (visible, not under `ARCHIVED`) | | none |
| Text boxes that overlap | | Skip link frame, three pairs: the focused skip link sits over the wordmark on purpose (the code draws it over the header). Footer States frame, two pairs: the 24px "f" of the Facebook glyph (inside the icon's boolean shape) against its "facebook" label, 9 x 3 box overlap only, no visible collision. Nothing else. |

## Item 1: Mobile header States frame `7831:178144`

Compared with `header-signedin-after-390.png`, `header-signedout-after-390.png`, `header-signedin-unread0-after-390.png`, `header-signedin-unread3-after-390.png` and `header-signedin-unread0-after-820.png`.

- Initials avatar: all four avatar texts now read "CO" (`I7831:178191;6959:45995`, `I7831:178235;6959:45995`, `I7831:178280;6959:45995`, `I7831:178325;6959:45995`).
- Login buttons `7831:178359`, `7831:178393`, `7831:178428`: text 15px, which is what the code sets at 820 and below (measured on the screenshot; 15 is off the type scale but it is the code's value).
- New unread specimen: caption `7879:184632`, header `7879:184634` (unread dot with the white ring, group padding right 12 so the avatar stays 4px where the code has it).
- Rules text `7879:184659` with bullets `7879:184660` to `7879:184667`: navy active bar where it applies, the red dot rules (9px, ring 1.5px, fades in 150ms), the wordmark rules (clamp 18 to 24; hidden under 360px for guests), hover and pressed (hover lift for hover devices only; pressed has none), copy.
- Intro `7831:178147` now names what was compared. Frame is 390 x 1753.

## Item 2: Skip link frame `7839:176663`

Compared with `skiplink-page-after-1280.png`, `skiplink-login-after-1280.png`, `skiplink-login-after-390.png`.

- Specimen header `7839:176781` re-laid to the code (logo x 32, search x 224, padding right 32); the 390 specimen avatar text `I7839:176930;6959:45995` now "CO"; row `7839:176793` lost its shadow (opacity 0.7); the three focus-ring frames `7839:176890`, `7839:176906`, `7839:176931` are 182 x 48 with a 178px button inside. A photo avatar (`7839:176889`) was replaced by a new initials avatar `7879:184675`; the photo is archived in `7879:184678`. Source note `7839:176668` updated. Frame is 1480 x 770.

## Item 3: Drawer States frame `7833:176348`

Compared with `drawer-open-signedin-after-390.png` and `drawer-open-signedout-after-390.png`.

- Signed in: initials circle "C", public name "christine001", no row dots, the star logo. Signed out: dots only in the logged-out drawer (6px, gap 12). Both are drawn as new detached drawers (`7879:187240` signed in, `7879:188032` signed out) because the old ones were instances of a component that cannot take these overrides; the old instances `7833:176353` and `7833:176403` are archived untouched (`7879:187191`, `7879:188006`), together with the layers replaced (`7879:187292`, `7879:188061`). All four holders are hidden. The signed-out drawer used to collapse to 15px high and was effectively invisible; it now shows.
- Intro `7833:176350`; rules bullets `7879:188062` to `7879:188065`. Frame `7833:176402` is 871 tall, the States frame 940 x 1405.

## Item 4: Back to top

- Focus master (in set `7761:154598`, variant `7761:154594`): the ring ellipse `7879:189689` now draws three bands (white, navy, white) with the size unchanged (92 wide, instance sizes identical before and after; the two Focus instances are unchanged in hash and dimensions). Compared with `backtotop-dark-focus-after-390.png`. A screenshot of one Focus instance on white was taken before and after.
- "Back to top - Over the footer" `7866:184481`: hover specimen `7879:190246` (instance `7879:190248`, brand green fill) next to rest and focused; texts `7866:184483`, `7866:184498`, `7831:176674`, `7831:176675` updated. The frame is 1096 x 388. The code puts the phone button on the left (16 / 16) and desktop on the right (24 / 24 from 821); the older note said right on phone, now corrected.

## Item 5: The rest of the A6-A screenshots

Headers 1280, 1360, 1600, 390 signed in, 1280 and 390 signed out; footers `footer-home-end` and `footer-shortpage-end` at 390 and 1280; `backtotop-white-rest` and `backtotop-dark-rest` at 1280 and 390.

- **Headers**: the detached 1440 header copies were 12px off the code even though the masters had been fixed in A6-B (logo at x 20 instead of 32, avatar right edge 1419 instead of 1407). Corrected in `7831:177279`, `7831:177490`, `7839:176781` (padding and `layoutMode`, no instance resized). Login frames `7831:177587` (x 1313, 95 wide), `7831:178104`, `7831:178109`, `7831:178114` match the signed-out screenshots.
- **Signed-out compact (under 1100)**: new specimen `7880:195473` in the Widths frame `7866:184499` (now 1480 x 593), with the note `7866:184503` updated.
- **Footers** (`7833:176434`): copies `7833:176438` (473 tall) and `7833:176556` (562 tall) rebuilt to the code: padding 48 / 20-100 / 76 (92 from 821), gap 28, social link 52, link rows 44, focus rings 2px green offset 4 (`7833:176492`, `7833:176493`, `7833:176610`, `7833:176611`), star logo mark 32 + 12 + Inter Bold 24 (`7880:197152`). Replaced layers are archived in `7880:197156` and `7880:197161`. Intro `7833:176436`, rules texts `7833:176554`, `7833:176555`.
- **Back to top over a dark ground**: no frame had one, so a specimen labelled "Over a dark photo" (`7880:201024`) is added to the "Over the footer" row. It uses a navy rectangle as the ground (no photo is placed; the code screenshot's photo is not reproduced).
- **700 to 820**: no Figma frame is drawn at 700 to 820. The code switches to the 64px header at 820 and below, and the mobile States frame `7831:178144` (390) shows that layout; `header-signedin-unread0-after-820.png` was compared with it and the structure matches (logo, Messages, avatar, no search field). The width itself is not drawn. Frame `7840:176666` (821 to 1100) covers 1024. Nothing was drawn for 700 to 820, as asked.

## Item 6: Header States frame `7831:177161` rules text

Two bullets added (`7880:201031`, `7880:201032`) and the intro `7831:177164` updated: from 1360 the search is 342 wide and the icon gap 23; below 1360 the search is 240 and the gap 4; below 1100 the search is the icon link. Text only. Frame is 1786 tall.

## Item 7: The 66 childless header instances (investigation only, nothing changed)

All 66 instances (32 header 4, 34 header 7; the list in the brief was 66) have **zero children**, are 1440 x 90, are **hidden themselves** (`visible = false`), and sit in a hidden layer chain. Their ids are in the table below by frame. Why they are empty: they are instances whose main component is the Navbar variant, but their nested layers do not resolve (nested ids do not exist), and each carries 0 to 8 stale overrides, which points to an old detached or re-swapped header layer that was hidden and left in place when the frame was archived or replaced. They do not render anywhere.

- Live frames (12): `7015:58751` in "Profile - Other User - Private, seen by a non-follower" (`7015:58750`); eleven header 7 instances in Sports Hub / Match Centre frames: `6541:22282` (Match Details `632:943`), `6541:22491` (Match Statistics `640:3737`), `6541:23118` (Lineups `667:1952`), `6541:23327` (H2H `756:11`), `6541:23536` (Standing `756:6433`), `6541:23745` (Video `760:11533`), `6541:23954` (Match Momentum `6508:21059`), `6541:24163` (Live Commentary `6508:21321`), `7490:100273`, `7490:101001`, `7490:102939` (three Match Centre frames `7490:100271`, `7490:100999`, `7490:102937`). Two of the live ones, `6217:14692` ("Inactive Account - Delete (Confirm)" `6217:14677`) and `2841:6837` ("Inactive Account" `1662:2782`), are named "ARCHIVED Web app Navbar" and are counted with the archived group below although their frame is live. The Match Centre frames are out of this brief's scope, so none was touched.
- Archived (54): 31 header 4 and 23 header 7, under frames named `ARCHIVED ...` (Leaderboard Contest and Competition tab frames, Settings, Contest Already Voted, Blog page, Profile and Messages archives, the Match Centre "before CH-F / CH-F5 / CH-F6" archives, the half-time statistics archives).
- **Recommendation**: leave the archived 54 where they are (they are inside archived frames, hidden, and removing them does not matter). For the 12 live ones, a founder decision is needed whether to delete them: they are invisible, cost nothing on screen, but they inflate the Navbar instance count by 12 and a future "no detached or empty header" audit will keep flagging them. If the answer is delete, do it in a pass of its own, after the Match Centre frames' owner agrees, and re-fingerprint the Navbar set before and after (the counts will drop by 12 on purpose).

Ids of the 66: `5542:7345 2841:5037 7527:103801 2841:5633 7537:106672 7527:103413 7527:104535 6661:29142 6655:29587 7537:106222 2922:5239 5564:7833 5564:7562 7537:106898 5802:9081 7015:58751 6217:14692 7510:106948 7002:57899 6747:28895 2841:5114 6979:48928 7527:104203 2922:5478 2922:5698 7537:106447 5932:10661 7510:106655 6671:27156 7537:105986 2841:6837 7510:105447` (header 4, 32) and `6541:23745 7489:93630 7583:116913 7489:94589 7490:102939 7448:78844 7490:101001 7448:77985 7583:116302 7583:115696 7489:93090 6541:23536 7448:86968 7490:100273 7489:91391 7489:94960 7448:88169 7448:77334 7448:87744 7448:83509 7583:117527 5932:10752 6541:23327 7489:92522 6541:22282 7489:91731 7448:87336 6541:23954 7489:94236 6541:22700 6541:22909 6541:24163 6541:23118 6541:22491` (header 7, 34).

## Item 8: Copy in the 11 frames against the code strings

Compared every visible text in `5539:7264`, `5539:7314`, `5539:7354`, `7761:150355`, `7761:150400`, `7761:150445`, `7761:150492`, `7761:150539`, `7799:171778`, `5841:9306`, `5841:9431` with `AgeGateStep.tsx`, `GuardianDetailsStep.tsx`, `guardianRelationshipOther.ts`, `ClubsPage.tsx`, `ClubFanPage.tsx`, `ClubJoinButton.tsx`. Code wins. Eyebrows read upper case in the frames because the code sets `text-transform: uppercase` (`SignupSplitScreen.css`), so those match.

Copy fixes:

| Frame | Node | Old text | New text |
|---|---|---|---|
| Clubs - Browse - Mobile `5841:9306` | `5841:9314` | Browse clubs on Soccernity and follow the ones you support — join or leave at any time. | Browse clubs on Soccernity and follow the ones you support. Join or leave at any time. |
| Club - Fan Page - Mobile `5841:9431` | `6204:14655` | View all members  → | Load more members |

Not a text fix, an archive: the tag chip `6669:27181` ("[COPY PENDING LEGAL REVIEW]", text `6669:27182`) on the mobile Age Gate `5539:7264` is archived (`7882:186680`, hidden) because the code has no tag there (Decision Log #539; the desktop chip was archived the same way in the Round D close-out). No tag was added anywhere.

Everything else matched: the Age Gate heading, subheading, hints, "Why we ask" panel and footer link; the below-minimum-age frame; the Guardian details labels, hints, "What we send them" panel, fine print and buttons; the "Other" box label, helper, and its four messages (required, 2 to 40, letters only, refused); the Clubs rows, counts and buttons; the Club Fan page title, member lines and "Club feed". The people, handles, times and posts on the Club Fan frame are sample content, not code strings.

Not compared: the live data lines the code builds at run time (age and date in the guardian subheading are the example 4 September 2011 / 14 in every frame).

## Item 9: Accepted differences, not touched

The nine nav icon centres in the header 4 master (up to 11px), the search-border hover colour (nearest variable), the 6 archived search overrides.

## Frames restyled (ids)

`7831:178144`, `7839:176663`, `7833:176348` (and `7833:176402`), `7833:176434` (copies `7833:176438`, `7833:176556`), `7866:184481`, `7866:184499`, `7831:177161`, header copies `7831:177279`, `7831:177490`, `7839:176781`, login frames `7831:177587`, `7831:178104`, `7831:178109`, `7831:178114`, `5841:9306`, `5841:9431`. Master edited: the Back to top Focus variant (`7761:154594`, ellipse `7879:189689`).

## Archived layers and frames (hidden, never deleted)

`7879:184678` (photo avatar `7839:176889`), `7879:187191`, `7879:187292`, `7879:188006`, `7879:188061` (drawer instances `7833:176353`, `7833:176403` and the layers replaced), `7880:197156`, `7880:197161` (footer layers replaced), `7882:186680` (Age Gate tag chip `6669:27181`).

## New frames and specimens (code screenshot followed)

Signed-out compact header `7880:195473` (`header-signedout-after-820.png`, `header-signedout-after-1280.png`), hover specimen `7879:190246` (`backtotop-navy-hover-after-1280.png`), dark-photo specimen `7880:201024` (`backtotop-dark-rest-after-1280.png`, `-390.png`), new drawers `7879:187240`, `7879:188032` (`drawer-open-signedin-after-390.png`, `drawer-open-signedout-after-390.png`), unread header `7879:184634` (`header-signedin-unread3-after-390.png`), new avatar `7879:184675`.

## Older-name pairs

None found in the touched frames.

## Figma only (drawn, not in code)

None added. The Login 95px width and the 15px mobile Login text are code values.

## Screenshots opened and compared (28)

`web-appshell-premium/`: `header-signedin-unread0-after-390`, `header-signedin-unread3-after-390`, `skiplink-page-after-1280`, `skiplink-login-after-390`, `skiplink-login-after-1280`, `drawer-open-signedin-after-390`, `drawer-open-signedout-after-390`, `header-signedin-unread0-after-820`, `header-signedout-after-820`, `header-signedin-unread0-after-1024`. `web-appshell-followups/`: `header-signedin-after-390`, `header-signedout-after-390`, `header-signedin-after-1440`, `header-signedin-after-1280`, `header-signedin-after-1360`, `header-signedin-after-1600`, `header-signedout-after-1280`, `footer-home-end-after-1280`, `footer-home-end-after-390`, `footer-shortpage-end-after-1280`, `footer-shortpage-end-after-390`, `backtotop-navy-hover-after-1280`, `backtotop-navy-rest-after-1280`, `backtotop-white-rest-after-1280`, `backtotop-white-rest-after-390`, `backtotop-dark-rest-after-1280`, `backtotop-dark-rest-after-390`, `backtotop-dark-focus-after-390`.

## Not matched or not checked

- **The standing hash**: 3527024778 against 1857274486, not explained to the last id (see "Read this first"). Someone with the file's version history should confirm that the 15 new Settings frames and one more change came from the other sessions.
- The header 4 master's nine nav icon centres (up to 11px), left as accepted.
- The dark-photo specimen uses a navy rectangle, not a photo.
- Frames at 700 to 820 are not drawn (said above).
- The drawer is a detached copy of the component with the code's layout, not an override of the component; if the component itself is wanted to match, that is a master edit, which this brief did not allow.
- Not checked: a real phone, hover and pressed states on a device, dark mode, Safari or Firefox rendering. The 3 Login width captions in `7831:177161` still say the older width (95 wide is what the frames show).
- The Match Centre and Profile frames holding the 12 live empty header instances were not touched.
- The Build Plan's Decision Log is a `.docx` that cannot be edited here; row **#801** is written in the register Section 338 and the status log, and still needs adding to the Build Plan's Section 9 table. No earlier entry is resolved or superseded by it, so no Status pointer was due (the A6-A and A6-B "open" notes it closes are listed in Section 338).
