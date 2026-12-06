# TRN-2C: Tournament shell in the web app and Admin Console (code)

Branch `trn-2c-tournament-shell-web-admin`. Register row B-392. Decision Log #739 to #741 (Section 308).
Code only: no backend change, no migration, no new colour, no animation.

## Preconditions

- TRN-2A (`trn-2a-tournament-shell-backend`, Decision Log #731 to #735) and TRN-2B (`trn-2b-tournament-shell-figma`,
  Decision Log #738) are both on `main` (the TRN-2B status-log bullet and register Section 307 are in the tree, and
  `services/api/src/modules/tournaments/` and `admin-tournaments/` are present). This branch was cut from `main` after
  both, and `git fetch origin main` at the end showed `main` had not moved since.
- The frames converted are the ones TRN-2B built in the section `TOURNAMENT (phase 2)` (`7775:161943`). TRN-2B's own
  report and the register row B-391 record them as built (48 web and 24 admin frames, audit of all 74 clean). I opened
  the frames through the Figma tools while converting. I did not find a per-frame "complete" flag in the file other than
  that report; if you expected one, tell me.

## What was built

### Web (`apps/web`), under Grassroots

| Page | File | Frames (desktop / mobile) |
|---|---|---|
| Tournaments list (populated, empty, error) | `pages/grassroots/tournaments/TournamentsListPage.tsx` | `7775:161944` / `7775:162089`; empty `7775:162142` / `7775:162261` |
| Tournament page (open small, open large with no date, registration closed, running, finished, cancelled, many areas with search, no search match) | `TournamentPage.tsx` | `7776:162201`, `7776:162401`, `7776:162716`, `7776:162916`, `7777:162717`, `7777:162917`, `7777:163117`, `7777:163541` and their mobile pairs |
| Area page (public, organiser, empty, closed) | `TournamentAreaPage.tsx` | `7778:163233`, `7778:163445`, `7778:163681`, `7778:163827`, `7778:163997` and mobile pairs |
| Enter your team (form, success, already entered, not open, signed out, no teams) | `EnterTeamPage.tsx` | `7779:163838`, `7779:164060`, `7779:164230`, `7779:164462`, `7779:164622`, `7779:164762` and mobile pairs |
| My entries (populated, withdraw confirmation, empty), inside My teams | `MyEntriesSection.tsx`, mounted by `pages/GrassrootsPage.tsx` | `7780:164592`, `7780:164850`, `7780:165106` and mobile pairs |

Routes in `app/router.tsx`: `grassroots/tournaments`, `.../:id`, `.../:id/areas/:areaId`, `.../:id/enter`. The static
segment outranks `grassroots/:teamId`. The list, tournament and area pages are public; entering and My entries need a
signed-in organiser. A "Tournaments" link sits in the Grassroots page header. API client: `src/api/tournaments.ts`.

### Admin Console (`apps/admin`), a new top-level Tournaments tab

- Nav row `tournaments` / "Tournaments" / `/tournaments` directly after Competitions, for editor, moderator and
  superadmin; icon `src/assets/icons/nav-tournaments.svg` (the carbon trophy, `currentColor`). Routes `/tournaments`,
  `/tournaments/new`, `/tournaments/:id`, `/tournaments/:id/entries`. API client `src/api/tournaments.ts`.
- Pages in `src/pages/tournaments/`:

| Page | File | Frames |
|---|---|---|
| List (populated, empty, error, moderator) | `TournamentListPage.tsx` | `7781:167286`, `7781:167425`, `7781:167568`, `7781:167807` |
| Create (empty, filled, Paste many, validation) | `CreateTournamentPage.tsx`, `TournamentEditors.tsx`, `tournamentForm.ts` | `7785:167800`, `7785:168083`, `7785:168325`, `7785:168635` |
| Detail (blocked, blocked by date, ready, open, closed, cancelled, cancel dialog, large, moderator) | `TournamentDetailPage.tsx` | `7786:168313`, `7786:168537`, `7786:168756`, `7786:168975`, `7786:169199`, `7786:169411`, `7786:169643`, `7786:170022`, `7786:170229` |
| Entries (populated, filtered, reject dialog, empty, empty after filter, error, moderator) | `TournamentEntriesPage.tsx` | `7787:169658`, `7787:169866`, `7787:170188`, `7787:170349`, `7787:170511`, `7787:170674`, `7787:170957` |

- Roles: editor and superadmin act; a moderator views. A control a role cannot use is not rendered. The one control
  drawn disabled is Open on a draft that cannot open yet, with its reasons listed.

## Where the shipped API and the frames differ (the API was followed)

