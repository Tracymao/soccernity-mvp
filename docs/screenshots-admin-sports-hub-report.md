# A25-A: screenshots of the admin Tournaments, Competition manage and Sports Hub / Match Centre states, and four Footer font lines

Branch `claude/upbeat-goodall-rowigx` (the brief names `sprint-6/screenshots-admin-sports-hub`; the session was set up to develop on the first). Decision Log #921, register Section 462. Not merged. No pull request opened yet.

Nothing here changes product behaviour or copy. The only product file touched is `apps/web/src/layout/Footer.css` (four font lines, section 4). Everything else is the sweep runner, its screenshots and the docs.

## What was done

- `apps/web/src/pages/pagesSweepStates.test.ts` (the committed runner, skipped unless `SWEEP_STATES=1`) was extended, not replaced. New: a `figma` field on each state, a "Figma frame" column in `INDEX.md` / `index.json`, `SWEEP_DEBUG=1` to print the full error of a failed state, and seven new suites (admin Tournaments settings, results, matches list, emergency contact, Competition manage, Match Centre tabs, Match Centre status and alert header, Sports Hub alert card).
- Screenshots are in `docs/screens/web-states-sweep-3/`, named `<state>-after-1280.png` and `-after-390.png` (web), `-after-1280.png` and `-after-640.png` (admin Tournaments), `-after-1280.png` only (admin Competition manage). Nothing already in the INDEX was retaken: no existing PNG changed (`git status` shows only new PNGs plus `INDEX.md` and `index.json`). The runner re-wrote `INDEX.md` and `index.json` with the new sixth column, so every older row gains an empty Figma cell.
- Every API call is mocked with `page.route`. Headless Chromium, reduced motion on, one process at a time, Vite dev servers started for the run and stopped afterwards. No full suite, API test, build or e2e was run.

## Counts

| Group | States captured | Not captured | PNG files |
| --- | --- | --- | --- |
| 1a Stage settings and Tournament settings | 16 | 0 | 32 |
| 1b Match page: team sheets, Enter / Correct result, Resolve, Confirm, Reopen | 31 | 2 | 62 |
| 1c Matches list | 11 | 0 | 22 |
| 1d Emergency contact | 12 | 0 | 24 |
| 2 Competition manage | 14 | 0 | 14 |
| 3a Match Centre tabs and sub-tabs | 42 | 1 | 84 |
| 3b Match Centre status and kickoff-alert header | 13 | 0 | 26 |
| 3c Sports Hub kickoff-alert card | 7 | 0 | 14 |
| 4 Footer before / after | 2 (4 shots) | 0 | 4 |
| Total | 148 | 3 | 282 |

Rows in the INDEX with no file (this task): `admin-result-error-no-winner-needed`, `admin-result-error-penalties-only-when-drawn`, `mc-commentary-filter-empty`. Reasons are below and in the INDEX.

## How much I looked at

- Opened at full size (the whole PNG): `admin-stage-settings-editable-after-1280`, `admin-stage-settings-locked-after-1280`, `admin-match-scheduled-team-sheets-after-1280`, `admin-result-enter-scorers-after-1280`, `admin-emergency-contact-shown-after-1280`, `admin-matches-populated-load-more-after-1280`, `admin-competition-manage-close-error-after-1280`, `mc-summary-populated-after-1280`, `mc-alert-header-error-after-1280`. That is at least one per group except 3c and 4.
- Looked at on contact sheets only (each shot scaled to 300 to 520 px wide, so small text is not readable): most other 1280 shots (all of 1a, 3a, 3b and 3c, and sheets for the result, matches list, emergency contact and competition manage groups), plus 12 narrow shots: `admin-stage-settings-editable-after-640`, `admin-result-enter-played-after-640`, `admin-matches-populated-load-more-after-640`, `admin-emergency-contact-shown-after-640`, and eight Match Centre 390 shots (summary, momentum, stats, standings zones, alert header on, status live, header error, lineups). The 3c alert-card shots were also read at 390. The footer pair was compared with `cmp` (byte-identical) and not looked at as a picture.
- **Taken, not opened at all:** the other 640 and 390 shots (about 120 files; 134 narrow files in all). They come from the same code path as the 1280 ones, but nobody looked at them.
- Totals: 9 shots read at full size, most of the 148 1280 shots and 12 narrow ones read on contact sheets, about 120 narrow shots taken and not opened.

## Values set (mocks)

