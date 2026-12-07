import { TournamentWorld } from '../tournaments/test-support/in-memory-tournament-db';
import { buildLeague, confirm, matchesOf } from '../tournaments/test-support/fixtures-world';
import { TournamentStandingsService } from '../tournaments/tournament-standings.service';
import { AdminTournamentFixturesService } from './admin-tournament-fixtures.service';

// TRN-4B. The fixtures routes' service against an in-memory database. Two tournaments of different shape are used throughout (one
// area of a few teams, and three areas of different sizes), and every count asserted is computed from the teams the spec made.

function setup() {
  const world = new TournamentWorld();
  world.addAdmin('admin-1');
  const prisma = world.prisma();
  const service = new AdminTournamentFixturesService(prisma, new TournamentStandingsService(prisma));
  return { world, service };
}
const errorOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return { status: e.getStatus?.(), body: e.getResponse?.() };
  }
  throw new Error('expected a refusal');
};
const pairs = (n: number) => (n * (n - 1)) / 2;

describe('generate: round robin', () => {
  it('a preview returns the fixtures and the seed, and writes nothing (not even an audit row)', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 5]] });
    const out: any = await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: true });
    expect(out.preview).toBe(true);
    expect(out.matches).toHaveLength(pairs(5));
    expect(out.seed).toEqual(expect.any(String));
    expect(world.tournamentMatches).toHaveLength(0);
    expect(world.logs).toHaveLength(0);
  });

  it('writes unpublished, scheduled matches with no times, numbered within the stage, and one audit row naming no team', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]] });
    const out: any = await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const rows = matchesOf(world, l.stageId, l.areaIds[0]);
    expect(rows).toHaveLength(pairs(4));
    expect(rows.every((m) => m.status === 'scheduled' && m.publishedAt === null && !m.scheduledAt)).toBe(true);
    expect(new Set(rows.map((m) => m.matchNumber)).size).toBe(rows.length);
    expect(world.logs).toHaveLength(1);
    expect(world.logs[0]).toMatchObject({ action: 'tournament.fixtures_generated', targetType: 'tournament', targetId: l.tournamentId });
    expect(world.logs[0].notes).toContain(`seed=${out.seed}`);
    expect(world.logs[0].notes).toContain(`stage=${l.stageId}`);
    expect(world.logs[0].notes).not.toMatch(/Team/); // ids, counts and the seed only
  });

  it('the same seed gives the same draw; a different seed can give another', async () => {
    const draw = async (seed: string) => {
      const { world, service } = setup();
      const l = buildLeague(world, { areas: [['North', 8]], stage: { format: 'knockout' } });
      const out: any = await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: true, seed });
      return out.matches.map((m: any) => `${m.home.teamName}|${m.away.teamName}`);
    };
    expect(await draw('lots-1')).toEqual(await draw('lots-1'));
    const others = await Promise.all(['lots-2', 'lots-3', 'lots-4'].map(draw));
    expect(others.some((o) => JSON.stringify(o) !== JSON.stringify(others[0]))).toBe(true);
  });

  it('by_entry_order seeds by approval order and reports no seed', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]], stage: { format: 'knockout', seedingMode: 'by_entry_order' } });
    const out: any = await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: true });
    expect(out.seed).toBeNull();
    // seed 1 meets the last seed in the first round, whatever the field size
    const first = out.matches.find((m: any) => m.round === 1 && [m.home.teamName, m.away.teamName].includes('North Team 1'));
    expect([first.home.teamName, first.away.teamName].sort()).toEqual(['North Team 1', 'North Team 4']);
  });
});

