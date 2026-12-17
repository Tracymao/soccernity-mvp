import { TournamentWorld } from '../tournaments/test-support/in-memory-tournament-db';
import { playerWorld } from '../tournaments/test-support/player-world';
import { AdminTournamentsService } from './admin-tournaments.service';

// TRN-2A. The admin service against an in-memory database. Two differently shaped tournaments are used throughout so
// no test depends on a particular count, place or format: SMALL has 3 areas and 1 stage, LARGE has 20 areas and 2.

const SMALL_AREAS = ['Zone 1', 'Zone 2', 'Zone 3'];
const LARGE_AREAS = Array.from({ length: 20 }, (_, i) => `Ward ${i + 1}`);
const stage = (name: string, scope: 'per_area' | 'overall' = 'per_area', format: 'knockout' | 'groups_knockout' | 'round_robin' = 'knockout') => ({
  name,
  scope,
  format,
});
const base = { name: 'Test Cup', country: 'GB', timezone: 'Europe/London', maxAgeYears: 16 };

function setup() {
  const world = new TournamentWorld();
  world.addAdmin('admin-1');
  const service = new AdminTournamentsService(world.prisma(), world.clock);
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

describe('AdminTournamentsService: create', () => {
  it('creates a draft with its areas and stages in one go (small shape)', async () => {
    const { world, service } = setup();
    const t = await service.create('admin-1', {
      ...base,
      country: 'ng',
      regionName: ' Some Region ',
      areaLabel: 'Council',
      startDate: '2027-02-01',
      areas: SMALL_AREAS,
      stages: [stage('Qualifier')],
    });
    expect(t).toMatchObject({
      status: 'draft',
      country: 'NG',
      regionName: 'Some Region',
      areaLabel: 'Council',
      maxAgeYears: 16,
      startDate: '2027-02-01',
      registrationOpen: false,
    });
    expect(t.areas.map((a) => [a.name, a.position])).toEqual([['Zone 1', 0], ['Zone 2', 1], ['Zone 3', 2]]);
    expect(t.stages).toHaveLength(1);
    expect(world.logs).toMatchObject([{ action: 'tournament.created', targetType: 'tournament', adminId: 'admin-1', notes: 'areas=3 stages=1' }]);
  });

  it('creates a differently shaped tournament (20 areas, 2 stages, another country and label)', async () => {
    const { service } = setup();
    const t = await service.create('admin-1', {
      ...base,
      country: 'KE',
      timezone: 'Africa/Nairobi',
      maxAgeYears: 20,
      areas: LARGE_AREAS,
      stages: [stage('Group stage', 'per_area', 'groups_knockout'), stage('Final round', 'overall', 'round_robin')],
    });
    expect(t.areas).toHaveLength(20);
    expect(t.stages.map((s) => [s.name, s.scope, s.format, s.status])).toEqual([
      ['Group stage', 'per_area', 'groups_knockout', 'pending'],
      ['Final round', 'overall', 'round_robin', 'pending'],
    ]);
    expect(t.areaLabel).toBe('Area'); // the default label, replaced by the admin when they have their own word
    expect(t.startDate).toBeNull();
  });

  it('with no areas and no stages creates none: the API assumes nothing', async () => {
    const { service } = setup();
    const t = await service.create('admin-1', base);
    expect(t.areas).toEqual([]);
    expect(t.stages).toEqual([]);
  });

  it.each([
    ['an unknown country code', { country: 'ZZ' }, 'tournament_country_invalid'],
    ['a timezone that is not an IANA name', { timezone: 'Mars/Base' }, 'tournament_timezone_invalid'],
    ['a start date that is not a real day', { startDate: '2027-02-30' }, 'tournament_start_date_invalid'],
    ['a start date that is today', { startDate: '2026-12-05' }, 'tournament_start_date_not_future'],
    ['a start date in the past', { startDate: '2026-01-01' }, 'tournament_start_date_not_future'],
    ['the same area twice, ignoring case', { areas: ['North', 'north'] }, 'tournament_area_duplicate'],
    ['more than 200 areas', { areas: Array.from({ length: 201 }, (_, i) => `A${i}`) }, 'tournament_too_many_areas'],
  ])('refuses %s and stores nothing', async (_label, over, code) => {
    const { world, service } = setup();
    const refused = await errorOf(service.create('admin-1', { ...base, ...over }));
    expect(refused.status).toBe(400);
    expect(refused.body.code).toBe(code);
    expect(world.tournaments).toEqual([]);
    expect(world.logs).toEqual([]);
  });

  it('judges "in the future" in the tournament’s own timezone', async () => {
    const { world, service } = setup();
    // 23:30 UTC on the 5th is already 00:30 on the 6th in a UTC+1 zone, but still the 5th in London. So the 6th is
    // today (not the future) in one and tomorrow in the other.
    world.now = new Date('2026-12-05T23:30:00Z');
    await expect(service.create('admin-1', { ...base, timezone: 'Africa/Lagos', startDate: '2026-12-06' })).rejects.toBeDefined();
    await expect(service.create('admin-1', { ...base, timezone: 'Europe/London', startDate: '2026-12-06' })).resolves.toBeDefined();
  });
});

describe('AdminTournamentsService: update', () => {
  it('changes the editable fields and logs their names, never their values', async () => {
    const { world, service } = setup();
    world.seed('t1', 'open', SMALL_AREAS, 1);
    const t = await service.update('admin-1', 't1', {
      name: 'Renamed',
      regionName: '  New Region ',
      areaLabel: 'District',
      timezone: 'Africa/Lagos',
      maxAgeYears: 18,
      startDate: '2027-06-01',
    });
    expect(t).toMatchObject({ name: 'Renamed', regionName: 'New Region', areaLabel: 'District', timezone: 'Africa/Lagos', maxAgeYears: 18, startDate: '2027-06-01' });
    expect(world.logs[0]).toMatchObject({ action: 'tournament.updated', notes: 'fields=name,regionName,areaLabel,timezone,maxAgeYears,startDate' });
  });

  it('clears the region with null', async () => {
    const { world, service } = setup();
    world.seed('t1', 'draft', LARGE_AREAS, 2, { regionName: 'Somewhere' });
    expect((await service.update('admin-1', 't1', { regionName: null })).regionName).toBeNull();
  });

  it('needs a start date in the future, but re-sending the date it already has is not a change', async () => {
    const { world, service } = setup();
    world.seed('t1', 'open', SMALL_AREAS, 1, { startDate: new Date('2026-12-01T00:00:00Z') }); // already passed
    expect((await errorOf(service.update('admin-1', 't1', { startDate: '2026-12-02' }))).body.code).toBe('tournament_start_date_not_future');
    await expect(service.update('admin-1', 't1', { startDate: '2026-12-01', name: 'Same date' })).resolves.toMatchObject({ startDate: '2026-12-01' });
  });

  it('changes the start date and the age limit after entries exist (phase 3 must re-check eligibility)', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL_AREAS, 1);
    world.addUser('o1');
    world.addTeam('team1', 'o1');
    world.addEntry('t1', 'team1', a, 'approved');
    await expect(service.update('admin-1', 't1', { startDate: '2027-09-01', maxAgeYears: 14 })).resolves.toMatchObject({ startDate: '2027-09-01', maxAgeYears: 14 });
  });

  describe('the age limit once players are registered', () => {
    // t17 (limit 17, start 2027-06-10): 'kid' is 15 and 'edge' is 17 on the start date. t30 (limit 30): 'ad' is 29 and 'thirty' is 30.
    const withPlayers = () => {
      const w = playerWorld();
      const admin = new AdminTournamentsService(w.prisma, w.world.clock, undefined, w.world.dobEncryption() as never);
      return { ...w, admin };
    };
    const reason = 'tournament_age_limit_locked';

    it('refuses to lower it when a registered player would be left out: a coded 409 that names nobody', async () => {
      const s = withPlayers();
      s.world.addPlayer('t17', s.e17, 'edge');
      const err = await errorOf(s.admin.update('admin-1', 't17', { maxAgeYears: 16 }));
      expect(err.status).toBe(409);
      expect(err.body.code).toBe(reason);
      expect(JSON.stringify(err.body)).not.toMatch(/edge|Real Kid|\b17\b|1\b players/);
      expect(s.world.tournaments.find((t) => t.id === 't17')!.maxAgeYears).toBe(17);
      expect(s.world.logs).toEqual([]);
    });

    it('lets it be lowered when nobody registered is left out', async () => {
      const s = withPlayers();
      s.world.addPlayer('t17', s.e17, 'kid');
      await expect(s.admin.update('admin-1', 't17', { maxAgeYears: 16 })).resolves.toMatchObject({ maxAgeYears: 16 });
    });

    it('the limit is the player\'s age on the start date: the same age is still inside, one year more is out', async () => {
      const inside = withPlayers();
      inside.world.addPlayer('t30', inside.e30, 'ad'); // 29 on the start date
      await expect(inside.admin.update('admin-1', 't30', { maxAgeYears: 29 })).resolves.toMatchObject({ maxAgeYears: 29 });
      const out = withPlayers();
      out.world.addPlayer('t30', out.e30, 'thirty'); // 30 on the start date
      expect((await errorOf(out.admin.update('admin-1', 't30', { maxAgeYears: 29 }))).body.code).toBe(reason);
    });

    it('lets it be raised, or sent again unchanged, whoever is registered', async () => {
      const s = withPlayers();
      s.world.addPlayer('t30', s.e30, 'thirty');
      await expect(s.admin.update('admin-1', 't30', { maxAgeYears: 35 })).resolves.toMatchObject({ maxAgeYears: 35 });
      await expect(s.admin.update('admin-1', 't30', { maxAgeYears: 35, name: 'Same limit' })).resolves.toMatchObject({ maxAgeYears: 35 });
    });

    it('a person who was removed no longer counts', async () => {
      const s = withPlayers();
      s.world.addPlayer('t17', s.e17, 'edge', { removedAt: s.world.now });
      await expect(s.admin.update('admin-1', 't17', { maxAgeYears: 16 })).resolves.toMatchObject({ maxAgeYears: 16 });
    });

    it('changing something else is never blocked by the players', async () => {
      const s = withPlayers();
      s.world.addPlayer('t17', s.e17, 'edge');
      await expect(s.admin.update('admin-1', 't17', { name: 'New name' })).resolves.toMatchObject({ name: 'New name' });
    });

    it('with players registered and no way to read their dates of birth, a lower limit is refused rather than guessed', async () => {
      const s = withPlayers();
      s.world.addPlayer('t17', s.e17, 'kid');
      const blind = new AdminTournamentsService(s.prisma, s.world.clock);
      expect((await errorOf(blind.update('admin-1', 't17', { maxAgeYears: 16 }))).body.code).toBe(reason);
    });

    it('a date of birth that cannot be read counts as left out', async () => {
      const s = withPlayers();
      s.world.addPlayer('t17', s.e17, 'kid');
      s.world.users.find((u) => u.id === 'kid')!.dateOfBirth = 'not-readable';
      expect((await errorOf(s.admin.update('admin-1', 't17', { maxAgeYears: 16 }))).body.code).toBe(reason);
    });

    it('is checked against the new start date when both change together', async () => {
      const s = withPlayers();
      s.world.addPlayer('t30', s.e30, 'thirty'); // 30 on 2027-06-10, 31 from 2027-06-11
      await s.admin.update('admin-1', 't30', { maxAgeYears: 35 });
      expect((await errorOf(s.admin.update('admin-1', 't30', { maxAgeYears: 30, startDate: '2027-06-20' }))).body.code).toBe(reason);
      await expect(s.admin.update('admin-1', 't30', { maxAgeYears: 30 })).resolves.toMatchObject({ maxAgeYears: 30 });
    });

    it('reads a long list of players in pages and still finds the one who is left out', async () => {
      const s = withPlayers();
      for (let i = 0; i < 205; i++) {
        s.world.addPerson(`k${i}`, { dob: '2012-05-05', minor: true, username: `k_${i}`, guardianEmail: `g${i}@example.test` });
        s.world.addPlayer('t17', s.e17, `k${i}`);
      }
      s.world.addPlayer('t17', s.e17, 'edge');
      expect((await errorOf(s.admin.update('admin-1', 't17', { maxAgeYears: 16 }))).body.code).toBe(reason);
    });
  });

  it.each([['startDate', { startDate: '2027-09-01' }], ['maxAgeYears', { maxAgeYears: 14 }], ['timezone', { timezone: 'Europe/Paris' }]])(
    'refuses %s once the tournament is running, and finished or cancelled tournaments take no change at all',
    async (_f, patch) => {
      const { world, service } = setup();
      world.seed('run', 'running', LARGE_AREAS, 2);
      world.seed('fin', 'finished', SMALL_AREAS, 1);
      world.seed('can', 'cancelled', SMALL_AREAS, 1);
      expect((await errorOf(service.update('admin-1', 'run', patch))).body.code).toBe('tournament_locked');
      expect((await errorOf(service.update('admin-1', 'fin', { name: 'x' }))).body.code).toBe('tournament_not_editable');
      expect((await errorOf(service.update('admin-1', 'can', { name: 'x' }))).body.code).toBe('tournament_not_editable');
    },
  );

  it('still lets a running tournament be renamed', async () => {
    const { world, service } = setup();
    world.seed('run', 'running', SMALL_AREAS, 1);
    expect((await service.update('admin-1', 'run', { name: 'Better name' })).name).toBe('Better name');
  });

  it('changes the country only while it is a draft with no entries', async () => {
    const { world, service } = setup();
    world.seed('d', 'draft', SMALL_AREAS, 1);
    const [a] = world.seed('o', 'open', LARGE_AREAS, 2);
    expect((await service.update('admin-1', 'd', { country: 'fr' })).country).toBe('FR');
    expect((await errorOf(service.update('admin-1', 'o', { country: 'FR' }))).body.code).toBe('tournament_country_locked');
    // a draft that somehow has an entry
    world.addUser('o1');
    world.addTeam('team1', 'o1');
    world.addEntry('d', 'team1', world.areas.find((x) => x.tournamentId === 'd')!.id);
    expect((await errorOf(service.update('admin-1', 'd', { country: 'DE' }))).body.code).toBe('tournament_country_locked');
    expect(a).toBeDefined();
  });

  it('refuses an empty change and an unknown tournament', async () => {
    const { world, service } = setup();
    world.seed('t1', 'draft', SMALL_AREAS, 1);
    expect((await errorOf(service.update('admin-1', 't1', {}))).status).toBe(400);
    expect((await errorOf(service.update('admin-1', 'nope', { name: 'x' }))).status).toBe(404);
  });
});

