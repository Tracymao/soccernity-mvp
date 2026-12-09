import { AdminTournamentFixturesService } from '../admin-tournaments/admin-tournament-fixtures.service';
import { PublicTournamentStandingsService } from './public-tournament-standings.service';
import { PublicTournamentsService } from './public-tournaments.service';
import { TournamentPlayerClearanceService } from './tournament-player-clearance.service';
import { TournamentStandingsService } from './tournament-standings.service';
import { TournamentWorld } from './test-support/in-memory-tournament-db';
import { buildLeague } from './test-support/fixtures-world';

// TRN-4E. The public tournament page carries each stage's id so the web can read the table and the bracket (both are read
// by stage id). The id, and only the id, is added: no scope, format, setting, admin id or note.

function setup() {
  const world = new TournamentWorld();
  world.addAdmin('admin-1');
  const prisma = world.prisma();
  const standings = new TournamentStandingsService(prisma);
  return {
    world,
    admin: new AdminTournamentFixturesService(prisma, standings),
    tournaments: new PublicTournamentsService(prisma, new TournamentPlayerClearanceService(prisma, world.dobEncryption() as never)),
    standings: new PublicTournamentStandingsService(prisma, standings),
  };
}
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return e.getStatus?.();
  }
  throw new Error('expected a refusal');
};

describe('the public tournament read carries each stage id', () => {
  it('returns the stage ids, in the admin’s order, and each is the stage’s own id', async () => {
    const { world, tournaments } = setup();
    const l = buildLeague(world, { areas: [['North', 3]] });
    const second = world.addStage(l.tournamentId, 'Finals', undefined, { scope: 'overall', format: 'knockout' });
    const detail = await tournaments.detail(l.tournamentId);
    expect(detail.stages).toEqual([
      { id: l.stageId, name: 'League', status: 'pending' },
      { id: second, name: 'Finals', status: 'pending' },
    ]);
    expect(world.stages.filter((s) => s.tournamentId === l.tournamentId).map((s) => s.id)).toEqual([l.stageId, second]);
  });

  it('adds the id and nothing else: no scope, format, setting, seed, admin id or note, in the detail or the list', async () => {
    const { world, tournaments } = setup();
    const l = buildLeague(world, { areas: [['North', 3]], stage: { pointsWin: 5, tieBreakers: ['head_to_head'], seedingMode: 'random', seed: 'secret-seed' } });
    world.tournaments[0].decisionNote = 'private note';
    const detail = await tournaments.detail(l.tournamentId);
    const list = await tournaments.list({});
    expect(Object.keys(detail.stages[0]).sort()).toEqual(['id', 'name', 'status']);
    expect(Object.keys(detail).sort()).toEqual(
      ['areaLabel', 'areas', 'country', 'id', 'maxAgeYears', 'name', 'regionName', 'registrationOpen', 'stages', 'startDate', 'startedOn', 'status'],
    );
    // The list does not carry the id: the web reads a stage id from the detail only.
    expect(Object.keys(list.items[0].stages[0]).sort()).toEqual(['name', 'status']);
    const everything = JSON.stringify([detail, list]);
    expect(everything).not.toMatch(/admin-1|createdBy|creator|organi[sz]er|note|scope|format|round_robin|per_area|secret-seed|head_to_head|pointsWin|seed/i);
  });

  it('asks the database for the stage id, name and status only on the detail, and for name and status only on the list', async () => {
    const { world, tournaments } = setup();
    const l = buildLeague(world, { areas: [['North', 3]] });
    await tournaments.detail(l.tournamentId);
    await tournaments.list({});
    const t = (tournaments as any).prisma.tournament;
    expect(t.findFirst.mock.calls[0][0].select.stages.select).toEqual({ id: true, name: true, status: true });
    expect(t.findMany.mock.calls[0][0].select.stages.select).toEqual({ name: true, status: true });
  });

  it('a draft or cancelled tournament is still not returned, with its stage ids', async () => {
    const { world, tournaments } = setup();
    for (const status of ['draft', 'cancelled']) {
      const l = buildLeague(world, { id: `t-${status}`, areas: [['North', 3]], status });
      expect(await refusal(tournaments.detail(l.tournamentId))).toBe(404);
    }
    expect((await tournaments.list({})).items).toEqual([]);
  });

  it('the public standings and bracket routes accept an id taken from this response', async () => {
    const { world, admin, tournaments, standings } = setup();
    const l = buildLeague(world, { areas: [['North', 3]] });
    await admin.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const fromResponse = (await tournaments.detail(l.tournamentId)).stages[0].id;
    const table: any = await standings.standingsFor(l.tournamentId, fromResponse, { areaId: l.areaIds[0] });
    expect(table.stageName).toBe('League');

    const ko = world.addStage(l.tournamentId, 'Cup', undefined, { scope: 'per_area', format: 'knockout' });
    await admin.generate('admin-1', l.tournamentId, ko, { areaId: l.areaIds[0] });
    const cupId = (await tournaments.detail(l.tournamentId)).stages.find((s) => s.name === 'Cup')!.id;
    const bracket: any = await standings.bracket(l.tournamentId, cupId, { areaId: l.areaIds[0] });
    expect(bracket.stageName).toBe('Cup');
  });
});
