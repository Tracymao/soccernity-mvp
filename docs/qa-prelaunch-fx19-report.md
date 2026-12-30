# Pre-launch FX19: small screen fixes from the staging check

2026-12-30. Register Section 570, Decision Log #1042. Branch `fix/fx19-small-screen-fixes`, cut from main at `664c28aa`. Newest `ci.yml` run on main at the start: success. No pull requests were open then. soccernity-mvp#1487 (Figma) opened later: it touches the register and the status log and holds Section 569 and #1041, so this work takes the next ones.

## What changed

1. **Admin, pending date of birth corrections.** The table has its own seven columns above 720px and the two names wrap. Cards at 720px and below are unchanged.
2. **Admin, waiting for a second approver.** The closing date uses `formatDate` (06 Jan 2027).
3. **Admin, guardian sentence.** The founder's words. The box shows when the new date makes the account a minor in a different age group, no guardian is on file and the account is not waiting for deletion (founder, 2026-12-30, after this was raised). One result is held for the founder.
4. **Web, Edit Profile.** The password boxes under Deactivate and Delete match the other inputs.
5. **Web, fixtures.** An unanswered fixture against a registered team is tagged AWAITING REPLY. On phones its team name has its own line.
6. **Web, Bants.** After a refused join or add the room is read again. If it is not active, the screen updates in place and the refusal stays. The server is unchanged.

## Left as they are (founder, 2026-12-30)

Decline and Withdraw act on one click. "Report" shows again on a room after a reload. Only the person who reported gets an email after a removal.

## Tests

- Unit: new or changed cases for items 2, 3, 5 and 6, run one file at a time (260 tests, all passed, across nine files).
- Type check (web, admin, e2e) and eslint on changed files: clean.
- Browser: new `e2e/tests/97-a-fx19-small-screen-fixes.spec.ts`. Updated 90-b, 90-e, 92-n and 96-b to the new behaviour.


| Run | Commit | Spec files | Passed | Skipped | Failed | Flaky |
|---|---|---|---|---|---|---|
| 52814614903 | 602e0bc9 | 39 | 546 | 1 | 0 | 0 |
| 52821529651 (spec 16, test clock 2026-11-26T10:00:00Z) | cb46689d | 1 | 9 | 0 | 0 | 0 |
| 52823270700 (after item 3: 08, 11, 13, 93-a, 93-f, 96-a, 97-a) | d54f25b3 | 7 | 94 | 0 | 1 | 0 |
| 52825369730 (96-b, 97-a) | 7061528f | 2 | 36 | 0 | 0 | 0 |

The one skip is in 15, "/withdraw: exactly 5 attempts are answered, the 6th is 429": it needs a fresh API process and is run alone with `QA_THROTTLE_EXACT`. The commit between the first two runs changes docs only. The one failure was in 97-a: the test pressed Join before the room search had run, and the search then reloaded the list. 96-b and 97-a now wait for the search; no app code changed for it. The whole suite was not run.
