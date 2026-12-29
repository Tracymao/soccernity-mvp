# FX16: moderation confirmations, small fixes, dependency updates, the full run and gate records

Date: 2026-12-29 (UTC). Branch `fix/fx16-confirms-small-fixes-run`, from `origin/main` at
**`75752f398947639d415f5b569fbab623a4853b34`** (fresh clone). PR #1444 was already merged. PRs #1450, #1452,
#1453, #1454, #1456, #1457 and #1458 (documents and Figma ledgers only) merged into `main` during the work and were merged
into this branch.

**Measured commit: `d1fd38ae6b12ff31e2fa8937820756541610f13c`**, the last commit that changes product code or specs.

## Result

**Clean.** The whole suite ran to the end in three parts at `d1fd38ae`: **1,987 passed, 0 failed, 0 flaky, 4 skipped**
(1,991 tests), and every skip is by design. Spec 16 (clock pinned) and spec 24 (two-factor enforced) passed alone. CI
passed on the measured commit. The one gap found in earlier work, long usernames on phones, is fixed here on the
founder's decision.

## CI

Newest `ci.yml` result on `main` when the work started:
[run 52496244807](https://github.com/Tracymao/soccernity-mvp/actions/runs/52496244807) (push, `75752f39`): **success**
(build-and-test and dependency-audit). After #1450:
[run 52504566851](https://github.com/Tracymao/soccernity-mvp/actions/runs/52504566851) (`50c8d43b`): **success**.

On this branch at `d1fd38ae`: [CI run 52506110894](https://github.com/Tracymao/soccernity-mvp/actions/runs/52506110894) **success** and
[CodeQL run 52506110983](https://github.com/Tracymao/soccernity-mvp/actions/runs/52506110983) **success**.

| Unit and API tests in that CI run | Result |
|---|---|
| admin | 114 files; 1,999 passed |
| web | 286 files passed and 16 skipped; 5,327 passed, 59 skipped |
| api | 518 suites passed and 1 skipped; 11,706 passed, 12 skipped |
| API e2e | 118 suites; 1,922 passed |
| dependency audit | success |

An earlier CodeQL check on the pull request flagged the random generator used to build a test username in a new spec.
The spec now uses the crypto generator (`d1fd38ae`).

## Before the work: one item had changed

Part 2 item 1 (author names cut off on phones) had already been addressed by #1447, so the founder asked for a browser
check and no styling change. The check showed that about 11 characters of a username fit beside "Report" at 320px and
about 20 at 390px, while a username may have 30. The founder then chose to wrap long names on phones (Decision Log
#1018), which this branch does.

## Part 1: the four confirmations

Remove Content, Warn User, Dismiss Report (both the report view and the Contact Us enquiry view) and Deactivate Room
open the shared confirmation step. The sentences were taken from `moderation.service.ts` (`actionReport`). Nothing is
sent until confirmed; Cancel and Escape return focus to the button; a second click sends nothing more; the typed
dismiss reason is kept. Errors, including the child safety vetting refusal, show as before. Suspend User, room
reactivation and every other action are unchanged.

### Other actions that still send on one click (listed for the founder, unchanged)

Affecting a member or the public: appeal Overturn Decision and Uphold Original Decision; date of birth correction
Approve; Unblock; media review Approve; Reactivate Room; invitation Resend; "Ask entrants for permission"; tournament
entry Approve; tournament Open, Close registration and Reopen registration; match Publish and Unpublish; "Show player
names" when switching off; article Publish and Unpublish; reordering published talent clips; deleting or reordering a
tournament area; category Deactivate and Activate; club Enable.

Staff or drafts only: staff Deactivate account and Reactivate account; Clear vetting record; deleting or reordering a
draft tournament stage; date of birth correction Decline and Withdraw; enquiry Mark handled and Reopen; competition
fixture Attach and Remove; edits to an unpublished talent week; Log out.

## Part 2: small fixes

1. Long usernames in post cards wrap at 560px and below (every post list uses the same card).
2. The room list offers no "Report" on your own room. The list already carried `createdBy`; no API change.
3. The server already refused a post in a room that is not active (403). The page now shows "This room is not active.
   New posts are turned off." in place of the box.
4. The side picture's size is reserved on sign-in, forgot and reset password, sign-up and Create Profile.
5. "1 member"; an empty list with nothing searched or filtered says "No rooms yet."
6. On phones "Report room" starts where the title does; its 44px target is unchanged.

Room reports: an API e2e test now shows that a second `banter_room` report by the same person keeps one open report,
and the out of date comment above `createMessageReport` is corrected. `username-review.e2e-spec.ts` now builds names
the username filter accepts.

## Part 3: dependencies

Updated, all within their major versions: axios 1.21.0 to 1.23.0; node-forge 1.4.4 to 1.5.0; semver to 7.8.6, 6.3.2
and 5.7.3; vite 8.3.7 everywhere (an older nested 8.3.5 under `apps/web` is gone). This covers #1438 and #1441. The one
entry in `.github/audit-allowlist.json` had expired and matched nothing, so it is removed.

Left out, because each needs a major version:

| Package | Installed | Fixed in | Used by | Reaches the live API, web or admin? |
|---|---|---|---|---|
| minimatch | 10.2.6 | 11.0.8 | lint tools and the Nest command line tool | No (development only) |
| glob | 13.0.6 | 14.0.6 | pinned by `@nestjs/cli` 11; needs `@nestjs/cli` 12 | No (build tool) |
| fast-xml-parser | 4.5.7 | 5.12.1 | React Native command line tools in `apps/mobile` | No |
| image-size | 1.2.1 | 2.0.3 | Metro bundler in `apps/mobile` | No |

`parse5` (under the `jsdom` test tool) is also reported by `npm audit` but has no Dependabot alert; it needs a new
major of `jsdom` and is used only by tests. `npm audit --omit=dev` for the API, web, admin and shared workspaces
reports nothing.

## Part 4: browser cover for every product change since `e8337aea`

Files `95-a` to `95-d` are new (20 tests).

| Change | What changed | Browser cover | Also covered by |
|---|---|---|---|
| #1442 | "Report room" on the room page | `95-b`: signed out, the creator, keyboard, one report per person, the report in the moderation queue and acted on, 390px and 320px | `BanterRoomPage.test.tsx` |
| #1444 | Admin site not indexed; contact file | `95-d`: the meta tag, `robots.txt`, `/.well-known/security.txt` | The `X-Robots-Tag` header comes from `render.yaml`, which no local server reads: `render-static-sites.spec.ts` |
| #1445 | Held investigations table | `95-d`: long name and address, no overlap or spill at 1440, 1280, 1024 and 390px | `20` (contents of the table) |
| #1447 and #1018 | Author names on phones | `95-c`: a 29-letter username at 390px and 320px on the feed, a room and a post page | `communityPremium.test.ts` |
| FX16 | Four confirmations | `95-a`: confirm, Cancel, Escape, double click, the dismiss reason, phone and keyboard. `22` covers the enquiry view. `47`, `55`, `64` and `93-h` now confirm | `actionConfirm.test.tsx` |
| FX16 | Room list: no Report on your own room | `95-b` | `BanterPage.test.tsx` |
| FX16 | No post box in a room that is not active | `45`, `92-n` (updated), `95-b` | `BanterRoomPage.test.tsx`; API `feed.service.room-status.spec.ts` |
| FX16 | "1 member" and "No rooms yet." | `95-c`. The empty list is answered by a stand-in, because the shared database always has rooms | `BanterPage.test.tsx` |
| FX16 | "Report room" alignment on phones | `95-b` | none |
| FX16 | Picture space reserved | `95-c`: nothing moves on sign-in, forgot password, reset password or sign-up when the picture arrives. **Create Profile is not measured in a browser** | none for Create Profile |
| FX16 | Dependency updates | The whole suite | CI unit and API tests. `apps/mobile` is not run in a browser |

The comment change in `moderation.service.ts` changes no behaviour.

## Part 5: runs

### The counting runs

| Run | Inputs | Link | Passed | Failed | Flaky | Skipped | Test minutes |
|---|---|---|---|---|---|---|---|
| (a) whole suite, combined | all empty or off | [52506105289](https://github.com/Tracymao/soccernity-mvp/actions/runs/52506105289) | 1987 | 0 | 0 | 4 | 250.8 |
| (a) part 1 of 3 | | | 627 | 0 | 0 | 4 | 140.5 |
| (a) part 2 of 3 | | | 271 | 0 | 0 | 0 | 38.1 |
| (a) part 3 of 3 | | | 1089 | 0 | 0 | 0 | 72.2 |
| (b) spec 16 alone | `spec_filter=16-fc8-final-week`, `test_clock_iso=2026-11-26T10:00:00Z` | [52530422650](https://github.com/Tracymao/soccernity-mvp/actions/runs/52530422650) | 9 | 0 | 0 | 0 | 0.5 |
| (c) spec 24 alone | `spec_filter=24-b271-admin-two-factor`, `admin_2fa_enforced=true` | [52530944435](https://github.com/Tracymao/soccernity-mvp/actions/runs/52530944435) | 6 | 0 | 0 | 1 | 0.3 |

(a) ran on `d1fd38ae`; (b) on `024c7291` and (c) on `332a664f`, which differ from it only in documents. The figures are
read from each run's `results.json` (downloaded artifacts). No part reported a run error. The suite runs with no
retries, so a pass is a first-time pass.

### Earlier runs on this branch

| Commit | Files | Link | Passed | Failed |
|---|---|---|---|---|
| `17914f3a` | new and updated files | [52500596868](https://github.com/Tracymao/soccernity-mvp/actions/runs/52500596868) | 71 | 4 |
| `da354c7d` | `95-` | [52502300075](https://github.com/Tracymao/soccernity-mvp/actions/runs/52502300075) | 18 | 2 |
| `a7d9edd4` | `95-b`, `95-c` | [52503607051](https://github.com/Tracymao/soccernity-mvp/actions/runs/52503607051) | 12 | 1 |
| `397f3770` | `95-c` | [52504885819](https://github.com/Tracymao/soccernity-mvp/actions/runs/52504885819) | 7 | 0 |

These were made while the new specs were being written. Every failure was in a new spec's own set-up or locators
(a wrong button name, the queue showing the reported item's id, queue rows looked up by the wrong role, an address
over the length limit, a test author with no username, a feed with no followed author) except one: `95-c`, "clipped by .post__author" at 320px on `a7d9edd4`,
which is the username wrapping finding described above and is fixed by `397f3770`.

### Skips, all by design

| Run | Test | Why |
|---|---|---|
| (a) | `15-second-run-new-work.spec.ts:630` | needs a fresh API process |
| (a) | `17-contest-phases-test-clock.spec.ts:582` | single-phase test |
| (a) | `17-contest-phases-test-clock.spec.ts:589` | single-phase test |
| (a) | `24-b271-admin-two-factor.spec.ts:380` | needs two-factor enforced; it ran and passed in run (c) |
| (c) | `24-b271-admin-two-factor.spec.ts:317` | the "Turn off" test cannot run with two-factor enforced; it ran and passed in run (a) |

### Comparison with the last full run (FX15, `e8337aea`)

| | FX15 (`e8337aea`) | This run (`d1fd38ae`) |
|---|---|---|
| Tests | 1,971 | 1,991 |
| Passed | 1967 | 1987 |
| Failed | 0 | 0 |
| Flaky | 0 | 0 |
| Skipped | 4 | 4 |
| Test minutes | 259.5 | 250.8 |

The 20 extra tests are the new `95-` files. The staff upload spec that step 6.10 asks for by name
(`68-admin-media-upload`) ran and passed (9 of 9).

### Failures

None in the counting runs. No file had to be run again. One other dispatch, a whole suite run on `3ba8e8fe`
([52505518376](https://github.com/Tracymao/soccernity-mvp/actions/runs/52505518376)), was cancelled after a few minutes because the CodeQL fix then changed a spec, so it
could not have counted.

### The three parts are now uneven

Part 1 took 140.5 test minutes against a limit of 150 for its test step, and part 2 took 38.1. The split is by number of
tests, so the new tests moved the long contest specs into part 1. More tests could push part 1 over the limit. The three
numbers in `PWTEST_SHARD_WEIGHTS` (`e2e/README.md`, "Keeping the parts even") want adjusting before the next full run;
this branch does not change the workflow.

## Staging results reported to this session

From a local agent's report given by the founder; this session did not verify them.

- 2026-12-28: the report notices (#1436) passed on staging, including the four outcome emails.
- 2026-12-29: the "Report room" button (#1442) passed on staging.
- The push (8.2) and cookie sign-in (6.5) results are in `docs/launch-gate-runbook.md`.

## Records

- Register Section 546 and Decision Log #1017 (four confirmations) and #1018 (long usernames wrap on phones), with a
  forward pointer on #1009; one status-log bullet.
- `docs/launch-gate-runbook.md`: result lines for 6.5, 6.10 and 8.2 and the summary table.

## Not covered, and worth knowing

- Nothing in this branch was checked on staging or on the real domains.
- Create Profile's reserved picture space is not measured in a browser.

## For the UI/UX session (Figma)

Visible changes made by this branch.

1. **Admin Report Detail.** Confirmation dialogs "Remove this content?", "Warn this user?", "Dismiss this report?" and
   "Deactivate this room?", each with a sentence or two, "Cancel" and the action's name.
2. **Admin report from a Contact Us enquiry.** "Dismiss this report?" with "Nobody is told."
3. **Web post cards on phones.** A long username takes two or more lines.
4. **Web room list.** No "Report" on your own room; "1 member"; "No rooms yet."
5. **Web room page, inactive room.** "This room is not active. New posts are turned off." in place of the post box.
6. **Web room page on phones.** "Report room" starts where the title does.

The picture space change is not visible once the page has loaded.

## Held for the founder

Nothing is held from this work.
