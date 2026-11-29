// Standings colour bands (CH-H21, founder choice 2026-11-28; more leagues in CH-H28, 2026-11-29).
//
// The data provider sends no zone information (re-checked 2026-11-29: a standings row has team, total,
// home, away, points and position only), so the rules live HERE, in code. A league with no rule gets
// no colours and no legend.
//
// SEASON-DEPENDENT: each rule says which season it was checked for. The places that count are the ones
// the CURRENT domestic season leads to (2026/27 finishes decide the 2027/28 UEFA competitions). Check
// them again every season.
//
// - A Champions League or Europa League QUALIFYING ROUND place counts as that competition's place.
// - Relegation play-off places and Conference League places are not one of the three zones, so they
//   stay uncoloured.
// - Cup winners and European Performance Spots can move the European places late in a season; the
//   rules show the allocation by league position alone.
//
// Matching is on normalised name plus country, as in league-priority.constants.ts. `ids` pins exact
// Highlightly league ids and wins over name matching. None of the names has been checked against live
// Highlightly data.
import { LeagueRef, normalizeCountry, normalizeLeagueText } from './league-priority.constants';

export type StandingsZone = 'champions-league' | 'europa-league' | 'relegation';

export const STANDINGS_ZONE_LABELS: Record<StandingsZone, string> = {
  'champions-league': 'UEFA Champions League',
  'europa-league': 'UEFA Europa League',
  relegation: 'Relegation',
};

// A position range, inclusive, counted from the top (1 = first) or from the bottom (1 = last).
export interface ZoneRule {
  zone: StandingsZone;
  count: 'top' | 'bottom';
  from: number;
  to: number;
}

export interface LeagueZones {
  name: string;
  aliases?: string[];
  country: string;
  ids?: string[];
  rules: readonly ZoneRule[];
}

// England, Spain, Italy: founder-confirmed convention (CH-H21). Season 2026/27: the 1st to 4th
// Champions League places match the access list (associations 1 to 4 have four teams), source
// https://en.wikipedia.org/wiki/2027%E2%80%9328_UEFA_Champions_League . The 5th place and the bottom
// three were NOT re-checked in CH-H28, and a European Performance Spot (a 5th Champions League place)
// is only settled at the end of the season.
const BIG_LEAGUE_RULES: readonly ZoneRule[] = [
  { zone: 'champions-league', count: 'top', from: 1, to: 4 },
  { zone: 'europa-league', count: 'top', from: 5, to: 5 },
  { zone: 'relegation', count: 'bottom', from: 1, to: 3 },
];

function topDivisionRules(championsLeagueTo: number, relegated: number): readonly ZoneRule[] {
  return [
    { zone: 'champions-league', count: 'top', from: 1, to: championsLeagueTo },
    { zone: 'europa-league', count: 'top', from: championsLeagueTo + 1, to: championsLeagueTo + 1 },
    { zone: 'relegation', count: 'bottom', from: 1, to: relegated },
  ];
}

export const STANDINGS_ZONES: readonly LeagueZones[] = [
  { name: 'Premier League', country: 'England', rules: BIG_LEAGUE_RULES },
  { name: 'La Liga', aliases: ['Primera Division'], country: 'Spain', rules: BIG_LEAGUE_RULES },
  { name: 'Serie A', country: 'Italy', rules: BIG_LEAGUE_RULES },
  // Season 2026/27, 18 teams: 1-4 Champions League, 5 Europa League, 17-18 down (16th plays off).
  // https://www.bundesliga.com/en/bundesliga/news/how-many-bundesliga-teams-can-qualify-for-europe-19689
  // https://www.bundesliga.com/en/bundesliga/news/how-does-promotion-and-relegation-work-in-the-bundesliga-10645
  { name: 'Bundesliga', country: 'Germany', rules: topDivisionRules(4, 2) },
  // Season 2026/27, 18 teams: 1-3 Champions League and 4 its third qualifying round, 5 Europa League,
  // 17-18 down (16th plays off).
  // https://fr.wikipedia.org/wiki/Championnat_de_France_de_football_2026-2027
  { name: 'Ligue 1', country: 'France', rules: topDivisionRules(4, 2) },
  // Season 2026/27, 18 teams: 1 Champions League and 2 its third qualifying round, 3 Europa League
  // (second qualifying round), 17-18 down (16th plays off).
  // https://nl.wikipedia.org/wiki/Eredivisie_2026/27_(mannenvoetbal)
  { name: 'Eredivisie', country: 'Netherlands', rules: topDivisionRules(2, 2) },
  // Season 2026/27, 18 teams: 1-2 Champions League and 3 its third qualifying round, 4 Europa League
  // (second qualifying round), 17-18 down (16th plays off).
  // https://en.wikipedia.org/wiki/2026%E2%80%9327_Primeira_Liga
  { name: 'Primeira Liga', aliases: ['Liga Portugal'], country: 'Portugal', rules: topDivisionRules(3, 2) },
  // NOT ADDED (founder decisions, see docs/sports-closeout-code-report.md): leagues whose places are
  // not UEFA places or do not fit the three zone types.
];

export function leagueZoneRules(league: LeagueRef): readonly ZoneRule[] | null {
  const byId = league.id ? STANDINGS_ZONES.find((l) => l.ids?.includes(league.id as string)) : undefined;
  if (byId) return byId.rules;
  const name = normalizeLeagueText(league.name);
  const country = normalizeCountry(league.country);
  if (!name || !country) return null;
  const match = STANDINGS_ZONES.find(
    (l) => [l.name, ...(l.aliases ?? [])].some((n) => normalizeLeagueText(n) === name) && normalizeCountry(l.country) === country,
  );
  return match?.rules ?? null;
}

// The zone of one position in a table of `size` teams, or undefined. A table too small for the rules to
// stay apart (a split or partial group) gets no zones at all.
export function zoneFor(rules: readonly ZoneRule[], position: number, size: number): StandingsZone | undefined {
  const reach = (count: ZoneRule['count']) => Math.max(0, ...rules.filter((r) => r.count === count).map((r) => r.to));
  if (size < reach('top') + reach('bottom')) return undefined;
  return rules.find((r) => {
    const place = r.count === 'top' ? position : size - position + 1;
    return place >= r.from && place <= r.to;
  })?.zone;
}
