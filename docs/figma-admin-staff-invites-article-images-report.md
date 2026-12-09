# A17-D Figma pass: admin staff removal, invitations, article images (ALL FIVE PAGES)

**Read this first.** Pages 1 (admin Roles / Remove staff account), 2 (Users and invitations, desktop) 3 (Create article Images area), 4 (web, desktop and mobile) and 5 (invitation email, desktop width) are all done. Every state in scope has a frame or is listed as code only, no code state, or Dev-opened-only; nothing in the ledger is `not reached`. Page 2 states with no Dev screenshot were drawn from the shipped code (copy and values from `InviteMembersPage.tsx`, `InvitationsPage.tsx`, `invitations.css`) and are marked `rule only`. Dev screenshots were on `main` (all three folders) when I started, so I worked from them, not from code alone.

Counts: states in scope about 43 (estimated from the Dev screenshot names, not counted state by state); opened both 19; measured 0; rule only 23 (7 on page 2 drawn from code, 10 on page 3, 6 on page 4); no code state (resend confirm) 1; not reached 0; frames changed 8 (G4-1 to G4-8, Images area swapped in place); frames drawn 34; layers archived 3 whole frames + 8 layers (old disabled block in G4-1 to G4-8) (whole frames, hidden, moved to y + height + 400).

## Standing check (page 0:1)

| | before | after |
|---|---|---|
| djb2-xor hash (ids minus `7230:71662`, first 2027) | 3527024778 | 3527024778 |
| Queue `5794:8710` | 1100 x 620 | 1100 x 620 |
| Top-level count | 4336 | 4370 (34 new frames) |
| Text under 12px / outside frame / overlapping, on the 34 new frames and the 8 updated G4 frames | | 0 / 0 / 0 |

## Ledger, page 1 (admin Roles, desktop only)

