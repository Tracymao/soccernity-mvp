# Pre-launch QA, Q7: the counting run

Date: 2026-12-23. Branch `qa/q7-counting-run`. Measured commit: `origin/main` at **`dc0f4c7fbb6a8493ed3d30d35bb3fdef5cac6ebd`**.
No application code and no spec was changed. Every run below was made on `main` at that commit, one at a time, through the
"E2E Playwright (on demand)" workflow.

## Result

The whole suite ran to the end: **1870 passed, 43 failed, 0 flaky, 13 skipped, 249.4 minutes** (1,926 tests in 150 files).
**It is not clean.** 39 of the failures are listed below: 36 product defects (class a), 3 spec problems (class b), 0 environment (class c).
One result is held for the founder.

## Handshake

The Q1 to Q6 pull requests are all merged into `main` (git log): Q1 #1395, Q2 #1396, Q3 #1397, Q4 #1394, Q5 #1393 and #1398, Q6 #1399.

## CI on the same commit

[CI run 51206528443](https://github.com/Tracymao/soccernity-mvp/actions/runs/51206528443) (push to `main`, sha `dc0f4c7`): **success**.

| Job or step | Result |
|---|---|
| Lint | success |
| Unit tests | success. admin: 112 files, 1,900 passed. web: 277 files passed and 1 skipped; 5,146 passed, 28 skipped. api: 515 suites passed and 1 skipped; 11,601 passed, 12 skipped |
| API e2e | success: 117 suites, 1,915 passed |
| Build | success |
| Dependency audit | success (the production gate, High and above, passed) |

## Runs

| Run | Inputs | Link | Passed | Failed | Flaky | Skipped | Minutes |
|---|---|---|---|---|---|---|---|
| (a) whole suite | all empty or off | [51207001619](https://github.com/Tracymao/soccernity-mvp/actions/runs/51207001619) | 1870 | 43 | 0 | 13 | 249.4 |
| (b) spec 16 alone | `spec_filter=16-fc8-final-week`, `test_clock_iso=2026-11-26T10:00:00Z` | [51247785584](https://github.com/Tracymao/soccernity-mvp/actions/runs/51247785584) | 9 | 0 | 0 | 0 | 1.2 |
| (c) spec 24 alone | `spec_filter=24-b271-admin-two-factor`, `admin_2fa_enforced=true` | [51248486164](https://github.com/Tracymao/soccernity-mvp/actions/runs/51248486164) | 6 | 0 | 0 | 1 | 0.9 |

Minutes are Playwright's own test time, not the job's. Artifacts are named `e2e-playwright-<run id>` and are kept for 14 days.

### Skips in run (a)

| Skips | Spec | Why |
|---|---|---|
| 1 | 15 | by design: needs a fresh API process |
| 8 | 16 | by design in run (a): the final week is live only from day 25. All of spec 16 passed in run (b) |
| 2 | 17 | by design: single-phase tests |
| 1 | 24 | by design in run (a): needs two-factor enforced. It ran and passed in run (c), where one other test (the one that turns two-factor off) skips by design |
| 1 | 69 (mobile) | **not by design**: it follows the failed desktop test in a serial file, so the mobile player is not verified on this commit (it skipped again in the rerun) |

## Failures

Classes: **a** product defect, **b** spec out of date or flaky, **c** environment. "Alone" is the result when that spec file was
run by itself. Screenshot folders are under `artifacts/` in artifact `e2e-playwright-51207001619`
(`test-failed-1.png`; most folders also hold `trace.zip`). Nothing was fixed.

| Spec:line | Class | What failed | Code | Alone | Screenshot folder |
|---|---|---|---|---|---|
| `69:91` | a | A click low on the progress bar does not seek (`Expected: > 0.6, Received: 0.117`) | `apps/web/src/pages/community/MediaUpload.css:291-320`, `VideoPlayer.css:14-19,116-126` (medium confidence) | fails | `69-r112-video-player-R112--3dfa6-r-and-keys-no-native-chrome` |
| `89-a-2:758` | a | Saving a changed stage format shows "Unexpected Application Error!" | `apps/admin/src/pages/tournaments/matches/StageSettingsPanel.tsx:73` | fails | `89-a-2-admin-detail-setup--ddd2c-or-the-new-format-s-fields-` |
| `89-a-2:1035` | a | An editor is offered "Cancel tournament" on a draft (`Expected: 0, Received: 1`) | `apps/admin/src/pages/tournaments/TournamentDetailPage.tsx:173` | fails | `89-a-2-admin-detail-setup--c3442-tons-and-controls-are-drawn` |
| `89-f:1928` | a | Same: "editor is not offered Cancel" | same line | fails | `89-f-contact-reveal-withdr-77c4e--presses-it-gets-a-refusal-` |
| `89-g:1806` | a | Same, in the role matrix (list of drawn controls differs) | same line | fails | `89-g-coordinator-and-role--7c459-se-registration-not-cancel-` |
| `89-f:1944` | a | No Cancel control on a running tournament (element not found) | same line | fails | `89-f-contact-reveal-withdr-a21f6-ontrol-is-offered-there-too` |
| `89-a-3:796` | a | A signed-in visitor sees no usernames in the squad list | `apps/web/src/api/tournamentPlayers.ts:356-357` (`getPublicSquad`) | fails | `89-a-3-public-pages-names--3f952-d-not-the-one-still-waiting` |
| `89-e-3:278` | a | Same cause on the match page: the Scorers section lacks the expected names | `apps/web/src/api/tournamentMatches.ts:296` | fails | `89-e-3-public-manager-E-pu-ee295-mes-of-cleared-players-only` |
| `89-e-2:587` | a | "Saved." never appears after saving stage settings | `apps/admin/src/pages/tournaments/matches/StageSettingsPanel.tsx:179` | fails | `89-e-2-results-standings-p-914c7--page-has-the-new-settings-` |
| `89-e:850` | a | Empty note on a dispute shows the generic error, not "Write what you decided first." | `apps/admin/src/pages/tournaments/matches/MatchPage.tsx:220`, `matchShared.tsx:70` | fails | `89-e-draw-schedule-matches-976f5-ite-what-you-decided-first-` |
| `89-f:1113` | a | An adult asked again for consent is refused (403, "This can’t be done right now.") | `services/api/src/modules/tournaments/tournament-consent.service.ts:236` (`selfConsent`) | fails | none (API step) |
| `89-e-3:701` | a | Shirt number 0 is accepted (`Expected: 400, Received: 200`); decided range is 1 to 99, unless since re-decided | `services/api/src/modules/tournaments/tournament-team-sheet.service.ts:99` | fails | none (API step) |
| `91-a:605` | a | Edit Profile panel: focus does not move in, Escape and focus return fail | `apps/web/src/pages/profile/EditProfileModal.tsx` | fails | `91-a-account-deactivate-de-f1107-o-the-button-that-opened-it` |
| `91-b:785` | a | "Request a new link" stays on "This link can’t be used" | `apps/web/src/pages/guardian-consent/GuardianReinstatementPage.tsx` with `useLinkToken` | fails | `91-b-deletion-wait-and-gua-aedf4-ack-the-page-itself-offers-` |
| `91-f:384` | a | Data export page offers no way to type the two-factor code | `apps/web/src/pages/settings/DataExportPage.tsx`, `apps/web/src/api/dataExport.ts` | fails | `91-f-data-export-Download--98d04-tarted-the-page-asks-for-it` |
| `92-e:1385` | a | Vote button is 40 px high at 390 px, under the 44 px minimum | `apps/web/src/pages/contest/VoteToggle.css:10` | fails | `92-e-competitions-commenta-5eed2-tton-is-at-least-44-px-high` |
| `92-f:703` | a | "See the month" link: hit area under 44 px | `apps/web/src/pages/contest/ContestPage.css:225-228` | fails | `92-f-contest-past-Mobile-3-3328b-ed-within-44-px-of-its-text` |
| `92-g:392` | a | No "Try again" after a failed match read | `apps/web/src/pages/sports-hub/MatchCentrePage.tsx:873-878` | fails | `92-g-match-centre-Match-Ce-5376f-nd-it-reads-the-match-again` |
| `92-h:351` | a | No "Try again" after a failed events read | `apps/web/src/pages/sports-hub/MatchCentrePage.tsx:197-199` | fails | `92-h-match-centre-tabs-Sum-215c7-rs-Try-again-on-the-Summary` |
| `92-k:203` | a | No "Try again" on the profile load error | `apps/web/src/pages/OtherProfilePage.tsx` | fails | `92-k-user-profile-a-person-1fe25-wn-and-it-offers-Try-again-` |
| `92-l:138` | a | No "Try again" on the search error | `apps/web/src/pages/SearchTrendingPage.tsx` | fails | `92-l-people-search-suggest-963c9-error-and-offers-Try-again-` |
| `92-k:458` | a | Block dialog opens without moving focus into it | `apps/web/src/components/block/BlockUserDialog.tsx` | fails | `92-k-user-profile-Block-th-a2ac4-cus-returns-to-More-options` |
| `92-i:836` | a | A long one-word headline makes the story block 855 px wide at 390 px | `apps/web/src/pages/HomePage.css:541-545` | fails | `92-i-homepage-signed-out-F-f5ce1-story-block-fits-the-screen` |
| `92-i:583` | a | League tab strip is 605 px wide at 390 px | `apps/web/src/pages/HomePage.css:711-717` | fails | `92-i-homepage-signed-out-H-370b8-row-stays-inside-the-screen` |
| `93-a:301` | a | Cut off or scrolling sideways at 390 px. The first screen reported differs: dashboard posts table (520 px in 306 px) in the whole run, users table (528 px in 350 px) alone | `apps/admin/src/pages/DashboardPage.css:163`, `users/users.css:134` | fails | `93-a-admin-role-sweep-supe-3042e--page-that-scrolls-sideways` |
| `93-b:162` | a | Categories table cut off at 390 px | `apps/admin/src/pages/content/content.css:114` | fails | `93-b-admin-content-media-d-62e01--without-sideways-scrolling` |
| `93-b:343` | a | Articles table cut off at 390 px (passed once during Q6) | `apps/admin/src/pages/content/content.css:114` | fails | `93-b-admin-content-media-d-6004c-t-list-rows-are-not-cut-off` |
| `93-b:498` | a | Dashboard "Latest posts" cut off at 390 px | `apps/admin/src/pages/DashboardPage.css:163` | fails | `93-b-admin-content-media-d-acd10--posts-table-is-not-cut-off` |
| `93-f:267` | a | Date-of-birth corrections table cut off at 390 px | `apps/admin/src/pages/users/users.css:134` | fails | `93-f-dob-correction-reques-41f93-ge-does-not-scroll-sideways` |
| `93-d:460` | a | Talents week page scrolls sideways at 390 px (32 px): a long username runs past the edge (see screenshot). Depends on the name: it passed alone here, and once during Q6 | `apps/admin/src/pages/talents/talents.css:42-55` (`.tl-slot`) | passes | `93-d-talents-at-390px-the--4d96e-nothing-sticks-out-sideways` |
| `93-b:390` | a | No "Try again" on the media preview load error | `apps/admin/src/pages/media/MediaPreviewPage.tsx` | fails | `93-b-admin-content-media-d-198bb-ile-once-the-server-is-back` |
| `93-c:293` | a | No "Try again" on the contest edit load error | `apps/admin/src/pages/contest/ContestFormPage.tsx` | fails | `93-c-contest-edit-a-server-66f65-nd-Try-again-opens-the-form` |
| `93-e:602` | a | No "Try again" on the point caps load error | `apps/admin/src/pages/settings/PointsCapsPage.tsx` | fails | `93-e-staff-reset-removal-c-6f601--again-brings-the-form-back` |
| `93-f:239` | a | No "Try again" on the corrections list load error | `apps/admin/src/pages/users/DobCorrectionRequestsPage.tsx` | fails | `93-f-dob-correction-reques-24594-and-Try-again-gets-the-list` |
| `93-d:416` | a | Talents dialogs do not take keyboard focus | `apps/admin/src/pages/talents/TalentWeekPage.tsx:47` | fails | `93-d-talents-the-dialogs-a-cdd72-o-the-button-that-opened-it` |
| `93-e:568` | a | Point caps confirmation does not take keyboard focus | `apps/admin/src/pages/settings/PointsCapsPage.tsx:171` | fails | `93-e-staff-reset-removal-c-5814d-ved-focus-goes-back-to-Save` |
| `91-m:418` | b | Flaky. A press just below the 24 px switch did not turn it off (`Expected: "false", Received: "true"`). Passed when the file ran alone; cause not established | `e2e/tests/91-m-display-settings.spec.ts:427-428`; rule `apps/web/src/pages/settings/SettingToggle.css:35-39` | passes | `91-m-display-settings-acce-f92b7-t-one-well-outside-does-not` |
| `93-b:541` | b | Flaky. The row count was read before the table had loaded (`Expected: 0, Received: 21`) | `e2e/tests/93-b-admin-content-media-dashboard-clubs.spec.ts:545`; `settled()` at `e2e/support/q6-admin.ts:107` waits only for the page shell | passes | `93-b-admin-content-media-d-17ad2-oad-pressing-it-again-works` |
| `93-e:436` | b | Depends on the data in a whole run. "Recorded … by name" lacks the name: it is looked up in the newest 250 staff only, and the whole run very likely holds more (inferred, not counted) | `apps/admin/src/api/adminStaff.ts:210-222`, `apps/admin/src/pages/settings/RoleFormPages.tsx:76-81` | passes | `93-e-staff-reset-removal-c-95245-ng-record-has-no-extra-step` |

Spec files are in `e2e/tests/`. The class (a) rows are the ones the Q1, Q2, Q4, Q5 and Q6 reports describe. All of them failed
again in the whole run, and all but `93-d:460` failed again alone. Application code has not changed since those reports (only specs, support files, the
workflow and its guard test).

One result is held for the founder.

## Reruns, one file at a time

| Spec file | Run |
|---|---|
| `69-r112-video-player` | [51249425156](https://github.com/Tracymao/soccernity-mvp/actions/runs/51249425156) |
| `89-a-2-admin-detail-setup` | [51249784066](https://github.com/Tracymao/soccernity-mvp/actions/runs/51249784066) |
| `89-a-3-public-pages-names-and-age-band` | [51250485061](https://github.com/Tracymao/soccernity-mvp/actions/runs/51250485061) |
| `89-e-2-results-standings-progression` | [51251423557](https://github.com/Tracymao/soccernity-mvp/actions/runs/51251423557) |
| `89-e-3-public-manager` | [51251875674](https://github.com/Tracymao/soccernity-mvp/actions/runs/51251875674) |
| `89-e-draw-schedule-matches` | [51252498139](https://github.com/Tracymao/soccernity-mvp/actions/runs/51252498139) |
| `89-f-contact-reveal-withdrawal-finish` | [51253109148](https://github.com/Tracymao/soccernity-mvp/actions/runs/51253109148) |
| `89-g-coordinator-and-role-matrix` | [51254101100](https://github.com/Tracymao/soccernity-mvp/actions/runs/51254101100) |
| `91-a-account-deactivate-delete-inactive` | [51255092276](https://github.com/Tracymao/soccernity-mvp/actions/runs/51255092276) |
| `91-b-deletion-wait-and-guardian-declines` | [51256079185](https://github.com/Tracymao/soccernity-mvp/actions/runs/51256079185) |
| `91-f-data-export` | [51256913833](https://github.com/Tracymao/soccernity-mvp/actions/runs/51256913833) |
| `91-m-display-settings` | [51257658292](https://github.com/Tracymao/soccernity-mvp/actions/runs/51257658292) |
| `92-e-competitions-commentary-custom` | [51258485918](https://github.com/Tracymao/soccernity-mvp/actions/runs/51258485918) |
| `92-f-contest-past` | [51259565087](https://github.com/Tracymao/soccernity-mvp/actions/runs/51259565087) |
| `92-g-match-centre` | [51260290979](https://github.com/Tracymao/soccernity-mvp/actions/runs/51260290979) |
| `92-h-match-centre-tabs` | [51261015047](https://github.com/Tracymao/soccernity-mvp/actions/runs/51261015047) |
| `92-i-homepage-signed-out` | [51261883725](https://github.com/Tracymao/soccernity-mvp/actions/runs/51261883725) |
| `92-k-user-profile` | [51263035818](https://github.com/Tracymao/soccernity-mvp/actions/runs/51263035818) |
| `92-l-people-search-suggested` | [51263951674](https://github.com/Tracymao/soccernity-mvp/actions/runs/51263951674) |
| `93-a-admin-role-sweep` | [51264719544](https://github.com/Tracymao/soccernity-mvp/actions/runs/51264719544) |
| `93-b-admin-content-media-dashboard-clubs` | [51266126722](https://github.com/Tracymao/soccernity-mvp/actions/runs/51266126722) |
| `93-c-contest-edit` | [51266787759](https://github.com/Tracymao/soccernity-mvp/actions/runs/51266787759) |
| `93-d-talents` | [51267300409](https://github.com/Tracymao/soccernity-mvp/actions/runs/51267300409) |
| `93-e-staff-reset-removal-caps-vetting` | [51267822708](https://github.com/Tracymao/soccernity-mvp/actions/runs/51267822708) |
| `93-f-dob-correction-requests` | [51268473438](https://github.com/Tracymao/soccernity-mvp/actions/runs/51268473438) |

## Route coverage

Every route entry in `apps/web/src/app/router.tsx` and `apps/admin/src/app/routes.tsx` is reached by at least one spec, so
**no route is in the "not covered" list**. "Reached" means a spec opens the route or lands on it; it does not mean every state
of the page is tested. Some admin detail routes are opened only with a made-up id by the role sweep in spec 93-a.

### Web (`apps/web/src/app/router.tsx`, 111 route entries)

| Route | Reached by (spec:line) |
|---|---|
| `/login` | 00:22, 06:190 |
| `/signup` | 03:30, 09:174 |
| `/forgot-password` | 91-c:64, 91-d:292 |
| `/reset-password` | 91-c:238 |
| `/account/inactive` | 91-a:80 |
| `/verify-email/prompt` | 06:153, 10:73 |
| `/create-profile` | 06:144, 09:277 |
| `/signup/clubs` | 09:198, 10:78 |
| `/continue` | 06:119, 32:204 |
| `/guardian-consent/withdraw` | 14:95, 32:68 |
| `/guardian-consent/reinstate` | 91-b:509 |
| `/guardian-consent/confirm` | 09:86, 91-o:206 |
| `/guardian-consent/feature` | 91-l:384 |
| `/guardian-consent/team` | 90-d:252 |
| `/guardian-consent/tournament` | 89-c:584 |
| `/guardian-consent/tournament/withdraw` | 89-c:1041 |
| `/two-factor-recovery/confirm` | 91-h:350 |
| `/two-factor-recovery/cancel` | 91-h:622 |
| `/two-factor-recovery/guardian` | 91-h:874 |
| `/email-change/confirm` | 38:258 |
| `/` | 92-i:205, 21:185 |
| `/sports-hub` | 43:59, 92-c:135 |
| `/blog` | 10:103, 09:258 |
| `/blog/:articleId` | 92-b:67, 92-i:790 |
| `/scouting` | 92-c:224 |
| `/academy` | 92-c:224 |
| `/contact` | 21:43, 52:23 |
| `/*` | 91-a:70, 91-g:216, 92-c:124 |
| `/community` | 10:106, 12:62 |
| `/competitions` | 92-d:187 |
| `/competitions/:id` | 71:72, 92-d:305 |
| `/competitions/:id/predict` | 92-d:450, 92-e:1305 |
| `/competitions/:id/entries/:entryId` | 92-d:573 |
| `/competitions/:id/enter` | 92-d:690, 92-e:145 |
| `/competitions/:id/vote` | 92-d:692, 92-e:521 |
| `/posts/:postId` | 16:289, 18:215 |
| `/search` | 87:104, 92-l:58 |
| `/banter` | 63:27, 88:99 |
| `/banter/:roomId` | 45:39, 46:44 |
| `/messages` | 36:146, 39:288 |
| `/messages/new` | 92-m:364, 92-o:392 |
| `/messages/:conversationId` | 48:156, 51:137 |
| `/clubs` | 87:91 |
| `/clubs/:id` | 87:133, 88:114 |
| `/grassroots` | 89-b:580, 89-e-3:525 |
| `/grassroots/register` | 90-a:36, 89-b:332 |
| `/grassroots/tournaments` | 89-a-3:131, 89-b:280 |
| `/grassroots/tournaments/:id` | 89-f:1283 |
| `/grassroots/tournaments/:id/areas/:areaId` | 89-a-3:487 |
| `/grassroots/tournaments/:id/fixtures` | 89-e-3:149, 89-f:2294 |
| `/grassroots/tournaments/:id/results` | 89-f:1309 |
| `/grassroots/tournaments/:id/tables` | 89-e-3:358 |
| `/grassroots/tournaments/:id/bracket` | 89-e-3:403 |
| `/grassroots/tournaments/:id/matches/:matchId` | 89-e-3:257 |
| `/grassroots/tournaments/:id/enter` | 89-b:225 |
| `/grassroots/tournaments/entries/:entryId/players/add` | 89-b:841 |
| `/grassroots/my-tournaments` | 89-a-3:164, 89-d-1:130 |
| `/grassroots/my-tournaments/:playerId/age-proof` | 89-d-1:286 |
| `/grassroots/my-tournaments/:playerId/consent` | 89-c:1188, 89-d-1:207 |
| `/grassroots/fixtures/:fixtureId` | 90-e:388 |
| `/grassroots/:teamId` | 90-b:188, 90-d:105 |
| `/grassroots/:teamId/fixtures/new` | 90-e:101 |
| `/groups` | 92-a:49, 92-c:218 |
| `/groups/new` | 92-a:52 |
| `/groups/:groupId` | 91-k:363, 92-a:57 |
| `/sports-hub/matches/:matchId` | 43:97, 92-g:239 |
| `/leaderboard` | 15:424, 16:371 |
| `/contest` | 15:372, 17:137 |
| `/contest/voting` | 15:421, 17:153 |
| `/contest/past` | 92-f:144 |
| `/contest/past/:cycleId` | 79:282, 80:112 |
| `/report` | 29:150 |
| `/guardian-consent` | 02:163 |
| `/guardian-consent/change-email` | 04:161 (link click) |
| `/profile` | 06:342, 07:224 |
| `/users/:userId` | 15:214, 16:320 |
| `/notifications` | 14:245, 18:333 |
| `/follow-requests` | 91-i:66, 92-k:344 |
| `/feature-on-home/:postId` | 91-l:93 |
| `/settings` | 92-c:67 |
| `/settings/menu` | 91-g:230 |
| `/settings/account` | 38:58 |
| `/settings/account/change-password` | 37-b059:128 |
| `/settings/account/information` | 38:33 |
| `/settings/account/information/change-email` | 38:34 |
| `/settings/account/deactivate` | 91-a:31 |
| `/settings/account/delete` | 91-b:359 |
| `/settings/privacy` | 15:552 |
| `/settings/privacy/blocked` | 15:241 |
| `/settings/privacy/direct-messages` | 48:79 |
| `/settings/privacy/your-posts` | 41-b061-privacy:49 |
| `/settings/privacy/download-data` | 91-f:25 |
| `/settings/security` | 91-g:17 |
| `/settings/security/two-factor` | 91-g:23 |
| `/settings/notifications` | 91-n:51 |
| `/settings/notifications/filters` | 42:176 |
| `/settings/notifications/push` | 44:20 |
| `/settings/notifications/email` | 91-n:37 |
| `/settings/notifications/muted-accounts` | 42:118 |
| `/settings/display` | 91-m:19 |
| `/settings/display/accessibility` | 91-m:19 |
| `/settings/display/density` | 91-m:19 |
| `/settings/display/language` | 91-m:19 |
| `/settings/display/data-usage` | 91-m:20 |
| `/settings/account/club-representation` | 87:204, 88:80 |
| `/settings/deactivate` | 91-a:62 (redirect) |
| `/settings/delete-account` | 91-a:66 (redirect) |
| `/verify-email` | 09:33, 10:109 |
| `/invitations/opt-out` | 91-n:562, 91-o:237 |
| `/terms` | 21:195 (footer link), 09:180 |
| `/privacy` | 21:198 (footer link) |

### Admin (`apps/admin/src/app/routes.tsx`, 68 route entries)

93-a also opens every route below except the tournament ones, for each of six roles.

| Route | Reached by (spec:line) |
|---|---|
| `/login` | 93-a sign-in (support/q6-admin:90), 24:168 |
| `/reset-password` | 93-e:231, 93-a:266 |
| `/` | 93-a:259 |
| `/dashboard` | 93-b:437, 93-a:69 |
| `/talents` | 93-d:95, 93-a:99 |
| `/talents/:weekStart` | 93-d:84 |
| `/articles` | 93-b:277, 93-a:70 |
| `/articles/new` | 93-b:187, 93-a:71 |
| `/users` | 05:93, 08:163, 93-a:72 |
| `/users/invite` | 93-g:49, 93-a:73 |
| `/users/invitations` | 93-g:336, 93-a:74 |
| `/users/incorrect-details-reports` | 05:126, 11:79, 93-a:75 |
| `/users/dob-correction-requests` | 08:78, 93-f:50 |
| `/users/:id` | 11:34, 08:204, 93-a:76 |
| `/users/:id/dob-correction` | 08:38, 11:54, 93-a:77 |
| `/moderation` | 20:163, 22:45, 93-a:78 |
| `/moderation/reports/:id` | 20:42, 28:96, 93-a:79 |
| `/moderation/appeals/:id` | 54:102, 93-a:80 |
| `/moderation/held-investigations` | 20:190, 93-a:81 |
| `/moderation/contact-enquiries` | 93-a:82 |
| `/moderation/contact-enquiries/:id` | 22:235, 93-a:83 |
| `/moderation/media` | 18:286, 34:108, 93-a:84 |
| `/moderation/media/:id` | 65:81, 93-a:85 |
| `/moderation/suspected-illegal` | 65:176, 66:167, 93-a:86 |
| `/moderation/suspected-illegal/:id` | 65:143, 93-a:87 |
| `/username-reviews` | 30:159, 93-a:88 |
| `/username-reviews/:id` | 93-a:90 |
| `/categories` | 93-b:48, 93-a:91 |
| `/categories/new` | 93-b:81, 93-a:92 |
| `/contest` | 15:450, 93-a:93 |
| `/contest/history` | 15:458, 93-a:94 |
| `/contest/cycles/new` | 78:97, 93-a:95 |
| `/contest/impressions` | 15:462, 93-a:96 |
| `/contest/cycles/:id` | 15:454, 93-a:97 |
| `/contest/cycles/:id/edit` | 93-c:62, 93-a:98 |
| `/competitions` | 70:70, 93-a:100 |
| `/competitions/new` | 70:162, 93-a:101 |
| `/competitions/created` | 70:126 (redirect) |
| `/competitions/:id` | 70:153 |
| `/tournaments` | 89-a-1:103, 89-a-2:1143 |
| `/tournaments/new` | 89-a-1:77, 89-e:1391 |
| `/tournaments/age-proofs` | 89-d-2:110, 89-d-3:202 |
| `/tournaments/age-proofs/:playerId` | 89-d-2:82, 89-d-3:115 |
| `/tournaments/:id` | 89-a-2:76, 89-e-2:554 |
| `/tournaments/:id/entries` | 89-b:1562, 89-g:510 |
| `/tournaments/:id/matches` | 89-e:553, 89-f:761 |
| `/tournaments/:id/matches/new` | 89-e:891, 89-g:534 |
| `/tournaments/:id/matches/:matchId` | 89-e-2:189, 89-e-3:760 |
| `/tournaments/:id/matches/:matchId/edit` | 89-e:973, 89-g:552 |
| `/tournaments/:id/generate` | 89-e:130, 89-g:720 |
| `/tournaments/:id/schedule` | 89-e:503, 89-g:738 |
| `/tournaments/:id/standings` | 89-e-2:369, 89-e:1359 |
| `/tournaments/:id/progression` | 89-e-2:408 |
| `/tournaments/:id/entries/:entryId/players` | 89-b:1595 |
| `/clubs` | 86:26, 93-b:522, 93-a:102 |
| `/media` | 68:133, 93-a:103 |
| `/media/preview/:id` | 93-b:366, 93-a:105 |
| `/media/upload` | 68:90, 93-a:104 |
| `/settings` | 35:57, 37-b058:48, 93-a:106 |
| `/settings/roles/new` | 35:79, 89-g:2013, 93-a:107 |
| `/settings/roles/edit/:id` | 08:344, 24:268, 93-a:108 |
| `/settings/roles/delete/:id` | 93-e:358, 93-a:109 |
| `/settings/roles/delete` | 93-e:355 (redirect) |
| `/settings/points-caps` | 93-e:514, 93-a:110 |
| `/profile` | 24:213, 93-a:111 |
| `/search` | 26:75, 93-a:112 |
| `/activity` | 27:341, 34:261, 93-a:113 |
| `/*` | 93-a:251 |

## Not covered by Playwright, by design

| What | Why, and what covers it |
|---|---|
| `apps/mobile` | No application code yet, so there is nothing to drive. |
| Real vendors | The harness uses a local object store, a local Rekognition stand-in, captured email, placeholder Stripe keys and a test VAPID pair. No real sports-data, email, payment, storage or push vendor is called. Staging covers those (`docs/launch-gate-runbook.md`, Part 6). |
| Scheduled jobs | Not driven as timed jobs from the browser suite. API tests cover them (table below). |

### Scheduled jobs and the API tests that cover them

Paths are relative to `services/api`. "Unit only" means no API e2e file was found for the job.

| Job | Test files |
|---|---|
| `ProfileImageCheckSweepService` (`profile-image-check.service.ts`) | `test/profile-image-check.e2e-spec.ts`, `test/profile-image-review.e2e-spec.ts`, `src/modules/users/profile-image-check.service.spec.ts` |
| `PendingSignupSweepService` | unit only: `src/modules/auth/registration/pending-signup/pending-signup.service.spec.ts` |
| `GuardianStaleDeclineSweepService` | `test/guardian-stale-decline.e2e-spec.ts`, unit spec |
| `CardRefundRetrySweepService` | unit only: `card-refund-retry-sweep.service.spec.ts` |
| `GuardianConsentExpirySweepService` | `test/guardian-decline-cap`, `test/guardian-consent-refusal`, `test/age-reclassification`, `test/guardian-stale-decline` e2e, unit spec |
| `ReportRetentionService` | `test/report-retention.e2e-spec.ts`, unit spec |
| `ContestLifecycleService` | `test/contest.e2e-spec.ts`, `test/test-clock.e2e-spec.ts` and others |
| `RejectedMediaSweepService` | `test/rejected-media-deletion.e2e-spec.ts`, unit spec |
| `PostMediaSweepService` (`media-check.service.ts`) | `test/post-media`, `test/media-review` e2e, `media-check.service.spec.ts` |
| `DataExportSweepService` | `test/data-export.e2e-spec.ts`, unit spec |
| `TournamentAgeProofSweepService` | unit only: `tournament-age-proof-sweep.service.spec.ts`, `tournaments.module.di.spec.ts` |
| `MessageRetentionService` | `test/message-retention.e2e-spec.ts`, unit spec |
| `AgeReclassificationSweepService` | `test/age-reclassification.e2e-spec.ts`, unit spec |
| `ContestNotificationSweepService` | `test/contest-notifications.e2e-spec.ts`, unit spec |
| `UserInvitationsRetentionService` | unit only: `user-invitations.service.spec.ts` |
| `ContactEnquiryRetentionService` | `test/contact.e2e-spec.ts`, `test/report-retention.e2e-spec.ts`, unit spec |
| `PushSweepService` | `test/push.e2e-spec.ts`, unit spec |
| `AccountDeletionSweepService` | `test/account-deletion-sweep.e2e-spec.ts`, unit spec |
| `AnonymizedRowPurgeService` | `test/anonymized-row-purge.e2e-spec.ts`, unit spec |
| `TwoFactorRecoverySweepService` | `test/two-factor-recovery.e2e-spec.ts` |
| `MatchKickoffService` | `test/match-kickoff.e2e-spec.ts`, unit spec |
| `CompetitionSchedulerService` | `test/competition-scoring`, `test/competition-followups` e2e, unit spec |
| `LeaderboardHistoryRollupService` | `test/leaderboard-periods.e2e-spec.ts`, unit spec |
| `LeaderboardRollupService` | `test/leaderboard.e2e-spec.ts`, unit spec |
| `EdgePurgeSweepService` | unit only: `src/storage/edge-purge-sweep.service.spec.ts` |
