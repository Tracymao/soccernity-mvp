import { leagueZoneRules, zoneFor } from './standings-zones.constants';

const league = (name: string | null, country: string | null, id: string | null = null) => ({ id, name, country });

describe('standings zone rules', () => {
  it('matches the first three leagues by normalised name and country', () => {
    expect(leagueZoneRules(league('Premier League', 'England'))).not.toBeNull();
    expect(leagueZoneRules(league('premier league', 'United Kingdom'))).not.toBeNull();
    expect(leagueZoneRules(league('La Liga', 'Spain'))).not.toBeNull();
    expect(leagueZoneRules(league('Primera División', 'Spain'))).not.toBeNull();
    expect(leagueZoneRules(league('Serie A', 'Italy'))).not.toBeNull();
  });

  it('gives no rules to another country, an unlisted league or a league with no country', () => {
    expect(leagueZoneRules(league('Premier League', 'Nigeria'))).toBeNull();
    expect(leagueZoneRules(league('Serie A', 'Brazil'))).toBeNull();
    expect(leagueZoneRules(league('Bundesliga', 'Austria'))).toBeNull();
    expect(leagueZoneRules(league('Ligue 1', 'Ivory Coast'))).toBeNull();
    expect(leagueZoneRules(league('Eredivisie', 'Belgium'))).toBeNull();
    expect(leagueZoneRules(league('Primeira Liga', 'Brazil'))).toBeNull();
    expect(leagueZoneRules(league('Championship', 'England'))).toBeNull();
    expect(leagueZoneRules(league('Premier League', 'Saudi Arabia'))).toBeNull();
    expect(leagueZoneRules(league('Premier League', null))).toBeNull();
    expect(leagueZoneRules(league(null, 'England'))).toBeNull();
  });

  it.each([
    [20, [18, 19, 20]],
    [18, [16, 17, 18]],
  ])('counts from the top and from the bottom of a %i-team table', (size, relegated) => {
    const rules = leagueZoneRules(league('Premier League', 'England'));
    if (!rules) throw new Error('expected rules');
    const zones = Array.from({ length: size }, (_, i) => zoneFor(rules, i + 1, size));
    const placesIn = (zone: string) => zones.flatMap((z, i) => (z === zone ? [i + 1] : []));
    expect(placesIn('champions-league')).toEqual([1, 2, 3, 4]);
    expect(placesIn('europa-league')).toEqual([5]);
    expect(placesIn('relegation')).toEqual(relegated);
    expect(zones.filter(Boolean)).toHaveLength(8);
  });

  it.each([
    ['Bundesliga', 'Germany', [1, 2, 3, 4], [5]],
    ['Ligue 1', 'France', [1, 2, 3, 4], [5]],
    ['Eredivisie', 'Netherlands', [1, 2], [3]],
    ['Primeira Liga', 'Portugal', [1, 2, 3], [4]],
    ['Liga Portugal', 'Portugal', [1, 2, 3], [4]],
  ])('colours the 18-team %s (%s) table', (name, country, championsLeague, europaLeague) => {
    const rules = leagueZoneRules(league(name, country));
    if (!rules) throw new Error('expected rules');
    const zones = Array.from({ length: 18 }, (_, i) => zoneFor(rules, i + 1, 18));
    const placesIn = (zone: string) => zones.flatMap((z, i) => (z === zone ? [i + 1] : []));
    expect(placesIn('champions-league')).toEqual(championsLeague);
    expect(placesIn('europa-league')).toEqual(europaLeague);
    // 16th plays a relegation play-off, so it stays uncoloured.
    expect(placesIn('relegation')).toEqual([17, 18]);
    expect(zones[15]).toBeUndefined();
  });

  it.each([
    ['Bundesliga', 'Germany', 6],
    ['Ligue 1', 'France', 6],
    ['Eredivisie', 'Netherlands', 4],
    ['Primeira Liga', 'Portugal', 5],
  ])('gives no zone in a small or split %s table', (name, country, size) => {
    const rules = leagueZoneRules(league(name, country));
    if (!rules) throw new Error('expected rules');
    for (let position = 1; position <= size; position += 1) {
      expect(zoneFor(rules, position, size)).toBeUndefined();
    }
  });

  it('gives no zone in a table too small for the rules', () => {
    const rules = leagueZoneRules(league('Serie A', 'Italy'));
    if (!rules) throw new Error('expected rules');
    expect(zoneFor(rules, 1, 4)).toBeUndefined();
  });
});
