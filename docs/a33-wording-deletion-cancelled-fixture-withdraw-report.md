# A33-A: wording, deletion-cancelled banner and email, fixture withdraw, admin deletion-wait labels

Date 2026-12-19. Decision Log #946, register Section 487. Branch `claude/zealous-gauss-21sd8k` (the brief named `sprint-6/a33-wording-deletion-cancelled-fixture-withdraw`; the session only allows pushing to the first). Pull request into `main`, not merged.

**Counts:** wording rows done 8 of 8; files touched about 87 (70 changed or new source, spec and doc files, 16 screenshots, this report and the index); tests added about 62 cases (48 in existing specs, 14 in two new files); tests run: see the list at the end.

## Part 1: wording (8 of 8)

All eight rows are changed as written, with their tests. Decline confirm and buttons ("Yes, decline it", "Keep the fixture", "Declining…" kept), cancel confirm, the `fixture_scheduled` row, the "needs to approve your request first" line (Requested state only, 12 px, navy), the follow pacing message (every test and the e2e spec quoting it updated), the withdraw-link button and sentence, the guardian tournament consent line, and the signup-existing-account subject (body unchanged, so the snapshot did not move). No `[COPY PENDING LEGAL REVIEW]` tag was moved or added.

One layout fix came with row 1: the longer decline question and button labels cut off on the team page row, so the row now wraps while the question is open.

## Part 2: deletion cancelled by signing in

- Both cancel-by-sign-in paths (`signInToCancelDeletion` and the cancel-deletion branch of `completeTwoFactorLogin`) return `deletionCancelled: true`. Any other sign-in leaves it out. `deletionMayBeCancelled` is untouched.
- New `RegistrationEmailService.sendAccountDeletionCancelledEmail(to, firstName)` (template `account-deletion-cancelled`, subject "Your Soccernity account deletion was cancelled"). It is sent once, to the account address (a minor's too, like the deletion-requested email), only after the cancel is written. A send failure is logged and never fails the sign-in. Only the first name goes in. Snapshot test added.
- Web: one banner, "Welcome back. Your account deletion is cancelled and everything is as you left it.", navy text on a light fill, a Close button, `role="status"`. It lives in memory only, so a reload or the next sign-in does not show it. It works for the password-only and two-factor paths.
- Deletion confirmation: `POST /auth/delete-account` now answers 200 with `{ deletesOn }` (was 204; `deletesOn` is `pendingDeletionAt` plus `GRACE_PERIOD_DAYS`). The page shows "Your account is scheduled for deletion. It will be permanently deleted on 19 January 2027 unless you sign back in before then." and still goes to the login page. The browser formats the date and never counts days.
- **Not done:** the inactive-account delete (three routes, including the two-factor step, plus status code changes) shows no date. Not cheap, so only the signed-in route is done. The Manage Account delete flow in `EditProfileModal` is also unchanged.

## Part 3: withdraw a waiting fixture

`POST /fixtures/:id/withdraw` for team A's organiser only. 404 missing, 403 anyone else, 409 `FIXTURE_NO_LONGER_WAITING` once answered or with no registered opponent. The delete is a guarded `deleteMany` in a transaction, with the stray fixture notifications removed like decline does. New notification type `fixture_withdrawn` (string, no migration) to the other organiser, skipped for a Block or the same person. The web has "Withdraw this fixture" in place of cancel for the creating organiser, a confirm step, the two error lines, a redirect to the creating team's page, and the notification row. Stale comments that said a waiting fixture can only be declined are fixed.

## Part 4: admin labels

Status words on the user page pill, the Status row and the list pill: Active, Deactivated, Waiting for deletion, Suspended. Filters and the API keep the raw values. An account waiting for deletion gets one line under the title with both dates, `deletesOn` from the API. Account card actions are unchanged. Taking the screenshot found the pill's CSS title-cased it ("Waiting For Deletion"); it now uses the existing `us-pill--plain` class.

## Part 5: does "Resend verification email" work for a pending sign-up with no account?

**Yes.** `apps/web/src/pages/VerifyEmailPromptPage.tsx` `handleResend` (about line 66) posts the typed address to `POST /auth/resend-verification-email` (`registration.controller.ts:94`). `ResendVerificationService.resend` (`resend-verification.service.ts:51`) first calls `pendingSignups.resendFor(email)`, before any user lookup. `PendingSignupService.resendFor` (`pending-signup.service.ts:46`) finds the live row, checks the limiter, replaces the token and its expiry (24 hours) and sends a new confirmation email. The new link replaces the old one. Three caveats, none changed: an expired row falls through and sends nothing; a limiter refusal sends nothing; the page shows the same "sent" message in every case. The button needs the address from the sign-up step or the signed-in user, else the page goes to login. No fix made.

## Left alone, and why

- Check-your-email page and steps, "Your email is confirmed", the follow-request page copy, and the row text "v  {team}" (two spaces): the brief said so.
- Inactive-account delete date and `EditProfileModal` delete flow: see Part 2.
- Admin Search page (`SearchPage.tsx`) still shows the raw status through `capitalise`, so "Pending_deletion" can still show there. Not listed in the brief.
- The `account-deletion-requested` email still says the person can no longer sign in, and its spec asserts that. That is now stale, since signing in cancels the wait. Needs a wording decision.
- Figma and every Figma doc, who can cancel a deletion, the grace length and the sign-in limits.

## Checks

Light checks only. No full suite, no build, no e2e. **Not run against a real database, a real mail provider, Safari, Firefox or a real phone.** The screenshots come from Chromium with every API call mocked. Three e2e specs (`auth`, `transactional-emails`, `account-lifecycle`) now expect 200 instead of 204 for delete-account, and `follow-requests` has the new message. They were edited, not run.

Typecheck (`tsc --noEmit`) clean for `services/api`, `apps/web`, `apps/admin`. ESLint clean on every touched file in `apps/web` and `apps/admin`. In `services/api` it is clean on `src`; four e2e files under `test/` report only undefined jest globals, because the lint script covers `src/**` only.

Tests run, one process, single worker:

- API (Jest, `--runInBand`): `auth.service.cancel-deletion.spec.ts`, `account-emails` (incl. `account-emails.send-points.spec.ts`), `src/modules/auth/registration/email` (incl. `email-text-bodies`, `email-html-escaping`, `registration-email.account-emails`, `registration-email.service`), `grassroots.service.spec.ts`, `grassroots.controller.http.spec.ts`, `src/modules/notifications` (incl. `notifications.service`, `block-visibility.util`), `auth.controller.http.spec.ts`, `auth.service.spec.ts`, `admin-user-detail.service.spec.ts`, `src/modules/users`.
- Web (Vitest, `--maxWorkers=1 --no-file-parallelism`): `GrassrootsFixturePage`, `GrassrootsTeamPage`, `NotificationCentrePage`, `OtherProfilePage`, `useFollowToggle`, `DeleteAccountPage`, `EditProfileModal`, `TournamentPlayers`, `DeletionCancelledBanner`, `LoginPage` (and two-factor), `session`, `AppShell`, `AuthChrome`, `api/auth`, settings, `InactiveAccountPage`, `noDeveloperNotes`, `pendingCopyManifest`.
- Admin (Vitest): `src/pages/users` and `src/pages/search`.

Screenshots: `docs/screens/a33/` with `INDEX.md`.