describe('AdminTournamentsService: start (TRN-4A follow-up)', () => {
  it('starts an open tournament: status running, registration no longer open, one audit row', async () => {
    const { world, service } = setup();
    world.seed('t1', 'open', LARGE_AREAS, 2);
    const t = await service.start('admin-1', 't1');
    expect(t.status).toBe('running');
    expect(t.registrationOpen).toBe(false);
    expect(world.logs.map((l) => l.action)).toEqual(['tournament.started']);
  });

  it.each(['draft', 'running', 'finished', 'cancelled'])('refuses a tournament that is %s (409) and writes nothing', async (status) => {
    const { world, service } = setup();
    world.seed('t1', status, LARGE_AREAS, 2);
    const refused = await errorOf(service.start('admin-1', 't1'));
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ code: 'tournament_not_open', from: status });
    expect(world.tournaments[0].status).toBe(status);
    expect(world.logs).toEqual([]);
  });

  it('404s for a tournament that does not exist', async () => {
    const { service } = setup();
    expect((await errorOf(service.start('admin-1', 'nope'))).status).toBe(404);
  });
});

describe('AdminTournamentsService: open', () => {
  it.each([
    ['LARGE', LARGE_AREAS, 2],
    ['SMALL', SMALL_AREAS, 1],
  ])('opens a draft that has a start date, an area and a stage (%s)', async (_n, areas, stages) => {
    const { world, service } = setup();
    world.seed('t1', 'draft', areas, stages);
    const t = await service.open('admin-1', 't1');
    expect(t.status).toBe('open');
    expect(t.registrationOpen).toBe(true);
    expect(world.logs.map((l) => l.action)).toEqual(['tournament.opened']);
  });

  it('is refused without a start date, without an area, without a stage, and says everything that is missing', async () => {
    const { world, service } = setup();
    world.addTournament('empty', { startDate: null });
    const refused = await errorOf(service.open('admin-1', 'empty'));
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ code: 'tournament_not_ready', missing: ['start_date', 'area', 'stage'] });
    expect(world.tournaments[0].status).toBe('draft');
    expect(world.logs).toEqual([]);

    world.seed('no-stage', 'draft', SMALL_AREAS, 0);
    expect((await errorOf(service.open('admin-1', 'no-stage'))).body.missing).toEqual(['stage']);
    world.addTournament('no-area');
    world.addStage('no-area');
    expect((await errorOf(service.open('admin-1', 'no-area'))).body.missing).toEqual(['area']);
    world.seed('no-date', 'draft', SMALL_AREAS, 1, { startDate: null });
    expect((await errorOf(service.open('admin-1', 'no-date'))).body.missing).toEqual(['start_date']);
  });

  it('is refused when the start date has already passed', async () => {
    const { world, service } = setup();
    world.seed('late', 'draft', SMALL_AREAS, 1, { startDate: new Date('2026-12-01T00:00:00Z') });
    expect((await errorOf(service.open('admin-1', 'late'))).body.missing).toEqual(['start_date_in_future']);
  });

  it('only a draft can be opened', async () => {
    const { world, service } = setup();
    for (const status of ['open', 'running', 'finished', 'cancelled']) {
      world.seed(status, status, SMALL_AREAS, 1);
      expect((await errorOf(service.open('admin-1', status))).body.code).toBe('tournament_not_draft');
    }
  });
});

