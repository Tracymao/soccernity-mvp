# Pending-copy manifest

Every user-visible string in `apps/web` and `apps/admin` that carries the tag `[COPY PENDING LEGAL REVIEW]`: wording that describes a child, a guardian, images or personal data and that counsel has not approved. Decision Log #405, build register B-124. Founder instruction 2026-10-17.

**The list is no longer empty: TRN-3C (2026-12-06) adds 63 rows for the tournament player, consent and age-proof screens, tagged because its task brief required it.** Before that it was empty after CH-H47 (2026-12-06). It was empty after R108 (2026-11-22) and again after CH-H46 (2026-12-06). `services/api` had comment-only tags (never in a rendered string); the founder cleared them on 2026-12-06 under CH-H47 and the bullet list that tracked them is gone from this file. Only the Terms and Privacy pages stay with counsel. The tag was shown to the person using the screen, on purpose, so draft wording could not be mistaken for final wording. A string stays here only while it carries the tag.

## How the guard works

1. **Inventory test** (`apps/web/src/pendingCopyManifest.test.ts`, runs with `npm test`, so it runs in CI). It parses the source of both apps with the TypeScript AST and finds every tagged JSX text, string literal and template literal (comments are ignored). It fails when:
   - a tagged string exists in a file but has no row below, or
   - a row below no longer matches any string in its file (usually: counsel approved it and the tag was removed, or the wording changed).
2. **Release check** (`npm run check:pending-copy`, `scripts/check-pending-copy-dist.mjs`). Run after the production builds (`npm run build:release` does both). It fails when the literal tag text would ship in a built file of either app. **As of CH-H40 (2026-12-03) the app source is clean and the check passes on a fresh `npm run build:release` ("OK: no [COPY PENDING LEGAL REVIEW] text in the production builds"), legal-copy documents included.** It is a release gate, not a pull-request gate, so it is not part of `npm run build` or the normal CI run. Wire it into the production deploy (B-090).
   - Its allow-list, `scripts/pending-copy/dist-allowlist.json`, **stays empty**. It exists so the mechanism is visible, not as somewhere to park strings.

## Clearing a string when counsel approves it

In one pull request: reword the string in source if counsel changed it, **remove the tag from the string**, and **delete its row from this table**. Do not add it to the allow-list. When the table is empty, `npm run check:pending-copy` passes.

