# Pre-launch QA Q3: grassroots teams, rosters and fixtures

Branch `qa/q3-grassroots-teams`, cut from `main` at `5ecf86994e36f004fcc9578ac11547a8540a3b12`.
Area: `services/api/src/modules/grassroots` (roster and fixture code included) and `apps/web/src/pages/grassroots` plus the grassroots pages that sit beside it (`GrassrootsPage.tsx`, `GrassrootsTeamPage.tsx`, the register, schedule-fixture and fixture-manage pages). The tournaments folder is Q2's and is not covered here.

Files added (no application code, no existing support file, config or spec was changed):

- `e2e/support/q3-grassroots.ts` (helpers for this area only)
- `e2e/tests/90-a-register-team.spec.ts`, `90-b-browse-and-visibility.spec.ts`, `90-c-roster.spec.ts`, `90-d-under18-guardian.spec.ts`, `90-e-fixtures.spec.ts`

## Result

130 tests in five files. Every one passes. No product defect was found by a failing test. One decision-record conflict is listed below for the founder. The only two failures in the first dispatch were mistakes in my own specs; both were fixed in the spec and the file was run again (see the dispatch table). No test was flaky (0 flaky in both runs).

## Decision-record conflict for the founder (test passes, decision needed)

May an under-18 organise a team? The code says no: `createTeam` in `grassroots.service.ts` (about line 235) refuses any caller with `isMinor` with 403 "Teams can only be created by someone aged 18 or over". The records disagree with each other:

