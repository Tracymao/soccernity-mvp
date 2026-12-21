# Pre-launch QA, Q4: account, safety and settings lifecycle

Branch `qa/q4-account-lifecycle`, cut from `origin/main` at `5ecf86994e36f004fcc9578ac11547a8540a3b12`.
Spec prefix `91-`, support file `e2e/support/q4-account.ts`. 15 spec files, 280 tests.
No application code, no existing spec and no existing support file was changed.

> Status-log and register entries deferred to the Q7 roll-up (CLAUDE.md rule on deferred records).

One result is held for the founder.

## 1. Route names

The short paths in the Q4 brief are not routes. The real ones, and what the specs assert:

| Brief | Real route | Bare short path |
|---|---|---|
| `/account/deactivate`, `/account/delete` | `/settings/account/deactivate`, `/settings/account/delete` | shows the 404 page (91-a a2) |
| `/account/inactive` | `/account/inactive` (exists) | n/a |
| `/settings/deactivate`, `/settings/delete-account` | redirect to the two pages above (91-a a3) | n/a |
| `/security` | `/settings/security` | 404 page (91-g g9) |
| `/display…` | `/settings/display…` | 404 page (91-m m2) |
| `/notifications/email` | `/settings/notifications/email` | 404 page (91-m m2) |

## 2. How the specs were written

- Code is the truth for wording and layout. Founder decisions (register entries from 2026-12-16 onward) are the truth for behaviour.
- Every test creates its own accounts with unique names (`q4Label`); no test depends on another spec's data.
- Time and limit workarounds are labelled in the specs: database date edits (`ageAccount`, `aMoveDeletionClock`, `followBackdateDecision`, pending sign-up and export expiry), Redis key edits for limiter counters (sign-up limiter, follow pacing, guardian contact count, recovery gap), and `page.clock` for browser-side timers. No test clock input and no `admin_2fa_enforced` input is needed.
- Five spec files restart the API with real limit values or with a second mail capture, and restore it afterwards (`restartApiWithEnv`, `restoreApi`, `restartApiWithMailCapture`): 91-a (a27), 91-b (reinstate block), 91-d, 91-o. A failing restore can only affect later specs in the same run; the restart blocks carry 240 s setup timeouts.
- Emails: the harness capture (`email-capture.js`) records template, recipient and data but not the subject, and does not see the forgot-password mail or invitation mails. 91-o therefore adds a second capture inside `q4-account.ts` (`restartApiWithMailCapture`, writing `.run/q4-emails.jsonl` with the subject), which also wraps `PasswordResetEmailService` and `sendInvitationBatch`. The other specs read the harness capture with `waitForEmail` as before.

## 3. Coverage

Viewports: D = 1280 desktop, M = 390 mobile. Roles: SO signed out, AD adult, U18 under-18 confirmed, RP restricted-pending minor, G guardian (emailed link).

### 3.1 Deactivate, delete, inactive, deletion wait, declines, reinstate (91-a, 91-b)

| Route / screen | States | Roles | Viewports | Emails | spec:test |
|---|---|---|---|---|---|
| `/settings/account/deactivate` | signed out, intro and confirm steps with focus, Back, Cancel, empty or wrong password, server 500, lost connection, busy, success (sessions end, profile hidden), suspended refused | SO, AD, U18, RP | D, M | none sent (asserted) | 91-a a1, a4–a8, a14, a15, a25, a26 |
| `/settings/account/delete` | content, refusals, 500, "Processing…", success with the server's date, API `deletesOn`, suspended refused | AD, U18, RP | D, M | account-deletion-requested (own address only) | 91-a a9–a13, a16, a25, a26 |
| bare `/account/*`, `/settings/deactivate`, `/settings/delete-account` | 404 page, redirects | AD | D | none | 91-a a2, a3 |
| `/account/inactive` | screen, reload goes to `/login`, Activate (busy, 500, ok), Activate refused during the wait, Delete flow, two-factor code step (wrong and right backup code), sign-in limit and lock | AD, U18 | D | login-lockout-notice | 91-a a17–a22, a27 |
| Edit Profile "Manage Account" panels | both panels, keyboard | AD | D | none | 91-a a23, a24 |
| Adult deletion wait, sign-in cancels it | UI and API cancel, "Welcome back" banner with Close, reload, wrong password, day 29.9 against 30.05, suspended and lifted, admin Active 409, two-factor (UI, API, late code) | AD | D | account-deletion-cancelled (first name, link) | 91-b b1–b9 |
| Under-18 deletion wait | confirmed child cancels; restricted-pending child cannot | U18, RP | D | account-deletion-cancelled (child only) | 91-b b10, b11 |
| Three guardian declines | 1 and 2 recorded, 3 closes the account and starts the wait, database, mail to child, session ended, hint to reinstate, sign-in and reactivate refused, old consent link, admin Active 409 | U18, G | D | guardian-consent-declined (once) | 91-b b12–b14 |
| `/guardian-consent/reinstate` | request form (validation, busy, Enter), same answer for seven kinds of address, full reinstate, decline on the link, expired link, window closed at 30.05 days, unknown token, check fails (500), "Too many attempts" | G | D; M (b23) | guardian-reinstatement-link, guardian-reinstatement-confirmed, account-reinstated-by-guardian | 91-b b15–b24 |

