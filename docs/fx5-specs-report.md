# FX5: three specs match the product

Branch `fix/fx5-specs`, from `origin/main` at `1621556` (which contains `e7cd5ce1`). Only spec files and this report
changed. No application code changed, and no support file changed.

## 1. Spec 66: set-aside is refused the same way for every id

`e2e/tests/66-suspected-illegal-profile-images.spec.ts`, the test at line 197.

The spec expected 404 when an admin who is not child-safety vetted sends the set-aside request for a minor's picture.
The API answers the coded 403 `child_safety_vetting_required`, by design:

- `services/api/src/modules/suspected-illegal-media/README.md:18-20`: "Vetting: **every route is for a
  child-safety-vetted admin only**, whoever uploaded the file. A non-vetted admin gets the one coded 403
  `child_safety_vetting_required` on the list, the item, the view link, the filing routes and the set-aside action itself
  (checked before the id is even parsed), for a minor's file, an adult's file, a profile picture and an id that does not
  exist alike."
- `suspected-illegal-media.service.ts:137`: `await assertAdminChildSafetyVetted(this.prisma, adminId);` is the first
  line of `setAside`.

The spec now expects the 403 and its code, and checks that nothing changed: no record, and the picture still `pending`.
The item page for that picture is still "Item not found" (the media review queue's own rule), and the spec still checks
it. The test title says so.

## 2. Spec 91-m m13: the switch was measured while the page was still moving

`e2e/tests/91-m-display-settings.spec.ts`.

**The hit area is the 44px the code says, so this is not a product defect.** `SettingToggle.css:35-39` gives the
`::before` `inset: -11px -1px`. It is positioned against the padding box (42 x 22, the 44 x 24 track less its 1px
border), so the result is 44 x 44: 10px above and 10px below the track. The row leaves that room and no later element
sits over it. A press 8px below the track is inside.

**Cause.** The page area arrives with a slide: `usePageArrival.ts:64` adds `.sn-page-arrive`, and `loading.css:171-183`
moves it up from `--sn-distance-sm` (4px) over 200ms. The spec waited only for the heading, so it could read the switch's
box while the page was still low. The press 8px above that box still lands inside the hit area. The press 8px below it
lands more than 10px under the switch's final position once the box was read more than 2px low. That matches the recorded
failure (first press passes, second does not; `docs/qa-prelaunch-q7-report.md`, row `91-m:418`).

**Change.** Wait until no `.sn-page-arrive` element is left, then measure. The press points are unchanged.

The cause is worked out from the code. The failure was not reproduced on demand, and three passing runs alone would not
prove that an occasional failure is gone.

## 3. Spec 93-b: rows were counted before the table had loaded

`e2e/tests/93-b-admin-content-media-dashboard-clubs.spec.ts`, the `Clubs Refresh` tests.

`settled()` (`e2e/support/q6-admin.ts:107`) waits for the page shell only, so `rowsBefore` could be read as 0 before the
list answered (recorded as `Expected: 0, Received: 21`). A local `clubsLoaded()` now waits for a club row or the empty
line ("No clubs yet. Add the first club."). Both Refresh tests that count rows use it. In the first one it replaces a
wait whose failure was ignored (`.catch(() => undefined)`).

`settled()` is unchanged, so the other 93-* files were not dispatched.

Seen and not changed: the 390px Clubs test in the same group also checks the layout straight after `settled()`, so it can
pass before the table is drawn.

## Checks

- `npx tsc -p e2e --noEmit`: passes.
- ESLint: `e2e/` has no ESLint config. The three files were linted with `services/api/eslint.config.mjs` plus the browser
  globals used inside `page.evaluate` (`window`, `document`, `getComputedStyle`, `MutationObserver`): no problems.
  Without those globals the only messages are `no-undef` for browser names in 91-m.

## Playwright runs

Workflow "E2E Playwright (on demand)" on `fix/fx5-specs` at `d2d0b2e`, one run at a time, `spec_filter`:
`66-suspected-illegal-profile-images 91-m-display-settings 93-b-admin-content-media-dashboard-clubs`. Each run holds all
three changed files, so each file ran three times.

| Run | Total: passed / failed / flaky / skipped | 66 | 91-m (m13) | 93-b (failed Refresh) |
|---|---|---|---|---|
| 1: [51513131895](https://github.com/Tracymao/soccernity-mvp/actions/runs/51513131895) | 51 / 0 / 0 / 0 | 5 of 5 | 21 of 21 (passed) | 25 of 25 (passed) |
| 2: [51513896068](https://github.com/Tracymao/soccernity-mvp/actions/runs/51513896068) | 51 / 0 / 0 / 0 | 5 of 5 | 21 of 21 (passed) | 25 of 25 (passed) |
| 3: [51514847257](https://github.com/Tracymao/soccernity-mvp/actions/runs/51514847257) | 51 / 0 / 0 / 0 | 5 of 5 | 21 of 21 (passed) | 25 of 25 (passed) |
