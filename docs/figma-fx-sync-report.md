# Figma follows FX19, FX20 and FX21 (2026-12-31)

Figma and docs only. No code changed. Register Section 584, Decision Log #1056.

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. FX21 (pull request #1506) was already merged, so all wording and the table were read from `main`.

## Checks

| | Before | After |
|---|---|---|
| Top-level nodes on the page | 8721 | 8731 (5 new frames and 5 labels) |
| Standing hash (first 2027 top-level ids, without `7230:71662`) | 3527024778 | 3527024778 |

- Text search over the whole page, light and dark, visible layers only: none of the old sentences is left, apart from the two below.
- No row that says "Waiting for ... to accept" is still tagged SCHEDULED (6 rows checked).
- No grown or new frame overlaps another top-level item. No text under 12px in the new frames.

Left on purpose:

- `8510:293476` shows `04/01/2027`. It is a tournament start date field (frame `8510:293432`), not the date of birth screen.
- `6992:54625` (frame `6992:54614`) is a designer's notes block that quotes "Your guardian will be told ...". It is not a screen.
- Hidden and archived layers, including the `[COPY PENDING LEGAL REVIEW]` ones, are unchanged.

## Part A: pending date of birth corrections table

Header and rows redrawn to the seven columns of `users.css`: User, Age group (144px), Asked by, Asked (84px), Closes (84px), Reason, Action (172px), gap 12px. Header row 40px, body rows 61px with the divider. Body text went from 13px to 14px, as in the CSS. Approve and Decline are side by side. Age group is on one line.

- The second line in each row was emptied and hidden, not deleted.
- At 84px the Closes date wraps to two lines, as it does in a browser render of the real CSS.
- The cut-off reason samples were made longer so the ellipsis falls where the wider column ends.
- The Empty, Loading and Load error frames show a header only; it was redrawn there too.
- The dark approve dialog frame `8750:503595` also draws the table, so it was redrawn.

Callout: "a different child-safety-vetted superadmin" is now "a different child-safety-vetted admin or superadmin".

| Frame | Callout | Table |
|---|---|---|
| `8625:318303` | `8625:318511` | `8625:318512` |
| `8626:317462` | `8626:317472` | `8626:317473` |
| `8626:317685` | `8626:317695` | `8626:317696` |
| `8626:317908` | `8626:317918` | `8626:317919` |
| `8626:318131` (Empty) | `8626:318141` | `8626:318142` |
| `8626:318352` (Load error) | `8626:318362` | `8626:318363` |
| `8626:318577` | `8626:318587` | `8626:318588` |
| `8626:318798` | `8626:318808` | `8626:318809` |
| `8626:319019` | `8626:319029` | `8626:319030` |
| `8626:319246` (Loading) | `8626:319256` | `8626:319257` |
| `8626:319467` | `8626:319477` | `8626:319478` |
| `8670:365880` | `8670:365890` | `8670:365891` |
| `8748:25015` (dark) | `8748:25025` | `8748:25026` |
| `8750:503595` (dark) | `8750:503605` | `8750:503606` |

`8626:319690` (Vetting needed) has no table or callout and is unchanged.

## Part B: Correct date of birth

| Layer (frame) | Before | After |
|---|---|---|
| `8625:318299` (`8625:318108`) | "... A different child-safety-vetted superadmin has to approve it. The request closes on 04/01/2027 if nobody does. ..." | "... A different child-safety-vetted admin or superadmin has to approve it. The request closes on 04 Jan 2027 if nobody does. ..." |
| `8625:315798` (`6649:25463`), `8625:315799` (`6649:25952`), `8625:316624` (`8625:316568`), `8750:503389` (`8750:503333`) | "A different child-safety-vetted superadmin has to approve it." | "A different child-safety-vetted admin or superadmin has to approve it." |
| `7424:70149` (`6752:29980`), `7424:70208` (`6752:30141`), `8625:317895` (`8625:317862`) | "This correction makes the account a minor and no guardian is on file. ..." | "After this correction the account is under 18 and no guardian is on file. ..." |

New frame: `8762:460425`, "Admin — User — Correct Date of Birth — Under 16 to Under 18, no guardian on file — Guardian Details (FX)", label `8762:460665`. Current date of birth 04 Sep 2012, new date 04/09/2010. The form shows the current date of birth, not the current age group. A hidden archived layer that came with the copy was removed from the new frame only.

## Part C: guardian wording in moderation (89 layers)

### Item 5, suspend dialog: 18 layers (15 light, 3 dark)

Before: "If they are under 18, their guardian is told once."
After: "If they are under 18, their guardian is told once, if the guardian has approved the account and guardian notices are on."

Layers (frame): `7356:70217` (`7042:61845`), `7417:71694` (`7045:63231`), `7417:71837` (`7045:63341`), `7417:71978` (`7045:63452`), `8398:269922` (`8398:269784`), `8400:270048` (`8400:269910`), `8400:270359` (`8400:270221`), `8400:270673` (`8400:270535`), `8400:270987` (`8400:270849`), `8638:346047` (`8638:345892`), `8638:346335` (`8638:346180`), `8638:346621` (`8638:346466`), `8638:346907` (`8638:346752`), `8642:357114` (`8642:356915`), `8642:357501` (`8642:357302`); dark `8750:509378` (`8750:509223`), `8750:515003` (`8750:514805`), `8750:515912` (`8750:515774`). Dialogs grew 16 to 22px.

### Item 6a, confirm remove, warn and deactivate: 3 layers

Before: "... their guardian is emailed if they are under 18 and guardian notices are on"
After: "... their guardian is emailed if they are under 18, the guardian has approved the account and guardian notices are on"

Layers: `8718:429237` (`8718:428963`), `8718:429517` (`8718:429243`), `8718:430071` (`8718:429803`). Frame `8718:429803` grew 20px.

### Item 6b, confirm uphold or overturn: 3 layers (2 light, 1 dark)

Before: "(their guardian is emailed too if they are under 18 and guardian notices are on)"
After: "(their guardian is emailed too if they are under 18, the guardian has approved the account and guardian notices are on)"

Layers: `8670:365753` (`8670:365630`), `8670:365878` (`8670:365755`), dark `8750:502733` (`8750:502618`).

### Item 7, appeals tab note: 4 layers

Before: "If they are under 18, their guardian is emailed too, unless guardian notices are switched off for the account."
After: "If they are under 18 and their guardian has approved the account, the guardian is emailed too, unless guardian notices are switched off for the account."

Layers: `8554:294684` (`8554:294576`), `8638:334078` (`8638:333970`), `8638:334325` (`8638:334217`), `8638:334570` (`8638:334462`). Items below each note moved down 20px.

### Item 8, reports note and "who is told" paragraph: 61 layers (55 light, 6 dark)

Before: "If they are under 18, their guardian is emailed about every decision except a dismissal, unless guardian notices are switched off for the account."
After: "If they are under 18 and their guardian has approved the account, the guardian is emailed about every decision except a dismissal, unless guardian notices are switched off for the account."

Layers: `I7285:70296;6671:27487`; `8558:294535`, `294540`, `294545`, `294550`, `294555`, `294560`; `I7286:70318;6671:27487`; `8558:294565`, `294570`, `294575`, `294580`, `294585`, `294590`, `294529`, `294595`, `294600`, `294605`, `294610`, `294615`, `294620`, `294625`, `294630`; `I8638:334819;6671:27487`, `I8638:335079;6671:27487`, `I8638:335337;6671:27487`, `I8638:335593;6671:27487`, `I8638:335851;6671:27487`; `8638:338966`, `339229`, `339493`, `339756`, `340019`, `340279`, `340541`, `340802`, `341098`, `341361`, `341624`, `341884`, `342137`, `342660`, `342931`, `344200`, `344501`, `344803`, `345109`, `346021`, `346309`, `346595`, `346881`; `8718:429084`, `429364`, `429644`, `429917`; dark `I8748:26268;6671:27487`, `8748:26682`, `8750:508353`, `508678`, `509009`, `509352`.

Frames grown 20px (frame, admin shell and backdrop): `7041:61631`, `7041:61798`, `7041:61965`, `8638:342030`, `8718:429803`. In the queue frames (`5794:8635`, `6947:40930`, `8638:334705`, `334965`, `335223`, `335479`, `335737`, `8748:26154`) the note grew inside the frame.

## Part D: web

### Item 9, password boxes: 15 boxes

The visible boxes (layer "Input", 22px high) are now "Input — Enter your password to confirm": 52px, padding 0 16px, radius 8, 1px inactive border, page background, 15px text, full width. Each panel and frame grew 30px. The 45px boxes in the same frames are hidden older layers and are unchanged. No dark Edit Profile frame has this box.

Layers (frame): `7763:158813` (`7127:70375`), `7763:158845` (`7127:70414`), `7763:158865` (`7127:70453`), `8662:358843` (`8662:358801`), `8662:358932` (`8662:358884`), `8662:359012` (`8662:358967`), `8662:359075` (`8662:359030`), `8662:359135` (`8662:359093`), `8662:359194` (`8662:359152`), `8662:359259` (`8662:359211`), `8662:359319` (`8662:359271`), `8662:359379` (`8662:359331`), `8662:359438` (`8662:359390`), `7763:159041` (`7763:158974`), `7763:159127` (`7763:159054`).

### Item 10, AWAITING REPLY: 6 team page rows and 6 fixture cards

"SCHEDULED" is now "AWAITING REPLY".

- Team page layers (frame): `8285:263303` (`8285:263052`), `8285:263469` (`8285:263306`), `8688:397959` (`8688:397514`), `8688:398072` (`8688:397760`), `8688:401044` (`8688:400858`), `8688:401403` (`8688:401214`).
- Phone rows `8285:263460`, `8688:398064`, `8688:401394`: the row wraps and the team name has its own line. `8285:263306` went from 1021.5 to 962.5px high; `8688:397760` and `8688:401214` from 2378 to 2333px.
- Fixture card pills (frame): `8276:261584` (`8276:261571`), `8276:261845` (`8277:261832`), `8276:262255` (`8277:262214`), `8276:262341` (`8277:262300`), `8689:399679` (`8689:399666`), `8689:399822` (`8689:399808`).
- The dark team frames have no "Waiting for" row and are unchanged.

### Item 11, Bants

**Inactive rooms.** `7002:56242` and `6999:55292` had no visible Add button already. The rooms lists did have a fault: "Champions League Last 16" and "Grassroots Sunday League Talk" are drawn inactive with a Join button. 107 such buttons are now hidden (not deleted) in 55 frames. Creator frames with "In My Bants" and rows with "Leave" are unchanged. Phone list frames that size to their content became 104px shorter.

Frames: `2256:6802`, `2459:7671`, `2459:10083`, `2256:8925`, `2355:2137`, `2448:2179` (1 row), `5650:8074`, `5650:8221` (1 row), `5650:8314` (1 row), `5651:8166`, `5651:8207`, `8124:253205`, `8124:255599`, `8124:257993`, `8124:258431`, `8161:256919`, `8161:259306`, `8161:261696`, `8161:264086`, `8161:264517`, `8161:264951`, `8698:409600`, `8698:412007`, `8698:412458`, `8698:414869`, `8698:415324`, `8698:417731`, `8698:418182`, `8698:420589`, `8698:421040`, `8698:423449`, `8698:423901`, `8698:426310`, `8698:429513`, `8698:432178`, `8698:434859`, `8698:435312`, `8698:437998`, `8698:438456`, `8698:441141`, `8698:441598`, `8698:444280`, `8698:444734`, `8698:447416`, `8698:447870`, `8698:450556`, `8698:451014`, `8698:453695`, `8703:414577`, `8703:417260`, `8703:417715`, `8703:420398`; dark `8736:16756`, `8736:19162`, `8750:496317`. Two rows each unless noted.

**Four new frames**, with the server's sentence in 12px navy where the button was:

| Frame | Name | Label |
|---|---|---|
| `8765:460553` | Web — Bants — Room, join refused, room no longer active — Desktop (FX) | `8765:460702` |
| `8765:460814` | Web — Bants — Room, join refused, room no longer active — Mobile (FX) | `8765:460958` |
| `8765:460981` | Web — Bants — Rooms, join refused, room no longer active — Desktop (FX) | `8765:463280` |
| `8765:463391` | Web — Bants — Rooms, join refused, room no longer active — Mobile (FX) | `8765:463822` |

The refused card in the two list frames is "NPFL Matchday Banter", shown with the inactive dot and no Join button.

### Item 12, Change email

"Your guardian will be told about this change." is now "Your guardian may be told about this change."

Layers (frame): `7762:174187` (`6990:51182`), `7762:174208` (`6990:51948`), `7880:194868` (`7880:194848`), `7925:190788` (`7925:190753`).

## Screenshots looked at

`8625:318303`, `8626:319019`, `8748:25015`, `8750:503595`, `8625:318108`, `6752:29980`, `8762:460425`, `8638:345892`, `8718:428963`, `8554:294576`, `5794:8635`, `7127:70375`, `8662:358801`, the phone row in `8688:397760`, the desktop row in `8285:263286`, the fixture card `8277:262214`, `7002:56242`, `6999:55292`, `8698:423901`, `8698:426310` and the four new Bants frames. Each table request reads across one row with the age group on one line. No clipped or overlapping text was seen.
