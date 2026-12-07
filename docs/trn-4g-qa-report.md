# TRN-4G: Quality check of the tournament feature, phases 2 to 4

Agent: `qa-reviewer` (read-only). Date: 2026-12-07. Code under test: `main` at `72d3ccd` (TRN-4E, TRN-4F1, TRN-4F2 and TRN-4F3 all merged). The review itself changed nothing; the findings below are as they stood at that commit. The fixes were added to the same pull request afterwards, by a separate follow-up, and are listed in "Fixes added to this pull request" at the end.

## Verdict for the founder (plain words)

**Do not launch the tournament feature yet, for one reason: the public Bracket page does not work for the most common knockout setup.** A tournament whose knockout stage covers the whole tournament (a straight cup, or the Finals after group games) shows the visitor "This stage is for the whole tournament, so it has no area" and a Try again button, instead of the bracket. The same fault hits the Tables page for any whole-tournament league stage. I reproduced it in a browser at phone and desktop width. It leaks nothing and is a small fix in one web file (finding 1).

Everything else I could test held up. All the automated tests I ran pass, with no failures (unit, whole e2e suite, lint, type check). The walk through a real, running API went from "create a tournament" to "finish the tournament" with every step passing except the one thing this environment cannot do (uploading an age-proof file, because there is no file storage here). The safeguarding rules held: no date of birth, emergency contact, guardian phone or real name appeared on any public, organiser or coordinator answer; emergency contacts and age-proof files were really deleted when the tournament finished; the reveal of an emergency contact needed a reason, was logged, and was never cached.

Four smaller things are worth fixing in the same pass: a missing "do not cache" header on the guardian's consent page, the Build Plan Word file being five Decision Log entries behind, a duplicated row in the build register, and the fact that only one of the tournament's real-database test files exists (phases 2 and 3 have none).

The age-proof upload, the reviewer viewing the file, and the guardian email actually arriving were **not** exercised end to end here (no storage, no email service). Those still need a pass on staging. Anything touching minors' consent, guardian links and age proof is still for human legal review; I can confirm the implementation matches its written rules, not that it is legally sufficient.

## What ran and what did not

| # | Item | Result |
|---|------|--------|
| 1 | `services/api` unit specs for the 11 named areas (tournaments, admin-tournaments, admin-staff-roles incl. the role matrix spec, admin-action-log, suspected-illegal-media, post-media, account-deletion, notifications, grassroots, storage) | **PASS**: 94 suites, 2,286 tests, 0 failed |
| 2 | Whole `services/api` unit suite | **PASS**: 423 suites, 9,136 tests, 0 failed |
| 3 | Whole `apps/web` unit suite (vitest) | **PASS**: 223 files, 4,076 tests, 0 failed. `pendingCopyManifest.test.ts` on its own: 15 passed |
| 4 | Whole `apps/admin` unit suite (vitest) | **PASS**: 99 files, 1,625 tests, 0 failed. `layout/navIcons.test.ts` (the duplicate nav icon spec) on its own: 3 passed. The nav and role specs are inside the whole run |
| 5 | Lint: `services/api`, `apps/web`, `apps/admin` | **PASS**, exit 0 each (one ESLint warning about an `eslint-env` comment in `services/api`, not an error) |
| 6 | Type check (`tsc --noEmit`): `services/api`, `apps/web`, `apps/admin` | **PASS**, exit 0 each. `nest build` also succeeds |
| 7 | `prisma validate` | **PASS** |
| 8 | All 105 migrations applied to an empty database (`prisma migrate deploy`) | **PASS**, and `prisma migrate diff` against the schema shows no difference |
| 9 | Migrations on a database with sample data | **NOT RUN**: the repo has no seed script. The live walk-through (item 11) did write sample data afterwards, but the migrations were not applied on top of it |
| 10 | e2e (real Postgres): `tournament-matches`, `admin-action-log-read`, `two-factor`, `two-factor-recovery`, `session-revocation`, `transactional-emails` | **PASS**: 6 files, 139 tests (16 + 123), 0 failed |
| 10b | The whole e2e suite (114 files) | **PASS**: 114 files, 1,828 tests, 0 failed (this includes the 6 files of the row above) |
| 11 | Live walk-through (API, web and admin all started) | See below. Every step passed except where marked |

### How the environment was set up (and where it departs from the repo's own commands)