The admin two-factor strings were cleared by the founder, not counsel (Decision Log #531).

**Cleared by founder review, R108 (2026-11-22): all 144 remaining rows (web 93, admin 51) were reviewed by the founder and the tag was removed from every one. The table is now empty. One string (S6, the admin DOB-correction guardian help text) was reworded.**

Cleared by founder review (2026-12-03): the CH-H34 reinstatement and CH-H35 roster strings. Wording unchanged; the tag came off. Only the Terms and Privacy pages stay with counsel.

## Adding a tagged string

Add the tag to the string in source and add a row here (file, the string exactly as rendered, the Figma frame it comes from or "no frame"). In the string column, `{…}` stands for a value inserted by the code, and line breaks collapse to single spaces. The inventory test tells you if the row does not match.

| File | String | Frame |
|---|---|---|
| `apps/web/src/pages/NotificationCentrePage.tsx` | put you forward for {…} [COPY PENDING LEGAL REVIEW] | Notification Centre / Tournament player notices, 7825:173886 / 7825:174103 |
| `apps/web/src/pages/NotificationCentrePage.tsx` | for {…} was approved [COPY PENDING LEGAL REVIEW] | Notification Centre / Tournament player notices, 7825:173886 / 7825:174103 |
| `apps/web/src/pages/NotificationCentrePage.tsx` | for {…} wasn’t accepted{…} [COPY PENDING LEGAL REVIEW] | Notification Centre / Tournament player notices, 7825:173886 / 7825:174103 |
| `apps/web/src/pages/NotificationCentrePage.tsx` | ’s consent to play in {…} was withdrawn [COPY PENDING LEGAL REVIEW] | Notification Centre / Tournament player notices, 7825:173886 / 7825:174103 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | {…} [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | Couldn’t save your answer. Please try again. [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | You’ve withdrawn your consent [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | Your username has come down from this tournament’s pages. Ask your team’s manager if you want to play again. [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | You said yes to playing in {…} [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | Withdraw your consent? [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | Your username comes down from this tournament’s pages straight away, and the emergency contact you gave is deleted. Results stay as “player withdrawn”. [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | You can withdraw at any time. Your name comes down straight away, and results stay as “player withdrawn”. [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | Say yes to playing in {…} [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | {…} has put you forward to play in {…}, a grassroots tournament on Soccernity. It is up to you to say yes. [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | {…} [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | Who should we call in an emergency while you are playing in this tournament? [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AdultConsentPage.tsx` | Nothing changes unless you approve. You can withdraw at any time. [COPY PENDING LEGAL REVIEW] | Player — Adult consent, 7824:172816 to 7824:173481 |
| `apps/web/src/pages/grassroots/tournaments/AgeProofPage.tsx` | A photo or PDF of an official document that shows your date of birth, such as a birth certificate, passport or school record. [COPY PENDING LEGAL REVIEW] | Player — Age proof, 7823:171526 to 7823:173424 (every state) |
| `apps/web/src/pages/grassroots/tournaments/AgeProofPage.tsx` | JPEG, PNG, WebP or PDF, up to 5 MB. [COPY PENDING LEGAL REVIEW] | Player — Age proof, 7823:171526 to 7823:173424 (every state) |
| `apps/web/src/pages/grassroots/tournaments/AgeProofPage.tsx` | Only Soccernity staff see it, and it is deleted once it has been checked. [COPY PENDING LEGAL REVIEW] | Player — Age proof, 7823:171526 to 7823:173424 (every state) |
| `apps/web/src/pages/grassroots/tournaments/AgeProofPage.tsx` | {…} {…} {…} [COPY PENDING LEGAL REVIEW] | Player — Age proof, 7823:171526 to 7823:173424 (every state) |
| `apps/web/src/pages/grassroots/tournaments/AgeProofPage.tsx` | Uploading… {…}% [COPY PENDING LEGAL REVIEW] | Player — Age proof, 7823:171526 to 7823:173424 (every state) |
| `apps/web/src/pages/grassroots/tournaments/AgeProofPage.tsx` | Choose a photo or PDF of your document, or drop it here. [COPY PENDING LEGAL REVIEW] | Player — Age proof, 7823:171526 to 7823:173424 (every state) |
| `apps/web/src/pages/grassroots/tournaments/AgeProofPage.tsx` | Your age proof is approved [COPY PENDING LEGAL REVIEW] | Player — Age proof, 7823:171526 to 7823:173424 (every state) |
| `apps/web/src/pages/grassroots/tournaments/AgeProofPage.tsx` | We’ve deleted your document. You don’t need to do anything else for this step. [COPY PENDING LEGAL REVIEW] | Player — Age proof, 7823:171526 to 7823:173424 (every state) |
| `apps/web/src/pages/grassroots/tournaments/AgeProofPage.tsx` | We’ve got your document [COPY PENDING LEGAL REVIEW] | Player — Age proof, 7823:171526 to 7823:173424 (every state) |
| `apps/web/src/pages/grassroots/tournaments/AgeProofPage.tsx` | A member of staff will check it. We’ll tell you the result here. [COPY PENDING LEGAL REVIEW] | Player — Age proof, 7823:171526 to 7823:173424 (every state) |
| `apps/web/src/pages/grassroots/tournaments/AgeProofPage.tsx` | We couldn’t accept your document [COPY PENDING LEGAL REVIEW] | Player — Age proof, 7823:171526 to 7823:173424 (every state) |
| `apps/web/src/pages/grassroots/tournaments/AgeProofPage.tsx` | {…} [COPY PENDING LEGAL REVIEW] | Player — Age proof, 7823:171526 to 7823:173424 (every state) |
| `apps/web/src/pages/grassroots/tournaments/EmergencyContactForm.tsx` | Enter a name. [COPY PENDING LEGAL REVIEW] | Adult consent and Guardian — Approve, 7824:172816 and 7824:173510 (and validation frames) |
| `apps/web/src/pages/grassroots/tournaments/EmergencyContactForm.tsx` | Enter a relationship. [COPY PENDING LEGAL REVIEW] | Adult consent and Guardian — Approve, 7824:172816 and 7824:173510 (and validation frames) |
| `apps/web/src/pages/grassroots/tournaments/EmergencyContactForm.tsx` | Enter a phone number with digits, spaces and an optional + at the start. [COPY PENDING LEGAL REVIEW] | Adult consent and Guardian — Approve, 7824:172816 and 7824:173510 (and validation frames) |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | {…} [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | Couldn’t save your answer. Please try again. [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | Loading the request… [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | Can {…} play in {…}? [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | {…} has been put forward by {…} to play in {…}, a grassroots tournament on Soccernity. It is up to you to say yes. [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | {…} [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | Who should we call in an emergency while {…} is playing in this tournament? [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | Nothing changes unless you approve. You can withdraw at any time. [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | Thank you. You approved this [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | {…} can play for {…} in {…}. We’ve emailed you a link in case you want to withdraw later. [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | You did not approve this [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | {…} will not play in this tournament for this team. Nothing else changes on their account. [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | This link can’t be used [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | This link has expired or has already been used. [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentConsentPage.tsx` | Couldn’t load the request. Please try the link again shortly. [COPY PENDING LEGAL REVIEW] | Guardian — Approve, 7824:173510 to 7824:174031 |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentWithdrawPage.tsx` | Withdraw your child from this tournament? [COPY PENDING LEGAL REVIEW] | Guardian — Withdraw, 7824:174049 to 7824:174142 (names not drawn: see Decision Log) |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentWithdrawPage.tsx` | If you withdraw, your child’s name comes down from the tournament pages straight away and the emergency contact you gave is deleted. Results stay as “player withdrawn”. [COPY PENDING LEGAL REVIEW] | Guardian — Withdraw, 7824:174049 to 7824:174142 (names not drawn: see Decision Log) |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentWithdrawPage.tsx` | {…} [COPY PENDING LEGAL REVIEW] | Guardian — Withdraw, 7824:174049 to 7824:174142 (names not drawn: see Decision Log) |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentWithdrawPage.tsx` | Couldn’t save your answer. Please try again. [COPY PENDING LEGAL REVIEW] | Guardian — Withdraw, 7824:174049 to 7824:174142 (names not drawn: see Decision Log) |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentWithdrawPage.tsx` | Your child has been withdrawn [COPY PENDING LEGAL REVIEW] | Guardian — Withdraw, 7824:174049 to 7824:174142 (names not drawn: see Decision Log) |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentWithdrawPage.tsx` | Their name has come down from the tournament pages. We’ve emailed you to confirm. [COPY PENDING LEGAL REVIEW] | Guardian — Withdraw, 7824:174049 to 7824:174142 (names not drawn: see Decision Log) |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentWithdrawPage.tsx` | This link can’t be used [COPY PENDING LEGAL REVIEW] | Guardian — Withdraw, 7824:174049 to 7824:174142 (names not drawn: see Decision Log) |
| `apps/web/src/pages/grassroots/tournaments/GuardianTournamentWithdrawPage.tsx` | This link has expired or has already been used. [COPY PENDING LEGAL REVIEW] | Guardian — Withdraw, 7824:174049 to 7824:174142 (names not drawn: see Decision Log) |
| `apps/web/src/pages/grassroots/tournaments/MyTournamentsPage.tsx` | You can play in this tournament if you were born on or after {…} [COPY PENDING LEGAL REVIEW] | Player — My tournaments, 7822:171139 to 7822:171700 |
| `apps/web/src/pages/grassroots/tournaments/MyTournamentsPage.tsx` | We need to check your age proof before you can play. [COPY PENDING LEGAL REVIEW] | Player — My tournaments, 7822:171139 to 7822:171700 |
| `apps/web/src/pages/grassroots/tournaments/MyTournamentsPage.tsx` | You need to say yes to playing in this tournament. [COPY PENDING LEGAL REVIEW] | Player — My tournaments, 7822:171139 to 7822:171700 |
| `apps/web/src/pages/grassroots/tournaments/MyTournamentsPage.tsx` | We’ve emailed your guardian. You can play once they say yes. [COPY PENDING LEGAL REVIEW] | Player — My tournaments, 7822:171139 to 7822:171700 |
| `apps/web/src/pages/grassroots/tournaments/MyTournamentsPage.tsx` | You’re cleared to play in this tournament. [COPY PENDING LEGAL REVIEW] | Player — My tournaments, 7822:171139 to 7822:171700 |
| `apps/web/src/pages/grassroots/tournaments/MyTournamentsPage.tsx` | You withdrew your consent. Ask your team’s manager if you want to play again. [COPY PENDING LEGAL REVIEW] | Player — My tournaments, 7822:171139 to 7822:171700 |
| `apps/web/src/pages/grassroots/tournaments/MyTournamentsPage.tsx` | The tournaments your team’s manager has put you forward for. [COPY PENDING LEGAL REVIEW] | Player — My tournaments, 7822:171139 to 7822:171700 |
| `apps/web/src/pages/grassroots/tournaments/MyTournamentsPage.tsx` | When your team’s manager puts you forward for a tournament, it shows here. [COPY PENDING LEGAL REVIEW] | Player — My tournaments, 7822:171139 to 7822:171700 |

## services/api

The guard above covers `apps/web` and `apps/admin` only (Decision Log #406, register instruction R1). In `services/api` the tag only ever appeared in code comments and READMEs, never in a rendered string, and nothing checked it. The founder cleared those comment tags on 2026-12-06 (CH-H47), so there is nothing to list for the API. If someone adds the tag to API wording, add a bullet here again; no test will notice if they do not.
