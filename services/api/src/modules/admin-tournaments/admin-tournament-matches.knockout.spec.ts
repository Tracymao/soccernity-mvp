import { TournamentWorld } from '../tournaments/test-support/in-memory-tournament-db';
import { buildLeague, matchesOf } from '../tournaments/test-support/fixtures-world';
import { TournamentStandingsService } from '../tournaments/tournament-standings.service';
import { AdminTournamentFixturesService } from './admin-tournament-fixtures.service';
import { AdminTournamentMatchesService } from './admin-tournament-matches.service';

// TRN-4B. The TRN-4A result, confirm and reopen routes, now that a knockout result moves the winner on. Through the real service, with
// the match view stubbed out (what the routes return is TRN-4A's, and is not under test).

async function knockout(stage: Record<string, unknown> = {}) {
  const world = new TournamentWorld();
  world.addAdmin('admin-1');
  const prisma = world.prisma();
  const fixtures = new AdminTournamentFixturesService(prisma, new TournamentStandingsService(prisma));
  const matches = new AdminTournamentMatchesService(prisma, {} as never, {} as never, world.clock as never);
  jest.spyOn(matches as any, 'detail').mockResolvedValue({});
  jest.spyOn(matches as any, 'notifyOrganisers').mockResolvedValue(undefined);
  const l = buildLeague(world, { areas: [['North', 4]], stage: { format: 'knockout', seedingMode: 'by_entry_order', ...stage } });
  await fixtures.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
  const rows = () => matchesOf(world, l.stageId, l.areaIds[0]) as any[];
  const stageStatus = () => world.stages.find((s) => s.id === l.stageId)?.status;
  const play = async (m: any, home: number, away: number, extra: Record<string, unknown> = {}) => {
    await matches.enterResult('admin-1', 'tournament_coordinator', l.tournamentId, m.id, { resultType: 'played', homeScore: home, awayScore: away, ...extra } as never);
    await matches.confirm('admin-1', 'tournament_coordinator', l.tournamentId, m.id);
  };
  return { world, l, matches, rows, stageStatus, play, fixtures };
}
const sideOf = (m: any) => [m.homeEntryId, m.awayEntryId];

describe('the matches routes and the bracket', () => {
  it('the first result moves the stage to running; confirming the semi-final fills the final; reopening empties it again', async () => {
    const { l, matches, rows, stageStatus, play } = await knockout();
    expect(stageStatus()).toBe('pending');
    const [s1] = rows().filter((m) => m.round === 1);
    const final = () => rows().find((m) => m.roundLabel === 'Final');
    await play(s1, 2, 0);
    expect(stageStatus()).toBe('running');
    expect(sideOf(final())).toContain(s1.homeEntryId);
    await matches.reopen('admin-1', 'superadmin', l.tournamentId, s1.id);
    expect(sideOf(final())).not.toContain(s1.homeEntryId);
    expect(final()?.homeSlot ?? final()?.awaySlot).toMatch(/^winner of match/);
  });

  it('a coordinator cannot reopen, and a reopen is refused while the next match has a result', async () => {
    const { l, matches, rows, play } = await knockout();
    const [s1, s2] = rows().filter((m) => m.round === 1);
    const final = rows().find((m) => m.roundLabel === 'Final');
    await play(s1, 1, 0);
    await play(s2, 0, 1);
    await play(final, 3, 1);
    await expect(matches.reopen('admin-1', 'tournament_coordinator', l.tournamentId, s1.id)).rejects.toMatchObject({ status: 403 });
    await expect(matches.reopen('admin-1', 'superadmin', l.tournamentId, s1.id)).rejects.toMatchObject({
      response: { code: 'dependent_has_result', matchNumber: final.matchNumber },
    });
    expect(rows().find((m) => m.id === s1.id)?.status).toBe('confirmed'); // nothing was changed by the refusal
  });

  it('the final being confirmed finishes the stage', async () => {
    const { rows, stageStatus, play } = await knockout();
    const [s1, s2] = rows().filter((m) => m.round === 1);
    await play(s1, 1, 0);
    await play(s2, 1, 0);
    await play(rows().find((m) => m.roundLabel === 'Final'), 1, 0);
    expect(stageStatus()).toBe('finished');
  });

  it('a knockout match that is drawn needs penalties (mustHaveWinner), and then it goes through', async () => {
    const { l, matches, rows } = await knockout();
    const [s1] = rows().filter((m) => m.round === 1);
    await expect(matches.enterResult('admin-1', 'tournament_coordinator', l.tournamentId, s1.id, { resultType: 'played', homeScore: 1, awayScore: 1 } as never)).rejects.toMatchObject({
      response: { code: 'match_result_penalties_required' },
    });
    await matches.enterResult('admin-1', 'tournament_coordinator', l.tournamentId, s1.id, { resultType: 'played', homeScore: 1, awayScore: 1, homePenalties: 4, awayPenalties: 2 } as never);
    await matches.confirm('admin-1', 'tournament_coordinator', l.tournamentId, s1.id);
    expect(sideOf(rows().find((m) => m.roundLabel === 'Final'))).toContain(s1.homeEntryId);
  });

  it('a walkover moves the winner on, too', async () => {
    const { l, matches, rows } = await knockout();
    const [s1] = rows().filter((m) => m.round === 1);
    await matches.enterResult('admin-1', 'tournament_coordinator', l.tournamentId, s1.id, { resultType: 'walkover', walkoverWinnerEntryId: s1.awayEntryId } as never);
    await matches.confirm('admin-1', 'tournament_coordinator', l.tournamentId, s1.id);
    expect(sideOf(rows().find((m) => m.roundLabel === 'Final'))).toContain(s1.awayEntryId);
  });
});

