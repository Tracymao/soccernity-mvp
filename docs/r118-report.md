# R118 report: Competition umbrella, part 4a, admin screens (B-100 / B-052)

Branch `dev/r118-competition-admin-ui`, 2026-12-01, from `origin/main` after R115 (PR #1016). Admin app only, plus one e2e spec and docs. `services/api`, `apps/web`, the Decision Log and the legal drafts are untouched. No API change was needed.

## 1. What was read

- `docs/r115-report.md`.
- API: `admin-competitions` controller, service and DTOs; `competition` constants, rules and lifecycle service; the Sports Hub's `GET /sports/fixtures` and `GET /sports/leagues`.
- Admin app: the two stubs, the Contest pages, helpers and CSS, `adminClient`, routes, nav, `AdminPageHeader`, `TwoFactorDialog`, the Talents dialog.
- e2e helpers, `playwright.config.ts`, spec 43 (match seeding).

## 2. What was built

| Route | Screen |
|---|---|
| `/competitions` | List: name, type, status, opens, closes, entries; status and type filters; newest first; "Load more" on the API cursor; loading, empty, filtered-empty and error states; "Create competition" for editor and superadmin |
| `/competitions/new` | Create form. Saves a draft and opens its manage page. A moderator gets a "not allowed" card |
| `/competitions/:id` | Manage page |
| `/competitions/created` | Redirects to `/competitions` |

Manage page controls:

| Status | Editor and superadmin | Moderator |
|---|---|---|
| Draft | Edit every field, find, attach and remove fixtures, Open, Cancel | View |
| Open | Extend closing date and voting closes, Close, Cancel | View |
| Closed | Extend voting closes while voting runs, Cancel | View |
| Scored, Judged, Published, Cancelled | View | View |

Open, Close and Cancel ask first. API error messages are shown as sent, including a refused fixture and Open with no fixture. Nothing for scoring, judging or publishing is rendered. There is no points, prize or money field. The audit log is unchanged.

Dates are shown and typed as Europe/London and sent with an offset (`2027-06-20T18:00:00+01:00`). The hour skipped when clocks go forward is refused; the hour that happens twice is read as the first one. A draft edit sends only the fields that changed.

Files: `apps/admin/src/api/competitions.ts` and `apps/admin/src/pages/competitions/`. `CompetitionCreatedPage.tsx` and the old stub test are deleted.

## 3. Layout choices for UI/UX review

There are no Figma frames for these screens. They use the Contest admin's `ct-*` styles; `competitions.css` adds column widths, a details grid and spacing, with existing tokens only. No new colour, font or animation.

1. List page header: "Competitions", then an "All competitions" row with the create button on the right.
2. Filters: two selects above the table, applied on change.
3. Table: the Cycle History table with columns Name, Type, Status, Opens, Closes, Entries, "View ›". It scrolls sideways when narrow.
4. Status pill: navy for Open, green tint for every other status.
5. "Load more" button under the table rather than numbered pages.
6. Create form: one card in the stub's field order, sections split by dividers. "Voting closes" sits beside Opens and Closes.
7. "Custom scoring method" is always shown, disabled unless the mechanism is Custom.
8. "Leaderboard visibility" is a checkbox (the stub showed the word "Public").
9. Name and brief show a character count; they do not hard-stop typing.
10. Create errors appear after the first submit. Draft-edit errors appear as you type.
11. Manage page order: title with actions on the right, summary card (status, entries, timestamps), details or edit form, fixtures, extend dates.
12. A draft shows the edit form in place of the read-only details.
13. "Open competition" is disabled while a draft has unsaved changes.
14. Fixtures: a table, with the match search below it in the same card (date, league, team, "Find matches"); one "Attach" per result.
15. "Extend dates" is its own card at the bottom of the page.
16. Confirm dialog: `TwoFactorDialog` (focus trap, Escape) with the competition name; the dismiss button is "Go back", so it is not confused with cancelling the competition.
17. Success messages are one line under the title.
18. A moderator sees a "View only" line.
19. The long edit form puts the fixtures well below the fold (screenshot 02).

## 4. New strings

All are inline in the components, where admin strings live. No existing string was reworded. The stubs' strings were removed with the stubs.

**List:** "All competitions" · "Create competition" · "Status" · "All statuses" · "Type" · "All types" · "Name" · "Opens" · "Closes" · "Entries" · "View ›" · "View {name}" · "Load more" · "Loading competitions…" · "No competitions yet" · "No competition has been created." · "No competitions match" · "Try a different status or type." · "Couldn’t load competitions." · "Try again" · "Newest first. Times are UK time (Europe/London)."

**Labels:** Prediction · Commentary · Accuracy-scored · Community vote · Custom · Draft · Open · Closed · Scored · Judged · Published · Cancelled

**Create and edit form:** "← Competitions" · "Create Competition" · "Competition name" · "Competition type" · "Scoring mechanism" · "Mechanism" · "Custom scoring method" · "Only required when the mechanism is Custom." · "Entry brief" · "Entry window" · "Voting closes" · "Dates and times are UK time (Europe/London)." · "Voting closes 72 hours after closing unless you change it." · "Entries allowed per player" · "1 to 5." · "Leaderboard visibility" · "Show on the public Competition leaderboard" · "Cancel" · "It is saved as a draft." · "Saving…" · "Save changes" · "Check the fields marked above." · "Couldn’t create the competition. Please try again." · "You can’t create competitions" · "Only editors and superadmins can create competitions."

**Field errors:** "Enter a name." · "Use 80 characters or fewer." · "Enter the entry brief." · "Use 2000 characters or fewer." · "Describe the custom scoring method." · "Enter a date and time." · "That time does not exist in London on that date (the clocks go forward)." · "Closing must be after opening." · "Voting must close after entries close." · "Enter a whole number from 1 to 5."

**Manage page:** "Open competition" · "Close entries" · "Cancel competition" · "Save your changes before opening." · "View only. Editors and superadmins manage competitions." · "Entries: {n}" · "Created" · "Opened" · "Closed" · "Results ready" · "Published" · "Cancelled" · "Times are UK time (Europe/London)." · "Details" · "Public Competition leaderboard" · "Shown" · "Hidden" · "Saved." · "Competition opened." · "Entries closed." · "Competition cancelled." · "New dates saved." · "Loading the competition…" · "Competition not found" · "No competition matches that id." · "Something went wrong. Please try again."

**Dialogs:**

- "Open this competition?" / "Its status changes to Open. After that you can only move closing dates later. Nothing else, including fixtures, can be changed." / "Open competition"
- "Close entries?" / "Entries close now, even if the closing date has not arrived. You cannot reopen them." / "Close entries"
- "Cancel this competition?" / "It is marked Cancelled and cannot be restarted. It is not deleted." / "Cancel competition"
- "Go back" · "Working…"

**Fixtures:** "Fixtures ({n})" · "No fixtures attached. A prediction competition needs 1 to 10 to open." · "Match" · "League" · "Kickoff" · "Status" · "Voided" · "Remove" · "Remove {match}" · "{home} v {away}" · "Unknown" · "Add a fixture" · "Match date" · "All leagues" · "Team" · "Filter by team name" · "Find matches" · "The match date is the UTC date. Kickoff times below are UK time. The team box filters the matches loaded so far." · "Loading matches…" · "No matches found." · "Attach" · "Attach {match}" · "Attached" · "Load more matches"

**Extend dates:** "Extend dates" · "Save new dates" · "Dates can only move later. UK time (Europe/London)." · "Moving the closing date does not move voting closes." · "Enter a real UK date and time." · "The closing date can only move later, to a time in the future." · "Voting closes can only move later." · "Voting must close after entries close."

## 5. The API against docs/r115-report.md

Nothing that the e2e run exercised behaved differently. Points worth knowing:

1. **Cancel on Scored and Judged.** The API allows it, as the report says. The brief says those two are read-only, so the screens offer no Cancel there. Nothing can reach either status until R117. **Founder or R118b to settle which is meant.**
2. **Match date is a UTC day.** `GET /sports/fixtures` takes a UTC date, so in summer a match kicking off between 00:00 and 01:00 UK time is listed under the previous date. This is the one date on these screens that is not London; the screen says so.
3. **No team search.** The team box filters the matches already loaded (50 a page, "Load more matches" for the rest).
4. **Searching can call the sports provider.** The admin search uses the public fixtures route, which refreshes a stale date from the provider and so counts against its quota. The leagues list only holds leagues already cached.
5. **Extending does not move voting.** While draft a default voting date follows the closing date; after Open it does not. The extend card says so and blocks a closing date past voting.
6. **`createdByAdminId`** is returned but not shown: it is an id with no name.

## 6. Tests

**The full admin suite and the full e2e suite were not run.** They are left to QA (R113).

From `apps/admin`, one file at a time, `vitest run --no-file-parallelism <file>`:

| File | Passed |
|---|---|
| `src/pages/competitions/competitionForm.test.ts` | 6 / 6 |
| `src/pages/competitions/CompetitionListPage.test.tsx` | 8 / 8 |
| `src/pages/competitions/CreateCompetitionPage.test.tsx` | 8 / 8 |
| `src/pages/competitions/CompetitionManagePage.test.tsx` | 23 / 23 |
| `src/app/routes.test.tsx` (edited) | 47 / 47 |
| `src/noDeveloperNotes.test.ts` (scans the new pages) | 2 / 2 |

- `tsc --noEmit -p tsconfig.json` in `apps/admin`: no errors.
- `eslint src/api/competitions.ts src/pages/competitions src/app/routes.tsx src/app/routes.test.tsx`: no errors.
- `tsc --noEmit -p tsconfig.json` in `e2e`: no errors in spec 70.

From `e2e`, against the local Docker Postgres (scratch database `soccernity_qa`) and Redis:

```
SPORTS_DATA_API_KEY= SPORTS_DATA_BASE_URL=http://127.0.0.1:9 npx playwright test 70-r118
```

2 / 2 passed. The two sports variables were overridden so the run could not use the provider; the two matches are seeded rows.

## 7. Screenshots

`docs/r118-screens/`, desktop 1440 wide, QA data only: create form (01), draft (02), Open confirm (03), open (04), closed (05), editor list (06), moderator list (07), moderator manage (08). The date boxes show US order because the test browser's locale is US; the browser draws them.