- Admin Tournaments: tournament Riverside Community Cup (`t-riverside`, running unless a state says draft or finished), teams Northgate Rovers and Millside United, ground Riverside Park, Europe/London, signed in as a superadmin (role changed to an editor for the read-only empty list). Dates are in March 2027. Stage settings `values-set`: 4 groups of 5, 2 qualifiers per group plus 2 best runners-up, points 3/1/0, three tie-break rules, match length 40 minutes, seeding Set by hand, knockout with 2 legs. Exact values are in the runner fixture.
- Admin Competition manage: December Commentary Challenge (`c-dec`), custom mechanism, 23 entries. "Voting open" uses a voting-closes date of 20 Dec 2027 so the state does not flip when the sweep is rerun; "voting over" uses a date in the past.
- Match Centre: Premier League round 17, Liverpool 2 - 1 Chelsea (FT) as `m-lfc-che`, plus Arsenal 2 - 2 Spurs (FA Cup quarter-final) for the penalty states. Crests are monograms because the mocks carry no logo URL. Signed out unless the state is an alert state (alerts need a signed-in person).
- Sports Hub card: three matches Liverpool v Chelsea, Arsenal v Spurs (alert already on) and Man City v Newcastle, dated tomorrow at run time.
- Server refusal wording in the mocks is invented (only the status codes are real); the page copy shown is the page's own.

## Section 1: admin Tournaments (Figma frames 7853, 7845, 7846, 7848, 7843, 7880)

The runner records the frame set per state but not a per-state frame id: the brief gives the six ids for the set, not which frame is which state, so the Figma column holds the set. Per-state mapping is for the Figma prompt.

### 1a Stage settings and Tournament settings

