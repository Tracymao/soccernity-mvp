# A34-B: Figma brought in line with A34-A (2026-12-30)

Figma and docs only. No code changed. Light mode only. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Built from `origin/main` at `c2db4d3a` and `docs/a34-wording-and-small-fixes-report.md`. Decision Log #1037, register Section 565.

## Standing check

| | Before | After |
|---|---|---|
| Standing hash (first 2027 top-level ids, `7230:71662` left out) | `3527024778` | `3527024778` |
| Top-level nodes | 8026 | 8038 |

The 12 extra nodes are six new frames and their six labels, appended last. The order of the earlier ids is unchanged.

Nothing was deleted or archived. Replaced layers are hidden.

## Changed in place: wording

| Frames | Before | After |
|---|---|---|
| `8655:351403`, `8655:351505` (picture under review in the tray) | A moderator is checking this file. It won't appear on your post until it's approved. | This picture is still being checked. It will show on your post once it is approved. |
| `6649:25463`, `6649:25952`, `8625:316568` (correction confirm, error, applying) | A second child-safety-vetted admin has to approve it. | A different child-safety-vetted superadmin has to approve it. |
| `8625:318108` (waiting for a second approver) | A different child-safety-vetted admin with the superadmin role has to approve it. | A different child-safety-vetted superadmin has to approve it. |
| `8625:318303`, `8626:317462`, `8626:317685`, `8626:317908`, `8626:318131`, `8626:318352`, `8626:318577`, `8626:318798`, `8626:319019`, `8626:319246`, `8626:319467`, `8670:365880` (note above the queue) | a different child-safety-vetted admin. | a different child-safety-vetted superadmin. |
| `6373:17444`, `8688:397514`, `8688:398146`, `8688:400858` (team page rows, desktop) | `v  {team}` (two spaces) | `v {team}` |
| `7710:147491`, `7710:147516`, `7710:147541` (in `7008:56965`, `7008:56988`, `7008:57011`, staff account created emails) | Admin accounts need two-factor authentication… | Every staff account needs two-factor authentication… |

`8626:319690` (queue closed to this account) still says "admin", as the code does.

## Changed in place: elements

| Frames | Change |
|---|---|
| `6849:29675`, `6849:29769` (own post, file being checked) | New line under the checking bar: "This picture is still being checked. It will show on your post once it is approved." 12px. New layers `8695:405286`, `8695:405287`. |
| `6374:17501`, `6379:17868`, `7587:122474`, `7587:122609`, `8282:262087`, `8282:262342`, `8285:262216`, `8285:262469`, `8285:262634`, `8285:262887`, `8285:263052`, `8285:263306`, `8688:399831`, `8688:400004`, `8688:400088`, `8688:400258` | "0 players" badge hidden beside "No players on this team yet." |
| `6379:17751`, `8282:262342`, `8285:262469`, `8285:262887`, `8285:263306`, `8688:397760`, `8688:398401`, `8688:400004`, `8688:400258`, `8688:401214` (phone team pages) | Team names and venues wrap instead of being cut with "…". |
| `8285:262469`, `8285:262887`, `8688:400258` (phone, fixtures waiting) | Accept and Decline on their own full-width line under the name. New layers `8695:405288` to `8695:405290`. |
| `7821:173121`, `7821:173440`, `7821:173755`, `7821:174070`, `8019:242788`, `8019:243115`, `8019:243442`, `8690:406547`, `8690:406902`, `8690:407261` (phone, add players) | Phone field and Add on one line, hint under it. New layers `8695:405291` to `8695:405328`; the old button wrappers are hidden. The first seven frames were shortened to fit their content. The desktop frame `7821:172920` already matched. |
| `5372:7272` (reset password email) | New line under the button: "The link works once and expires in 1 hour." Layer `8696:403973`. Frame height 429 to 475. |

## New frames

Each has a label 48px above, at y 1491000.

| State | Desktop | Phone | Built from |
|---|---|---|---|
| New message, cannot start a message | `8695:404389` | `8695:404515` | `8659:360456`, `8659:360561` |
| Another profile, message refused | `8695:404589` | `8695:404689` | `8664:359432`, `8664:359641` |
| Register your team, under 18 and waiting for consent | `8695:404789` | `8695:404827` | `8686:398446`, `8686:398592` |

- The two message states read "We couldn't start a message with this person." The source frames were not changed.
- The register frames add "Your account is awaiting guardian consent, so you can’t register a team yet. Check your consent status." between the age line and Back.

## Where the brief and the code or file differed

- **Accept and Decline on a phone** share one full-width line, half each (`GrassrootsPage.css`, below 560px). They are not one per line. The frames follow the code.
- **Own post, fixtures waiting and add players** already had frames, so they were changed in place and no second copy was drawn.
- **No separate video frame:** the code draws the same line with "video" for "picture".
- **Part 3 rows:** FA-3 runs 22 to 24 had already passed all of them except `two-factor-settings-enter-code-checking`, so FA-3 will not come back to the others. The notes were added. Nothing stale was found in them that is not fixed above: the empty tournament player frames have no "0 players cleared" line, and the plain under-18 and register form frames already match.
- **Part 3 status:** the status of those rows was left as it was, including the three whose frames changed here.
- **Emails:** the brief did not list them. A34-A changed two emails, and their frames are included above.

## Ledgers

- Part 1 and part 2 rows: note "A34-B", status "fixed" (part 3 rows excepted).
- Three rows added at the end of the web ledger: `new-message-cannot-start`, `profile-other-message-refused`, `grassroots-register-under-age-awaiting-consent`.

## How it was checked

- Text in the changed and new frames was read back against the code.
- All six new frames and a sample of each kind of change were looked at as screenshots. Not every changed frame was opened.
- A script found no text under 12px and no top-level overlap in the new frames and the frames whose layout changed (emails aside, whose text is 16px).
- Layout was checked against the code and CSS, not against a running app. Dark mode was not looked at.

## Seen and left alone

- `8670:365880`: the pop-up says Zara Kolade moves from Under 13 to Under 18, but the row behind it says Under 13 to Under 16. This is sample data from before this task.
