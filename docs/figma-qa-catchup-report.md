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
| G3 | "Resend over the limit" page, under 16 (desktop and phone) | `8792:474368`, `8792:474554` | `8792:474651`, `8792:474837` | drawn | opened |
| G3 | Status row on the primitives reference sheet (`7578:115694`), now "You can start a chat with other members." | `7632:146497` | none (the sheet has no dark copy) | changed | opened |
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
| G5 | Account-deactivated email | `8790:474665` | `8790:474704` | drawn | opened |
| G6 | Privacy Policy, three guardian-contact sentences | `6114:14222`, `6114:14352`, `6114:14471`, `6114:14601`, `6116:14627`, `6116:14685`, `6116:14734`, `6116:14792` | `8748:19494`, `8748:20266`, `8748:20928` (the frames that have a dark copy) | changed | opened (two passages), rest measured |
| G6 | Terms sticky banner and dark Terms, guardian-contact sentence | `8670:390513`, `8670:390661` | `8748:19969` | changed | measured |
| G7 | Display density hidden (frames renamed `ARCHIVED …`) | `6304:15329`, `6303:15221` | `8748:16781`, `8748:17097` | changed | measured |

## Counts, before and after

Page `0:1`, checked with a top-level id hash and a layer count per range. `findAll` skips layers inside hidden components, as it did for the "before" count.

| | Before | After | Difference |
|---|---|---|---|
| Top-level nodes | 8,733 | 8,768 | +35 new light frames, all appended. The original 8,733 keep the same ids in the same order. |
| Frames in the DARK MODE section (`8727:430028`) | 447 | 705 | +258 dark copies |
| `ARCHIVED — Dark mode samples` section (`8722:429616`), layers | 1,112 | 1,112 | none |
| Other sections | | | no change |

Layer counts of the 8,733 original top-level nodes (top-level index ranges):

| Range | Difference | Why |
|---|---|---|
| 0–299 | +16 | password rule, country hint, consent rows |
| 300–899 | −134 | +18 (confirmation lines, country hint, consent rows); −152 is the two hidden density frames, whose component layers are no longer counted (shown again for a moment, they hold exactly those 152) |
| 900–1499 | +20 | country hint |
| 1700–2099 | +35 | new fields on the two report frames |
| 2100–2499 | +36 | consent rows |
| 2500–2899 | +50 | country hint, consent rows |
| 4425–4908 | +32 | country hint, "Edit" buttons |
| 4909–5564 | +37 | "Edit" buttons, deactivate reason line |
| 5565–6598 | +154 | consent rows, country hint, age errors, password rule |
| all other ranges | 0 | text or visibility changes only |
| The 447 earlier dark frames | −105 | +47 (the same kinds of addition); −152 is the two hidden density dark frames |

No layer or frame that existed before this pass was deleted. Removed again during the pass, all made by this pass: two lines first added to a hidden layer of the fixture confirmation frames, and ten dark copies of contest frames whose wording sits only on archived layers (their text was put back).

Existing light frames changed: **268**. New light frames: **35**. Dark copies new: **258** (plus edits to earlier dark copies).

Checked on the 35 new light and 258 new dark frames (the last two of each by eye): no text under 12px, no text outside its frame, no frame overlapping another. Text layers overlap only where a dialog or filter panel sits over the page, as in the frames they were copied from.

## Code points to look at

None found. No application code was changed.

## Not done

- Several frames were checked by reading layer values only; the table says which.

## Frame pairs for the bulk changes (light → dark)

### "Bants" wording (98)