| State | Files | How reached | Notes |
| --- | --- | --- | --- |
| `admin-stage-settings-editable` | 1280,640 | /tournaments/t-riverside — Tournament detail, stage cards: a group stage (per area) and an overall knockout stage, nothing set (placeholders show the API's defaults) | Also the Tournament settings OFF state: the Match settings card below shows No limit / Until a result is entered / Managers cannot dispute (same page, so one shot). |
| `admin-stage-settings-field-error` | 1280,640 | /tournaments/t-riverside — 'Teams per group' set to 'abc' and 'Points for a win' to 99, Save pressed: the inline errors (no request is sent) |  |
| `admin-stage-settings-knockout-per-area` | 1280,640 | /tournaments/t-riverside — a per-area knockout stage: the 'Go through from each area' field and no tie-break list |  |
| `admin-stage-settings-locked` | 1280,640 | /tournaments/t-riverside — 'Number of groups' changed to 4, Save pressed, PATCH answers 409 stage_settings_locked_by_fixtures: the locked note and the API's words |  |
| `admin-stage-settings-refused` | 1280,640 | /tournaments/t-riverside — Save pressed, PATCH answers 400 with the API's words (the error callout) |  |
| `admin-stage-settings-saved` | 1280,640 | /tournaments/t-riverside — Save pressed, PATCH answers, the tournament is read again with the SAME settings (see the report: when the read-back differs the card remounts and the line is lost) | The 'Saved.' line is only visible while the read-back settings equal the old ones (the card's key includes the settings). Shot: read-back unchanged. |
| `admin-stage-settings-saving` | 1280,640 | /tournaments/t-riverside — Save pressed, PATCH held: the button reads 'Saving…' |  |
| `admin-stage-settings-seeding-options` | 1280,640 | /tournaments/t-riverside — the Seeding select shown expanded (size=4 set in the page by the runner, because a headless browser does not draw the native drop-down): Default (Random draw), Random draw, Order of entry, Set by hand | APPROXIMATION: the native select popup is not captured by headless Chrome, so the list box form (size=4) is shown. The options and their words are the product's; the box chrome is not. |
| `admin-stage-settings-tiebreak-all-options` | 1280,640 | /tournaments/t-riverside — all six tie-break codes the code offers, in a custom order, with the move up / move down / Remove controls |  |
| `admin-stage-settings-tiebreak-default-off` | 1280,640 | /tournaments/t-riverside — 'Use the default order' unticked: the list starts from the API's resolved order |  |
| `admin-stage-settings-values-set` | 1280,640 | /tournaments/t-riverside — group stage with values set, a custom tie-break order and 'Set by hand' seeding; knockout with legs 2 |  |
| `admin-tournament-settings-field-error` | 1280,640 | /tournaments/t-riverside — 'Limit to' chosen, 150 typed, Save pressed: the inline bound message (no request is sent) |  |
| `admin-tournament-settings-refused` | 1280,640 | /tournaments/t-riverside — Dispute window set to 48, Save pressed, PATCH answers 400 with the API's words |  |
| `admin-tournament-settings-saved` | 1280,640 | /tournaments/t-riverside — Save pressed, PATCH answers and the tournament is read again with the new value: 'Saved.' |  |
| `admin-tournament-settings-saving` | 1280,640 | /tournaments/t-riverside — Save pressed, PATCH held: 'Saving…' |  |
| `admin-tournament-settings-values-set` | 1280,640 | /tournaments/t-riverside — all three on: 18 players, closes 60 minutes before kick-off, 48 hours to dispute |  |

Notes:
- The Details tab holds both panels, so the editable shot also shows Tournament settings in their default (off) state. A separate "tournament settings off" state was dropped as a byte-identical duplicate.
- The Seeding select list is a native popup that headless Chromium does not draw. `admin-stage-settings-seeding-options` shows the options by setting the select to `size=4`. This is an approximation, marked as one in the INDEX.
- `admin-stage-settings-saved`: the "Saved." line shows. From reading `StageSettingsPanel.tsx`, the card's React key includes the saved settings, so if the server answers with different settings than were sent the card remounts and the line would vanish. I did not test that variant. If true, that is a product bug; not changed here.

### 1b Match page, result entry and correction

| State | Files | How reached | Notes |
| --- | --- | --- | --- |
| `admin-match-scheduled-team-sheets` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — a scheduled match: the action row, the facts and the Team sheets card with both sheets (one player withdrawn); each player has the 'Emergency contact' link | Also the Emergency contact link state (every sheet row ends with the link). |
| `admin-match-team-sheets-none` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Team sheets card with neither sheet sent |  |
| `admin-match-team-sheets-one-side` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Team sheets card with only the away sheet sent: 'No team sheet sent.' under the home team |  |
| `admin-result-confirm-dialog` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Confirm result pressed: 'Confirm this result?' |  |
| `admin-result-confirmed` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Confirm result pressed and confirmed in the dialog: status 'Confirmed', Reopen offered |  |
| `admin-result-correct-form` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Correct result pressed on a match with a result: the form starts from 2 – 1 |  |
| `admin-result-dispute-resolved` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — a confirmed match whose dispute was resolved: 'Dispute resolved' with the decision |  |
| `admin-result-disputed-view` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — a disputed match: the Disputed card with the manager's note, Keep the result and Correct the result |  |
| `admin-result-enter-empty` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Enter result pressed: the empty form (Played) |  |
| `admin-result-enter-penalties` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — a knockout match (needs a winner), 1 – 1, then the penalties 4 – 3 and the hint 'This match needs a winner' |  |
| `admin-result-enter-played` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Played, 2 – 1 typed |  |
| `admin-result-enter-scorers` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — 3 – 2 with five scorer rows: home named, home named, an own goal credited to home (a Millside player), away not named, away named |  |
| `admin-result-enter-walkover` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Walkover chosen, winner Millside United ticked |  |
| `admin-result-entered-view` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — a match with a result entered, before any action: Correct result and Confirm result |  |
| `admin-result-error-drawn-needs-penalties` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — knockout 1 – 1, no penalties: 'This match needs a winner, so a drawn score needs penalties.' |  |
| `admin-result-error-goal-minute` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — 1 – 0, one scorer with minute 250: 'A goal minute must be a whole number from 0 to 200.' |  |
| `admin-result-error-goals-away` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — 1 – 0 with one goal for home and two for away: 'More goals are named for the away team (2) than its score (0)…' |  |
| `admin-result-error-goals-home` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — 1 – 0 with two goals credited to home: 'More goals are named for the home team (2) than its score (1)…' |  |
| `admin-result-error-no-winner-needed` | none | /tournaments/t-riverside/matches/…, Enter result | NOT CAPTURED: not reachable: the message 'This match does not need a winner, so penalties can’t be entered.' guards a state the form cannot be put in: the penalty fields are hidden unless the match is a drawn knockout, so no keystroke reaches it (resultRules.ts is the only caller) |
| `admin-result-error-penalties-level` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — knockout 1 – 1, penalties 4 – 4: 'The penalties can’t be level. One team must win.' |  |
| `admin-result-error-penalties-not-a-number` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — knockout 1 – 1, penalties 'x' and 3: the whole-number message under the home penalties |  |
| `admin-result-error-penalties-only-when-drawn` | none | /tournaments/t-riverside/matches/…, Enter result | NOT CAPTURED: not reachable: the message 'Penalties can only be entered when the match was drawn.' guards a state the form cannot be put in: the penalty fields are hidden and cleared when the scores are not level |
| `admin-result-error-scores-empty` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Save result pressed with both scores empty: 'Enter a whole number from 0 to 99.' under each |  |
| `admin-result-error-walkover-no-winner` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Walkover chosen, no winner, Save result pressed: 'Choose the team that wins the walkover.' |  |
| `admin-result-refused-conflict` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Save result pressed, POST answers 409: 'This match changed since you opened it.' and 'Reload the match' |  |
| `admin-result-refused-no-access` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Save result pressed, POST answers 403: 'Your role has no access to this action.' |  |
| `admin-result-refused-other` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Save result pressed, POST answers 400 with the API's words |  |
| `admin-result-reopen-dialog-cancelled` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Reopen pressed on a CANCELLED match (superadmin): 'The match goes back to scheduled.' |  |
| `admin-result-reopen-dialog-confirmed` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Reopen pressed on a CONFIRMED match (superadmin): 'The result goes back to “Result in”…' |  |
| `admin-result-resolve-correct` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Correct the result pressed: the decision box and the result form starting from 2 – 1 ('Save and resolve') |  |
| `admin-result-resolve-keep` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Keep the result pressed, a decision typed: 'Keep and confirm' enabled |  |
| `admin-result-saved` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Save result pressed, POST answers the match with its result: status 'Result in', Correct result and Confirm result |  |
| `admin-result-saving` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Save result pressed, POST held: 'Saving…' |  |

Not captured:
- `admin-result-error-no-winner-needed` ("This match does not need a winner, so penalties can’t be entered.") and `admin-result-error-penalties-only-when-drawn` ("Penalties can only be entered when the match was drawn."): the penalty inputs are hidden and cleared unless the match is a drawn knockout, so the form cannot be put into either state from the page. The strings exist in `resultRules.ts`; no keystroke reaches them. Listed in the INDEX with the reason.

### 1c Matches list

| State | Files | How reached | Notes |
| --- | --- | --- | --- |
| `admin-matches-disputed-filter-on` | 1280,640 | /tournaments/t-riverside/matches?status=disputed — the Disputed filter on (as the Finish panel links to it): the select reads 'Disputed (2)', the count button is gone |  |
| `admin-matches-empty-closed-tournament` | 1280,640 | /tournaments/t-riverside/matches — no matches in a finished tournament: the 'This tournament is finished' notice, disabled buttons and the plain empty text |  |
| `admin-matches-empty-filtered` | 1280,640 | /tournaments/t-riverside/matches?status=postponed — a filter that matches nothing: 'No matches match' / 'Try a different filter.' |  |
| `admin-matches-empty-read-only-role` | 1280,640 | /tournaments/t-riverside/matches — no matches, not filtered, an editor (does not work matches): 'No match has been set up for this tournament.' and no action buttons |  |
| `admin-matches-empty-writer` | 1280,640 | /tournaments/t-riverside/matches — no matches, not filtered, a coordinator/admin/superadmin: 'Generate fixtures from the entries, or add a match by hand.' |  |
| `admin-matches-error` | 1280,640 | /tournaments/t-riverside/matches — GET matches answers 500: the error and 'Try again' |  |
| `admin-matches-forbidden` | 1280,640 | /tournaments/t-riverside/matches — GET matches answers 403: the API's words, no 'Try again' |  |
| `admin-matches-load-more-busy` | 1280,640 | /tournaments/t-riverside/matches — Load more pressed, the second page held: the button is gone while the page loads (the code hides it, there is no spinner) | While loading, the code removes the Load more button and draws no busy text: the list simply ends. Possible gap to raise with the founder (open: is this a feature?). |
| `admin-matches-load-more-done` | 1280,640 | /tournaments/t-riverside/matches — Load more pressed, second page answered: 12 rows and no button |  |
| `admin-matches-loading` | 1280,640 | /tournaments/t-riverside/matches — GET matches held: 'Loading matches…' |  |
| `admin-matches-populated-load-more` | 1280,640 | /tournaments/t-riverside/matches — first page of 8 matches in six statuses, a next page, and the '2 disputed' button |  |

### 1d Emergency contact

| State | Files | How reached | Notes |
| --- | --- | --- | --- |
| `admin-emergency-contact-asking` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Show contact pressed, POST held: 'Asking…' |  |
| `admin-emergency-contact-error-network` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — the request is refused (network down): the fallback line | Wording is whatever the client throws for a refused connection; read it in the shot. |
| `admin-emergency-contact-error-server` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — POST answers 500 without a message: the generic 'Request failed (500)' the client builds |  |
| `admin-emergency-contact-form-empty` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — Emergency contact pressed on Skipper_9: the inline form, empty, 'Show contact' disabled |  |
| `admin-emergency-contact-reason-too-short` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — 'help' typed (4 characters): the hint '5 to 300 characters.' and 'Show contact' still disabled (the code shows no error line) | The code gives no separate 'too short' message: the button stays disabled and the hint stays. A Figma frame that draws an error line here draws something the code does not render (open: is this a feature?). |
| `admin-emergency-contact-reason-valid` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — a valid reason typed: 'Show contact' enabled |  |
| `admin-emergency-contact-refused-api-message` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — POST answers 403 with a plain API message: shown as it comes |  |
| `admin-emergency-contact-refused-not-found` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — POST answers 404 with the API's words |  |
| `admin-emergency-contact-refused-superadmin-only` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — POST answers 403 with code superadmin_only: the Console's own sentence |  |
| `admin-emergency-contact-shown` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — contact shown with the countdown line and Hide |  |
| `admin-emergency-contact-shown-not-recorded` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — contact shown with every field 'Not recorded' |  |
| `admin-emergency-contact-shown-partly-recorded` | 1280,640 | /tournaments/t-riverside/matches/m-northgate-millside — contact shown with the name and relationship but 'Not recorded' for the phone |  |

## Section 2: admin Competition manage

| State | Files | How reached | Notes |
| --- | --- | --- | --- |
| `admin-competition-manage-close-busy` | 1280 | /competitions/c-dec — confirmed, POST close held: 'Working…' |  |
| `admin-competition-manage-close-dialog` | 1280 | /competitions/c-dec — Close entries pressed on an Open competition: 'Close entries?' |  |
| `admin-competition-manage-close-error` | 1280 | /competitions/c-dec — confirmed, POST close answers 500: the error line on the page |  |
| `admin-competition-manage-closed-voting-open` | 1280 | /competitions/c-dec — Closed, community vote, voting still open: 'Voting is open until …' and the 'Voting closes' row |  |
| `admin-competition-manage-closed-voting-over` | 1280 | /competitions/c-dec — Closed, community vote, voting over: 'Waiting for scores' |  |
| `admin-competition-manage-load-error` | 1280 | /competitions/c-dec — GET competition answers 500: the error and 'Try again' |  |
| `admin-competition-manage-loading` | 1280 | /competitions/c-dec — GET competition held: 'Loading the competition…' |  |
| `admin-competition-manage-not-found` | 1280 | /competitions/c-dec — GET competition answers 404: 'Competition not found' |  |
| `admin-competition-manage-open-busy` | 1280 | /competitions/c-dec — confirmed, POST open held: the dialog reads 'Working…' and is locked |  |
| `admin-competition-manage-open-dialog` | 1280 | /competitions/c-dec — Open competition pressed on a Draft: 'Open this competition?' |  |
| `admin-competition-manage-open-error` | 1280 | /competitions/c-dec — confirmed, POST open answers 500: the dialog closes and the error line shows on the page |  |
| `admin-competition-manage-ready-busy` | 1280 | /competitions/c-dec — confirmed, POST mark-ready held: 'Working…' |  |
| `admin-competition-manage-ready-dialog` | 1280 | /competitions/c-dec — all three entries scored, 'Mark results ready' pressed: 'Mark results ready?' |  |
| `admin-competition-manage-ready-error` | 1280 | /competitions/c-dec — confirmed, POST mark-ready answers 500: the error line on the page |  |

All three confirm dialogs (Open this competition?, Close entries?, Mark results ready?) have a dialog, a busy and an error shot. The Close entries error is shown on the page behind the dialog (the dialog closes and the page shows "Couldn’t update the competition. Please try again."), as the code does it.

## Section 3: Sports Hub / Match Centre

### 3a Tabs and sub-tabs

| State | Files | How reached | Notes |
| --- | --- | --- | --- |
| `mc-back-link` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=h2h — a previous meeting opened from the H2H list: the other match shows '← Back' beside '← Sports Hub' |  |
| `mc-commentary-empty` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=commentary — no events: 'No match events yet.' |  |
| `mc-commentary-error` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=commentary — events answer 500 |  |
| `mc-commentary-filter-empty` | none | /sports-hub/matches/m-lfc-che?sub=commentary | NOT CAPTURED: not reachable from a fresh load: CommentaryFeed.tsx offers a filter chip only when at least one event matches it (availableFilters), so 'No events of this type yet.' appears only if a chosen filter's events vanish after the feed refreshed, and the page never refetches events by itself |
| `mc-commentary-loading` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=commentary — events held |  |
| `mc-commentary-populated` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=commentary — Match > Commentary: the event feed with its filter chips |  |
| `mc-h2h-empty` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=h2h — no previous meetings: 'No previous meetings between these two teams yet.' |  |
| `mc-h2h-error` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=h2h — h2h answers 500 |  |
| `mc-h2h-loading` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=h2h — h2h held |  |
| `mc-h2h-populated` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=h2h — H2H: the tally, previous meetings and each team's recent form |  |
| `mc-header-error` | 1280,390 | /sports-hub/matches/m-lfc-che — GET match answers 500 |  |
| `mc-header-loading` | 1280,390 | /sports-hub/matches/m-lfc-che — GET match held: 'Loading match…' |  |
| `mc-header-not-found` | 1280,390 | /sports-hub/matches/m-lfc-che — GET match answers 404: 'Match not found.' |  |
| `mc-lineups-empty` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=lineups — no starting XI on either side: 'Lineups aren’t available for this match yet.' |  |
| `mc-lineups-error` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=lineups — lineups answer 500 |  |
| `mc-lineups-list-fallback` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=lineups — no formation sent: the two team cards (list view) instead of the pitch |  |
| `mc-lineups-loading` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=lineups — lineups held |  |
| `mc-lineups-populated` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=lineups — Match > Lineups with the pitch (4-3-3 v 4-2-3-1), the paired rows and two substitutions |  |
| `mc-momentum-empty` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=momentum — no bars: 'Not enough match event data yet to chart momentum.' |  |
| `mc-momentum-error` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=momentum — momentum answers 500 |  |
| `mc-momentum-loading` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=momentum — momentum held |  |
| `mc-momentum-populated` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=momentum — Match > Momentum with data: bars both sides, goal and card pills, the three summary cards |  |
| `mc-standings-empty` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=standings — no groups: 'Standings aren’t available for this league yet.' |  |
| `mc-standings-error` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=standings — standings answer 500 (and top scorers 500) |  |
| `mc-standings-loading` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=standings — standings and top scorers held |  |
| `mc-standings-no-zones` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=standings — Standings for a league the server has no zone rules for: no chips, no legend |  |
| `mc-standings-top-scorers-error` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=standings — the table loads, top scorers answer 500: error and Try again under the table |  |
| `mc-standings-zones` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=standings — Standings with qualification zones: the position chips, the legend, the two teams' rows highlighted, and the Top scorers list |  |
| `mc-stats-box-score-error` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=stats — team stats load, the box score answers 500: error and Try again under the bars |  |
| `mc-stats-empty` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=stats — stats with neither team: 'Team statistics aren’t available for this match yet.' |  |
| `mc-stats-error` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=stats — stats answer 500: error and Try again |  |
| `mc-stats-loading` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=stats — stats and box score held |  |
| `mc-stats-populated` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=stats — Match > Statistics with team bars, the player stats table, Ratings and xG |  |
| `mc-stats-ratings-xg-hidden` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=stats — box score availability 'not_available_from_provider': Ratings and xG are hidden, not drawn |  |
| `mc-stats-ratings-xg-unavailable` | 1280,390 | /sports-hub/matches/m-lfc-che?sub=stats — box score availability 'no_data' for ratings and xG: the 'No data for this match yet' sections |  |
| `mc-summary-empty` | 1280,390 | /sports-hub/matches/m-lfc-che — events answer with no items |  |
| `mc-summary-error` | 1280,390 | /sports-hub/matches/m-lfc-che — events answer 500 |  |
| `mc-summary-loading` | 1280,390 | /sports-hub/matches/m-lfc-che — events held: 'Loading match events…' |  |
| `mc-summary-populated` | 1280,390 | /sports-hub/matches/m-lfc-che — Match > Summary, a finished match: the 'FT' label, two half bands, goals, a card, a substitution and the match information |  |
| `mc-video-empty` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=video — no clips: 'No video clips for this match yet.' |  |
| `mc-video-error` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=video — highlights answer 500 |  |
| `mc-video-loading` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=video — highlights held |  |
| `mc-video-populated` | 1280,390 | /sports-hub/matches/m-lfc-che?tab=video — Video: the hero clip, the category chips and the clip list |  |

Not captured: `mc-commentary-filter-empty` ("No events of this type yet."). A filter chip is offered only when at least one event matches it, and the page does not refetch events on its own, so the message cannot be reached from a fresh load.

### 3b Status and kickoff-alert header

| State | Files | How reached | Notes |
| --- | --- | --- | --- |
| `mc-alert-header-busy` | 1280,390 | /sports-hub/matches/m-sched — Alert me at kickoff pressed, PUT held: 'Saving…' |  |
| `mc-alert-header-error` | 1280,390 | /sports-hub/matches/m-sched — PUT answers 500: 'Try again' and the line 'Couldn’t update the alert. Try again.' |  |
| `mc-alert-header-finished` | 1280,390 | /sports-hub/matches/m-lfc-che — a finished match: 'Match finished' |  |
| `mc-alert-header-off` | 1280,390 | /sports-hub/matches/m-sched — signed in, a match that has not started: 'Alert me at kickoff' |  |
| `mc-alert-header-on` | 1280,390 | /sports-hub/matches/m-sched — kickoffAlert true: 'Alert on' |  |
| `mc-alert-header-started-live` | 1280,390 | /sports-hub/matches/m-live — a live match: 'Match started', not clickable |  |
| `mc-alert-header-unavailable-409` | 1280,390 | /sports-hub/matches/m-sched — PUT answers 409 match_already_started: the control becomes 'Match started' |  |
| `mc-status-finished` | 1280,390 | /sports-hub/matches/m-lfc-che — a finished match header: the 'FT' label (same page as mc-summary-populated, shot of the top) |  |
| `mc-status-live` | 1280,390 | /sports-hub/matches/m-live — a live match: the minute label (statusDetail 67') in the live colour |  |
| `mc-status-penalties-filter` | 1280,390 | /sports-hub/matches/m-pens?sub=commentary — Commentary with the Penalties filter on the same match |  |
| `mc-status-penalties-summary` | 1280,390 | /sports-hub/matches/m-pens — a match with penalties (Arsenal v Spurs, 2 - 2): a scored penalty '(pen)' in the half band and the missed penalty written out | The data has no shoot-out field; 'penalties' here are penalty events in normal time. |
| `mc-status-postponed` | 1280,390 | /sports-hub/matches/m-postp — a postponed match: the 'Postponed' label |  |
| `mc-status-scheduled` | 1280,390 | /sports-hub/matches/m-sched — a scheduled match: the kickoff time as the label, '-' scores and no events |  |

### 3c Kickoff-alert on the Sports Hub card

| State | Files | How reached | Notes |
| --- | --- | --- | --- |
| `sh-alert-card-busy` | 1280,390 | /sports-hub?date=2026-12-13 — the first bell pressed, PUT held: the spinner glyph | Icon only: the busy state is the spinning glyph (still, with reduced motion on); the word 'Saving…' is only in the aria-label and the tooltip. |
| `sh-alert-card-error` | 1280,390 | /sports-hub?date=2026-12-13 — the first bell pressed, PUT answers 500: the line under the card 'Couldn’t update the alert. Try again.' |  |
| `sh-alert-card-off-and-on` | 1280,390 | /sports-hub?date=2026-12-13 — the match list for tomorrow, signed in: the bell is Off on the first card and On on the second (Arsenal v Spurs) |  |
| `sh-alert-card-signed-out` | 1280,390 | /sports-hub?date=2026-12-13 — signed out for comparison: no bell at all on any card |  |
| `sh-alert-card-tooltip-off` | 1280,390 | /sports-hub?date=2026-12-13 — the bell on the first card hovered: the tooltip 'Alert me at kickoff' (a mouse hover; touch shows none) | At 390 a headless hover is still a pointer hover; a phone shows no hover. |
| `sh-alert-card-tooltip-on` | 1280,390 | /sports-hub?date=2026-12-13 — the bell on the second card hovered: 'Alert on' and 'Click to turn off' |  |
| `sh-alert-card-unavailable-started` | 1280,390 | /sports-hub?date=2026-12-13 — a match whose kickoff has passed (live) in the date list: the bell is the 'Match started' (off, struck) glyph, aria-disabled; hovered, its tooltip label shows |  |

Placement: the header shots show the labelled button inside the header card; the card shots show the icon button on the right of each row, with the error line under the row.

## Section 4: Footer font lines

`apps/web/src/layout/Footer.css` lines 96, 116, 159 and 174 named `"Montserrat","Inter",sans-serif`; they now name `var(--sn-font-display)`, which resolves to `"Montserrat","Inter",-apple-system,"Segoe UI",Roboto,sans-serif`. The first two families are the same. The tail differs, so a visitor whose browser has neither Montserrat nor Inter would now fall back to the system UI font instead of the generic sans-serif. With the webfonts loading, nothing changes.

- Before and after shots of the footer (`/scouting`, signed out, element `.sn-footer`) at 1280 and 390 are byte-identical (`cmp`): `footer-font-tokens-before-1280.png`, `footer-font-tokens-after-1280.png`, `footer-font-tokens-before-390.png`, `footer-font-tokens-after-390.png`. They were taken by a throwaway script, not the runner, and were not opened as pictures. Computed font families for the first two entries were identical.
- `premiumCleanup.test.ts`: a new case "Footer.css has no quoted Inter or Montserrat" asserts no `"Inter"` / `"Montserrat"` in the file and exactly four `font:` declarations naming `var(--sn-font-display)`.

## Contrast

Not applicable: no colour, size or style changed, so there is nothing to compute.

## Code only: what the code ships that the Figma frames do not draw

- A fifth Match Centre sub-tab, **Commentary** (filter chips, automated-feed note, "No match events yet."), `mc-commentary-*`. The brief's list named four sub-tabs.
- **Match Centre header error and not found** (`mc-header-error`, `mc-header-not-found`, `mc-header-loading`): the page is the back link and one line, no header card.
- **Lineups list fallback** (`mc-lineups-list-fallback`) and the lineups empty state with "Expected lineups: No data for this match yet" (`mc-lineups-empty`).
- **Statistics: Ratings and xG** shown as "No data for this match yet" (`mc-stats-ratings-xg-unavailable`) and hidden when the provider does not supply them (`mc-stats-ratings-xg-hidden`); a box-score error under working bars (`mc-stats-box-score-error`).
- **Standings top scorers error** under a working table (`mc-standings-top-scorers-error`).
- **Kickoff-alert** states: busy (the card button is icon-only, the "Saving…" word lives in the tooltip and aria-label, and shows as a tooltip while the button has focus), 409 `match_already_started` turning the header button into "Match started", "Match finished" on finished matches (`mc-alert-header-*`, `sh-alert-card-*`), and a hover tooltip on the card button.
- **Matches list** "Load more" busy: the button disappears while loading, with no spinner or text (`admin-matches-load-more-busy`).
- **Emergency contact**: "reason too short" has no error line (the button is disabled and a hint shows), `admin-emergency-contact-reason-too-short`; "shown, not recorded" and "shown, partly recorded" variants.
- **Stage settings**: "Saved." line (see the remount note above), and the locked state with its reason line.

## Open: is this a feature?

- Stage settings "Saved." disappearing when the server's read-back differs from what was sent (inferred from code, not tested).
- The two penalty validation messages that no input can reach (dead strings, or the form hides too early).
- Load more busy with no feedback.

## Not checked

Real phone, Firefox, Safari, screen reader, keyboard-only use, forced colours, real API responses (every response is a mock, and the refusal wording in the mocks is invented), real data volumes (lists use 8 to 12 rows). Native `<select>` popups are not drawn by headless Chromium. Widths other than 1280, 640 and 390 were not tried. The narrow shots were largely not opened (see above).

## Noted but left out

- Product copy or layout oddities seen in the shots (the emergency contact card is narrow in the half-width team sheet column; busy and error states of the card button are icon-only) were not changed: the brief says no product changes.
- The Decision Log table docx is not edited (matches #860 onward); the register Section 462 is the record.
- The `Figma frame` column is mostly the frame-set ids from the brief, not per-state ids.

## Checks run

- `npx eslint` on the runner and `premiumCleanup.test.ts`: clean.
- `npx tsc --noEmit -p apps/web`: clean (see the final run in the register entry).
- Tests of touched files, one process, single worker: `premiumCleanup.test.ts`, `layout/appShellFollowups.test.ts`, `layout/appShellPremium.test.ts`.