describe('generate: refusals and replace', () => {
  it('a second call without replace is refused and changes nothing', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]] });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const before = world.tournamentMatches.map((m) => m.id);
    const e = await errorOf(service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] }));
    expect(e).toMatchObject({ status: 409, body: { code: 'fixtures_exist', matches: pairs(4) } });
    expect(world.tournamentMatches.map((m) => m.id)).toEqual(before);
    expect(world.logs).toHaveLength(1);
  });

  it('replace makes them again when nothing has a result, a team sheet or a dispute', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]] });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const out: any = await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], replace: true });
    expect(out.replaced).toBe(pairs(4));
    expect(matchesOf(world, l.stageId, l.areaIds[0])).toHaveLength(pairs(4));
    expect(world.logs.map((x) => x.action)).toEqual(['tournament.fixtures_generated', 'tournament.fixtures_generated']);
    expect(world.logs[1].notes).toContain('replace=true');
  });

  it.each([
    ['a result', (w: TournamentWorld, id: string) => confirm(w, id, 1, 0)],
    ['a dispute', (w: TournamentWorld, id: string) => Object.assign(w.tournamentMatches.find((m) => m.id === id) as object, { status: 'disputed', disputedAt: new Date() })],
    ['a team sheet', (w: TournamentWorld, id: string) => w.matchPlayers.push({ id: 'mp-1', matchId: id, entryId: 'x', tournamentPlayerId: 'p' })],
  ])('replace is refused when a match has %s, naming how many block it, and deletes nothing', async (_name, mark) => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]] });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    mark(world, world.tournamentMatches[0].id);
    const e = await errorOf(service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], replace: true }));
    expect(e).toMatchObject({ status: 409, body: { code: 'fixtures_replace_blocked', blocking: 1 } });
    expect(world.tournamentMatches).toHaveLength(pairs(4));
  });

  it('fewer than two eligible teams is a plain 409 that says how many there are', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 1]] });
    const e = await errorOf(service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] }));
    expect(e).toMatchObject({ status: 409, body: { code: 'fixtures_too_few_entries', entries: 1 } });
    expect(world.tournamentMatches).toHaveLength(0);
  });

  it('only approved entries take part (submitted, rejected and withdrawn teams are left out)', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 3]] });
    ['submitted', 'rejected', 'withdrawn'].forEach((status, i) => {
      const teamId = world.addTeam(`extra-${i}`, null);
      world.addEntry(l.tournamentId, teamId, l.areaIds[0], status);
    });
    const out: any = await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: true });
    expect(out.summary.entries).toBe(3);
  });

  it('a per-area stage needs an area, and an area of another tournament is refused', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]] });
    const other = buildLeague(world, { id: 'trn-2', areas: [['Elsewhere', 4]] });
    expect(await errorOf(service.generate('admin-1', l.tournamentId, l.stageId, {}))).toMatchObject({ status: 400, body: { code: 'stage_area_required' } });
    expect(await errorOf(service.generate('admin-1', l.tournamentId, l.stageId, { areaId: other.areaIds[0] }))).toMatchObject({ status: 400, body: { code: 'stage_area_invalid' } });
  });

  it.each(['draft', 'finished', 'cancelled'])('a %s tournament takes no fixtures', async (status) => {
    const { world, service } = setup();
    const l = buildLeague(world, { status, areas: [['North', 4]] });
    const e = await errorOf(service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] }));
    expect(e).toMatchObject({ status: 409, body: { code: 'tournament_matches_closed' } });
  });

  it('unknown stage and unknown tournament are 404', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]] });
    expect(await errorOf(service.generate('admin-1', l.tournamentId, 'nope', { areaId: l.areaIds[0] }))).toMatchObject({ status: 404 });
    expect(await errorOf(service.generate('admin-1', 'nope', l.stageId, { areaId: l.areaIds[0] }))).toMatchObject({ status: 404 });
  });
});

