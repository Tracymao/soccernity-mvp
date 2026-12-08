# Club list sources (R131)

Status on 2026-12-08: **no league has been researched, and `clubs.csv` holds the header only.**

The session that built the seed script could reach no league or federation website and no Wikipedia page (the agent
proxy refused every host, and the web search tool returned only news snippets, which use short names such as "Brighton"
rather than the official "Brighton & Hove Albion"). The brief says the list is not written from memory and a league
that cannot be verified from two sources is left out, so every league below is left out. Nothing was guessed.

Each filled league gets: the two source URLs used, the date fetched and the club count. 2026-27 membership (2026 where
the league runs on a calendar year). Fields: `name,league,country`, sorted by country, league, name.

| Country | League | Source 1 | Source 2 | Fetched | Clubs |
| --- | --- | --- | --- | --- | --- |
| England | Premier League, Championship, League One, League Two, National League | not done | not done | - | 0 |
| Scotland | Scottish Premiership, Scottish Championship | not done | not done | - | 0 |
| Spain | La Liga, Segunda Division | not done | not done | - | 0 |
| Italy | Serie A, Serie B | not done | not done | - | 0 |
| Germany | Bundesliga, 2. Bundesliga | not done | not done | - | 0 |
| France | Ligue 1, Ligue 2 | not done | not done | - | 0 |
| Netherlands | Eredivisie | not done | not done | - | 0 |
| Portugal | Primeira Liga | not done | not done | - | 0 |
| Saudi Arabia | Saudi Pro League | not done | not done | - | 0 |
| USA | MLS | not done | not done | - | 0 |
| Brazil | Brasileirao Serie A | not done | not done | - | 0 |
| Argentina | Liga Profesional | not done | not done | - | 0 |
| Nigeria | Nigeria Premier Football League, Nigeria National League | not done | not done | - | 0 |
| Ghana, South Africa, Egypt, Morocco, Algeria, Tunisia, Kenya, Cameroon, Senegal, Cote d'Ivoire, Tanzania, Uganda | each country's top flight (league names as in the brief) | not done | not done | - | 0 |

To fill it: allow the hosts in the session's network settings (a Wikipedia season page for the second source, each
league's or federation's own site for the first), then add the rows to `clubs.csv` and the real URLs, dates and counts
here. `npm run seed:clubs -- --dry-run` checks the file before anything is written.
