# A17-D Figma pass: admin staff removal, invitations, article images (PART 1 ONLY)

**Read this first.** Only page 1 (admin Roles / Remove staff account) was done. Pages 2 to 5 (Users and invitations, Create article Images area, web sign-up/opt-out/article, invitation email) were **not reached**: no frame was changed or drawn for them. They need a second session. Dev screenshots were on `main` (all three folders) when I started, so I worked from them, not from code alone.

Counts: states in scope about 43 (estimated from the Dev screenshot names, not counted state by state); opened both 4; measured 0; rule only 0; not reached 39; frames changed 0; frames drawn 4; layers archived 3 (whole frames, hidden, moved to y + height + 400).

## Standing check (page 0:1)

| | before | after |
|---|---|---|
| djb2-xor hash (ids minus `7230:71662`, first 2027) | 3527024778 | 3527024778 |
| Queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 4336 | 4340 (4 new frames) |
| Text under 12px / outside frame / overlapping, on the 4 new frames | | 0 / 0 / 0 |

## Ledger, page 1 (admin Roles, desktop only)

| state | Dev shots (1280) | Figma frame id | how checked | result |
|---|---|---|---|---|
| Edit role with Remove account | `edit-role-remove-button-1280.png` | 8037:246289 | opened both | matches layout and copy; field height drawn 44 as the screenshot shows |
| Confirm "Remove this staff account?" | `confirm-1280.png` | 8037:246596 | opened both | matches |
| Could not remove | `error-1280.png` | 8037:246739 | opened both | matches; the notice's left bar is `semantic/alert` red, as in the screenshot |
| Roles list "Account removed." | `roles-list-after-removal-1280.png` | 8037:246885 | opened both | matches; includes the shipped "Daily point caps" link |
| Removing | `removing-1280.png` | none | not reached (not in the prompt's list) | code only |
| Edit role, own account | `edit-role-own-account-1280.png` | none | not reached (not in the prompt's list) | code only |

Page 2 to 5 states, all `not reached`: Users page and Invite members button; invite One person; Many people (empty, file with preview, over 500, ready, sending, summary, error); invitations list (statuses, empty, load error); resend and cancel confirms; Create article G4-1 to G4-8 and the Images area (empty, uploading, two images with one unplaced and error, five of five, library picker, load error); web sign-up with invitation, expired notice, opt-out and done (desktop and mobile); article with inline images (desktop, mobile, with and without caption); the invitation email. Dev shots for them exist in `docs/screens/user-invitations/` and `docs/screens/article-inline-images/`.

## Frames drawn (new, y 736000)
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
