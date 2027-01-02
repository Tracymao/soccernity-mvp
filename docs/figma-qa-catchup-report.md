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