1. **Organiser column on the admin Entries page.** The frames draw an "Organiser" column (name and @username); the
   API returns `organiserPublicName` and `organiserUsername`. The brief says no page may show a person other than the
   signed-in organiser's own name, so the column is not drawn and the two fields are not in the client's types. Team
   name and city identify an entry. Decision Log #739.
2. **Plural of the area label.** The Create frame draws Singular and Plural fields. The API stores only `areaLabel`.
   The form has one field ("Word for one area") and all copy uses the label, lower-cased, with no plural. Decision Log
   #740 (resolves TRN-2B's open item).
3. **Areas and stages after creation.** The API can add, rename, reorder and remove areas and stages on a draft; no
   frame draws it, so the Detail page only changes the start date and the status. Areas and stages are set on Create.
   Decision Log #741.
4. **Status words.** The API's `draft` is shown as "Draft" (TRN-2B left the name of that status open, and it still is). Registration closed is an `open` tournament with `registrationOpen: false`, shown as "Registration closed" as in the frames.
5. **Public list.** The API's public list carries no counts, so the web list shows none; the Tournament page uses the
   per-area approved counts from the detail read.
6. **Start-date validation.** The page says "The start date has passed" using today in the tournament's own timezone;
   the API is the real check and its refusal is shown as it comes.

## Frame items I could not match

- Dark mode: TRN-2B drew light mode only; nothing here was checked or built for dark beyond the existing tokens.
- The web date style: the frames show "14 March 2027"; the pages format the API's calendar day with no zone shift, in
  the same style, but I did not compare it pixel for pixel.
- The Contest and Tournaments nav rows share one trophy glyph, as drawn (TRN-2B open item).
- No frame draws the under-age organiser refusal. The page shows the API's own plain 403 message verbatim.
- I did not do a pixel comparison of any page against its frame. Layout, spacing and the 44px / 12px rules were built
  from the frame values and the existing Grassroots and Contest classes, not measured in a browser.

## What was run

- Web: `vitest run src/pages/grassroots src/pages/GrassrootsPage.test.tsx` (8 files, 109 tests, all pass; the files I
  added are `TournamentPages.test.tsx` and `EnterAndEntries.test.tsx`, which include a 3-area, a 20-area and a 30-area
  tournament and a check that unexpected person fields never reach the page). `tsc --noEmit` in `apps/web`: clean.
  `eslint` on the folders touched: clean.
- Admin: `vitest run src/pages/tournaments src/lib/countries.test.ts src/layout/AdminShell.test.tsx src/app/routes.test.tsx`
  (6 files, all pass; tournament specs cover 3 areas and 20 areas with 2 stages, role gating, blocked Open, cancel
  confirmation, approve, reject with a note, filters, empty and error states, and a response carrying organiser fields
  that must not render). `tsc --noEmit` in `apps/admin`: clean. `eslint` on the files touched: clean.

## What was not run

- The whole web and admin suites, e2e (Playwright) and any backend suite.
- No browser check on a real phone or desktop, no screen reader, no forced-colours pass, no Dark mode.
- Nothing against a running API: every spec mocks the API client. The client shapes were written from
  `services/api/src/modules/tournaments/` and `admin-tournaments/` (DTOs and services) and not exercised end to end.

## Seen in the API that looks wrong or worth a look

- `GET /admin/tournaments/:id/entries` returns the organiser's public name and username (the client ignores them). They are the only person data in the tournament feature, so any later page that shows it needs a
  decision on who may see it.
- The public tournament list has no cursor and no `limit` in the client's reach (`PUBLIC_TOURNAMENTS_MAX` is a server
  constant); a large list would be cut off silently. The list page has no "more" control because the API has no way to
  ask for one.
- Likewise `PUBLIC_AREA_TEAMS_MAX` caps an area's team list with no page token; the count on the Tournament page
  (`approvedTeamCount`) could then be larger than the list on the Area page.
- Open requires a start date strictly after today in the tournament's timezone. A tournament created for today cannot
  be opened, and the only fix is to move the date; the Detail page says so, but it is worth confirming that is intended.
- The 403 for entering is deliberately one message for every refusal. That keeps an under-age or unconsented organiser
  from learning why, but means the page cannot tell them what to fix.

## Records

Status log bullet; register B-392 and Section 7 rows #739 to #741 and Section 308; Decision Log #739 to #741 with a
forward pointer on #738; this report; a "Tournaments" note in `apps/web/src/pages/grassroots/README.md` (new file: no
Grassroots README existed). `CLAUDE.md` is not changed: nothing it describes changed.