describe('AdminTournamentsService: registration window', () => {
  it('closes and reopens registration without changing the status, and a repeat writes no audit row', async () => {
    const { world, service } = setup();
    world.seed('t1', 'open', SMALL_AREAS, 1);
    let t = await service.closeRegistration('admin-1', 't1');
    expect(t).toMatchObject({ status: 'open', registrationOpen: false });
    expect(t.registrationClosedAt).toEqual(world.now);
    await service.closeRegistration('admin-1', 't1');
    t = await service.reopenRegistration('admin-1', 't1');
    expect(t).toMatchObject({ status: 'open', registrationClosedAt: null, registrationOpen: true });
    await service.reopenRegistration('admin-1', 't1');
    expect(world.logs.map((l) => l.action)).toEqual(['tournament.registration_closed', 'tournament.registration_reopened']);
  });

  it('only while the tournament is open', async () => {
    const { world, service } = setup();
    world.seed('d', 'draft', SMALL_AREAS, 1);
    world.seed('r', 'running', SMALL_AREAS, 1);
    expect((await errorOf(service.closeRegistration('admin-1', 'd'))).body.code).toBe('tournament_not_open');
    expect((await errorOf(service.reopenRegistration('admin-1', 'r'))).body.code).toBe('tournament_not_open');
  });
});

