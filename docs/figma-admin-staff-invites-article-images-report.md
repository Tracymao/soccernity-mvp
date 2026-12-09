# A17-D Figma pass: admin staff removal, invitations, article images (PARTS 1 TO 3 ONLY)

**Read this first.** Pages 1 (admin Roles / Remove staff account), 2 (Users and invitations, desktop) and 3 (Create article Images area) are done. Pages 4 and 5 (web sign-up/opt-out/article, invitation email) were **not reached**: no frame was changed or drawn for them. Page 2 states with no Dev screenshot were drawn from the shipped code (copy and values from `InviteMembersPage.tsx`, `InvitationsPage.tsx`, `invitations.css`) and are marked `rule only`. Dev screenshots were on `main` (all three folders) when I started, so I worked from them, not from code alone.

Counts: states in scope about 43 (estimated from the Dev screenshot names, not counted state by state); opened both 10; measured 0; rule only 7 (page 2, drawn from code, 2 of them opened in Figma only); no code state (resend confirm) 1; not reached (pages 3 to 5) about 27; frames changed 8 (G4-1 to G4-8, Images area swapped in place); frames drawn 23; layers archived 3 whole frames + 8 layers (old disabled block in G4-1 to G4-8) (whole frames, hidden, moved to y + height + 400).

## Standing check (page 0:1)

| | before | after |
|---|---|---|
| djb2-xor hash (ids minus `7230:71662`, first 2027) | 3527024778 | 3527024778 |
| Queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 4336 | 4359 (23 new frames) |
| Text under 12px / outside frame / overlapping, on the 23 new frames and the 8 updated G4 frames | | 0 / 0 / 0 |

## Ledger, page 1 (admin Roles, desktop only)

| state | Dev shots (1280) | Figma frame id | how checked | result |
|---|---|---|---|---|
| Edit role with Remove account | `edit-role-remove-button-1280.png` | 8037:246289 | opened both | matches layout and copy; field height drawn 44 as the screenshot shows |
| Confirm "Remove this staff account?" | `confirm-1280.png` | 8037:246596 | opened both | matches |
| Could not remove | `error-1280.png` | 8037:246739 | opened both | matches; the notice's left bar is `semantic/alert` red, as in the screenshot |
| Roles list "Account removed." | `roles-list-after-removal-1280.png` | 8037:246885 | opened both | matches; includes the shipped "Daily point caps" link |
| Removing | `removing-1280.png` | none | not reached (not in the prompt's list) | code only |
| Edit role, own account | `edit-role-own-account-1280.png` | none | not reached (not in the prompt's list) | code only |

Pages 4 and 5 states, all `not reached`: web sign-up with invitation, expired notice, opt-out and done (desktop and mobile); article with inline images (desktop, mobile, with and without caption); the invitation email. Dev shots for them exist in `docs/screens/user-invitations/` and `docs/screens/article-inline-images/`.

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

## Ledger, page 3 (admin Create article, desktop only)

| state | Dev shot (1280) | Figma frame id | how checked | result |
|---|---|---|---|---|
| Images area, empty (G4-1 Default) | `editor-empty-1280.png` | 7122:69271 | opened both | matches |
| G4-2 Cover picker loading | none (cover picker not in this folder) | 7122:69435 | rule only | same Images block swapped in; cover-picker part not rechecked |
| G4-3 Cover picker with images | none | 7122:69602 | rule only | as above |
| G4-4 Cover image chosen | none | 7122:69786 | rule only | as above |
| G4-5 Cover picker load error | none | 7122:69954 | rule only | as above |
| G4-6 Saving as draft | none | 7122:70123 | rule only | as above |
| G4-7 Publishing | none | 7122:70291 | rule only | as above |
| G4-8 Submit error | none | 7122:70459 | rule only | as above |
| Uploading | `editor-uploading-1280.png` | 8042:247357 | Dev opened, Figma not opened | rule only |
| Upload error | `editor-upload-error-1280.png` | 8042:247715 | opened both | matches |
| Two images, one unplaced, error | `editor-two-images-one-unplaced-1280.png` | 8042:248074 | opened both | matches; Title, body and Category values from the Dev shot not drawn (fields left empty) |
| Five of five | `editor-five-of-five-1280.png` | 8042:248462 | Dev opened, Figma not opened | rule only |
| Library picker | `editor-library-1280.png` | 8042:248896 | opened both | matches; the fifth thumbnail is drawn navy, not the darker Dev swatch, to avoid a new colour |
| Library load error | `editor-library-load-error-1280.png` | 8042:249275 | Dev opened, Figma not opened | rule only |

Archived: the old disabled "Attach images (disabled)" block in each of G4-1 to G4-8 (ids 7442:69504, 69546, 69610, 69655, 69702, 69746, 69789, 69835), hidden, renamed ARCHIVED, moved to y + height + 400. The older hidden "ARCHIVED Content" layers inside each frame already held an "Upload Images" button; untouched.

Not matched on page 3: focus ring on the caption field (Dev shows it focused; interaction state, not drawn); the filled values of Title, Article body and Category in the two-images and five frames; the extra bottom padding of the new frames (about 100px more than Dev); thumbnails are placeholder swatches. The Create article frames have the admin nav "Articles" row selected, as in Dev's shell. The mobile `*-390.png` shots are not used (admin is desktop only).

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
