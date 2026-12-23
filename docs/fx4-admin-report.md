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

- [Run 51464318248](https://github.com/Tracymao/soccernity-mvp/actions/runs/51464318248), filter `93-a` to `93-f` and `93-h` (the seven named spec files): in progress when this was written. Totals and minutes not yet known.

## Not run

- No full Jest or Vitest suite, root `npm test`, build or local Playwright run (the shared rules for this work).
- No Figma change.

## For the UI/UX session (Figma)

- **Sidebar:** differs by role, as in the table under item 4.
- **No-access page:** the sentence is now "You don’t have access to this page." and it appears on every screen a role cannot open. It has no "Try again".
- **Tournament detail (not changed here):** editors and moderators still see the Matches and Standings tabs, which now lead to the no-access page.
- **Tables below 1024px:** each scrolls sideways inside its card; the page does not. Moderation tabs wrap to a second line. Long Talents usernames wrap.
- **Date of birth corrections at 720px and below:** stacked cards with "User:", "Age group:", "Asked by:", "Asked:", "Closes:" and "Reason:" labels; 44px buttons and links.
- **"Try again" button:** new outline button on media preview, contest edit, point caps and date of birth corrections. Media preview's load fault shows "Couldn’t load this file. Please try again from the library." without a "File not found" heading.
- **Dialogs:** a visible focus on Cancel (or the publish checkbox) when a Talents or point caps dialog opens.
- **Report page:** new "Reason (optional)" text box above the action buttons, with the line "Saved only when you dismiss the report." The same box is on the Contact Us report view.
- **Action log:** a dismissal with a reason reads "Dismissed. Reason: …".
