# FX22: dark mode browser cover, the full run and the gate record

> **Draft: the runs are not finished. Items in double braces are not results yet.**

Date: 2027-01-01 (UTC). Branch `qa/fx22-dark-cover-full-run`, from `origin/main` at
**`c9f806fd54282c6ed93b08952b81bd4262625f58`** (fresh clone). FX21, DM-2 (#1497), DM-3 (#1503) and DM-4 (#1505) were
merged. No product code was changed: tests, the test workflow and records only.

**Measured commit: `{{SHA}}`.**

## Result

{{RESULT}}

## CI and open pull requests

Newest `ci.yml` result on `main`: [run 53076896647](https://github.com/Tracymao/soccernity-mvp/actions/runs/53076896647)
(push, `c9f806fd`): **success**. `main` did not move during the work. No pull request was open at the start. #1511 (the
founder's promotion of `main` to `staging`) was opened during the work; it adds nothing to `main`.

## Runs

{{RUNS}}

## Compared with the last clean run (`d1fd38ae`)

{{COMPARE}}

## Dark mode: what was added

| Spec | What it checks |
| --- | --- |
| `98-a` | Web theme control: Light, Dark, System, reload, follows the device live, set before first paint, per device not account, blocked or damaged storage, keyboard, Increase contrast |
| `98-b` | The same for the Admin Console, for all five staff roles, and that web and admin keep separate choices |
| `98-c`, `98-d` | Every web route, signed out and signed in, on a dark device at 1280 and 390px; Terms and Privacy carry no internal notes |
| `98-e` | Every admin route, by role |
| `98-f`, `98-g` | Dialogs, menus, confirmations, empty and error states, selected toggles green, underline tabs and side menu unchanged |
| `98-h` | Every kind of email the run sent, opened on a dark device |
| `98-i` | Two changes that had no journey: the removal reason, and the account confirm button labels |

Each screen is checked for: the dark theme applied, no large light surface, every visible word at least 4.5:1 against
the pixels behind it (disabled controls and the three cases the dark mode reports list are exempt), no sideways scroll,
and a screenshot in the run's artifacts. No check was loosened after a failure.

## Failures

{{FAILURES}}

## Spec faults found and fixed along the way

All were in the new specs, found in their own first runs; no existing assertion was weakened, and no fixed sleep or
retry was added.

- Wrong locators or button names (edit profile window, sign-in and contact errors, appeal, category, tournament stage,
  topic chips, profile tabs, phone drawer, suggestions).
- Expected addresses for deliberate redirects (signed in, `/` goes to the feed).
- The signed-out sweep used up the unverified account's verify link; it now has an account of its own.
- A stored admin token had run out by a later file.
- Two message menus close when the window is resized; they are now measured without resizing.
- The appeal dialog needs a suspended account, and the topic picker needs seeded topics.

## Test parts

{{PARTS}}

## Product changes since `d1fd38ae` and their browser cover

`d1fd38ae` is the last commit of the previous clean full run. Every first-parent merge since then that touches
`apps/`, `services/` or `packages/`:

| PR | Change | Covered in a real browser by |
| --- | --- | --- |
| #1451 | FX16: moderation confirmations, long names, small fixes | `95-a` to `95-d` |
| #1464 | Labels on the Deactivate and Delete confirm buttons | **new**, `98-i` |
| #1465 | FX17: confirmations on appeals, date of birth and media approval | `96-a` |
| #1473 | FX18: inactive Bants rooms, wording, small screens, email wording | `96-b`, `96-c`, and updated `08`, `45`, `63`, `88`, `89-b`, `90-a`, `90-b`, `92-k`, `92-n`, `92-o`, `93-f`; email wording by unit tests |
| #1480 | Media read-me only | nothing to cover |
| #1483 | Optional reason goes with Remove Content | **new**, `98-i` (`93-h` covers Dismiss Report) |
| #1488 | FX19: small screen fixes | `97-a`, `90-b`, `90-e`, `92-n`, `96-b` |
| #1496 | FX20: wording | `97-b`, `08`, `38`, `53`, `93-f`, `97-a` |
| #1497 | DM-2: dark mode, web | **new**, `98-a`, `98-c`, `98-d`, `98-f` |
| #1503 | DM-3: dark mode, Admin Console and emails | **new**, `98-b`, `98-e`, `98-g`, `98-h` |
| #1505 | DM-4: green selected states in dark; Terms and Privacy notes | **new**, `98-c`, `98-f`, `98-g` |
| #1506 | FX21: guardian wording, age group column | `97-c`, `95-a`, `96-a` |
| #1507 | Internal text off Terms and Privacy; banner | **new**, `98-c`; `21` opens both pages |
| #1509 | Add players: phone number label on narrow screens | `96-c`, **widened** to 640 and 700px |
| #1510 | Privacy Policy sentence removed; two specs' birth years | `98-c` opens Privacy |

Dependency lockfile updates (#1492 to #1494) change no code of ours; the whole suite runs on them.

## Not covered

| Not covered | Why, and what covers it instead |
| --- | --- |
| Real phones and tablets | The suite drives desktop Chrome at phone sizes. Founder's staging checks. |
| Safari, Firefox | The harness has one browser (Chrome). |
| Screen readers | No screen reader in the runner. Roles and names are used by the specs, and unit tests check labels. |
| Real mail apps (Apple Mail, Outlook, Gmail) and their own recolouring | Emails are opened as HTML in Chrome with a dark device setting. |
| Email kinds the journeys do not produce | Colour pairs of the shared layout: `services/api/src/modules/auth/registration/email/email-layout.spec.ts`. |
| Real vendors (Postmark, Stripe, AWS storage and media checks, push services) | Faked or switched off in the harness. Staging checks in the launch gate runbook. |
| The real domains (same-site cookies) | Decision Log #1002; runbook step 6.5. |
| `apps/mobile` | A scaffold with no screens under test; it has no browser suite. |
| Scheduled jobs on their timers | The suite does not wait for timers. API unit and end-to-end tests in CI cover them: account deletion and row purge, guardian consent expiry, stale decline and card refund retry, pending sign-up, age reclassification, competition scheduler, contest lifecycle and notices, leaderboard roll-ups, message, report, enquiry, invitation and age proof retention, data export, push, match kick-off, media and profile picture checks, rejected media, edge purge, two-factor recovery. |
| Contrast of icons and borders | Not measured; only text is. |
| Text over pictures or gradients | Listed by the check, looked at by eye on the screenshots. |

## Routes

Light is one existing spec that reaches the route. Dark is the FX22 sweep.

### Web (`apps/web/src/app/router.tsx`)

| Route | Light | Dark, signed out (98-c) | Dark, signed in (98-d) |
|---|---|---|---|
| `/` | `21-contact-us-page` | yes | me |
| `/sports-hub` | `15-second-run-new-work` | yes | me |
| `/blog` | `15-second-run-new-work` | yes | me |
| `/blog/:id` | `92-b-blog-article` | yes | me |
| `/scouting` | `92-c-menu-and-coming-soon` | yes | me |
| `/academy` | `92-c-menu-and-coming-soon` | yes | me |
| `/contact` | `21-contact-us-page` | yes | me |
| `/no-such-page` | `89-g-coordinator-and-role-matrix` | yes | me |
| `/community` | `15-second-run-new-work` | yes | me |
| `/competitions` | `70-r118-competition-admin` | yes | me |
| `/competitions/:id` | `70-r118-competition-admin` | yes | me |
| `/competitions/:id/predict` | `92-d-competitions-prediction` | - | me |
| `/competitions/:id/entries/:id` | `92-d-competitions-prediction` | - | me |
| `/competitions/:id/enter` | `92-d-competitions-prediction` | - | me |
| `/competitions/:id/vote` | `92-d-competitions-prediction` | - | me |
| `/posts/:id` | `16-fc8-final-week` | yes | me |
| `/search` | `15-second-run-new-work` | yes | me |
| `/banter` | `45-b117-bants-open-forum` | yes | me |
| `/banter/:id` | `45-b117-bants-open-forum` | yes | me |
| `/messages` | `36-b066-community-messages` | yes | me |
| `/messages/new` | `36-b066-community-messages` | - | me |
| `/messages/:id` | `47-b284-admin-message-report` | - | me |
| `/clubs` | `84-ch-q5-disable-clubs-fan-api` | yes | me |
| `/clubs/:id` | `84-ch-q5-disable-clubs-fan-api` | yes | me |
| `/grassroots` | `89-a-3-public-pages-names-and-age-band` | yes | me |
| `/grassroots/register` | `89-b-entry-and-players` | - | me |
| `/grassroots/tournaments` | `89-a-3-public-pages-names-and-age-band` | yes | me |
| `/grassroots/tournaments/:id` | `89-a-3-public-pages-names-and-age-band` | yes | me |
| `/grassroots/tournaments/:id/areas/:id` | `89-b-entry-and-players` | yes | me |
| `/grassroots/tournaments/:id/fixtures` | `89-e-3-public-manager` | yes | me |
| `/grassroots/tournaments/:id/results` | `89-f-contact-reveal-withdrawal-finish` | yes | me |
| `/grassroots/tournaments/:id/tables` | `89-e-3-public-manager` | yes | me |
| `/grassroots/tournaments/:id/bracket` | `89-a-3-public-pages-names-and-age-band` | yes | me |
| `/grassroots/tournaments/:id/matches/:id` | `89-e-3-public-manager` | yes | me |
| `/grassroots/tournaments/:id/enter` | `89-b-entry-and-players` | - | me |
| `/grassroots/tournaments/entries/:id/players/add` | `89-b-entry-and-players` | - | me |
| `/grassroots/my-tournaments` | `89-a-3-public-pages-names-and-age-band` | - | player |
| `/grassroots/my-tournaments/:id/age-proof` | `89-d-1-age-proof-web` | - | player |
| `/grassroots/my-tournaments/:id/consent` | `89-c-guardian-consent` | - | player |
| `/grassroots/fixtures/:id` | `90-b-browse-and-visibility` | yes | me |
| `/grassroots/:id` | `89-a-3-public-pages-names-and-age-band` | yes | me |
| `/grassroots/:id/fixtures/new` | `90-a-register-team` | - | me |
| `/groups` | `91-k-guardian-contact-daily-count` | yes | me |
| `/groups/new` | `92-a-community-groups` | - | me |
| `/groups/:id` | `91-k-guardian-contact-daily-count` | yes | me |
| `/sports-hub/matches/:id` | `43-b070-kickoff-alert` | yes | me |
| `/leaderboard` | `15-second-run-new-work` | yes | me |
| `/contest` | `15-second-run-new-work` | yes | me |
| `/contest/voting` | `15-second-run-new-work` | yes | me |
| `/contest/past` | `79-ch-q4-contest-day9-journey` | yes | me |
| `/contest/past/:id` | `79-ch-q4-contest-day9-journey` | yes | me |
| `/report` | `29-b284-web-report-categories` | yes | me |
| `/guardian-consent` | `02-minor-signup-and-consent` | - | pendingMinor |
| `/guardian-consent/change-email` | `32-w9-activation-guardian-pages` | - | pendingMinor |
| `/profile` | `06-login-routing` | yes | me |
| `/users/:id` | `04-guardian-decline-x3` | yes | me |
| `/notifications` | `14-fc6-withdrawal-crop-notification` | yes | me |
| `/follow-requests` | `91-i-follow-requests-page` | - | teen |
| `/feature-on-home/:id` | `91-l-feature-on-home-and-guardian-feature` | - | me |
| `/settings` | `24-b271-admin-two-factor` | yes | me |
| `/settings/menu` | `91-a-account-deactivate-delete-inactive` | - | me |
| `/settings/account` | `37-b059-change-password-page` | - | me |
| `/settings/account/change-password` | `37-b059-change-password-page` | - | me |
| `/settings/account/information` | `38-b059-email-change` | - | me |
| `/settings/account/information/change-email` | `38-b059-email-change` | - | me |
| `/settings/account/deactivate` | `91-a-account-deactivate-delete-inactive` | - | me |
| `/settings/account/delete` | `91-a-account-deactivate-delete-inactive` | - | me |
| `/settings/privacy` | `15-second-run-new-work` | - | me |
| `/settings/privacy/blocked` | `15-second-run-new-work` | - | me |
| `/settings/privacy/direct-messages` | `41-b061-privacy-leaves` | - | me |
| `/settings/privacy/your-posts` | `41-b061-privacy-leaves` | - | me |
| `/settings/privacy/download-data` | `40-b060-data-export` | - | me |
| `/settings/security` | `91-g-security-page` | - | me |
| `/settings/security/two-factor` | `23-user-two-factor` | - | me |
| `/settings/notifications` | `42-b062-notification-filters-muted` | - | me |
| `/settings/notifications/filters` | `42-b062-notification-filters-muted` | - | me |
| `/settings/notifications/push` | `44-b062-push-settings` | - | me |
| `/settings/notifications/email` | `91-n-email-notifications-and-invitation-opt-out` | - | me |
| `/settings/notifications/muted-accounts` | `42-b062-notification-filters-muted` | - | me |
| `/settings/display` | `91-m-display-settings` | - | me |
| `/settings/display/accessibility` | `91-m-display-settings` | - | me |
| `/settings/display/density` | `91-m-display-settings` | - | me |
| `/settings/display/language` | `91-m-display-settings` | - | me |
| `/settings/display/data-usage` | `91-m-display-settings` | - | me |
| `/settings/account/club-representation` | `87-ch-q5-disable-clubs-fan-ui` | - | me |
| `/settings/deactivate` | `91-a-account-deactivate-delete-inactive` | - | me |
| `/settings/delete-account` | `91-a-account-deactivate-delete-inactive` | - | me |
| `/verify-email` | `91-e-verify-first-signup` | yes | me |
| `/invitations/opt-out` | `91-n-email-notifications-and-invitation-opt-out` | yes | - |
| `/terms` | `21-contact-us-page` | yes | me |
| `/privacy` | `21-contact-us-page` | yes | me |
| `/login` | `01-adult-signup` | yes | - |
| `/signup` | `03-age-gate-and-under-13` | yes | - |
| `/forgot-password` | `91-b-deletion-wait-and-guardian-declines` | yes | - |
| `/reset-password` | `91-a-account-deactivate-delete-inactive` | yes | - |
| `/account/inactive` | `91-a-account-deactivate-delete-inactive` | yes | - |
| `/verify-email/prompt` | `06-login-routing` | - | unverified |
| `/create-profile` | `06-login-routing` | - | fresh |
| `/signup/clubs` | `87-ch-q5-disable-clubs-fan-ui` | - | fresh |
| `/continue` | `06-login-routing` | - | fresh |
| `/guardian-consent/withdraw` | `14-fc6-withdrawal-crop-notification` | yes | - |
| `/guardian-consent/reinstate` | `91-b-deletion-wait-and-guardian-declines` | yes | - |
| `/guardian-consent/confirm` | `91-e-verify-first-signup` | yes | - |
| `/guardian-consent/feature` | `91-l-feature-on-home-and-guardian-feature` | yes | - |
| `/guardian-consent/team` | `90-d-under18-guardian` | yes | - |
| `/guardian-consent/tournament` | `89-b-entry-and-players` | yes | - |
| `/guardian-consent/tournament/withdraw` | `89-c-guardian-consent` | yes | - |
| `/two-factor-recovery/confirm` | `91-h-two-factor-recovery` | yes | - |
| `/two-factor-recovery/cancel` | `91-h-two-factor-recovery` | yes | - |
| `/two-factor-recovery/guardian` | `91-h-two-factor-recovery` | yes | - |
| `/email-change/confirm` | `38-b059-email-change` | yes | - |

### Admin (`apps/admin/src/app/routes.tsx`)

| Route | Light | Dark (98-e), as |
|---|---|---|
| `/` (goes to `/dashboard`) | `43-b056-dashboard-latest-posts` | superadmin |
| `/login` | `01-adult-signup` | none |
| `/reset-password` | `91-a-account-deactivate-delete-inactive` | none |
| `/dashboard` | `27-b114-search-everywhere-audit-log` | admin, coordinator, editor, moderator, superadmin |
| `/talents` | `93-a-admin-role-sweep` | superadmin |
| `/talents/:id` | `93-d-talents` | superadmin |
| `/articles` | `27-b114-search-everywhere-audit-log` | moderator, superadmin |
| `/articles/new` | `27-b114-search-everywhere-audit-log` | superadmin |
| `/users` | `04-guardian-decline-x3` | editor, superadmin |
| `/users/invite` | `93-a-admin-role-sweep` | superadmin |
| `/users/invitations` | `93-a-admin-role-sweep` | superadmin |
| `/users/incorrect-details-reports` | `05-report-incorrect-details` | superadmin |
| `/users/dob-correction-requests` | `08-admin-dob-correction-and-username-revoke` | superadmin |
| `/users/:id` | `04-guardian-decline-x3` | superadmin |
| `/users/:id/dob-correction` | `08-admin-dob-correction-and-username-revoke` | superadmin |
| `/moderation` | `20-held-investigations-holds` | superadmin |
| `/moderation/reports/:id` | `20-held-investigations-holds` | superadmin |
| `/moderation/appeals/:id` | `54-b304-record-appeal` | superadmin |
| `/moderation/held-investigations` | `20-held-investigations-holds` | superadmin |
| `/moderation/contact-enquiries` | `22-contact-enquiries-escalate` | superadmin |
| `/moderation/contact-enquiries/:id` | `22-contact-enquiries-escalate` | superadmin |
| `/moderation/media` | `18-fc10-media-upload` | superadmin |
| `/moderation/media/:id` | `34-b037-profile-image-review-admin` | superadmin |
| `/moderation/suspected-illegal` | `65-suspected-illegal-imagery` | superadmin |
| `/moderation/suspected-illegal/:id` | `65-suspected-illegal-imagery` | superadmin |
| `/username-reviews` | `30-b139-username-reviews-admin` | superadmin |
| `/username-reviews/:id` | `30-b139-username-reviews-admin` | superadmin |
| `/categories` | `27-b114-search-everywhere-audit-log` | superadmin |
| `/categories/new` | `93-a-admin-role-sweep` | superadmin |
| `/contest` | `15-second-run-new-work` | superadmin |
| `/contest/history` | `15-second-run-new-work` | superadmin |
| `/contest/cycles/new` | `15-second-run-new-work` | superadmin |
| `/contest/impressions` | `15-second-run-new-work` | superadmin |
| `/contest/cycles/:id` | `15-second-run-new-work` | superadmin |
| `/contest/cycles/:id/edit` | `93-a-admin-role-sweep` | superadmin |
| `/competitions` | `70-r118-competition-admin` | superadmin |
| `/competitions/new` | `70-r118-competition-admin` | superadmin |
| `/competitions/created` | `70-r118-competition-admin` | superadmin |
| `/competitions/:id` | `70-r118-competition-admin` | superadmin |
| `/tournaments` | `89-a-1-admin-list-and-create` | coordinator, superadmin |
| `/tournaments/new` | `89-a-1-admin-list-and-create` | superadmin |
| `/tournaments/age-proofs` | `89-b-entry-and-players` | superadmin |
| `/tournaments/age-proofs/:id` | `89-d-2-age-proof-review-admin` | superadmin |
| `/tournaments/:id` | `89-a-1-admin-list-and-create` | superadmin |
| `/tournaments/:id/entries` | `89-a-2-admin-detail-setup` | superadmin |
| `/tournaments/:id/matches` | `89-e-2-results-standings-progression` | superadmin |
| `/tournaments/:id/matches/new` | `89-e-draw-schedule-matches` | superadmin |
| `/tournaments/:id/matches/:id` | `89-e-2-results-standings-progression` | superadmin |
| `/tournaments/:id/matches/:id/edit` | `89-e-draw-schedule-matches` | superadmin |
| `/tournaments/:id/generate` | `89-e-draw-schedule-matches` | superadmin |
| `/tournaments/:id/schedule` | `89-e-draw-schedule-matches` | superadmin |
| `/tournaments/:id/standings` | `89-e-2-results-standings-progression` | superadmin |
| `/tournaments/:id/progression` | `89-e-2-results-standings-progression` | superadmin |
| `/tournaments/:id/entries/:id/players` | `89-b-entry-and-players` | superadmin |
| `/clubs` | `84-ch-q5-disable-clubs-fan-api` | coordinator, superadmin |
| `/media` | `27-b114-search-everywhere-audit-log` | superadmin |
| `/media/preview/:id` | `93-a-admin-role-sweep` | superadmin |
| `/media/upload` | `68-admin-media-upload` | superadmin |
| `/settings` | `24-b271-admin-two-factor` | superadmin |
| `/settings/roles/new` | `35-b057-admin-add-role` | superadmin |
| `/settings/roles/edit/:id` | `08-admin-dob-correction-and-username-revoke` | superadmin |
| `/settings/roles/delete/:id` | `93-a-admin-role-sweep` | superadmin |
| `/settings/roles/delete` | `93-a-admin-role-sweep` | superadmin |
| `/settings/points-caps` | `93-a-admin-role-sweep` | superadmin |
| `/profile` | `06-login-routing` | superadmin |
| `/search` | `15-second-run-new-work` | superadmin |
| `/activity` | `27-b114-search-everywhere-audit-log` | superadmin |
| `/no-such-page` | `89-g-coordinator-and-role-matrix` | superadmin |

## Noticed along the way (not dark mode, nothing changed)

- The Edit Profile window has no `dialog` role, so assistive technology is not told it is a window.
