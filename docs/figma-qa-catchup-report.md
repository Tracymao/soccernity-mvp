# Figma: catch up with the QA fixes (2027-01-02)

Figma and docs only. No application code changed. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.
Source of truth: `main` at `8ec3a0a7` (pull requests #1518, #1519 and #1522; register Sections 592 to 594).

How checked: **opened** = looked at in a screenshot; **measured** = layer values read back by script; **not reached** = not done.

| Group | State | Light frames | Dark frames | Status | How checked |
|---|---|---|---|---|---|
| G1 | Report Detail, reported post (author, date, text, picture, video) | `7041:60951` | `8748:26564` | changed | opened |
| G1 | Report Detail, reported comment with its parent post | `7041:61123` | `8776:461093` (new) | changed | opened |
| G1 | Report Detail, under-18 author, files for vetted admins only | `8776:460811` | `8776:461371` | drawn | opened (dark) |
| G1 | Edit article, draft | `8776:461650` | `8776:461990` | drawn | opened |
| G1 | Edit article, published ("Save changes" only) | `8776:461820` | `8776:462160` | drawn | opened (dark) |
| G1 | Admin couldn't reach the server, "Try again" | `8776:462396` | `8776:462401` | drawn | opened (dark) |
| G1 | Articles list, "Edit" button on each row | `8327:263644`, `8328:263776`, `8593:302596`, `8593:302969`, `8593:303191`, `8593:303410`, `8593:303631` | `8748:22901`; new `8776:462406`, `8776:462637`, `8776:462820`, `8776:463051`, `8776:463279`, `8776:463509` | changed | opened (`8327:263644`, dark `8776:463279`), rest measured |
| G2 | Deactivate confirmation from a staff Edit page | `8778:463402` | `8778:463791` | drawn | opened (dark) |
| G2 | Your own Edit page, reason line in place of the button | `8628:319450` | `8778:463602` (new) | changed | opened (light), dark measured |
| G2 | Reopen match dialog, new last sentence | `7848:180712`, `7848:180890`, `8235:260358`, `8634:330421` | `8750:509735`; new `8778:1233`, `8778:1530`, `8778:1772` | changed | opened (`7848:180712`, `8778:1233`), rest measured |
| G2 | Reopen a cancelled match | `8226:262030` (text layer) | existing | already right | measured |
| G2 | Sign-in, "Please wait 15 minutes" | `8633:327769` | `8778:463991` (new) | changed | opened (dark) |
| G2 | Users list stacked on a phone | `8778:464025` | `8778:464240` | drawn | opened |
| G3 | Guardian consent list, under 16 (the example child is 14) | `5108:6629`, `5531:7626` | `8736:4906`, `8736:5039` | changed | opened |
| G3 | Guardian consent list, 16 to 17 | `8779:463407`, `8779:463546` | `8780:1341`, `8780:1474` | drawn | opened (desktop dark, phone light) |
| G3 | The same list on its other states: on hold, reinstatement, declined earlier, card check, card verified, link expired, link declined (desktop and phone) | `6748:29330`, `6748:29450`, `7588:124141`, `7588:124261`, `7588:124381`, `7588:124499`, `7588:124617`, `7588:124735`, `7701:146824`, `7701:146962`, `7701:147100`, `7701:147234`, `7701:147368`, `7701:147502`, `7701:147636`, `7701:147770` | `8780:1607`, `8780:1749`, `8780:1891`, `8780:2033`, `8780:2175`, `8780:2316`, `8780:2457`, `8780:2598`, `8780:2739`, `8780:2883`, `8780:3027`, `8780:3167`, `8780:3307`, `8780:3449`, `8780:3591`, `8780:3733` (all new) | changed | opened (`7701:146824`, dark `8780:2033`), rest measured |
| G3 | Child's approval screen, 16 to 17 | `5108:6631`, `5531:7544` | `8780:466886`, `8780:467069` (new) | changed | opened (dark phone) |
| G3 | Child's approval screen, under 16 | `8780:466049`, `8780:466232` | `8780:467163`, `8780:467346` | drawn | opened (desktop light) |
| G3 | Waiting page, under 16 | `8780:466326`, `8780:466511` | `8780:467440`, `8780:467625` | drawn | opened (phone light) |
| G3 | Refusal page, under 16 | `8780:466607`, `8780:466791` | `8780:467721`, `8780:467905` | drawn | measured |
| G3 | Waiting, refusal and "resend over the limit" pages, 16 to 17 | `5108:6630`, `5531:7461`, `5491:8241`, `5501:8453`, `8265:262102`, `8265:262288` | `8748:2942`, `8748:3236` where a dark copy exists | already right | measured |
| G3 | Community while waiting: notice where the post box would be, and the empty feed line | `8781:464310`, `8781:464627` | `8782:1362`, `8782:1684` | drawn | opened |
| G3 | Child's profile with the guardian email (a follower) | `8781:464737`, `8781:465150` | `8782:1789`, `8782:1996` | drawn | opened |
| G3 | Child's profile without the guardian email (not a follower) | `8781:464944`, `8781:465268` | `8782:2114`, `8782:2320` | drawn | measured |
| G3 | Later consent states, under 16: no request summary, box ticked, submitting, approval failed, report sending and failed, card check starting and failed, card form, verifying, declined (desktop and phone) | `8647:393005`, `8647:393139`, `8647:393273`, `8647:393407`, `8647:393545`, `8647:393679`, `8648:390261`, `8648:390397`, `8648:390535`, `8648:390669`, `8648:390805`, `8648:390939`, `8648:391075`, `8648:391214`, `8648:391357`, `8648:391496`, `8648:391637`, `8648:391776`, `8648:391919`, `8648:392058`, `8648:392205`, `8648:392344` | `8784:465226` to `8784:468233` (22 new) | changed | opened (`8647:393005`, `8648:391776`), rest measured |
| G4 | Under 16: Bants rooms without "Create a room" | `8698:405344`, `8698:405751` | `8784:502656`, `8784:503062` | changed | opened |
| G4 | Under 16: a Bants room page | `8703:408251`, `8703:408370` | existing | already right | measured |
| G4 | Under 16: Community Groups without "Create a group" | `8784:468380`, `8784:468586` | `8786:472599`, `8786:472805` | drawn | measured |
| G4 | Under 16: another person's profile without "Message" | `8784:468684`, `8784:468890` | `8786:472903`, `8786:473109` | drawn | opened (dark desktop) |
| G4 | Under 16: Messages without "New message" | `8784:469007`, `8784:469246` | `8786:473226`, `8786:473465` | drawn | opened (dark phone) |
| G4 | "Bants" replaces "Banter Rooms" on the hub and on posts | 98 frames, listed below | 98 frames, listed below (7 edited, 91 new) | changed | opened (samples), rest measured |
| G4 | Sign-up guardian step says "Continue" | `5108:6627`, `5539:7354`, `7761:150014`, `7761:150081`, `7761:150148`, `7761:150217`, `7761:150286`, `7761:150355`, `7761:150400`, `7761:150445`, `7761:150492`, `7761:150539`, `8644:390293`, `8644:390356`, `8644:390403`, `8644:390466`, `8644:390519`, `8644:390582` | `8736:3073`, `8736:3135`; new `8785:2007`, `8785:2074`, `8785:2141`, `8785:2210`, `8785:2279`, `8785:2348`, `8785:2393`, `8785:2438`, `8785:2485`, `8785:2532`, `8785:2579`, `8785:2644`, `8785:2687`, `8785:2755`, `8785:2801`, `8785:2872` | changed | opened (`5108:6627`), rest measured |
| G4 | Age step: each error under its own question | `8644:390179`, `8644:390244` | `8786:473607`, `8786:473677` | changed | opened |
| G4 | Password rule shown before typing | `407:1051`, `1625:2333`, `8644:390641`, `8644:390946`, `8644:391077`, `8644:391382` | `8736:3175`, `8736:3479`; new `8786:473725`, `8786:474033`, `8786:474161`, `8786:474468` | changed | opened (`407:1051`), rest measured |
| G4 | Optional profile country: separate from the sign-up country (every Create profile state) | `8175:1237` `8176:1316` and 48 more, listed below | `8736:4248` `8736:4523` and 48 new, listed below | changed | opened (`8175:1237`, `6956:46003`), rest measured |
| G4 | Log in, closed account | `8786:472045`, `8786:472287` | `8786:474595`, `8786:474837` | drawn | opened (desktop light) |
| G4 | Forgot password, invalid email | `8786:472351`, `8786:472564` | `8786:474901`, `8786:475114` | drawn | opened (light) |
| G4 | Schedule fixture, date already passed | `8785:473206`, `8785:473374` | `8786:476046`, `8786:476214` | drawn | opened (phone light) |
| G4 | Fixture scheduled: date with year, and the accept line | `6368:16610`, `6377:17671` | `8786:475824`, `8786:475980` | changed | opened (phone light) |
| G4 | Fixture page: date with year | `6372:17141`, `6373:17321`, `6377:17724`, `6378:17776`, `8689:400068`, `8689:400211`, `8689:400295`, `8689:400438` | `8736:28885`, `8736:29028`; new `8786:475149`, `8786:475291`, `8786:475374`, `8786:475516`, `8786:475599`, `8786:475741` | changed | opened (`6377:17724`), rest measured |
| G4 | Contest, no contest running | `8116:252542`, `8116:252576` | `8785:2921`, `8785:3061` | changed | opened (phone light) |
| G4 | Text size and Autoplay notes without the "client-side preference" sentence | `6303:15173`, `6303:15307`, `6304:15181`, `6304:15615`, `8117:252676`, `8117:252736`, `8117:252798`, `8117:252868`, `8117:252934`, `8117:253002` | `8748:16258`, `8748:16612`, `8748:17624`, `8748:17981` | changed | opened (`6303:15173`), rest measured |
| G4 | Display settings: "Display" row hidden (`ARCHIVED — Row — Display`) | `2922:5832`, `5649:8140` | `8748:15656`, `8748:16144` | changed | opened (phone light) |
| G4 | Chat header (name and default picture) and search results | `5709:8419` and the other chat frames | existing | already right (behaviour only) | opened (`5709:8419`) |
| G7 | Display density hidden (frames renamed `ARCHIVED …`) | `6304:15329`, `6303:15221` | `8748:16781`, `8748:17097` | changed | measured |
