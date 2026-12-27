import { AdminTournamentFixturesService } from '../admin-tournaments/admin-tournament-fixtures.service';
import { AdminTournamentMatchesService } from '../admin-tournaments/admin-tournament-matches.service';
import { TournamentWorld } from './test-support/in-memory-tournament-db';
import { buildLeague, confirm, matchesOf } from './test-support/fixtures-world';
import { afterConfirm, beforeReopen, decidedTieDependents, reopenImpactOf } from './tournament-bracket-progress';
import { TournamentStandingsService } from './tournament-standings.service';

// A29-A (Decision Log #929). The warning the Reopen dialog shows and the guard that refuses a reopen read ONE lookup
// (`decidedTieDependents`), so they cannot disagree. Here: the lookup and `reopenImpactOf` on a 4-team knockout, a 2-leg one, a group
// match and a final, and that the warning's `hasResult` always matches whether `beforeReopen` refuses.

async function setup(stage: Record<string, unknown> = {}, teams = 4) {
  const world = new TournamentWorld();
  world.addAdmin('admin-1');
  const prisma = world.prisma();
  const fixtures = new AdminTournamentFixturesService(prisma, new TournamentStandingsService(prisma));
  const l = buildLeague(world, { areas: [['North', teams]], stage: { format: 'knockout', seedingMode: 'by_entry_order', ...stage } });
  await fixtures.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
  const rows = () => matchesOf(world, l.stageId, l.areaIds[0]) as any[];
  const ctx = (m: any) => ({ id: m.id, stageId: m.stageId, areaId: m.areaId, tieNumber: m.tieNumber, round: m.round, groupLabel: m.groupLabel });
  const impact = (m: any) => reopenImpactOf(world.prisma(), { ...ctx(m), status: m.status });
  const nameOf = (entryId: string) => {
    const entry = world.entries.find((e: any) => e.id === entryId) as any;
    return (world.teams.find((t: any) => t.id === entry.teamId) as any).name;
  };
  const final = () => rows().find((m) => m.roundLabel === 'Final');
  return { world, prisma, l, rows, ctx, impact, nameOf, final };
}