describe('AdminTournamentsService: cancel', () => {
  it.each(['draft', 'open', 'running'])('cancels a %s tournament and withdraws every entry still in play, in one transaction', async (status) => {
    const { world, service } = setup();
    const areas = world.seed('t1', status, LARGE_AREAS, 2);
    ['a', 'b', 'c', 'd'].forEach((u) => {
      world.addUser(`o-${u}`);
      world.addTeam(`team-${u}`, `o-${u}`);
    });
    world.addEntry('t1', 'team-a', areas[0], 'submitted');
    world.addEntry('t1', 'team-b', areas[1], 'approved');
    world.addEntry('t1', 'team-c', areas[1], 'rejected', { decisionNote: 'no' });
    world.addEntry('t1', 'team-d', areas[2], 'withdrawn');
    const t = await service.cancel('admin-1', 't1');
    expect(t.status).toBe('cancelled');
    expect(t.cancelledAt).toEqual(world.now);
    expect(world.entries.map((e) => e.status)).toEqual(['withdrawn', 'withdrawn', 'rejected', 'withdrawn']);
    expect(world.logs).toMatchObject([{ action: 'tournament.cancelled', notes: `from=${status} entriesWithdrawn=2` }]);
  });

  it('refuses a finished tournament and treats a second cancel as already done', async () => {
    const { world, service } = setup();
    world.seed('fin', 'finished', SMALL_AREAS, 1);
    world.seed('t1', 'open', SMALL_AREAS, 1);
    expect((await errorOf(service.cancel('admin-1', 'fin'))).body.code).toBe('tournament_finished');
    await service.cancel('admin-1', 't1');
    await service.cancel('admin-1', 't1');
    expect(world.logs).toHaveLength(1);
  });
});

