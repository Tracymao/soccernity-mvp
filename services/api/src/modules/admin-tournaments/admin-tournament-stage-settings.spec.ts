import { TournamentWorld } from '../tournaments/test-support/in-memory-tournament-db';
import { buildLeague } from '../tournaments/test-support/fixtures-world';
import { resolveStageSettings } from '../tournaments/tournament-stage-settings';
import { STAGE_DEFAULTS } from '../tournaments/tournament-stage.constants';
import { AdminTournamentsService } from './admin-tournaments.service';

// TRN-4B, stage 1. A stage's settings are the superadmin's, null clears one back to its default, and what decides the shape of the
// fixtures is locked once the stage has matches.

function setup(stage: Record<string, unknown> = { format: 'groups_knockout' }, tournament: Record<string, unknown> = {}) {
  const world = new TournamentWorld();
  world.addAdmin('admin-1');
  const service = new AdminTournamentsService(world.prisma(), world.clock);
  const l = buildLeague(world, { areas: [['North', 6]], stage, status: 'open', tournament });
  return { world, service, l };
}
const errorOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return { status: e.getStatus?.(), body: e.getResponse?.() };
  }
  throw new Error('expected a refusal');
};
const stageOf = (world: TournamentWorld, id: string) => world.stages.find((s) => s.id === id) as Record<string, any>;