`2256:6802` → `8736:16756` · `2355:2137` → `8750:496317` · `2256:11081` → `8736:11736` · `5650:8074` → `8736:19162` · `5651:8253` → `8736:14051` · `6999:54768` → `8736:19821` · `7736:148181` → `8736:19612` · `2459:5234` → `8784:469388` · `2459:7671` → `8784:471811` · `2459:10083` → `8784:474369` · `2459:12447` → `8784:476927` · `2256:8925` → `8784:479382` · `2448:2179` → `8784:482092` · `5650:8161` → `8784:484612` · `5650:8221` → `8784:484985` · `5650:8314` → `8784:485396` · `5651:8166` → `8784:485789` · `5651:8207` → `8784:486241` · `5803:8917` → `8784:486782` · `5980:10881` → `8784:487115` · `6999:55292` → `8784:487510` · `7002:56242` → `8784:487674` · `7761:163326` → `8784:487932` · `7761:165617` → `8790:1233` · `8124:253205` → `8784:488338` · `8124:255599` → `8784:490743` · `8124:257993` → `8784:493142` · `8124:258431` → `8784:493591` · `8161:256919` → `8784:494034` · `8161:259306` → `8784:496437` · `8161:261696` → `8784:498831` · `8161:264086` → `8784:501223` · `8161:264517` → `8784:501670` · `8161:264951` → `8784:502108` · `8651:351312` → `8784:502544` · `8651:351483` → `8784:502599` · `8698:405344` → `8784:502656` · `8698:405751` → `8784:503062` · `8698:406069` → `8784:503379` · `8698:406479` → `8784:503788` · `8698:406800` → `8784:504108` · `8698:409225` → `8784:506532` · `8698:409600` → `8784:506906` · `8698:412007` → `8784:509312` · `8698:412458` → `8784:509762` · `8698:414869` → `8784:512172` · `8698:415324` → `8784:512626` · `8698:417731` → `8784:515032` · `8698:418182` → `8784:515482` · `8698:420589` → `8784:517888` · `8698:421040` → `8784:518338` · `8698:423449` → `8784:520746` · `8698:423901` → `8784:521197` · `8698:426310` → `8784:523605` · `8698:426783` → `8784:524056` · `8698:429513` → `8784:526577` · `8698:432178` → `8784:529139` · `8698:434859` → `8784:531819` · `8698:435312` → `8784:532271` · `8698:437998` → `8784:534956` · `8698:438456` → `8784:535413` · `8698:441141` → `8784:538097` · `8698:441598` → `8784:538553` · `8698:444280` → `8784:541234` · `8698:444734` → `8784:541687` · `8698:447416` → `8784:544368` · `8698:447870` → `8784:544821` · `8698:450556` → `8784:547506` · `8698:451014` → `8784:547963` · `8698:453695` → `8784:550643` · `8703:408400` → `8784:551095` · `8703:408614` → `8784:551304` · `8703:408778` → `8784:551463` · `8703:408988` → `8784:551672` · `8703:409148` → `8784:551831` · `8703:409358` → `8784:552040` · `8703:409518` → `8784:552199` · `8703:409729` → `8784:552409` · `8703:409890` → `8784:552569` · `8703:410101` → `8784:552779` · `8703:410640` → `8784:552939` · `8703:410852` → `8784:553150` · `8703:411014` → `8784:553311` · `8703:411224` → `8784:553520` · `8703:411384` → `8784:553679` · `8703:411594` → `8784:553888` · `8703:411754` → `8784:554047` · `8703:411966` → `8784:554258` · `8703:412128` → `8784:554419` · `8703:412340` → `8784:554630` · `8703:414577` → `8784:554791` · `8703:417260` → `8784:555299` · `8703:417715` → `8784:555719` · `8703:420398` → `8784:556227` · `8765:460553` → `8784:556647` · `8765:460814` → `8784:556907` · `8765:460981` → `8784:557073` · `8765:463391` → `8784:559482`

### Create profile, country hint (50)

`8175:1237` → `8736:4248` · `8176:1316` → `8736:4523` · `1498:2303` → `8789:1233` · `1629:2449` → `8789:1499` · `6672:29235` → `8789:1590` · `6672:29251` → `8789:1697` · `6956:44130` → `8789:1979` · `6956:44155` → `8789:2069` · `6956:44187` → `8789:2166` · `6956:44219` → `8789:2265` · `6956:44245` → `8789:2356` · `6956:44271` → `8789:2447` · `6956:44298` → `8789:2537` · `6956:44324` → `8789:2628` · `6956:44347` → `8789:2716` · `6956:44382` → `8789:2816` · `6956:44591` → `8789:2916` · `6956:44790` → `8789:3181` · `6956:44996` → `8789:3453` · `6956:45202` → `8789:3727` · `6956:45402` → `8789:3993` · `6956:45602` → `8789:4259` · `6956:45803` → `8789:4524` · `6956:46003` → `8789:4790` · `6956:46200` → `8789:5053` · `6956:46409` → `8789:5328` · `7615:139906` → `8789:5603` · `7615:140169` → `8789:5858` · `8175:1507` → `8789:5938` · `8175:1783` → `8789:6220` · `8175:2095` → `8789:6530` · `8175:2376` → `8789:6817` · `8175:2659` → `8789:7106` · `8176:1411` → `8789:7396` · `8176:1512` → `8789:7504` · `8176:1649` → `8789:7640` · `8176:1755` → `8789:7753` · `8176:1863` → `8789:7868` · `8648:393216` → `8789:7984` · `8648:393503` → `8789:8271` · `8648:393616` → `8789:8384` · `8648:393928` → `8789:8696` · `8648:394066` → `8789:8834` · `8648:394344` → `8789:9112` · `8648:394449` → `8789:9217` · `8648:394728` → `8789:9496` · `8648:394833` → `8789:9601` · `8648:395110` → `8789:9878` · `8648:395455` → `8789:9981` · `8648:395558` → `8789:10256`