### 3.2 Password reset, sign-in limits, lockout recovery (91-c, 91-d)

| Route / screen | States | Roles | Viewports | Emails | spec:test |
|---|---|---|---|---|---|
| `/forgot-password` | render, back link, empty form, same "Check your email" for a known and an unknown address, upper-case address, malformed and missing address, busy button, one POST only, lost connection, keyboard order, Enter, per-address cap of 3 an hour (real 429, "Too many requests") | SO | D, M (c8) | forgot-password mail read in 91-o o3 | 91-c c1–c8, 91-d d7 |
| `/reset-password` | no or empty link, form fields and validation (empty, 7 characters, mismatch), whole journey from the forgot form to a new sign-in, used link, expired link, malformed and wrong links on the API, three live links (fourth drops the oldest, using one withdraws the rest), sessions revoked, busy button, 429 wording (stubbed), lost connection, keyboard | AD | D, M (c22) | password-reset-completed | 91-c c9–c16, c20–c22 |
| `/reset-password`, minors | confirmed under-18 (own address told, guardian gets a notice with no link), restricted-pending (own address only), adult (no guardian notice) | U18, RP, AD | D | password-reset-completed, guardian-security-notice | 91-c c17–c19, 91-o o4 |
| `/login` lock state | 401 wording x5 then the lock wording, no session, Forgot Password link works while locked | AD | D, M (d4) | login-lockout-notice | 91-d d3, d4 |
| Sign-in limit (API) | 5th failure starts the lock, a success is not counted, 6th refused even with the right password, Retry-After, one mail, other address and account unaffected, unknown address answers the same | AD | n/a | login-lockout-notice | 91-d d1, d2 |
| Lockout link | opens the form, single use, own slot outside the pool of three, clears the lock at once, a later lock gets its own mail, not counted in the forgot cap, using it withdraws the other links | AD | D | login-lockout-notice, password-reset-completed | 91-d d5, d6, d12, 91-o o5 |
| reactivate and delete-inactive share the sign-in budget | 2 sign-in + 2 reactivate + 1 delete-inactive locks, all three then refused | AD | n/a | login-lockout-notice | 91-d d8 |
| Account ceiling | 20 wrong answers across four addresses, second mail, long Retry-After, bystander unaffected, ordinary reset clears the ceiling only | AD | n/a | login-lockout-notice | 91-d d9 |
| Minor lock | own address gets the link; confirmed guardian gets a notice with no link; restricted-pending guardian told nothing | U18, RP | n/a | login-lockout-notice, guardian-security-notice | 91-d d10, d11 |

### 3.3 Verify-first sign-up and data export (91-e, 91-f)

| Route / screen | States | Roles | Viewports | Emails | spec:test |
|---|---|---|---|---|---|
| `/signup` | validation messages, Enter submits, read-only date of birth, invitation notice | AD | D, M | none | 91-e e3, e7, e8 |
| `/verify-email/prompt` | default, reload keeps the address, no session goes to `/login`, resend sent, limited (429), error (500), keyboard | SO | D, M | signup-confirm | 91-e e1, e5–e7, e18, e19 |
| `/verify-email` | verifying, confirmed (adult and under-18), used, expired, unknown, planted link, missing token, `?token=` fallback, double click | AD, U18 | D, M | signup-confirm, guardian-consent | 91-e e9–e16 |
| Sign-up API and limiter | same 202 for new, existing and upper-case; refusals; re-register replaces the link; resend variants; "already have an account" notice; 10-minute gap and 3 a day; refusals record nothing; the notice counts toward the 3 | n/a | n/a | signup-confirm, signup-existing-account | 91-e e2, e4, e17, e20–e24, 91-o o1, o2 |
| `/settings/privacy/download-data` | loading, load error with Try again, form, wrong password, preparing, stalled, ready, failed, too many, expired, signed out | AD, U18, RP | D, M | none sent (asserted) | 91-f f1–f14 |

