import { AdminTournamentFixturesService } from '../admin-tournaments/admin-tournament-fixtures.service';
import { TournamentWorld } from './test-support/in-memory-tournament-db';
import { buildLeague, confirm, matchesOf } from './test-support/fixtures-world';
import { PublicTournamentStandingsService } from './public-tournament-standings.service';
import { TournamentStandingsService } from './tournament-standings.service';

// TRN-4B. What a signed-out visitor can read of a table and a bracket: published matches only, team names and numbers only.

async function league(stage: Record<string, unknown>, teams: number, status = 'running') {
  const world = new TournamentWorld();
  world.addAdmin('admin-1');
  const prisma = world.prisma();
  const standings = new TournamentStandingsService(prisma);
  const admin = new AdminTournamentFixturesService(prisma, standings);
  const pub = new PublicTournamentStandingsService(prisma, standings);
  const l = buildLeague(world, { areas: [['North', teams]], stage, status: 'running', organisers: true });
  await admin.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
  if (status !== 'running') world.tournaments[0].status = status;
  return { world, pub, l, rows: () => matchesOf(world, l.stageId, l.areaIds[0]) as any[] };
}
const publish = (m: any) => Object.assign(m, { publishedAt: new Date('2026-12-05T13:00:00Z') });
const notFound = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return e.getStatus?.();
  }
  throw new Error('expected a refusal');
};

describe('the public table', () => {
  it('counts only published matches, so an unpublished result is never readable through a total', async () => {
    const { world, pub, l, rows } = await league({}, 3);
    const [a, b, c] = rows();
    confirm(world, a.id, 2, 0);
    confirm(world, b.id, 1, 0);
    confirm(world, c.id, 0, 0);
    publish(a);
    const out: any = await pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(out.tables[0].rows.reduce((n: number, r: any) => n + r.played, 0)).toBe(2); // one published match, two teams
    publish(b);
    publish(c);
    const all: any = await pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(all.tables[0].rows.reduce((n: number, r: any) => n + r.played, 0)).toBe(6);
  });

  it('a row is team name, area and numbers: no entry id, no username, nothing about staff', async () => {
    const { world, pub, l, rows } = await league({}, 3);
    rows().forEach((m, i) => { confirm(world, m.id, i, 0); publish(m); });
    const out: any = await pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(Object.keys(out.tables[0].rows[0]).sort()).toEqual(
      ['areaName', 'drawn', 'form', 'goalDifference', 'goalsAgainst', 'goalsFor', 'lost', 'played', 'points', 'position', 'teamName', 'tiedUnresolved', 'won'].sort(),
    );
    const text = JSON.stringify(out);
    expect(text).not.toMatch(/entry-|admin|username|@/);
    expect(out.pointsWin).toBe(3);
  });

  it('answers like a missing page for a draft or cancelled tournament and for an unknown stage', async () => {
    for (const status of ['draft', 'cancelled']) {
      const { pub, l } = await league({}, 3, status);
      expect(await notFound(pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] }))).toBe(404);
      expect(await notFound(pub.bracket(l.tournamentId, l.stageId, { areaId: l.areaIds[0] }))).toBe(404);
    }
    const { pub, l } = await league({}, 3);
    expect(await notFound(pub.standingsFor(l.tournamentId, 'nope', { areaId: l.areaIds[0] }))).toBe(404);
  });

  it('a finished tournament is still readable, and a per-area stage needs its area', async () => {
    const { pub, l, rows } = await league({}, 3, 'finished');
    expect(((await pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] })) as any).tables).toEqual([]); // a team appears once a match of its is published
    rows().forEach(publish);
    expect(((await pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] })) as any).tables).toHaveLength(1);
    expect(await notFound(pub.standingsFor(l.tournamentId, l.stageId, {}))).toBe(400);
  });

  it('a withdrawn team stays in the table unless the tournament says otherwise', async () => {
    const { world, pub, l, rows } = await league({}, 3);
    rows().forEach((m) => { confirm(world, m.id, 1, 0); publish(m); });
    world.entries[0].status = 'withdrawn';
    const kept: any = await pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(kept.tables[0].rows).toHaveLength(3);
    world.tournaments[0].excludeWithdrawnFromTables = true;
    const hidden: any = await pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(hidden.tables[0].rows).toHaveLength(2);
  });

  it('a knockout stage has no table and a round-robin stage has no bracket', async () => {
    const ko = await league({ format: 'knockout' }, 4);
    expect(await notFound(ko.pub.standingsFor(ko.l.tournamentId, ko.l.stageId, { areaId: ko.l.areaIds[0] }))).toBe(409);
    const rr = await league({}, 4);
    expect(await notFound(rr.pub.bracket(rr.l.tournamentId, rr.l.stageId, { areaId: rr.l.areaIds[0] }))).toBe(409);
  });
});

