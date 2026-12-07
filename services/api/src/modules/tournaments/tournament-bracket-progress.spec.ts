import { AdminTournamentFixturesService } from '../admin-tournaments/admin-tournament-fixtures.service';
import { TournamentWorld } from './test-support/in-memory-tournament-db';
import { buildLeague, confirm, matchesOf } from './test-support/fixtures-world';
import { afterConfirm, beforeReopen } from './tournament-bracket-progress';
import { TournamentStandingsService } from './tournament-standings.service';

// TRN-4B. What confirming and reopening a knockout result does to the bracket, inside one transaction's worth of writes, on a
// 4-team knockout and a 2-leg one (both made by the generator, so the slot text is exactly what it writes).

async function bracket(stage: Record<string, unknown> = {}, teams = 4) {
  const world = new TournamentWorld();
  world.addAdmin('admin-1');
  const prisma = world.prisma();
  const service = new AdminTournamentFixturesService(prisma, new TournamentStandingsService(prisma));
  const l = buildLeague(world, { areas: [['North', teams]], stage: { format: 'knockout', seedingMode: 'by_entry_order', ...stage } });
  await service.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
  const rows = () => matchesOf(world, l.stageId, l.areaIds[0]);
  const ctx = (m: any) => ({ id: m.id, stageId: m.stageId, areaId: m.areaId, tieNumber: m.tieNumber, round: m.round, groupLabel: m.groupLabel });
  const final = () => rows().filter((m) => m.roundLabel === 'Final');
  return { world, prisma, l, rows, ctx, final };
}
const sides = (rows: any[]) => rows.map((m) => [m.homeEntryId, m.awayEntryId, m.homeSlot, m.awaySlot]);
const waiting = (m: any) => [m.homeSlot, m.awaySlot].filter(Boolean);

describe('a knockout result moves the winner on', () => {
  it('confirming the first-round tie puts the winner in the next round’s waiting slot, and doing it twice changes nothing more', async () => {
    const { world, prisma, rows, ctx, final } = await bracket();
    const semi = rows().filter((m) => m.round === 1);
    expect(waiting(final()[0])).toHaveLength(2);
    confirm(world, semi[0].id, 2, 1);
    await afterConfirm(prisma, ctx(semi[0]));
    expect(final()[0].homeEntryId ?? final()[0].awayEntryId).toBe(semi[0].homeEntryId);
    expect(waiting(final()[0])).toHaveLength(1);
    const snapshot = sides(final());
    await afterConfirm(prisma, ctx(semi[0]));
    expect(sides(final())).toEqual(snapshot);
  });

  it('a level tie with no penalties does not go through half-done', async () => {
    const { world, prisma, rows, ctx } = await bracket();
    const semi = rows().filter((m) => m.round === 1)[0];
    confirm(world, semi.id, 1, 1);
    await expect(afterConfirm(prisma, ctx(semi))).rejects.toMatchObject({ response: { code: 'tie_level' } });
  });

  it('penalties decide a level tie', async () => {
    const { world, prisma, rows, ctx, final } = await bracket();
    const semi = rows().filter((m) => m.round === 1)[0];
    confirm(world, semi.id, 1, 1, { homePenalties: 3, awayPenalties: 5, winnerEntryId: semi.awayEntryId });
    await afterConfirm(prisma, ctx(semi));
    expect([final()[0].homeEntryId, final()[0].awayEntryId]).toContain(semi.awayEntryId);
  });

  it('reopening takes the winner back out and restores the waiting text, when the next match has no result', async () => {
    const { world, prisma, rows, ctx, final } = await bracket();
    const semi = rows().filter((m) => m.round === 1)[0];
    const before = sides(final());
    confirm(world, semi.id, 2, 1);
    await afterConfirm(prisma, ctx(semi));
    await beforeReopen(prisma, ctx(semi));
    expect(sides(final())).toEqual(before);
  });

  it('reopening is refused, naming the match, when the next match already has a result', async () => {
    const { world, prisma, rows, ctx, final } = await bracket();
    const [s1, s2] = rows().filter((m) => m.round === 1);
    confirm(world, s1.id, 2, 1);
    await afterConfirm(prisma, ctx(s1));
    confirm(world, s2.id, 0, 1);
    await afterConfirm(prisma, ctx(s2));
    confirm(world, final()[0].id, 1, 0);
    await expect(beforeReopen(prisma, ctx(s1))).rejects.toMatchObject({ response: { code: 'dependent_has_result', matchNumber: final()[0].matchNumber } });
    expect(final()[0].homeEntryId).not.toBeNull();
  });

  it('a changed winner replaces the old one in the next match (reopen, correct, confirm)', async () => {
    const { world, prisma, rows, ctx, final } = await bracket();
    const semi = rows().filter((m) => m.round === 1)[0];
    confirm(world, semi.id, 2, 1);
    await afterConfirm(prisma, ctx(semi));
    await beforeReopen(prisma, ctx(semi));
    confirm(world, semi.id, 0, 3);
    await afterConfirm(prisma, ctx(semi));
    expect([final()[0].homeEntryId, final()[0].awayEntryId]).toContain(semi.awayEntryId);
    expect([final()[0].homeEntryId, final()[0].awayEntryId]).not.toContain(semi.homeEntryId);
  });

  it('confirming the final finishes the stage; reopening it makes the stage run again', async () => {
    const { world, prisma, rows, ctx, final } = await bracket();
    const [s1, s2] = rows().filter((m) => m.round === 1);
    for (const [m, h, a] of [[s1, 1, 0], [s2, 1, 0]] as const) {
      confirm(world, m.id, h, a);
      await afterConfirm(prisma, ctx(m));
    }
    confirm(world, final()[0].id, 2, 0);
    await afterConfirm(prisma, ctx(final()[0]));
    expect(world.stages.find((s) => s.id === final()[0].stageId)?.status).toBe('finished');
    await beforeReopen(prisma, ctx(final()[0]));
    expect(world.stages.find((s) => s.id === final()[0].stageId)?.status).toBe('running');
  });
});

describe('two legs', () => {
  it('only the aggregate of both confirmed legs moves a team on', async () => {
    const { world, prisma, rows, ctx, final } = await bracket({ legs: 2 });
    const tie = rows().filter((m) => m.round === 1 && m.tieNumber === rows().filter((x) => x.round === 1)[0].tieNumber).sort((a, b) => a.leg - b.leg);
    expect(tie).toHaveLength(2);
    confirm(world, tie[0].id, 1, 0);
    await afterConfirm(prisma, ctx(tie[0]));
    expect(waiting(final()[0]).length).toBe(2); // first leg alone decides nothing
    confirm(world, tie[1].id, 0, 0); // the away side of leg 2 is leg 1's home side: aggregate 1-0 to them
    await afterConfirm(prisma, ctx(tie[1]));
    expect([final()[0].homeEntryId, final()[0].awayEntryId]).toContain(tie[0].homeEntryId);
  });
});
