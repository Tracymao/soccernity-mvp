# CH-H28: Sports Hub close-out (code)

2026-11-29. Branch `ch-h28-sports-closeout`, from `origin/main` `93d6a50`. Decision Log #641, B-349,
register section 211. No schema change.

## A1. Standings zones

Season checked: 2026/27 domestic season (its finishes lead to the 2027/28 UEFA competitions).

| League | Country | Champions League | Europa League | Relegation | Table size | Source |
|---|---|---|---|---|---|---|
| Bundesliga | Germany | 1-4 | 5 | 17-18 | 18 | [Europe](https://www.bundesliga.com/en/bundesliga/news/how-many-bundesliga-teams-can-qualify-for-europe-19689), [relegation](https://www.bundesliga.com/en/bundesliga/news/how-does-promotion-and-relegation-work-in-the-bundesliga-10645) |
| Ligue 1 | France | 1-4 (4th: third qualifying round) | 5 | 17-18 | 18 | [season page](https://fr.wikipedia.org/wiki/Championnat_de_France_de_football_2026-2027) |
| Eredivisie | Netherlands | 1-2 (2nd: third qualifying round) | 3 (second qualifying round) | 17-18 | 18 | [season page](https://nl.wikipedia.org/wiki/Eredivisie_2026/27_(mannenvoetbal)) |
| Primeira Liga (alias Liga Portugal) | Portugal | 1-3 (3rd: third qualifying round) | 4 (second qualifying round) | 17-18 | 18 | [season page](https://en.wikipedia.org/wiki/2026%E2%80%9327_Primeira_Liga) |

The access list behind the European places was read on the
[2027-28 Champions League page](https://en.wikipedia.org/wiki/2027%E2%80%9328_UEFA_Champions_League).

**Source quality.** Only Germany rests on an official league page (its two articles describe the
format as of spring 2026). For France, the Netherlands and Portugal the official UEFA and league
pages tried did not state the places in readable text, so Wikipedia season pages were used. The
Bundesliga's European places beyond the count of four rest on the usual cup allocation.

Left uncoloured, in all four leagues: 16th (relegation play-off) and every Conference League or
European play-off place (Germany 6th, France 6th, Netherlands 4th to 7th, Portugal 5th).

Judgement for the founder to overturn if wanted: a Champions League or Europa League **qualifying
round** place is coloured as that competition. Cup winners can move European places down a position;
the colours follow league position only.

**The three older leagues were not changed.** Only their 1st to 4th places were re-checked. Their
5th place and bottom three were not. England (and possibly Spain) can gain a 5th Champions League
place through a European Performance Spot, settled only when the European season ends.

### Not added (founder decisions)

The zone types are UEFA Champions League, UEFA Europa League and Relegation only. The exact places
for these were not researched.

| League | Why not | What it would need |
|---|---|---|
| Nigeria Premier Football League | Continental places are CAF, not UEFA | Zones named for the CAF Champions League and CAF Confederation Cup places, plus relegation, from the league's current rules |
| Championship (England) | Promotion, play-off and relegation | New zone types such as "Promotion" (top places) and "Promotion play-off" (the places below), plus relegation |
| Saudi Pro League | Continental places are AFC | Zones named for the AFC club competitions, plus relegation |
| MLS | Conference tables and play-offs, no relegation | A "Play-offs" zone applied per conference table |
| Brasileirao Serie A | Continental places are CONMEBOL | Zones for the Copa Libertadores and Copa Sudamericana places, plus relegation |
| Liga Profesional (Argentina) | CONMEBOL places and a format that does not map to one table | The same CONMEBOL zones, and a decision on which table (and which relegation method) is coloured |

Cups and international tournaments get no zones.

## A2. Provider data

The configured key on the build machine is the placeholder, so no provider call was made. The
OpenAPI document was re-read. The remaining checks are in
[sports-provider-check-runbook.md](sports-provider-check-runbook.md).

| Item | Result | What the document says |
|---|---|---|
| (a) Which substitution name comes on | **Still unconfirmed** | Lists `player`, `assist`, `substituted` with no direction. The code still assumes `player` is on |
| (b) Own goal team | **Still unconfirmed** | Describes the event only. The summary timeline already tries both readings against the score |
| (c) Penalty filing | **Confirmed by the document, not by live data** | `Penalty` is a scored penalty, `Missed Penalty` a miss. Whether a `Goal` row is also sent is unknown |
| (d) `isSubstitute`, `minutesPlayed` | **Confirmed by the document, not by live data** | `isSubstitute` boolean ("started as a substitute"), `minutesPlayed` number. The parser matches |

Nothing was corrected. Two things noticed:

- **Momentum chart gap, not changed:** `momentum.util.ts` weighs and marks only `Goal`, so a scored
  `Penalty` or an `Own Goal` does not appear on the momentum chart. A founder or follow-up decision.
- The document shows box-score `statistics` as a list; live data on 2026-10-03 was a keyed object
  (Decision Log #324). The parser follows the live shape and ignores a list.

Added: one warning per endpoint per API process when an events or box-score row carries a key the
parsers do not know. Key names only, never values.

## A3. Error copy

New text everywhere below: `Couldn't load this right now. Please try again.` (one constant,
`apps/web/src/api/sportsLoadError.ts`).

| File | Before |
|---|---|
| `api/sports.ts` | `Couldn't load that (${status}).` |
| `pages/SportsHubPage.tsx` | `Couldn’t load matches. Please try again shortly.` |
| `pages/SportsHubPage.tsx` | `Couldn't load more matches.` |
| `MatchCentrePage.tsx` | `Couldn't load that.` |
| `MatchCentrePage.tsx` | `Couldn't load this match.` |
| `MatchCentrePage.tsx` | `Couldn't load standings.` |
| `MatchCentrePage.tsx` | `Couldn't load top scorers.` |
| `MatchCentrePage.tsx` (two places) | `Couldn’t load this match’s events.` |
| `MatchCentrePage.tsx` | `Couldn’t load this match’s statistics.` |
| `MatchCentrePage.tsx` | `Couldn’t load player ratings and expected goals.` |
| `MatchCentrePage.tsx` | `Couldn’t load this match’s lineups.` |
| `MatchCentrePage.tsx` | `Couldn’t load match momentum.` |
| `MatchCentrePage.tsx` | `Couldn’t load this head-to-head record.` |
| `MatchCentrePage.tsx` | `Couldn’t load video clips for this match.` |
| `HeadToHeadSections.tsx` | `Couldn’t load older matches.` |

Kept: `Match not found.`, `Couldn't reach the Soccernity server.` (no technical detail), the kickoff
alert save error (not a load error) and the "no league information" messages. The search page's
fixtures panel shows the API client's message, so a failed response there now reads the new text
too; its own fallback is unchanged.

## A4. List stylesheet (`SportsHubPage.css`)

| What | Before | After | Visible? |
|---|---|---|---|
| `.sh-match` radius | `10px`, later overridden by `var(--sn-radius-lg)` | token only | No |
| Crest monogram font | 11px | 12px | Slightly larger letters, only where a crest is missing |
| Hover/press transition on tabs, pills, date buttons, leagues, match rows, stories, Load more | background, border, colour, transform | transform only | Yes: hover colour changes are now instant |

No hex colours and no other off-scale radius (`50%` circles and the `999px` pill are kept).

## Checks run

- Jest, one process: zone rules, Highlightly client and sports service specs, 66 passed.
- Vitest, one worker: the three Match Centre specs, head-to-head, and the two Sports Hub specs, 109 passed.
- `tsc --noEmit` for the API and web; ESLint on the changed TypeScript files. All clean.

## Skipped / left to CI

- Full web, admin and API suites, `npm run build`, e2e.
- No browser check (no screenshots of the zones, the new copy or the stylesheet change).
- No live provider call.
- The league names the zone rules match on have not been checked against live provider data.
