# QA Q1 report: specs match main, and the workflow can run the whole suite

Date: 2026-12-21 to 2026-12-22. Branch `qa/q1-spec-repair`, made from `origin/main` at
**`5ecf86994e36f004fcc9578ac11547a8540a3b12`**. Records (status log, register) are deferred to the Q7 roll-up.

Every Playwright run below went through the GitHub workflow "E2E Playwright (on demand)" on this branch, one dispatch at a time.
Nothing in this report was run in the author's container except `npx tsc -p e2e --noEmit` and the one guard Jest file.
No application code was changed. Only the workflow, its guard spec, and the e2e specs and helpers.

## Result in one line

The last whole-suite run (run 50900090700, commit `7d58c0f`) finished with **661 passed, 3 failed, 0 flaky, 15 skipped, in 169.1 minutes**.
Of the 3 failures, one was a stale spec (87), fixed after the run and passing alone (4 of 4). One is a product finding (69, below).
One result is held for the founder.

## Part A: workflow

| File | Change | Reason |
|---|---|---|
| `.github/workflows/e2e-playwright.yml` | New boolean input `admin_2fa_enforced` (default false), passed to the stack as `ADMIN_2FA_ENFORCED` | Spec 24's enrolment test only runs when the API starts with enforcement on |
| same | Job `timeout-minutes` 330, test step 300 (were 190 and 170) | The first whole run was stopped at 170 minutes with 46 of 678 tests not reached; a whole run now takes about 2 h 50 min |
| `services/api/src/e2e-playwright-workflow.spec.ts` | Guard asserts 330/300, the three inputs go through env vars, and the step limit is tighter than the job's | Keeps the workflow honest. Run alone: 11 of 11 pass |
| `e2e/README.md` | Documents the new input and the new duration; says a stopped step writes no `results.json`, so read the run log | Matches the workflow |

## Part B: spec changes and why

Code is the truth for wording and layout; founder decisions are the truth for behaviour.