describe('AdminTournamentsService: areas', () => {
  it('adds one name or a pasted list while draft or open, after the existing ones', async () => {
    const { world, service } = setup();
    world.seed('d', 'draft', SMALL_AREAS, 1);
    world.seed('o', 'open', LARGE_AREAS, 2);
    expect((await service.addAreas('admin-1', 'd', { names: ['Zone 4'] })).areas.map((a) => a.position)).toEqual([0, 1, 2, 3]);
    const t = await service.addAreas('admin-1', 'o', { names: ['Ward 21', 'Ward 22'] });
    expect(t.areas).toHaveLength(22);
    expect(t.areas[21]).toMatchObject({ name: 'Ward 22', position: 21 });
    expect(world.logs.map((l) => l.notes)).toEqual(['added=1', 'added=2']);
  });

  it('refuses a name that exists already (any case) and a name repeated in the paste, adding nothing', async () => {
    const { world, service } = setup();
    world.seed('t1', 'draft', SMALL_AREAS, 1);
    expect((await errorOf(service.addAreas('admin-1', 't1', { names: ['New one', 'ZONE 2'] }))).status).toBe(409);
    expect((await errorOf(service.addAreas('admin-1', 't1', { names: ['New one', 'new ONE'] }))).status).toBe(400);
    expect(world.areas).toHaveLength(3);
  });

  it('stops at 200 areas, however they arrive', async () => {
    const { world, service } = setup();
    world.seed('t1', 'draft', Array.from({ length: 199 }, (_, i) => `A${i}`), 1);
    await service.addAreas('admin-1', 't1', { names: ['One more'] });
    expect((await errorOf(service.addAreas('admin-1', 't1', { names: ['Too many'] }))).body.code).toBe('tournament_too_many_areas');
  });

  it('adds and deletes only while draft or open', async () => {
    const { world, service } = setup();
    const [a] = world.seed('r', 'running', SMALL_AREAS, 1);
    expect((await errorOf(service.addAreas('admin-1', 'r', { names: ['x'] }))).body.code).toBe('tournament_areas_locked');
    expect((await errorOf(service.deleteArea('admin-1', 'r', a))).body.code).toBe('tournament_areas_locked');
  });

  it('renames (not into another’s name) and reorders any time before running; the others move to make room', async () => {
    const { world, service } = setup();
    const ids = world.seed('o', 'open', LARGE_AREAS, 2);
    const t = await service.updateArea('admin-1', 'o', ids[19], { position: 0, name: 'First ward' });
    expect(t.areas.slice(0, 3).map((a) => [a.name, a.position])).toEqual([['First ward', 0], ['Ward 1', 1], ['Ward 2', 2]]);
    expect(t.areas.map((a) => a.position)).toEqual(Array.from({ length: 20 }, (_, i) => i));
    expect((await errorOf(service.updateArea('admin-1', 'o', ids[1], { name: 'WARD 3' }))).body.code).toBe('tournament_area_duplicate');
    // moving past the end puts it last
    expect((await service.updateArea('admin-1', 'o', ids[0], { position: 500 })).areas[19].name).toBe('Ward 1');
    world.seed('r', 'running', SMALL_AREAS, 1);
    const running = world.areas.find((a) => a.tournamentId === 'r')!.id;
    expect((await errorOf(service.updateArea('admin-1', 'r', running, { name: 'x' }))).body.code).toBe('tournament_areas_locked');
  });

  it('keeps the same name when only the case is changed (it is not a clash with itself)', async () => {
    const { world, service } = setup();
    const ids = world.seed('t1', 'draft', SMALL_AREAS, 1);
    expect((await service.updateArea('admin-1', 't1', ids[0], { name: 'zone 1' })).areas[0].name).toBe('zone 1');
  });

  it('refuses to delete an area that has any entry, whatever its status, and deletes an empty one', async () => {
    const { world, service } = setup();
    const ids = world.seed('o', 'open', SMALL_AREAS, 1);
    world.addUser('o1');
    world.addTeam('team1', 'o1');
    world.addEntry('o', 'team1', ids[0], 'withdrawn');
    const refused = await errorOf(service.deleteArea('admin-1', 'o', ids[0]));
    expect(refused).toMatchObject({ status: 409, body: { code: 'tournament_area_has_entries' } });
    expect(world.areas).toHaveLength(3);
    const t = await service.deleteArea('admin-1', 'o', ids[1]);
    expect(t.areas.map((a) => [a.name, a.position])).toEqual([['Zone 1', 0], ['Zone 3', 1]]);
  });

  it('404s for an area of another tournament', async () => {
    const { world, service } = setup();
    world.seed('a', 'draft', SMALL_AREAS, 1);
    const other = world.seed('b', 'draft', LARGE_AREAS, 2);
    expect((await errorOf(service.updateArea('admin-1', 'a', other[0], { name: 'x' }))).status).toBe(404);
    expect((await errorOf(service.deleteArea('admin-1', 'a', other[0]))).status).toBe(404);
  });
});

