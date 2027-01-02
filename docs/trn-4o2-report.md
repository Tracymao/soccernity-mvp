# TRN-4O2: staff password recovery, Figma frames (Figma and docs only)

No application code, tests, schema, legal drafts or docx changed. Agent: figma-screen-builder. Light mode only. No new colour, font, variable or component. The code is TRN-4O3, after TRN-4O1 (the API, pull request 1239, not merged when this was written) and this pass are both on `main`.

File `weZWWqggy9j13eX8bhFgs6`, page `0:1`. Decision Log #873, register B-463, Section 414. Chosen above the numbers held by pull requests 1238 to 1242 (#870 to #872, B-461, B-462, Sections 412 and 413); 1238 and 1239 have since merged as #870, #871, B-461, B-462, Sections 412 and 413, so these numbers still stand.

## Standing check (page 0:1)

| | before | after |
|---|---|---|
| Top-level count | 4,370 | 4,396 (24 frames and 2 labels) |
| Hash of the first 4,370 ids (djb2-xor, in order) | 3849550338 | 3849550338 |

Nothing existing was edited, moved or deleted. New frames overlap nothing (checked against every other top-level node). No text under 12px on the new frames.

## Frames (24 frames, 2 labels)

Admin frames are 1440 wide like every other admin frame in the file (the brief says 1280; that is the Dev screenshot width, not the frame width). Narrow frames are 390.

### 1 to 3. Roles list, confirm dialog, results (page `0:1`, y 736000, beside the A17-A Roles frames)

