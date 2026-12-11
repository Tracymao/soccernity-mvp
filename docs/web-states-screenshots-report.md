# Web states screenshots, sweep 3 (A19-A)

Branch `sprint-6/web-states-screenshots`. Decision Log #896, register Section 436 (the brief said #894 / 434; `main` already held #894 / 434 and #895 / 435, so the next free numbers were used). Dev only. No product code, style sheet, route, copy, API, migration or dependency was changed. Safeguarding behaviour is untouched; every `[COPY PENDING LEGAL REVIEW]` string is as shipped.

**Counts:** 159 states captured, 303 PNG files, 8 states listed as not captured (reason each). Index: `docs/screens/web-states-sweep-3/INDEX.md` (and `index.json`).

## What differs from the brief

The brief says `pagesSweepAccount.test.ts` and `pagesSweepPublic.test.ts` have a browser setup, a mocked API and skip-by-default behaviour. They do not: they are CSS-text checks (postcss reading style sheets). The earlier sweep screenshots came from throwaway, uncommitted Playwright scripts. So `apps/web/src/pages/pagesSweepStates.test.ts` is a new, committed screenshot runner, not an extension of those files. The earlier sweep files were not edited. The brief's "add one CSS test file" line has no meaning here (no CSS changed), so none was added.

## How to run

It needs the web dev server and a Chromium that Playwright can find. Playwright is not a repo dependency; the test loads it with `createRequire` and skips by default, so `npm test` is unaffected.

```bash
cd apps/web && ./node_modules/.bin/vite --port 5199 --strictPort
```

```bash
cd apps/web && SWEEP_STATES=1 ./node_modules/.bin/vitest run src/pages/pagesSweepStates.test.ts
```

One group: add `-t "profile-own"` (groups: `profile-own`, `profile-other`, `profile-dialogs`, `contest`, `final-week`, `competitions`, `discovery`, `legal-blog`, `a11y-optout-bants`, `admin`). The `admin` group also needs `cd apps/admin && ./node_modules/.bin/vite --port 5198 --strictPort` (`ADMIN_URL` overrides the address, `APP_URL` the web one). Without `SWEEP_STATES=1` all ten tests report skipped (run, 10 skipped).

Every API call is answered by `page.route` (own mocks first, then shell defaults); a call nothing matches is answered 404 and printed as `UNMOCKED API CALLS`. The final full run printed none. Reduced motion is on for every shot except the Accessibility ones, where the device setting must stay off or the page shows "locked". Fixtures live only inside the test file (contest ones reuse `contest/contestFixtures.ts`). Fixture images are one generated striped brand-tint PNG.

## Values set

None. There is no product code and no Figma work in this pull request.

## States

The full list, with file names, route or how it was reached, fixture and notes, is the table in `INDEX.md`. Groups and counts of rows in the index: profile own 17; profile other 21; profile dialogs (create profile, edit profile, cover crop, username review, muted accounts) about 31; Contest 21 (between weeks, entries so far, forfeit pop-ups, final upload and live, completed, upcoming, loading, error); Final week 5; Competitions 20 (list, detail, vote, predict, enter); notifications, clubs, club fan page, club pickers, Search, Trending about 35; Terms, Privacy, Blog, article, removed notices 10; Accessibility, opt-out, Bants, narrow Community 12; Admin 8. Widths are 1280 and 390 for web states. Exceptions: link hover and focus (1280 only), Accessibility (1280 only), `community-narrow-820` (820 only), Admin (1280 only; admin is a desktop console).

**820:** only `community-narrow-820` exists. The earlier sweeps' own 820 files were not matched state by state, so no other 820 shots were added. No tablet frames are drawn (founder decision), so nothing is compared at 820.

## Not captured (never faked)