describe('AdminTournamentsService: stages', () => {
  it('adds, changes, reorders and deletes while draft, with any scope and format the admin chooses', async () => {
    const { world, service } = setup();
    world.seed('t1', 'draft', LARGE_AREAS, 0);
    await service.addStage('admin-1', 't1', stage('Round one'));
    await service.addStage('admin-1', 't1', stage('Round two', 'overall', 'round_robin'));
    let t = await service.addStage('admin-1', 't1', { ...stage('Opening', 'per_area', 'groups_knockout'), position: 0 });
    expect(t.stages.map((s) => s.name)).toEqual(['Opening', 'Round one', 'Round two']);
    const second = t.stages[1].id;
    t = await service.updateStage('admin-1', 't1', second, { name: 'Renamed', format: 'round_robin', position: 2 });
    expect(t.stages.map((s) => [s.name, s.format, s.position])).toEqual([['Opening', 'groups_knockout', 0], ['Round two', 'round_robin', 1], ['Renamed', 'round_robin', 2]]);
    t = await service.deleteStage('admin-1', 't1', t.stages[0].id);
    expect(t.stages.map((s) => s.position)).toEqual([0, 1]);
    expect(world.logs.map((l) => l.action)).toEqual([
      'tournament.stage_added',
      'tournament.stage_added',
      'tournament.stage_added',
      'tournament.stage_updated',
      'tournament.stage_deleted',
    ]);
  });

  it.each(['open', 'running', 'finished', 'cancelled'])('is refused once the tournament is %s', async (status) => {
    const { world, service } = setup();
    world.seed('t1', status, SMALL_AREAS, 1);
    const id = world.stages[0].id;
    for (const call of [
      service.addStage('admin-1', 't1', stage('x')),
      service.updateStage('admin-1', 't1', id, { name: 'x' }),
      service.deleteStage('admin-1', 't1', id),
    ]) {
      expect((await errorOf(call)).body.code).toBe('tournament_stages_locked');
    }
  });

  it('stops at 20 stages and 404s for a stage of another tournament', async () => {
    const { world, service } = setup();
    world.seed('t1', 'draft', SMALL_AREAS, 20);
    world.seed('t2', 'draft', SMALL_AREAS, 1);
    expect((await errorOf(service.addStage('admin-1', 't1', stage('21st')))).body.code).toBe('tournament_too_many_stages');
    const foreign = world.stages.find((s) => s.tournamentId === 't2')!.id;
    expect((await errorOf(service.updateStage('admin-1', 't1', foreign, { name: 'x' }))).status).toBe(404);
  });
});

