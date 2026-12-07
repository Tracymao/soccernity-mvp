# TRN-4C2: staff role pickers with the admin role, and the emergency-contact reveal (Figma and docs only)

Branch `trn-4c2-tournament-roles-and-reveal-figma`, from `origin/main` `1c32a4b` (TRN-4A merged). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, section `TOURNAMENT (phase 4)` (`7843:177126`, x 133000, y 0; 5940 x 81052 before, 5940 x 107378 after). Decision Log #804, register row B-416, Section 341 (first taken as #799, B-415 and Section 336; renumbered when `main` merged TRN-4A2 as #803, B-415 and Section 340). `main` was merged into this branch at `850ddef`. The pull request is not merged.

No application code, test, migration, route or copy in the app was changed. Only files under `docs/` changed. The frames use the shipped tokens (every fill and stroke is bound to a "Soccernity Theme" variable; the palette is still green `#7BB929` and navy `#282E65`; no variable was added) and the shipped components.

The API sources were `docs/trn-4a-report.md`, `docs/trn-4a2-report.md`, the coordinator section of `services/api/src/modules/tournaments/README.md`, `admin-staff-roles.constants.ts`, `admin-tournament-match-contact.service.ts` and `admin-tournament-matches.controller.ts` on `main`.

## The differences with the API first (read these)