### 3.4 Security page and two-factor recovery (91-g, 91-h)

| Route / screen | States | Roles | Viewports | Emails | spec:test |
|---|---|---|---|---|---|
| `/settings/security` | signed-out line with Log in, success (heading, one row, rail), 404 for the bare path | SO, AD, U18, RP | D, M | none | 91-g g1–g3, g5–g7, g9 |
| `/settings/security/two-factor` from the row | off, on (10 codes left), loading, error with Try again (by keyboard) | AD, U18, RP | D | none | 91-g g4, g5, g6, g8 |
| `/settings/menu` and the desktop redirect | five rows, back bar, 44px targets | AD | D, M | none | 91-g g7, g10 |
| Sign-in "Lost your device and backup codes?" | validation, same answer for wrong password and unknown address, countdown, Send again, hourly limit, "Too many requests", guardian stage, no-guardian stage | AD, U18 | D, M | two-factor-recovery-link, -guardian-link, -minor-notice | 91-h h1–h5, h19, h23, h26 |
| `/two-factor-recovery/confirm` | loading, confirm, waiting, cancel prompt, cancelled, invalid, expired, used, load error, action errors | AD, U18 | D, M | two-factor-recovery-link, -waiting | 91-h h6–h11, h17, h24, h25, h27 |
| `/two-factor-recovery/cancel` | ask, done, invalid, used, action errors, Go back, still works after the wait passed | AD | D, M | two-factor-recovery-waiting | 91-h h8, h12–h16, h18 |
| `/two-factor-recovery/guardian` | loading, summary (public name only), approved, declined, invalid, expired, used, load error, action errors | G | D, M | -guardian-link, -minor-notice, -approved, -declined | 91-h h18–h22, h26 |
| Sign-in during a wait | banner, code and backup code cancel, a wrong code does not | AD | D | none | 91-h h7, h12 |
| All seven recovery mails and the mail subjects | recipient, subject, links, single use | AD, U18, G | n/a | all recovery templates | 91-o o9 |

### 3.5 Follow requests, pacing, guardian contact, feature on Home (91-i to 91-l)

| Route / screen | States | Roles | Viewports | Emails | spec:test |
|---|---|---|---|---|---|
| `/follow-requests` | empty, loading, load error with Try again, list, Approve and Decline by keyboard, newest first, Load more (synthetic pages), answer errors, "This request is no longer there.", signed out | U18, RP, AD, SO | D, M (i20) | none (in-app notifications only) | 91-i i1–i3, i5, i6, i10–i12, i16–i18, i20, i21 |
| Profile Follow and Requested | request created once, cancel, ask again, 30-day repeat rule, decline stays "Requested", direct follows, block removes the request | AD, U18 | D | none | 91-i i4, i7, i8, i13–i15, i19 |
| `/notifications` follow-request rows | Approve and Decline on the row, answered rows lose the buttons | U18 | D, M | none | 91-i i9, i20 |
| Follow pacing | 10, 25 and 50 an hour by account age, boundaries 27/28 and 179/180, daily limits by day of age, same 429 body for any target, what counts and what does not, rolling windows, hour against day, per account | AD, U18 | API; D, M for the button | none | 91-j j1–j13 |
| Guardian contact on profile, roster, search, followers | shown, null (no username, unverified, over the daily count), same keys when refused, own profile not counted, 50 a day under 28 days and 200 after, empty page keeps its cursor | AD, U18 | API; D, M | none | 91-k k1–k9 |
| Members-only lists | club and group members line, Join then Leave, exact refusal words | AD, SO | D, M | none | 91-k k10–k16 |
| `/feature-on-home/:postId` | signed out, on and off by mouse and keyboard, not available (picture, 5 s, 61 s), "Post not found.", restricted-pending refused, under-16 request, load and save errors | SO, AD, U18, RP | D, M | guardian-feature-request | 91-l l1–l8, l17, l19 |
| `/guardian-consent/feature` | open changes nothing, allow, withdraw, decline, answered link, unknown or wrong link, legacy `?token=`, expired, replaced guardian, save error | G | D, M | guardian-feature-request | 91-l l9–l15, l18, l19 |
| Logged-out Home "Clips from this weekend" | draft not public, published slate, leaves at once on author off or guardian withdraw | editor, authors | D, M | none | 91-l l16, l20 |