describe('two legs', () => {
  it('the second leg asks for penalties only when the two legs are level, and the aggregate decides who goes on', async () => {
    const { l, matches, rows, play } = await knockout({ legs: 2 });
    const tieNo = rows().find((m) => m.round === 1)?.tieNumber;
    const legs = rows().filter((m) => m.tieNumber === tieNo).sort((a, b) => a.leg - b.leg);
    await expect(matches.enterResult('admin-1', 'tournament_coordinator', l.tournamentId, legs[1].id, { resultType: 'played', homeScore: 0, awayScore: 0 } as never)).rejects.toMatchObject({
      response: { code: 'tie_first_leg_missing' },
    });
    await play(legs[0], 2, 0); // leg 1: the home side of leg 1 leads 2-0
    // leg 2 (sides swapped): 1-0 to the home side of leg 2, aggregate 2-1 to leg 1's home side, so no penalties
    await play(legs[1], 1, 0);
    const final = rows().find((m) => m.round === 2) as any;
    expect([final.homeEntryId, final.awayEntryId]).toContain(legs[0].homeEntryId);
  });

  it('a level aggregate needs penalties on the second leg, and the shoot-out decides who goes on', async () => {
    const { l, matches, rows, play } = await knockout({ legs: 2 });
    const tieNo = rows().find((m) => m.round === 1)?.tieNumber;
    const legs = rows().filter((m) => m.tieNumber === tieNo).sort((a, b) => a.leg - b.leg);
    await play(legs[0], 1, 0); // the home side of leg 1 leads 1-0
    const second = { resultType: 'played', homeScore: 1, awayScore: 0 }; // the other side wins leg 2 by the same score: level on aggregate
    await expect(matches.enterResult('admin-1', 'tournament_coordinator', l.tournamentId, legs[1].id, second as never)).rejects.toMatchObject({
      response: { code: 'match_result_penalties_required' },
    });
    // leg 2's away side is leg 1's home side: it wins the shoot-out 4-3
    await play(legs[1], 1, 0, { homePenalties: 3, awayPenalties: 4 });
    const final = rows().find((m) => m.round === 2);
    expect(sideOf(final)).toContain(legs[0].homeEntryId);
    expect(sideOf(final)).not.toContain(legs[0].awayEntryId);
  });
});
