import { AdminTournamentFixturesService } from '../admin-tournaments/admin-tournament-fixtures.service';
import { AdminTournamentsService } from '../admin-tournaments/admin-tournaments.service';
import { PublicTournamentMatchesService } from './public-tournament-matches.service';
import { PublicTournamentStandingsService } from './public-tournament-standings.service';
import { PublicTournamentsService } from './public-tournaments.service';
import { buildLeague, confirm, matchesOf } from './test-support/fixtures-world';
import { TournamentWorld } from './test-support/in-memory-tournament-db';
import { playerWorld } from './test-support/player-world';
import { clearedPlayerWhere, evaluateClearance, guardianAddressKey } from './tournament-player-clearance.service';
import { TournamentStandingsService } from './tournament-standings.service';

// Player names are for signed-in visitors only: every read below is made by one.
const VIEWER = 'a-signed-in-visitor';

// TRN-4F1 (Decision Log #808). A finished tournament stays public: the list, the page, the squad, the matches, the table and the
// bracket all still answer once the tournament is finished. And because finishing releases every player's emergency contact (the
// DEFAULT, "kept for this tournament only"), the clearance rule does not ask for a contact on a finished tournament: without that,
// every player would drop off the public squad, the team sheets and the scorers the moment the tournament finished.

describe('the public tournament pages after a finish', () => {
  function setup() {
    const w = playerWorld();
    const pub = new PublicTournamentsService(w.prisma, w.clearance);
    const admin = new AdminTournamentsService(w.prisma, w.world.clock, w.storage as never);
    const clear = (userId: string, entryId = w.e17, tournamentId = 't17', extra: Record<string, unknown> = {}) => {
      const user = w.world.users.find((u) => u.id === userId)!;
      return w.world.addPlayer(tournamentId, entryId, userId, {
        ageProofStatus: 'approved',
        ageProofKey: `tournament-age-proof/${userId}/${userId}.pdf`,
        consentBy: user.isMinor ? 'guardian' : 'self',
        consentStatus: 'given',
        consentGuardianKey: user.isMinor ? guardianAddressKey(user.guardian.email) : null,
        emergencyName: 'Pat Parent',
        emergencyRelationship: 'Parent',
        emergencyPhone: '+44 7000 000001',
        guardianPhone: '+44 7000 000002',
        ...extra,
      });
    };
    w.world.tournaments.find((t) => t.id === 't17')!.status = 'running';
    w.world.tournaments.find((t) => t.id === 't17')!.showPlayerNames = true;
    return { ...w, pub, admin, clear };
  }

  it('the list and the page show a finished tournament, with its stages finished and registration closed', async () => {
    const s = setup();
    await s.admin.finish('admin-1', 't17', {});
    const list = await s.pub.list({} as never);
    expect(list.items.find((i: any) => i.id === 't17')).toMatchObject({ status: 'finished', registrationOpen: false });
    expect((await s.pub.list({ status: 'finished' } as never)).items.map((i: any) => i.id)).toEqual(['t17']);
    const page: any = await s.pub.detail('t17');
    expect(page).toMatchObject({ id: 't17', status: 'finished', registrationOpen: false });
    expect(page.stages.every((x: any) => x.status === 'finished')).toBe(true);
    // Nothing about who finished it or when is public.
    expect(JSON.stringify(page)).not.toMatch(/finishedAt|finishedByAdminId|admin-1/);
  });

  it('the public squad still lists the cleared players after the finish, although their contact details were released', async () => {
    const s = setup();
    s.clear('kid');
    s.clear('edge');
    s.world.addPlayer('t17', s.e17, 'over'); // registered but never cleared
    const before = await s.pub.teamPlayers('t17', 'team-1', VIEWER);
    expect(before.players.map((p) => p.publicName)).toEqual(['edge_one', 'kid_one']);
    await s.admin.finish('admin-1', 't17', {});
    // The contact really is gone from the rows ...
    expect(s.world.players.filter((p) => p.tournamentId === 't17').every((p) => p.emergencyName === null && p.emergencyPhone === null && p.guardianPhone === null)).toBe(true);
    // ... and the squad is the same.
    expect(await s.pub.teamPlayers('t17', 'team-1', VIEWER)).toEqual(before);
    expect(JSON.stringify(before)).not.toMatch(/Pat|emergency|guardian|example|"id"/i);
  });

  it('after the finish the squad still leaves out anyone whose consent was withdrawn, who has no approved age proof, or whose account is not active', async () => {
    const s = setup();
    const withdrawn = s.clear('kid', s.e17, 't17', { consentStatus: 'withdrawn' });
    const noProof = s.clear('edge', s.e17, 't17', { ageProofStatus: 'none' });
    s.clear('over');
    s.world.users.find((u) => u.id === 'over')!.accountStatus = 'suspended';
    s.clear('ad');
    s.world.addMember('ad', 'team-1');
    await s.admin.finish('admin-1', 't17', {});
    expect(withdrawn && noProof).toBeTruthy();
    expect(await s.pub.teamPlayers('t17', 'team-1', VIEWER)).toEqual({ players: [] });
  });

  it('a finished tournament still hides the squad while the superadmin’s names switch is off', async () => {
    const s = setup();
    s.clear('kid');
    s.world.tournaments.find((t) => t.id === 't17')!.showPlayerNames = false;
    await s.admin.finish('admin-1', 't17', {});
    expect(await s.pub.teamPlayers('t17', 'team-1', VIEWER)).toEqual({ players: [] });
  });
});

