# FX3: web pre-launch fixes

Branch `fix/fx3-web`, from `origin/main` at `12566c02e84c45c75c9e3f296a38a3005d206a16`. Code under test: `c053dd2be7b06b081a18a72b81f12f14c40d11d0` in dispatches 1 and 2, `8c5125457d6f888d5b7af13d51db2c0970d785aa` in dispatch 3, `6bbbc42a332a0901a0e9d791495f8a929fcd8151` in dispatch 4, `9290fc68b58ec70afe6777d3bec7f0ef384ef122` in dispatch 5.

## Summary

- Items 1 to 11 are done. Item 12 (unfollow stays one click) needed no change.
- Two parts were already fixed on `main` by FX2: the Edit Profile panel's focus (part of item 2) and the search "Try again" (part of item 5).
- `92-f-contest-past.spec.ts:703` failed because the test did not scroll to the link. The founder agreed to the fix on 2026-12-23. See "For the founder".
- Founder decision 2026-12-23: the Delete Account page reads differently for a child whose guardian has not approved (item 9).
- Founder decision 2026-12-23: the Inactive Account page shows the sign-in note too, and "sign in to cancel" is promised only to accounts that can. The delete answers and the deletion email changed for this (item 9).

## Items

"Run 1" is dispatch 1 below.

### 1. Video seek

- **Wrong:** the 44px hit area of "Report this video" (`.media-report__trigger::before`, `inset: -6px 0`) reached 2px up, over the bottom edge of the player, so a low click on the progress bar pressed Report instead.
- **Changed:** `pages/community/MediaUpload.css`, `inset: -4px 0 -8px`. Still 44px, nothing visible moves. `VideoPlayer.css` needed no change.
- **Test:** `pages/phoneLayoutFixes.test.ts` (video).
- **Spec:** `69-r112-video-player`, 2 of 2 in run 1, the mobile test included.

### 2. Dialog focus

- **Edit Profile:** already fixed on `main` by FX2 (`useFocusTrap` in `EditProfileModal.tsx`). No change.
- **Wrong (Block dialog):** `BlockUserDialog` did not move focus or handle Escape.
- **Changed:** `components/block/BlockUserDialog.tsx` uses `useFocusTrap` (Cancel takes focus, Escape closes unless a request is running, focus returns). `pages/OtherProfilePage.tsx` focuses "More options" before opening, because the menu item that opened the dialog is gone by then.
- **Tests:** `components/block/BlockUserDialog.test.tsx` (new, 4), `OtherProfilePage.test.tsx` (focus back to More options).
- **Specs:** `91-a` 30 of 30 and `92-k` 23 of 23 in run 1.

### 3. Tap targets at 390px

- **Wrong:** the Vote button was 40px (42px hit area). "See the month" had about 40px.
- **Changed:** `contest/VoteToggle.css`: 44px high at 820px and below, 40px on desktop as before. `contest/PastContests.css`: a 44px hit area centred on the "See the month" line, nothing visible changes.
- **Test:** `pages/phoneLayoutFixes.test.ts` (tap targets).
- **Specs:** `92-e` 30 of 30 in run 1 (Vote). `92-f` 14 of 15 in run 1: see "For the founder".

### 4. Homepage at 390px

- **Wrong:** the story grid column (`1fr`) and the live card (`min-width: auto`) grew to fit their longest content.
- **Changed:** `pages/HomePage.css`: at 900px and below the story column is `minmax(0, 1fr)`, the card has `min-width: 0` and "More" is `position: sticky` at the end of the tab row. Story text breaks long words (`overflow-wrap: anywhere`). "More" is pinned because the spec needs it on screen while the tabs scroll.
- **Test:** `pages/phoneLayoutFixes.test.ts` (homepage).
- **Spec:** `92-i` 50 of 50 in run 1.

### 5. "Try again"

