# A17-D Figma pass: admin staff removal, invitations, article images (PARTS 1 AND 2 ONLY)

**Read this first.** Pages 1 (admin Roles / Remove staff account) and 2 (Users and invitations, desktop) are done for every state that has a Dev screenshot. Pages 3 to 5 (Create article Images area, web sign-up/opt-out/article, invitation email) were **not reached**: no frame was changed or drawn for them. Page 2 states with no Dev screenshot were drawn from the shipped code (copy and values from `InviteMembersPage.tsx`, `InvitationsPage.tsx`, `invitations.css`) and are marked `rule only`. Dev screenshots were on `main` (all three folders) when I started, so I worked from them, not from code alone.

Counts: states in scope about 43 (estimated from the Dev screenshot names, not counted state by state); opened both 10; measured 0; rule only 7 (page 2, drawn from code, 2 of them opened in Figma only); no code state (resend confirm) 1; not reached (pages 3 to 5) about 27; frames changed 0; frames drawn 17; layers archived 3 (whole frames, hidden, moved to y + height + 400).

## Standing check (page 0:1)

| | before | after |
|---|---|---|
| djb2-xor hash (ids minus `7230:71662`, first 2027) | 3527024778 | 3527024778 |
| Queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 4336 | 4353 (17 new frames) |
| Text under 12px / outside frame / overlapping, on the 17 new frames | | 0 / 0 / 0 |

## Ledger, page 1 (admin Roles, desktop only)

| state | Dev shots (1280) | Figma frame id | how checked | result |
|---|---|---|---|---|
| Edit role with Remove account | `edit-role-remove-button-1280.png` | 8037:246289 | opened both | matches layout and copy; field height drawn 44 as the screenshot shows |
| Confirm "Remove this staff account?" | `confirm-1280.png` | 8037:246596 | opened both | matches |
| Could not remove | `error-1280.png` | 8037:246739 | opened both | matches; the notice's left bar is `semantic/alert` red, as in the screenshot |
| Roles list "Account removed." | `roles-list-after-removal-1280.png` | 8037:246885 | opened both | matches; includes the shipped "Daily point caps" link |
| Removing | `removing-1280.png` | none | not reached (not in the prompt's list) | code only |
| Edit role, own account | `edit-role-own-account-1280.png` | none | not reached (not in the prompt's list) | code only |

Pages 3 to 5 states, all `not reached`: Create article G4-1 to G4-8 and the Images area (empty, uploading, two images with one unplaced and error, five of five, library picker, load error); web sign-up with invitation, expired notice, opt-out and done (desktop and mobile); article with inline images (desktop, mobile, with and without caption); the invitation email. Dev shots for them exist in `docs/screens/user-invitations/` and `docs/screens/article-inline-images/`.

## Ledger, page 2 (admin Users and invitations, desktop only)

| state | Dev shot (1280) | Figma frame id | how checked | result |
|---|---|---|---|---|
| Users page with "Invite members" | `users-page-1280.png` | 8038:246156 | opened both | matches; buttons right-aligned to the 1440 shell edge, not Dev's 1280 edge |
| Invite, One person (default, Send disabled) | `invite-one-1280.png` | 8038:246304 | opened both | matches |
| Invite, One person, daily limit notice | `invite-error-1280.png` | 8038:246454 | opened both | matches; notice bar is `semantic/alert` red as shipped |
| Invite, Many people with preview | `invite-many-1280.png` | 8038:246619 | opened both | matches |
| Invitations list, all five statuses | `invitations-list-1280.png` | 8038:246925 | opened both | matches |
| Cancel this invitation? | `invitations-cancel-confirm-1280.png` | 8038:247121 | opened both | matches |
| One person, ready to send, no error | `invite-one-ready-1280.png` | none | not opened; not drawn | code only (the One person error frame shows the same preview and checked box) |
| Many people, empty | none | 8040:246784 | rule only (from code) | drawn from code, not compared with a PNG |
| Many people, file chosen with preview | none | 8040:246940 | rule only | as above |
| Many people, sending ("Sending…", disabled) | none | 8040:247245 | rule only | as above |
| Many people, over 500 refused | none | 8040:247550 | rule only | as above; the Send label "Send 612 invitations" and 20 preview rows follow the code, the 612 is an invented sample |
| Result summary after send | none (`invite-summary-1280.png` shows the empty form) | 8040:247906 | rule only | button row layout and sample counts are guesses from the JSX; the CSS for `.inv-card` / `.inv-actions` was not measured |
| Invitations, empty | none | 8040:248053 | rule only | as above |
| Invitations, load error | none | 8040:248194 | rule only | message text is the API's; "Server error" is the test's sample |
| Many people, error after send | none | none | not drawn | same component and notice as the One person error frame 8038:246454 |
| Resend confirm | none | none | does not exist | the code resends at once with no confirm; nothing to draw (a refused resend shows the API message under the row, not drawn) |

Old "Add Member" frames: no top-level frame is named "Add Member", so nothing was archived for them. The existing Users frames (for example 917:218 "Users - team members") were not restyled and have no Invite members button.

Fixes made while checking: grey fills (navy at 12%) rendered solid navy when bound to the variable, so they use a literal unbound paint at the same value (the known alpha gotcha); table column positions on the list and preview.

Frames drawn (page 2, y 738200): 8038:246156, 8038:246304, 8038:246454, 8038:246619, 8038:246925, 8038:247121. The frames 8038:246619 has the shell detached (tall frame).

## Frames drawn, page 1 (new, y 736000)
8037:246289, 8037:246596, 8037:246739, 8037:246885. Built from the Admin Shell (the Edit role frame has the shell detached so the sidebar reaches 1757px). Every paint is bound to an existing `Soccernity Theme` variable; no new hue.

## Archived (hidden, moved to y + height + 400, not deleted)
- 5403:7205 "Settings - Delete Role" (stub, superseded). Its own "ARCHIVED Content" layer was already archived.
- 6991:56553 W8 "Remove account — Confirm" and 6991:56951 "Could not remove": modal on the Roles list, which the code does not ship.

## Not matched or not checked
- W8 frames 6991:56752 (Removing), 6991:57150 (own account), 6991:57349 (last super admin), 6991:57548 (Done) still draw the old modal. No new frame replaces them yet, so they were left. They are stale.
- The old Roles frames (7403:69931, 7403:70052, 7403:70176) do not show the "Daily point caps" link or the Remove account buttons in rows.
- Shell search bar, Log Out button and page background come from the Admin Shell instance, not the Dev screenshot (Dev shows a white content area; the shell's page tint is kept).
- Premium rail check and copy fixes: nothing in scope was restyled, so zero.
- Interaction shots: none exist in this folder.

## Figma only
None found on page 1.

## Noted
- Dev shot `error-1280.png` shows a red left bar on the notice and a repeated "Try again. Try again" tail ("…and try again. **Try again**"); drawn as shipped.