describe('clearance on a finished tournament', () => {
  const base = (tournamentStatus: string, over: Record<string, unknown> = {}, user: Record<string, unknown> = {}) =>
    ({
      id: 'p1',
      removedAt: null,
      ageProofStatus: 'approved',
      consentBy: 'self',
      consentStatus: 'given',
      consentGuardianKey: null,
      emergencyName: null,
      emergencyPhone: null,
      entry: { status: 'approved', teamId: 'team-1', tournament: { status: tournamentStatus, startDate: new Date('2027-06-10T00:00:00Z'), maxAgeYears: 30 } },
      user: {
        accountStatus: 'active',
        isMinor: false,
        dateOfBirth: 'x',
        guardian: null,
        guardianNoticeWithhold: null,
        grassrootsMemberships: [{ teamId: 'team-1', status: 'active', guardianApprovedAt: null }],
        ...user,
      },
      ...over,
    }) as never;
  const dob = new Date('1998-01-01T00:00:00Z');

  it('an adult with consent given and no contact on file is cleared once the tournament is finished, and not before', () => {
    expect(evaluateClearance(base('finished'), dob)).toBe('cleared');
    for (const status of ['open', 'running']) expect(evaluateClearance(base(status), dob)).toBe('awaiting_player_consent');
  });

  it('a minor whose guardian consented is cleared on a finished tournament with no contact, and still needs the guardian’s consent to be valid', () => {
    const guardian = { email: 'parent@example.test', consentStatus: 'confirmed' };
    const minor = { isMinor: true, guardian };
    const guardianConsent = { consentBy: 'guardian', consentGuardianKey: guardianAddressKey(guardian.email) };
    const kid = new Date('2012-05-05T00:00:00Z');
    expect(evaluateClearance(base('finished', guardianConsent, { ...minor, grassrootsMemberships: [{ teamId: 'team-1', status: 'active', guardianApprovedAt: new Date() }] }), kid)).toBe(
      'cleared',
    );
    // The guardian's address changed since the consent: not cleared, finished or not.
    expect(evaluateClearance(base('finished', { ...guardianConsent, consentGuardianKey: 'other' }, { ...minor, grassrootsMemberships: [{ teamId: 'team-1', status: 'active', guardianApprovedAt: new Date() }] }), kid)).toBe('awaiting_guardian');
  });

  it.each([
    ['consent withdrawn', { consentStatus: 'withdrawn' }, 'consent_withdrawn'],
    ['consent declined', { consentStatus: 'declined' }, 'consent_withdrawn'],
    ['no approved age proof', { ageProofStatus: 'submitted' }, 'awaiting_age_proof'],
    ['removed', { removedAt: new Date() }, 'removed'],
  ])('finished does not clear a player with %s', (_label, over, expected) => {
    expect(evaluateClearance(base('finished', over), dob)).toBe(expected);
  });

  it('finished does not clear a player who is too old, or whose account is not active, or who has left the roster', () => {
    expect(evaluateClearance(base('finished'), new Date('1990-01-01T00:00:00Z'))).toBe('not_eligible');
    expect(evaluateClearance(base('finished', {}, { accountStatus: 'suspended' }), dob)).toBe('removed');
    expect(evaluateClearance(base('finished', {}, { grassrootsMemberships: [] }), dob)).toBe('removed');
  });

  it('a cancelled tournament still clears nobody', () => {
    expect(evaluateClearance(base('cancelled', { emergencyName: 'Pat', emergencyPhone: '1' }), dob)).toBe('removed');
  });

  it('the database prefilter agrees: the contact is a condition, except on a finished tournament', () => {
    const where = clearedPlayerWhere();
    expect(where.emergencyName).toBeUndefined(); // no longer a plain condition
    expect(JSON.stringify(where.AND)).toContain('"finished"');
    expect(JSON.stringify(where.AND)).toContain('emergencyName');
  });
});

