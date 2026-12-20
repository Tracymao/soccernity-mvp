# A33-B: Figma frames for follow requests, fixture confirmations and withdraw, deletion cancelled, the admin deletion wait, and the emails

Date 2026-12-19. Decision Log #951, register Section 492. Branch `figma/a33-follow-fixtures-deletion-admin-emails`. Pull request into `main`, not merged. No code changed; the only repo files are this report, the register section and the status-log bullet. File `weZWWqggy9j13eX8bhFgs6`, page `0:1`.

**Counts:** frames drawn 42 (84 new top-level nodes with their 42 label text nodes); frames edited 21 (2 in place for the deletion confirmation, 19 admin status edits); groups reached 3 of 3; standing hash before 3527024778, after 3527024778; top-level count before 4538, after 4622 (4538 + 84); opened both 15 (13 drawn + 2 edited); measured 12 (11 drawn + 1 edited); rule only 29; not reached 0 frames (a few checks not done, see the last list).

**Dev numbers seen on `main`** (first fetch `fae09c5`: last Decision Log #948, last register Section 489, last B-ID B-490; after the merge on 2026-12-20, `0354d9b`: last Decision Log **#950**, last register Section **491**, last B-ID **B-492**). A33-A is #946 / Section 487 (screens in `docs/screens/a33/`, 16 PNGs). This pass first took #949 / Section 490 and was renumbered to **#951 / Section 492**, no B-ID, when #949 and #950 landed on `main`.

## Redrawn after A33-C (2026-12-20)

A33-C (#950, Section 491) changed the code after these frames were drawn, so ten of the 42 frames were redrawn in place (same ids, same positions; only their heights changed). Saved as Figma version `A33-B redraw for A33-C`.

- **Waiting-fixture frames** (`8277:261832`, `8277:262214` withdraw button; `8276:261571`, `8277:262300` withdraw confirm; desktop and mobile). The "Start match" and "The match has already been played. Log the result" buttons were removed, Withdraw this fixture stays. The lede was "When the match kicks off, start it here. You'll be able to log the score while it's in play." and is now "This fixture is waiting for the organiser of Ikorodu Rangers to accept it. You can start it once they have." The cancel confirm frames (`8277:261680`, `8277:262124`) keep Start match and Log the result: they show an accepted fixture, where the code is unchanged.
- **Withdraw confirm sentence** (`8276:261718` and the mobile twin): old "Withdraw this fixture? It’s removed for both teams, and Ikorodu Rangers’s organiser is told." new "Withdraw this fixture? It’s removed for both teams, and the organiser of Ikorodu Rangers is told."
- **Decline confirm sentence** (`8282:262336`, `8282:262502`): old "Decline this fixture? It will be removed for both teams, and Surulere United’s organiser is told." new "Decline this fixture? It will be removed for both teams, and the organiser of Surulere United is told."
- **Empty fixtures card** on the six team page frames that show it (`8282:262087`, `8285:262216`, `8285:262634` desktop and their mobile twins): the body line wraps at 420 px (`.grassroots-empty__body { max-width: 420px }`). It was one long line before. The A33-C decline shots are full height, so this was the first time the part of the page below the fold could be compared; mobile was already wrapping and is unchanged.
- **Measured against the A33-C shots** (`docs/screens/a33c/`, same method as above): waiting fixture and withdraw confirm, desktop: every row within 1 px. Mobile: the first five rows within 1 px; from the fixture card down every row is a constant -14 px, because the A33-C mock's date "Saturday 12 September · 15:00" wraps to two lines on 390 and the frame's sample date "Friday 12 February · 15:00" does not. The rest of the offsets are the same from row to row, so I left the sample date. Decline confirm, desktop: from "Fixtures waiting for you" down, rows within 3 px (the decline sentence -1.5, buttons 0, "No fixtures yet" -1, its body -2.5, its button -3); above that the A33-C mock is a different team (Players "Couldn’t load this team’s players" against the frame's "No players on this team yet"), so those rows are not comparable. Mobile: the last rows within 1 px. The frames stay on the A33-A mock team (Ikorodu Rangers, the other team's organiser view), so the sentence names Surulere United where the A33-C shot names Ikorodu Rangers.
- Standing numbers after the redraw: hash 3527024778; count 4622; queue 1100x620; 0 overlaps; 0 text under 12 px in the ten frames; 0 old wording left in the 42 frames ("Start match" remains only in the two cancel confirm frames).

## Counting convention for the standing check

- Hash: every top-level child of `0:1` except `7230:71662`, the first 2027 ids in page order, joined with no separator, `h = ((h << 5) + h ^ code) >>> 0` from 5381. Before 3527024778, after 3527024778. No existing node moved, so the first 2027 ids are unchanged.
- Count: every top-level child of page `0:1`, frames and label text nodes both. I read **4538** at the start, not the 4516 in the brief: 22 frames were appended after the founder's check. After: **4622** = 4538 + 42 frames + 42 labels. The 84 new nodes are the last 84 children in page order.
- Queue `5794:8710` is still 1100 x 620.
- Figma saves: `A33 group 1` (2434745049505321639), `A33 group 2` (2434758699960394819), `A33 group 3` (2434764725812258124).

## Frames drawn (42)

Every frame has a `Label — <name>` text node 48 px above it (or above its wrapped label), at its own x. "Shot" is a Dev screenshot in `docs/screens/a33/`; "rule only" means drawn from the code and the CSS, no Dev shot exists.

| Id | Name | Size | Position | Base cloned | Shot |
| --- | --- | --- | --- | --- | --- |
| `8271:261442` | Profile — Other User — Requested — Desktop (A33-B) | 1440x900 | 3980, 292000 | `7016:59292` | `requested-line-1280.png` |
| `8271:262319` | Community — Profile — Other User — Requested — Mobile (A33-B) | 390x844 | 5520, 292000 | `7016:60071` | `requested-line-390.png` |
| `8282:262087` | Grassroots — Team Page — Fixtures waiting, decline confirm — Desktop (A33-B) | 1440x1167 | 19860, 38901 | `7587:123264` | `decline-confirm-1280.png` (A33-C) |
| `8282:262342` | Grassroots — Team Page — Fixtures waiting, decline confirm — Mobile (A33-B) | 390x1296 | 10410, 41646 | `7587:123490` | `decline-confirm-390.png` (A33-C) |
| `8277:262124` | Grassroots — 6 Fixture Manage (Cancel confirm) — Mobile (A33-B) | 390x978 | 5490, 35600 | `6377:17724` | `cancel-confirm-390.png` |
| `8277:261680` | Grassroots — 6 Fixture Manage (Cancel confirm) — Desktop (A33-B) | 1440x925 | 20800, 32800 | `6372:17141` | `cancel-confirm-1280.png` |
| `8277:261832` | Grassroots — 6 Fixture Manage (Withdraw button) — Desktop (A33-B) | 1440x648 | 22340, 32800 | `6372:17141` | `waiting-fixture-1280.png` (A33-C) |
| `8277:262214` | Grassroots — 6 Fixture Manage (Withdraw button) — Mobile (A33-B) | 390x662 | 6480, 35600 | `6377:17724` | `waiting-fixture-390.png` (A33-C) |
| `8276:261571` | Grassroots — 6 Fixture Manage (Withdraw confirm) — Desktop (A33-B) | 1440x770 | 19260, 32800 | `6372:17141` | `withdraw-confirm-1280.png` (A33-C) |
| `8277:262300` | Grassroots — 6 Fixture Manage (Withdraw confirm) — Mobile (A33-B) | 390x824 | 7470, 35600 | `6377:17724` | `withdraw-confirm-390.png` (A33-C) |
| `8288:262603` | Community — Home Feed — Deletion cancelled banner — Desktop (A33-B) | 1440x900 | -48225, -9308 | `7761:157320` | `deletion-cancelled-banner-1280.png` |
| `8288:262862` | Community — Home Feed — Deletion cancelled banner — Mobile (A33-B) | 390x844 | -3726, 23667 | `7761:158003` | `deletion-cancelled-banner-390.png` |
| `8292:262733` | Admin — User Detail — Waiting for deletion (A33-B) | 1440x1184 | 114140, -11700 | `6647:25540` | the A33-A admin user shot in `docs/screens/a33/` (looked at, not measured) |
| `8294:262858` | Email — sign-up — confirm your email (A33-B) | 680x607 | 14600, 268100 | `7710:147831` | rule only |
| `8294:262879` | Email — sign-up — you already have an account (A33-B) | 680x607 | 15400, 268100 | `7710:147831` | rule only |
| `8294:262900` | Email — account deletion cancelled (A33-B) | 680x679 | 16200, 268100 | `7710:147831` | rule only |
| `8295:262858` | Follow requests — Populated — Desktop (A33-B) | 1440x900 | 26020, 38901 | `7587:123264` | rule only |
| `8295:263115` | Follow requests — Populated — Mobile (A33-B) | 390x844 | 14370, 41646 | `7587:123490` | rule only |
| `8295:263283` | Follow requests — Populated — approved notice — Desktop (A33-B) | 1440x900 | 27560, 38901 | `7587:123264` | rule only |
| `8295:263536` | Follow requests — Populated — approved notice — Mobile (A33-B) | 390x844 | 15360, 41646 | `7587:123490` | rule only |
| `8295:263700` | Follow requests — Populated — declined notice — Desktop (A33-B) | 1440x900 | 29100, 38901 | `7587:123264` | rule only |
| `8295:263953` | Follow requests — Populated — declined notice — Mobile (A33-B) | 390x844 | 16350, 41646 | `7587:123490` | rule only |
| `8296:263245` | Follow requests — Empty — Desktop (A33-B) | 1440x900 | 30640, 38901 | `7587:123264` | rule only |
| `8296:263389` | Follow requests — Empty — Mobile (A33-B) | 390x844 | 17340, 41646 | `7587:123490` | rule only |
| `8296:263444` | Follow requests — Load error — Desktop (A33-B) | 1440x900 | 32180, 38901 | `7587:123264` | rule only |
| `8296:263591` | Follow requests — Load error — Mobile (A33-B) | 390x844 | 18330, 41646 | `7587:123490` | rule only |
| `8297:264272` | Notification Centre — Feed — Follow and fixture rows — Desktop (A33-B) | 1440x1063 | 52723, 28502 | `5640:7815` | rule only |
| `8297:264729` | Notification Centre — Feed — Follow and fixture rows — Mobile (A33-B) | 390x1298 | 54263, 28502 | `5643:8003` | rule only |
| `8285:262216` | Grassroots — Team Page — Fixtures waiting for you — Desktop (A33-B) | 1440x1105 | 21400, 38901 | `7587:123264` | rule only |
| `8285:262469` | Grassroots — Team Page — Fixtures waiting for you — Mobile (A33-B) | 390x1168 | 11400, 41646 | `7587:123490` | rule only |
| `8285:262634` | Grassroots — Team Page — Fixtures waiting, Accepting — Desktop (A33-B) | 1440x1105 | 22940, 38901 | `7587:123264` | rule only |
| `8285:262887` | Grassroots — Team Page — Fixtures waiting, Accepting — Mobile (A33-B) | 390x1168 | 12390, 41646 | `7587:123490` | rule only |
| `8285:263052` | Grassroots — Team Page — Fixture waiting for the other team to accept — Desktop (A33-B) | 1440x900 | 24480, 38901 | `7587:123264` | rule only |
| `8285:263306` | Grassroots — Team Page — Fixture waiting for the other team to accept — Mobile (A33-B) | 390x916 | 13380, 41646 | `7587:123490` | rule only |
| `8277:261980` | Grassroots — 6 Fixture Cancelled — Desktop (A33-B) | 1440x578 | 23880, 32800 | `6372:17141` | rule only |
| `8277:262390` | Grassroots — 6 Fixture Cancelled — Mobile (A33-B) | 390x594 | 8460, 35600 | `6377:17724` | rule only |
| `8300:263632` | Tournament players / Guardian — Approve, approved, withdraw link emailed / Desktop (A33-B) | 1440x900 | 118130, 46890 | `7824:173979` | rule only |
| `8300:263650` | … / Mobile (A33-B) | 390x844 | 119670, 46890 | `7824:173996` | rule only |
| `8300:263668` | Tournament players / Guardian — Approve, link expired or used, new withdraw link button / Desktop (A33-B) | 1440x900 | 118130, 45870 | `7824:173944` | rule only |
| `8300:263689` | … / Mobile (A33-B) | 390x844 | 119670, 45870 | `7824:173961` | rule only |
| `8300:263710` | Tournament players / Guardian — Approve, link expired or used, new withdraw link requested / Desktop (A33-B) | 1440x900 | 120160, 45870 | `7824:173944` | rule only |
| `8300:263729` | … / Mobile (A33-B) | 390x844 | 121700, 45870 | `7824:173961` | rule only |

Where the new frames sit: each group's row, immediately right of its last frame at the same y, with three exceptions that are forced by other things on the page:

- The admin frame `8292:262733` cannot sit right of `6647:25789` (the last User Detail frame): ARCHIVED Settings frames fill x 98600 to 114040 on that row. It is at x 114140, the first free place on the same y, just right of the last archived frame. No archived frame was touched.
- The six Tournament guardian frames would sit inside the `TOURNAMENT (phase 3)` section's bounding box if put right of the last guardian frame. They are placed right of the section's edge (x 118130 and beyond) at the same two rows (y 45870 and 46890), which keeps them clear of the section. They are on the page, not inside the section.
- The 1.6 banner frames are right of their cloned Community frames, which are far from the origin (negative x on one row).

## Frames edited (21)

### Delete Account Done (in place)

- `7762:169460` (desktop). The nested Navbar instance was swapped to header 7 (`2841:4104`, the logged-out bar with Login). The success message `7762:169642`:
  - old: "Your request has been received. You have 30 days to sign back in and cancel before your account is permanently deleted. Taking you to the login page…"
  - new: "Your account is scheduled for deletion. It will be permanently deleted on 19 January 2027 unless you sign back in before then. Taking you to the login page…"
- `7762:169917` (mobile). The top bar instance was swapped to `6793:29280` (header 7, mobile, with Login and the menu), resized to 390. Message `7762:169955`: same old and new text as above. Content padding-top 40 to 44 and gap 24 to 20 so the rows line up with the shot.

### Admin status words (19 text edits, one per frame)

Status row text in the User Detail frames, old to new. Pills were already "Active", "Deactivated" and "Suspended".

- "active" to "Active": frames `6647:25540`, `6647:25789`, `6649:24462`, `6649:24714`, `6920:34766`, `6921:34878`, `6921:35065`, `6921:35255`, `6921:35449`, `6921:35655`, `6921:35894`, `6921:36121`, `6921:36281`, `6921:36445`, `6950:41191`, `7045:63231`, `7045:63341`, `7045:63452` (text nodes `7417:70282`, `70344`, `70430`, `70492`, `70578`, `70654`, `70762`, `70873`, `70963`, `71059`, `71176`, `71292`, `71368`, `71443`, `71521`, `71597`, `71737`, `71880`).
- "suspended" to "Suspended": frame `7417:72245` (text node `7417:72383`).
- No Users list frame that shows statuses exists (`8038:246156` is only the invite-members button frame). The admin Search frame is untouched: the code still shows the raw status there (found by A33-A, not changed). There are no 390 admin frames.

## Numbers compared for the frames with a Dev shot

Dev shots are 2x, 1280 wide for desktop (Figma desktop is 1440, so x shifts +80), 390 for mobile. Row positions were compared as dark-row spans.

- **1.1 Requested** (`8271:261442`, `8271:262319`). Measured against `requested-line-1280.png` and `-390.png`: every row within 1.5 px. The avatar is the default silhouette on a green-tint disc; the Dev shot shows the tint twice (disc and picture), so it is drawn doubled. Button reads "Requested"; the line is "tobi_9 needs to approve your request first."
- **1.2 decline confirm** (`8282:262087`, `8282:262342`). Measured against `decline-confirm-1280.png` and `-390.png`. Desktop: all 15 rows within 1.5 px (back link -1, name +1.5). Mobile: rows down to "Try again" within 2 px, buttons +3, card heading +2. Fixed during measuring: page top padding 31 and back link height 18 (desktop), Players section gap 6, "No players" padding 0/9.5, invite hint wrapped, invite padding-bottom 8.5, waiting section padding-bottom 11.5, opponent text gap 0, ellipsis on the opponent name and venue. The desktop shot is cut at 900 px, so the part of the page below the fold was not compared.
- **1.3, 1.4, 1.5 fixture frames** (eight frames). Measured against the six Dev PNGs: desktop within 1 px, mobile +1 to +2 px. The mobile frames wrap the date full width (code: `.grassroots-fixture` wraps at 560 px and below).
- **1.6 banner** (`8288:262603`, `8288:262862`). Mobile measured against `deletion-cancelled-banner-390.png` within 2 px (about 0.5 after the last nudge, not measured again after it). Desktop: opened against the 1280 shot for structure only (banner 72 high, 24 margin below it), not measured row by row.
- **1.7 deletion confirmation** (edited). Mobile measured against `deletion-confirmation-390.png` within 1.5 px (the back bar was -4.5 before the padding change). Desktop compared by structure only. The desktop frame is 1440 x 2517 against a 900 high shot; its extra height was there before this pass and is left.
- **1.8 admin user detail** (`8292:262733`). Looked at beside the Dev shot; not measured. Text: "Waiting for deletion since 20 December 2026. It is deleted on 19 January 2027 unless the person signs in first." in 14/21 primary; the content block moved down 36.

## Rule-only frames: what each follows

Drawn from the code and the CSS named below; nothing to compare with.

- **Emails (2.1, 2.2, 2.3).** Bodies from `registration-email.service.ts` (`signup-confirm`, `signup-existing-account`, `account-deletion-cancelled`) and the text snapshot. Frame is 680 wide, cloned from the verify-email frame `7710:147831`. Link text uses `https://soccernity.com/…` as the neighbour frames do; the greeting is "Hi [First name]," as in the neighbours. 2.2 button is "Sign in", fallback "If you forgot your password, you can reset it here:" with the forgot-password address. 2.3 button is "Reset my password"; the empty trailing paragraph was removed. Looked at after building: 2.2 and 2.3.
- **3.1 Follow requests** (ten frames: populated, approved notice, declined notice, empty, load error; desktop and mobile). Page main 640 max, rows 12/16 radius 12 on the surface fill, so on the white page the row cards have no visible edge (as in the code). Approve is the primary navy button, Decline the secondary. Notices: "Chidi Okafor now follows you." and "Request declined." sit in the row beside the buttons. Looked at after building: the populated desktop frame.
- **3.2 Notification Centre** (two frames). Cloned from the existing feed frames; four new unread rows (follow request with Approve and Decline, fixture scheduled, accepted, declined) and three earlier rows (follow approved, withdrawn, cancelled). Text 15 / 21 as in the CSS (the clone used 16 / 14). Unread badge is 4. Looked at after building (desktop and mobile).
- **3.3 Team page** (six frames): "Fixtures waiting for you" with Accept and Decline, the "Accepting…" busy state, and the creating organiser's view ("Waiting for Ikorodu Rangers to accept" with the SCHEDULED pill and Manage link).
- **3.4 Fixture cancelled** (two frames). The Dev set has no shot of the cancelled page.
- **3.5 Tournament guardian consent** (six frames). Approved with "We’ve emailed you a link in case you want to withdraw your consent later."; link can't be used with the secondary button "Send me a new withdraw link" (44 high, 12 radius, 1 px navy border, 15 semi-bold navy on the surface fill; full width on mobile); and the same page after the press, where the button is replaced by "If we hold an email address for this registration, a new link is on its way. It can take a few minutes, and the earlier link no longer works." in the subheading style. Looked at after building: the dead-link mobile frame, the requested desktop frame, the approved mobile frame. No `[COPY PENDING LEGAL REVIEW]` tag was added; the tag in the layer name of the existing approved and expired headings came along with the clone as the code has it.

## Standing checks

- **(a) Hash and count:** hash 3527024778 before and after; count 4538 before, 4622 after; queue `5794:8710` 1100 x 620.
- **(b) Small text:** every visible text node (own visibility and all ancestors) in the 42 new frames (631 text nodes) and the 21 edited frames (1284 text nodes) read with `getStyledTextSegments(["fontSize"])` where mixed, each frame in its own try/catch. **0 text under 12 px, 0 errors.** The labels were not scanned (they are the neighbours' label style).
- **(c) Strings:** 108 distinct visible strings of 12 characters or more in the new frames, compared with the code (web, admin, api, packages, curly and straight quotes treated alike, `{name}` slots as wildcards). 76 match the code as written. 32 do not match as plain text; all 32 were checked by hand, by grepping the fixed part of each line in the code:
  - the template lines, where the code builds the string from a name or a date, match on their fixed parts (for example `${team.name} has no matches yet. Schedule one to start logging fixtures and results.`, the fixture notification lines in `NotificationCentrePage.tsx`, "{name} now follows you.", "Withdraw this fixture? It’s removed for both teams, and {team}’s organiser is told.", "Cancel this fixture? …" (JSX with `&rsquo;`), the guardian approved line, the email fallback lines, "Hi {firstName},");
  - the rest is sample data in those slots: team and person names, the six notification times, "Friday 12 February · 15:00", the venue line, the sample UUID, `#sundayleague`.
  - Edited frames were not string-checked beyond the strings I changed (all compared above or in the lists).
- **(d) Overlap:** all 84 new top-level nodes against every other top-level node on `0:1`: **0 overlaps** after two moves. The first pass found 2 problems: the admin frame sat on the ARCHIVED Muted accounts frame `2926:9482`, and the six guardian frames sat inside the Tournament section's box. Both were moved as described above. Children of the Tournament section were also checked for the six guardian frames: no hit.

## Ledger

| | Frames |
| --- | --- |
| opened both (Dev shot and Figma both opened) | 15: 1.1 (2), 1.2 (2), 1.3 to 1.5 (6), 1.6 (2), 1.8 (1), plus the two edited 1.7 frames |
| measured (rows compared in pixels) | 12: 1.1 (2), 1.2 (2), 1.3 to 1.5 (6), 1.6 mobile (1), 1.7 mobile (edited) |
| rule only | 29 |
| not reached | 0 |
| no screenshot (no Dev shot exists) | 29, the same as rule only |

## Odd things I drew as the code has them

**Update 2026-12-20:** the A33-A code showed "Start match" and "Log the result" under a waiting fixture and "Ikorodu Rangers’s organiser" in the decline and withdraw confirms. A33-C (#950) removed both, the ten frames above were redrawn, and the two items are no longer drawn.

- The "No fixtures yet" card shown together with the "Fixtures waiting for you" list on the team page.
- The default avatar is tinted twice (disc and picture).
- Mobile waiting rows squeeze the opponent to "v…" (opponent column is `flex: 1; min-width: 0` with a no-wrap ellipsis).
- Follow request rows are white on a white page, so the cards show no edge.
- The follow requests load error uses an unstyled browser "Try again" button in the code; I drew it as the secondary inline button (not as the browser default). Listed again below.
- The code string `v  ${teamA.name}` has two spaces; HTML shows one.
- The deletion confirmation shot shows "Login" in the top bar, which is the logged-out header; the frames follow it.
- The banner shot shows the mock "Couldn't load your feed" line under the banner; drawn the same.
- The follow request notices "This request is no longer there." and "Couldn't save your answer. Please try again." show in the same row beside the buttons, not in a separate place. No frame draws them.

## Stale frame

`7008:57079` (Email — account deletion requested) is not edited, as briefed. It still says the person can no longer sign in, and the code's `account-deletion-requested` email also still says so (A33-A found that and did not change it). The new "Email — account deletion cancelled" frame is the other half of that story. Since this pass was drawn, A33-C (#950, Section 491) fixed the code's `account-deletion-requested` email, so `7008:57079` now differs from the code.

## Not matched or not checked

- 1.2 desktop below the fold: compared after the redraw with the full-height A33-C decline shot, within 3 px from "Fixtures waiting for you" down; the part above it is not comparable (different mock team).
- 1.6 desktop and 1.7 desktop were compared by structure, not by rows; the 1.7 desktop frame is 2517 high from before.
- 1.6 mobile was not measured again after the last 0.5 px nudge.
- 1.8 was looked at, not measured.
- 3.4 cancelled has no Dev shot; drawn from `GrassrootsFixturePage.tsx` and the CSS.
- All 29 rule-only frames are unchecked against a browser render. After building I looked at: emails 2.2 and 2.3, 3.1 populated desktop, 3.2 desktop and mobile, 3.5 dead-link mobile, requested desktop and approved mobile. Not looked at as pictures afterwards: emails 2.1; 3.1 mobile and the notice, empty and error frames; the 3.3 and 3.4 frames (3.3 desktop and mobile rows were checked by numbers while fixing them); the other three 3.5 frames.
- 3.1 load error: the code renders an unstyled browser button for "Try again"; drawn as the file's secondary button. A person may want to decide whether the code or the frame should change.
- Strings in the edited frames (admin and Delete Account Done) other than the changed ones were not compared with the code.
- The labels were not checked for 12 px text (they are a copy of the neighbours' label node).
- The admin frames' `Status` row is the only text changed in the 19 frames; their pills were not edited and the admin Search page still shows the raw status in code.
- No tablet frames, no Manage Account delete flow in Edit Profile (`7127:70414`), no inactive-account delete, no admin Search page, as briefed.
- Documentation frames `6278:16383`, `6459:18580`, `6962:45997`, the legacy banner group `7880:201030` and every ARCHIVED frame were not touched.
- No test, build or e2e was run, and no code changed. The only repo work is the three docs files.
