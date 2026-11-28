# Admin Contest pages: premium design in code (Decision Log #624)

Branch `sprint-6/admin-contest-premium-code`, cut from `origin/main` `270b0d8`. Source: the Figma restyle (#971, `docs/figma-admin-contest-premium-report.md`), file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, read through the Plugin API.

Frames read: `6643:21973`, `6644:22188`, `6644:22559`, `6644:22852`, `6644:23174`, `6644:23391`, `6645:22444`, `6645:22705`, `6645:22922`, `6646:22745`, `6646:23097`, `6646:23419`, `6646:23765`, `6646:24345`, `6838:29547`; `6643:21602` (switch only); `6644:21820` (callouts only).

## Changed

- `apps/admin/src/pages/contest/contest.css` only. No markup, copy, behaviour or test change.
- `contest.css` is imported only by `contestShared.tsx` (grep), and every selector in it starts with `.ct-`.
- **Invalid-field hook:** no new attribute. `.ct-field:has(> .ct-field__error)` uses the error message the page already renders.

## Open: raw statuses show in lower case

The frames show "Active". The API sends `active`, `final` and `completed`, and the pages print the value as it is. With the `lowercase` transform removed (as asked) the pill still reads "active". Showing "Active" needs either a label in `StatusPill` (a copy change) or an uppercase transform, and both were out of scope. Suggested follow-up: map the three values to labels in `StatusPill`.

## Where the frames differ from the brief (frame followed)

- In-page heading (`.ct-title`) is Montserrat 600 20/28. The 24px title is the shared header, which was not touched.
- Card titles (18/24), form section titles (16/24) and week titles (14/20) are Montserrat in the frames; they were Inter.
- Textarea: 90 high, as listed.
- Rows are min 53 in CSS (52 plus the 1px hairline), matching the frames' pitch.

## Also changed to match the frames

- Page title row: title and pills 12 apart, actions pushed to the right.
- The two overview panels no longer stretch to the same height; panel rows are 14/22, 52 plus hairline.
- Form card gap 12 and padding 20; points rows gap 8; week box gap 12; stat cards padding 20.
- "Try again" and "Show N" are 13/20 600 (`font: inherit` was cancelling the weight).
- Bold labels are 600, not the browser's 700. Placeholders are navy 70%. Checkbox 16.
- History table: the CSS had six columns for seven cells; it now has seven.

## Measurements

Headless Chrome on a throwaway harness (not committed): real `foundations.css`, `global.css`, every admin CSS file, Inter and Montserrat; markup copied by hand; colour variables set by hand; 1138px wide. Not a built app.

| Item | Before | After | Figma |
| --- | --- | --- | --- |
| Content width, gap | 1100, 20 | 1098, 20 | 1098, 20 |
| In-page heading | 24 Inter | 20/28 Montserrat | same |
| Page action button (height, radius) | 34, 6 | 40, 8 | 40, 8 |
| Card-head button | 34, 8/16, 13 600 | 32, 5/12, 13 500 | 32, 5/12, 13 500 |
| Card radius, gap | 10, 16 | 12, 12 | 12, 12 |
| Contest card height | 193 | 191 | 191 |
| Pill | 21, lowercase | 24, no transform | 24 |
| Table header | 73-74 (wrapped), uppercase | 40, 12/16 500 | 40, 12/16 500 |
| Rounds row | 60 | 53 | 52 + 1 |
| Rounds columns | 48 482 96 72 150 130 | 48 300 150 180 150 150 | same |
| History columns | 266 232 100 110 130 140 | 186 130 110 180 150 150 56 | same |
| Impressions columns | 272 110 362 90 160 | 200 110 434 90 160 | same |
| Panel head, week 4 final panel | 63, 149 | 64, 148 | 64, 148 |
| Stat card | 82 | 92 | 92 |
| Callout (height, radius, padding) | 48, 10, 14/16 | 44, 6, 12/14 | 44, 6, 12/14 |
| Form card padding, gap | 24, 20 | 20, 12 | 20, 12 |
| Input, select | 41-43, radius 6, no border | 44, 8, 2px clear | 44, 8 |
| Invalid input | no border | 2px alert | 2px alert |
| Textarea | 92 | 90 | 90 |
| Checkbox | 13 | 16 | 16 |

Probes of other admin pages (page title, shared search bar, Users card, callout and heading, Activity table and row, Search intro, row, pill and button, moderation card, button and callout, two-factor banner and button): 16 of 16 identical before and after.

## Looks unused, left in place

No class name from these rules appears in any contest `.tsx` file (text search only, so a class built at run time would be missed): `ct-phase-strip`, `ct-phase-chip` (and `--active`, `--past`, `--future`), `ct-link--muted`, `ct-entry` (and `--dim`, `__thumb`, `__thumb--none`, `__body`, `__text`, `__post-meta`, `__selector`), `ct-entrant` (and `__name`, `__time`), `ct-selector-label`, `ct-chips`, `ct-chip` (and `--selected`), `ct-static-pos`, `ct-radio-option` (and `--on`, `__label`), `ct-week-windows` (and `__row`), `ct-preview` (and `__row`), `ct-confirm` (and `__title`, `__body`), `ct-finalists`, `ct-finalist` (and `__copy`, `__name`, `__placings`), `ct-actions-card` (and `__hint`).

Some of them still hold an uppercase transform, 11px text or radius 10.

## Checks

`npm test` 1034 of 1034, `npm run lint`, `tsc --noEmit` and `npm run build` pass (admin workspace).

## Skipped

- **Shared `AdminSearchBar` and `AdminPageHeader`:** not touched. Space above the content is therefore unchanged.
- **Placement-points inputs:** no alert border. The page has one error for the whole group and does not know which input is wrong.
- **No frame:** past-cycle detail and not-found, loading states, "Saved.", edit load error (`.ct-error` keeps its bordered box), expanded entries, final standings with a winner. These inherit shared values but were not checked against a design.
- **Native select arrow and checkbox drawing:** the browser's own.
- **Real app:** not run against an API; no screenshot of the built pages.

## Open, noted and not fixed

- A completed contest shows "Completed" twice (status pill and calendar pill); today the first reads "completed".