- **Docker is not available** (no daemon in this container), so `docker compose up` could not be used. I started a local Postgres 16 and a local Redis with the system packages, created the `user`/`password` login and the `soccernity` database that `docker-compose.yml` would, and let the e2e layer create `soccernity_test` itself. `.env`, `.env.test` are git-ignored and were created from the examples. This is as close to the documented setup as I could get; Postgres 16 is the same major version as the compose file.
- My first e2e run failed on Redis not running. That was my setup mistake, not a code fault; the rerun passed.
- No object store, no email service and no GeoIP database are configured here. The API says so plainly (503 "Media storage is not configured yet" for an upload; email and GeoIP log a warning).
- The admin login is limited to 5 per 15 minutes per address. After my first browser attempt used them up I started a second API process on another port with the repo's documented QA-only override `ADMIN_LOGIN_RATE_LIMIT_MAX`. The production limit was not touched.

### Live walk-through, step by step

Method: real HTTP against the running API (admin sign-in with a real password, users registered through `POST /auth/register`, emails marked verified directly in the database because no email is sent), then a real Chromium for the web and admin pages at 390, 820 and 1280 wide. Two tournaments were used: "QA Walk Cup" (two areas, a per-area round-robin stage and an overall knockout stage) and "QA Knockout Cup" (one area, one overall knockout stage).

