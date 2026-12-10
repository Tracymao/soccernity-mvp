# Users > Invite members: email invitations (A17-B)

Decision Log #865, build register Section 403, B-454. Branch `sprint-6/user-invitations`. Founder decision 2026-12-09. Pull request not merged by the agent.

## What changed

- **Admin, Users page:** the "Add Member" stub button is now **Invite members** (link to `/users/invite`). `/users/invite` has two tabs: **One person** and **Many people** (paste addresses, or drop or choose a `.csv` or `.xlsx` file, read in the browser). Before anything is sent the page shows a "Check before sending" preview: ready, can't be used, repeated and removed. A checkbox attestation ("These people have asked to hear from Soccernity or are expecting this invitation.") must be ticked. After sending, a summary lists counts by result and offers a CSV of the failed and skipped rows. `/users/invitations` lists sent invitations with Resend and Cancel (Resend is available 24 hours after the last send).
- **API:** `POST/GET /admin/user-invitations`, `POST .../:id/resend`, `POST .../:id/cancel` (moderator and superadmin). Public: `GET /auth/invitations/preview`, `GET` and `POST /auth/invitations/opt-out`. One batch call to Postmark per submission, at most 500 addresses (checked before any read or send). Tokens: 32 random bytes, base64url, stored as a SHA-256 hash only. One pending invitation per email (partial unique index). 7-day expiry. Per-admin daily cap (default 1000, confirmed by the founder 2026-12-10, changeable with `INVITATIONS_PER_ADMIN_PER_DAY`). Daily retention job deletes old rows after 90 days. Opt-out is a stateless HMAC token, so it keeps working after a resend or a retention delete. Opening the opt-out link changes nothing; only the POST opts out.
- **Sign-up:** `/signup?invite=<token>` pre-fills the invited address and says "You've been invited to join Soccernity."; an invalid link says "This invitation link has expired. You can still sign up below." and sends no token. The age gate, guardian consent and email verification run unchanged for everyone. The invitation is marked accepted only when the email is verified (leaf module, no module cycle).
- **Web:** new public page `/invitations/opt-out` ("Stop invitations from Soccernity?" with a confirm button, then a plain confirmation).
- **Email:** new `member-invitation` template ("A Soccernity team member has invited you to join Soccernity.", Join Soccernity button, 7 days, date-of-birth sentence, opt-out sentence). Snapshot and escaping specs updated.
- **Migration:** `20261214100000_user_invitations`, two new tables (`UserInvitation`, `InvitationOptOut`) and the partial unique index. Additive. Not run against any database in this pass (the Prisma client was regenerated and the specs mock Prisma).
- **Dependency:** `read-excel-file ^9.3.25` in `apps/admin` (the one allowed library). `package-lock.json` carries unrelated `libc` field noise from the install; review it or regenerate it before merge.

## Values set

Fields 48px, inline buttons 40px (measured at 1280: Download, See sent invitations and Invite more people are 40px). Error text navy (`#282E65`); the error box keeps the existing 3px `semantic/alert` left border used on the Users and Profile pages, no red text. Disabled buttons: navy text on a grey fill. No new colour: everything is the two brand colours or their derived tokens. Mobile: the invitations list becomes a card per row at 720px and below, so the address is never clipped.

## Every state restyled

Users page (button), invite one, invite one ready, invite many with preview, sending (busy), summary, error with Try again, invitations list (pending, accepted, expired, failed, cancelled), cancel confirm, web sign-up with invite, expired link, opt-out ask, opt-out done. Not restyled: loading and empty list states reuse the existing Users page states.

## Contrast numbers

Not computed in this pass. All text uses existing tokens already audited on the Users page (navy on white, navy on the green tint, white on navy). Nothing here introduces a new pairing except navy text on the grey disabled fill, which follows the standing rule.

## Code only (not seen in a browser)

Spreadsheet upload through a real file picker (tests use a File object in jsdom; screenshots use pasted addresses), the 500-address and 1 MB limit messages, the Postmark send path (mocked), the retention cron, acceptance on verified email (service tests only), the invalid-token path of the opt-out page with a real server, and the rendered email logo (blocked in the sandbox, same for every template).

## Tests run (one process, one worker, touched specs only)

API: `user-invitations.service.spec` 22, `user-invitations.controller.http.spec` 6, registration email folder 546 (9 suites), `registration.service.spec` 43. Admin: `src/pages/users` 129. Web: `InvitationOptOutPage` 4, `SignupInvite` 3, `SignupFlow` and `RegisterStep` (21 across the four files first run). Lint and typecheck clean for the touched admin, web and API files. No full suites, build or e2e run.

## Screenshots

`docs/screens/user-invitations/`, 1280 and 390 wide (email at 640 and 390), plus `before-users-page-1280.png` from main. Opened at full size: 10 (invite many 1280, invitations list 1280 and 390, sign-up invited 1280, invite summary 390, opt-out 390, opt-out done 390, invite error 390, email 640). The other files in the folder were produced by the same harness run and not individually opened. Mocked API responses; no real server.

## Not checked

Real Postmark delivery; a real database run of the partial unique index under concurrent submits; contrast ratios. (The daily cap value of 1000 was confirmed by the founder on 2026-12-10.)

## Noted but left out

- The invited address on sign-up is editable; acceptance matches on the verified address only, so someone who changes it is simply not matched (service spec, not seen live).
- A cancelled or accepted invitation cannot be resent (409). The resend path also checks opt-out (read from the service, covered by a spec).
- Figma frames for these screens: A17-D (#867).
