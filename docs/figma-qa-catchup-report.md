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
