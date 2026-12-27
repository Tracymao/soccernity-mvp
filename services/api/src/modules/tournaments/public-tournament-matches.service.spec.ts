import { AdminTournamentFixturesService } from '../admin-tournaments/admin-tournament-fixtures.service';
import { PublicTournamentMatchesService } from './public-tournament-matches.service';
import { buildLeague, confirm, matchesOf } from './test-support/fixtures-world';
import { TournamentWorld } from './test-support/in-memory-tournament-db';
import { TournamentStandingsService } from './tournament-standings.service';

// What a visitor can read of the matches: only while every team in the match is run by an active account, and the team
// sheets and scorers only for a signed-in visitor.

async function league() {
  const world = new TournamentWorld();
  world.addAdmin('admin-1');
  const prisma = world.prisma();
  const standings = new TournamentStandingsService(prisma);
  const fixtures = new AdminTournamentFixturesService(prisma, standings);
  const l = buildLeague(world, { areas: [['North', 3]], stage: {}, status: 'running', organisers: true });
  await fixtures.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
  const rows = () => matchesOf(world, l.stageId, l.areaIds[0]) as any[];
  for (const m of rows()) {
    confirm(world, m.id, 1, 0);
    Object.assign(m, { publishedAt: new Date('2026-12-05T13:00:00Z') });
  }
  const findCleared = jest.fn().mockResolvedValue([]);
  const matches = new PublicTournamentMatchesService(prisma, { findCleared } as never);
  const teamOfEntry = (entryId: string) => world.teams.find((t) => t.id === world.entries.find((e) => e.id === entryId)!.teamId)!;
  const suspend = (entryId: string) => {
    const team = teamOfEntry(entryId);
    world.users.find((u) => u.id === team.createdById)!.accountStatus = 'suspended';
  };
  return { world, l, rows, matches, findCleared, suspend };
}
const status = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return e.getStatus?.();
  }
  throw new Error('expected a refusal');
};

describe('the public matches and the organiser rule', () => {
  it('a match with a side whose organiser account is not active is left out of the list', async () => {
    const s = await league();
    const all: any = await s.matches.list(s.l.tournamentId, {} as never);
    expect(all.items).toHaveLength(3);
    const [first] = s.rows();
    s.suspend(first.homeEntryId);
    const some: any = await s.matches.list(s.l.tournamentId, {} as never);
    // The suspended team plays two of the three matches in a three-team round robin.
    expect(some.items).toHaveLength(1);
    expect(some.items.map((i: any) => i.id)).not.toContain(first.id);
  });

  it('and its own page answers like a page that does not exist', async () => {
    const s = await league();
    const [first] = s.rows();
    expect((await s.matches.detail(s.l.tournamentId, first.id)) as any).toMatchObject({ id: first.id });
    s.suspend(first.awayEntryId);
    expect(await status(s.matches.detail(s.l.tournamentId, first.id))).toBe(404);
  });

  it('a match is back as soon as the account is active again', async () => {
    const s = await league();
    const [first] = s.rows();
    s.suspend(first.homeEntryId);
    const team = s.world.teams.find((t) => t.id === s.world.entries.find((e) => e.id === first.homeEntryId)!.teamId)!;
    s.world.users.find((u) => u.id === team.createdById)!.accountStatus = 'active';
    expect(((await s.matches.list(s.l.tournamentId, {} as never)) as any).items).toHaveLength(3);
  });
});

describe('the public match page and player names', () => {
  it('a signed-out visitor never gets the team sheets or the scorers, even when names are on and the match is finished', async () => {
    const s = await league();
    s.world.tournaments.find((t) => t.id === s.l.tournamentId)!.showPlayerNames = true;
    const page: any = await s.matches.detail(s.l.tournamentId, s.rows()[0].id);
    expect(page).not.toHaveProperty('teamSheets');
    expect(page).not.toHaveProperty('scorers');
    expect(s.findCleared).not.toHaveBeenCalled();
  });

  it('a signed-in visitor gets them when names are on, and not when names are off (the default)', async () => {
    const s = await league();
    const off: any = await s.matches.detail(s.l.tournamentId, s.rows()[0].id, 'a-signed-in-visitor');
    expect(s.findCleared).not.toHaveBeenCalled();
    s.world.tournaments.find((t) => t.id === s.l.tournamentId)!.showPlayerNames = true;
    const on: any = await s.matches.detail(s.l.tournamentId, s.rows()[0].id, 'a-signed-in-visitor');
    expect(s.findCleared).toHaveBeenCalled();
    expect(off).not.toHaveProperty('teamSheets');
    expect(on).toHaveProperty('teamSheets');
    expect(on).toHaveProperty('scorers');
  });
});