### 3.6 Display settings, email notifications, invitation opt-out (91-m, 91-n)

| Route / screen | States | Roles | Viewports | Emails | spec:test |
|---|---|---|---|---|---|
| `/settings/display` hub and four leaves | signed out line, four rows, back bar, rail, 44px rows | SO, AD | D, M | none | 91-m m1–m4, m19 |
| Accessibility: Reduce motion, Increase contrast | defaults, on and off (attribute, storage, computed motion and colour, focus ring), persistence across reload, second device and tabs, device setting wins, keyboard, 44px press area, damaged or blocked storage, no API write | AD | D, M (m15) | none | 91-m m5–m15 |
| Data usage, Display density, Language | disabled rows and exact notes, inert presses, language radios locked, callout link | AD | D, M | none | 91-m m16–m19 |
| All Display pages, minors | same pages and live switches | U18, RP | D | none | 91-m m20, m21 |
| `/settings/notifications/email` | signed out, four switches permanently off and disabled, no press changes anything, reload same, no API write, API keys refused | SO, AD, U18, RP | D, M (n7) | password-changed, guardian-security-notice (still sent) | 91-n n1–n7 |
| `/invitations/opt-out` | not valid (no, empty, made-up, tampered or other-address link), open does nothing, three tabs, Saving…, done, again, check fails, save fails, keyboard, layout | SO, AD | D, M | none | 91-n n8–n14, n18, n19 |
| After opting out | admin invite skipped, any letter case, resend refused, one 404 for every wrong link, admin invite roles (moderator vetted or not and superadmin allowed; editor, tournament_coordinator, admin refused) | staff | API | invitation mail in 91-o o10 | 91-n n15–n17, 91-o o10 |

### 3.7 Account emails, subjects and links (91-o)

Second capture with subjects (see section 2). Each test reads the mail from the capture and follows its link.

| Mail | spec:test |
|---|---|
| signup-confirm (recipient, subject, link once) | 91-o o1 |
| signup-existing-account | 91-o o2 |
| forgot-password link, used once then dead | 91-o o3 |
| minor reset and the guardian notice | 91-o o4 |
| lock mail and lock link | 91-o o5 |
| deletion requested, cancelled | 91-o o6 |
| three declines, reinstatement mails | 91-o o7 |
| guardian consent subject carries no child name | 91-o o8 |
| two-factor recovery mails | 91-o o9 |
| invitation mail and opt-out | 91-o o10 |

## 4. What could not be tested, and why

- **Email subjects and the forgot-password and invitation mails in the shared capture.** Covered only by 91-o, through its own capture. Email body wording beyond subject, recipient, data and links is not asserted anywhere.
- **Provider delivery.** The QA API has no provider key, so every send reports "not delivered" and the lockout notifier withdraws the link it just issued. `waitForLockoutNotice` restores that link from the captured mail so the link can be tested. As a result, the lifetime of the lockout links (about 1 hour for the pair link, about 1 day for the ceiling link) is not asserted.
- **Scheduled jobs.** The hourly pending sign-up sweep, the daily export sweep, the deletion sweep and the hourly two-factor removal job run on the wall clock with no hook. Expiry is driven through database dates. The end of an adult's 24-hour recovery wait, its completion mail and the "signed out everywhere" effect are not covered; the guardian-approved path is covered end to end (h20).
- **Real windows and flood sizes.** The 15-minute and one-day sign-in windows, the 60-second recovery gap, and the 10-minute sign-up gap are not waited out; counters are set directly. The 60 sign-ins in 10 minutes per address ceiling is not exercised. The reset page's own 429 is stubbed (the endpoint has no limit of its own while the global limiter is off).
- **Lists past one page.** "Load more" on `/follow-requests` is driven with synthetic pages, not 21 real requests.
- **Disabled-by-design controls.** Email switches, Text size, density, language, Image quality, Data saver and Autoplay are inert; only their wording and inertness are tested. "An email of a switched-off kind is not sent" cannot be tested.
- **Display pages have no loading or error state** (device-only storage, no API call); the specs assert that no API write happens.
- **Redis down and Redis unreachable (503) answers**, and staff accounts being exempt from follow pacing: not reachable or not created.
- **Real clip upload** for Feature on Home: posts are written to the database as specs 41 and 69 do.
- **Admin roles** are mostly outside this area; only the admin invitation roles (n17) and the admin Active 409 and invitation-resend checks are covered.
- **Tap targets** on the data-export page: the CSS sets none, so only fit and sideways scroll are asserted.