1. **Merged with TRN-4A2 (#803): the API now matches the founder decision on admins.** This pass first found that an admin could still manage other admins in the API and that the `admin` sentence promised it; TRN-4A2 (merged to `main` while this pass was open) fixed both. Only a super admin creates or manages `admin` and `superadmin` accounts (coded 403 `superadmin_only`), and `GET admin/staff` rows carry an `actionsAllowed` hint. The frames 19b, 19d, 19f and 19h draw exactly that, and all five role sentences in the pickers are now the API's own words from `ADMIN_ROLE_EMAIL_DETAILS` (after the merge I changed two sentences in frames 19c and 19e to the API's own words: the Admin sentence, from my earlier "...other than admin and super admin accounts", and the Super admin sentence, from "...also manage admin accounts and roles"; text nodes `7880:191590`, `7880:191595` in 19c and `7880:191984`, `7880:191989` in 19e; nothing overflows, and the other three sentences were already verbatim). Numbering moved with the merge: B-416, Decision Log #804, Section 341 (B-415, #803 and Section 340 are TRN-4A2).
2. **The reveal has no time limit in the API.** The brief asks for "the API's time". There is none: the route returns the contact with `Cache-Control: no-store` and nothing else. The frames therefore hide a shown contact on **Hide**, on leaving the page, and after **60 seconds** on screen (a front-end rule, DEFAULT, veto-able, a countdown "Hides in 0:48"). TRN-4D can change the number.
3. **The API asks for a reason, so the dialog has a reason box.** `RevealContactDto.reason` is required, 5 to 300 characters, trimmed, and it is logged before anything is shown. The brief's plain sentence is in the dialog as written, with a "Reason" field under it, a "5 to 300 characters" helper and a counter. Show stays off until the reason has 5 characters.
4. **The control is not drawn in the entry's players panel.** The route is `.../matches/:matchId/players/:playerId/emergency-contact`: it needs a match, and the panel (`Admin Tournaments / Entry players`, `7828:175969`) has none. That panel's route (`GET admin/tournaments/:id/entries/:entryId/players`) is editor, moderator and super admin only, so a coordinator cannot open it, and its own footnote says it shows no contact details. The control is drawn on the match page's team sheet only. If the founder wants it on the panel, the API needs a route that does not name a match.
5. **"Shown only to roles that have it".** Only the coordinator, admin and super admin can open a match page (an editor and a moderator get the role refusal on every matches route), so the control is on every player row for every role that can reach the page. The frames are drawn with the coordinator shell; an admin or super admin sees the same page in the full shell. No separate "hidden" frame was drawn.
6. **"Contact never kept on the page".** Stated on every shown frame: "Hiding it, leaving this page or waiting 60 seconds removes it from the page. Showing it again is recorded again." A shown contact is not cached by the API (`no-store`); TRN-4D must also drop it from component state and not put it in the URL, the router state or the query cache.

## 1. What was drawn

25 frames and 25 labels, 50 new children of the section. Every label sits 34px above its frame in the TRN-4C style ("Label — 19a · ..."). Admin frames are 1440 wide (narrow 640). Sample people: super admin Kuponiyi Abraham, admin Tobi Adewale (the admin viewer), admin Ngozi Bello, moderator Amara Okafor, editor Chidi Eze, coordinator Sam Taylor. The match is Match 1, Northgate Rovers v Millside United, Riverside Community Cup (Europe/London). Players are shown by username only (kai_9, mia_keeper, jonah_10, lena_wing, tariq_8, omar_cb, ruby_no5, ben_goal); the sample emergency contact is "Jo Rivers, Parent, +44 7700 900123" (a number from the range reserved for drama). No frame shows a date of birth, a real name of a player, a guardian phone or an address.

Role labels are the API's: Editor, Moderator, Tournament coordinator, Admin, Super admin ("Super admin" in two words, as the API label and the brief write it; the shipped Staff frames say "Superadmin"). The five sentences in the pickers are `ADMIN_ROLE_EMAIL_DETAILS` as written ("As an editor you can write, edit and publish articles and categories, and upload media to the library."), except the Admin sentence (difference 1). Chips: Super admin and Admin use the Strong pill, Moderator, Editor and Tournament coordinator the Positive pill, as the shipped list does.

## 2. Node ids

### Item 19: Staff pages with the Admin role (8 frames, desktop 1440)

| Node | Label | Frame | Size |
|---|---|---|---|
| `7879:189700` | 19a | Admin Tournaments / Staff — Roles list, five roles, super admin viewing | 1440 x 1184 |
| `7879:189815` | 19b | Admin Tournaments / Staff — Roles list, signed in as an admin | 1440 x 1184 |
| `7880:191404` | 19c | Admin Tournaments / Staff — Add role, role picker open, super admin viewing | 1440 x 1321 |
| `7880:191605` | 19d | Admin Tournaments / Staff — Add role, role picker open, admin viewing | 1440 x 1202 |
| `7880:191801` | 19e | Admin Tournaments / Staff — Edit role, role picker open, super admin viewing | 1440 x 1184 |
| `7880:191991` | 19f | Admin Tournaments / Staff — Edit role, role picker open, admin viewing | 1440 x 1184 |
| `7880:195039` | 19g | Admin Tournaments / Staff — Edit role, vetting control, super admin viewing | 1440 x 1558 |
| `7880:195251` | 19h | Admin Tournaments / Staff — Edit role, admin account locked, admin viewing | 1440 x 1301 |

Label nodes: `7879:189814`, `7879:189929`, `7880:191441`, `7880:191642`, `7880:191841`, `7880:192031`, `7880:195249`, `7880:195461`.

What each shows:

- **19a**: five role chips (Super admin, Admin, Moderator, Editor, Tournament coordinator) and a deactivated moderator row; every action enabled.
- **19b**: the admin viewer (shell shows "Tobi Adewale, Admin"). The Super admin row and both Admin rows have Edit and Delete greyed and no Remove account button; Moderator, Editor and Tournament coordinator rows keep every action. A note above the table: "Only a super admin can create, change or deactivate an admin or super admin account."
- **19c**: Add role as a super admin, picker open, five options in rank order, Admin selected.
- **19d**: Add role as an admin, three options (Editor, Moderator, Tournament coordinator); neither Admin nor Super admin is offered; the message is the footer of the list.
- **19e** and **19f**: the same two for Edit role, with "current" beside the role the person has now and "The change applies the next time they sign in." under the list.
- **19g**: Edit role for an Admin account as a super admin: Account (role Admin, the change line), Account status, Two-factor, and the Child safety vetting card ("Not vetted", "Mark as vetted"). The shipped frame `6907:34127` is the model.
- **19h**: the same account as an admin: the role field and Save are disabled, Deactivate account and Reset two-factor are disabled, the plain message is in the Account card, and there is no vetting card.

### Item 20: Reveal emergency contact (12 desktop frames, 5 narrow)

Desktop (1440 x 1184 each):

| Node | Label | Frame |
|---|---|---|
| `7880:196769` | 20a | Admin Tournaments / Match — Team sheets, Emergency contact control |
| `7880:197981` | 20b | Admin Tournaments / Match — Show emergency contact, reason empty |
| `7880:198102` | 20c | Admin Tournaments / Match — Show emergency contact, reason too short |
| `7880:198225` | 20d | Admin Tournaments / Match — Show emergency contact, reason entered |
| `7880:198345` | 20e | Admin Tournaments / Match — Show emergency contact, loading |
| `7880:198466` | 20f | Admin Tournaments / Match — Emergency contact shown |
| `7880:198578` | 20g | Admin Tournaments / Match — No emergency contact held |
| `7880:198680` | 20h | Admin Tournaments / Match — You can’t view this |
| `7880:198782` | 20i | Admin Tournaments / Match — Player no longer on the sheet |
| `7880:198884` | 20j | Admin Tournaments / Match — Tournament closed |
| `7880:198986` | 20k | Admin Tournaments / Match — Error, try again |
| `7880:199088` | 20l | Admin Tournaments / Match — Hidden again |

Label nodes: `7880:196851`, `7880:198048`, `7880:198169`, `7880:198292`, `7880:198412`, `7880:198533`, `7880:198645`, `7880:198747`, `7880:198849`, `7880:198951`, `7880:199053`, `7880:199155`.

Narrow (640 wide, in the narrow column x 1560):

| Node | Label | Frame | Size |
|---|---|---|---|
| `7880:200435` | 20a | Admin Tournaments / Match — Team sheets, Emergency contact control, Narrow | 640 x 1174 |
| `7880:200541` | 20d | Admin Tournaments / Match — Show emergency contact, reason entered, Narrow | 640 x 1174 |
| `7880:200673` | 20f | Admin Tournaments / Match — Emergency contact shown, Narrow | 640 x 1486 |
| `7880:200798` | 20g | Admin Tournaments / Match — No emergency contact held, Narrow | 640 x 1282 |
| `7880:200911` | 20h | Admin Tournaments / Match — You can’t view this, Narrow | 640 x 1266 |

Label nodes: `7880:200482`, `7880:200588`, `7880:200720`, `7880:200845`, `7880:200958`.

What each shows:

- **20a**: the match page (coordinator shell): match header, then a "Team sheets" card with the line "Use Emergency contact only for a match-day injury. Every time you use it, it is recorded.", the two sheets (username, shirt number, an **Emergency contact** button on every row), and "Players are shown by username only. Nothing else about a player appears here."
- **20b to 20e**: the dialog "Show emergency contact" on the scrim: the plain sentence, the player (username and team), the Reason box, Cancel and Show. Empty: Show off; too short: error line "Write at least 5 characters so the log says why." and Show off; entered: Show on; loading: "Showing…" off.
- **20f**: the contact panel opens under the player's row: "Emergency contact for kai_9", name, relationship, phone, **Hide** and "Hides in 0:48", and the footnote about nothing being kept. On narrow the phone also has a **Call +44 7700 900123** button (tap to call), and the facts stack.
- **20g**: "No emergency contact is held for this player. It was never given, or it has been released." with Close. The API returns null fields only for a released row; a released player is no longer cleared, so in practice the API answers 404 first (20i). The state is drawn because the brief asks for it.
- **20h**: "You can’t view this" (role refusal, 403).
- **20i**: "That player isn’t on this match’s team sheet." (the API's 404 text) with a line that they may have been taken off the sheet or are no longer cleared.
- **20j**: "This tournament isn’t taking match changes right now." (the API's 409 text; the reveal works while a tournament is open or running).
- **20k**: "Something went wrong" with Try again. It does not say nothing was recorded: the log row is written before the contact is returned, so a failed response can still leave a row.
- **20l**: the row after hiding, with "Hidden. Showing it again is recorded again."

## 3. What was reused, and what is new

Reused as they are: the shipped Staff list (`7843:180141`), Add role (`7843:180402`) and Edit role (`7843:180579`) frames of TRN-4C, cloned and edited; the shipped Edit role frame with its four cards (`6907:34127`, whose old `ARCHIVED Content` layer was left out of the clones); the Admin Shell instance and the coordinator shell; the Pill (tone swapped by variant), Button (Primary, Neutral large and small, Primary and Secondary disabled), the dialog frame, header, divider, footer, the scrim and the `elevation/overlay` style of `7848:179807`; the match header of the Result frames; the "Team sheets" look of `7845:179306`; the narrow admin page of `7846:180667`. Shell instances were resized to the frame height where a frame is taller than 1184.

New, from tokens only: the role option rows with the five sentences, the "current" marker and the picker footer note; the inline contact panel (green-tint, a countdown and Hide), the refusal panels with the alert dot, the reason box with its three states and the counter; the player row with the control. No component and no variable was added.

## 4. Checks

- **Hash checks** (the recipe of the older recorded values, such as `1857274486`, is not written down anywhere in `docs/`, so I took my own baseline before the first edit: FNV-1a over the id strings of the page's top-level nodes in order). Before and after: the first 3412 top-level ids `9d135536`, the first 3311 `24130efe`, the first 3119 `c6b26dec`, and the section's first 247 children `43ed7506`: all unchanged. The top-level count went from 3412 to 3425; the 13 extra nodes are "Settings — ..." frames from another session, none from this pass (all 50 of mine are children of the section). The older recorded hashes (admin `1857274486`, Sports Hub `a33a8789`) were not recomputed because the recipe is not documented.
- **Existing frames did not move.** No existing node was edited, moved, renamed or deleted; the only existing node changed is the section, resized from 5940 x 81052 to 5940 x 107378 (position unchanged). No `ARCHIVED` backups were needed. Per-100-block counts were not compared (a whole-page `findAll` fails in the tool; the same gap the earlier reports name).
- **Contrast**: every text node in the 25 frames (1,263; texts behind a scrim were checked on the frame they were cloned from) against its effective background, alpha-composited. Nothing is below 4.5:1 (3:1 at 24px and up) except the labels of four disabled buttons ("Save", "Show", "Show", "Showing…") and the text of the disabled role field in 19h ("Admin" and its caret), all 4.35:1: the shipped disabled look, which WCAG exempts. No red text; the alert red is used only for the dot.
- **Overflow and clipping**: every text was compared with its frame and with each clipping ancestor; none found.
- **Names and duplicates**: every frame and layer I made has a proper name; five inherited logo frames ("Frame 5747") in the narrow clones were renamed "Logo". Generic names remain only inside component instances (the shipped Admin Shell, 204 nodes), which a pass on frames cannot rename. No two frames in a column share a name.
- **Looked at**: 19a, 19b, 19c, 19d, 19f, 19g, 19h, 20a, 20c, 20d, 20f, 20i and the narrow 20d and 20f were opened as screenshots; the other 11 frames were checked by the scans above and by their build output.
- Marking frames "Ready for dev" is not possible through the plugin API, as in TRN-4C; the section name stays `TOURNAMENT (phase 4)`.

## 5. What could not be matched, and choices to check

1. **No narrow Staff frames** (no narrow Admin Shell exists; the same gap TRN-4C and TRN-3D2 name). Item 19 is desktop only.
2. **The five sentences are written in the second person** ("As an editor you can...") because they are email sentences. They are drawn verbatim in the pickers as the brief asks; TRN-4D may want a shorter picker form.
3. **Super admin spelling.** The shipped Staff frames say "Superadmin" (and the shipped Edit role callouts "superadmin"); the new frames say "Super admin" (the API label and the brief). The two callouts in 19g and 19h were changed to "super admin"; the shipped frames were not touched.
4. **The vetting card** is the shipped one. Its copy ("a real-world DBS/background check") was not changed.
5. **The admin viewer's own row** (Tobi Adewale in 19b) is locked like the other admins: under the decision an admin cannot change an admin account, including their own. Own password and two-factor stay on the profile page.
6. **A super admin's view of the reveal** is the same page in the full shell; no frame was drawn for it, and none for an admin.
7. **Rank order in the picker** is Editor, Moderator, Tournament coordinator, Admin, Super admin (the API list order is different: editor, moderator, superadmin, tournament_coordinator, admin).
8. **Not drawn**: Dark mode (fills and strokes are variable-bound, so Dark should follow; not checked), a tablet width, narrow versions of 20b, 20c, 20e, 20i, 20j, 20k and 20l, and the reveal on the "Enter a result" page (its team sheet panel is an edit control, and the control would crowd it; the match page is the home).
9. **Sample data is not one story with the TRN-4C frames:** Sam Taylor is the coordinator everywhere, as in 1b.

## 6. For TRN-4D

Build from these frames. Where the API differs from a frame the API wins and the difference goes in the TRN-4D report. The frames assume: the staff list and forms read the viewer's role and offer five roles to a super admin and three to an admin; admin and super admin rows are locked for an admin (the API refuses both after #803, and the `actionsAllowed` hint on each `GET admin/staff` row says what a row allows, so the Console reads it and does not guess); the vetting card is for a super admin only; the reveal is a `POST` with a reason, never cached and never kept in state after it is hidden; the 404 and 409 texts above come from the API.
