# TRN-4D: Tournament Coordinator, fixtures, results and tables in the Admin Console and the web app (code)

Decision Log #807, register B-412 (built), Section 344. Code and specs only: no API change, no migration, no Figma change.

## Read these first

1. **One API gap blocks two public tabs.** `GET /public/tournaments/:id` returns `stages: [{ name, status }]` with no stage id, and
   standings and the bracket are read by stage id. So the public **Tables** and **Bracket** tabs cannot be reached today and stay
   hidden. The pages, the parsers and the specs are built (the specs use fixtures with ids). The brief said to stop and report a
   needed backend change, so none was made. The fix is two lines in
   `services/api/src/modules/tournaments/public-tournaments.service.ts`: add `id: true` to the stages `select` (about line 47) and
   `id: s.id` to the `stages` map (about line 63). The web needs no change after that.
2. **Branch name.** The brief names `trn-4d-tournament-matches-web-admin`. The session harness fixed the branch as
   `claude/trn-4d-tournament-coordinator-0s22rz`, so the work is there.
3. **Base.** The branch started at `main` `aa8062bc` (TRN-4A, TRN-4A2, TRN-4B, TRN-4C, TRN-4C2 and TRN-3D3 all merged). `main` then
   moved to `09d5ef9c`; it was merged into the branch with no conflicts. This pass is Decision Log **#807** and register Section
   **344** (the next free numbers after A8-B took #806 / Section 343).
4. **Not looked at in a browser.** Everything below was checked by specs and type checks only. Nothing was opened in a browser, no
   mobile width was looked at by eye, and dark mode was not checked.

## What changed

### Admin Console (`apps/admin`)

| Area | What | Files |
| --- | --- | --- |
| One role helper | `roleMeetsGate`, the API's gates copied by name, `can.*`, `mayActOnStaffRole`, `mayAssignStaffRole`, `useCan`. Every role comparison in the Console now goes through it (action log, Talent Week, competitions, search, profile, tournaments, staff). | `auth/adminRoles.ts` |
| Roles | `ADMIN_STAFF_ROLES` gains `tournament_coordinator` and `admin`, with the API's `ADMIN_ROLE_EMAIL_DETAILS` wording; `staffRowAllows`, `assignableRolesFor`, `isSuperadminOnlyError`, `staffErrorMessage`. | `api/adminStaff.ts` |
| Coordinator shell | Nav built per role; coordinator sees the Tournaments row alone; `/` and `/dashboard` go to `/tournaments`; every other disallowed path shows the "You don't have access to this page" page; the search bar is hidden for the coordinator (the search route refuses it). | `layout/adminNav.ts`, `layout/AdminShell.tsx`, `layout/adminChrome.ts`, `layout/AdminPageHeader.tsx`, `auth/coordinatorFence.ts`, `auth/RequireRoleAccess.tsx`, `pages/NoAccessPage.tsx`, `app/routes.tsx` |
| Staff screens | Five roles with labels and sentences; pickers per viewer; change role, remove and reset two-factor off on admin and super admin rows for an admin viewer (the API's `actionsAllowed` hint wins); `superadmin_only` shown as the Console's sentence; vetting card for a super admin only; "A role change applies at the person's next sign-in." | `pages/settings/*` |
| Action log | `readWholeActionLog` for admin and super admin; match target labelled. | `pages/activity/AuditLogPage.tsx`, `api/adminActionLog.ts` |
| Tournament controls | Start (with a confirmation), the three match settings, the stage settings and the player-names switch by role; the Organiser and decision-note columns and the Players link hidden for the coordinator; Details / Entries / Matches / Standings tab bar. | `pages/tournaments/TournamentDetailPage.tsx`, `TournamentEntriesPage.tsx`, `tournamentShared.tsx`, `ShowPlayerNamesPanel.tsx`, `tournaments.css` |
| Matches area | Matches tab, Generate fixtures, Schedule, Add and edit a match, match page (enter or correct a result, confirm, postpone, cancel, reschedule, resolve a dispute, reopen, team sheets, history), Standings, Progression, stage settings, tournament settings, emergency-contact reveal, Intl-based zoned time. | `api/tournamentMatches.ts`, `pages/tournaments/matches/*`, `pages/tournaments/zonedTime.ts` |

### Web app (`apps/web`)

Manager: Players / Fixtures / Team sheet tabs under an approved entry (`EntryMatchesPanel`), the team sheet editor with its closed and
refused states and "Player withdrawn" for a player who is not cleared (`TeamSheetEditor`), and the result and report-a-problem form
(`ResultReport`). Public: tournament page tabs, Fixtures, Results, Tables, Bracket and the match page. The bracket is drawn from
the bracket route with no browser computation; the mobile bracket is a round-by-round list. The public parsers copy only the fields
they name, so a stray person field in a response is never rendered (a spec proves it). The pages are in
`apps/web/src/pages/grassroots/tournaments/` with a README; the client is `apps/web/src/api/tournamentMatches.ts`.

## Frame to page

Node ids for every frame are in `docs/trn-4c-report.md` (items 1 to 18) and `docs/trn-4c2-report.md` (items 19 and 20).

| TRN-4C item | Page or component |
| --- | --- |
| 1 Coordinator shell and Staff pages | `AdminShell`, `adminNav`, `SettingsRolesPage`, `AddRolePage`, `RoleFormPages` |
| 2 Matches tab | `matches/MatchesPage` |
| 3 Generate fixtures | `matches/GenerateFixturesPage` |
| 4 Schedule | `matches/SchedulePage` |
| 5 Add or edit a match | `matches/MatchFormPage` |
| 6 Enter a result | `matches/ResultForm` (inline on `matches/MatchPage`), rules in `resultRules.ts` |
| 7 Correct a result and confirm | `matches/MatchPage` |
| 8 Disputed, resolve, reopen | `matches/MatchPage` |
| 9 Standings | `matches/StandingsPage` |
| 10 Progression | `matches/ProgressionPage` |
| 11 Stage settings | `matches/StageSettingsPanel` |
| 12 Tournament settings | `matches/TournamentSettingsPanel` |
| 13 Manager Fixtures | web `EntryMatchesPanel` |
| 14 Manager Team sheet | web `TeamSheetEditor` |
| 15 Manager Result and dispute | web `ResultReport` |
| 16 Public tournament and match page | web `TournamentMatchesPage`, `MatchRow`, `TournamentMatchPage`, `TournamentTabs` |
| 17 Public Tables | web `TournamentStagePage`, `StandingsTables` |
| 18 Public Bracket | web `TournamentStagePage`, `BracketView` |
| 19 Staff pickers with the admin role | `SettingsRolesPage`, `AddRolePage`, `RoleFormPages` |
| 20 Emergency-contact reveal | `matches/EmergencyContactReveal` (in `MatchPage` team sheets) |

## Where the API differs from a frame (the API wins)

1. **Reveal time limit.** The API sets none; the 60-second hide is a front-end default (stated in #804), with a countdown.
2. **Team sheet count (web).** The frame says "N of 14 allowed". The manager route returns no maximum, so the page says "N picked";
   the over-the-limit state is the server's own refusal in the server's words.
3. **Report time (web).** The frames show "Time left to report: 41 hours" and "Reported at 16:10". The list carries `canDispute`
   and `dispute.state` only, so neither line is drawn; the closed state is the neutral "Reporting a problem with this result is
   closed."
4. **Public status words.** A finished match has one public word, so "Final", "Disputed" and "Confirmed" never appear in public.
5. **Shirt numbers (web, public).** The public sheet is usernames only, so the frame's "#9" is not drawn (the manager editor shows
   and edits its own).
6. **"Scorer not recorded".** The API leaves a goal with no known scorer out of the list; the row is never drawn. The score counts.
7. **Bye cards.** The API has no bye match, and the browser must not compute one. A bye team appears in round two by name, and one
   static sentence above the bracket says what a bye is.
8. **"Goes through" shading (public).** The public table does not say how many places advance, so it is not drawn. The admin table
   does shade the places from the stage's own `resolvedSettings.qualifiersPerGroup`.
9. **Tie-break names.** The frames use plain names before the API's codes were known; the page maps the six API codes to words.
10. **"Use a previous seed".** Not built: the API has no list of earlier seeds. The seed is a plain optional field.
11. **Tabs.** The frames' separate Stages and Areas tabs are the existing panels on Details; the tab bar is Details, Entries,
    Matches and Standings, and Progression is a page reached from Standings (TRN-4C report section 5, item 3, left this to TRN-4D).
12. **Enter and correct a result.** One API route does both, so the result form is inline on the match page rather than a separate
    page. Penalties for a two-legged tie depend on the aggregate, which only the API knows, so the form leaves that check to the API.

## Not matched, and not done

- No narrow Admin Shell exists, so no narrow admin frame (the same gap as TRN-3D2 and TRN-4C) was matched; the admin pages are
  responsive but were not looked at at narrow widths.
- Dark mode, tablet width and a browser look were not done for either app.
- The public Tables and Bracket tabs (see the top of this report).
- The Settings nav row stays for editor, moderator, admin and super admin and is hidden from the coordinator only (it keeps the
  existing 13-row nav test true).
- A new `NoAccessPage` was added because the Console had none.
- No per-tournament coordinator assignment was built (the brief says not to).

## Checks run

- Admin: `npx tsc --noEmit -p apps/admin` clean. Specs run (48 files, 786 tests, all passing) for `src/auth`, `src/layout`,
  `src/api/actionLogKinds.test.ts`, `src/api/adminStaff*`, `src/pages/AdminProfilePage.test.tsx`, `src/pages/settings`,
  `src/pages/activity`, `src/pages/tournaments`, `src/pages/search`, `src/pages/talents`, `src/pages/competitions`, `src/app`.
- ESLint on every added or changed `.ts` and `.tsx` file of both apps: clean.
- Web: `npx tsc --noEmit -p apps/web` clean. Specs run: `src/api/tournamentMatches.test.ts` and `src/pages/grassroots/tournaments`
  (8 files, 149 tests, all passing).
- New admin specs: `adminRoles`, `adminRolesParity` (role list and label parity with the API's constants), `coordinatorFence` and
  `navByRole` (each of the five roles; fail if a nav item or route is open to a coordinator that the API refuses),
  `tournamentControlsByRole`, `staffByRole`, `auditLogByRole`, `MatchesPage`, `MatchPage` with `resultRules` (valid result, goals
  above the score, missing penalties, 409, 403), `EmergencyContactReveal` (no leak to the URL, history, title, storage or console;
  cleared on Hide, timeout, route change and unmount), `StandingsPage` (tied-group dialog; 1, 2 and 6 groups; 3, 8 and 20 teams;
  points 3/1/0 and 2/1/0), `ProgressionPage` (each blocker, preview and apply), `GenerateFixturesPage` (3, 5, 7, 8, 13, 20 teams;
  fields of 4, 5 and 13 with byes; replace dialog; each refusal), `SchedulePage`, `zonedTime` (several zones, DST), `SettingsPanels`,
  `MatchFormPage`.
- New web specs: team sheet (closed, not cleared, over the limit), dispute window, public tabs with names off and on, a bracket
  with byes, parsers dropping person fields.

## Not run

No whole suite, no end-to-end run, no API test, no browser. `package-lock.json` was left unchanged.

## Open

- The public stage id (top of this report).
- The Build Plan `.docx` has no #807 row (not editable here).
- Dark mode, a narrow Admin Shell and a browser look.
