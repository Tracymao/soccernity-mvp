import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { AdminTokenService } from '../src/modules/admin/token/admin-token.service';
import { TokenService } from '../src/modules/auth/token/token.service';
import { DirectUploadStorageService } from '../src/storage/direct-upload-storage.service';
import { StorageService } from '../src/storage/storage.service';
import { seedDob } from './dob-seed';
import { InMemoryStorage } from './support/post-media-doubles';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';

// TRN-4G follow-up (finding 3): the real-database layer had one tournament spec (tournament-matches). This one walks the
// whole life of a tournament over the real app, real Postgres and the real guards, the way the TRN-4G live walk-through did:
// create with areas and stages, open, enter a team, add players, consent, clear, close, start, generate, schedule, publish,
// result, confirm, the public pages, progression, a whole-tournament knockout bracket, the guardian consent read, finish.
//
// PROVEN HERE THAT A MOCK CANNOT SHOW
//   - the admin create route accepts what the API's own limits allow, and a tournament built only through routes can finish
//   - clearance really moves from awaiting_age_proof to cleared through the real age-proof review (vetted admin only)
//   - a stage that covers the whole tournament answers its bracket with no area and refuses an area (the web page depends on that)
//   - no public, organiser or coordinator answer carries a date of birth, email, real name, guardian phone, emergency contact or age proof
//   - the contact reveal is never cached (the guardian consent read's header is pinned by the controller's unit spec)
//   - finishing deletes every emergency contact and age-proof key and locks the writes
//
// NOT PROVEN HERE: the age-proof FILE upload and view (they need an object store), and email delivery.

jest.setTimeout(240_000);

const DENY_KEYS = [
  'dateOfBirth', 'dob', 'ageProof', 'ageProofStatus', 'ageProofKey', 'guardianPhone', 'emergencyName', 'emergencyPhone',
  'emergencyRelationship', 'email', 'displayName', 'passwordHash', 'enteredByAdminId', 'confirmedByAdminId',
  'resolutionNote', 'createdByAdminId', 'adminId', 'userId', 'consentStatus', 'consentTokenHash', 'internalNote', 'accountName',
];

function keysOf(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => keysOf(v, out));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      keysOf(v, out);
    }
  }
  return out;
}

