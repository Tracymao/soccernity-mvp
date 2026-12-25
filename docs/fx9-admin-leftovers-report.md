# FX9: Admin Console leftovers

Branch `fix/fx9-admin-leftovers`, from `origin/main` at `851721046b65ad1b7a8740eedc580015b2b4b16d`. Pull request [#1411](https://github.com/Tracymao/soccernity-mvp/pull/1411). Code only, no Figma.

All five items were confirmed in the code before they were changed.

## 1. Activity log at phone width

**What was wrong.** `pages/activity/activity.css` gave four columns fixed widths (640px together) and, below 1024px, a row only 800px wide. The Action and Notes columns shared what was left, about 20px each, so a note ran down the page a few characters at a time.

**What changed.**
- `activity.css`: below 1024px each row is a card with a label on every value, and nothing scrolls sideways. The column headings stay for screen readers. The Target link is at least 44px tall.
- `activity.css`: from 1024px it is still a table. The columns have minimum widths (Notes at least 220px, 260px in "My activity"), and a narrower frame scrolls inside itself.
- `AuditLogPage.tsx` (`ActivityRow`): each cell carries its column name (`data-label`).

**Tests.** `auditLog.test.tsx` (every cell is labelled with its heading). New spec `e2e/tests/93-i-activity-log-narrow.spec.ts`: 390px, 885px and 1024px.

## 2. Article form hint

**What was wrong.** "No active categories exist yet. add one first."

**What changed.** `pages/articles/CreateArticlePage.tsx`: the link reads "Add one first".

**Tests.** `articlesCategories.test.tsx`. Spec 93-b passes.

## 3. Refused emergency contact rows

**What was wrong.** The Notes printed the stored note, `player=<id> refused=<code> reason=<typed>`.

**What changed.** `api/adminActionLog.ts` (`readableNotes`, `refusedContactNotes`): the Notes read, for example, "Player not on the team sheet. Player: <id>. Reason given: <typed reason>". Every reason the reveal can log has a phrase:

| Stored code | Notes begin |
|---|---|
| `tournament_match_player_not_found` | Player not on the team sheet. |
| `tournament_match_player_not_cleared` | Player not cleared. |
| `tournament_match_not_found` | Match not found or cancelled. |
| `tournament_not_found` | Tournament not found. |
| `tournament_matches_closed` | Tournament not open or running. |
| `tournament_match_contact_not_held` | No contact held. |

A code added later reads "Emergency contact not shown." and is still not printed. The contact is never in the note.

The stored note is unchanged, so the code is still there for support and rows already in the log read the new way. No API code changed.

**Tests.** `auditLog.test.tsx`, `auditLogByRole.test.tsx`. Spec 89-f, test F25, expected the stored code on screen, which is what this item removes. It now expects the words and checks that the code is not there. F18, which checks the stored note, is unchanged.

## 4. Dismiss notes

**What was wrong.** A dismissal with no reason showed the stored word "dismissed"; with a reason it showed "Dismissed. Reason: …". The other decisions showed their stored keys.

**What changed.** `api/adminActionLog.ts` (`readableNotes`). Screen text only; the stored notes and the API are unchanged.

| Row | Stored | Shown |
|---|---|---|
| Report actioned | `dismissed` | Dismissed. |
| Report actioned | `dismissed; reason=…` | Dismissed. Reason: … |
| Report actioned | `content_removed` | Content removed. |
| Report actioned | `warning_issued` | Warning issued. |
| Report actioned | `user_suspended` | Account suspended. |
| Report actioned | `room_deactivated` | Room deactivated. |
| Appeal decided | `upheld` / `overturned` | Appeal upheld. / Appeal overturned. |
| Report escalated | `escalatedToAuthority=true: …` | An external authority was contacted. Notes: … |
| Report escalated | `escalatedToAuthority=false: …` | Not yet reported to an external authority. Notes: … |

"Appeal recorded, decision pending" already read as a sentence and is unchanged.

**Tests.** `auditLog.test.tsx`. Specs 93-h, 56 and 60 pass.

## 5. Moderation queue wording

**Who is told, as the code has it** (`moderation.service.ts`, `actionReport` and `decideAppeal`):

| Decision | Person who reported | Reported person | Guardian, if the reported person is under 18 |
|---|---|---|---|
| Dismiss | app notice and email | app notice only | nothing |
| Remove content | app notice and email | app notice only | email |
| Warn | app notice and email | app notice only | email |
| Suspend | app notice and email | app notice, and an email when the account is suspended by it | email |
| Deactivate room | app notice, no email | app notice only | email |
| Appeal upheld or overturned | nothing | app notice and email | email |

- Someone who reported without an account gets the email only.
- The app notice carries no detail. The web app shows it as "You have a new notification".
- Guardian emails need a confirmed guardian and are not sent when guardian notices are switched off for the account.
- A report made from a Contact enquiry tells nobody.

**What was wrong.** The queue said both people are told. For an appeal the person who reported is not told.

The reported person **is** sent an app notice when a report is dismissed, so the sentence "Dismissing tells only the person who reported it" would not be accurate and was not used.

**What changed.** `pages/moderation/ModerationQueuePage.tsx`, the note above the list and the callout below it (`.mod-callout__text` in `moderation.css` spaces its paragraphs). Who is notified is unchanged.

**Tests.** `moderation.test.tsx`.

**Report page (added after the first five items, asked for by the founder).** The line under the action buttons read "Once actioned, both the reporter and the reported user are notified of the outcome." The reported person's app notice does not state the outcome. `pages/moderation/ReportDetailPage.tsx` (`whoIsToldLine`) now says who is told, for the report on screen: whether the person who reported has an account, whether it is a Banter Room report, and whether Suspend User is offered. The Remove Content sentence is unchanged and now sits in its own paragraph above. Tests: `moderation.test.tsx` (two cases).

## Checks run in the container

Vitest one file at a time: `auditLog.test.tsx`, `auditLogByRole.test.tsx`, `articlesCategories.test.tsx`, `moderation.test.tsx`, `noDeveloperNotes.test.ts`, and for the report page `contentRemoval`, `holds`, `suspensionAppealContext`, `messageReport`, `contextMessages`, `reasonCategory`, `roomReactivation`, `holdControlsRestricted` and `contactEnquiries`. All passed. `tsc --noEmit` in `apps/admin` and `e2e`, and the `apps/admin` lint script. All passed.

## Browser test runs

Workflow "E2E Playwright (on demand)" on `fix/fx9-admin-leftovers`.

| Run | Filter (spec files) | Passed | Failed | Skipped | Minutes |
|---|---|---|---|---|---|
| [51689049119](https://github.com/Tracymao/soccernity-mvp/actions/runs/51689049119) (`6edb1ed`) | 22-contact-enquiries, 27-b114, 34-b037, 47-b284-admin-message-report, 53-b304, 55-b304, 56-b304, 60-b309, 89-d-3, 89-f, 93-a, 93-b, 93-h, 93-i | 171 | 1 | 2 | 13 |
| [51690832796](https://github.com/Tracymao/soccernity-mvp/actions/runs/51690832796) (`61a97b7`) | 93-i | 3 | 0 | 0 | 3 |
| [51694329998](https://github.com/Tracymao/soccernity-mvp/actions/runs/51694329998) (`5656cdd`, after the report page change) | 20-held, 22-contact-enquiries, 27-b114, 28-b284, 47-b284-admin-message-report, 50-b286, 51-b289, 53-b304, 54-b304, 55-b304, 60-b309, 64-room, 93-a, 93-h | 104 | 0 | 0 | 10 |

Every file except 93-i passed in full in the first run: 22 (7), 27 (6), 34 (7), 47 (5), 53 (5), 55 (9), 56 (3), 60 (8), 89-d-3 (9), 89-f (57), 93-a (27), 93-b (25) and 93-h (3).

The one failure was in the new spec's own setup. It signed in a superadmin who was not child-safety vetted and seeded a row for a report that does not exist, which the server does not list for that admin. The spec now signs in a vetted superadmin (`61a97b7`). No application code changed between the two runs. The 2 skipped tests are the rest of 93-i, which runs in order.

Every spec file dispatched has now passed in full. The third run repeats the specs that open the report page, on the last application code change.

## Not run

- No full Jest or Vitest suite, root `npm test`, build or local Playwright run (the shared rules for this work).
- No API tests: no API code changed.
- No Figma change.

## Seen but not changed

- **Deactivate room:** the person who reported gets no outcome email, because there is no email text for that decision.
- **Other log notes** still show stored strings: emergency contact **shown** rows (`player=… reason=…`), account holds (`hold=…; report=…`), room reactivation and Contact enquiry escalation.

## For the UI/UX session (Figma)

- **Activity log below 1024px:** each row is a card. Labels down the left: "Time", "Actor" (audit log only), "Action", "Target type", "Target", "Notes". A thin rule between cards, no heading row. Target links are 44px tall.
- **Activity log from 1024px:** same columns, tighter spacing (12px gaps, 16px sides); scrolls sideways inside its card when narrow. At 1024px the Notes column is off to the right until scrolled, so a row with a long note is taller than what is in view.
- **Activity log notes:** the sentences in the tables under items 3 and 4.
- **Report page, under the action buttons:** two paragraphs where there was one. First the unchanged content sentence ("Remove Content hides it from everyone but you and the other moderators; the original is kept as evidence." or "Recording an action does not by itself remove content."). Then who is told. For a post reported by an account holder: "The person who reported is emailed the outcome and gets a notice in the app. The reported person gets a notice in the app that does not say what was decided, even when the report is dismissed. When Suspend User suspends their account, they are also emailed. If they are under 18, their guardian is emailed about every decision except a dismissal, unless guardian notices are switched off for the account." Without an account the first sentence reads "The person who reported has no account and is emailed the outcome." A Banter Room report adds "Deactivating the room sends them no email." and has no Suspend User sentence; neither do team and fixture reports.
- **New article:** hint reads "No active categories exist yet. Add one first."
- **Moderation queue, note above the list:** "Appeals are reviewed by a **different** admin or moderator than the one who made the original decision. The reported person is emailed the outcome of an appeal and gets a notice in the app. If they are under 18, their guardian is emailed too, unless guardian notices are switched off for the account. The person who reported is not told."
- **Moderation queue, callout below the list,** now four paragraphs:
  1. "Remove Content hides the reported post, comment or message from everyone but the moderators. Suspend User suspends the account behind a user, post, comment or message report, after you confirm. Warn User and Dismiss Report only record the decision."
  2. "The person who reported is emailed the outcome and gets a notice in the app. Deactivating a room sends them no email, and someone who reported without an account gets only the email."
  3. "The reported person gets a notice in the app that does not say what was decided, even when the report is dismissed. When Suspend User suspends their account, they are also emailed. If they are under 18, their guardian is emailed about every decision except a dismissal, unless guardian notices are switched off for the account."
  4. "Reports made from Contact enquiries tell nobody."
