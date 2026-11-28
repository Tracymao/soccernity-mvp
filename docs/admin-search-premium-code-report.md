# Admin Search page: premium design in code (Decision Log #621)

Branch `admin-search-premium-code`, cut from `origin/main` `3c3696c`. Source: the Figma restyle (#968), file `weZWWqggy9j13eX8bhFgs6`, page `0:1`, read per frame (`6927:35930`, `6927:36374`, `6927:36526`, `6928:36566`, `6928:36772`, `6928:37148`, `6928:37372`, `6928:37497`; content box also checked on `6927:36077`, `6927:36225`, `6927:36648`, `6928:37621`, `6947:41433`, `6947:41607`).

## Changed

- `search.css`: values only.
- `SearchPage.tsx`: one class, `se-btn--retry`, on "Try again" (its size differs from the row buttons). No test changed.
- Scope: every `se-*` class is used only by the Search page, so no extra wrapper class was added. No shared rule was edited.

## Measurements

Headless Chrome on a throwaway harness (not committed): real `foundations.css`, `global.css`, every admin CSS file, Inter and Montserrat 600; markup copied by hand; colour variables set by hand; 1138px wide. Not a built app.

| Item | Before | After | Figma |
| --- | --- | --- | --- |
| Content width, gap | 1100, 24 | 1098, 20 | 1098, 20 |
| Intro card height, radius, padding | 70, 10, 14/20 | 98, 12, 20 | 98, 12, 20 |
| Intro title, body | 16/24, 12/16 | 18/24, 14/22 | 18/24, 14/22 |
| Summary count line | 13, normal | 13/20 | 13/20 |
| Group title | 16/24 | 18/24 | 18/24 |
| Table radius | 10 | 12 | 12 |
| Table header | 43, uppercase | 40, sentence case, 12/16 500 | 40, 12/16 500 |
| Row (with 1px hairline) | 55, 13px | 53, 14/22 | 53, 14/22 |
| Pill height | 20.4 (outline 22.4) | 24 | 24 |
| Row button | 34, radius 6, 600 | 32, radius 8, 5/12, 13/20 500 | same |
| Try again | 34, 13 600 | 40, radius 8, 14/22 500, 104.3 wide | 40, 8, 14/22 500, 105 wide |
| Banner | 66, radius 10, 14/16 | 68, radius 6, 12/14 | 68, 6, 12/14 |
| Banner fill | grey (neutral) | green tint 12% | green tint 12% |
| Banner title, body | 14/20, 13 normal, gap 2 | 13/20, 13/20, gap 4 | 13/20, 13/20, gap 4 |
| More matches line (height, padding) | 45, 14/20 | unchanged | 45, 14/20 |

Probes of other admin pages (page title, shared search bar, Users card, title, pill and button, Activity table, header and row, moderation card, title and button, two-factor banner): 14 of 14 identical before and after.

## Where the frames differ from the brief (frame followed)

- "Try again" is 14/22 Medium; the brief's "13 Medium" applies to the row buttons.
- Rows are "min 52" in CSS and measure 53 with the hairline.

## Checks

`npm test` 1034 of 1034, `npm run lint`, `tsc --noEmit` and `npm run build` pass (admin workspace).

## Skipped

- **Shared search bar** (`AdminSearchBar.css` and `.tsx`): not touched, per the founder decision of 2026-11-28. The Figma frames are to be put back to the white, bordered bar.
- **Spinner:** the code already replaces the search icon while submitting. No change.
- **Page title:** already Montserrat 600 24px in the shared page header. Not changed.
- **Space above the content:** the frames start content at y258. The code keeps the shared header's 32px bottom margin and the helper wraps at 740px, so content starts lower. Not changed (shared header; helper wrap is out of bounds).
- **Column widths:** already match the frames.
- Frame `6937:38451` (column reference): copy only, nothing to style.

## Open, noted and not fixed

- Media review's fixed columns leave the Review button short of the table's right edge (as drawn).
- Frame 9 shows 6 sample rows against a "20+" pill (sample data).