describe('generate: knockout, groups, manual', () => {
  it('a knockout of an awkward size has byes, waiting slots and mustHaveWinner on every match', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 11]], stage: { format: 'knockout' } });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const rows = matchesOf(world, l.stageId, l.areaIds[0]);
    expect(rows.every((m) => m.mustHaveWinner === true && m.tieNumber !== null)).toBe(true);
    expect(rows.some((m) => m.homeSlot || m.awaySlot)).toBe(true);
    expect(rows.find((m) => m.roundLabel === 'Final')).toBeDefined();
  });

  it('groups then knockout: the group matches, then a knockout whose sides are "Group A, 1st"-style slots', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 8]], stage: { format: 'groups_knockout', groupCount: 2, qualifiersPerGroup: 2 } });
    const out: any = await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(out.summary.groups).toEqual([4, 4]);
    const rows = matchesOf(world, l.stageId, l.areaIds[0]);
    expect(rows.filter((m) => m.groupLabel).length).toBe(2 * pairs(4));
    const slots = rows.flatMap((m) => [m.homeSlot, m.awaySlot]).filter(Boolean);
    expect(slots).toEqual(expect.arrayContaining(['Group A, 1st', 'Group B, 2nd']));
  });

  it('refuses plainly when the settings cannot work (more qualifiers than a group has)', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 6]], stage: { format: 'groups_knockout', groupCount: 3, qualifiersPerGroup: 3 } });
    const e = await errorOf(service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] }));
    expect(e).toMatchObject({ status: 409, body: { code: 'fixtures_qualifiers_too_many' } });
    expect(world.tournamentMatches).toHaveLength(0);
  });

  it('manual seeding uses the pairings it is given and validates them', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]], stage: { format: 'knockout', seedingMode: 'manual' } });
    const [a, b, c, d] = l.entries[0];
    const ok: any = await service.generate('admin-1', l.tournamentId, l.stageId, {
      areaId: l.areaIds[0],
      pairings: [{ homeEntryId: a, awayEntryId: d }, { homeEntryId: c, awayEntryId: b }],
    });
    const first = ok.matches.filter((m: any) => m.round === 1).map((m: any) => `${m.home.entryId}|${m.away.entryId}`);
    expect(first).toEqual([`${a}|${d}`, `${c}|${b}`]);
    const bad = await errorOf(service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], replace: true, pairings: [{ homeEntryId: a, awayEntryId: a }, { homeEntryId: c, awayEntryId: b }] }));
    expect(bad).toMatchObject({ status: 400, body: { code: 'fixtures_manual_invalid' } });
  });
});

describe('generate: an overall stage reads what the stage before it passed on', () => {
  it('refuses until progression has been applied, then uses the advanced teams best place first', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4], ['South', 3]] });
    const final = world.addStage(l.tournamentId, 'Final round', 1, { scope: 'overall', format: 'round_robin' });
    expect(await errorOf(service.generate('admin-1', l.tournamentId, final, {}))).toMatchObject({ status: 409, body: { code: 'stage_previous_not_applied' } });

    const [n, s] = l.entries;
    world.stageAdvances.push(
      { id: 'a1', stageId: l.stageId, areaId: l.areaIds[1], entryId: s[0], fromPosition: 2, groupLabel: null, createdAt: new Date(1) },
      { id: 'a2', stageId: l.stageId, areaId: l.areaIds[0], entryId: n[0], fromPosition: 1, groupLabel: null, createdAt: new Date(2) },
      { id: 'a3', stageId: l.stageId, areaId: l.areaIds[0], entryId: n[1], fromPosition: 2, groupLabel: null, createdAt: new Date(3) },
    );
    const out: any = await service.generate('admin-1', l.tournamentId, final, { preview: true });
    expect(out.areaId).toBeNull();
    expect(out.summary.entries).toBe(3);
    expect(await errorOf(service.generate('admin-1', l.tournamentId, final, { areaId: l.areaIds[0] }))).toMatchObject({ status: 400, body: { code: 'stage_area_not_allowed' } });
  });

  it('the first stage, when it is overall, takes every approved entry of the tournament', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 3], ['South', 2]], stage: { scope: 'overall' } });
    const out: any = await service.generate('admin-1', l.tournamentId, l.stageId, { preview: true });
    expect(out.summary.entries).toBe(5);
  });
});

describe('generate-all', () => {
  it('makes every area that can be made, and reports the ones that cannot', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4], ['South', 1], ['East', 3]] });
    const out: any = await service.generateAll('admin-1', l.tournamentId, l.stageId, {});
    expect(out.areas.map((a: any) => [a.areaName, a.ok, a.code ?? null])).toEqual([
      ['North', true, null],
      ['South', false, 'fixtures_too_few_entries'],
      ['East', true, null],
    ]);
    expect(out.matches).toBe(pairs(4) + pairs(3));
    expect(matchesOf(world, l.stageId, l.areaIds[0])).toHaveLength(pairs(4));
    expect(matchesOf(world, l.stageId, l.areaIds[1])).toHaveLength(0);
    expect(new Set(world.tournamentMatches.map((m) => m.matchNumber)).size).toBe(world.tournamentMatches.length); // numbers are unique across areas
    expect(world.logs).toHaveLength(2);
  });

  it('is only for a stage played area by area', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]], stage: { scope: 'overall' } });
    expect(await errorOf(service.generateAll('admin-1', l.tournamentId, l.stageId, {}))).toMatchObject({ status: 400, body: { code: 'generate_all_per_area_only' } });
  });
});

