# TRN-3B: tournament players and clearance frames (Figma and docs only)

Branch `trn-3b-tournament-player-clearance-figma`, from `origin/main` `4d38ea5`, then merged with `origin/main` `85c6136` (TRN-2D3). Figma file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, new section `TOURNAMENT (phase 3)` (`7820:169720`). Decision Log #764, register row B-399 (this pass, now built) and B-400 (the code follow-up, TRN-3C, still planned), Section 317.

No application code, test, migration, route or copy in the app was changed. Only files under `docs/` changed. The frames draw the API of TRN-3A (Decision Log #746 to #757, `docs/trn-3a-report.md`) and use the shipped tokens and components, so every fill and stroke is bound to a "Soccernity Theme" variable (the three emails use literal colours, as the shipped email frames do). No new colour.

## 1. What was drawn

108 frames and 2 note boxes in one new section, 110 top-level children, 43 of them mobile. Every group of frames has a text label 44px above it in the style of the TRN-2B labels ("Label — 7 · ..."). Frames sit in columns of the section: desktop x 0, mobile x 1520, notes x 1970, emails x 2450, admin x 3300. The section was resized to 4840 x 53831 and holds 11,864 nodes. Every frame name starts with `Tournament players / ` (web, email and notice frames) or `Admin Tournaments / ` (admin frames); the tables below drop the prefix to stay short.

The feature is general. No frame says "Under-18", Nigeria or Lagos, none assumes a player has a guardian, and the maximum age and start date are sample tournament data. The Riverside Community Cup (maximum age 17, start 14 March 2027, so "born on or after 15 March 2009") is the minor example; the Highland Grassroots Cup (adult, "born on or after 6 June 1991") is the adult-player variant, with its own consent screens. Sample usernames only (`kai_9`, `mia_keeper`, ...); no real name, age or date of birth appears anywhere except the two allowed places: the player's own "born on or after" line and the admin review's date of birth.

Status chips use the exact vocabulary: Added; Awaiting age proof; Awaiting guardian; Awaiting player; Cleared; Consent withdrawn; "Can't play in this tournament" (a sentence only, no reason shown to the manager); Removed.

### Frame numbers from the brief

| # | Brief item | Where |
|---|---|---|
| 1 | Players section on an approved entry (list, status chips, Add players, remove with confirmation, resend with its rate-limit message, empty state, cleared count) | Manager — Players, 12 frames |
| 2 | Add players (active roster, already added shown as added, optional guardian phone with its hint, the one refusal, success, tournament closed, nothing left) | Manager — Add players, 10 frames |
| 3 | "This player's guardian can't be asked yet." | Manager — Players, guardian cannot be asked yet |
| 4 | My tournaments, with the prominent "born on or after" line | Player — My tournaments, populated and empty |
| 5 | Upload your age proof, ten states | Player — Age proof, 20 frames |
| 6 | Adult consent with Withdraw and its confirmation | Player — Adult consent, 8 frames |
| 7 | Awaiting guardian | Player — Awaiting guardian |
| 8 | Guardian Approve, no sign-in | Guardian — Approve, 14 frames |
| 9 | Guardian Withdraw | Guardian — Withdraw, 6 frames |
| 10 to 12 | Three emails, plus the in-app notice rows | Email frames, Notification Centre / Tournament player notices |
| 13 | Public squad | Public — Area team list, 8 frames and one note |
| 14 | Age proofs queue | Admin — Age proofs queue, 5 frames, and the two Tournaments lists |
| 15 | Review | Admin — Review, 6 frames |
| 16 | Players on an entry | Admin — Entry players, 2 frames |
| 17 | Show player names switch | Admin — Detail, Show player names, 4 frames |

## 2. Node ids

### Manager — Players section (web) (12 frames)

| Node | Frame |
|---|---|
| `7821:169849` | Manager — Players, populated / Desktop |
| `7821:170090` | Manager — Players, populated / Mobile |
| `7821:170252` | Manager — Players, empty / Desktop |
| `7821:170387` | Manager — Players, empty / Mobile |
| `7821:170434` | Manager — Players, remove confirmation / Desktop |
| `7821:170606` | Manager — Players, remove confirmation / Mobile |
| `7821:170693` | Manager — Players, guardian link sent again / Desktop |
| `7821:170867` | Manager — Players, guardian link sent again / Mobile |
| `7821:170956` | Manager — Players, guardian link rate limit / Desktop |
| `7821:171131` | Manager — Players, guardian link rate limit / Mobile |
| `7821:171221` | Manager — Players, guardian cannot be asked yet / Desktop |
| `7821:171391` | Manager — Players, guardian cannot be asked yet / Mobile |

### Manager — Add players (web) (10 frames)

| Node | Frame |
|---|---|
| `7821:172920` | Manager — Add players, roster list / Desktop |
| `7821:173121` | Manager — Add players, roster list / Mobile |
| `7821:173234` | Manager — Add players, refusal / Desktop |
| `7821:173440` | Manager — Add players, refusal / Mobile |
| `7821:173558` | Manager — Add players, success / Desktop |
| `7821:173755` | Manager — Add players, success / Mobile |
| `7821:173864` | Manager — Add players, tournament closed / Desktop |
| `7821:174070` | Manager — Add players, tournament closed / Mobile |
| `7821:174188` | Manager — Add players, nothing left to add / Desktop |
| `7821:174312` | Manager — Add players, nothing left to add / Mobile |

### Player — My tournaments and Awaiting guardian (web) (6 frames)

| Node | Frame |
|---|---|
| `7822:171139` | Player — My tournaments, populated / Desktop |
| `7822:171327` | Player — My tournaments, populated / Mobile |
| `7822:171427` | Player — My tournaments, empty / Desktop |
| `7822:171546` | Player — My tournaments, empty / Mobile |
| `7822:171577` | Player — Awaiting guardian / Desktop |
| `7822:171700` | Player — Awaiting guardian / Mobile |

### Player — Upload your age proof (web) (20 frames)

| Node | Frame |
|---|---|
| `7823:171526` | Player — Age proof, empty / Desktop |
| `7823:171665` | Player — Age proof, empty / Mobile |
| `7823:171716` | Player — Age proof, file chosen / Desktop |
| `7823:171860` | Player — Age proof, file chosen / Mobile |
| `7823:171916` | Player — Age proof, uploading / Desktop |
| `7823:172061` | Player — Age proof, uploading / Mobile |
| `7823:172118` | Player — Age proof, submitted / Desktop |
| `7823:172257` | Player — Age proof, submitted / Mobile |
| `7823:172308` | Player — Age proof, approved / Desktop |
| `7823:172444` | Player — Age proof, approved / Mobile |
| `7823:172492` | Player — Age proof, rejected unreadable / Desktop |
| `7823:172633` | Player — Age proof, rejected unreadable / Mobile |
| `7823:172686` | Player — Age proof, rejected date of birth / Desktop |
| `7823:172827` | Player — Age proof, rejected date of birth / Mobile |
| `7823:172880` | Player — Age proof, file too large / Desktop |
| `7823:173023` | Player — Age proof, file too large / Mobile |
| `7823:173078` | Player — Age proof, wrong file type / Desktop |
| `7823:173221` | Player — Age proof, wrong file type / Mobile |
| `7823:173276` | Player — Age proof, error / Desktop |
| `7823:173424` | Player — Age proof, error / Mobile |

### Player — Adult consent (web) (8 frames)

| Node | Frame |
|---|---|
| `7824:172816` | Player — Adult consent, ask / Desktop |
| `7824:172977` | Player — Adult consent, ask / Mobile |
| `7824:173050` | Player — Adult consent, approved / Desktop |
| `7824:173171` | Player — Adult consent, approved / Mobile |
| `7824:173204` | Player — Adult consent, withdraw confirmation / Desktop |
| `7824:173328` | Player — Adult consent, withdraw confirmation / Mobile |
| `7824:173364` | Player — Adult consent, withdrawn / Desktop |
| `7824:173481` | Player — Adult consent, withdrawn / Mobile |

### Guardian — Approve for this tournament (no sign-in) (14 frames)

| Node | Frame |
|---|---|
| `7824:173510` | Guardian — Approve, ask / Desktop |
| `7824:173571` | Guardian — Approve, ask / Mobile |
| `7824:173633` | Guardian — Approve, validation errors / Desktop |
| `7824:173706` | Guardian — Approve, validation errors / Mobile |
| `7824:173780` | Guardian — Approve, error saving / Desktop |
| `7824:173845` | Guardian — Approve, error saving / Mobile |
| `7824:173911` | Guardian — Approve, loading / Desktop |
| `7824:173927` | Guardian — Approve, loading / Mobile |
| `7824:173944` | Guardian — Approve, link expired or used / Desktop |
| `7824:173961` | Guardian — Approve, link expired or used / Mobile |
| `7824:173979` | Guardian — Approve, approved / Desktop |
| `7824:173996` | Guardian — Approve, approved / Mobile |
| `7824:174014` | Guardian — Approve, declined / Desktop |
| `7824:174031` | Guardian — Approve, declined / Mobile |

### Guardian — Withdraw (no sign-in) (6 frames)

| Node | Frame |
|---|---|
| `7824:174049` | Guardian — Withdraw, confirm / Desktop |
| `7824:174069` | Guardian — Withdraw, confirm / Mobile |
| `7824:174090` | Guardian — Withdraw, done / Desktop |
| `7824:174107` | Guardian — Withdraw, done / Mobile |
| `7824:174125` | Guardian — Withdraw, link expired or used / Desktop |
| `7824:174142` | Guardian — Withdraw, link expired or used / Mobile |

### Public — area team list with squad (8 frames)

| Node | Frame |
|---|---|
| `7824:174160` | Public — Area team list, squad shown / Desktop |
| `7824:174328` | Public — Area team list, squad shown / Mobile |
| `7824:174410` | Public — Area team list, squad empty / Desktop |
| `7824:174573` | Public — Area team list, squad empty / Mobile |
| `7824:174650` | Public — Area team list, squad collapsed / Desktop |
| `7824:174809` | Public — Area team list, squad collapsed / Mobile |
| `7824:174882` | Public — Area team list, names off / Desktop |
| `7824:175031` | Public — Area team list, names off / Mobile |

### Emails and in-app notices (5 frames)

| Node | Frame |
|---|---|
| `7825:173768` | Email — guardian-tournament-consent |
| `7825:173814` | Email — guardian-tournament-consent-given |
| `7825:173860` | Email — guardian-tournament-consent-withdrawn |
| `7825:173886` | Notification Centre / Tournament player notices / Desktop |
| `7825:174103` | Notification Centre / Tournament player notices / Mobile |

### Admin Console — Tournaments tab (19 frames)

| Node | Frame |
|---|---|
| `7827:173898` | Admin — Age proofs queue, populated |
| `7827:174161` | Admin — Age proofs queue, filtered by tournament |
| `7827:174374` | Admin — Age proofs queue, empty |
| `7827:174550` | Admin — Age proofs queue, loading |
| `7827:174795` | Admin — Age proofs queue, error |
| `7827:174974` | Admin — Tournaments list, Moderator, with the Age proofs tab |
| `7827:175217` | Admin — Tournaments list, Editor, no Age proofs tab |
| `7828:174765` | Admin — Review, opened |
| `7828:174959` | Admin — Review, approving |
| `7828:175154` | Admin — Review, rejecting, reason chosen |
| `7828:175362` | Admin — Review, rejecting, reason menu open |
| `7828:175581` | Admin — Review, someone else already decided |
| `7828:175777` | Admin — Review, file could not be loaded |
| `7828:175969` | Admin — Entry players, populated, editor |
| `7828:176220` | Admin — Entry players, empty |
| `7828:176390` | Admin — Detail, Show player names, off |
| `7828:176604` | Admin — Detail, Show player names, confirmation |
| `7828:176842` | Admin — Detail, Show player names, on |
| `7828:177056` | Admin — Detail, Show player names, hidden for moderator |

Two note boxes sit beside the frames they explain: `NOTE — Squad control appears only when the tournament shows player names` (`7824:175094`) and `NOTE — Notice audience` (`7825:174231`). The emails and notice rows are also covered by the list in section 4.

## 3. Backups, and what was not edited

No existing node was edited, moved, renamed or deleted, so there are no `ARCHIVED —` backup frames: every new frame is a clone of a shipped frame (the Admin Shell frame `7787:170349`, the Tournaments list and Detail frames, the TRN-2B public area page, the roster guardian approval page, the shared email frame `7710:148108`, the web navbars `7780:164592` and `7780:164765`, the guardian top bars `7588:123545` and `7588:123570`) or is built from library components. The Admin Shell was not edited; the Age proofs tab is drawn as a tab row inside the Tournaments content, so the shell's twelve rows, the nav order and the per-role shell are unchanged. A page backup was not made because nothing existing was touched; the hash checks below show that.

## 4. Strings marked "pending legal review"

Every string a guardian or a child reads is marked inline in the frame with the tag ` [COPY PENDING LEGAL REVIEW]`, the way the earlier guardian frames mark theirs. The tag is part of the frame text and has to be dropped by TRN-3C, which will carry these strings into `docs/pending-copy-manifest.md` as it builds them. Organiser and staff copy (the manager's Players section, the Add players states, the whole Admin Console group) is not marked. Where the same sentence appears on desktop and mobile it is listed once.

**My tournaments (player).** "The tournaments your team's manager has put you forward for." | "You can play in this tournament if you were born on or after [date]" (every row) | "We need to check your age proof before you can play." | "You need to say yes to playing in this tournament." | "We've emailed your guardian. You can play once they say yes." | "You're cleared to play in this tournament." | "You withdrew your consent. Ask your team's manager if you want to play again." | empty state: "When your team's manager puts you forward for a tournament, it shows here."

**Awaiting guardian.** "Waiting for your guardian" and its explanation line.

**Upload your age proof.** "A photo or PDF of an official document that shows your date of birth, such as a birth certificate, passport or school record." | "JPEG, PNG, WebP or PDF, up to 5 MB." | "Only Soccernity staff see it, and it is deleted once it has been checked." | "Choose a photo or PDF of your document, or drop it here." | "Uploading… 60%" | "We've got your document" | "A member of staff will check it. We'll tell you the result here." | "Your age proof is approved" | "We've deleted your document. You don't need to do anything else for this step." | "We couldn't accept your document" | the five rejection sentences: unreadable "We could not read your document. Please send a clearer photo or scan."; name does not match; date of birth does not match "The date of birth on your document does not match your account. If your account's date of birth is wrong, please contact us through the Contact Us page."; not a document; other (the reject-reason sentences are drawn for unreadable and date of birth; the other three would repeat the same layout and are not redrawn; their sentences are not drawn and need writing, for legal review, in TRN-3C) | file too large "This file is too large. Please send a JPEG, PNG, WebP or PDF file of 5 MB or less." | wrong file type "This file type can't be used. Please send a JPEG, PNG, WebP or PDF file of 5 MB or less." | error "We couldn't upload your document. Please try again."

**Adult consent.** "Say yes to playing in Highland Grassroots Cup" | "Northgate Rovers has put you forward to play in Highland Grassroots Cup, a grassroots tournament on Soccernity. It is up to you to say yes." | the five statements: "You may play in this tournament for this team." | "If the tournament shows player names, your public username, results and statistics may appear on this tournament's pages inside Soccernity's Grassroots area." | "The emergency contact you give will be kept and used only for this tournament." | "No medical details are collected." | "You can withdraw at any time. Your name comes down straight away, and results stay as "player withdrawn"." | "Who should we call in an emergency while you are playing in this tournament?" | "Nothing changes unless you approve. You can withdraw at any time." | "You said yes to playing in Highland Grassroots Cup" | "Withdraw your consent?" and "Your username comes down from this tournament's pages straight away, and the emergency contact you gave is deleted. Results stay as "player withdrawn"." | "You've withdrawn your consent" and "Your username has come down from this tournament's pages. Ask your team's manager if you want to play again."

**Guardian — Approve.** "Can kai_9 play in Riverside Community Cup?" | "kai_9 has been put forward by Millside United to play in Riverside Community Cup, a grassroots tournament on Soccernity. It is up to you to say yes." | the five statements, in the guardian's words ("Your child may play in this tournament for this team." | "If the tournament shows player names, your child's public username, results and statistics may appear on this tournament's pages inside Soccernity's Grassroots area." | "The emergency contact you give will be kept and used only for this tournament." | "No medical details are collected." | "You can withdraw at any time. Your child's name comes down straight away, and results stay as "player withdrawn".") | "Who should we call in an emergency while kai_9 is playing in this tournament?" | footnote "Nothing changes unless you approve. You can withdraw at any time." | validation errors "Enter a name." "Enter a relationship." "Enter a phone number with digits, spaces and an optional + at the start." | "Couldn't save your answer. Please try again." | "This link can't be used" and "This link has expired or has already been used." | "Thank you. You approved this" and "kai_9 can play for Millside United in Riverside Community Cup. We've emailed you a link in case you want to withdraw later." | "You did not approve this" and "kai_9 will not play in this tournament for this team. Nothing else changes on their account."

**Guardian — Withdraw.** "Withdraw kai_9 from Riverside Community Cup?" and "If you withdraw, kai_9's name comes down from the tournament pages straight away and the emergency contact you gave is deleted. Results stay as "player withdrawn"." | "kai_9 has been withdrawn" and "Their name has come down from the tournament pages. We've emailed you to confirm." | dead link "This link has expired or has already been used."

**Emails.** `guardian-tournament-consent`: title and the opening paragraph "kai_9 has been put forward by their team, Millside United, to play in Riverside Community Cup, a grassroots tournament on Soccernity. It is up to you to say yes." | "If you approve:" and its list | "You will be asked for an emergency contact. We do not ask for medical details." | the last paragraph ("The link works for 14 days. Nothing changes unless you approve. If you did not expect this, choose "I do not approve" on the page, or ignore this email."). `guardian-tournament-consent-given`: "You approved kai_9 playing in Riverside Community Cup" | "You have approved kai_9 playing for Millside United in Riverside Community Cup." | "What you approved:" and its list | "If you change your mind, you can withdraw at any time." | "The link does not expire. Keep this email if you may need it." `guardian-tournament-consent-withdrawn`: "You withdrew kai_9 from Riverside Community Cup" | "You have withdrawn kai_9 from Riverside Community Cup, where they were playing for Millside United." | "Their name has come down from the tournament pages, and the emergency contact you gave has been deleted. Results stay as "player withdrawn"." | "If you did not mean to do this, contact support@soccernity.com."

**Notice rows (player-facing).** "Millside United put you forward for Riverside Community Cup" | "Your age proof for Riverside Community Cup wasn't accepted" (with the reason sentence) | "Your age proof for Riverside Community Cup was approved" | "Your consent to play in Highland Grassroots Cup was withdrawn". The manager's "consent withdrawn" row is organiser copy and is not marked.

80 distinct marked strings were counted by script over the desktop and one-off frames; the mobile frames repeat them.

## 5. What could not be matched, and choices to check

- **Decline versus "I do not approve".** The brief says the guardian page has Approve and Decline. The shipped email wording (kept as the shipped template has it) says choose "I do not approve". The page button reads "Decline"; the email is unchanged. One of them should change in TRN-3C.
- **"Awaiting player".** Drawn exactly as in the vocabulary, on an adult player's own screen and on the manager and admin lists.
- **File refused, size versus type.** The API has one combined refusal message. The two frames add a specific lead sentence and end with the API sentence; TRN-3C should confirm whether the API will return two codes.
- **Reject reason sentences.** Five reasons exist; only "unreadable" and "date of birth does not match" are drawn as player screens (the three others would repeat the same layout). The admin reason selector lists all five.
- **Chips.** Sentence-case chips (not the uppercase badges of other lists) so the eight statuses read as the brief writes them.
- **Age proofs tab.** Drawn as a tab row inside the Tournaments content, so the Admin Shell is untouched. The editor frame shows no tab.
- **Mobile admin.** Not drawn: the Admin Console is desktop only.
- **The emails** are tagged inline with the pending-legal-review mark; the shipped email frames carry no tag, so the three differ from their neighbours.
- **Ready for dev** cannot be set through the plugin API, so nothing is marked ready; the section is named without "IN PROGRESS" because every frame is finished.
- **Light mode only.** No Dark check, as in the earlier passes.
- **Sample phone numbers** are neutral placeholders; "Dana Whitfield" is a sample guardian name typed into the emergency contact form.
- **Squad control.** The public squad is a "Show squad" / "Hide squad" control on each team row that expands in place; a link to a separate page is an equal option for TRN-3C. It appears only when the tournament shows player names; no avatar, age or other detail is drawn.
- **Relationship label.** "Relationship to your child" is kept from the roster guardian page; TRN-3C may prefer "the player" for a general feature.
- **Audit.** 20 text nodes under 12px and 20 unbound fills are the "Soccernity" wordmark in the cloned guardian top bar of the 20 guardian frames, the same node the shipped guardian frames carry. The 51 nodes named "Placeholder" are input placeholder text, not image placeholders. No duplicate frame name, no clipped text, no overflowing child. Contrast was scripted over 1,913 solid-coloured text nodes against the nearest solid ancestor fill: the lowest is 4.12, the white "!" glyph on the alert red in the error lines (26 nodes, as in the TRN-2D2 audit); every other text node is 4.5 or more.

## 6. Standing checks

Taken over the original prefixes, as in the TRN-2B and TRN-2D2 reports. The pass started on `origin/main` `4d38ea5`; `origin/main` then gained TRN-2D3 (#760 to #763, Section 316), so this was first written as #760 and Section 316 and renumbered to #764 and Section 317 after merging `main`.

| Check | Baseline | After |
|---|---|---|
| Top-level count, page `0:1` | 3392 | 3393 (3392 + the new section `7820:169720`) |
| Admin hash (djb2-xor over the first 2028 ids, `7230:71662` filtered out) | 1857274486 | 1857274486 |
| Sports Hub hash (FNV-1a, comma separated, first 2057 ids) | `a33a8789` | `a33a8789` |
| FNV-1a over the first 3119 ids | `4935abe4` | `4935abe4` |
| FNV-1a over the first 3311 ids | `92b10762` | `92b10762` |
| Per-100-block descendant counts (instances not entered), 34 blocks over the first 3311 ids | not recorded before the pass (see below) | block 400 is 13063, the value TRN-2D2 left it at |

The per-100-block baseline was not recorded before this pass started, so there is no number-by-number comparison. What supports "nothing existing changed": the id hashes above are identical, the pass only cloned and created nodes inside a new section (a clone leaves its source untouched), and block 400, the one block TRN-2D2 changed, is exactly at its post-TRN-2D2 value. The counts taken now, for the next pass to compare against: 27782, 30674, 7664, 8253, 13063, 4931, 8509, 7584, 5900, 5814, 4644, 4783, 6364, 5028, 3956, 10359, 3868, 6697, 6633, 6508, 31165, 20204, 13766, 14664, 6228, 7524, 6073, 7525, 3681, 1192, 2077, 5181, 2613, tail 364.

**Admin Shell sweep.** The 19 Admin Shell instances in the new section all show the twelve nav rows in order (Contest and Settings carry a trailing space in their text, as in the shipped shell). A sweep of every Admin Shell instance on the whole page (396 in TRN-2D2) timed out in the plugin on this 139,000-node page and was not completed; nothing in this pass edits an existing instance.

**Temporary nodes.** The two text nodes that held the builder code (`_lib`, `_lib2`) were deleted from the section before the end.

## 7. Open for TRN-3C and the founder

- TRN-3C builds the web and admin screens from these frames (B-400); the guardian pages live at `/guardian-consent/tournament` and `/guardian-consent/tournament/withdraw`.
- The pending-legal-review strings above go into `docs/pending-copy-manifest.md` when TRN-3C carries them into code.
- The questions TRN-3A left open (whether B-206 covers age-proof files, whether reviewers need child-safety vetting, what happens to a contact on a withdrawn entry) are not answered by frames.
- The Build Plan docx has no #764 row; the docx is not edited here.