| Frame | Id | x |
|---|---|---|
| Roles, 1 Super admin viewing (action on every row but the caller's own) | `8057:247936` | 6200 |
| Roles, 2 Admin viewing (locked rows have Edit and Delete greyed and no buttons; editor, moderator and coordinator rows have the action) | `8057:248196` | 7740 |
| Roles, 3 Confirm dialog | `8058:248186` | 9280 |
| Roles, 4 Sent | `8058:248291` | 10820 |
| Roles, 5 Could not send | `8058:248509` | 12360 |
| Roles, 6 Refused, account suspended | `8058:248728` | 13900 |
| Narrow 390, 1 Super admin viewing | `8062:248744` | 15500 |
| Narrow 390, 2 Admin viewing | `8062:248823` | 15940 |
| Narrow 390, 3 Confirm dialog | `8063:248792` | 16380 |
| Narrow 390, 4 Sent | `8063:248861` | 16820 |
| Narrow 390, 5 Could not send | `8063:248942` | 17260 |
| Narrow 390, 6 Refused, account suspended | `8063:249024` | 17700 |

Names start `Admin — Roles — Send password reset link — `.

- The action is an outlined small button, "Send password reset link", after "Remove account" (the same button style). Columns were moved left (Role 230, Status 420, Two-factor 500, Actions 590) so five columns and three buttons fit in 1098.
- Caller's own row: no send action (it keeps Remove account in frame 1, as the shipped list does; in frame 2 it is locked like the other admin rows, as 19b draws it).
- Dialog: the Remove account dialog pattern (`6991:56553`: scrim `color/overlay/scrim`, 560 wide, header with close, divider, body, Cancel then the navy button). Narrow: 350 wide, as the Reopen dialog (22j) is drawn narrow.
- Results: the dialog closes and the result shows above the table, in the Roles list's own inline style: the green-tint line for sent (as "Account removed.", `8037:246885`) and the same line with a 3px `semantic/alert` bar for the two failures.

### 4 and 5. Set a new password and Link not valid (page `0:1`, y 126800, after the code-prompt sign-in frames)

Built from `Admin sign-in (B-271 base, plain)` (`6896:32445`): same card, Field and Button instances. No Admin Shell (the person is signed out).

| Frame | Desktop id (x 13200 + 1640 per frame) | Narrow 390 id (x 21800 + 440 per frame) |
|---|---|---|
| Set a new password, 1 Default | `8061:248744` | `8061:248888` |
| 2 Filled, error under a field | `8061:248772` | `8061:248916` |
| 3 Submitting | `8061:248803` | `8061:248947` |
| 4 Success | `8061:248831` | `8061:248975` |
| Link not valid | `8061:248859` | `8061:249003` |

Names start `Admin sign-in — Set a new password — ` and `Admin sign-in — Narrow 390 — `.

### 6. Email (page `0:1`)

| Frame | Id | Position |
|---|---|---|
| Email, desktop 680 | `8063:249130` (label `8063:249168`) | x 13800, y 268100, after the guardian emails |
| Email, mobile 390 | `8063:249169` (label `8063:249192`) | x 10300, y 272262, after the other mobile emails |

Cloned from the moderator staff email (`7008:56988`) and its mobile twin (`7711:147286`).

## Strings

Exact from the brief: the dialog title ("Send a password reset link to {name}?", sample name Amara Okafor), the dialog line, Send link, Cancel, the three results, the Success sentence, Sign in, the invalid-link sentence, Back to sign in, "Ask a superadmin to send you a new link.", "If you didn't expect this, tell your superadmin." Straight apostrophes as in the brief (the rest of the file uses curly ones).

Where the brief gave no string, or an existing frame words the same thing differently, the existing wording is used:

| Where | Used | Why |
|---|---|---|
| Heading | "Set a new password" | the brief's own name for the page |
| Field labels | "New password", "Confirm new password" | Admin Change password |
| Rules line | "Use at least 8 characters." | Admin Change password |
| Submit button | "Update password" | Admin Change password (the brief gave "a primary button") |
| Submitting label | "Updating…" | Admin Change password, Saving frame |
| Error under the field | "Your new password must be at least 8 characters." | Admin Change password |
| Email sentence | "A superadmin has sent you a link to set a new password for the Soccernity admin console." | written here, no existing wording |
| Email button | "Set a new password" | the page title |
| Email expiry line | "This link can be used once and stops working after [expiry time]." | written here; the API default is 60 minutes (TRN-4O1) and the time is a placeholder like the other emails' [First name] |

No string is tagged `[COPY PENDING LEGAL REVIEW]`.

## Differences from the brief and from the API (the API wins)

1. **"Suspended" or "deactivated".** The refused text says suspended, as the brief writes it. TRN-4O1 refuses a deactivated account (409 `staff_account_not_active`), and the staff list calls that state Removed. No Roles row is drawn as suspended. TRN-4O3 should use whichever word the founder wants.
2. **Who may send.** The brief says a superadmin. TRN-4O1 lets an admin send to editor, moderator and coordinator accounts (`assertMayManage`) and a superadmin to any role. Frame 2 draws that (admin sees the action on the three lower roles, none on admin and super admin rows). If admins should not send, frame 2 shows the action on none of its rows.
3. **Error under a field.** Admin Change password shows its errors in a banner above the fields. The brief asked for one under a field, so frame 2 uses the Add Role under-field style (2px `semantic/alert` border on the input, bar and text under it). The two styles disagree in the file already.
4. **Success page has no heading.** Only the sentence and the button, as written.
5. **Invalid-link text** is split into a heading ("This link can't be used.") and a line ("It may have expired or been used already."), and "Ask a superadmin..." sits above the button, not below it.
6. **Email has no title**, because the brief's list has none (the other staff emails have one).
7. **Narrow at 390.** The narrow Admin Shell (`7895:187736`) is 600 wide inside 640 frames. It is used at 358 wide by setting the frame side padding to 16, the top bar and its spacer to fill and the top bar gap to 10. It fits; the shell component itself was not changed.
8. **No narrow Roles list existed** (the tablet one is 23d, the narrow ones are Add role). The narrow cards are new: white card, 8px radius, 16px padding, 12px gaps, every action 44px high, in the card pattern of the TRN-4L3 frames (not measured against them).
9. **Dialog or page.** The file holds two designs for confirming Remove account (the dialog `6991:56553`, and the page `8037:246596`). The dialog was matched, as the brief says dialog.

## Looks wrong in existing frames (listed, not fixed)

- Two confirm designs for Remove account (above, item 9).
- `8037:246885` writes "Superadmin" in the shell and "Super admin" in a pill on the same frame; the shell instance says "Superadmin" in every Roles frame.
- Error styles disagree: Admin Change password uses a banner with a red bar; Add Role uses a navy bar beside the error text and a red input border.
- The narrow shell's top bar has a fixed 242px spacer and 600 width; it needs overrides to fit under 600.
- `Admin sign-in — wrong email or password` carries a `[COPY PENDING LEGAL REVIEW]` tag instance; not touched.
- The Roles frame `8037:246885` shows Tracy Super and Ben Okoye only, while 19a and 19b use other sample names.

## Figma gotchas found

- `node.clone()` of a node inside a frame puts the copy at page top level, not in the same frame. Append it to the intended parent at once (this cost two repair calls here).
- A text node inside an instance cannot have its `x` or `y` set (relative-transform override); resize the instance and let its layout centre it.
- The admin sign-in card is a vertical auto-layout (padding 40/36, gap 16). Setting `y` on its children does nothing; reorder and wrap instead.

## Not done

Dark mode (after launch; since replaced: before launch, Decision Log #998, web app built in #1048). Prototype links. No browser; frames were checked as screenshots. Opened: Roles 1, 2, 3, 4, 6 and narrow 1, 2, 3, 6; Set a new password desktop 2 and 3 and narrow 2 and 4; Link not valid narrow; both emails. Not opened (built by the same code as an opened frame): Roles 5, narrow Roles 4 and 5, Set a new password desktop 1, 4 and Link not valid desktop, narrow 1 and 3.