describe('schedule', () => {
  const at = (m: any) => (m.scheduledAt as Date).toISOString();

  it('places unscheduled matches one interval apart in the tournament’s own timezone and never puts a team in two at once', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]], timezone: 'Asia/Kolkata' });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const out: any = await service.schedule('admin-1', l.tournamentId, { stageId: l.stageId, areaId: l.areaIds[0], startsAt: '2027-03-14T10:00', intervalMinutes: 60 });
    expect(out.unplaced).toEqual([]);
    expect(out.placed).toHaveLength(pairs(4));
    const rows = matchesOf(world, l.stageId, l.areaIds[0]);
    expect(rows.every((m) => m.scheduledAt instanceof Date)).toBe(true);
    expect(Math.min(...rows.map((m) => m.scheduledAt.getTime()))).toBe(Date.parse('2027-03-14T04:30:00Z')); // 10:00 in the stored zone
    for (const m of rows) for (const o of rows) {
      if (m === o) continue;
      const shared = [m.homeEntryId, m.awayEntryId].some((t) => t === o.homeEntryId || t === o.awayEntryId);
      if (shared) expect(Math.abs(m.scheduledAt - o.scheduledAt)).toBeGreaterThanOrEqual(60 * 60_000);
    }
    expect(world.logs.at(-1)).toMatchObject({ action: 'tournament.fixtures_scheduled', notes: expect.stringContaining(`placed=${pairs(4)}`) });
  });

  it('reads the same wall time in another zone and another season', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 2]], timezone: 'America/New_York' });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    await service.schedule('admin-1', l.tournamentId, { stageId: l.stageId, areaId: l.areaIds[0], startsAt: '2027-07-01T18:30', intervalMinutes: 45 });
    expect(at(world.tournamentMatches[0])).toBe('2027-07-01T22:30:00.000Z'); // summer time, UTC-4
  });

  it('spreads matches over several venues, and a preview writes nothing', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]] });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const prev: any = await service.schedule('admin-1', l.tournamentId, { stageId: l.stageId, areaId: l.areaIds[0], startsAt: '2027-03-14T10:00', intervalMinutes: 30, venues: ['Pitch A', 'Pitch B'], preview: true });
    expect(prev.preview).toBe(true);
    expect(world.tournamentMatches.every((m) => !m.scheduledAt)).toBe(true);
    expect(world.logs).toHaveLength(1);
    await service.schedule('admin-1', l.tournamentId, { stageId: l.stageId, areaId: l.areaIds[0], startsAt: '2027-03-14T10:00', intervalMinutes: 30, venues: ['Pitch A', 'Pitch B'] });
    expect(new Set(world.tournamentMatches.map((m) => m.venueName))).toEqual(new Set(['Pitch A', 'Pitch B']));
  });

  it('keeps a team clear of its matches elsewhere in the diary, and leaves already-timed matches alone', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 2]] });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const [only] = world.tournamentMatches;
    const busyAt = new Date('2027-03-14T10:00:00Z');
    world.tournamentMatches.push({ id: 'other', tournamentId: 'trn-x', stageId: 's-x', areaId: null, homeEntryId: only.homeEntryId, awayEntryId: 'z', scheduledAt: busyAt, status: 'scheduled' });
    const out: any = await service.schedule('admin-1', l.tournamentId, { stageId: l.stageId, areaId: l.areaIds[0], startsAt: '2027-03-14T11:00', intervalMinutes: 60 });
    expect(out.placed[0].scheduledAt.getTime()).toBeGreaterThan(busyAt.getTime());
    const again = await errorOf(service.schedule('admin-1', l.tournamentId, { stageId: l.stageId, areaId: l.areaIds[0], startsAt: '2027-03-14T11:00', intervalMinutes: 60 }));
    expect(again).toMatchObject({ status: 409, body: { code: 'schedule_nothing_to_place' } });
  });

  it('a start time that is not a real local time is refused', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]] });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const e = await errorOf(service.schedule('admin-1', l.tournamentId, { stageId: l.stageId, areaId: l.areaIds[0], startsAt: '2027-02-30T10:00', intervalMinutes: 60 }));
    expect(e).toMatchObject({ status: 400, body: { code: 'schedule_start_invalid' } });
  });
});