| Specs | Change | Source of the new behaviour |
|---|---|---|
| 00, 02, 04, 06, 08, 09, 10 | Sign-up answers 202 and creates only a pending sign-up. The account (and a minor's guardian row and consent email) appear when the emailed link is opened. Setup uses `confirmSignupViaApi`. Old "unverified" cases use a new helper `registerUnverifiedViaApi`, which makes a legacy unverified account and sends the verify-email mail | Decision Log #1327 |
| 02, 08, 10, 14 | Declined requests are reopened by the signed-in minor via `POST /auth/guardian-consent/reopen`. Emailed guardian and sign-up links carry the token after `#`. A used link shows "This approval link can’t be used". Fragment-only navigation does not reload the SPA, so the spec goes through `about:blank` first | W1-C (status log, 2026-12 W1-C entry) |
| 05, 08, 11, 25, 57 | A vetted moderator (and for a crossing date-of-birth correction, a second vetted super admin) is used where the route needs vetting. New test: an unvetted admin gets the coded 403 `child_safety_vetting_required`. The Guardian row shows "Needs child-safety vetting" for an unvetted viewer and "Confirmed" for a vetted one | W3-B and W3-L |
| 08 | Reworked for W3-L vetting and the two-person correction | W3-L |
| 09 | Guardian contact needs a verified viewer with a username | Code |
| 10 | "Search clubs by name" label | Code |
| 11, 27 | "Try again" | Code |
| 36, 39, 47, 48, 50, 51 | The Messages window is floating and collapsed on every Community visit and after a reload. New helper `openMessagesWindow` opens it | Decisions #886, #892, #894 |
| 47 | Block User: the label is navy and only the icon is red | #721 |
| 49 | Menu is Copy Profile Link, Mute, Block. The profile's own button is the pressed "Following" one because post cards carry their own | #905; code |
| 40 | Marketing emails is a disabled switch, `aria-checked=false` | #795 |
| 57, 58 | Status words "Active" and "Suspended". Roles list says "Deactivate account" and the status "Account deactivated" | #946, #876 |
| 26 | Role label "Super admin" | #804 |
| 24 | On your own record the Two-factor card is hidden; the spec checks the "Account status" heading is there and the region is not | #803, #807. **Founder check:** `ResetTwoFactorCard.tsx` still holds an unreachable own-record branch; the founder may prefer the explanation text kept |
| 68 | Admin media upload re-encodes and checks the type from the bytes. The size is the stored size. A real mp4 is made with ffmpeg (skip if absent). A fake PNG is a 400 and stores nothing | W3-D |
| 70 | League ids are numeric, 1 to 9 digits | PR #1334 |
| 72 | Each entry gets a saved pick, because an entry with no saved pick does not place | R120 |
| 84, 88 | The club member list is for members | Member lists change, 2026-12-20 |
| 87 | A non-member of a disabled club sees "This club isn’t available right now." in place of Join. The server still refuses a join (400 or more, checked by API) | CH-H58, Decision Log #940, register B-477; `ClubFanPage.tsx:266-274` |

## Dispatches

| Run | Filter | Commit | Passed | Failed | Flaky | Skipped | Minutes |
|---|---|---|---|---|---|---|---|
| [50847726928](https://github.com/Tracymao/soccernity-mvp/actions/runs/50847726928) | `21-contact-us-page` (smoke) | 14c4688 | 6 | 0 | 0 | 0 | 0.7 |
| [50849241389](https://github.com/Tracymao/soccernity-mvp/actions/runs/50849241389) | whole suite | f2e7b7d | stopped at the 170 min limit; no `results.json`. From the log, 632 of 678 tests were reached: 476 passed, 44 failed, 112 skipped (mostly dependents of failed serial setups), 46 not reached | | | | 170 (stopped) |
| [50884136762](https://github.com/Tracymao/soccernity-mvp/actions/runs/50884136762) | the 31 changed or failing files | 4b48531 | 241 | 10 | 0 | 20 | 17.0 |
| [50890903110](https://github.com/Tracymao/soccernity-mvp/actions/runs/50890903110) | `24-b271-admin-two-factor`, `admin_2fa_enforced` true | 7d58c0f | 6 | 0 | 0 | 1 | 0.8 |
| [50894200602](https://github.com/Tracymao/soccernity-mvp/actions/runs/50894200602) | 02, 14, 47, 48, 49, 57, 58 | 7d58c0f | 66 | 0 | 0 | 0 | 3.2 |
| [50897380747](https://github.com/Tracymao/soccernity-mvp/actions/runs/50897380747) | `16-fc8-final-week`, `test_clock_iso` 2026-11-26T10:00:00Z | 7d58c0f | 9 | 0 | 0 | 0 | 1.3 |
| [50900090700](https://github.com/Tracymao/soccernity-mvp/actions/runs/50900090700) | **whole suite, second run** | 7d58c0f | **661** | **3** | **0** | **15** | **169.1** |
| [50935251003](https://github.com/Tracymao/soccernity-mvp/actions/runs/50935251003) | `87-ch-q5-disable-clubs-fan-ui` | 656ee83 | 4 | 0 | 0 | 0 | 2.7 |

Two dispatches (50890825635 and 50890882385) were cancelled by GitHub, which keeps only one pending run per concurrency group. They produced no results and were re-dispatched one at a time afterwards.
Spec 87 changed after the second whole run, so the whole suite was not run a third time (about 3 hours). Its result for that spec is the last row.

### Skipped in the second whole run (15)

- 11 are clock-dependent by design: spec 16 (8 tests) and spec 17 (2 tests) need `test_clock_iso`, and spec 15:630 needs a fresh API process. Spec 16 was run on its own with the clock set: 9 of 9 passed.
- 24:380 needs `admin_2fa_enforced`; it was run alone with enforcement on: 6 passed, 1 skipped by design (the "turn off needs the password" case when enforcement is on).
- 3 followed a failed serial test: 69 (mobile) and 87 (two tests). Spec 87 now passes in full.

## Failures

### First whole run (44, all class (a) unless noted), fixed above

| Group | Specs |
|---|---|
| Sign-up creates nothing until the link is opened (#1327) | 00:19, 02:35 (both age bands), 02:160, 04:37, 06 (34, 82, 111, 120, 154, 180, 194), 08:183, 09 (42, 51, 67, 265, 327), 10 (82, 99, 168) |
| Reopen and fragment links (W1-C) | 08:537, 10:47, 14:87 |
| Vetting (W3-B) | 05:78, 11:63, 25:51 |
| Messages window (#886) | 36:57, 39:95, 47:84, 48:182, 50:99, 51:111 |
| Wording and layout | 26:113, 40:40, 49:197, 57:31, 58:90, 24:262 |
| Other rule changes | 68:82 (W3-D), 70:67 (numeric league), 72:80 (R120) |

### Changed-files run (10 failed)

02:131 (both bands), 14:87, 47:148, 48:182, 49:159, 57:74, 58:121 were stale specs, fixed in `7d58c0f` and passing in run 50894200602. The other two are below.

### Second whole run (3 failed)

| Spec | Class | Evidence | Action |
|---|---|---|---|
| `87-ch-q5-disable-clubs-fan-ui.spec.ts:178` | (a) spec out of date | `getByRole('button', { name: 'Join', exact: true })` not found on the disabled club's page for a non-member. The page now shows the status line "This club isn’t available right now." in place of Join (`apps/web/src/pages/ClubFanPage.tsx:266-274`, Decision Log #940, register B-477, status log 2026-12-17 `ch-h58-club-q5-leftovers`). The spec's comment "still draws Join… Recorded, not changed" described the earlier behaviour | Fixed in `656ee83`. Passes alone, 4 of 4 |
| `69-r112-video-player.spec.ts:91` (desktop) | (b) product looks wrong, medium confidence | `Expected: > 0.6, Received: 0.115`. A click on the bottom 2 px of the progress bar opens the "Report this video" panel instead of seeking. Earlier run: received 0.1008 and 0.0985. The mobile test passes (it was skipped in the whole run only because it follows the failed desktop test in the same serial file) | **Left failing; product and spec unchanged.** Suspect code: the report trigger's invisible hit area `.media-report__trigger::before { inset: -6px 0 }` (`apps/web/src/pages/community/MediaUpload.css:291-320`), with `.media-report { margin-top: 4px }` (`VideoPlayer.css:14-19, 116-126`, `PostMedia.tsx:150-170`), overlaps the bottom 2 px of the progress bar. Suggested fix: CSS (`inset: -4px 0 -6px`) or click higher in the spec if the founder prefers |
| one more spec | held | one result is held for the founder | Left failing; not described here |

Class (c) (environment or flaky): none. No test needed a second attempt, and the second whole run had 0 flaky.

## What was not run or not covered

- The whole suite was not run a third time after the spec 87 change (about 3 hours). Spec 87 was run alone and passes.
- Spec 16 and spec 24's enforcement test were run on their own with the clock and enforcement settings, as above. Spec 15:630 (fresh API process) was not run on its own.
- Not covered by any spec: the age-proof "Approve" confirm step (W3-L; no spec drives tournaments or age proofs), the community-group member-list 403 `group_members_only` (no group fixtures), the deletion-wait cancel (banner and email), private-profile pictures (#935), the minor follow-request approve and decline flow, and the quiet-line assertion in spec 87. These suit Q2 to Q6.
- Not added: a new-flow test for an expired pending sign-up, and the Resend limiter on the signed-out "Check your email" page.
- The signed-out `/search` limit of 20 requests a minute is a watch item for flakiness if a spec adds searches.
- eslint ran only on the guard spec. No build, root npm test, or full Jest or Vitest run was done.
- `docs/project-status-log.md`, `docs/build-register.md`, `CLAUDE.md` and the Build Plan were not edited.