describe('the lookup behind the Reopen guard and the Reopen warning', () => {
  it('a decided tie whose winner is in the final, with no result there: the final, not blocking', async () => {
    const { world, prisma, rows, ctx, final, nameOf, impact } = await setup();
    const s1 = rows().filter((m) => m.round === 1)[0];
    confirm(world, s1.id, 2, 1);
    await afterConfirm(prisma, ctx(s1));

    const dep = await decidedTieDependents(prisma, ctx(s1), 3);
    expect(dep?.winnerEntryId).toBe(s1.homeEntryId);
    expect(dep?.next.map((n) => n.id)).toEqual([final().id]);
    expect(dep?.blocking).toBeUndefined();

    expect(await impact(world.tournamentMatches.find((m) => m.id === s1.id))).toEqual({
      matchNumber: final().matchNumber,
      roundLabel: 'Final',
      winnerName: nameOf(s1.homeEntryId),
      hasResult: false,
    });
  });

  it('the same once the final has a result: hasResult is true, and beforeReopen refuses on that very match', async () => {
    const { world, prisma, rows, ctx, final, impact } = await setup();
    const [s1, s2] = rows().filter((m) => m.round === 1);
    confirm(world, s1.id, 2, 1);
    await afterConfirm(prisma, ctx(s1));
    confirm(world, s2.id, 0, 1);
    await afterConfirm(prisma, ctx(s2));
    confirm(world, final().id, 1, 0);

    const got = await impact(world.tournamentMatches.find((m) => m.id === s1.id));
    expect(got).toMatchObject({ matchNumber: final().matchNumber, roundLabel: 'Final', hasResult: true });
    await expect(beforeReopen(prisma, ctx(s1))).rejects.toMatchObject({ response: { code: 'dependent_has_result', matchNumber: got?.matchNumber } });
  });

  it('whenever the warning says there is no result, the guard lets the reopen through (and the other way round)', async () => {
    const { world, prisma, rows, ctx, final, impact } = await setup();
    const [s1, s2] = rows().filter((m) => m.round === 1);
    confirm(world, s1.id, 2, 1);
    await afterConfirm(prisma, ctx(s1));
    const before = await impact(world.tournamentMatches.find((m) => m.id === s1.id));
    expect(before?.hasResult).toBe(false);
    await expect(beforeReopen(prisma, ctx(s1))).resolves.toBeUndefined();
    // The guard took the winner out again, so there is nothing left to warn about (the match is reopened by the route, not here).
    expect(final().homeEntryId ?? final().awayEntryId).toBeNull();
    confirm(world, s2.id, 1, 0);
    await afterConfirm(prisma, ctx(s2));
    expect((await impact(world.tournamentMatches.find((m) => m.id === s2.id)))?.hasResult).toBe(false);
  });

  it('a tie that is not decided yet has nothing to warn of', async () => {
    const { world, rows, impact, prisma, ctx } = await setup();
    const s1 = rows().filter((m) => m.round === 1)[0];
    expect(await decidedTieDependents(prisma, ctx(s1), 3)).toBeNull(); // no result at all
    confirm(world, s1.id, 1, 1); // level, no penalties: not decided
    expect(await decidedTieDependents(prisma, ctx(s1), 3)).toBeNull();
    expect(await impact(world.tournamentMatches.find((m) => m.id === s1.id))).toBeNull();
  });

  it('a match that is not confirmed has nothing to warn of, even with the winner already placed', async () => {
    const { world, prisma, rows, ctx, impact } = await setup();
    const s1 = rows().filter((m) => m.round === 1)[0];
    confirm(world, s1.id, 2, 1);
    await afterConfirm(prisma, ctx(s1));
    Object.assign(world.tournamentMatches.find((m) => m.id === s1.id) as object, { status: 'result_entered' });
    expect(await impact(world.tournamentMatches.find((m) => m.id === s1.id))).toBeNull();
  });

  it('the final has no next match: nothing to warn of', async () => {
    const { world, prisma, rows, ctx, final, impact } = await setup();
    const [s1, s2] = rows().filter((m) => m.round === 1);
    for (const m of [s1, s2]) {
      confirm(world, m.id, 1, 0);
      await afterConfirm(prisma, ctx(m));
    }
    confirm(world, final().id, 2, 0);
    await afterConfirm(prisma, ctx(final()));
    expect((await decidedTieDependents(prisma, ctx(final()), 3))?.next).toEqual([]);
    expect(await impact(world.tournamentMatches.find((m) => m.id === final().id))).toBeNull();
  });

  it('a group match has nothing to warn of', async () => {
    const world = new TournamentWorld();
    world.addAdmin('admin-1');
    const prisma = world.prisma();
    const fixtures = new AdminTournamentFixturesService(prisma, new TournamentStandingsService(prisma));
    const l = buildLeague(world, { areas: [['North', 4]], stage: { format: 'round_robin' } });
    await fixtures.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const m = matchesOf(world, l.stageId, l.areaIds[0])[0] as any;
    confirm(world, m.id, 2, 0);
    expect(m.tieNumber).toBeNull();
    expect(await decidedTieDependents(prisma, { id: m.id, stageId: m.stageId, areaId: m.areaId, tieNumber: null, round: m.round, groupLabel: m.groupLabel }, 3)).toBeNull();
    expect(await reopenImpactOf(prisma, { id: m.id, stageId: m.stageId, areaId: m.areaId, tieNumber: null, round: m.round, groupLabel: m.groupLabel, status: 'confirmed' })).toBeNull();
  });
});

describe('two legs', () => {
  it('nothing to warn of until the second leg decides the tie; then either leg names the final', async () => {
    const { world, prisma, rows, ctx, final, impact } = await setup({ legs: 2 });
    const first = rows().filter((m) => m.round === 1)[0];
    const tie = rows().filter((m) => m.round === 1 && m.tieNumber === first.tieNumber).sort((a, b) => a.leg - b.leg);
    expect(tie).toHaveLength(2);
    confirm(world, tie[0].id, 1, 0);
    await afterConfirm(prisma, ctx(tie[0]));
    expect(await impact(world.tournamentMatches.find((m) => m.id === tie[0].id))).toBeNull();
    confirm(world, tie[1].id, 0, 0);
    await afterConfirm(prisma, ctx(tie[1]));
    for (const leg of tie) {
      expect(await impact(world.tournamentMatches.find((m) => m.id === leg.id))).toMatchObject({ matchNumber: final().matchNumber, roundLabel: 'Final', hasResult: false });
    }
  });
});

describe('the match detail carries reopenImpact', () => {
  it('detail() sends the field from the same lookup, and nothing else about the later match', async () => {
    const { world, prisma, rows, ctx, final, nameOf } = await setup();
    const s1 = rows().filter((m) => m.round === 1)[0];
    confirm(world, s1.id, 2, 1);
    await afterConfirm(prisma, ctx(s1));
    const service = new AdminTournamentMatchesService(prisma, { clearanceOf: () => 'cleared' } as never, { read: async () => [] } as never, world.clock as never);
    const out = await service.detail('trn-1', s1.id);
    expect(out.reopenImpact).toEqual({ matchNumber: final().matchNumber, roundLabel: 'Final', winnerName: nameOf(s1.homeEntryId), hasResult: false });
    expect(Object.keys(out.reopenImpact ?? {}).sort()).toEqual(['hasResult', 'matchNumber', 'roundLabel', 'winnerName']);
    const other = rows().filter((m) => m.round === 1)[1];
    expect((await service.detail('trn-1', other.id)).reopenImpact).toBeNull(); // not confirmed
  });
});
