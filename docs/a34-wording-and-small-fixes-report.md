# A34-A: wording and small fixes (one pull request)

Branch `claude/a34-wording-and-small-fixes`, from `origin/main` at `44ec7395`. Decision Log #1027, register Section 555. Figma not touched. `CLAUDE.md` not changed (its status section only points to the status log).

Line numbers are the first changed line of each block in this branch.

## 1. A picture that is still being checked

Changed.

- `apps/web/src/pages/community/MediaUploadTray.tsx:155`: the "Under review" reason now reads "This picture is still being checked. It will show on your post once it is approved." ("video" for a video.) Title and buttons unchanged.
- `apps/web/src/pages/community/PostMedia.tsx:283`: the same line under the checking bar on the author's own post while the file is pending (header comment, line 7). It uses the existing 12px caption class.
- Tests: `MediaUploadFixes.test.tsx:132`, new case in `PostMedia.test.tsx:140`.

## 2. Starting a message that is not allowed

Changed (API and web). One line, "We couldn't start a message with this person.", status 404 and body shape unchanged, Message button still shown.

- `services/api/src/modules/messaging/messaging.constants.ts:10`: the shared constant.
- `messaging.service.ts:286, 290, 311, 316, 319, 908, 915, 924, 933` (import at line 29): every "User not found" answer uses it. `messaging/README.md:207` updated.
- `apps/web/src/api/messaging.ts:214, 241`: `startConversationError`, used by `NewConversationPage.tsx:150` and `OtherProfilePage.tsx:199`.
- Tests: `messaging.service.dm-permission.spec.ts:202` (new: every case returns the same status and body), `messaging.service.spec.ts:187`, `NewConversationPage.test.tsx:157`, `OtherProfilePage.test.tsx:168`. Updated but not run: `services/api/test/dm-permission-media-sensitive.e2e-spec.ts:204`, `e2e/tests/92-k-user-profile.spec.ts:390, 440`.

Chosen differently: the web shows the new line only for a 404, a server error, an empty message or an unexpected error. Answers that have their own message (you blocked them, too many attempts, no connection, consent) keep it. Sending or editing inside an existing conversation still answers "Conversation not found", as before.

## 3. Date of birth queue pages

Changed.

- `apps/admin/src/pages/users/DobCorrectionRequestsPage.tsx:115, 180, 189`: "a different child-safety-vetted superadmin"; Approve and Decline are shown only to a role that passes the gate; Withdraw stays for the person who asked.
- `apps/admin/src/pages/users/CorrectDobPage.tsx:403, 494`: the same wording on the waiting card and in the confirm dialog (the card no longer prints the role name from the API).
- `apps/admin/src/auth/adminRoles.ts:94`: `can.approveDobCorrection`. The role is already held by the screen, so no new API call.
- Tests: `adminRoles.test.ts:98`, `childDetailsVetting.test.tsx:187, 271`. Updated but not run: `e2e/tests/08-admin-dob-correction-and-username-revoke.spec.ts:408`.

**Differs from the brief:** the brief says only a superadmin can approve. The API also lets the `admin` role pass a gate that names `superadmin` (`admin-role-access.ts`, and an existing API spec says so). Hiding the buttons from `admin` would take away something that works today, so `superadmin` and `admin` see them. The wording is the one you asked for. If `admin` should not approve, that is an API change for another task.

**Merged with #1465** (FX17), which landed on `main` after this pull request was opened. Both changes are kept: its guardian email sentences and confirm step, and the "different child-safety-vetted superadmin" wording. Because of the merge, `dobApproveConfirm.test.tsx` now signs in as a superadmin, and `e2e/tests/93-f-dob-correction-requests.spec.ts` expects the new wording (not run).

## 4. Staff account created email

Changed. `registration-email.service.ts:1276` (text and HTML, second block at 1791): "Every staff account needs two-factor authentication with an authenticator app. You will be asked to set it up the first time you sign in." Still only when two-factor is required. Snapshot updated (`email-text-bodies.spec.ts.snap:452`). `email-preview-samples.ts` did not carry the old text.

## 5. Password reset email

Changed. "The link works once and expires in {expiry}." in text and HTML, from the configured lifetime (`RESET_TOKEN_TTL_MINUTES`, default 60), so it reads "1 hour" by default.

- New `services/api/src/modules/auth/registration/email/expiry-text.ts`, also used by the staff reset email (its text is unchanged).
- `password-reset-email.service.ts:57, 98`, `password-reset.service.ts:71`, `scripts/render-email-previews.ts:26`.
- Tests: `password-reset-email.service.spec.ts` (new case for 60, 90 and 120 minutes), `password-reset.service.spec.ts:75`, `email-text-bodies.spec.ts:40` and snapshot line 382, `email-layout.spec.ts:128`, `email-html-escaping.spec.ts:84`.

