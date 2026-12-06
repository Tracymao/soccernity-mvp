import { PublicTournamentsService } from './public-tournaments.service';
import { TournamentPlayerClearanceService } from './tournament-player-clearance.service';
import { TournamentWorld } from './test-support/in-memory-tournament-db';

// TRN-2A. What a signed-out visitor may read, against an in-memory database. Allow-rules: anything unclear is out.
// Two differently shaped tournaments, so no assertion depends on a count or a place.

const SMALL = ['Zone 1', 'Zone 2', 'Zone 3'];
const LARGE = Array.from({ length: 20 }, (_, i) => `Ward ${i + 1}`);
const notFound = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return { status: e.getStatus(), message: e.message };
  }
  throw new Error('expected a refusal');
};

function setup() {
  const world = new TournamentWorld();
  const prisma = world.prisma();
  const service = new PublicTournamentsService(prisma, new TournamentPlayerClearanceService(prisma, world.dobEncryption() as never));
  return { world, service };
}
function team(world: TournamentWorld, n: string, organiser: Record<string, unknown> = {}) {
  world.addUser(`org-${n}`, { email: `${n}@private.example`, displayName: 'Real Name Here', username: `secret-handle-${n}`, ...organiser });
  return world.addTeam(`team-${n}`, `org-${n}`, { name: `Team ${n}`, city: `City ${n}` });
}

describe('PublicTournamentsService.list', () => {
  it('lists only open, running and finished tournaments, never a draft or a cancelled one', async () => {
    const { world, service } = setup();
    for (const s of ['draft', 'open', 'running', 'finished', 'cancelled']) world.seed(s, s, SMALL, 1);
    const { items } = await service.list({});
    expect(items.map((t) => t.id).sort()).toEqual(['finished', 'open', 'running']);
  });

  it('shows name, country, region, area label, status, start date, age rule and each stage’s name and status, and nothing else', async () => {
    const { world, service } = setup();
    world.seed('small', 'open', SMALL, 1, { country: 'GB', regionName: 'Some Region', areaLabel: 'Council', maxAgeYears: 14 });
    world.seed('large', 'running', LARGE, 2, { country: 'KE', startDate: new Date('2027-05-03T00:00:00Z') });
    world.stages.find((s) => s.tournamentId === 'large')!.status = 'running';
    const { items } = await service.list({});
    const large = items.find((t) => t.id === 'large')!;
    expect(large).toEqual({
      id: 'large',
      name: 'large',
      country: 'KE',
      regionName: null,
      areaLabel: 'Area',
      maxAgeYears: 16,
      status: 'running',
      startDate: '2027-05-03',
      registrationOpen: false,
      stages: [{ name: 'Stage 1', status: 'running' }, { name: 'Stage 2', status: 'pending' }],
    });
    expect(items.find((t) => t.id === 'small')).toMatchObject({ regionName: 'Some Region', areaLabel: 'Council', maxAgeYears: 14, registrationOpen: true });
  });

  it('filters by country and by status; a draft or cancelled status is never answered', async () => {
    const { world, service } = setup();
    world.seed('a', 'open', SMALL, 1, { country: 'GB' });
    world.seed('b', 'finished', LARGE, 2, { country: 'KE' });
    world.seed('c', 'draft', SMALL, 1, { country: 'KE' });
    expect((await service.list({ country: 'KE' })).items.map((t) => t.id)).toEqual(['b']);
    expect((await service.list({ status: 'open' })).items.map((t) => t.id)).toEqual(['a']);
    expect((await service.list({ status: 'draft' as never })).items).toEqual([]);
  });

  it('says registration is open only while open and not closed', async () => {
    const { world, service } = setup();
    world.seed('open', 'open', SMALL, 1);
    world.seed('closed', 'open', SMALL, 1, { registrationClosedAt: new Date() });
    const byId = Object.fromEntries((await service.list({})).items.map((t) => [t.id, t.registrationOpen]));
    expect(byId).toEqual({ open: true, closed: false });
  });
});

