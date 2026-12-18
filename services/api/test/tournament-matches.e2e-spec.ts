import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { ADMIN_ACTION_LOG_ACTION_VALUES } from '../src/modules/admin-action-log/admin-action-log-read.constants';
import { AdminTokenService } from '../src/modules/admin/token/admin-token.service';
import { guardianAddressKey } from '../src/modules/tournaments/tournament-player-clearance.service';
import { TokenService } from '../src/modules/auth/token/token.service';
import { seedDob } from './dob-seed';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';

// TRN-4A (Decision Log #798): the match module against the REAL app, real Postgres and the real guards.
//
// PROVEN HERE THAT A MOCK CANNOT SHOW
//   - the role gates over real admin tokens (a coordinator in, an editor and a moderator out; the admin ranks next to the superadmin)
//   - the whole life of a match: create, publish, team sheets from both sides, result, notices, dispute, resolve, confirm
//   - the two CHECK constraints and the unique match number in the real database
//   - that no response to a manager or the public carries an admin id, a note, a date of birth or a private field
//   - that every audit action the module writes is a known action, and the rows really are in the log
//   - the purge guards: a team in a match cannot be deleted or withdrawn

jest.setTimeout(240_000);

const DENY_KEYS = [
  'dateOfBirth', 'dob', 'ageProof', 'ageProofStatus', 'ageProofKey', 'guardianPhone', 'emergencyName', 'emergencyPhone',
  'emergencyRelationship', 'email', 'displayName', 'passwordHash', 'enteredByAdminId', 'confirmedByAdminId',
  'resolutionNote', 'createdByAdminId', 'adminId', 'userId', 'consentStatus', 'consentTokenHash', 'internalNote',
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

describe('tournament matches (real Postgres)', () => {
  let app: INestApplication;
  const prisma = () => getTestPrismaClient();
  const rand = () => Math.random().toString(36).slice(2, 10);
  const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
  let ipCounter = 0;
  const ip = () => `198.51.100.${(++ipCounter % 250) + 1}`;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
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
      data: { email: `e2e-tm-${role}-${rand()}@example.com`, passwordHash: 'unused', fullName: `TM ${role}`, role, childSafetyVetted: vetted },
    });
    return { id: a.id, token: (await app.get(AdminTokenService).issueTokenPair(a.id, a.role)).accessToken.token };
  }

  async function adult(name: string) {
    return prisma().user.create({
      data: {
        email: `e2e-tm-${rand()}@example.com`,
        passwordHash: 'unused-hash',
        displayName: `Real Name ${name}`,
        username: `${name}${rand()}`,
        dateOfBirth: seedDob('1998-07-04'),
      } as never,
    });
  }
  const userToken = async (u: { id: string; role: string }) => (await app.get(TokenService).issueTokenPair(u.id, u.role)).accessToken.token;

  /** A team with an organiser, an approved entry, and `n` cleared players on it. */
  async function side(tournamentId: string, areaId: string, adminId: string, label: string, n = 2) {
    const organiser = await adult(`org${label}`);
    const team = await prisma().grassrootsTeam.create({ data: { name: `Team ${label}`, city: 'Anytown', leagueType: 'informal', createdById: organiser.id } });
    const entry = await prisma().tournamentEntry.create({
      data: { tournamentId, teamId: team.id, areaId, status: 'approved', submittedById: organiser.id, decidedByAdminId: adminId, decidedAt: new Date(), decisionNote: 'private decision note' },
    });
    const players: Array<{ id: string; username: string }> = [];
    for (let i = 0; i < n; i++) {
      const u = await adult(`pl${label}${i}`);
      await prisma().grassrootsTeamMember.create({ data: { teamId: team.id, userId: u.id, status: 'active' } });
      const p = await prisma().tournamentPlayer.create({
        data: {
          tournamentId, entryId: entry.id, userId: u.id, addedById: organiser.id, ageProofStatus: 'approved', consentBy: 'self', consentStatus: 'given',
          emergencyName: 'Private Contact', emergencyPhone: '+10000000000', emergencyRelationship: 'parent',
        },
      });
      players.push({ id: p.id, username: u.username as string });
    }
    return { organiser, team, entry, players, token: await userToken(organiser) };
  }

  async function world(over: { showPlayerNames?: boolean; disputeWindowHours?: number | null; teamSheetMax?: number | null; status?: string } = {}) {
    const superadmin = await admin('superadmin');
    const coordinator = await admin('tournament_coordinator');
    const t = await prisma().tournament.create({
      data: {
        name: 'Test Cup', country: 'XX', timezone: 'UTC', maxAgeYears: 30, status: over.status ?? 'open', startDate: new Date('2027-01-01'),
        createdByAdminId: superadmin.id, showPlayerNames: over.showPlayerNames ?? false,
        disputeWindowHours: over.disputeWindowHours === undefined ? 24 : over.disputeWindowHours, teamSheetMax: over.teamSheetMax ?? null,
      },
    });
    const area = await prisma().tournamentArea.create({ data: { tournamentId: t.id, name: 'North', position: 1 } });
    const stage = await prisma().tournamentStage.create({ data: { tournamentId: t.id, name: 'Knockout', scope: 'overall', format: 'knockout', position: 1 } });
    const home = await side(t.id, area.id, superadmin.id, 'H');
    const away = await side(t.id, area.id, superadmin.id, 'A');
    return { superadmin, coordinator, t, area, stage, home, away };
  }

  const adminMatches = (w: { t: { id: string } }, p = '') => `/admin/tournaments/${w.t.id}/matches${p}`;
  const mgr = (w: { t: { id: string } }, s: { team: { id: string }; entry: { id: string } }, p = '') => `/teams/${s.team.id}/tournament-entries/${s.entry.id}/matches${p}`;

  async function createMatch(w: Awaited<ReturnType<typeof world>>, extra: Record<string, unknown> = {}) {
    const res = await http()
      .post(adminMatches(w))
      .set(bearer(w.coordinator.token))
      .send({ stageId: w.stage.id, homeEntryId: w.home.entry.id, awayEntryId: w.away.entry.id, scheduledAt: '2027-02-01T10:00:00.000Z', ...extra })
      .expect(201);
    return res.body as { id: string };
  }

  describe('role gates', () => {
    it('a coordinator is in; an editor, a moderator and a user token are out; a superadmin is in', async () => {
      const w = await world();
      const editor = await admin('editor');
      const moderator = await admin('moderator');
      await http().get(adminMatches(w)).set(bearer(editor.token)).expect(403);
      await http().get(adminMatches(w)).set(bearer(moderator.token)).expect(403);
      await http().get(adminMatches(w)).set(bearer(w.home.token)).expect(401);
      await http().get(adminMatches(w)).expect(401);
      await http().get(adminMatches(w)).set(bearer(w.coordinator.token)).expect(200);
      await http().get(adminMatches(w)).set(bearer(w.superadmin.token)).expect(200);
    });

    it('the coordinator is refused a user, age-proof, media-review, report and guardian route with the role refusal', async () => {
      const w = await world();
      for (const p of ['/admin/users', '/admin/tournaments/age-proofs', '/admin/media-review', '/admin/moderation/reports', '/admin/guardian-notices']) {
        const res = await http().get(p).set(bearer(w.coordinator.token));
        expect([403, 404]).toContain(res.status);
        expect(res.status).not.toBe(200);
      }
      // A coordinator may read the tournament, but never the organiser or the decision note.
      const t = await http().get(`/admin/tournaments/${w.t.id}`).set(bearer(w.coordinator.token)).expect(200);
      const keys = keysOf(t.body);
      expect(keys.has('createdByAdminId')).toBe(true); // present as a key...
      expect(t.body.createdByAdminId ?? null).toBeNull(); // ...with no value for the coordinator
      const entries = await http().get(`/admin/tournaments/${w.t.id}/entries`).set(bearer(w.coordinator.token)).expect(200);
      expect(JSON.stringify(entries.body)).not.toContain('private decision note');
    });

    it('the admin role ranks next to superadmin: match work, contact reveal, settings, start, reopen, staff, users, age proofs, media review', async () => {
      const w = await world();
      const adm = await admin('admin', true);
      await http().get(adminMatches(w)).set(bearer(adm.token)).expect(200);
      const m = await createMatch(w);
      await http().post(adminMatches(w, `/${m.id}/publish`)).set(bearer(adm.token)).expect(200);
      await http().put(mgr(w, w.home, `/${m.id}/team-sheet`)).set(bearer(w.home.token)).send({ players: [{ tournamentPlayerId: w.home.players[0].id }] }).expect(200);
      const res = await http()
        .post(`/admin/tournaments/${w.t.id}/matches/${m.id}/players/${w.home.players[0].id}/emergency-contact`)
        .set(bearer(adm.token))
        .send({ reason: 'Injured on the pitch' })
        .expect(200);
      expect(res.body.emergencyContact.phone).toBe('+10000000000');
      expect(await prisma().adminActionLog.count({ where: { action: 'tournament.match_contact_revealed', adminId: adm.id } })).toBe(1);
      // The three settings, reopen and start are open to the admin.
      await http().patch(`/admin/tournaments/${w.t.id}`).set(bearer(adm.token)).send({ disputeWindowHours: 48 }).expect(200);
      await http().post(adminMatches(w, `/${m.id}/reopen`)).set(bearer(adm.token)).expect(409); // reachable; the match is not closed, so the state rule answers
      await http().post(`/admin/tournaments/${w.t.id}/start`).set(bearer(adm.token)).expect(200);
      // Staff, users, age proofs and media review are reachable (no 403).
      for (const p of ['/admin/staff', '/admin/users', '/admin/tournaments/age-proofs', '/admin/media-review']) {
        const r = await http().get(p).set(bearer(adm.token));
        expect([r.status, p]).toEqual([expect.any(Number), p]);
        expect(r.status).not.toBe(403);
        expect(r.status).not.toBe(401);
      }
      // Sees the whole tournament, unlike a coordinator.
      const entries = await http().get(`/admin/tournaments/${w.t.id}/entries`).set(bearer(adm.token)).expect(200);
      expect(JSON.stringify(entries.body)).toContain('private decision note');
    });

    it('an admin who has not been vetted for child safety is still stopped from opening an age proof (the vetting check is by person, not role)', async () => {
      const w = await world();
      const adm = await admin('admin', false);
      const res = await http().get(`/admin/tournaments/age-proofs/${w.home.players[0].id}`).set(bearer(adm.token)).expect(403);
      expect(JSON.stringify(res.body)).toContain('child_safety_vetting_required');
      const vetted = await admin('admin', true);
      expect((await http().get(`/admin/tournaments/age-proofs/${w.home.players[0].id}`).set(bearer(vetted.token))).status).not.toBe(403);
      // Not a vetting matter: staff stays open.
      await http().get('/admin/staff?limit=50').set(bearer(adm.token)).expect(200);
    });

    it('an admin manages editors, moderators and coordinators but never an admin or a superadmin; a superadmin can; the vetting route stays superadmin-only', async () => {
      const w = await world();
      const adm = await admin('admin', true);
      const other = await admin('moderator');
      const peerAdmin = await admin('admin');
      const email = () => `new-staff-${rand()}@example.com`;
      // Creates a coordinator.
      expect((await http().post('/admin/staff').set(bearer(adm.token)).send({ email: email(), fullName: 'New Coordinator', role: 'tournament_coordinator' })).status).toBe(201);
      // Changes and deactivates a moderator.
      await http().patch(`/admin/staff/${other.id}/role`).set(bearer(adm.token)).send({ role: 'editor' }).expect(200);
      await http().patch(`/admin/staff/${other.id}/status`).set(bearer(adm.token)).send({ status: 'deactivated' }).expect(200);
      // TRN-4A2 (Decision Log #803): never creates, promotes to, changes, deactivates or resets an admin or a superadmin.
      for (const role of ['admin', 'superadmin']) {
        const refused = await http().post('/admin/staff').set(bearer(adm.token)).send({ email: email(), fullName: 'Nope', role }).expect(403);
        expect(refused.body.code).toBe('superadmin_only');
        await http().patch(`/admin/staff/${other.id}/role`).set(bearer(adm.token)).send({ role }).expect(403);
      }
      for (const target of [w.superadmin, peerAdmin]) {
        await http().patch(`/admin/staff/${target.id}/role`).set(bearer(adm.token)).send({ role: 'editor' }).expect(403);
        await http().patch(`/admin/staff/${target.id}/status`).set(bearer(adm.token)).send({ status: 'deactivated' }).expect(403);
        await http().post(`/admin/staff/${target.id}/two-factor/reset`).set(bearer(adm.token)).expect(403);
      }
      await http().patch(`/admin/staff/${adm.id}/role`).set(bearer(adm.token)).send({ role: 'superadmin' }).expect(403);
      expect((await prisma().adminUser.findUniqueOrThrow({ where: { id: w.superadmin.id } })).role).toBe('superadmin');
      expect((await prisma().adminUser.findUniqueOrThrow({ where: { id: peerAdmin.id } })).role).toBe('admin');
      // The list still shows an admin every staff row, with what it may do to each.
      const list = await http().get('/admin/staff?limit=50').set(bearer(adm.token)).expect(200);
      const hint = (id: string) => list.body.items.find((i: { id: string }) => i.id === id)?.actionsAllowed;
      expect(hint(w.superadmin.id)).toMatchObject({ changeRole: false, deactivate: false, resetTwoFactor: false });
      expect(hint(peerAdmin.id)).toMatchObject({ changeRole: false, deactivate: false, resetTwoFactor: false });
      expect(hint(other.id)).toMatchObject({ changeRole: true, deactivate: true, resetTwoFactor: true });
      // The vetting route (who is cleared to see children's material) is a superadmin matter.
      await http().patch(`/admin/users/${other.id}/child-safety-vetting`).set(bearer(adm.token)).send({ vetted: true }).expect(403);
      expect((await http().patch(`/admin/users/${other.id}/child-safety-vetting`).set(bearer(w.superadmin.token)).send({ vetted: true })).status).not.toBe(403);
      // A superadmin can give a person the admin role, and change that admin.
      expect((await http().post('/admin/staff').set(bearer(w.superadmin.token)).send({ email: email(), fullName: 'Another Admin', role: 'admin' })).status).toBe(201);
      await http().patch(`/admin/staff/${peerAdmin.id}/role`).set(bearer(w.superadmin.token)).send({ role: 'editor' }).expect(200);
    });

    it('only a superadmin can change the three match settings or reopen', async () => {
      const w = await world();
      await http().patch(`/admin/tournaments/${w.t.id}`).set(bearer(w.coordinator.token)).send({ disputeWindowHours: 48 }).expect(403);
      await http().patch(`/admin/tournaments/${w.t.id}`).set(bearer(w.superadmin.token)).send({ disputeWindowHours: 48 }).expect(200);
      const m = await createMatch(w);
      await http().post(adminMatches(w, `/${m.id}/reopen`)).set(bearer(w.coordinator.token)).expect(403);
    });
  });

  describe('the life of a match', () => {
    it('create, publish, sheets, result, notices, dispute, resolve, confirm; public view follows', async () => {
      const w = await world({ showPlayerNames: true });
      const m = await createMatch(w);
      const pub = `/public/tournaments/${w.t.id}/matches`;

      // Unpublished: not on the public list, a plain 404 on the detail.
      expect((await http().get(pub).set('X-Forwarded-For', ip()).expect(200)).body.items).toHaveLength(0);
      await http().get(`${pub}/${m.id}`).set('X-Forwarded-For', ip()).expect(404);

      await http().post(adminMatches(w, `/${m.id}/publish`)).set(bearer(w.coordinator.token)).expect(200);
      expect((await http().get(pub).set('X-Forwarded-For', ip()).expect(200)).body.items).toHaveLength(1);

      // Team sheets: manager side, then coordinator side for the other team.
      await http()
        .put(mgr(w, w.home, `/${m.id}/team-sheet`))
        .set(bearer(w.home.token))
        .send({ players: [{ tournamentPlayerId: w.home.players[0].id, shirtNumber: 9 }] })
        .expect(200);
      await http()
        .put(adminMatches(w, `/${m.id}/team-sheet/${w.away.entry.id}`))
        .set(bearer(w.coordinator.token))
        .send({ players: [{ tournamentPlayerId: w.away.players[0].id, shirtNumber: 7 }] })
        .expect(200);
      // A player of the OTHER team cannot be named.
      await http()
        .put(mgr(w, w.home, `/${m.id}/team-sheet`))
        .set(bearer(w.home.token))
        .send({ players: [{ tournamentPlayerId: w.away.players[0].id }] })
        .expect(400);
      // A stranger's token gets a plain 404, not a 403.
      await http().get(mgr(w, w.home, `/${m.id}/team-sheet`)).set(bearer(w.away.token)).expect(404);

      // Result 2-1 with a scorer from each side, one on the home sheet.
      await http()
        .post(adminMatches(w, `/${m.id}/result`))
        .set(bearer(w.coordinator.token))
        .send({
          resultType: 'played',
          homeScore: 2,
          awayScore: 1,
          goals: [
            { entryId: w.home.entry.id, tournamentPlayerId: w.home.players[0].id, minute: 12 },
            { entryId: w.home.entry.id, tournamentPlayerId: w.home.players[0].id, minute: 40 },
            { entryId: w.away.entry.id, tournamentPlayerId: w.away.players[0].id, minute: 55 },
          ],
        })
        .expect(200);

      // Both organisers get a notice with scores only.
      const notices = await prisma().notification.findMany({ where: { type: 'tournament_match_result' } });
      expect(notices.map((n) => n.userId).sort()).toEqual([w.home.organiser.id, w.away.organiser.id].sort());

      // Sheets are closed once there is a result.
      await http()
        .put(mgr(w, w.home, `/${m.id}/team-sheet`))
        .set(bearer(w.home.token))
        .send({ players: [] })
        .expect(409);

      // Public view: "finished". Player names are for signed-in visitors only: a signed-out visitor gets none, a signed-in one
      // gets usernames only, never the real name.
      const signedOut = (await http().get(`${pub}/${m.id}`).set('X-Forwarded-For', ip()).expect(200)).body;
      expect(signedOut.status).toBe('finished');
      expect(JSON.stringify(signedOut)).not.toContain(w.home.players[0].username);
      expect(keysOf(signedOut).has('scorers')).toBe(false);
      const detail = (await http().get(`${pub}/${m.id}`).set('X-Forwarded-For', ip()).set(bearer(w.away.token)).expect(200)).body;
      expect(detail.status).toBe('finished');
      const text = JSON.stringify(detail);
      expect(text).toContain(w.home.players[0].username);
      expect(text).not.toContain('Real Name');
      expect(text).not.toContain('Private Contact');
      for (const k of DENY_KEYS) expect(keysOf(detail).has(k)).toBe(false);

      // Dispute by the away organiser; the public word stays "finished".
      await http().post(mgr(w, w.away, `/${m.id}/dispute`)).set(bearer(w.away.token)).send({ note: 'We scored twice' }).expect(200);
      await http().post(mgr(w, w.away, `/${m.id}/dispute`)).set(bearer(w.away.token)).send({ note: 'again' }).expect(409);
      expect((await http().get(`${pub}/${m.id}`).set('X-Forwarded-For', ip()).expect(200)).body.status).toBe('finished');
      const disputed = (await http().get(adminMatches(w, `/${m.id}`)).set(bearer(w.coordinator.token)).expect(200)).body;
      expect(disputed.status).toBe('disputed');

      // Resolve with a corrected result, then confirm.
      await http()
        .post(adminMatches(w, `/${m.id}/resolve-dispute`))
        .set(bearer(w.coordinator.token))
        .send({ resolutionNote: 'Checked the paper sheet', result: { resultType: 'played', homeScore: 2, awayScore: 2 } })
        .expect(200);
      await http().post(adminMatches(w, `/${m.id}/confirm`)).set(bearer(w.coordinator.token)).expect(200);

      // The manager list never shows admin identities or the opponent's sheet.
      const list = (await http().get(mgr(w, w.home)).set(bearer(w.home.token)).expect(200)).body;
      for (const k of DENY_KEYS) expect(keysOf(list).has(k)).toBe(false);
      expect(JSON.stringify(list)).not.toContain(w.away.players[0].username);

      // Reopen: superadmin only.
      await http().post(adminMatches(w, `/${m.id}/reopen`)).set(bearer(w.superadmin.token)).expect(200);
    });

    it('a draw with a required winner needs penalties; the winner is computed, never accepted', async () => {
      const w = await world();
      const m = await createMatch(w, { mustHaveWinner: true });
      const r = (body: Record<string, unknown>) => http().post(adminMatches(w, `/${m.id}/result`)).set(bearer(w.coordinator.token)).send(body);
      await r({ resultType: 'played', homeScore: 1, awayScore: 1 }).expect(400);
      await r({ resultType: 'played', homeScore: 1, awayScore: 1, homePenalties: 3, awayPenalties: 3 }).expect(400);
      const ok = await r({ resultType: 'played', homeScore: 1, awayScore: 1, homePenalties: 4, awayPenalties: 3 });
      expect({ status: ok.status, body: ok.body }).toMatchObject({ status: 200 });
      const d = (await http().get(adminMatches(w, `/${m.id}`)).set(bearer(w.coordinator.token)).expect(200)).body;
      expect(d.result.winner).toBe('home');
    });

    it('hides draft, cancelled and unpublished matches, and names when showPlayerNames is off', async () => {
      const w = await world({ showPlayerNames: false });
      const m = await createMatch(w);
      await http().post(adminMatches(w, `/${m.id}/publish`)).set(bearer(w.coordinator.token)).expect(200);
      await http().put(mgr(w, w.home, `/${m.id}/team-sheet`)).set(bearer(w.home.token)).send({ players: [{ tournamentPlayerId: w.home.players[0].id }] }).expect(200);
      await http().post(adminMatches(w, `/${m.id}/result`)).set(bearer(w.coordinator.token)).send({ resultType: 'played', homeScore: 1, awayScore: 0, goals: [{ entryId: w.home.entry.id, tournamentPlayerId: w.home.players[0].id }] }).expect(200);
      const detail = (await http().get(`/public/tournaments/${w.t.id}/matches/${m.id}`).set('X-Forwarded-For', ip()).expect(200)).body;
      expect(JSON.stringify(detail)).not.toContain(w.home.players[0].username);
      expect(keysOf(detail).has('scorers')).toBe(false);

      const m2 = await createMatch(w, { matchNumber: 2 });
      await http().post(adminMatches(w, `/${m2.id}/publish`)).set(bearer(w.coordinator.token)).expect(200);
      await http().post(adminMatches(w, `/${m2.id}/cancel`)).set(bearer(w.coordinator.token)).send({ note: 'rain, private' }).expect(200);
      const list = (await http().get(`/public/tournaments/${w.t.id}/matches`).set('X-Forwarded-For', ip()).expect(200)).body;
      expect(JSON.stringify(list)).not.toContain('rain, private');
      await prisma().tournament.update({ where: { id: w.t.id }, data: { status: 'draft' } });
      await http().get(`/public/tournaments/${w.t.id}/matches`).set('X-Forwarded-For', ip()).expect(404);
    });
  });

  describe('emergency contact reveal (match-day injury)', () => {
    const reveal = (w: { t: { id: string } }, matchId: string, playerId: string) => `/admin/tournaments/${w.t.id}/matches/${matchId}/players/${playerId}/emergency-contact`;

    it('shows ONLY the emergency contact of a player on this match sheet, logs the reason first, and is never cached', async () => {
      const w = await world();
      const m = await createMatch(w);
      await http().post(adminMatches(w, `/${m.id}/publish`)).set(bearer(w.coordinator.token)).expect(200);
      await http().put(mgr(w, w.home, `/${m.id}/team-sheet`)).set(bearer(w.home.token)).send({ players: [{ tournamentPlayerId: w.home.players[0].id }] }).expect(200);
      const editor = await admin('editor');
      const moderator = await admin('moderator');
      const url = reveal(w, m.id, w.home.players[0].id);
      await http().post(url).set(bearer(editor.token)).send({ reason: 'Injured on the pitch' }).expect(403);
      await http().post(url).set(bearer(moderator.token)).send({ reason: 'Injured on the pitch' }).expect(403);
      await http().post(url).set(bearer(w.home.token)).send({ reason: 'Injured on the pitch' }).expect(401);
      // A reason is required.
      await http().post(url).set(bearer(w.coordinator.token)).send({}).expect(400);
      await http().post(url).set(bearer(w.coordinator.token)).send({ reason: 'x' }).expect(400);
      expect(await prisma().adminActionLog.count({ where: { action: 'tournament.match_contact_revealed' } })).toBe(0);

      const res = await http().post(url).set(bearer(w.coordinator.token)).send({ reason: 'Injured on the pitch' }).expect(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body).toEqual({
        player: w.home.players[0].username,
        emergencyContact: { name: 'Private Contact', relationship: 'parent', phone: '+10000000000' },
      });
      const text = JSON.stringify(res.body);
      expect(text).not.toContain('Real Name');
      for (const k of ['guardianPhone', 'dateOfBirth', 'ageProofKey', 'email', 'userId']) expect(keysOf(res.body).has(k)).toBe(false);

      const rows = await prisma().adminActionLog.findMany({ where: { action: 'tournament.match_contact_revealed' } });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ adminId: w.coordinator.id, targetType: 'tournament_match', targetId: m.id });
      expect(rows[0].notes).toContain('Injured on the pitch');
      expect(rows[0].notes).not.toContain('+10000000000');
      expect(rows[0].notes).not.toContain('Private Contact');
    });

    it('is the same plain 404 for a player not on this sheet, on another match, or in a cancelled match; and the plain "none held" 404 once the tournament is finished', async () => {
      const w = await world();
      const m = await createMatch(w);
      const other = await createMatch(w, { matchNumber: 2 });
      await http().post(adminMatches(w, `/${m.id}/publish`)).set(bearer(w.coordinator.token)).expect(200);
      await http().put(mgr(w, w.home, `/${m.id}/team-sheet`)).set(bearer(w.home.token)).send({ players: [{ tournamentPlayerId: w.home.players[0].id }] }).expect(200);
      const body = { reason: 'Injured on the pitch' };
      // On the squad but NOT on the sheet.
      await http().post(reveal(w, m.id, w.home.players[1].id)).set(bearer(w.coordinator.token)).send(body).expect(404);
      // On a sheet, but of another match.
      await http().post(reveal(w, other.id, w.home.players[0].id)).set(bearer(w.coordinator.token)).send(body).expect(404);
      // A player who is no longer cleared (consent withdrawn) is not shown.
      await prisma().tournamentPlayer.update({ where: { id: w.home.players[0].id }, data: { consentStatus: 'withdrawn' } });
      await http().post(reveal(w, m.id, w.home.players[0].id)).set(bearer(w.coordinator.token)).send(body).expect(404);
      await prisma().tournamentPlayer.update({ where: { id: w.home.players[0].id }, data: { consentStatus: 'given' } });
      // Cancelled match.
      await http().post(adminMatches(w, `/${m.id}/cancel`)).set(bearer(w.coordinator.token)).send({}).expect(200);
      await http().post(reveal(w, m.id, w.home.players[0].id)).set(bearer(w.coordinator.token)).send(body).expect(404);
      // Finished tournament.
      // TRN-4F1 (DEFAULT, Decision Log #809): finishing releases every emergency contact, so a finished tournament answers the plain
      // "none held" 404 (not the old 409), reads no contact and writes no audit row.
      await prisma().tournament.update({ where: { id: w.t.id }, data: { status: 'finished' } });
      const finished = await http().post(reveal(w, other.id, w.home.players[0].id)).set(bearer(w.coordinator.token)).send(body).expect(404);
      expect(finished.body).toMatchObject({ code: 'tournament_match_contact_not_held', message: 'No emergency contact is held for this player.' });
      expect(await prisma().adminActionLog.count({ where: { action: 'tournament.match_contact_revealed' } })).toBe(0);
    });
  });

  describe('database rules', () => {
    it('refuses a duplicate match number, equal sides and a negative score at the database', async () => {
      const w = await world();
      await createMatch(w, { matchNumber: 1 });
      await http().post(adminMatches(w)).set(bearer(w.coordinator.token)).send({ stageId: w.stage.id, matchNumber: 1, homeSlot: 'A', awaySlot: 'B' }).expect(409);
      await http().post(adminMatches(w)).set(bearer(w.coordinator.token)).send({ stageId: w.stage.id, homeEntryId: w.home.entry.id, awayEntryId: w.home.entry.id }).expect(400);
      await expect(
        prisma().tournamentMatch.create({ data: { tournamentId: w.t.id, stageId: w.stage.id, homeEntryId: w.home.entry.id, awayEntryId: w.home.entry.id, status: 'scheduled' } as never }),
      ).rejects.toThrow();
      await expect(
        prisma().tournamentMatch.create({ data: { tournamentId: w.t.id, stageId: w.stage.id, homeSlot: 'X', awaySlot: 'Y', status: 'scheduled', homeScore: -1 } as never }),
      ).rejects.toThrow();
    });

    it('a team in a match cannot be deleted, and its entry cannot be withdrawn', async () => {
      const w = await world();
      await createMatch(w);
      await http().delete(`/teams/${w.home.team.id}/tournament-entries/${w.home.entry.id}`).set(bearer(w.home.token)).expect(409);
      await http().delete(`/teams/${w.home.team.id}`).set(bearer(w.superadmin.token)).expect(409);
      expect(await prisma().grassrootsTeam.count({ where: { id: w.home.team.id } })).toBe(1);
    });

    it('a tournament is started by an editor or superadmin (never a coordinator), and matches stay writable while it runs', async () => {
      const w = await world();
      await http().post(`/admin/tournaments/${w.t.id}/start`).set(bearer(w.coordinator.token)).expect(403);
      await http().post(`/admin/tournaments/${w.t.id}/start`).set(bearer(w.superadmin.token)).expect(200);
      await http().post(`/admin/tournaments/${w.t.id}/start`).set(bearer(w.superadmin.token)).expect(409);
      expect((await prisma().tournament.findUniqueOrThrow({ where: { id: w.t.id } })).status).toBe('running');
      const m = await createMatch(w);
      await http().post(adminMatches(w, `/${m.id}/postpone`)).set(bearer(w.coordinator.token)).expect(200);
      expect(await prisma().adminActionLog.count({ where: { action: 'tournament.started' } })).toBe(1);
    });

    it('stops the writes outside open and running, and writes only known audit actions', async () => {
      const w = await world();
      const m = await createMatch(w);
      await http().post(adminMatches(w, `/${m.id}/postpone`)).set(bearer(w.coordinator.token)).expect(200);
      await http().post(adminMatches(w, `/${m.id}/reschedule`)).set(bearer(w.coordinator.token)).send({ scheduledAt: '2027-03-01T10:00:00.000Z' }).expect(200);
      await prisma().tournament.update({ where: { id: w.t.id }, data: { status: 'finished' } });
      await http().post(adminMatches(w, `/${m.id}/postpone`)).set(bearer(w.coordinator.token)).expect(409);
      const rows = await prisma().adminActionLog.findMany({ where: { targetType: 'tournament_match' } });
      expect(rows.length).toBeGreaterThanOrEqual(3);
      for (const r of rows) expect(ADMIN_ACTION_LOG_ACTION_VALUES as readonly string[]).toContain(r.action);
      expect(rows.every((r) => r.action.startsWith('tournament.match_'))).toBe(true);
    });
  });

  it('keeps the guardian-consent key helper exported (clearance still binds consent to the guardian address)', () => {
    expect(guardianAddressKey('A@b.co')).toBe(guardianAddressKey(' a@B.co '));
  });
});
