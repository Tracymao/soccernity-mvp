# FX4: Admin Console fixes before launch

Branch `fix/fx4-admin`, from `origin/main` at `fcc0e090d042cb684b877e320e706c10ded6fc5c` (`e7cd5ce1` is an ancestor). Pull request [#1406](https://github.com/Tracymao/soccernity-mvp/pull/1406). Founder defaults and decisions dated 2026-12-23.

All six items were confirmed in the code before they were changed.

## 1. Tables on phones

**What was wrong.** The table frames used `overflow: hidden` around fixed grid columns, so columns were cut off with no way to reach them. The Moderation tabs did not wrap. A long unbroken username widened the Talents week page. The date of birth corrections row has seven cells on a four column grid.

**What changed.** Each table frame now scrolls sideways inside itself and, below 1024px, its rows keep a readable minimum width: Dashboard latest posts (`DashboardPage.css`), Users (`users/users.css`), Articles and Categories (`content/content.css`, `ArticlesPage.tsx`), and the other tables that share these styles (moderation, suspected illegal imagery, username reviews, activity, media, media review, contest, settings roles, invitations). Moderation tabs wrap. Talents slot text and suggestions wrap anywhere (`talents/talents.css`). At 720px and below each date of birth correction is a card with a label on every value (`users/users.css`, `DobCorrectionRequestsPage.tsx`).

**Tests.** Layout is checked in the browser by specs 93-a, 93-b, 93-d and 93-f.

## 2. Try again on load errors

**What was wrong.** The four screens showed an error with no way to load again.

**What changed.** New shared button `components/TryAgainButton.tsx` (44px tall). `MediaPreviewPage.tsx` (`retry`; a server fault no longer shows the "File not found" heading; a missing file is unchanged), `contest/ContestFormPage.tsx` (`loadAttempt`), `settings/PointsCapsPage.tsx` (`retryLoad`), `users/DobCorrectionRequestsPage.tsx` (`load`, reloading the same page of results, including after Load more).

**Tests.** `media.test.tsx`, `contest.test.tsx`, `pointsCaps.test.tsx`, `childDetailsVetting.test.tsx`.

## 3. Dialog focus

**What was wrong.** The Talents dialogs and the point caps confirmation did not take focus, ignored Escape and did not return focus.

**What changed.** Both use the existing `useDialogFocus` hook. `talents/TalentWeekPage.tsx` (`Modal`, `openDialog`, `closeDialog`) and `settings/PointsCapsPage.tsx` (`CapsConfirm`; focus returns to Save). Cancel takes focus first, except the publish dialog, where its checkbox does.

**Tests.** `TalentWeekPage.test.tsx` (each dialog with Escape and Cancel), `pointsCaps.test.tsx`.

## 4. Pages a role cannot open

**What was wrong.** The sidebar listed pages the role could not use, and opening one showed the page's headings with a refused request.

**What changed.** One table of screens and roles, `auth/routeAccess.ts` (`gateForPath`, `mayOpenPath`), replaces `auth/coordinatorFence.ts`. `auth/RequireRoleAccess.tsx` shows `NoAccessPage` before the screen loads anything. `layout/adminNav.ts` uses the same role lists (`CONTENT_GATE`, `MODERATION_GATE` in `auth/adminRoles.ts`). A tournament coordinator opening the home page still goes to Tournaments. A load failure on a page the role can open is unchanged.

| Role | Sidebar |
|---|---|
| Editor | Dashboard, Articles, Categories, Contest, Talents, Competitions, Tournaments, Clubs, Media, Activity |
| Moderator (vetted or not) | Dashboard, Users, Moderation, Username reviews, Contest, Talents, Competitions, Tournaments, Clubs, Activity |
| Tournament coordinator | Tournaments, Clubs |
| Admin, Superadmin | Everything, including Settings |

Vetting does not change the sidebar: the vetting rules apply to individual records, which the pages already handle.

The no-access page keeps its "No access" title, its one line of explanation and its link home. Only the main sentence gained its full stop.

**Tests.** `routeAccess.test.tsx` (every route has a rule, and the sidebar agrees with the route rules), `navByRole.test.tsx`, `AdminShell.test.tsx`, `roleCases.ts`. Spec 93-a's role sweep is updated to this decision.

## 5. Staff name on "Recorded … by name"

**What was wrong.** `settings/RoleFormPages.tsx` looked the name up in a list of the newest 250 staff. There was no read of one staff member.

**What changed.** New `GET /admin/staff/:id` returning `{ id, displayName }` (superadmin and admin; 404 when there is no such account), in `admin-staff-roles.controller.ts` (`displayName`) and `admin-staff-roles.service.ts` (`getStaffDisplayName`). The page calls it (`api/adminStaff.ts` `getStaffDisplayName`).

**Tests.** Controller and service specs, `settingsRoles.test.tsx`. Spec 93-e covers it in a whole run.

## 6. Optional reason on Dismiss

**What changed.** `moderation/dto/action-report.dto.ts` accepts an optional `reason` of up to 500 characters (the same limit as the other moderation reasons). `moderation.service.ts` `actionReport` trims it and keeps it in the action-log row's existing notes as `dismissed; reason=...`, so there is no migration. A reason sent with any other action is refused. Both dismiss screens (`ReportDetailPage.tsx` and, for Contact Us reports, `EnquiryReportView.tsx`) show the box (`moderationShared.tsx` `DismissReasonField`). The action log reads "Dismissed. Reason: ..." (`api/adminActionLog.ts` `readableNotes`). Dismissing with no reason sends and stores exactly what it did before.

**Tests.** `moderation.service.spec.ts`, `admin-moderation.controller.http.spec.ts`, `moderation.test.tsx`, `contactEnquiries.test.tsx`, `auditLog.test.tsx`, and new spec `e2e/tests/93-h-dismiss-reason.spec.ts`.

## Checks run in the container

Jest (`--runInBand`) on the specs beside the changed API files, Vitest one file at a time on the admin test files beside the changes, `tsc --noEmit` in `apps/admin` and `services/api`, and eslint on the changed files. All passed.

## Browser test runs

Workflow "E2E Playwright (on demand)" on `fix/fx4-admin`. No application code changed between the runs.

| Run | Filter (spec files) | Passed | Failed | Skipped | Minutes |
|---|---|---|---|---|---|
| [51464318248](https://github.com/Tracymao/soccernity-mvp/actions/runs/51464318248) (`a26c997`) | 93-a, 93-b, 93-c, 93-d, 93-e, 93-f, 93-h | 119 | 2 | 0 | 11 |
| [51467648329](https://github.com/Tracymao/soccernity-mvp/actions/runs/51467648329) (`91ea52d`) | 22-contact-enquiries, 27-b114, 30-b139, 35-b057, 50-b286, 55-b304, 89-b, 89-d-3, 89-e, 89-f, 89-g, 93-g-invitations | 245 | 11 | 8 | 20 |
| [51471516403](https://github.com/Tracymao/soccernity-mvp/actions/runs/51471516403) (`7a0281b`) | 30-b139, 35-b057, 89-d-3, 89-e-draw, 89-g, 93-b, 93-f, 93-g-invitations | 147 | 0 | 0 | 12 |

Every spec file listed has now passed in full. In the first run: 93-a (27), 93-c (13), 93-d (18), 93-e (23, including the staff name test in a whole run) and 93-h (3). In the third: 93-b (25), 93-f (12), 93-g-invitations (18), 30-b139 (9), 35-b057 (6), 89-d-3 (9), 89-e-draw (23) and 89-g (45). The other files of the second run passed there.

### Tests updated for the new role screens (founder approved)

The 13 failures in the first two runs had one cause. The tests expected what a role saw before item 4: the page with its own refusal card or message, or the old sidebar rows. The role now gets "You don’t have access to this page." (`auth/RequireRoleAccess.tsx`, rules in `auth/routeAccess.ts`). The founder approved updating them. Each now expects the no-access page or the new sidebar rows, and the checks that the server refuses the role are kept or added.

| Test (file and old line) | Expected before | Expects now |
|---|---|---|
| `93-b...:117` | a moderator sees the form at `/categories/new` | no-access page |
| `93-f...:225` | an editor sees an error above an empty corrections table | no-access page |
| `93-g-invitations:338` | an editor sees the Invitations heading and an alert | no-access page |
| `30-b139...:160` | an editor sees "Couldn’t load the review requests" | no-access page |
| `35-b057...:185` | a moderator sees "You aren't allowed to add accounts" | no-access page |
| `89-d-3...:240` (F5) | an editor sees the Age proofs card | no-access page |
| `89-e-draw-schedule-matches:1344` (E21) | an editor and a moderator see the match screens with the API's refusal | no-access page |
| `89-g...:1636` (G9a) | the editor sidebar has every row, with Settings | the rows in item 4 |
| `89-g...:1636` (G9b) | the moderator sidebar has every row, with Settings | the rows in item 4 |
| `89-g...:1752` (G20a) | the editor sees the age proofs refusal, then the match screens | no-access page |
| `89-g...:1718` (G20b) | a moderator sees "You can’t create tournaments", then the match screens | no-access page |
| `89-g...:1718` (G20c) | the same for a moderator who is not vetted | no-access page |
| `89-g...:2050` (G23c) | an editor sees "You aren't allowed to add accounts" | no-access page |

E21 and G20a to G20c also had later lines expecting the old match screens, updated the same way. The 8 tests of `30-b139` skipped in the second run ran and passed in the third.

### Other check

`build-and-test` failed once on `a26c997` in one web app test (`CreateProfilePage`, "renders every field"), in code this branch does not change. It passed on `91ea52d`. The test reads a field before the profile has loaded.

## Not run

- No full Jest or Vitest suite, root `npm test`, build or local Playwright run (the shared rules for this work).
- No Figma change.

## For the UI/UX session (Figma)

- **Sidebar:** differs by role, as in the table under item 4.
- **No-access page:** the sentence is now "You don’t have access to this page." and it appears on every screen a role cannot open. It has no "Try again".
- **Tournament tabs:** editors and moderators see only Details and Entries (changed in a follow-up to this work); coordinators, admins and superadmins see Details, Entries, Matches and Standings.
- **Tables below 1024px:** each scrolls sideways inside its card; the page does not. Moderation tabs wrap to a second line. Long Talents usernames wrap.
- **Date of birth corrections at 720px and below:** stacked cards with "User:", "Age group:", "Asked by:", "Asked:", "Closes:" and "Reason:" labels; 44px buttons and links.
- **"Try again" button:** new outline button on media preview, contest edit, point caps and date of birth corrections. Media preview's load fault shows "Couldn’t load this file. Please try again from the library." without a "File not found" heading.
- **Dialogs:** a visible focus on Cancel (or the publish checkbox) when a Talents or point caps dialog opens.
- **Report page:** new "Reason (optional)" text box above the action buttons, with the line "Saved only when you dismiss the report." The same box is on the Contact Us report view.
- **Action log:** a dismissal with a reason reads "Dismissed. Reason: …".