| State | Reason |
| --- | --- |
| `club-picker-profile-picker` | route does not exist: the club picker is mounted only at `/signup/clubs` |
| `contest-rules-modal`, `contest-voting` | not retaken: the earlier sweep already has both at 1280 and 390 in `docs/screens/web-pages-sweep-account/` |
| `contest-showcase-sets`, `promo-contest-carousel-banner` | not built: no such component or route in `apps/web` (grep for `showcase` and `Promo`) |
| `muted-accounts-empty` | not built: the page is three switches, there is no list of people |
| `profile-picture-crop` | not built: the avatar has no crop step |
| `username-review-reinstated` | not reachable: the server declares `reinstated` but cannot return it |

Nothing in the brief needed a real upload that could not be mocked; the Admin Images states use a one-pixel PNG sent through the mocked upload endpoint.

## Contrast numbers

Not computed. This round measured no colours; the Accessibility "increase contrast" shot shows the shipped behaviour only.

## Code only (the code ships these; the Figma frames never drew them)

- `profile-other-posts-populated` and the other `profile-other-*` post states: posts by another person carry Follow and Report on every post card (the ledger frames drew "Post options").
- `profile-other-not-found-blocked-by-owner`: renders the generic 404 page, not a profile-specific one.
- `blog-empty-signed-in`: the hero only; the code has no empty-state line.
- `notifications-*`, `club-fan-page*`, `competition-*`, `final-entry-*`, `bants-room`, `bants-post-page`: shipped states with no matching Figma frame were not looked up this round; they are listed so the Figma owner can check. The Bants "no rail" frames were matched by my reading to the Bants post page and the room page; that match is not confirmed against Figma.
- `create-profile-illustration-pane`: the right half of the Create profile page at 1280.
- Admin Images and Deactivate states: `admin-*`.

## Not checked

A real phone; Firefox; Safari; a screen reader; keyboard-only use (only focus-ring states were shot, with Tab); forced-colours mode; real API responses (everything is mocked, so field names are as the code expects them, not as a live server answers); real data volumes (fixtures hold one to six items). The device `prefers-reduced-motion` was off for the Accessibility shots on purpose. Colours were not measured. Dark mode was not shot.

## Noted but left out

- The earlier uncommitted harnesses' shots in other `docs/screens/` folders were not retaken or deleted.
- The Contest rules and voting shots exist only in the older folder.
- `pagesSweepAccount.test.ts` and `pagesSweepPublic.test.ts` still describe themselves in the brief as browser tests; the brief's wording could be corrected.
- Playwright could become a dev dependency so the runner works on a fresh machine; not done (no dependency changes allowed).

## What I looked at

Honest counts: 303 PNG files taken. **10 opened at full size**, one of them a crop: `profile-own-posts-populated-after-1280` (profile own), a crop of `create-profile-flagged-after-1280` (profile dialogs), `profile-other-minor-posts-populated-after-390` (profile other), `contest-between-weeks-winners-after-1280` (Contest), `final-week-carousel-after-390` (Final week), `competition-detail-open-can-enter-after-390` (Competitions), `notifications-feed-after-1280` (discovery), `article-signed-in-after-1280` (Terms, Privacy, Blog), `settings-accessibility-increase-contrast-on-after-1280` (Accessibility, opt-out, Bants), `admin-deactivate-blocked-own-after-1280` (Admin). Every group has at least one. The other 293 files were **not opened at full size**; I looked at them only on contact sheets (about 4 to 12 shots per sheet, shrunk), from the run before the last full run. The last full run was re-looked at only through three sheets and the full-size shots above. The brief asked for every shot to be opened; that was not done. Things I saw on a contact sheet are described as "seen on a contact sheet", not verified.

## Checks run

- `tsc --noEmit` in `apps/web`: clean.
- `eslint src/pages/pagesSweepStates.test.ts`: clean.
- `vitest run src/pages/pagesSweepStates.test.ts` without the switch: 10 skipped.
- With `SWEEP_STATES=1`: 10 of 10 passed, 439 seconds, no unmocked calls.
- No full suite, API test, build or e2e was run. The Vite servers I started (web and admin) and the Chromium were stopped by process id at the end.