describe('a stage’s settings', () => {
  it('start unset: the detail shows null for what nobody set and the defaults the stage will use', async () => {
    const { service, l } = setup();
    const t: any = await service.detail(l.tournamentId);
    expect(t.stages[0].settings.pointsWin).toBeNull();
    expect(t.stages[0].resolvedSettings).toMatchObject({
      pointsWin: STAGE_DEFAULTS.pointsWin,
      pointsDraw: STAGE_DEFAULTS.pointsDraw,
      pointsLoss: STAGE_DEFAULTS.pointsLoss,
      tieBreakers: STAGE_DEFAULTS.tieBreakers,
      seedingMode: STAGE_DEFAULTS.seedingMode,
      walkoverScore: STAGE_DEFAULTS.walkoverScore,
    });
  });

  it('a superadmin sets them in an open tournament, audited by field name only', async () => {
    const { world, service, l } = setup();
    await service.updateStage('admin-1', l.tournamentId, l.stageId, { pointsWin: 2, pointsDraw: 1, groupCount: 3, tieBreakers: ['wins', 'goals_for'], seedingMode: 'by_entry_order' }, 'superadmin');
    expect(stageOf(world, l.stageId)).toMatchObject({ pointsWin: 2, pointsDraw: 1, groupCount: 3, tieBreakers: ['wins', 'goals_for'], seedingMode: 'by_entry_order' });
    expect(world.logs.at(-1)).toMatchObject({ action: 'tournament.stage_updated', notes: `stage=${l.stageId} fields=pointsWin,pointsDraw,groupCount,tieBreakers,seedingMode` });
  });

  it('the admin role passes as a superadmin, and an editor is refused (and nothing changes)', async () => {
    const { world, service, l } = setup();
    await service.updateStage('admin-1', l.tournamentId, l.stageId, { pointsWin: 5 }, 'admin');
    expect(stageOf(world, l.stageId).pointsWin).toBe(5);
    for (const role of ['editor', 'moderator', 'tournament_coordinator', undefined]) {
      const e = await errorOf(service.updateStage('admin-1', l.tournamentId, l.stageId, { pointsWin: 9 }, role));
      expect(e).toMatchObject({ status: 403, body: { code: 'tournament_stage_settings_superadmin_only' } });
    }
    expect(stageOf(world, l.stageId).pointsWin).toBe(5);
  });

  it('an editor can still rename a stage in a draft (TRN-2A, unchanged)', async () => {
    const world = new TournamentWorld();
    world.addAdmin('admin-1');
    const service = new AdminTournamentsService(world.prisma(), world.clock);
    const l = buildLeague(world, { areas: [['North', 2]], status: 'draft' });
    await service.updateStage('admin-1', l.tournamentId, l.stageId, { name: 'Renamed' }, 'editor');
    expect(stageOf(world, l.stageId).name).toBe('Renamed');
  });

  it('null clears a setting back to the default', async () => {
    const { world, service, l } = setup();
    await service.updateStage('admin-1', l.tournamentId, l.stageId, { pointsWin: 2 }, 'superadmin');
    await service.updateStage('admin-1', l.tournamentId, l.stageId, { pointsWin: null }, 'superadmin');
    expect(stageOf(world, l.stageId).pointsWin).toBeNull();
    await service.updateStage('admin-1', l.tournamentId, l.stageId, { tieBreakers: ['wins'] }, 'superadmin');
    await service.updateStage('admin-1', l.tournamentId, l.stageId, { tieBreakers: null }, 'superadmin');
    expect(resolveStageSettings(stageOf(world, l.stageId)).tieBreakers).toEqual(STAGE_DEFAULTS.tieBreakers);
  });

  it.each([
    ['an unknown tie-break code', { tieBreakers: ['goal_difference', 'coin_toss'] }, 'stage_tie_break_unknown'],
    ['a repeated tie-break code', { tieBreakers: ['wins', 'wins'] }, 'stage_setting_invalid'],
    ['points far out of range', { pointsWin: 9999 }, 'stage_setting_invalid'],
    ['negative points', { pointsLoss: -1 }, 'stage_setting_invalid'],
    ['a group size of one', { groupSize: 1 }, 'stage_setting_invalid'],
    ['more than two qualifiers from a knockout', { qualifiersPerArea: 9 }, null],
  ])('refuses %s', async (_name, input, code) => {
    const { world, service, l } = setup(_name.includes('knockout') ? { format: 'knockout' } : { format: 'groups_knockout' });
    const e: any = await errorOf(service.updateStage('admin-1', l.tournamentId, l.stageId, input as never, 'superadmin'));
    expect(e.status).toBe(400);
    if (code) expect(e.body.code).toBe(code);
    expect(Object.keys(stageOf(world, l.stageId)).filter((k) => Object.keys(input).includes(k) && stageOf(world, l.stageId)[k] != null)).toEqual([]);
  });

  it('a group setting is refused on a stage that has no groups', async () => {
    const { service, l } = setup({ format: 'round_robin' });
    expect(await errorOf(service.updateStage('admin-1', l.tournamentId, l.stageId, { groupCount: 2 }, 'superadmin'))).toMatchObject({ status: 400, body: { code: 'stage_setting_not_for_format' } });
  });

  it('the fixture-shaping settings are locked once the stage has matches, but points and tie-breaks are not', async () => {
    const { world, service, l } = setup();
    world.tournamentMatches.push({ id: 'm1', tournamentId: l.tournamentId, stageId: l.stageId, areaId: l.areaIds[0], status: 'scheduled' });
    expect(await errorOf(service.updateStage('admin-1', l.tournamentId, l.stageId, { groupCount: 2 }, 'superadmin'))).toMatchObject({ status: 409, body: { code: 'stage_settings_locked_by_fixtures' } });
    expect(await errorOf(service.updateStage('admin-1', l.tournamentId, l.stageId, { seedingMode: 'manual' }, 'superadmin'))).toMatchObject({ status: 409 });
    await service.updateStage('admin-1', l.tournamentId, l.stageId, { pointsWin: 2, tieBreakers: ['wins'], walkoverScore: 2 }, 'superadmin');
    expect(stageOf(world, l.stageId)).toMatchObject({ pointsWin: 2, walkoverScore: 2 });
  });

  it('who goes through cannot change once teams have been advanced', async () => {
    const { world, service, l } = setup();
    world.stageAdvances.push({ id: 'a1', stageId: l.stageId, areaId: l.areaIds[0], entryId: l.entries[0][0], fromPosition: 1, groupLabel: null });
    expect(await errorOf(service.updateStage('admin-1', l.tournamentId, l.stageId, { qualifiersPerGroup: 1 }, 'superadmin'))).toMatchObject({ status: 409, body: { code: 'stage_settings_locked_by_progression' } });
  });

  it('a finished or cancelled tournament takes no settings change', async () => {
    for (const status of ['finished', 'cancelled']) {
      const { service, l } = setup({ format: 'groups_knockout' }, { status });
      expect(await errorOf(service.updateStage('admin-1', l.tournamentId, l.stageId, { pointsWin: 2 }, 'superadmin'))).toMatchObject({ status: 409, body: { code: 'tournament_not_editable' } });
    }
  });

  it('the name, scope and format still cannot change outside a draft', async () => {
    const { service, l } = setup();
    expect(await errorOf(service.updateStage('admin-1', l.tournamentId, l.stageId, { name: 'x' }, 'superadmin'))).toMatchObject({ status: 409, body: { code: 'tournament_stages_locked' } });
  });
});

describe('excludeWithdrawnFromTables', () => {
  it('defaults to false, and only a superadmin sets it', async () => {
    const { world, service, l } = setup();
    expect(((await service.detail(l.tournamentId)) as any).excludeWithdrawnFromTables).toBeFalsy();
    expect(await errorOf(service.update('admin-1', l.tournamentId, { excludeWithdrawnFromTables: true }, 'editor'))).toMatchObject({ status: 403 });
    await service.update('admin-1', l.tournamentId, { excludeWithdrawnFromTables: true }, 'superadmin');
    expect(world.tournaments.find((t) => t.id === l.tournamentId)?.excludeWithdrawnFromTables).toBe(true);
    expect(((await service.detail(l.tournamentId)) as any).excludeWithdrawnFromTables).toBe(true);
  });
});
