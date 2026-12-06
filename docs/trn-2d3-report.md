# TRN-2D3: tournament admin gaps, paging and the new icon (web and admin code)

Branch `trn-2d3-tournament-admin-gaps-code`, from `origin/main` `4d38ea55`, cut after TRN-2D1 (PR #1121) and TRN-2D2 (PR #1123) had both merged. Decision Log #760 to #763, register row B-397, Section 316. No backend, schema, route or colour change. The shipped API was followed everywhere; where a frame's wording differs, the API's wins (see "Could not match").

## Frame to file

Frames are TRN-2D2's, section `TOURNAMENT (phase 2)` (`7775:161943`). Ready for dev was never set on them (TRN-2D2 report, section 3); they were treated as complete because that report lists them as finished, and each was checked against a screenshot before building (9a, 9b, 9d, 9h, 11 and the web error and end states were opened).

| Frame | Change | File |
|---|---|---|
| 9a, 9b, 9c, 9d, 9e, 9f, 9g, 9h (`7806:167879`, `7806:168306`, `7806:168686`, `7806:169059`, `7806:169593`, `7806:169935`, `7806:170277`, `7807:168388`) | Areas panel | `apps/admin/src/pages/tournaments/TournamentAreasPanel.tsx` |
| 9a, 10a (`7806:167879`, `7806:170613`), and the read-only line on 9b to 9h | Stages panel | `TournamentStagesPanel.tsx` |
| 9a to 10a | Panels placed on the Detail page | `TournamentDetailPage.tsx` |
| 11 (`7807:168828`) and the four TRN-2B entries frames | Organiser column | `TournamentEntriesPage.tsx`, `OrganiserCell` in `tournamentShared.tsx`, `tournaments.css` |
| (client) | six area and stage calls, the two organiser fields, the status rules | `apps/admin/src/api/tournaments.ts` |
| Web list: more, loading, error, end (`7808:168667` to `7808:169612`, desktop and mobile) | Show more, 24 | `apps/web/src/pages/grassroots/tournaments/TournamentsListPage.tsx` |
| Web area: more, loading, error, end (`7809:169183` to `7809:170235`) | Show more, 50 | `TournamentAreaPage.tsx` |
| (shared) | `useShowMore`, `ShowMore`, page sizes, CSS | `tournamentShared.tsx`, `tournaments.css`, `apps/web/src/api/tournaments.ts` |
| Admin Shell icon (`7772:159733`) | Spec that no two nav icons share bytes; stale comment fixed | `apps/admin/src/layout/navIcons.test.ts`, `adminNav.ts` |

The icon file itself: `nav-tournaments.svg` on `main` already holds the TRN-2D2 export (Carbon decision-tree, 24px viewBox, `currentColor`, the same `<g id>` and `<path id>` structure as the other nav files, md5 different from every other nav icon). The file name did not change, so no import changed. Nothing was re-exported.

## What each control follows

- Areas: every control (add, paste many, rename, reorder, delete) shows while the tournament is Draft or Open, for editor and superadmin only. These are the statuses the API checks (`AREA_ADD_DELETE_STATUSES`, `BEFORE_RUNNING_STATUSES`, both Draft and Open today). Registration closed is not a status in the API (it is Open with a closing time), so it follows Open. This answers item 5 of the TRN-2D2 report.
- Stages: Draft only (`assertStagesOpen`), same roles.
- A moderator sees both lists and no control, and not the "can only be changed" lines either.
- Running, Finished and Cancelled: the tables stay, the controls go, one line says "This tournament is running (finished, cancelled), so nothing here can be changed."

## Could not match, and decisions

1. **Refusal wording.** The brief says to show the API's messages as they come. So the delete refusal reads "This area has entries, so it can’t be deleted" (the frame says "removed"), the duplicate-name text has no full stop, and a paste over the limit shows "A tournament can have at most 200 areas" without the frame's extra "Remove some names and try again." The over-limit paste is sent to the API rather than blocked in the browser, as the frame's enabled "Add 12 names" button shows. The static line at 200 areas ("A tournament can have at most 200 areas.") is the frame's.
2. **Error look.** Errors use the shipped `ct-field__error` (a bar in the alert colour), as the Create form does, not a red "!" icon.
3. **Stage format list.** The frames draw Knockout and Groups then knockout; the API and the Create form also have Round robin. The code keeps all three, so a stage stored as round robin shows correctly.
4. **Add stage** makes a card that is stored only when "Save changes" is pressed (the API needs a name). One new card at a time.
5. **The 200-area list** scrolls inside its card (480px, head kept in view). A code choice; the frame leaves it open.
6. **Show more count.** The frame says "148 teams" at the top of the area list, but the teams route has no total. The count is the tournament page's approved count for the area while more remain (never below the rows shown), then the row count. Decision #762.
7. **Frame row line "3 areas · 12 teams"** on the Tournaments list rows is still not built: the public list carries no counts (unchanged from TRN-2C). The frame's "Ended 21 November" is also not built (the API has a start date only).
8. **Competitions** still imports `nav-contest.svg` as a placeholder in `adminNav.ts` (AdminShell draws bars for it). The new spec reads files, so it is not affected. Left as is.
9. The Build Plan docx was not edited (no #760 to #763 rows).

## Checks

Run: admin `npx vitest run src/pages/tournaments src/layout`, plus `src/noDeveloperNotes.test.ts` and `src/app/routes.test.tsx` (73 and 98 passed); web `npx vitest run src/pages/grassroots/tournaments` (40 passed); `tsc --noEmit` for `apps/admin` and `apps/web`; eslint on the touched files in both apps. Specs cover a 3-area "Area" tournament, a 20-area "County" tournament, and 200 areas and 20 stages for the limits.

Not run: the whole suites, e2e, a production build, a browser or screenshots of the built pages (so no pixel comparison), Dark mode (all colours are existing tokens), anything against a real API.
