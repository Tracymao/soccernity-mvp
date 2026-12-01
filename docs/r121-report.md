# R121: Competition umbrella, part 7, web follow-ups (uses R120)

Branch `dev/r121-competition-web-followups`, from `origin/main` at `ff7bfbb` (PR #1031, R120), 2026-12-01. `apps/web` and docs only. `services/api`, `apps/admin`, the Decision Log docx and the legal drafts were not touched. No new Decision Log entry.

**Precondition checked.** R120 had merged: `services/api/src/modules/competition-player/competition-player.service.ts` returns `entryBrief`, `maxEntriesPerUser` and `topThree` on every list item, the `closed` section, and `GET /competitions/my-posts` (declared before `:id`). Entry-list items carry `media`, `mediaKinds` and `mediaSensitive`.

**Not run: the full web suite, any API test, any build, the e2e suite.** Commands and counts are in section 6.

## 1. What was read

| Subject | Where |
|---|---|
| Reports | `docs/r120-report.md` (all). **`r119a`, `r119b` and `r119c` were not read in full:** I took what R121 owes from R120's sections 4 to 6 and checked it against the current code instead |
| API (read only, to get the exact shapes) | `competition-player.service.ts` (`list`, `section`, `listOwnPosts`, `mediaFields`, entry list), `post-media/own-media-view-urls.util.ts`, `data-export/data-export-file.builder.ts` |
| Web code | `CompetitionsPage`, `CompetitionEnterPage`, `CompetitionVotePage`, `CompetitionResultsSection`, `competitionCopy.ts`, `competitionRefusal.ts`, `testData.ts`, `api/competitions.ts`, `LeaderboardPage.tsx` and `leaderboard/CompetitionBoard`, `NotificationCentrePage.tsx`, `PrivacySettingsPage.tsx`, `settings/DataExportPage.tsx` |
| Feed blur | `community/SensitiveMedia.tsx`, `MediaElement.tsx`, `PostMedia.tsx` |

## 2. What each item did

| # | Result |
|---|---|
| 1 | **List.** `CompetitionSummary` now carries `entryBrief`, `maxEntriesPerUser`, `topThree`; `CompetitionSection` gains `closed`. The fill-in (`getCompetition` per card, `CARDS_FILLED_PER_PAGE`) is deleted; opening the page makes one request, and "Show more" one more. The chip reads "1 of 3 entries" from the list item. Past cards show `topThree` from the list. New fourth section "Waiting for results" between Voting and Past, with the same card and the line "Entries are closed. Results will be published soon."; an empty section is not rendered (same rule). Section keys are the API's (`open`, `voting`, `closed`, `past`). A card with an empty `topThree` (a private leaderboard) shows no empty list. |
| 2 | **Enter screen.** The picker reads `GET /competitions/my-posts` (new `listCompetitionOwnPosts`) instead of paging the feed, one page at a time with the cursor behind "Show older posts". The per-file `getUpload` reads are gone. The check state is the API's `mediaState`: ready (can be chosen), checking (disabled, "Checking"), rejected (disabled, "Not approved"). `inCompetition` shows "Already in a competition" (disabled) before anyone confirms. The confirm step's refusal text stays as the fallback (`competition_post_already_entered` and the rest of `ENTER_ERROR_COPY`). The "Contest entry" label is gone: the API no longer returns Contest entries. A post still being checked is not preselected from `?post=`. |
| 3 | **Vote tiles.** The file's kind comes from `mediaKinds` (the file name is only a fallback). A player's own file that is not public yet has a `viewUrl`: the tile draws it from that link and says "This file is still being checked.", also when the signed link fails to load, instead of "This file can't be shown yet." (kept for a public file that fails). `mediaSensitive` puts the feed's own `SensitiveMedia` (blur, "Tap to view", Hide) on the file; no new blur was written. **Enter screen, sensitive posts:** the list leaves the thumbnail out (a thumbnail inside a radio row cannot carry a tap-to-reveal), and the confirm step shows the file in `SensitiveMedia`. See "Decisions" below. |
| 4 | **Results table.** The page never had a minors' club workaround (the table draws the `club` it is sent; grep for minor, under-18 and `showMinorClub` in the competitions code and the results table finds nothing). Nothing to remove. A test now checks that an under-18 winner's row shows their club. |
| 5 | **Competition tab "By region": already on main**, not rebuilt (see "Mismatches"). |
| 6 | **Under-18 footnote: left as is.** For the maintenance session: the only footnote on the Leaderboard is `BOARD_FOOTNOTE` in `LeaderboardPage.tsx:65`, "Accounts that aren’t active don’t appear on this board." (R120's leaderboard sync). I found no under-18 footnote in `apps/web` for the Competition tab or detail page. The age-related competition strings, for the same check: the rules modal "If you are under 18, your parent or guardian must have given consent." and `NOT_ELIGIBLE_COPY.age` "This competition isn’t open to your age group." and `guardian_consent_pending`. |
| 7 | **Notification centre subtitle.** One string: "Follows, likes, comments, messages, fixtures, results, Contest wins and competitions." (DRAFT COPY, comment in the code). **Notification types:** `competition_opens`, `competition_results` and `competition_placed` render with a working link to `/competitions/<id>` (an existing test per type asserts the href). No mismatch with R120's item 10. |
| 8 | **Download my data.** One factual sentence added where the text appears, in both places it is written (the Privacy settings row and the Download my data page lead): "It also includes your competition entries, predictions and results." (DRAFT COPY.) Checked against `data-export-file.builder.ts`: the file does include the person's own `competitionEntries` with their predictions, and `score` and `rank` once the competition is published, so the sentence is true of the file. |
| 9 | `docs/project-status-log.md`: appended one line each for R116, R117, R118b, R119 (a to c together), R120 (API follow-ups) and R121. R115 and R118 already had a line, so they were not repeated. The file was never opened whole (`tail -n 3 | cut` first, then `cat >>`). The R121 register row (B-366) is updated; no other register row was touched. |
| 10 | Tests: section 6. Updated, not deleted: the five list tests and the six picker tests that asserted the old behaviour, and the Privacy row text test. **e2e: not written, cannot run here** (section 7). |

## 3. Decisions (veto-able)

1. **Sensitive posts on the Enter screen.** The brief names the vote screen and entry tiles for the blur. The picker's own thumbnail is a small image inside a selectable row, where a tap-to-reveal cover would fight the radio. So for a post with `mediaSensitive` the list shows text only, and the confirm step shows the file behind the feed's cover. This is the author's own file, but the feed blurs it for the author too, so it is consistent with the feed.
2. **A player's own file with a `viewUrl` is drawn** from the signed link with the "still being checked" line under it, not hidden. The API gives `viewUrl` only on the caller's own file that is not public yet; it does not say whether that file is pending or rejected, so the line says "checked" and nothing about the result. (A rejected entry is not offered for voting once a moderator removes it.)
3. **Detail type.** `CompetitionDetail` is `Omit<CompetitionSummary, "topThree">` (the detail has the full `results` instead), so `topThree` is on list items only.
4. The three fields `media`, `mediaKinds` and `mediaSensitive` on `CompetitionEntryListItem` are typed optional so the existing test fixtures without them still read as "no file kind known, not sensitive".

## 4. Mismatches between the brief and the code

1. **Item 5 was already built.** PR #1029 (R120 leaderboard sync, `dev/r120-leaderboard-sync`) enabled "By region" on the Competition tab with the Contest tab's control and strings, removed the disabled state and its note, and added tests (`CompetitionBoard.test.tsx`: region filter, paging with the region, the empty states, "By region" not disabled). Verified, not rebuilt, no code change.
2. **Item 4 had nothing to remove** (no workaround in the web code). The test is new.
3. **Item 6, "the under-18 footnote".** No footnote in `apps/web` names under-18s on the competition surfaces; I listed the nearest texts in the table above rather than guess.
4. **Item 8, two places.** The "Download my data" description is written twice (Privacy row, data page). Both got the sentence so they agree.
5. **Item 10, e2e.** Cannot run here, see section 7.
6. **Not in the brief, still open (listed in the register row).** R120's report says the web falls to a generic message for `contest_post_in_competition` (Contest submit) and `media_in_competition_entry` (removing an upload). The brief does not list them, they are on other pages (`FinalWeekPanel`, `PostMedia`), and no wording was invented. Open for a follow-up.

## 5. Strings added or changed (all DRAFT COPY, for the maintenance session)

| String | Where |
|---|---|
| "Waiting for results" (section title) | `competitionCopy.ts`, `sectionClosed` |
| "Entries are closed. Results will be published soon." | `competitionCopy.ts`, `closedNote` |
| "Already in a competition" (chip on a post) | `competitionCopy.ts`, `inCompetition` |
| "This file is still being checked." (vote tile) | `competitionCopy.ts`, `entryChecking` |
| "Follows, likes, comments, messages, fixtures, results, Contest wins and competitions." | `NotificationCentrePage.tsx` |
| "It also includes your competition entries, predictions and results." | `PrivacySettingsPage.tsx`, `settings/DataExportPage.tsx` |

Removed: `contestEntry` ("Contest entry"), no longer reachable. The two new sentences use existing words from the rules modal and the Contest.

## 6. Tests

**Not run: the full web suite, any API test, any build.** From `apps/web`, one file at a time: `npx vitest run <file> --no-file-parallelism`. **10 files, 190 tests, all passed.** (After the last code change the enter-page file was run again: 15 passed.)

| File under `src/pages/` | Passed | Changed |
|---|---|---|
| `competitions/CompetitionsPage.test.tsx` | 11 | one-request test (list opens with exactly one `listCompetitions` call, no `getCompetition`, no section call); four sections in order; the closed card with its line and no top three; empty section hidden (closed too); chip "1 of 3 entries" and "1 of 1 entry" from the list item; top three from the list and no empty list. Two old tests (detail fill-in, top three from `getCompetition`) replaced. |
| `competitions/CompetitionEnterPage.test.tsx` | 15 | picker reads `listCompetitionOwnPosts` once; ready, checking, rejected disabled states and the video thumbnails; "Already in a competition" disabled before confirming; sensitive post: no bare thumbnail, the confirm step has exactly one copy of the picture and it is inside the feed's blur; preselect skipped while checking; cursor paging; empty and error with Retry; refusal fallback kept. Feed paging and `getUpload` tests replaced. |
| `competitions/CompetitionVotePage.test.tsx` | 20 | five new: kind from `mediaKinds`; own file from `viewUrl` with "still being checked", also after a load error; a failing public file still says "can't be shown yet"; sensitive file blurred and revealed on tap (Hide appears); a non-sensitive file is not wrapped. |
| `competitions/CompetitionResultsSection.test.tsx` | 14 | new: an under-18 winner's row shows the club. |
| `competitions/CompetitionDetailPage.test.tsx` | 31 | none (shares `testData.ts`) |
| `competitions/CompetitionPredictPage.test.tsx` | 22 | none (shares `testData.ts`) |
| `competitions/CompetitionRulesModal.test.tsx` | 3 | none |
| `NotificationCentrePage.test.tsx` | 42 | new: the subtitle names competitions (the three competition types and their `/competitions/<id>` links were already tested) |
| `settings/DataExportPage.test.tsx` | 27 | new: the lead names competition entries, predictions and results |
| `PrivacySettingsPage.b060.test.tsx` | 5 | the row-text assertion updated to the new sentence |

Also: `npx eslint` on the changed `.ts`/`.tsx` files, no errors; `npx tsc --noEmit -p apps/web`, no errors in changed files. **Environment note:** this worktree's `node_modules` is a junction to the main checkout's, and its `@soccernity/shared` resolves to that checkout's older `packages/shared`, which has no `Continent`/`CONTINENTS`. `tsc` therefore reports 7 errors in `api/contest.ts`, `api/leaderboard.ts`, `api/competitions.ts` line 6, `useCompetitionBoard.ts` and `LeaderboardPage.tsx`, all about that one missing export; none is in code R121 wrote (line 6 of `api/competitions.ts` is R119c's import). They do not occur with the worktree's own `packages/shared`, which the screenshots used.

## 7. End-to-end spec

Not written. The suite (`e2e/`, next free number would be 74) starts the real API, web and admin against a Postgres and Redis (`soccernity_qa`, ports 3100, 5273, 5274) and needs `@playwright/test`, which is installed only in the main checkout's `e2e/node_modules`, not in this worktree; running it would also drop and recreate the shared `soccernity_qa` database under any other session using it (the run guard exists for that). A spec I cannot run would be unverified, so I did not add one. The behaviours are covered by the component tests above and by the mocked-browser screenshots below. If a spec is wanted, it should cover: the list's four sections for a seeded set of competitions, and the enter screen against `GET /competitions/my-posts`.

## 8. Screenshots

`docs/r121-screens/`, 8 states, each as `-desktop.png` (1280px) and `-mobile.png` (390px): `list-all-sections`, `enter-picker-states` (ready, checking, rejected, already in a competition, sensitive), `enter-confirm-sensitive`, `vote-files` (public, own file being checked, sensitive blurred), `vote-sensitive-revealed`, `results-minor-club`, `notification-subtitle`, `download-my-data`. Real Chrome against the worktree's Vite dev server, a **mocked API with invented data** (pictures are generated gradients), reduced motion, browser time zone New York. No page errors and no horizontal overflow were reported. Not pictured: hover, the "Show more" and "Show older posts" buttons, loading skeletons, error states. A first capture of `enter-confirm-sensitive` showed a bug (an unblurred thumbnail beside the covered one); it was fixed, a test added, and the screenshots retaken.

The capture script and its throwaway Vite config were not committed.

## 9. For the maintenance session

- Confirm or replace the six DRAFT COPY strings in section 5.
- Check the footnote text against the competition queries (item 6).
- Map `contest_post_in_competition` and `media_in_competition_entry` to wording (section 4, item 6).
- The R121 register row (B-366) is updated; section 235 of the register was not edited.