/** A round robin where team i beats team j when i < j (and a gap of j - i goals), so the table has one clear order. */
function playOutByStrength(world: TournamentWorld, stageId: string, areaId: string | null, strength: Map<string, number>) {
  for (const m of matchesOf(world, stageId, areaId)) {
    const h = strength.get(m.homeEntryId) as number;
    const a = strength.get(m.awayEntryId) as number;
    confirm(world, m.id, h < a ? 1 : 0, h < a ? 0 : 1);
  }
}

describe('standings and the manual order of a tie', () => {
  async function allDrawn(count: number) {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', count]] });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    for (const m of matchesOf(world, l.stageId, l.areaIds[0])) confirm(world, m.id, 1, 1);
    return { world, service, l };
  }

  it('a table with a clear order has no unresolved tie, and shows points from the stage’s own settings', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]], stage: { pointsWin: 2, pointsDraw: 1, pointsLoss: 0 } });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    playOutByStrength(world, l.stageId, l.areaIds[0], new Map(l.entries[0].map((id, i) => [id, i])));
    const out: any = await service.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(out.tables[0].rows.map((r: any) => r.points)).toEqual([6, 4, 2, 0]);
    expect(out.tables[0].rows.map((r: any) => r.entryId)).toEqual(l.entries[0]);
    expect(out.unresolvedTies).toEqual([]);
  });

  it('teams still level are returned as a tied group with the same position, never an arbitrary order', async () => {
    const { service, l } = await allDrawn(3);
    const out: any = await service.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(out.tables[0].rows.map((r: any) => [r.position, r.tiedUnresolved])).toEqual([[1, true], [1, true], [1, true]]);
    expect(out.unresolvedTies).toEqual([{ groupLabel: null, fromPosition: 1, entryIds: expect.arrayContaining(l.entries[0]) }]);
  });

  it('a manual order resolves the tie, is audited, and is replaced by a second one', async () => {
    const { world, service, l } = await allDrawn(3);
    const [a, b, c] = l.entries[0];
    const out: any = await service.setStandingsOrder('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], entryIds: [c, a, b] });
    expect(out.tables[0].rows.map((r: any) => [r.entryId, r.position, r.manualOrder])).toEqual([[c, 1, true], [a, 2, true], [b, 3, true]]);
    expect(out.unresolvedTies).toEqual([]);
    expect(world.logs.at(-1)).toMatchObject({ action: 'tournament.standings_order_set', notes: expect.stringContaining('entries=3') });
    const again: any = await service.setStandingsOrder('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], entryIds: [b, c, a] });
    expect(again.tables[0].rows.map((r: any) => r.entryId)).toEqual([b, c, a]);
    expect(world.standingOrders).toHaveLength(3);
  });

  it('refuses an order for teams that are not exactly a tied group', async () => {
    const { world, service, l } = await allDrawn(3);
    const [a, b] = l.entries[0];
    expect(await errorOf(service.setStandingsOrder('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], entryIds: [a, b] }))).toMatchObject({ status: 409, body: { code: 'standings_order_not_tied' } });
    expect(await errorOf(service.setStandingsOrder('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], entryIds: [a, a, b] }))).toMatchObject({ status: 400 });
    expect(world.standingOrders).toHaveLength(0);
  });

  it('a recorded order is ignored once a result breaks the tie', async () => {
    const { world, service, l } = await allDrawn(3);
    const [a, b, c] = l.entries[0];
    await service.setStandingsOrder('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], entryIds: [c, b, a] });
    const decisive = matchesOf(world, l.stageId, l.areaIds[0]).find((m) => m.homeEntryId === a && m.awayEntryId === b) ?? matchesOf(world, l.stageId, l.areaIds[0])[0];
    confirm(world, decisive.id, 3, 0);
    const out: any = await service.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(out.tables[0].rows[0].entryId).toBe(decisive.homeEntryId);
    expect(out.tables[0].rows[0].manualOrder).toBe(false);
  });

  it('a knockout stage has no table', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 4]], stage: { format: 'knockout' } });
    expect(await errorOf(service.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] }))).toMatchObject({ status: 409, body: { code: 'stage_has_no_table' } });
  });

  it('a long table is paged with a cursor', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 5]] });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const first: any = await service.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0], limit: 2 });
    expect(first.tables[0].rows).toHaveLength(2);
    expect(first.nextCursor).toEqual(expect.any(String));
    const last: any = await service.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0], limit: 2, cursor: first.nextCursor });
    const third: any = await service.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0], limit: 2, cursor: last.nextCursor });
    expect(last.tables[0].rows).toHaveLength(2);
    expect(third.tables[0].rows).toHaveLength(1);
    expect(third.nextCursor).toBeNull();
  });
});