## 6. Team page

Changed.

- (a) `GrassrootsPage.css:340, 402, 406, 984`: names wrap, no ellipsis, on the waiting, Upcoming and Results rows. Under 560px, Accept and Decline take a full-width line under the name (`GrassrootsTeamPage.tsx:455`). The buttons are about 44px high by their padding and font (worked out from the CSS, not measured in a browser).
- (b) `GrassrootsTeamPage.tsx:428, 475`: a single space in "v {team name}".
- (c) `GrassrootsTeamPage.tsx:540`: a cancelled fixture keeps its pill and has no Manage link.
- (d) Count badge hidden at zero: `TeamRoster.tsx:158`. The "0 players cleared" line is also hidden: `TournamentPlayersPanel.tsx:55, 96`. Those are the two screens changed. Member counts elsewhere were not touched. The API count rule is unchanged.
- Tests: `GrassrootsTeamPage.test.tsx:476`, `Roster.test.tsx:62`, `TournamentPlayers.test.tsx:152`, new `fixtureRow.css.test.ts`.

## 7. Guardian phone label on the add-players page

Changed, **but the overlap was not reproduced.** No browser run was allowed, and nothing in the code is absolutely positioned or a fixed height. Two weaknesses were found and removed: whether the form sat beside or under the person depended on the length of the name, and two rules of equal strength set the row alignment, so stylesheet load order decided it.

- `tournaments.css:514`: under 560px the form takes the full width under the person, the label wraps (normal line height, `overflow-wrap: anywhere`), and the input and Add sit on one line below it.
- Test: new `addPlayerRow.css.test.ts` (checks the rules are there, not the rendered layout).

**Please look at this one on a phone at 360px and 390px before counting it fixed.**

## 8. Two-factor confirm button

Changed. `TwoFactorAuthPage.tsx:462`: "Turning on…". The other "Checking…" labels are unchanged. New test `TwoFactorAuthPage.test.tsx:248` (none quoted the old label). The screenshot sweep expectation was updated (`pagesSweepStatesFullSettings.test.ts:418`, not run).

## 9. Signed-out /community

Only checked, plus tests. Behaviour already correct: with no token there is no composer, no Post button and no Messages button, and the log-in link shows. Two tests added (`CommunityPage.test.tsx:139`).

- Sign-out in this tab: the header signs out and leaves the page in the same handler. A sign-out in another tab, or a refused renewal, rebuilds the page tree. While a token is being renewed the page can hold the previous token until it next renders.
- The API, as already documented: an ordinary log-out revokes the refresh token, and an access token already issued works until it expires (15 minutes by default), although the web app has dropped it. After log out of all devices, a password change, or deactivation or suspension it gets 401. No token or an expired one gets 401.

## 10. Register your team

Changed. `GrassrootsRegisterTeamPage.tsx:87, 178, 201`: an under-18 account waiting for its guardian now gets the under-18 page (line and Back) with the consent message and link. Top comment updated (line 21).

- Tests: `GrassrootsRegisterTeamPage.test.tsx:226`. Updated but not run: `e2e/tests/90-a-register-team.spec.ts:356`.
- The consent message ends "can't register a team yet", which sits a little oddly under "18 or over". The wording was kept as asked.

## Already done on main

Emergency Contact for a withdrawn player: looked at `apps/admin/src/pages/tournaments/matches/MatchPage.tsx` (lines 261 to 265). It still shows the reveal only for cleared players and "Player withdrawn" otherwise. Not changed.

## Checks

Run one at a time, one worker.

- Type-checks: web, API, admin: pass.
- Web (vitest): PostMedia 21, MediaUploadFixes 8, NewConversationPage 15, OtherProfilePage 31, OtherProfilePage.private 15, GrassrootsTeamPage 25, Roster 28, TournamentPlayers 59, fixtureRow.css 2, addPlayerRow.css 2, TwoFactorAuthPage 26, CommunityPage 27, GrassrootsRegisterTeamPage 14: all pass.
- Admin (vitest): adminRoles 27, adminRolesParity 10, childDetailsVetting 15: all pass.
- API (jest): messaging.service 35, messaging.service.dm-permission 19, password-reset-email.service 28, password-reset.service 16, email-text-bodies 52, email-layout 226, email-html-escaping 233: all pass.
- Not run, by the rules of this task: full suites, e2e and Playwright (including the specs edited above), the screenshot sweep, root `npm test`, lint, build.