describe('AdminTournamentsService: entries', () => {
  // SMALL: one stage, 3 areas, a handful of teams. LARGE: 20 areas, 2 stages, one area with 25 teams.
  function withTeams(world: TournamentWorld, t: string, area: string, n: number, status = 'submitted') {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      world.addUser(`org-${t}-${i}`, { email: 'must-not-appear@example.test', dateOfBirth: 'secret', username: `organiser${i}` });
      world.addTeam(`team-${t}-${i}`, `org-${t}-${i}`);
      ids.push(world.addEntry(t, `team-${t}-${i}`, area, status));
    }
    return ids;
  }

  it('lists a tournament’s entries with team, city, organiser public name and username, area and dates, and nothing else', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL_AREAS, 1);
    withTeams(world, 't1', a, 2);
    const page = await service.listEntries('t1', {});
    expect(page.items).toHaveLength(2);
    expect(Object.keys(page.items[0]).sort()).toEqual(
      ['areaId', 'areaName', 'city', 'createdAt', 'decidedAt', 'decisionNote', 'id', 'organiserPublicName', 'organiserUsername', 'status', 'teamId', 'teamName', 'updatedAt'].sort(),
    );
    expect(page.items[0]).toMatchObject({ areaName: 'Zone 1', city: 'Testville', organiserUsername: expect.stringMatching(/^organiser/), organiserPublicName: expect.stringMatching(/^organiser/) });
    expect(JSON.stringify(page)).not.toMatch(/must-not-appear|secret|isMinor|dateOfBirth|email/);
  });

  it('shows no organiser name for a team nobody runs now', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL_AREAS, 1);
    world.addTeam('orphan', null);
    world.addEntry('t1', 'orphan', a);
    expect((await service.listEntries('t1', {})).items[0]).toMatchObject({ organiserPublicName: null, organiserUsername: null });
  });

  it('filters by area and status, and pages with a keyset cursor', async () => {
    const { world, service } = setup();
    const areas = world.seed('t1', 'open', LARGE_AREAS, 2);
    withTeams(world, 't1', areas[0], 25);
    world.addUser('late');
    world.addTeam('late-team', 'late');
    world.addEntry('t1', 'late-team', areas[1], 'approved');

    expect((await service.listEntries('t1', { areaId: areas[1] })).items).toHaveLength(1);
    expect((await service.listEntries('t1', { status: 'approved' })).items.map((i) => i.teamId)).toEqual(['late-team']);
    const first = await service.listEntries('t1', { limit: 10 });
    expect(first.items).toHaveLength(10);
    const second = await service.listEntries('t1', { limit: 10, cursor: first.nextCursor! });
    const third = await service.listEntries('t1', { limit: 10, cursor: second.nextCursor! });
    expect(third.items).toHaveLength(6);
    expect(third.nextCursor).toBeNull();
    const all = [...first.items, ...second.items, ...third.items].map((i) => i.id);
    expect(new Set(all).size).toBe(26);
  });

  it('404s for an unknown tournament', async () => {
    const { service } = setup();
    expect((await errorOf(service.listEntries('nope', {}))).status).toBe(404);
  });

  it('approves and rejects from submitted only, with the admin and the time recorded, and logs the ids but not the note', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL_AREAS, 1);
    const [e1, e2] = withTeams(world, 't1', a, 2);
    expect(await service.approveEntry('admin-1', 't1', e1)).toEqual({ id: e1, status: 'approved', decidedAt: world.now, decisionNote: null });
    expect(await service.rejectEntry('admin-1', 't1', e2, '  Please check the name  ')).toMatchObject({ status: 'rejected', decisionNote: 'Please check the name' });
    expect(world.entries.map((e) => [e.status, e.decidedByAdminId])).toEqual([['approved', 'admin-1'], ['rejected', 'admin-1']]);
    expect(world.logs.map((l) => l.action)).toEqual(['tournament.entry_approved', 'tournament.entry_rejected']);
    expect(world.logs[1].notes).toBe(`entry=${e2} team=team-t1-1 area=${a}`);
    expect(JSON.stringify(world.logs)).not.toContain('Please check');
  });

  it('is guarded: a decided, withdrawn or already-decided entry cannot be decided again', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL_AREAS, 1);
    const [e1] = withTeams(world, 't1', a, 1);
    world.addUser('wu');
    world.addTeam('wt', 'wu');
    const withdrawn = world.addEntry('t1', 'wt', a, 'withdrawn');
    await service.approveEntry('admin-1', 't1', e1);
    for (const call of [service.approveEntry('admin-1', 't1', e1), service.rejectEntry('admin-1', 't1', e1), service.approveEntry('admin-1', 't1', withdrawn)]) {
      expect(await errorOf(call)).toMatchObject({ status: 409, body: { code: 'tournament_entry_already_decided' } });
    }
    expect(world.entries[0].status).toBe('approved');
    expect(world.logs).toHaveLength(1);
  });

  it('two admins deciding at once: the guarded update lets one win', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL_AREAS, 1);
    const [e1] = withTeams(world, 't1', a, 1);
    const prisma = (service as any).prisma;
    // Someone else decides between this admin's read and write: the write finds it no longer 'submitted'.
    const real = prisma.tournamentEntry.findFirst.getMockImplementation();
    prisma.tournamentEntry.findFirst.mockImplementationOnce(async (args: any) => {
      const found = await real(args);
      world.entries[0].status = 'approved';
      return found;
    });
    expect((await errorOf(service.rejectEntry('admin-1', 't1', e1, 'late'))).body.code).toBe('tournament_entry_already_decided');
    // The late rejection was not applied and left no trace (the other admin's decision is theirs, outside this transaction).
    expect(world.entries[0]).toMatchObject({ decisionNote: null, decidedByAdminId: null });
    expect(world.logs).toEqual([]);
  });

  it('works in a draft too, never after the tournament is running, and 404s for another tournament’s entry', async () => {
    const { world, service } = setup();
    const [a] = world.seed('d', 'draft', SMALL_AREAS, 1);
    const [ed] = withTeams(world, 'd', a, 1);
    const [r] = world.seed('r', 'running', LARGE_AREAS, 2);
    const [er] = withTeams(world, 'r', r, 1);
    await expect(service.approveEntry('admin-1', 'd', ed)).resolves.toBeDefined();
    expect((await errorOf(service.approveEntry('admin-1', 'r', er))).body.code).toBe('tournament_entries_locked');
    expect((await errorOf(service.approveEntry('admin-1', 'd', er))).status).toBe(404);
  });

  it('puts no cap on how many teams an area may have: all 25 are approved', async () => {
    const { world, service } = setup();
    const areas = world.seed('t1', 'open', LARGE_AREAS, 2);
    const ids = withTeams(world, 't1', areas[0], 25);
    for (const id of ids) await service.approveEntry('admin-1', 't1', id);
    const t = await service.detail('t1');
    expect(t.areas[0].entryCounts).toMatchObject({ approved: 25, submitted: 0 });
    expect(t.entryCounts).toMatchObject({ approved: 25 });
  });
});