describe('progression', () => {
  async function played(extra: Record<string, unknown> = {}, count = 4) {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', count]], stage: { qualifiersPerArea: 2, ...extra } });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    return { world, service, l, strength: new Map(l.entries[0].map((id, i) => [id, i])) };
  }

  it('is refused while a match is not confirmed, naming how many', async () => {
    const { world, service, l, strength } = await played();
    playOutByStrength(world, l.stageId, l.areaIds[0], strength);
    Object.assign(matchesOf(world, l.stageId, l.areaIds[0])[0], { status: 'scheduled', resultType: null });
    const e = await errorOf(service.progression('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: false }));
    expect(e).toMatchObject({ status: 409, body: { code: 'progression_not_confirmed', matches: 1 } });
  });

  it('is refused while a match is disputed', async () => {
    const { world, service, l, strength } = await played();
    playOutByStrength(world, l.stageId, l.areaIds[0], strength);
    Object.assign(matchesOf(world, l.stageId, l.areaIds[0])[0], { status: 'disputed' });
    const e = await errorOf(service.progression('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: false }));
    expect(e).toMatchObject({ status: 409, body: { code: 'progression_disputed' } });
  });

  it('is refused while teams are level in the places that decide who goes through, and allowed once an order is recorded', async () => {
    const { world, service, l } = await played({ qualifiersPerArea: 1 }, 3);
    for (const m of matchesOf(world, l.stageId, l.areaIds[0])) confirm(world, m.id, 0, 0);
    const e = await errorOf(service.progression('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: false }));
    expect(e).toMatchObject({ status: 409, body: { code: 'progression_tie_unresolved' } });
    const [a, b, c] = l.entries[0];
    await service.setStandingsOrder('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], entryIds: [b, c, a] });
    const out: any = await service.progression('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: false });
    expect(out.advances.map((x: any) => x.entryId)).toEqual([b]);
  });

  it('a tie further down the table does not block', async () => {
    const { world, service, l } = await played({ qualifiersPerArea: 1 }, 4);
    // the best team wins every match; the other three draw among themselves
    const [best] = l.entries[0];
    for (const m of matchesOf(world, l.stageId, l.areaIds[0])) {
      if (m.homeEntryId === best) confirm(world, m.id, 1, 0);
      else if (m.awayEntryId === best) confirm(world, m.id, 0, 1);
      else confirm(world, m.id, 2, 2);
    }
    const out: any = await service.progression('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: true });
    expect(out.advances.map((x: any) => x.entryId)).toEqual([best]);
  });

  it('a preview lists who would go through and writes nothing; applying records them, finishes a round-robin stage and logs counts', async () => {
    const { world, service, l, strength } = await played();
    playOutByStrength(world, l.stageId, l.areaIds[0], strength);
    const prev: any = await service.progression('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: true });
    expect(prev.advances.map((x: any) => [x.entryId, x.fromPosition])).toEqual([[l.entries[0][0], 1], [l.entries[0][1], 2]]);
    expect(world.stageAdvances).toHaveLength(0);
    const logsBefore = world.logs.length;
    await service.progression('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: false });
    expect(world.stageAdvances.map((a) => [a.entryId, a.fromPosition])).toEqual([[l.entries[0][0], 1], [l.entries[0][1], 2]]);
    expect(world.stages.find((s) => s.id === l.stageId)?.status).toBe('finished');
    expect(world.logs).toHaveLength(logsBefore + 1);
    expect(world.logs.at(-1)).toMatchObject({ action: 'tournament.progression_applied', notes: expect.stringMatching(/advanced=2 slotsFilled=0/) });
    expect(world.logs.at(-1)?.notes).not.toMatch(/Team/);
  });

  it('applying twice is refused, so nothing is advanced twice', async () => {
    const { world, service, l, strength } = await played();
    playOutByStrength(world, l.stageId, l.areaIds[0], strength);
    await service.progression('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: false });
    const e = await errorOf(service.progression('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: false }));
    expect(e).toMatchObject({ status: 409, body: { code: 'progression_already_applied' } });
    expect(world.stageAdvances).toHaveLength(2);
  });

  it('feeds the next overall stage: the teams it reads are exactly the ones advanced', async () => {
    const { world, service, l, strength } = await played();
    const next = world.addStage(l.tournamentId, 'Final round', 1, { scope: 'overall', format: 'round_robin' });
    playOutByStrength(world, l.stageId, l.areaIds[0], strength);
    await service.progression('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: false });
    const out: any = await service.generate('admin-1', l.tournamentId, next, { preview: true });
    expect(out.matches).toHaveLength(1);
    expect([out.matches[0].home.entryId, out.matches[0].away.entryId].sort()).toEqual([l.entries[0][0], l.entries[0][1]].sort());
  });

  it('from four groups with best runners-up: the right teams fill the waiting slots, and the stage keeps running', async () => {
    const { world, service } = setup();
    const l = buildLeague(world, { areas: [['North', 12]], stage: { format: 'groups_knockout', groupCount: 4, qualifiersPerGroup: 1, bestRunnersUp: 2 } });
    await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const rows = matchesOf(world, l.stageId, l.areaIds[0]).filter((m) => m.groupLabel);
    const groups = [...new Set(rows.map((m) => m.groupLabel))].sort();
    expect(groups).toHaveLength(4);
    // inside each group the lower-numbered team wins by (group number) goals, so every group has a clear order and the runners-up differ in goals scored
    const strength = new Map(l.entries[0].map((id, i) => [id, i]));
    for (const m of rows) {
      const margin = groups.indexOf(m.groupLabel) + 1;
      const home = strength.get(m.homeEntryId) as number;
      const away = strength.get(m.awayEntryId) as number;
      confirm(world, m.id, home < away ? margin : 0, home < away ? 0 : margin);
    }
    const prev: any = await service.progression('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: true });
    const places = prev.advances.filter((x: any) => x.kind === 'place');
    const best = prev.advances.filter((x: any) => x.kind === 'best');
    expect(places.map((x: any) => [x.groupLabel, x.fromPosition])).toEqual(groups.map((g) => [g, 1]));
    // the two best second places, by goals scored (every runner-up has a goal difference of 0): the groups with the biggest margins
    expect(best.map((x: any) => x.groupLabel)).toEqual(['Group D', 'Group C']);
    expect(world.stageAdvances).toHaveLength(0);

    const out: any = await service.progression('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0], preview: false });
    expect(out.slotsFilled).toBe(4 + 2);
    const knockout = matchesOf(world, l.stageId, l.areaIds[0]).filter((m) => m.tieNumber !== null);
    const filled = knockout.flatMap((m) => [m.homeEntryId, m.awayEntryId]).filter(Boolean);
    expect(new Set(filled)).toEqual(new Set(prev.advances.map((x: any) => x.entryId)));
    expect(knockout.flatMap((m) => [m.homeSlot, m.awaySlot]).filter((x) => x && /^(Group|Best)/.test(x))).toEqual([]);
    expect(world.stages.find((s) => s.id === l.stageId)?.status).toBe('running'); // the knockout is still to play
    expect(world.stageAdvances).toHaveLength(6);
  });
});