describe('the public bracket', () => {
  it('shows published matches only, waiting sides as text, and no winner until the tie is published and confirmed', async () => {
    const { world, pub, l, rows } = await league({ format: 'knockout', seedingMode: 'by_entry_order' }, 4);
    const empty: any = await pub.bracket(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(empty.rounds).toEqual([]);
    const [s1, s2] = rows().filter((m) => m.round === 1);
    const final = rows().find((m) => m.roundLabel === 'Final');
    publish(s1);
    publish(final);
    confirm(world, s1.id, 2, 0);
    const out: any = await pub.bracket(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(out.rounds.map((r: any) => [r.round, r.roundLabel, r.ties.length])).toEqual([[1, 'Semi-final', 1], [2, 'Final', 1]]);
    expect(out.rounds[0].ties[0].winner).toBe('home');
    const finalSides = out.rounds[1].ties[0].legs[0];
    expect(finalSides.home.slot ?? finalSides.away.slot).toMatch(/^winner of/);
    expect(JSON.stringify(out)).not.toContain(s2.id);
    expect(out.rounds[1].ties[0].winner).toBeNull();
  });

  it('does not reveal a winner decided by an unpublished or unconfirmed leg of a two-leg tie', async () => {
    const { world, pub, l, rows } = await league({ format: 'knockout', legs: 2, seedingMode: 'by_entry_order' }, 4);
    const tieNo = rows().find((m) => m.round === 1)?.tieNumber;
    const legs = rows().filter((m) => m.tieNumber === tieNo).sort((a, b) => a.leg - b.leg);
    confirm(world, legs[0].id, 3, 0);
    confirm(world, legs[1].id, 0, 0);
    publish(legs[0]);
    const half: any = await pub.bracket(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(half.rounds[0].ties[0].legs).toHaveLength(1);
    expect(half.rounds[0].ties[0].winner).toBeNull();
    expect(half.twoLegs).toBe(true);
    publish(legs[1]);
    const both: any = await pub.bracket(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(both.rounds[0].ties[0].winner).toBe('home');
  });
});

// A team is shown only while the account that runs it is active (the same rule the public tournament list uses for teams).
describe('the organiser rule on the public table and bracket', () => {
  /** Suspends the account that runs the team behind the n-th entry. */
  function suspendOrganiserOf(world: TournamentWorld, entryIndex: number) {
    const team = world.teams.find((t) => t.id === world.entries[entryIndex].teamId)!;
    world.users.find((u) => u.id === team.createdById)!.accountStatus = 'suspended';
    return team;
  }

  it('a team whose organiser account is not active leaves the table, and comes back with the account', async () => {
    const { world, pub, l, rows } = await league({}, 3);
    rows().forEach((m) => { confirm(world, m.id, 1, 0); publish(m); });
    const before: any = await pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(before.tables[0].rows).toHaveLength(3);
    const team = suspendOrganiserOf(world, 0);
    const hidden: any = await pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(hidden.tables[0].rows).toHaveLength(2);
    expect(hidden.tables[0].rows.map((r: any) => r.teamName)).not.toContain(team.name);
    world.users.find((u) => u.id === team.createdById)!.accountStatus = 'active';
    const back: any = await pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(back.tables[0].rows).toHaveLength(3);
  });

  it('a team with no organiser account at all is not shown either', async () => {
    const { world, pub, l, rows } = await league({}, 3);
    rows().forEach((m) => { confirm(world, m.id, 1, 0); publish(m); });
    world.teams.find((t) => t.id === world.entries[1].teamId)!.createdById = null;
    const out: any = await pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    expect(out.tables[0].rows).toHaveLength(2);
  });

  it('a bracket tie that names a hidden team is left out whole, and the other ties stay', async () => {
    const { world, pub, l, rows } = await league({ format: 'knockout', seedingMode: 'by_entry_order' }, 4);
    rows().filter((m) => m.round === 1).forEach((m) => { confirm(world, m.id, 2, 0); publish(m); });
    const before: any = await pub.bracket(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const semis = before.rounds.find((r: any) => r.round === 1).ties.length;
    expect(semis).toBe(2);
    const team = suspendOrganiserOf(world, 0);
    const after: any = await pub.bracket(l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const ties = after.rounds.find((r: any) => r.round === 1).ties;
    expect(ties).toHaveLength(1);
    expect(JSON.stringify(after)).not.toContain(team.name);
  });

  it('the organiser rule never adds a team that was not there: a draft tournament is still a 404', async () => {
    const { pub, l } = await league({}, 3, 'draft');
    expect(await notFound(pub.standingsFor(l.tournamentId, l.stageId, { areaId: l.areaIds[0] }))).toBe(404);
  });
});