describe('PublicTournamentsService.detail and areaTeams', () => {
  it('counts only approved teams whose organiser is active, per area, in the order the admin set', async () => {
    const { world, service } = setup();
    const areas = world.seed('t1', 'open', LARGE, 2);
    world.addEntry('t1', team(world, 'a'), areas[0], 'approved');
    world.addEntry('t1', team(world, 'b'), areas[0], 'approved');
    world.addEntry('t1', team(world, 'c'), areas[0], 'submitted');
    world.addEntry('t1', team(world, 'd'), areas[0], 'rejected');
    world.addEntry('t1', team(world, 'e'), areas[0], 'withdrawn');
    world.addEntry('t1', team(world, 'f', { accountStatus: 'suspended' }), areas[0], 'approved');
    world.addTeam('team-orphan', null);
    world.addEntry('t1', 'team-orphan', areas[0], 'approved');
    world.addEntry('t1', team(world, 'g'), areas[5], 'approved');
    const t = await service.detail('t1');
    expect(t.areas).toHaveLength(20);
    expect(t.areas.map((a) => a.approvedTeamCount).slice(0, 6)).toEqual([2, 0, 0, 0, 0, 1]);
    expect(t.areas[0]).toEqual({ id: areas[0], name: 'Ward 1', approvedTeamCount: 2 });
  });

  it('lists an area’s approved teams by name and city only', async () => {
    const { world, service } = setup();
    const [a, b] = world.seed('t1', 'running', SMALL, 1);
    world.addEntry('t1', team(world, 'b'), a, 'approved');
    world.addEntry('t1', team(world, 'a'), a, 'approved');
    world.addEntry('t1', team(world, 'c'), a, 'submitted');
    world.addEntry('t1', team(world, 'x'), b, 'approved');
    world.addEntry('t1', team(world, 'z', { accountStatus: 'deleted' }), a, 'approved');
    const result = await service.areaTeams('t1', a);
    expect(result).toEqual({
      areaName: 'Zone 1',
      teams: [
        { teamId: 'team-a', name: 'Team a', city: 'City a', playersShown: false },
        { teamId: 'team-b', name: 'Team b', city: 'City b', playersShown: false },
      ],
    });
  });

  it('returns nothing about any person: no organiser, username, email, name, age or user id, in any public answer', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL, 1);
    world.addEntry('t1', team(world, 'a'), a, 'approved');
    const everything = JSON.stringify([await service.list({}), await service.detail('t1'), await service.areaTeams('t1', a)]);
    expect(everything).not.toMatch(/secret-handle|private\.example|Real Name|org-a|isMinor|email|username|displayName|createdBy|submittedBy|admin-1|decision/i);
  });

  it('asks the database for the team’s id, name and city only', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL, 1);
    world.addEntry('t1', team(world, 'a'), a, 'approved');
    await service.areaTeams('t1', a);
    const args = (service as any).prisma.tournamentEntry.findMany.mock.calls[0][0];
    expect(args.select).toEqual({ team: { select: { id: true, name: true, city: true } } });
  });

  it.each(['draft', 'cancelled', 'missing'])('answers a %s tournament exactly like one that does not exist', async (status) => {
    const { world, service } = setup();
    const [a] = world.seed('hidden', status === 'missing' ? 'draft' : status, SMALL, 1);
    const id = status === 'missing' ? 'never-created' : 'hidden';
    const unknown = await notFound(service.detail('also-never-created'));
    expect(await notFound(service.detail(id))).toEqual(unknown);
    expect(await notFound(service.areaTeams(id, a))).toEqual(unknown);
  });

  it('404s for an area of a different tournament', async () => {
    const { world, service } = setup();
    world.seed('a', 'open', SMALL, 1);
    const [other] = world.seed('b', 'open', LARGE, 2);
    expect((await notFound(service.areaTeams('a', other))).status).toBe(404);
  });
});