- the Decision Log permission matrix (Build Plan, #255) lists `POST /teams` as "any consent-confirmed user";
- the status log entry of 2026-12-17 ("visibility-and-restrictions") notes that `createTeam` now refuses an under-18 caller, as a change note and not as a Decision Log entry;
- build register Section 246 (#672) lists "a minor who organises a team can invite adults and manage its roster" as an open founder question;
- Decision Log #668 says the "Register your team" link is shown to every signed-in visitor, so an under-18 sees the link and is refused after filling the form.

`90-a` test "a confirmed under-18 is refused with a 403 in the page and the API" asserts what the code does. If the founder decides minors may organise, that test and the `createTeam` guard change together.

## Dispatches

| # | Run | Filter | Result | Tests | Minutes (job / tests) |
|---|-----|--------|--------|-------|-----------------------|
| 1 | [50849672256](https://github.com/Tracymao/soccernity-mvp/actions/runs/50849672256) | `90-a-register-team` | Cancelled before it started: another branch's dispatch replaced it in the one waiting slot | 0 | 0.6 |
| 2 | [51067130879](https://github.com/Tracymao/soccernity-mvp/actions/runs/51067130879) | `90-a 90-b 90-c 90-d 90-e` | 2 failed, both mistakes in my specs | 128 passed, 2 failed | 15.1 / 12.8 |
| 3 | [51070495279](https://github.com/Tracymao/soccernity-mvp/actions/runs/51070495279) | `90-b 90-e` (the two files with a fix) | Passed | 67 passed (15 + 52) | 8.2 / 5.9 |
| 4 | [51073114779](https://github.com/Tracymao/soccernity-mvp/actions/runs/51073114779) | `90-a 90-b 90-c 90-d 90-e` (final code, after the run tag was moved to `node:crypto` to satisfy the code scanner) | Passed | 130 passed, 0 failed, 0 flaky | 13.5 / 11.8 |

The two spec mistakes from dispatch 2, both fixed in the spec:

- `90-b` "Load more" (line 146): the unfiltered list also has a full first page, so the card count was satisfied before the city filter's answer arrived, and "Load more" paged the wrong list. The test now waits for the filtered response first.
- `90-e` E6 (line 471): `post(base, undefined)` picked up the helper's default token, so the "signed out" call was signed in (201). It now calls `api` without a token.

Dispatch 4 is the final check: all five files, 130 passed, on the code as pushed.

Dispatches 2 and 3 used no `test_clock_iso` and no `admin_2fa_enforced`; no spec needs them. The harness raises every rate limit to a million, so the many-creates tests (22 teams, 21 teams, 21 fixtures) are not slowed by the global write limit. The product limits themselves (20 invitation attempts an hour, 20 waiting requests, 10 teams) are tested against the real limits.

## Coverage

Roles: signed out; adult; confirmed under-18; restricted-pending under-18; guardian through the emailed link (no account). Admin roles do not apply to this area. Viewports: D = desktop 1280, M = phone 390 (no sideways scroll, nothing cut off, 44px tap targets where the CSS sets them). Email column: the emails read through `waitForEmail`.

| Route or screen | States covered | Roles | Viewports | Emails | spec:line |
|---|---|---|---|---|---|
| `/grassroots/register` | form, happy path (School, Academy, trimmed values, organiser flag), keyboard-only submit, disabled button and 120-character cap, duplicate (any case or spacing), same name in another city, sensitive-content warning (edit, Escape, Share anyway, report row), flagged city 422 not echoed, network failure, dormant-team takeover | signed out, adult, confirmed under-18 (refused), pending under-18 (refused, consent link), unverified email (refused) | D, M | none sent | 90-a:34-470 |
| `POST /teams` | 400 matrix (11 bad bodies), 3 accepted types with exact response keys, 401, 403 (minor), 403 (consent pending), 403 (email), 409, 422 | as above | API | none | 90-a:161, 195, 204, 324-366 |
| `/grassroots` browse | header, buttons, card, city filter, empty (filtered and none at all), loading, could-not-load, Load more (success and failed page), Verified badge | signed out (prompt, no API call), adult, confirmed minor, pending minor | D, M | none | 90-b:30-171, 392 |
| `/grassroots/:teamId` | not found (page and API), loading, could-not-load, fixtures failed, empty fixtures (organiser and visitor), organiser controls, waiting note, Won/Drew/Lost from each side, Register link for every signed-in visitor (#668), no organiser personal data | all five | D, M | none | 90-b:190-407 |
| Roster: ask, approve, decline, withdraw | ask to join, approve, decline then ask again, withdraw own request, all confirmation and refusal messages | adult organiser and player | D | none to the organiser by design | 90-c:87-145 |
| Roster: invitations | invite by username, accept, decline, organiser cancels silently ("Invitation cancelled."), invite form states, unknown/self/under-18 give one identical answer | adult, confirmed minor | D | none | 90-c:165-228, 481 |
| "My teams and invitations" | invitations, requests, teams, "You run this team", nothing to show, answering an invitation | adult, organiser | D | none | 90-c:263-295 |
| Roster: playing | set a position, leave, organiser removes after a question (Keep and Escape change nothing) | adult | D | none | 90-c:319-346 |
| Roster API refusals and limits | join twice, organiser joins, missing team, non-organiser actions, other people's rows, team with no organiser, signed out on every route, block between organiser and player, 429 on the 21st invite in an hour, 20 waiting requests, 10 teams | adult, organiser | API | none | 90-c:386-630 |
| Roster page states | loading, could-not-load with "Try again", empty, populated | adult | D | none | 90-c:630 |
| Roster visibility | signed out (prompt, no call), other adult, confirmed minor (guardian hint), pending minor (read, refused on join), only public fields in roster and waiting list | all | D, M | none | 90-c:663-759 |
| Under-18 joins (guardian approval) | hint and ask, organiser sees only "Asked to join.", approve says only "Request approved." with no guardian or parent wording, guardian page (token scrubbed from the address, Approve), used link, guardian cancel by keyboard plus 30-day block, expired link (72h), bad links and old `?token=` form, resend (old link dies), withdraw, organiser decline, never invited, pending refused, consent change hides and restores the player, no usable guardian | confirmed under-18, pending under-18, organiser, guardian by link | D, M | `guardian-roster-request` (to the guardian address; names as `@username`; link in the fragment; once per request; resend sends a second and kills the first), minor told on approval | 90-d:110-603 |
| `/grassroots/:teamId/fixtures/new` | signed out, not the organiser, another team's organiser, unknown team, load failure, loading, the three opponent modes, submit gating, Cancel, search (never offers own team, city with no teams), "Registered team" with nobody picked = Opponent TBC | signed out, adult, organiser, other organiser | D, M | `fixture_scheduled` and related notices read from the notice table | 90-e:98-272, 1218 |
| Scheduling | against another organiser (waits), against own second team (accepted at once, no notice), free-text team, decide later, sensitive-content screen (opponent and venue), `POST /fixtures` refusals (400, 401, 403, 404, 422) | adult organiser | D, API | notices | 90-e:274-533 |
| Accept, decline, withdraw (A33) | Accept (creator told once, repeat adds nothing), network failure, decline (Keep and Escape change nothing, deletes for both, creator told), withdraw by the creating organiser (other organiser sees no Withdraw, stale page after accept refused), API refusals | both organisers, outsiders | D | `fixture_accepted`, `fixture_declined`, `fixture_withdrawn` | 90-e:535-757 |
| `/grassroots/fixtures/:fixtureId` | signed out, not found, load failure, loading, scheduled, live, full time, already played (score straight from scheduled), status machine and result validation, waiting fixture cannot start or score, read-only for adults and minors, unrelated organiser refused by the server, either team's organiser can run it | all | D, M | `result_logged` | 90-e:758-971, 1246 |
| Cancel and the cancelled page | question (Keep and Escape change nothing), cancelled page for organiser and others, stays on both team pages, other organiser told once, waiting/live refused, outsider refused, free-text fixture cancelled at once | organisers, adult | D | `fixture_cancelled` | 90-e:972-1078 |
| Team page fixtures | Upcoming and Results, LIVE and FULL TIME pills, Load more fixtures (20 then 21), empty team, team without an organiser, `GET /fixtures/waiting` (401, empty, own only, newest first, public fields only) | adult, organiser | D, M | none | 90-e:1080-1263 |
| `/guardian-consent/team` | see the guardian rows in 90-d | guardian by link | D, M | as above | 90-d:235-460, 575 |

## Could not test, and why

- Email subject lines: the harness's email capture logs the template, the recipient and the data only, never the subject.
- The 50-player cap and "Load more players" on the roster: filling a team with 50 verified adults costs many minutes per run; the cap and the 20-per-page paging were not run.
- Guardian-notice withhold (build register B-280), the guardian page's own 20 per minute rate limit, the daily per-address (5) and per-membership resend (3) budgets and the 5 per 15 minutes resend limit: the harness raises rate limits and each would need many calls to the public guardian routes; the resend button is used once.
- ESLint on `e2e/`: no ESLint config covers `e2e/` (configs exist only in `services/api`, `apps/admin` and `apps/web`), so only `npx tsc -p e2e --noEmit --ignoreDeprecations 6.0` was run. The `--ignoreDeprecations` flag is needed because the existing `e2e/tsconfig.json` uses `moduleResolution=node10`, which this TypeScript version flags; Q1 owns that file.
- A 44px tap area on the Back links: they are plain links with no sized box to measure.
- Focus moving into and back out of the inline confirm groups (decline, remove, withdraw, cancel) and the sensitive-content warning: the code does not manage focus there (they are inline groups, not dialogs), so only Escape and Cancel/Keep changing nothing is asserted.

## Workarounds used (each labelled in the spec)

- `makeDormant`: sets a team's creator to null to make a dormant team, since no screen leaves a team without an organiser.
- Setting `verified` on a team directly: nothing in the app sets it (an operations decision).
- Setting a user's email as unverified, a membership's guardian token expiry to the past, and a player's consent status, directly in the scratch database: the app has no screen for these, and waiting 72 hours is not possible.

## Observations (not defects, nothing asserted)

- The browse and team pages show "Couldn’t load teams. Please try again shortly." with no "Try again" button; only the roster has a button. The brief's "Try again" wording is met in text, not as a control.
- On a fixture the other organiser has not answered yet, the waiting-state lede names that organiser's own team (reads slightly oddly).
- The sensitive-content warning is an inline `role=alertdialog` that does not move focus.
- The 90-d, 90-e specs create many accounts and take a few minutes; the suite as a whole runs in about 13 minutes.

Status-log and register entries deferred to the Q7 roll-up (CLAUDE.md rule on deferred records).
