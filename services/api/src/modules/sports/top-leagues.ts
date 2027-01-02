import { leagueRank, NIGERIA_LEAGUE_RANK } from './league-priority.constants';
import { TOP_LEAGUES_MAX } from './sports.constants';

// One stored match that is on now, with its league as the league list would describe it.
export interface MatchOn {
  id: string;
  name: string | null;
  country: string | null;
  date: string; // the match's own UTC kickoff date
}

export interface TopLeague {
  id: string;
  rank: number;
  dates: string[];
}

// Ranked leagues only, best rank first, at most TOP_LEAGUES_MAX. Nigeria's league, when it has a match on, always has
// one of the places. A league has two dates when matches either side of UTC midnight are on at once.
export function selectTopLeagues(matches: MatchOn[]): TopLeague[] {
  const leagues = new Map<string, TopLeague>();
  for (const match of matches) {
    const rank = leagueRank(match);
    if (rank === null) continue;
    const league = leagues.get(match.id) ?? { id: match.id, rank, dates: [] };
    if (!league.dates.includes(match.date)) league.dates.push(match.date);
    leagues.set(match.id, league);
  }

  const ranked = [...leagues.values()].sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id));
  const top = ranked.slice(0, TOP_LEAGUES_MAX);
  const nigeria = ranked.find((l) => l.rank === NIGERIA_LEAGUE_RANK);
  if (nigeria && !top.includes(nigeria)) top[top.length - 1] = nigeria;
  return top;
}