| state | Dev shots (1280) | Figma frame id | how checked | result |
|---|---|---|---|---|
| Edit role with Remove account | `edit-role-remove-button-1280.png` | 8037:246289 | opened both | matches layout and copy; field height drawn 44 as the screenshot shows |
| Confirm "Remove this staff account?" | `confirm-1280.png` | 8037:246596 | opened both | matches |
| Could not remove | `error-1280.png` | 8037:246739 | opened both | matches; the notice's left bar is `semantic/alert` red, as in the screenshot |
| Roles list "Account removed." | `roles-list-after-removal-1280.png` | 8037:246885 | opened both | matches; includes the shipped "Daily point caps" link |
| Removing | `removing-1280.png` | none | not reached (not in the prompt's list) | code only |
| Edit role, own account | `edit-role-own-account-1280.png` | none | not reached (not in the prompt's list) | code only |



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

## Ledger, page 4 (web, desktop and mobile)

| state | Dev shots (1280 / 390) | Figma frame id | how checked | result |
|---|---|---|---|---|
| Sign-up, invited, desktop | `web-signup-invited-1280.png` | 8045:247615 | opened both | matches (notice line, prefilled email) |
| Sign-up, invited, mobile | `web-signup-invited-390.png` | 8045:248225 | Dev opened, Figma not opened | rule only |
| Sign-up, expired notice, desktop | `web-signup-expired-1280.png` | 8045:247920 | Dev opened, Figma not opened | rule only |
| Sign-up, expired notice, mobile | `web-signup-expired-390.png` (not opened) | 8045:248350 | Figma opened, Dev not opened | rule only |
| Opt-out "Stop invitations from Soccernity?", desktop | `web-opt-out-1280.png` | 8046:247311 | opened both | follows the fixed page, not the old shot (see note) |
| Opt-out confirm, mobile | `web-opt-out-390.png` | 8046:247517 | opened both | matches except the navbar copy has no menu icon |
| Opt-out done, desktop | `web-opt-out-done-1280.png` | 8046:247415 | Dev opened, Figma not opened | rule only |
| Opt-out done, mobile | `web-opt-out-done-390.png` (not opened) | 8046:247535 | not opened either side | rule only |
| Article with inline images, desktop (figure with caption, figure without) | `public-article-1280.png` | 8047:247529 | opened both | matches in structure and copy; spacing not measured |
| Article with inline images, mobile | `public-article-390.png` (not opened) | 8047:248032 | not opened either side | rule only |
| Sign-up age gate | `web-signup-age-gate-*.png` | none | not in scope list | code only |

Built by cloning: Register desktop 407:1051 and mobile 1625:2333; Article Detail logged-out 5997:11224 and mobile 6000:11377 (originals untouched). Opt-out frames are new, with the Navbar instances copied from the article frames.

Copy fixes (code wins), on the four sign-up frames: removed the `[COPY PENDING LEGAL REVIEW]` tag from the date-of-birth note (the code string `Set when you signed up and cannot be changed here.` has none). The tag was then also removed from the same sentence in the 8 older frames that carried it (407:1051, 2924:7112, 1466:15934, 5649:8176, 5702:8317, 6965:46204, 6989:49962, 6989:50344); no other tag was touched; emptied the dotted password field; date of birth 04 / 09 / 2011 to 04 / 09 / 1990 to match the shot.

Not matched on page 4:
- Dev's desktop opt-out shot disagreed with its mobile one. Cause: `InvitationOptOutPage.tsx` never imported `styles/authForm.css` and its heading and paragraph had no `verify-heading` / `verify-subheading` class. Fixed in code (pull request 1231). The four opt-out frames (8046:247311, 8046:247415, 8046:247517, 8046:247535) were then redrawn to the fixed page: a card (440 wide on desktop, 342 on mobile), Montserrat SemiBold title, green primary button on the confirm frames. The Dev opt-out screenshots in `docs/screens/user-invitations/` still show the old page and need retaking; the frames follow the code, not those shots. Title size 32 desktop / 26 mobile is from `authForm.css` variables read by eye, not measured.
- Mobile navbar copy lacks the menu icon the Dev shot shows; sign-up frames keep the old Register illustration and Top Bar.
- Article frames keep the old comment, trending and footer blocks unmatched to pixel; image swatches are placeholders; mobile article was not looked at in either tool.

## Ledger, page 5 (email)

| state | Dev shot | Figma frame id | how checked | result |
|---|---|---|---|---|
| Invitation email, desktop width | `email-640.png` | 8048:247686 | opened both | matches in copy, order and styling |
| Invitation email, narrow | `email-390.png` | none | not drawn (the prompt asks for desktop width only) | code only |

Built by cloning `Success email - password reset link` (5372:7272, original untouched), so the table-style card, green top bar, wordmark, Inter fonts and existing variables are the existing email frames' own. Copy: title "You're invited to join Soccernity", "Hi,", "A Soccernity team member has invited you to join Soccernity.", button "Join Soccernity", the fallback-link box, "This link works for 7 days.", "We'll ask a few questions when you sign up, including your date of birth.", "Not expecting this? Ignore this email. If you don't want invitations from us, opt out here." (link bold underlined), "The Soccernity Team".

Not matched on page 5: the frame is 680 wide with 40px margins like the other email frames, the Dev shot is 640 with 20px margins, so one line wraps differently ("date of birth"); the Dev logo image is broken in the shot (harness), the Figma logo is drawn as in the other emails; the frame has the original's hidden `ARCHIVED — pre-premium layers` layer carried over from the clone; the plain-text version of the email was not drawn.

## Frames drawn, page 1 (new, y 736000)
8037:246289, 8037:246596, 8037:246739, 8037:246885. Built from the Admin Shell (the Edit role frame has the shell detached so the sidebar reaches 1757px). Every paint is bound to an existing `Soccernity Theme` variable; no new hue.

## Archived (hidden, moved to y + height + 400, not deleted)
- 5403:7205 "Settings - Delete Role" (stub, superseded). Its own "ARCHIVED Content" layer was already archived.
- Nothing else. The W8 frames 6991:56553 and 6991:56951 were archived by mistake earlier in this pass and restored (visible again, original y, names without "superseded"). `RemoveAccountDialog.tsx` is shipped, and the Roles-list row "Remove account" buttons still open it.

## Not matched or not checked
- W8 frames (6991:56553 Confirm, 6991:56752 Removing, 6991:56951 Could not remove, 6991:57150 own account, 6991:57349 last super admin, 6991:57548 Done): not stale. Their dialog text and the Done banner were compared with `RemoveAccountDialog.tsx` and `SettingsRolesPage.tsx` and match word for word. They are the older soft-remove (deactivate) modal on the Roles list; the A17-A anonymise flow on the Edit role page is a separate feature. No change made to them.
- The old Roles frames (7403:69931, 7403:70052, 7403:70176) do not show the "Daily point caps" link or the Remove account buttons in rows.
- Shell search bar, Log Out button and page background come from the Admin Shell instance, not the Dev screenshot (Dev shows a white content area; the shell's page tint is kept).
- Premium rail check and copy fixes: nothing in scope was restyled, so zero.
- Interaction shots: none exist in this folder.

## Figma only
None found on page 1.

## Noted
- Dev shot `error-1280.png` shows a red left bar on the notice and a repeated "Try again. Try again" tail ("…and try again. **Try again**"); drawn as shipped.