describe('the public matches, table and bracket after a finish', () => {
  async function league(stage: Record<string, unknown>) {
    const world = new TournamentWorld();
    world.addAdmin('admin-1');
    const prisma = world.prisma();
    const standings = new TournamentStandingsService(prisma);
    const fixtures = new AdminTournamentFixturesService(prisma, standings);
    const l = buildLeague(world, { areas: [['North', 4]], stage, status: 'running', organisers: true });
    await fixtures.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
    const rows = () => matchesOf(world, l.stageId, l.areaIds[0]) as any[];
    const [a, b, c] = rows();
    confirm(world, a.id, 2, 0);
    confirm(world, b.id, 1, 1);
    confirm(world, c.id, 0, 3);
    for (const m of rows()) Object.assign(m, { publishedAt: new Date('2026-12-05T13:00:00Z') });
    const clearance = { findCleared: jest.fn().mockResolvedValue([]) };
    return {
      world,
      l,
      rows,
      matches: new PublicTournamentMatchesService(prisma, clearance as never),
      standings: new PublicTournamentStandingsService(prisma, standings),
      finish: () => {
        world.tournaments.find((t) => t.id === l.tournamentId)!.status = 'finished';
        for (const s of world.stages) s.status = 'finished';
      },
    };
  }

  it('the published matches list and one match page read the same while running and after the finish', async () => {
    const s = await league({ format: 'round_robin' });
    const running: any = await s.matches.list(s.l.tournamentId, {} as never);
    const one: any = await s.matches.detail(s.l.tournamentId, s.rows()[0].id);
    s.finish();
    const finished: any = await s.matches.list(s.l.tournamentId, {} as never);
    expect(finished).toEqual(running);
    expect(finished.items.length).toBe(6);
    expect(await s.matches.detail(s.l.tournamentId, s.rows()[0].id)).toEqual(one);
    expect(one.status).toBe('finished'); // the public word for a confirmed match
  });

  it('the public table reads the same after the finish', async () => {
    const s = await league({ format: 'round_robin' });
    const running: any = await s.standings.standingsFor(s.l.tournamentId, s.l.stageId, { areaId: s.l.areaIds[0] });
    s.finish();
    const finished: any = await s.standings.standingsFor(s.l.tournamentId, s.l.stageId, { areaId: s.l.areaIds[0] });
    expect(finished).toEqual(running);
    expect(finished.tables[0].rows.reduce((n: number, r: any) => n + r.played, 0)).toBe(6);
  });

  it('the public bracket reads the same after the finish', async () => {
    const s = await league({ format: 'knockout', seedingMode: 'by_entry_order' });
    const running: any = await s.standings.bracket(s.l.tournamentId, s.l.stageId, { areaId: s.l.areaIds[0] });
    s.finish();
    expect(await s.standings.bracket(s.l.tournamentId, s.l.stageId, { areaId: s.l.areaIds[0] })).toEqual(running);
  });

  it('a draft or cancelled tournament is still not public (a finish does not widen what the public can see)', async () => {
    const s = await league({ format: 'round_robin' });
    for (const status of ['draft', 'cancelled']) {
      s.world.tournaments.find((t) => t.id === s.l.tournamentId)!.status = status;
      await expect(s.matches.list(s.l.tournamentId, {} as never)).rejects.toMatchObject({ status: 404 });
    }
  });
});
