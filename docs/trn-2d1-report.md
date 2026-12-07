# TRN-2D1: paging for the two public tournament lists (API only)

Branch `trn-2d1-tournament-public-paging`, commit `59fc5a4`, merged as pull request #1121. Decision Log **#744**, register row **B-395**, Section **311**. API only: no schema change, no migration, no web or admin change.

**How this file came to exist.** TRN-2D1 was built without a report file of its own; its account lived only in the register and the status log. The TRN-4G review (`docs/trn-4g-qa-report.md`, finding 6) found the gap. This file was written afterwards by the TRN-4G follow-up from those two records, the commit `59fc5a4` and a fresh run of its specs. It is not the original builder's own account, and nothing in it is new behaviour.

## What it does

| Route | Change |
|---|---|
| `GET /public/tournaments` | takes `limit` and `cursor`; answers `nextCursor` (null on the last page) |
| `GET /public/tournaments/:id/areas/:areaId/teams` | the same |

- **Order (keyset).** Tournaments newest first (`createdAt`, then `id`). Teams by team name, then entry id.
- **No `limit`.** A page is as long as the server cap was before, so a client that sends nothing sees what it saw before. The web app started sending `limit` in TRN-2D3 (#762, B-397).
- **A `limit` above the cap** is clamped, not refused. A bad `limit`, or a cursor that is not valid, is a 400 (the cursor message is "Invalid pagination cursor").
- **A cursor holds only a position.** One taken under another filter or area only moves the start point; it cannot bring back a row the new request would not show.
- **Filters** (country, status) hold across pages. A draft or cancelled tournament is in no page.
- **No person field** is added, and no other route, response field or the schema is touched. The area teams route gained a query DTO, so an unknown query field on it is now a 400.

Files: `public-tournaments.service.ts`, `public-tournaments.controller.ts`, `dto/public-tournaments-query.dto.ts`, `tournament.cursor.ts` (new), the module README, and the two public specs.

## What was checked

- At the time (from the register): the two public tournament specs and `tsc` for `services/api`; the whole suite, e2e and a real Postgres were not run.
- Today, on `main` at `72d3ccd` (TRN-4G follow-up): `public-tournaments.service.spec.ts` and `public-tournaments.controller.http.spec.ts` pass (50 tests); the whole API unit suite (423 suites, 9,136 tests) and the whole e2e suite on real Postgres (114 files, 1,828 tests) passed in the TRN-4G review; and the TRN-4G live walk-through read both lists over HTTP and in the browser.

## Open items at the time, and where they stand

- The web app sent no `limit` or `cursor`. Closed by TRN-2D3 (#762, B-397, Section 316).
- The Build Plan Word file had no #744 row. Closed by TRN-4E (#808), which added #744 to #807.