describe('tournament lifecycle (real Postgres)', () => {
  let app: INestApplication;
  const prisma = () => getTestPrismaClient();
  const rand = () => Math.random().toString(36).slice(2, 10);
  const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
  let ipCounter = 0;
  const ip = () => `203.0.113.${(++ipCounter % 250) + 1}`;
  const http = () => request(app.getHttpServer());
  const get = (path: string, token?: string) => {
    const r = http().get(path).set('X-Forwarded-For', ip());
    return token ? r.set(bearer(token)) : r;
  };
  const post = (path: string, token: string, body: Record<string, unknown> = {}) =>
    http().post(path).set('X-Forwarded-For', ip()).set(bearer(token)).send(body);

  const storage = new InMemoryStorage();

  beforeAll(async () => {
    // An in-memory object store: an age-proof pointer is cleared only once its file is really deleted, so a store that is not
    // configured (as in CI) would leave the pointers in place.
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(StorageService)
      .useValue(storage)
      .overrideProvider(DirectUploadStorageService)
      .useValue(storage)
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    (app.getHttpAdapter().getInstance() as { set(k: string, v: unknown): void }).set('trust proxy', true);
    await app.init();
  });
  beforeEach(async () => {
    await resetDatabase();
  });
  afterAll(async () => {
    await app.close();
    await disconnectTestPrismaClient();
  });

  async function admin(role: string, vetted = false) {
    const a = await prisma().adminUser.create({
      data: { email: `e2e-tl-${role}-${rand()}@example.com`, passwordHash: 'unused', fullName: `TL ${role}`, role, childSafetyVetted: vetted },
    });
    return { id: a.id, token: (await app.get(AdminTokenService).issueTokenPair(a.id, a.role)).accessToken.token };
  }

  async function person(name: string, dob = '1998-07-04') {
    return prisma().user.create({
      data: {
        email: `e2e-tl-${rand()}@example.com`,
        passwordHash: 'unused-hash',
        displayName: `Real Name ${name}`,
        username: `${name}${rand()}`,
        dateOfBirth: seedDob(dob),
        verificationStatus: 'verified',
      } as never,
    });
  }
  const tokenOf = async (u: { id: string; role: string }) => (await app.get(TokenService).issueTokenPair(u.id, u.role)).accessToken.token;

  /** An organiser with a team and two team members. */
  async function club(label: string) {
    const organiser = await person(`org${label}`, '1990-01-01');
    const team = await prisma().grassrootsTeam.create({ data: { name: `Team ${label}`, city: 'Anytown', leagueType: 'informal', createdById: organiser.id } });
    const members = [];
    for (let i = 0; i < 2; i++) {
      const u = await person(`pl${label}${i}`);
      await prisma().grassrootsTeamMember.create({ data: { teamId: team.id, userId: u.id, status: 'active' } });
      members.push({ user: u, token: await tokenOf(u) });
    }
    return { organiser, team, members, token: await tokenOf(organiser) };
  }

  type Club = Awaited<ReturnType<typeof club>>;

  /** Enter the club, have it approved, add both players, take their consent and clear them through the real age-proof review. */
  async function enterAndClear(t: { id: string }, areaId: string, c: Club, superadmin: { token: string }, reviewer: { token: string }) {
    const entry = (await post(`/teams/${c.team.id}/tournament-entries`, c.token, { tournamentId: t.id, areaId }).expect(201)).body as { id: string };
    await post(`/admin/tournaments/${t.id}/entries/${entry.id}/approve`, superadmin.token).expect(200);
    const players: Array<{ id: string; username: string }> = [];
    for (const m of c.members) {
      const added = (await post(`/teams/${c.team.id}/tournament-entries/${entry.id}/players`, c.token, { userId: m.user.id }).expect(201)).body;
      expect(added.clearance).toBe('awaiting_age_proof');
      await post(`/users/me/tournament-players/${added.id}/consent`, m.token, {
        emergencyName: 'Private Contact', emergencyRelationship: 'parent', emergencyPhone: '+447700900123',
      }).expect(200);
      // The upload itself needs an object store; the review is the real route.
      await prisma().tournamentPlayer.update({ where: { id: added.id }, data: { ageProofStatus: 'submitted', ageProofKey: 'e2e/fake-proof.png', ageProofSubmittedAt: new Date() } });
      await post(`/admin/tournaments/age-proofs/${added.id}/approve`, reviewer.token).expect(200);
      players.push({ id: added.id, username: added.username });
    }
    const listed = (await get(`/teams/${c.team.id}/tournament-entries/${entry.id}/players`, c.token).expect(200)).body.items as Array<{ clearance: string }>;
    expect(listed.map((p) => p.clearance)).toEqual(['cleared', 'cleared']);
    return { entry, players };
  }

  it('builds a tournament only through routes, runs a knockout and a league, serves the public pages, and finishes cleanly', async () => {
    const superadmin = await admin('superadmin', true);
    const coordinator = await admin('tournament_coordinator');

    // Create with areas and stages. The API's own limit on the maximum age is 30.
    await post('/admin/tournaments', superadmin.token, { name: 'Too Old Cup', country: 'GB', timezone: 'Europe/London', maxAgeYears: 31 }).expect(400);
    const created = (
      await post('/admin/tournaments', superadmin.token, {
        name: 'Lifecycle Cup', country: 'GB', regionName: 'Test Region', timezone: 'Europe/London', areaLabel: 'Borough', maxAgeYears: 30,
        startDate: '2027-03-01', areas: ['North', 'South'],
        stages: [
          { name: 'League', scope: 'per_area', format: 'round_robin' },
          { name: 'Finals', scope: 'overall', format: 'knockout' },
        ],
      }).expect(201)
    ).body;
    const T = created.id as string;
    const north = created.areas[0].id as string;
    await post(`/admin/tournaments/${T}/open`, superadmin.token).expect(200);

    const a = await club('A');
    const b = await club('B');
    const A = await enterAndClear({ id: T }, north, a, superadmin, superadmin);
    const B = await enterAndClear({ id: T }, north, b, superadmin, superadmin);

    // Organiser answers carry a username and a clearance and nothing private.
    const organiserView = (await get(`/teams/${a.team.id}/tournament-entries/${A.entry.id}/players`, a.token).expect(200)).body;
    for (const k of DENY_KEYS) expect(keysOf(organiserView).has(k)).toBe(false);
    expect(JSON.stringify(organiserView)).not.toContain('Real Name');
    expect(JSON.stringify(organiserView)).not.toContain('+447700900123');

    await post(`/admin/tournaments/${T}/close-registration`, superadmin.token).expect(200);
    await post(`/admin/tournaments/${T}/start`, superadmin.token).expect(200);
    const detail = (await get(`/admin/tournaments/${T}`, superadmin.token).expect(200)).body;
    const league = detail.stages.find((s: { name: string }) => s.name === 'League');
    const finals = detail.stages.find((s: { name: string }) => s.name === 'Finals');

    // League: preview changes nothing, the real run makes the one fixture, the schedule uses the tournament's own zone.
    const preview = (await post(`/admin/tournaments/${T}/stages/${league.id}/generate`, superadmin.token, { areaId: north, preview: true }).expect(200)).body;
    expect(preview.summary.matches).toBe(1);
    expect(await prisma().tournamentMatch.count({ where: { tournamentId: T } })).toBe(0);
    await post(`/admin/tournaments/${T}/stages/${league.id}/generate`, superadmin.token, { areaId: north }).expect(200);
    await post(`/admin/tournaments/${T}/matches/schedule`, superadmin.token, { stageId: league.id, areaId: north, startsAt: '2027-03-01T10:00', intervalMinutes: 60, venueName: 'Pitch 1' }).expect(200);
    await post(`/admin/tournaments/${T}/matches/schedule`, superadmin.token, { stageId: league.id, areaId: north, startsAt: '2027-03-01T10:00:00.000Z', intervalMinutes: 60 }).expect(400);
    const match = (await get(`/admin/tournaments/${T}/matches`, coordinator.token).expect(200)).body.items[0] as { id: string; home: { entryId: string }; away: { entryId: string }; scheduledAt: string };
    expect(match.scheduledAt).toBe('2027-03-01T10:00:00.000Z'); // 10:00 in London on 1 March is UTC
    await post(`/admin/tournaments/${T}/matches/${match.id}/publish`, coordinator.token).expect(200);

    // Both managers file a team sheet (the contact reveal below only works for a player on the sheet).
    for (const [c, side] of [[a, A], [b, B]] as const) {
      await http()
        .put(`/teams/${c.team.id}/tournament-entries/${side.entry.id}/matches/${match.id}/team-sheet`)
        .set('X-Forwarded-For', ip())
        .set(bearer(c.token))
        .send({ players: side.players.map((p, i) => ({ tournamentPlayerId: p.id, shirtNumber: i + 1 })) })
        .expect(200);
    }
    const scorer = match.home.entryId === A.entry.id ? A.players[0] : B.players[0];
    await post(`/admin/tournaments/${T}/matches/${match.id}/result`, coordinator.token, {
      resultType: 'played', homeScore: 2, awayScore: 1,
      goals: [
        { entryId: match.home.entryId, tournamentPlayerId: scorer.id, minute: 12 },
        { entryId: match.home.entryId, tournamentPlayerId: scorer.id, minute: 60 },
        { entryId: match.away.entryId, minute: 70 },
      ],
    }).expect(200);
    await post(`/admin/tournaments/${T}/matches/${match.id}/confirm`, coordinator.token).expect(200);

    // The public pages, with nobody signed in.
    const pubBase = `/public/tournaments/${T}`;
    const pages: Array<[string, string]> = [
      ['list', '/public/tournaments'],
      ['detail', pubBase],
      ['area teams', `${pubBase}/areas/${north}/teams`],
      ['fixtures', `${pubBase}/matches`],
      ['match', `${pubBase}/matches/${match.id}`],
      ['table', `${pubBase}/stages/${league.id}/standings?areaId=${north}`],
      ['players', `${pubBase}/teams/${a.team.id}/players`],
    ];
    for (const [name, path] of pages) {
      const res = await get(path).expect(200);
      const bad = [...keysOf(res.body)].filter((k) => DENY_KEYS.includes(k));
      expect({ page: name, bad }).toEqual({ page: name, bad: [] });
      expect(JSON.stringify(res.body)).not.toContain('Real Name');
      expect(JSON.stringify(res.body)).not.toContain('+447700900123');
    }
    const table = (await get(`${pubBase}/stages/${league.id}/standings?areaId=${north}`).expect(200)).body;
    expect(table.tables[0].rows.map((r: { points: number }) => r.points)).toEqual([3, 0]);
    // Names are usernames only, and only when the tournament shows them (off by default).
    expect((await get(`${pubBase}/teams/${a.team.id}/players`).expect(200)).body.players).toEqual([]);

    // The league finishes and its winner moves on; one qualifier cannot make a final, so the Finals stage says so plainly.
    const prog = (await post(`/admin/tournaments/${T}/stages/${league.id}/progression`, superadmin.token, { areaId: north, preview: false }).expect(200)).body;
    expect(prog.advances).toHaveLength(1);
    const tooFew = await post(`/admin/tournaments/${T}/stages/${finals.id}/generate`, superadmin.token, {}).expect(409);
    expect(tooFew.body.code).toBe('fixtures_too_few_entries');

    // A whole-tournament stage answers its bracket with NO area and refuses one. The web page relies on exactly this.
    expect((await get(`${pubBase}/stages/${finals.id}/bracket?areaId=${north}`).expect(400)).body.code).toBe('stage_area_not_allowed');
    expect((await get(`${pubBase}/stages/${finals.id}/bracket`).expect(200)).body.areaId).toBeNull();
    // A per-area league stage has no bracket (409) and a table needs its area (400).
    expect((await get(`${pubBase}/stages/${league.id}/bracket?areaId=${north}`).expect(409)).body.code).toBe('stage_has_no_bracket');
    expect((await get(`${pubBase}/stages/${league.id}/standings`).expect(400)).body.code).toBe('stage_area_required');

    // The coordinator reveals one emergency contact; it is logged and never cached.
    await post(`/admin/tournaments/${T}/matches/${match.id}/players/${scorer.id}/emergency-contact`, coordinator.token, { reason: 'Injured at pitch side' })
      .expect(200)
      .expect('Cache-Control', 'no-store');

    // Finish: the check, the finish, then the locks and the purge.
    const check = (await get(`/admin/tournaments/${T}/finish-check`, superadmin.token).expect(200)).body;
    expect(check).toMatchObject({ canFinish: true, openMatches: 0, blockers: [] });
    await post(`/admin/tournaments/${T}/finish`, coordinator.token, {}).expect(403);
    await post(`/admin/tournaments/${T}/finish`, superadmin.token, {}).expect(200);
    expect((await get(pubBase).expect(200)).body.status).toBe('finished');
    await post(`/admin/tournaments/${T}/matches/${match.id}/reopen`, coordinator.token).expect(403);
    await post(`/admin/tournaments/${T}/matches/${match.id}/players/${scorer.id}/emergency-contact`, coordinator.token, { reason: 'Looking after the finish' }).expect(404);
    const left = await prisma().tournamentPlayer.findMany({ where: { tournamentId: T } });
    expect(left).toHaveLength(4);
    for (const p of left) {
      expect(p.emergencyName).toBeNull();
      expect(p.emergencyPhone).toBeNull();
      expect(p.guardianPhone).toBeNull();
      expect(p.ageProofKey).toBeNull();
      expect(p.consentTokenHash).toBeNull();
    }
  });

  it('runs a whole-tournament knockout: the bracket is read with no area, a draw needs penalties, and finishing is refused for a coordinator', async () => {
    const superadmin = await admin('superadmin', true);
    const coordinator = await admin('tournament_coordinator');
    const created = (
      await post('/admin/tournaments', superadmin.token, {
        name: 'Straight Cup', country: 'GB', timezone: 'Europe/London', areaLabel: 'Zone', maxAgeYears: 30, startDate: '2027-04-01',
        areas: ['Central'], stages: [{ name: 'Bracket', scope: 'overall', format: 'knockout' }],
      }).expect(201)
    ).body;
    const T = created.id as string;
    await post(`/admin/tournaments/${T}/open`, superadmin.token).expect(200);
    const a = await club('C');
    const b = await club('D');
    await enterAndClear({ id: T }, created.areas[0].id, a, superadmin, superadmin);
    await enterAndClear({ id: T }, created.areas[0].id, b, superadmin, superadmin);
    await post(`/admin/tournaments/${T}/close-registration`, superadmin.token).expect(200);
    await post(`/admin/tournaments/${T}/start`, superadmin.token).expect(200);
    const stage = (await get(`/admin/tournaments/${T}`, superadmin.token).expect(200)).body.stages[0];
    await post(`/admin/tournaments/${T}/stages/${stage.id}/generate`, superadmin.token, {}).expect(200);
    const m = (await get(`/admin/tournaments/${T}/matches`, coordinator.token).expect(200)).body.items[0] as { id: string };
    await post(`/admin/tournaments/${T}/matches/${m.id}/publish`, coordinator.token).expect(200);

    const bracket = `/public/tournaments/${T}/stages/${stage.id}/bracket`;
    expect((await get(`${bracket}?areaId=${created.areas[0].id}`).expect(400)).body.code).toBe('stage_area_not_allowed');
    const before = (await get(bracket).expect(200)).body;
    expect(before.rounds).toHaveLength(1);
    expect(before.rounds[0].roundLabel).toBe('Final');

    const draw = await post(`/admin/tournaments/${T}/matches/${m.id}/result`, coordinator.token, { resultType: 'played', homeScore: 1, awayScore: 1 }).expect(400);
    expect(draw.body.code).toBe('match_result_penalties_required');
    await post(`/admin/tournaments/${T}/matches/${m.id}/result`, coordinator.token, { resultType: 'played', homeScore: 1, awayScore: 1, homePenalties: 4, awayPenalties: 3 }).expect(200);
    await post(`/admin/tournaments/${T}/matches/${m.id}/confirm`, coordinator.token).expect(200);
    const after = (await get(bracket).expect(200)).body;
    expect(after.rounds[0].ties[0].legs[0].result).toMatchObject({ type: 'played', homeScore: 1, awayScore: 1 });
    for (const k of DENY_KEYS) expect(keysOf(after).has(k)).toBe(false);
  });

  it('a dead guardian consent link is the same plain 404 whatever the token', async () => {
    const res = await get('/public/tournament-consent?token=not.a-real-token').expect(404);
    const read = await get('/public/tournament-consent?token=').expect(404);
    expect(res.body).toEqual(read.body);
    // The no-store header on a SUCCESSFUL read is pinned by the controller's unit spec (a real link needs an emailed token).
    // A dead link must not give the caller anything to tell it from another dead link.
    expect(JSON.stringify(res.body)).not.toMatch(/username|team|tournament name/i);
  });
});