describe('AdminTournamentsService: reads', () => {
  it('lists newest first with counts, filtered by status and country, with a keyset cursor', async () => {
    const { world, service } = setup();
    world.seed('t1', 'open', SMALL_AREAS, 1, { country: 'GB' });
    world.seed('t2', 'draft', LARGE_AREAS, 2, { country: 'KE' });
    world.seed('t3', 'open', LARGE_AREAS, 2, { country: 'KE' });
    const all = await service.list({ limit: 2 });
    expect(all.items.map((t) => t.id)).toEqual(['t3', 't2']);
    expect(all.items[0]).toMatchObject({ areaCount: 20, stageCount: 2, entryCount: 0 });
    const next = await service.list({ limit: 2, cursor: all.nextCursor! });
    expect(next.items.map((t) => t.id)).toEqual(['t1']);
    expect((await service.list({ status: 'open', country: 'KE' })).items.map((t) => t.id)).toEqual(['t3']);
  });

  it('detail gives the areas with entry counts per status, the stages, and the totals', async () => {
    const { world, service } = setup();
    const areas = world.seed('t1', 'open', SMALL_AREAS, 1);
    ['a', 'b', 'c'].forEach((u) => {
      world.addUser(u);
      world.addTeam(`team-${u}`, u);
    });
    world.addEntry('t1', 'team-a', areas[0], 'submitted');
    world.addEntry('t1', 'team-b', areas[0], 'approved');
    world.addEntry('t1', 'team-c', areas[2], 'rejected');
    const t = await service.detail('t1');
    expect(t.areas[0].entryCounts).toEqual({ submitted: 1, approved: 1, rejected: 0, withdrawn: 0 });
    expect(t.areas[1].entryCounts).toEqual({ submitted: 0, approved: 0, rejected: 0, withdrawn: 0 });
    expect(t.entryCounts).toEqual({ submitted: 1, approved: 1, rejected: 1, withdrawn: 0 });
    expect((await errorOf(service.detail('nope'))).status).toBe(404);
  });
});

describe('AdminTournamentsService: a refused write leaves nothing behind', () => {
  it('rolls the whole transaction back when a later step fails', async () => {
    const { world, service } = setup();
    world.seed('t1', 'open', SMALL_AREAS, 1);
    const prisma = (service as any).prisma;
    prisma.adminActionLog.create.mockRejectedValueOnce(new Error('log write failed'));
    await expect(service.cancel('admin-1', 't1')).rejects.toThrow('log write failed');
    expect(world.tournaments[0].status).toBe('open');
    expect(world.logs).toEqual([]);
  });
});
