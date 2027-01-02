# FX22: dark mode browser cover, the full run and the gate record

Date: 2027-01-01 (UTC). Branch `qa/fx22-dark-cover-full-run`, from `origin/main` at
**`c9f806fd54282c6ed93b08952b81bd4262625f58`** (fresh clone). FX21, DM-2 (#1497), DM-3 (#1503) and DM-4 (#1505) were
merged. The work was to change tests, the test workflow and records only. After the first full runs the founder asked for
the one product defect they found to be fixed on this branch, so the branch also changes application code: one
placeholder colour rule in `apps/web` and one in `apps/admin` (with a test for each). No other application code changed.

**Measured commit: `9e4178cc5325dde519cb006f3a21c19573862058`.**

## Result

**The run is clean, so launch gate step 6.10 stays closed.** Whole suite: 2,415 passed, 0 failed, 0 flaky, 12 skipped by
design ([run 53165250736](https://github.com/Tracymao/soccernity-mvp/actions/runs/53165250736)). The two runs that need their own settings passed alone. In that run 669 dark mode screen checks found no
text under 4.5:1, no large light surface and no sideways scroll.

The earlier full runs on this branch found one product defect, placeholder text under 4.5:1 in dark mode. It was fixed here
at the founder's request, so **the result holds for `main` only once this branch is merged.**

## CI and open pull requests

Newest `ci.yml` result on `main` at the measured commit: [run 53145864043](https://github.com/Tracymao/soccernity-mvp/actions/runs/53145864043) (push, `843d84d2`):
**success**.

`main` started at `c9f806fd` (CI success,
[run 53076896647](https://github.com/Tracymao/soccernity-mvp/actions/runs/53076896647)). #1512 (emailed links, Decision
Log #1060) was opened and merged during the work (`bfffa6a9`, 07:55 UTC); it was then merged into this branch and added
to the checks below. No pull request was open at the start. #1511 (a promotion of `main` to `staging`) was opened and closed
without being merged during the work. #1513, a promotion of `main` (`bfffa6a9`) to `staging`, was merged at 08:21 UTC. #1514 (live matches, page titles, headings, the sign-up age step) was opened at
10:02 UTC and merged at 11:54 UTC, during a full run (`61638ffd`, CI success on `main`); it was merged into this branch
and added to the checks below as well. #1515 (the wording of the held sign-up screen cleared) merged before the next
full run (`843d84d2`) and is included too.

## Runs

Counting runs, one at a time. The first is on `9e4178cc`; the other two are on `c8ab4855` and `48ba3f72`, which differ from it
only in documents.

| Run | Inputs | Result |
| --- | --- | --- |
| [run 53165250736](https://github.com/Tracymao/soccernity-mvp/actions/runs/53165250736) | whole suite, all inputs empty or off | 2,415 passed, 0 failed, 0 flaky, 12 skipped, 325.8 test minutes |
| [run 53180220440](https://github.com/Tracymao/soccernity-mvp/actions/runs/53180220440) | `16-fc8-final-week`, clock `2026-11-26T10:00:00Z` | 9 passed, 0 failed, 0 skipped |
| [run 53180791136](https://github.com/Tracymao/soccernity-mvp/actions/runs/53180791136) | `24-b271-admin-two-factor`, two-factor enforced | 6 passed, 0 failed, 1 skipped |

Skips in the whole suite (12), each by design:

| Skipped | Why | Date-dependent today | Covered by |
| --- | --- | --- | --- |
| `16-fc8-final-week` (8 tests) | runs only from day 25 of a month | **yes** (1 January) | the clock run above |
| `15-second-run-new-work:636` | needs a fresh API process | no | not run, as in earlier full runs |
| `17-contest-phases-test-clock:582` and `:589` | need a contest phase set for the API | no | not run, as in earlier full runs |
| `24-b271-admin-two-factor:380` | needs two-factor enforced | no | the two-factor run above |

The two-factor run skips one test, `24:317` (needs enforcement off); it ran and passed in the whole suite.

Earlier runs on this branch, which do not count:

| Run | What | Result |
| --- | --- | --- |
| [53146042420](https://github.com/Tracymao/soccernity-mvp/actions/runs/53146042420) | whole suite on `079b88ce` | 2,380 passed, 34 failed (27 placeholder, 7 heading checks), 13 skipped |
| [53125736659](https://github.com/Tracymao/soccernity-mvp/actions/runs/53125736659) | whole suite on `914d3128`, before #1514 | 2,378 passed, 27 failed (all placeholder), 12 skipped |
| [53112898410](https://github.com/Tracymao/soccernity-mvp/actions/runs/53112898410) | whole suite on `1fc2a08c` | 2,377 passed, 28 failed (27 placeholder, 1 date fault in a test), 12 skipped |
| [53087951343](https://github.com/Tracymao/soccernity-mvp/actions/runs/53087951343) | whole suite on `ace13030` | 2,367 passed, 28 failed (27 placeholder, 1 spec out of date), 14 skipped |
| [53106791238](https://github.com/Tracymao/soccernity-mvp/actions/runs/53106791238) | whole suite on `d825541e` | cancelled: #1512 merged while it ran |
| [53105452315](https://github.com/Tracymao/soccernity-mvp/actions/runs/53105452315) | email kinds sent only by parts 1 and 2 | 93 passed |
| [53110224486](https://github.com/Tracymao/soccernity-mvp/actions/runs/53110224486), [53110928135](https://github.com/Tracymao/soccernity-mvp/actions/runs/53110928135) | `98-h` and `98-j` alone | first: `98-h` passed, `98-j` had a fault of its own; then `98-j` 8 passed |

## Compared with the last clean run (`d1fd38ae`)

| | `d1fd38ae` (FX16) | FX22 |
| --- | --- | --- |
| Passed | 1,987 | 2,415 |
| Failed | 0 | 0 |
| Flaky | 0 | 0 |
| Skipped | 4 | 12 (the same 4, and 8 that today's date skips) |
| Test minutes | 250.8 | 325.8 |
| Longest part, test minutes (limit 150) | 143.6 | 119.3 |

## Dark mode: what was added

| Spec | What it checks |
| --- | --- |
| `98-a` | Web theme control: Light, Dark, System, reload, follows the device live, set before first paint, per device not account, blocked or damaged storage, keyboard, Increase contrast |
| `98-b` | The same for the Admin Console, for all five staff roles, and that web and admin keep separate choices |
| `98-c`, `98-d` | Every web route, signed out and signed in, on a dark device at 1280 and 390px; Terms and Privacy carry no internal notes |
| `98-e` | Every admin route, by role |
| `98-f`, `98-g` | Dialogs, menus, confirmations, empty and error states, selected toggles green, underline tabs and side menu unchanged |
| `98-h` | Every kind of email the run sent, opened on a dark device |
| `98-i` | Two changes that had no journey: the removal reason, and the account confirm button labels |
| `98-j` | Not dark mode: the emailed-link journeys of #1512 that had none |
| `98-k` | Mostly not dark mode: the web changes of #1514 (titles, headings, the sign-up age step, live matches) |

Each screen is checked for: the dark theme applied, no large light surface, every visible word at least 4.5:1 against
the pixels behind it (disabled controls and the three cases the dark mode reports list are exempt), no sideways scroll,
and a screenshot in the run's artifacts. No check was loosened after a failure.

Text over a picture or a busy background is listed by the check rather than failed. The counting run listed none under
4.5:1. A selection of 46 screenshots at 1280px (pages with pictures or tint washes) was also looked at by eye: no text
was seen drawn over a picture.

## Failures

Every failure was rerun as its own file, alone, and reproduced. One rerun showed one test more than the full run
(`92-f:703`, explained below).
Reruns for the placeholder failures: `98-a` [53100943134](https://github.com/Tracymao/soccernity-mvp/actions/runs/53100943134), `98-c` [53101491334](https://github.com/Tracymao/soccernity-mvp/actions/runs/53101491334), `98-d` [53102333512](https://github.com/Tracymao/soccernity-mvp/actions/runs/53102333512),
`98-e` [53103291190](https://github.com/Tracymao/soccernity-mvp/actions/runs/53103291190), `98-f` [53104122706](https://github.com/Tracymao/soccernity-mvp/actions/runs/53104122706), `98-g` [53104757183](https://github.com/Tracymao/soccernity-mvp/actions/runs/53104757183).

None of the failures below is in the counting run.

### Class 3, product defect: placeholder text was too faint in dark (27 tests), fixed

A field whose style sets no `::placeholder` colour keeps the browser's default grey (`#757575`) in dark. It measures
3.71:1 on cards, 4.12:1 on the page colour and 2.63:1 on the Admin Console's tinted text areas (those are 4.17:1 in
light, also under 4.5, and not among the cases the two dark mode reports accept). The DM-2 report records that
placeholder text was not measured. Typed text, labels and every other part of these screens passed, and the check found
no large light surface and no sideways scroll on any screen.

**Fixed on this branch, at the founder's request (2027-01-01).** The check was not loosened. `apps/web/src/styles/global.css`
and `apps/admin/src/styles/global.css` now give every input and text area the existing secondary text colour for its
placeholder (`--sn-text-secondary`, full opacity). The rule has the lowest specificity, so a page's own placeholder rule
still wins. No new colour. It applies in both themes: in light, fields that had the browser's grey now show the
secondary text colour too, which also lifts the Admin Console's tinted text areas from 4.17:1 to over 4.5:1. Unit tests:
`src/styles/placeholder.test.ts` in each app.

The table and list below are as found, on `079b88ce`
([run 53146042420](https://github.com/Tracymao/soccernity-mvp/actions/runs/53146042420): 2,380 passed, 34 failed, 0 flaky, 13 skipped).

| Fields | Style rule with no placeholder colour | Ratio |
| --- | --- | --- |
| Community composer | `apps/web/src/pages/community/CommunityPage.css:338` | 4.12 |
| Comment box | `apps/web/src/pages/community/CommunityPage.css:866` | 4.12 |
| Score prediction boxes | `apps/web/src/pages/competitions/CompetitionPlay.css:179` | 3.71 |
| Bants room composer | `apps/web/src/pages/banter/BanterRoomPage.css:175` | 3.71 |
| Create a room, Add topics | `apps/web/src/pages/banter/BanterRoomControls.css:385` | 3.71 |
| Bants filter inputs | `apps/web/src/pages/banter/BanterFilterForm.css:14` | 3.71 |
| Edit Profile inputs and text area | `apps/web/src/pages/profile/EditProfileModal.css:75` | 4.12 |
| Block user note | `apps/web/src/pages/profile/OtherProfilePage.css:181` | 3.71 |
| Tournament consent form | `apps/web/src/pages/grassroots/tournaments/tournaments.css:701` | 3.71 |
| Delete account password | `apps/web/src/pages/account/accountActions.css:127` | 3.71 |
| Admin: date of birth reason | `apps/admin/src/pages/users/users.css:408` | 2.63 |
| Admin: notes and dialog reasons | `apps/admin/src/pages/moderation/moderation.css:506 and :681` | 2.63 |

The failing tests (error in each: `text under 4.5:1`). Screenshot paths are inside the run artifact's `artifacts/` folder.

| Spec and line | Test | Element and ratio | Screenshot |
| --- | --- | --- | --- |
| `98-a-fx22-theme-control-web:319` | with Increase contrast on, dark screens still pass the dark check | `textarea.composer__textarea` 4.12 | `98-a-fx22-theme-control-we-c8257-s-still-pass-the-dark-check/dark/contrast-on-home-1280.jpg` |
| `98-c-fx22-dark-web-signed-out:87` | signed out, dark: guardian tournament | `input.tp-field__control` 3.71 | `98-c-fx22-dark-web-signed--b8932-ut-dark-guardian-tournament/dark/signed-out-guardian-tournament-1280.jpg` |
| `98-d-fx22-dark-web-signed-in:132` | signed in (me), dark: home | `textarea.composer__textarea` 4.12 | `98-d-fx22-dark-web-signed-in-signed-in-me-dark-home/dark/me-home-1280.jpg` |
| `98-d-fx22-dark-web-signed-in:132` | signed in (me), dark: community | `textarea.composer__textarea` 4.12 | `98-d-fx22-dark-web-signed-in-signed-in-me-dark-community/dark/me-community-1280.jpg` |
| `98-d-fx22-dark-web-signed-in:132` | signed in (me), dark: post | `input.comment-form__input` 4.12 | `98-d-fx22-dark-web-signed-in-signed-in-me-dark-post/dark/me-post-1280.jpg` |
| `98-d-fx22-dark-web-signed-in:132` | signed in (me), dark: predict | `input.competition-stepper__value` 3.71 | `98-d-fx22-dark-web-signed-in-signed-in-me-dark-predict/dark/me-predict-1280.jpg` |
| `98-d-fx22-dark-web-signed-in:132` | signed in (me), dark: prediction entry | `input.competition-stepper__value` 3.71 | `98-d-fx22-dark-web-signed--3f702-in-me-dark-prediction-entry/dark/me-prediction-entry-1280.jpg` |
| `98-d-fx22-dark-web-signed-in:132` | signed in (me), dark: banter room | `textarea.banter-room-composer__input` 3.71 | `98-d-fx22-dark-web-signed-in-signed-in-me-dark-banter-room/dark/me-banter-room-1280.jpg` |
| `98-d-fx22-dark-web-signed-in:132` | signed in (player), dark: player consent | `input.tp-field__control` 3.71 | `98-d-fx22-dark-web-signed--2fe08--player-dark-player-consent/dark/player-player-consent-1280.jpg` |
| `98-d-fx22-dark-web-signed-in:132` | signed in (me), dark: delete account | `input.acct-input` 3.71 | `98-d-fx22-dark-web-signed--91bcc-d-in-me-dark-delete-account/dark/me-delete-account-1280.jpg` |
| `98-d-fx22-dark-web-signed-in:132` | signed in (me), dark: old delete address | `input.acct-input` 3.71 | `98-d-fx22-dark-web-signed--3f23e--me-dark-old-delete-address/dark/me-old-delete-address-1280.jpg` |
| `98-e-fx22-dark-admin-routes:146` | admin, dark (superadmin): correct date of birth | `textarea.ud-input.ud-textarea` 2.63 | `98-e-fx22-dark-admin-route-5d347-admin-correct-date-of-birth/dark/admin-superadmin-correct-date-of-birth-1280.jpg` |
| `98-e-fx22-dark-admin-routes:146` | admin, dark (superadmin): report | `textarea.mod-textarea` 2.63 | `98-e-fx22-dark-admin-routes-admin-dark-superadmin-report/dark/admin-superadmin-report-1280.jpg` |
| `98-e-fx22-dark-admin-routes:146` | admin, dark (superadmin): appeal | `textarea.mod-textarea` 2.63 | `98-e-fx22-dark-admin-routes-admin-dark-superadmin-appeal/dark/admin-superadmin-appeal-1280.jpg` |
| `98-f-fx22-dark-web-dialogs-states:234` | dark dialog or menu: block a user | `input.other-profile__dialog-input` 3.71 | `98-f-fx22-dark-web-dialogs-af0df-dialog-or-menu-block-a-user/dark/web-dialog-block-a-user-1280.jpg` |
| `98-f-fx22-dark-web-dialogs-states:234` | dark dialog or menu: edit profile | `input` 4.12; `textarea` 4.12 | `98-f-fx22-dark-web-dialogs-3b769-dialog-or-menu-edit-profile/dark/web-dialog-edit-profile-1280.jpg` |
| `98-f-fx22-dark-web-dialogs-states:234` | dark dialog or menu: create a room | `input.banter-modal__input` 3.71; `textarea.banter-modal__input.create-topic__description` 3.71 | `98-f-fx22-dark-web-dialogs-2b1f5-ialog-or-menu-create-a-room/dark/web-dialog-create-a-room-1280.jpg` |
| `98-f-fx22-dark-web-dialogs-states:285` | dark error state: home when the server fails | `textarea.composer__textarea` 4.12 | `98-f-fx22-dark-web-dialogs-dbfe0--home-when-the-server-fails/dark/web-error-home-1280.jpg` |
| `98-f-fx22-dark-web-dialogs-states:285` | dark error state: community when the server fails | `textarea.composer__textarea` 4.12 | `98-f-fx22-dark-web-dialogs-51706-unity-when-the-server-fails/dark/web-error-community-1280.jpg` |
| `98-f-fx22-dark-web-dialogs-states:399` | dark selected state: Bants filter chip | `input` 3.71 | `98-f-fx22-dark-web-dialogs-9f41a-ted-state-Bants-filter-chip/dark/web-selected-bants-filter-chip-1280.jpg` |
| `98-f-fx22-dark-web-dialogs-states:399` | dark selected state: suggested Following button | `textarea.composer__textarea` 4.12 | `98-f-fx22-dark-web-dialogs-dabbc--suggested-Following-button/dark/web-selected-suggested-following-button-1280.jpg` |
| `98-f-fx22-dark-web-dialogs-states:413` | dark selected state: the search chip on a phone, and the Bants topic chips | `input.banter-modal__input` 3.71 | `98-f-fx22-dark-web-dialogs-f4c61-e-and-the-Bants-topic-chips/dark/web-selected-topic-chip-390.jpg` |
| `98-g-fx22-dark-admin-dialogs-states:98` | dark admin dialog: legal hold | `textarea.mod-textarea.mod-dialog__input` 2.63 | `98-g-fx22-dark-admin-dialo-8e826-ark-admin-dialog-legal-hold/dark/admin-dialog-legal-hold-1280.jpg` |
| `98-g-fx22-dark-admin-dialogs-states:98` | dark admin dialog: record an appeal | `textarea.mod-textarea.mod-dialog__input` 2.63 | `98-g-fx22-dark-admin-dialo-feb99-min-dialog-record-an-appeal/dark/admin-dialog-record-an-appeal-1280.jpg` |
| `98-g-fx22-dark-admin-dialogs-states:98` | dark admin dialog: escalate an enquiry | `textarea.mod-textarea.mod-dialog__input` 2.63 | `98-g-fx22-dark-admin-dialo-8d29c--dialog-escalate-an-enquiry/dark/admin-dialog-escalate-an-enquiry-1280.jpg` |
| `98-g-fx22-dark-admin-dialogs-states:98` | dark admin dialog: set aside media | `textarea.mod-textarea.mod-dialog__input` 2.63 | `98-g-fx22-dark-admin-dialo-6bf8c-dmin-dialog-set-aside-media/dark/admin-dialog-set-aside-media-1280.jpg` |
| `98-g-fx22-dark-admin-dialogs-states:98` | dark admin dialog: reinstate a username | `textarea.mod-textarea.mod-dialog__input` 2.63 | `98-g-fx22-dark-admin-dialo-d1434-dialog-reinstate-a-username/dark/admin-dialog-reinstate-a-username-1280.jpg` |

### Class 1, spec out of date (1 test), fixed

`91-m-display-settings.spec.ts:77`, signed out: `expect(getByRole('radio')).toHaveCount(0)` received 3
(`91-m-display-settings.spec.ts:92` at the measured commit). The Theme choices are deliberately shown to a signed-out
visitor (Decision Log #1048, #1497; `apps/web/src/pages/settings/AccessibilityPage.tsx`). The test now expects exactly
Light, Dark and System in the Theme group on Accessibility, and still no radio on the other four pages and no switch on
any. Rerun alone before the change: 20 passed, 1 failed
([run 53100000792](https://github.com/Tracymao/soccernity-mvp/actions/runs/53100000792)); after: 21 passed
([run 53100502281](https://github.com/Tracymao/soccernity-mvp/actions/runs/53100502281)).

### Class 1, specs out of date after #1514, fixed

| Spec | What #1514 changed | Change to the spec |
| --- | --- | --- |
| `92-i-homepage-signed-out:337` | the homepage reads every page of live matches, 50 at a time | expects `/sports/live-scores?limit=50` |
| `92-i-homepage-signed-out:1362` | every route has its own tab title | expects `Sports Hub \| Soccernity` and `Log in \| Soccernity` |
| `91-a-account-deactivate-delete-inactive` | the Deactivate headings are now `h2` | looks for level 2 |
| `91-i-follow-requests-page` | that page's `main` is now a `div` inside the one `main` | selector follows |
| `89-a-3-public-pages-names-and-age-band` (A58) | a screen with no heading of its own gets an off-screen `h1` | the only `h1` is that stand-in, "Tournament"; still no tournament name |
| `98-c` | the legal pages' `main` is now a `div` | selector follows |

The two `92-i` tests failed in a run of the affected specs ([run 53138987400](https://github.com/Tracymao/soccernity-mvp/actions/runs/53138987400)) and again alone, unchanged
([run 53143268306](https://github.com/Tracymao/soccernity-mvp/actions/runs/53143268306): 48 passed, 2 failed). The other four were changed from reading the diff, before any run. Afterwards
`92-i` and `98-k` together: 60 passed ([run 53144280756](https://github.com/Tracymao/soccernity-mvp/actions/runs/53144280756)).

### Class 1, heading checks after #1514 (7 tests in the run of `079b88ce`), fixed

#1514 gives a page an off-screen `h1` with its name in any state that draws no `h1` of its own: while loading, on a
log-in prompt or an error, and on a settings page at phone width. A heading check with the same name then matched two
elements, found one where it expected none, or passed on the stand-in.

| Spec and line | Test | What happened | Rerun alone, unchanged |
| --- | --- | --- | --- |
| `37-b059-change-password-page:122` | 390px | two headings with the name | [53161064871](https://github.com/Tracymao/soccernity-mvp/actions/runs/53161064871): 4 passed, 1 failed |
| `38-b059-email-change:264` | 390px | two headings with the name | [53161458465](https://github.com/Tracymao/soccernity-mvp/actions/runs/53161458465): 8 passed, 1 failed |
| `89-a-3-public-pages-names-and-age-band:913` | A81 | two for a moment, as the page loaded (`A82`, after it, did not run) | [53161969016](https://github.com/Tracymao/soccernity-mvp/actions/runs/53161969016): 29 passed, 1 failed, 1 did not run |
| `90-e-fixtures:98` | signed out | the stand-in where no heading was expected | [53162459598](https://github.com/Tracymao/soccernity-mvp/actions/runs/53162459598): 51 passed, 1 failed |
| `91-f-data-export:446` | 390px | two headings with the name | [53163373336](https://github.com/Tracymao/soccernity-mvp/actions/runs/53163373336): 13 passed, 1 failed |
| `92-f-contest-past:245` | list fails to load | the stand-in where no heading was expected | [53163905240](https://github.com/Tracymao/soccernity-mvp/actions/runs/53163905240): 13 passed, 2 failed |
| `92-j-post-page:43` | signed out | the stand-in where no heading was expected | [53164572785](https://github.com/Tracymao/soccernity-mvp/actions/runs/53164572785): 14 passed, 1 failed |

The second failure in the `92-f` rerun (`92-f:703`, passed in the full run) is the same cause: the page draws its `h1`
only once the list is loaded, so the check passed on the stand-in and the test looked for older months too early.

A new helper, `ownHeading` (`e2e/support/helpers.ts`), leaves the stand-in out. It now serves every heading check whose
name is a page name (39 spec and support files), so each means what it did before #1514. No assertion was weakened and no
wait or retry was added.

### Class 2, a date fault in a test (1 test), fixed

`15-second-run-new-work.spec.ts:574` (D-19, the Admin Console's Create Contest form): `Test timeout of 90000ms exceeded`
at `locator.fill`, waiting for the week 1 watch limit (line 581 at that commit). It failed only in the run of
1 January ([run 53112898410](https://github.com/Tracymao/soccernity-mvp/actions/runs/53112898410)): the form opens on January 2027, whose first week had opened at 08:00, and
a week that has already opened does not run and has no fields (`apps/admin/src/pages/contest/ContestFormPage.tsx`, as
designed and covered by spec `78`). Screenshot:
`15-second-run-new-work-adm-7a07d-ys-which-fields-are-missing/test-failed-3.png`. The test now picks the furthest month
offered, which always has all three weeks; its assertions are unchanged. Rerun alone before the change: 26 passed,
1 failed, 1 skipped ([run 53124463680](https://github.com/Tracymao/soccernity-mvp/actions/runs/53124463680)); after: 27 passed, 1 skipped
([run 53125181816](https://github.com/Tracymao/soccernity-mvp/actions/runs/53125181816)).

No failure was an environment fault, and nothing was flaky.

## Spec faults found and fixed along the way

All were in the new specs, found in their own first runs; no existing assertion was weakened, and no fixed sleep or
retry was added.

- Wrong locators or button names (edit profile window, sign-in and contact errors, appeal, category, tournament stage,
  topic chips, profile tabs, phone drawer, suggestions).
- Expected addresses for deliberate redirects (signed in, `/` goes to the feed).
- The signed-out sweep used up the unverified account's verify link; it now has an account of its own.
- A stored admin token had run out by a later file.
- Two message menus close when the window is resized; they are now measured without resizing.
- The appeal dialog needs a suspended account, and the topic picker needs seeded topics.
- `98-k`: its footer test looked for a landmark the footer does not have; it now reads the footer's own line.
- `98-j`: the QA stack has no mail provider, so a sent invitation is recorded as failed and its link is refused. The
  spec puts that one invitation back to pending in the QA database, and says so where it does it.

## Test parts

`PWTEST_SHARD_WEIGHTS` is `601:447:1346` (was `61:22:117`). Three parts are kept: none is over 135 test minutes. Every
file is in exactly one part (`npx playwright test --list --shard=N/3`).

| Part | Files | Tests | Passed, failed, skipped | Test minutes |
| --- | --- | --- | --- | --- |
| 1 | `00` to `78` | 623 | 611, 0, 12 | 96.6 |
| 2 | `79` to `90-c` | 465 | 465, 0, 0 | 109.9 |
| 3 | `90-d` to the end | 1,339 | 1,339, 0, 0 | 119.3 |

## Product changes since `d1fd38ae` and their browser cover

`d1fd38ae` is the last commit of the previous clean full run. Every first-parent merge since then that touches
`apps/`, `services/` or `packages/`:

| PR | Change | Covered in a real browser by |
| --- | --- | --- |
| #1451 | FX16: moderation confirmations, long names, small fixes | `95-a` to `95-d` |
| #1464 | Labels on the Deactivate and Delete confirm buttons | **new**, `98-i` |
| #1465 | FX17: confirmations on appeals, date of birth and media approval | `96-a` |
| #1473 | FX18: inactive Bants rooms, wording, small screens, email wording | `96-b`, `96-c`, and updated `08`, `45`, `63`, `88`, `89-b`, `90-a`, `90-b`, `92-k`, `92-n`, `92-o`, `93-f`; email wording by unit tests |
| #1480 | Media read-me only | nothing to cover |
| #1483 | Optional reason goes with Remove Content | **new**, `98-i` (`93-h` covers Dismiss Report) |
| #1488 | FX19: small screen fixes | `97-a`, `90-b`, `90-e`, `92-n`, `96-b` |
| #1496 | FX20: wording | `97-b`, `08`, `38`, `53`, `93-f`, `97-a` |
| #1497 | DM-2: dark mode, web | **new**, `98-a`, `98-c`, `98-d`, `98-f` |
| #1503 | DM-3: dark mode, Admin Console and emails | **new**, `98-b`, `98-e`, `98-g`, `98-h` |
| #1505 | DM-4: green selected states in dark; Terms and Privacy notes | **new**, `98-c`, `98-f`, `98-g` |
| #1506 | FX21: guardian wording, age group column | `97-c`, `95-a`, `96-a` |
| #1507 | Internal text off Terms and Privacy; banner | **new**, `98-c`; `21` opens both pages |
| #1509 | Add players: phone number label on narrow screens | `96-c`, **widened** to 640 and 700px |
| #1510 | Privacy Policy sentence removed; two specs' birth years | `98-c` opens Privacy |
| #1512 | Emailed one-time links carry their code after the `#` | reset password: `91-d`, `91-o`; staff reset: `93-e`; opt-out page: `91-n`; older `?token=` links: `91-c`, `38`, `91-n`, `93-e`. **new**, `98-j`: sign-up from a real invitation (and the older `?invite=` form), opt-out and email change from the emailed link, re-sent verification, staff reset with the new form, and the link pages after a sign-out in another tab |
| #1514 | Live matches listed for 4 hours after kick-off; homepage live count over every page; a title for every route; one `h1` and one `main` per page; Privacy table areas reachable by keyboard; the sign-up age step (over 120, and an adult date after an under-18 one); footer year | **new**, `98-k`: every route's title, `h1` and `main`, signed out and signed in; the tables; the age step, with blocked storage and the held screen in dark; the footer year; a 5-hour-old match not listed and a count past one page. Pages also by `03`, `89-a-3`, `91-a`, `91-i`, `92-i` and the route sweeps |
| #1515 | The drafting tags are removed from the held sign-up screen | `98-k`: the held screen shows no tag |
| FX22 (this branch) | Placeholder text takes the secondary text colour, web and Admin | `98-a`, `98-c` to `98-g` (dark); unit test in each app |

The invitation email leaves through its own send method, which the email capture did not see, so the first runs did not
dark-check it. The capture now keeps it and `98-h` always sends one.

Dependency lockfile updates (#1492 to #1494) change no code of ours; the whole suite runs on them.

## Not covered

| Not covered | Why, and what covers it instead |
| --- | --- |
| Real phones and tablets | The suite drives desktop Chrome at phone sizes. Founder's staging checks. |
| Safari, Firefox | The harness has one browser (Chrome). |
| Screen readers | No screen reader in the runner. Roles and names are used by the specs, and unit tests check labels. |
| Real mail apps (Apple Mail, Outlook, Gmail) and their own recolouring | Emails are opened as HTML in Chrome with a dark device setting. |
| Email kinds the journeys do not produce | Colour pairs of the shared layout: `services/api/src/modules/auth/registration/email/email-layout.spec.ts`. |
| Real vendors (Postmark, Stripe, AWS storage and media checks, push services) | Faked or switched off in the harness. Staging checks in the launch gate runbook. |
| The real domains (same-site cookies) | Decision Log #1002; runbook step 6.5. |
| `apps/mobile` | A scaffold with no screens under test; it has no browser suite. |
| Scheduled jobs on their timers | The suite does not wait for timers. API unit and end-to-end tests in CI cover them: account deletion and row purge, guardian consent expiry, stale decline and card refund retry, pending sign-up, age reclassification, competition scheduler, contest lifecycle and notices, leaderboard roll-ups, message, report, enquiry, invitation and age proof retention, data export, push, match kick-off, media and profile picture checks, rejected media, edge purge, two-factor recovery. |
| Contrast of icons and borders | Not measured; only text is. |
| Text over real photographs | The synthetic pictures are plain test images. The check lists text over pictures, and a selection of screenshots was looked at by eye. |

## Routes

Light is one existing spec that reaches the route. Dark is the FX22 sweep. `98-k` also opens every web route listed here, signed out
and signed in as for the dark sweep, and checks its tab title, its one `h1` and its one `main`.

### Web (`apps/web/src/app/router.tsx`)

| Route | Light | Dark, signed out (98-c) | Dark, signed in (98-d) |
|---|---|---|---|
| `/` | `21-contact-us-page` | yes | me |
| `/sports-hub` | `15-second-run-new-work` | yes | me |
| `/blog` | `15-second-run-new-work` | yes | me |
| `/blog/:id` | `92-b-blog-article` | yes | me |
| `/scouting` | `92-c-menu-and-coming-soon` | yes | me |
| `/academy` | `92-c-menu-and-coming-soon` | yes | me |
| `/contact` | `21-contact-us-page` | yes | me |
| `/no-such-page` | `89-g-coordinator-and-role-matrix` | yes | me |
| `/community` | `15-second-run-new-work` | yes | me |
| `/competitions` | `70-r118-competition-admin` | yes | me |
| `/competitions/:id` | `70-r118-competition-admin` | yes | me |
| `/competitions/:id/predict` | `92-d-competitions-prediction` | - | me |
| `/competitions/:id/entries/:id` | `92-d-competitions-prediction` | - | me |
| `/competitions/:id/enter` | `92-d-competitions-prediction` | - | me |
| `/competitions/:id/vote` | `92-d-competitions-prediction` | - | me |
| `/posts/:id` | `16-fc8-final-week` | yes | me |
| `/search` | `15-second-run-new-work` | yes | me |
| `/banter` | `45-b117-bants-open-forum` | yes | me |
| `/banter/:id` | `45-b117-bants-open-forum` | yes | me |
| `/messages` | `36-b066-community-messages` | yes | me |
| `/messages/new` | `36-b066-community-messages` | - | me |
| `/messages/:id` | `47-b284-admin-message-report` | - | me |
| `/clubs` | `84-ch-q5-disable-clubs-fan-api` | yes | me |
| `/clubs/:id` | `84-ch-q5-disable-clubs-fan-api` | yes | me |
| `/grassroots` | `89-a-3-public-pages-names-and-age-band` | yes | me |
| `/grassroots/register` | `89-b-entry-and-players` | - | me |
| `/grassroots/tournaments` | `89-a-3-public-pages-names-and-age-band` | yes | me |
| `/grassroots/tournaments/:id` | `89-a-3-public-pages-names-and-age-band` | yes | me |
| `/grassroots/tournaments/:id/areas/:id` | `89-b-entry-and-players` | yes | me |
| `/grassroots/tournaments/:id/fixtures` | `89-e-3-public-manager` | yes | me |
| `/grassroots/tournaments/:id/results` | `89-f-contact-reveal-withdrawal-finish` | yes | me |
| `/grassroots/tournaments/:id/tables` | `89-e-3-public-manager` | yes | me |
| `/grassroots/tournaments/:id/bracket` | `89-a-3-public-pages-names-and-age-band` | yes | me |
| `/grassroots/tournaments/:id/matches/:id` | `89-e-3-public-manager` | yes | me |
| `/grassroots/tournaments/:id/enter` | `89-b-entry-and-players` | - | me |
| `/grassroots/tournaments/entries/:id/players/add` | `89-b-entry-and-players` | - | me |
| `/grassroots/my-tournaments` | `89-a-3-public-pages-names-and-age-band` | - | player |
| `/grassroots/my-tournaments/:id/age-proof` | `89-d-1-age-proof-web` | - | player |
| `/grassroots/my-tournaments/:id/consent` | `89-c-guardian-consent` | - | player |
| `/grassroots/fixtures/:id` | `90-b-browse-and-visibility` | yes | me |
| `/grassroots/:id` | `89-a-3-public-pages-names-and-age-band` | yes | me |
| `/grassroots/:id/fixtures/new` | `90-a-register-team` | - | me |
| `/groups` | `91-k-guardian-contact-daily-count` | yes | me |
| `/groups/new` | `92-a-community-groups` | - | me |
| `/groups/:id` | `91-k-guardian-contact-daily-count` | yes | me |
| `/sports-hub/matches/:id` | `43-b070-kickoff-alert` | yes | me |
| `/leaderboard` | `15-second-run-new-work` | yes | me |
| `/contest` | `15-second-run-new-work` | yes | me |
| `/contest/voting` | `15-second-run-new-work` | yes | me |
| `/contest/past` | `79-ch-q4-contest-day9-journey` | yes | me |
| `/contest/past/:id` | `79-ch-q4-contest-day9-journey` | yes | me |
| `/report` | `29-b284-web-report-categories` | yes | me |
| `/guardian-consent` | `02-minor-signup-and-consent` | - | pendingMinor |
| `/guardian-consent/change-email` | `32-w9-activation-guardian-pages` | - | pendingMinor |
| `/profile` | `06-login-routing` | yes | me |
| `/users/:id` | `04-guardian-decline-x3` | yes | me |
| `/notifications` | `14-fc6-withdrawal-crop-notification` | yes | me |
| `/follow-requests` | `91-i-follow-requests-page` | - | teen |
| `/feature-on-home/:id` | `91-l-feature-on-home-and-guardian-feature` | - | me |
| `/settings` | `24-b271-admin-two-factor` | yes | me |
| `/settings/menu` | `91-a-account-deactivate-delete-inactive` | - | me |
| `/settings/account` | `37-b059-change-password-page` | - | me |
| `/settings/account/change-password` | `37-b059-change-password-page` | - | me |
| `/settings/account/information` | `38-b059-email-change` | - | me |
| `/settings/account/information/change-email` | `38-b059-email-change` | - | me |
| `/settings/account/deactivate` | `91-a-account-deactivate-delete-inactive` | - | me |
| `/settings/account/delete` | `91-a-account-deactivate-delete-inactive` | - | me |
| `/settings/privacy` | `15-second-run-new-work` | - | me |
| `/settings/privacy/blocked` | `15-second-run-new-work` | - | me |
| `/settings/privacy/direct-messages` | `41-b061-privacy-leaves` | - | me |
| `/settings/privacy/your-posts` | `41-b061-privacy-leaves` | - | me |
| `/settings/privacy/download-data` | `40-b060-data-export` | - | me |
| `/settings/security` | `91-g-security-page` | - | me |
| `/settings/security/two-factor` | `23-user-two-factor` | - | me |
| `/settings/notifications` | `42-b062-notification-filters-muted` | - | me |
| `/settings/notifications/filters` | `42-b062-notification-filters-muted` | - | me |
| `/settings/notifications/push` | `44-b062-push-settings` | - | me |
| `/settings/notifications/email` | `91-n-email-notifications-and-invitation-opt-out` | - | me |
| `/settings/notifications/muted-accounts` | `42-b062-notification-filters-muted` | - | me |
| `/settings/display` | `91-m-display-settings` | - | me |
| `/settings/display/accessibility` | `91-m-display-settings` | - | me |
| `/settings/display/density` | `91-m-display-settings` | - | me |
| `/settings/display/language` | `91-m-display-settings` | - | me |
| `/settings/display/data-usage` | `91-m-display-settings` | - | me |
| `/settings/account/club-representation` | `87-ch-q5-disable-clubs-fan-ui` | - | me |
| `/settings/deactivate` | `91-a-account-deactivate-delete-inactive` | - | me |
| `/settings/delete-account` | `91-a-account-deactivate-delete-inactive` | - | me |
| `/verify-email` | `91-e-verify-first-signup` | yes | me |
| `/invitations/opt-out` | `91-n-email-notifications-and-invitation-opt-out` | yes | - |
| `/terms` | `21-contact-us-page` | yes | me |
| `/privacy` | `21-contact-us-page` | yes | me |
| `/login` | `01-adult-signup` | yes | - |
| `/signup` | `03-age-gate-and-under-13` | yes | - |
| `/forgot-password` | `91-b-deletion-wait-and-guardian-declines` | yes | - |
| `/reset-password` | `91-a-account-deactivate-delete-inactive` | yes | - |
| `/account/inactive` | `91-a-account-deactivate-delete-inactive` | yes | - |
| `/verify-email/prompt` | `06-login-routing` | - | unverified |
| `/create-profile` | `06-login-routing` | - | fresh |
| `/signup/clubs` | `87-ch-q5-disable-clubs-fan-ui` | - | fresh |
| `/continue` | `06-login-routing` | - | fresh |
| `/guardian-consent/withdraw` | `14-fc6-withdrawal-crop-notification` | yes | - |
| `/guardian-consent/reinstate` | `91-b-deletion-wait-and-guardian-declines` | yes | - |
| `/guardian-consent/confirm` | `91-e-verify-first-signup` | yes | - |
| `/guardian-consent/feature` | `91-l-feature-on-home-and-guardian-feature` | yes | - |
| `/guardian-consent/team` | `90-d-under18-guardian` | yes | - |
| `/guardian-consent/tournament` | `89-b-entry-and-players` | yes | - |
| `/guardian-consent/tournament/withdraw` | `89-c-guardian-consent` | yes | - |
| `/two-factor-recovery/confirm` | `91-h-two-factor-recovery` | yes | - |
| `/two-factor-recovery/cancel` | `91-h-two-factor-recovery` | yes | - |
| `/two-factor-recovery/guardian` | `91-h-two-factor-recovery` | yes | - |
| `/email-change/confirm` | `38-b059-email-change` | yes | - |

### Admin (`apps/admin/src/app/routes.tsx`)

| Route | Light | Dark (98-e), as |
|---|---|---|
| `/` (goes to `/dashboard`) | `43-b056-dashboard-latest-posts` | superadmin |
| `/login` | `01-adult-signup` | none |
| `/reset-password` | `91-a-account-deactivate-delete-inactive` | none |
| `/dashboard` | `27-b114-search-everywhere-audit-log` | admin, coordinator, editor, moderator, superadmin |
| `/talents` | `93-a-admin-role-sweep` | superadmin |
| `/talents/:id` | `93-d-talents` | superadmin |
| `/articles` | `27-b114-search-everywhere-audit-log` | moderator, superadmin |
| `/articles/new` | `27-b114-search-everywhere-audit-log` | superadmin |
| `/users` | `04-guardian-decline-x3` | editor, superadmin |
| `/users/invite` | `93-a-admin-role-sweep` | superadmin |
| `/users/invitations` | `93-a-admin-role-sweep` | superadmin |
| `/users/incorrect-details-reports` | `05-report-incorrect-details` | superadmin |
| `/users/dob-correction-requests` | `08-admin-dob-correction-and-username-revoke` | superadmin |
| `/users/:id` | `04-guardian-decline-x3` | superadmin |
| `/users/:id/dob-correction` | `08-admin-dob-correction-and-username-revoke` | superadmin |
| `/moderation` | `20-held-investigations-holds` | superadmin |
| `/moderation/reports/:id` | `20-held-investigations-holds` | superadmin |
| `/moderation/appeals/:id` | `54-b304-record-appeal` | superadmin |
| `/moderation/held-investigations` | `20-held-investigations-holds` | superadmin |
| `/moderation/contact-enquiries` | `22-contact-enquiries-escalate` | superadmin |
| `/moderation/contact-enquiries/:id` | `22-contact-enquiries-escalate` | superadmin |
| `/moderation/media` | `18-fc10-media-upload` | superadmin |
| `/moderation/media/:id` | `34-b037-profile-image-review-admin` | superadmin |
| `/moderation/suspected-illegal` | `65-suspected-illegal-imagery` | superadmin |
| `/moderation/suspected-illegal/:id` | `65-suspected-illegal-imagery` | superadmin |
| `/username-reviews` | `30-b139-username-reviews-admin` | superadmin |
| `/username-reviews/:id` | `30-b139-username-reviews-admin` | superadmin |
| `/categories` | `27-b114-search-everywhere-audit-log` | superadmin |
| `/categories/new` | `93-a-admin-role-sweep` | superadmin |
| `/contest` | `15-second-run-new-work` | superadmin |
| `/contest/history` | `15-second-run-new-work` | superadmin |
| `/contest/cycles/new` | `15-second-run-new-work` | superadmin |
| `/contest/impressions` | `15-second-run-new-work` | superadmin |
| `/contest/cycles/:id` | `15-second-run-new-work` | superadmin |
| `/contest/cycles/:id/edit` | `93-a-admin-role-sweep` | superadmin |
| `/competitions` | `70-r118-competition-admin` | superadmin |
| `/competitions/new` | `70-r118-competition-admin` | superadmin |
| `/competitions/created` | `70-r118-competition-admin` | superadmin |
| `/competitions/:id` | `70-r118-competition-admin` | superadmin |
| `/tournaments` | `89-a-1-admin-list-and-create` | coordinator, superadmin |
| `/tournaments/new` | `89-a-1-admin-list-and-create` | superadmin |
| `/tournaments/age-proofs` | `89-b-entry-and-players` | superadmin |
| `/tournaments/age-proofs/:id` | `89-d-2-age-proof-review-admin` | superadmin |
| `/tournaments/:id` | `89-a-1-admin-list-and-create` | superadmin |
| `/tournaments/:id/entries` | `89-a-2-admin-detail-setup` | superadmin |
| `/tournaments/:id/matches` | `89-e-2-results-standings-progression` | superadmin |
| `/tournaments/:id/matches/new` | `89-e-draw-schedule-matches` | superadmin |
| `/tournaments/:id/matches/:id` | `89-e-2-results-standings-progression` | superadmin |
| `/tournaments/:id/matches/:id/edit` | `89-e-draw-schedule-matches` | superadmin |
| `/tournaments/:id/generate` | `89-e-draw-schedule-matches` | superadmin |
| `/tournaments/:id/schedule` | `89-e-draw-schedule-matches` | superadmin |
| `/tournaments/:id/standings` | `89-e-2-results-standings-progression` | superadmin |
| `/tournaments/:id/progression` | `89-e-2-results-standings-progression` | superadmin |
| `/tournaments/:id/entries/:id/players` | `89-b-entry-and-players` | superadmin |
| `/clubs` | `84-ch-q5-disable-clubs-fan-api` | coordinator, superadmin |
| `/media` | `27-b114-search-everywhere-audit-log` | superadmin |
| `/media/preview/:id` | `93-a-admin-role-sweep` | superadmin |
| `/media/upload` | `68-admin-media-upload` | superadmin |
| `/settings` | `24-b271-admin-two-factor` | superadmin |
| `/settings/roles/new` | `35-b057-admin-add-role` | superadmin |
| `/settings/roles/edit/:id` | `08-admin-dob-correction-and-username-revoke` | superadmin |
| `/settings/roles/delete/:id` | `93-a-admin-role-sweep` | superadmin |
| `/settings/roles/delete` | `93-a-admin-role-sweep` | superadmin |
| `/settings/points-caps` | `93-a-admin-role-sweep` | superadmin |
| `/profile` | `06-login-routing` | superadmin |
| `/search` | `15-second-run-new-work` | superadmin |
| `/activity` | `27-b114-search-everywhere-audit-log` | superadmin |
| `/no-such-page` | `89-g-coordinator-and-role-matrix` | superadmin |

## Noticed along the way (not dark mode, nothing changed)

- The Edit Profile window has no `dialog` role, so assistive technology is not told it is a window.