| Step | Result |
|------|--------|
| Admin signs in; create tournament with areas and stages | **Passed** (a maximum age above 30 is refused with a clear message; the API limit is 30) |
| Open registration | **Passed** |
| Organiser creates a team; players join and are approved through the roster routes; the team enters the tournament; the admin approves the entry | **Passed** |
| Add players; each adult consents with their own emergency contact | **Passed** |
| Player uploads an age-proof file | **Not reached**: 503 "Media storage is not configured yet" (correct behaviour with no store). The file view for the reviewer was not reached either |
| Clear a player | **Passed with a workaround**: I set the proof to "submitted" directly in the database, then used the real routes: an admin who is not child-safety vetted was refused (403 `child_safety_vetting_required`), the superadmin vetted themselves, the queue and detail then worked, approve moved all four players to `cleared` |
| Close registration, start; generate fixtures (preview, then real); schedule | **Passed** (a time with an offset is refused with a clear message; the local time in the tournament's own zone was converted correctly, including daylight saving) |
| Create a coordinator through the staff route; coordinator signs in; publish a match; both managers file team sheets | **Passed** |
| Enter a result with goals; confirm it | **Passed** |
| Knockout: a drawn score without penalties is refused; with penalties it is accepted; confirm | **Passed** |
| Public pages: list, tournament, area teams, fixtures, results, match, tables, a team's players | **Passed** over HTTP and in the browser, and no private key (date of birth, email, real name, guardian phone, emergency contact, age proof, admin ids, notes) appeared in any of them |
| Public bracket | **Failed in the web page** for an overall knockout stage (finding 1). The API answers correctly when asked without an area |
| Standings; progression from the league stage | **Passed**. With the default "1 qualifier per area" only one team advanced, so the Finals stage refused to generate (`fixtures_too_few_entries`); that is my set-up, not a fault |
| Coordinator reveals an emergency contact | **Passed**: refused without a reason (400), allowed with one, `Cache-Control: no-store`, written to the action log with the reason, refused for a user token (401) |
| Finish check, then finish | **Passed** for both tournaments. After finishing: the coordinator is refused match writes (403), a reveal answers the plain "none held" 404, the public page shows Finished, and the database holds no emergency contact and no age-proof file key for any player |

Not walked: the guardian (minor) consent and withdraw pages, because registering a minor needs the guardian email to arrive; the Finish panel's own dialog (both tournaments were finished by the route, so the dialog was only seen in its finished state); organiser pages signed in (covered by unit specs only).

### Mobile width (390) and tablet (820)

- Public pages (list, tournament, area, fixtures, results, tables, match): no horizontal scroll, tables fit, nothing clipped. The tab bar wraps "Bracket" onto a second row (minor, finding 9).
- Admin pages (list, detail, entries, matches, match, standings, age proofs, create): no horizontal scroll at 390 or 820; the Matches table became cards as designed; the narrow shell with the Menu button works. The "Log Out" button wraps onto two lines and touches the logo (finding 8).
- The Finish dialog and the Add players pages were not looked at in a browser at mobile width.

## Checks against the definition of done for this feature

| Rule | Result |
|------|--------|
| Date of birth, emergency contact, guardian phone never leave their routes | **Holds.** Public, organiser and coordinator answers carry none of them (checked live and by the e2e deny-key list). The player sees only an eligibility date ("born on or after"). The age-proof reviewer route returns the date of birth and the account name by design (Decision Log #780, vetted admins only). The guardian phone is stored and never returned. Contacts and proofs were deleted on finish |
| No real names | **Holds.** Every public and organiser answer uses the username. The account name appears only on the age-proof detail route, by design |
| Age proof never cached | **Holds on the routes I could read.** The file route and the contact reveal send `no-store`; the web and admin pages hold the file only in memory, use no object URL on the player's side and write nothing to storage. The upload and the file view were not run (no store) |
| Guardian links not cached | **Gap**: the guardian's consent page read has no `no-store` (finding 2). The withdraw read does |
| Role matrix | **Holds.** The role matrix spec, the web and admin role specs and the e2e role gates all pass. Live: coordinator allowed match work and reveal, refused staff, users, age proofs and settings; a non-vetted admin refused age proofs; a user token refused on every admin route; a coordinator refused after finish |
| No hard-coded place or count | **Holds.** `tournament-no-literal-counts.spec.ts` passes; a search of the tournament code finds no place name outside tests and the generic time-zone picker; area word, country, region, time zone and every limit were data in my walk-through |
| Records: Decision Log, register, status log, Build Plan Word file | **Partly.** Register and status log are current through #814 / B-419. The Word file stops at #809 (finding 4). The register has a duplicated #810 row (finding 5). CLAUDE.md points to the status log, which has the TRN-4F3 entry |
| A report for every TRN prompt | **Partly.** Present: 2A, 2B (`figma-tournament-shell-report.md`), 2C, 2D2 (`figma-tournament-admin-gaps-report.md`), 2D3, 3A, 3B (`figma-tournament-player-clearance-report.md`), 3C, 3D1, 3D2, 3D3, 4A, 4A2, 4B, 4C, 4C2, 4D, 4E, 4F1, 4F2, 4F3. Missing: TRN-2D1 has no report file (finding 6) |
| Safeguarding sign-off | Not mine to give. Consent wording is tagged pending legal review and listed in `docs/pending-copy-manifest.md` (a release build fails until counsel clears them); the manifest spec passes. Counsel must still approve the guardian pages, the consent statements and the age-proof handling |

## Findings

Severity: **B** blocks launch, **S** should fix, **m** minor.

| # | Sev | Finding | File and line | How to reproduce |
|---|-----|---------|---------------|------------------|
| 1 | **B** | The web Tables and Bracket pages always send an area. For a stage whose scope is the whole tournament the API refuses (400 `stage_area_not_allowed`), so the visitor sees "This stage is for the whole tournament, so it has no area." and a Try again button. The page cannot tell the scope because the public detail returns stages without it (TRN-4E kept scope out on purpose). The unit specs mock the API, so none caught it | `apps/web/src/pages/grassroots/tournaments/TournamentStagePage.tsx:54`, `:64`, `:68`; refusal at `services/api/src/modules/tournaments/tournament-stage.query.ts:79` | Create a tournament with one area and a stage of scope "overall" and format "knockout"; open, enter two teams, start, generate fixtures. Open `/grassroots/tournaments/<id>/bracket` (or `/tables` for an overall league stage). Same on a phone. Fix options: retry without the area when the API answers `stage_area_not_allowed`, or return `scope` on the public detail stages (an id, name, status, scope change; no private data) |
| 2 | S | `GET /public/tournament-consent?token=` (the guardian's consent page read) has no `Cache-Control: no-store`; the sibling withdraw read has it. The answer names the child's username, the team and the tournament, and the link token is in the URL | `services/api/src/modules/tournaments/public-tournament-consent.controller.ts:16-21` (compare `:41-43`) | `curl -i "$API/public/tournament-consent?token=x"` with a real token and read the headers |
| 3 | S | Only one tournament file exists in the real-database layer (`tournament-matches.e2e-spec.ts`). Entries, players, consent, age proof, public pages, standings, fixtures and finish have only in-memory-database unit specs. The brief's pattern `tournament-*.e2e-spec.ts` expected more. This is how finding 1 and the walk-through steps went unproved | `services/api/test/` (only `tournament-matches.e2e-spec.ts`) | `ls services/api/test | grep tournament` |
| 4 | S | The Build Plan Word file stops at Decision Log #809. #810 to #814 (TRN-4F2, A9-A, A9-B, A9-C, TRN-4F3) are in the register and the status log but not in the Word file, which the project rule says must carry them | `docs/Soccernity_MVP_Build_Plan_v1.7.docx`, Section 9 table | Search the Word file's Section 9 table for #810 to #814 |
| 5 | m | Decision Log #810 appears twice in the register's table; the two rows differ only in a closing sentence (one has the "Built by #814" pointer). A merge leftover | `docs/build-register.md:1018` and `:1019` | `sed -n 1018,1019p docs/build-register.md` |
| 6 | m | TRN-2D1 has no report file of its own (its detail is in the register and the status log only) | `docs/` (no `trn-2d1-report.md`) | `ls docs | grep 2d1` |
| 7 | m | The match e2e spec makes a tournament with a maximum age of 40 directly in the database; the API refuses anything above 30, so the test world is one the API cannot build | `services/api/test/tournament-matches.e2e-spec.ts:112` | Post `maxAgeYears: 40` to `POST /admin/tournaments` (400) |
| 8 | m | Admin top bar at 390 wide: "Log Out" wraps to two lines and touches the logo | `apps/admin/src/layout/AdminShell.tsx:146`, `:182` | Sign in to the Admin Console, set the window to 390 wide |
| 9 | m | Public tournament tab bar at 390 wide wraps "Bracket" onto a second row | `apps/web/src/pages/grassroots/tournaments/TournamentTabs.tsx` | Open any tournament with a stage, at 390 wide |

## Not done and why (so nobody assumes it was)

- Age-proof upload and the reviewer viewing the file: no object store here. Needs staging with a real bucket.
- Guardian email delivery, consent and withdraw by a real guardian link: no email service; I did not register a minor.
- The Finish dialog and the organiser pages as a signed-in browser user, and a throttled 3G run of the new pages (Build Plan Section 5.5): not done.
- Migrations onto a database that already holds data: no seed script exists (finding for the team: none is needed for this feature, but the brief asked for it).
- Concurrency (two coordinators entering a result at once) was not stressed live; the e2e and unit specs cover the lock.
- No code, record or Figma file was changed by this review (the fixes below came afterwards).

## Fixes added to this pull request

Added after the review above, on top of current `main`. The review's own text and counts are left as written. The fixes themselves are the second and third commits of this branch; the status-log bullet in `docs/project-status-log.md` has the detail.

| # | Finding | Status | What was done |
|---|---------|--------|---------------|
| 1 | Public Tables and Bracket pages refuse a whole-tournament stage | **Fixed** | `TournamentStagePage.tsx` asks again without an area when the API says the stage has none, and no longer shows an area selector for it. 4 new web specs; checked in a real browser at 390 wide. |
| 2 | Guardian consent read not `no-store` | **Fixed** | `@Header('Cache-Control', 'no-store')` on the read, with a new controller spec. |
| 3 | No real-database spec for phases 2 and 3 | **Fixed** | New `services/api/test/tournament-lifecycle.e2e-spec.ts` (3 tests): create to finish including the purge, a whole-tournament knockout, a dead consent link. |
| 4 | Build Plan Word file stops at #809 | **Fixed for #810 to #814** | Five rows added to Section 9. Decision Log #815 (A9-D, merged since) is in the register but not yet in the Word file; not part of this review. |
| 5 | Decision Log #810 twice in the register | **Fixed** | The duplicate row removed (the one with "Built by #814" kept). |
| 6 | No TRN-2D1 report | **Fixed** | `docs/trn-2d1-report.md`, labelled as written afterwards from the register, the status log and commit `59fc5a4`. |
| 7 | Match e2e fixture age above the cap | **Fixed** | `maxAgeYears: 40` changed to `30`. |
| 8 | Admin "Log Out" wraps at 390 | **Fixed** | `AdminShell.css`: single line, no overlap, checked in a browser. |
| 9 | Public tab bar wraps at 390 | **Fixed from 375 wide** | `matches.css`. At 360 wide the tabs are still 2 px short and wrap. Open. |
| leftover | Default stage on the Bracket tab | **Fixed** | With no stage chosen, the Bracket tab skips a stage that has no bracket and the Tables tab one that has no table. A stage the visitor chose is never moved. |

Still not done: the staging pass for age-proof upload, the guardian email and the guardian pages (no object store or email service here), and the 360 px tab bar.