## 5. Product defects

None is confirmed by a run yet (section 7). The entries below are the defects the specs were written to expose, from reading the code.

| # | Spec:line | Expected | Suspected code |
|---|---|---|---|
| 1 | 91-f f11 | An account with two-factor on can start a data export (the page asks for its current code) | `apps/web/src/pages/settings/DataExportPage.tsx` and `apps/web/src/api/dataExport.ts` `requestDataExport` send only the password; the API answers 403 `two_factor_required`, so the page only says "We couldn't start your data export. Try again." |
| 2 | 91-a a24 | Edit Profile "Manage Account" panels are a dialog: focus moves in, Escape closes, focus returns | `EditProfileModal.tsx` has no dialog role, initial focus, Escape handling or focus return |
| 3 | 91-b b21 | "Request a new link" on an unusable `/guardian-consent/reinstate` link leaves the dead-link state | `useLinkToken` keeps the token in state, so the page stays on "This link can't be used" |

Observations, not written as failing tests:

- Nothing under `apps/web/src` links to `/follow-requests` except the notification row (`NotificationCentrePage.tsx:144`), although `FollowRequestsPage.tsx` says it is also reached from the profile's follower area.
- `FollowRequestsPage` renders its own `<main>` inside the app shell's `<main id="main">` (nested landmarks).
- After Approve or Decline on `/follow-requests` the buttons unmount and keyboard focus drops to the page.
- The two-factor confirm and guardian pages say "try again" on a load error but have no Try again button.
- The email notifications page says "You can turn them off anytime." next to "Not adjustable yet." and offers no way to turn anything off.
- Display notes show builder wording to users ("This needs a client-side preference system first.").
- Existing specs 02 and 09 still describe the flow before verify-first sign-up; the comment in 09 that the notice email is not sent in the harness is wrong.
- After an ordinary forgot-password reset the pair counters stay until their 15 minutes end (code and README say they expire on their own).

One result is held for the founder.

## 6. Harness notes for Q1

- `email-capture.js` should record the subject and also wrap `PasswordResetEmailService.sendPasswordResetEmail` and `RegistrationEmailService.sendInvitationBatch`; until then 91-o carries its own capture.
- The QA stack has no fake provider key, so lockout and invitation mails count as not delivered.
- The `e2e-playwright` concurrency group keeps one pending run and cancels an older pending one when a new dispatch arrives. A probe dispatch from this branch (run 50848252748, filter `91-none-yet`, to check that `gh` may dispatch) cancelled Q2's pending run. It was cancelled again immediately and a polite dispatcher (waits until nothing is pending) was used afterwards.
- Run 50849241389 (Q1, whole suite) was still in progress after more than two hours, past its 100-minute limit, and held the queue.

## 7. Dispatches

No Playwright run of these specs has executed yet. The workflow queue is blocked: run 50849241389 (Q1, branch `qa/q1-spec-repair`, started 16:43 UTC) was still "in progress" past 19:29 UTC, far beyond its 80-minute step limit and 100-minute job limit, and run 50851629983 (Q2) waits behind it. Only one run may be pending per concurrency group, so a dispatch from this branch would cancel Q2's. A dispatcher that waits for a free queue is armed with two filters, in this order:

1. `91-a 91-b 91-c 91-d 91-e 91-f 91-g 91-o`
2. `91-h 91-i 91-j 91-k 91-l 91-m 91-n`

To run them by hand: Actions, "E2E Playwright (on demand)", Run workflow, branch `qa/q4-account-lifecycle`, `spec_filter` as above, no `test_clock_iso`, no `admin_2fa_enforced`.

Until those runs are in, every statement in section 5 comes from reading the code, not from a failing run, and some tests may still need a selector or timing fix.