- **Wrong:** a failed match read, a failed events read on Summary and a failed profile read showed a message only.
- **Changed:** `sports-hub/MatchCentrePage.tsx` (`MatchSummaryTab`, the page's error branch; "Match not found." gets no button) and `OtherProfilePage.tsx` (error branch).
- **Search:** already fixed on `main` by FX2. No change.
- **Tests:** `MatchCentrePage.test.tsx` (3), `OtherProfilePage.test.tsx` (1).
- **Specs:** `92-g` 19 of 19, `92-h` 40 of 40, `92-k` 23 of 23, `92-l` 17 of 17 in run 1.

### 6. Data export with two-factor on

- **Wrong:** the page had no field for the code and sent none.
- **Changed:** `api/dataExport.ts` sends `twoFactorCode` when there is one and keeps the API's wording for `two_factor_required` and `two_factor_invalid`. `settings/DataExportPage.tsx` shows the code field once the API asks, keeps the password filled in and focuses the field.
- **Tests:** `dataExport.test.ts` (3 cases), `DataExportPage.test.tsx` (2).
- **Spec:** `91-f` 14 of 14 in run 1.

### 7. "Request a new link"

- **Wrong:** the link goes to the same route, and the page kept the dead link's token.
- **Changed:** `guardian-consent/GuardianReinstatementPage.tsx` opens the request form, which calls `POST /auth/guardian-consent/reinstate/request` and shows its own confirmation.
- **Test:** `GuardianReinstatementPage.test.tsx` (1).
- **Spec:** `91-b` 25 of 25 in run 1.

### 8. Sign out on Create Profile

- **Changed:** `CreateProfilePage.tsx` (`SignOutButton`) and `profile/CreateProfilePage.css`: a "Sign out" text button above the heading. It ends this device's session and goes to the homepage.
- **Tests:** `CreateProfilePage.test.tsx` (1). Spec `91-a` a28.
- **Spec:** passes in run 1.

### 9. The note after asking for deletion

- **Confirmed in the API:** the grace period is 30 days, and a correct sign-in cancels a wait the person started. A child whose guardian has not approved yet cannot cancel that way (decision #944, spec `91-b` b11). A guardian's refusal happens on the guardian's own pages and never passes through these buttons.
- **Changed (web):** `lib/deletionNotice.ts` (new), `settings/DeleteAccountPage.tsx`, `profile/EditProfileModal.tsx`, `InactiveAccountPage.tsx`, `twoFactor/TwoFactorCodePrompt.tsx`, `api/auth.ts` and `LoginPage.tsx`.
- **LoginPage.tsx** was listed as FX2's. FX2 had already merged, and the note has to be on that page.
- **Who is promised "sign in to cancel":** the API decides, with `deletionMayBeCancelled`, the rule sign-in applies: an adult, or a child whose guardian's consent is confirmed and whose deletion was not started by a guardian refusal. If the guardian row cannot be read after the wait has started, the answer is no.
- **Changed (API):** `auth.service.ts` (`startRequestedDeletion`), `auth.controller.ts`, `account-email.service.ts` and `registration-email.service.ts`.
  - `POST /auth/delete-account` answers `{ deletesOn, cancelBySignIn }`.
  - `POST /auth/delete-inactive-account` and its `/two-factor` step answer `200 { cancelBySignIn }`. They answered `204`.
  - The deletion email has the sign-in-to-cancel sentence only when the answer is yes, in both its plain and HTML versions.
- **Child waiting for a guardian, before the request:** `settings/DeleteAccountPage.tsx` says "Your guardian has not approved your account yet, so you can only cancel by signing back in if they approve it within those 30 days." The guardian's link still works after the request, so approval within the 30 days does let them cancel. Until the profile is read, or if the read fails, the page makes no claim about signing in.
- **Tests (API):** `auth.service.cancel-deletion.spec.ts` (each of the three routes, for an adult and four kinds of child, checked against a following sign-in), both email specs, the controller specs, and `services/api/test` (`transactional-emails`, `account-deactivation`).
- **Tests (web):** `LoginPage`, `InactiveAccountPage` (both files), `DeleteAccountPage`, `EditProfileModal` and `api/auth`.
- **Inactive Account confirm step (founder, 2026-12-23):** the sign-back-in sentence is removed for everyone, because the page cannot know the case before the request. Unit test and spec `91-a` a20 updated. See dispatch 5.
- **Specs:** `91-a` a29 (adult, Settings), a30 (child, Settings), a31 (adult, Inactive Account), a32 (child, Inactive Account). See dispatch 4.

### 10. The team age line

- **Changed:** `GrassrootsRegisterTeamPage.tsx` reads the person's own profile and shows the API's line in place of the form to anyone under 18.
- **One exception:** a child still waiting for a guardian keeps the form. The API refuses them for consent, before age, and the page already says so with the consent link.
- **Tests:** `GrassrootsRegisterTeamPage.test.tsx` (4).
- **Spec changed:** the under-18 test in `90-a` filled in and sent the form, which this item removes. Its page half now expects the line and no form. Its API half is unchanged.
- **Spec:** `90-a` 18 of 18 in run 1.

### 11. Change guardian email notice

- **Changed:** `ChangeGuardianEmailPage.tsx`, the founder's wording exactly. Its unit test is updated. No spec reads the old wording.
- **Spec:** `32-w9` 9 of 9 in run 1.

## Dispatches

| Run | Link | Filter | Totals | Minutes |
| --- | --- | --- | --- | --- |
| 1 | https://github.com/Tracymao/soccernity-mvp/actions/runs/51371501899 | `69-r112-video-player 91-a-account-deactivate-delete-inactive 91-b-deletion-wait-and-guardian-declines 91-f-data-export 92-e-competitions-commentary-custom 92-f-contest-past 92-g-match-centre 92-h-match-centre-tabs 92-i-homepage-signed-out 92-k-user-profile 92-l 90-a-register-team 32-w9-activation-guardian-pages` | 291 passed, 1 failed, 0 flaky, 0 skipped | 29.5 |
| 2 | https://github.com/Tracymao/soccernity-mvp/actions/runs/51378536783 | `92-f-contest-past` | 14 passed, 1 failed (the same test), 0 flaky, 0 skipped | 2.4 |
| 3 | https://github.com/Tracymao/soccernity-mvp/actions/runs/51382892582 | `92-f-contest-past 91-a-account-deactivate-delete-inactive 91-b-deletion-wait-and-guardian-declines` | 70 passed, 0 failed, 0 flaky, 0 skipped | 7.5 |
| 4 | https://github.com/Tracymao/soccernity-mvp/actions/runs/51397721084 | `91-a-account-deactivate-delete-inactive 91-b-deletion-wait-and-guardian-declines 91-d-signin-limits-and-lockout 91-o-account-emails-subjects-and-links 20-held-investigations-holds` | 86 passed, 0 failed, 0 flaky, 0 skipped | 6.8 |
| 5 | https://github.com/Tracymao/soccernity-mvp/actions/runs/51418976008 | `91-a-account-deactivate-delete-inactive` | 32 passed, 0 failed, 0 flaky, 0 skipped | 3.2 |

## Checks in the container

- The Vitest files next to every changed file, one at a time: all pass.
- Jest, one worker, on the auth, account-email and email specs next to the changed API files: 1000 passed.
- `npx tsc --noEmit` in `apps/web`, `services/api` and `e2e`: clean.
- `eslint` on the changed web files: clean.

## Not run

- The full Jest and Vitest suites, a build and the Playwright suite in the container (shared rule).
- The database-backed tests in `services/api/test`: CI runs them on the pull request.
- The other Playwright spec files. None reads a wording that changed.

## For the founder

### The 92-f test

`92-f-contest-past.spec.ts:703`, "See the month ›" can be pressed within 44 px of its text, found the month and then measured it without scrolling to it. `expectHitArea` uses `document.elementFromPoint`, which only sees what is on screen. The month's date is random (`monthKeys`), so where it lands in the list varies. In run 1 it was February 1900 and in run 2 August 1941. Both screenshots show the link was below the screen.

With the founder's agreement the test now calls `scrollIntoViewIfNeeded()` on the link before measuring. Nothing else in it changed.

### Questions and notes

- The new button says "Sign out", as asked. The header menu says "Log out".
- Seen in the run 2 screenshot and not changed: on Past contests at 390px, a long username runs into the "Monthly winner" label beside it.

## For the UI/UX session (Figma)

| Screen | Change |
| --- | --- |
| Block dialog | Cancel shows the focus ring when the dialog opens. |
| Vote button, phone | 44px high (was 40px). Desktop unchanged. |
| Homepage, phone and tablet | Long words break inside the story block. League tabs scroll in their row. "More" stays at the right end of the row. |
| Match Centre | "Try again" button under the error, for the match and for the Summary events. |
| Another person's profile | "Try again" text button under the load error. |
| Download my data | New "Two-factor code" field, with the hint "Enter the 6-digit code from your authenticator app, or a backup code." The API's errors show under it: "A two-factor code is required." and "That code did not work. Check it and try again." |
| Reinstate (dead link) | "Request a new link" now opens the existing request form. |
| Create Profile | New "Sign out" text button, top right of the form column. |
| Sign in, account that cannot cancel by signing in | The note reads: "Your account is scheduled for deletion in 30 days." |
| Inactive Account, confirm step before delete (everyone) | "Sign back in within 30 days to cancel and keep your account." is removed. It now reads: "Deleting starts a 30-day grace period. After 30 days, your account and everything in it are permanently deleted and can't be recovered." |
| Inactive Account, after delete, can cancel | Message unchanged. The sign-in page that follows now shows the full note. |
| Inactive Account, after delete, cannot cancel | The message reads only: "Your account is scheduled for deletion in 30 days." ("Taking you to the login page…" is gone too.) |
| Deletion email, cannot cancel | The sentence "If you change your mind, sign back in with your password within 30 days and the deletion is cancelled." is left out. |
| Delete account, child awaiting a guardian | The cancel sentence reads: "Your guardian has not approved your account yet, so you can only cancel by signing back in if they approve it within those 30 days." The confirmation after the request ends: "You can only cancel by signing in if your guardian approves your account before then." |
| Sign in, account that can cancel | New note after a delete request: "Your account is scheduled for deletion in 30 days. Sign in before then to cancel it." |
| Register your team, under 18 | Heading, then "Teams can only be created by someone aged 18 or over" in a callout, then "Back". No form. |
| Change guardian email | Notice title: "Sending a new email asks the new guardian to approve. Earlier declines still count." |
