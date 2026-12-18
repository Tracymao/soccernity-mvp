import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { AccountDeletionSweepService } from '../src/modules/account-deletion/account-deletion-sweep.service';
import { AdminTokenService } from '../src/modules/admin/token/admin-token.service';
import { TokenService } from '../src/modules/auth/token/token.service';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';
import { seedDob } from './dob-seed';
import { hashGuardianToken } from '../src/modules/auth/guardian-consent/consent-token.constants';

// sprint-5/grassroots-records-service — Build Plan Section 4.5. This hits
// test/README.md's e2e triggers: transaction/isolation-level reasoning
// (the "first write is final" result race) and a real permission model
// enforced by joining through teamA/teamB.createdById against real rows.
// The mocked unit suite (src/modules/grassroots/*.spec.ts) covers the
// DTO validation, the state-machine rejections, the 404-vs-403 ordering
// and the fast-path 409s; this file covers the parts a mock can't prove.
//
// Users are seeded directly via Prisma + a real TokenService-minted
// access token (the createUser() helper), not POST /auth/register — the
// same pattern clubs.e2e-spec.ts / feed-reactions.e2e-spec.ts use. None
// of the Grassroots endpoints carry @AuthRateLimit(), so this is a speed
// choice, not a rate-limit workaround: every downstream request still
// exercises the real JwtAuthGuard -> TokenService.verifyAccessToken and
// (for writes) the real GuardianConsentGuard chain.
describe('Grassroots Records Service e2e (Section 4.5)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await app.close();
    await disconnectTestPrismaClient();
  });

  async function createUser(label: string): Promise<{ userId: string; accessToken: string }> {
    const prisma = getTestPrismaClient();
    const user = await prisma.user.create({
      data: {
        email: `e2e-grassroots-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        passwordHash: 'unused-in-this-e2e-spec-file',
        displayName: `E2E Grassroots ${label}`,
        verificationStatus: 'verified', // W3 gates: a verified email (B-118) and a username (B-027) so this actor can post
        username: `e2e_${Math.random().toString(36).slice(2, 12)}`,
        dateOfBirth: seedDob('1994-05-05'), // adult — GuardianConsentGuard passes
        isMinor: false,
      },
    });
    const tokenService = app.get(TokenService);
    const { accessToken } = await tokenService.issueTokenPair(user.id, user.role);
    return { userId: user.id, accessToken: accessToken.token };
  }

  function server() {
    return app.getHttpServer();
  }

  async function createTeam(
    token: string,
    over: Partial<{ name: string; city: string; leagueType: string }> = {},
  ): Promise<string> {
    const res = await request(server())
      .post('/teams')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: over.name ?? 'Alpha FC', city: over.city ?? 'London', leagueType: over.leagueType ?? 'informal' })
      .expect(201);
    return res.body.id as string;
  }

  // ---------- Teams ----------

  describe('POST /teams + GET /teams/:id', () => {
    it('creates a team owned by the caller, and GET /teams/:id exposes no organiser PII', async () => {
      const organiser = await createUser('team-owner');

      const create = await request(server())
        .post('/teams')
        .set('Authorization', `Bearer ${organiser.accessToken}`)
        .send({ name: 'Hackney Wick FC', city: 'London', leagueType: 'school' })
        .expect(201);

      expect(create.body).toEqual({
        id: expect.any(String),
        name: 'Hackney Wick FC',
        city: 'London',
        leagueType: 'school',
        createdById: organiser.userId,
        verified: false,
        reclaimed: false,
      });

      const get = await request(server())
        .get(`/teams/${create.body.id}`)
        .set('Authorization', `Bearer ${organiser.accessToken}`)
        .expect(200);

      // createdById is fine (an opaque id); no email / nested user.
      expect(get.body.createdById).toBe(organiser.userId);
      expect(get.body).not.toHaveProperty('createdBy');
      expect(JSON.stringify(get.body)).not.toContain('@example.com');
    });

    it('GET /teams/:id 404s for a non-existent id; POST /teams requires auth', async () => {
      const { accessToken } = await createUser('team-404');
      await request(server()).get('/teams/does-not-exist').set('Authorization', `Bearer ${accessToken}`).expect(404);
      await request(server()).post('/teams').send({ name: 'X Y', city: 'Z Z', leagueType: 'informal' }).expect(401);
    });

    // backend/team-organiser-flag — proves the real Postgres round-trip a
    // mock can't: the User.isTeamOrganiser update happens inside the SAME
    // transaction as the GrassrootsTeam insert (createTeam(), a real
    // interactive $transaction against Postgres), and is visible
    // immediately afterward via GET /users/:id — with the SAME access
    // token, no re-login — which is exactly the manual trace this
    // feature's own frontend gating depends on.
    it('flips User.isTeamOrganiser to true, real in Postgres, visible on GET /users/:id with no re-login', async () => {
      const { userId, accessToken } = await createUser('organiser-flag');

      const before = await request(server())
        .get(`/users/${userId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect(before.body.isTeamOrganiser).toBe(false);

      await request(server())
        .post('/teams')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Riverside FC', city: 'London', leagueType: 'informal' })
        .expect(201);

      const after = await request(server())
        .get(`/users/${userId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect(after.body.isTeamOrganiser).toBe(true);

      // Real, direct Postgres confirmation — not just trusting the HTTP
      // response shape.
      const prisma = getTestPrismaClient();
      const row = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(row.isTeamOrganiser).toBe(true);
    });

    it('never sets isTeamOrganiser via a second team registration (already true, stays true — set once, never unset)', async () => {
      const { userId, accessToken } = await createUser('organiser-flag-twice');

      await createTeam(accessToken, { name: 'First FC' });
      await createTeam(accessToken, { name: 'Second FC' });

      const prisma = getTestPrismaClient();
      const row = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(row.isTeamOrganiser).toBe(true);
    });
  });

  describe('GET /teams?city=', () => {
    it('filters by exact city and keyset-paginates alphabetically by name', async () => {
      const owner = await createUser('list-owner');
      await createTeam(owner.accessToken, { name: 'Zulu FC', city: 'Leeds' });
      await createTeam(owner.accessToken, { name: 'Alpha FC', city: 'Leeds' });
      await createTeam(owner.accessToken, { name: 'Bravo FC', city: 'Leeds' });
      await createTeam(owner.accessToken, { name: 'Other FC', city: 'Bristol' });

      const page1 = await request(server())
        .get('/teams?city=Leeds&limit=2')
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .expect(200);
      expect(page1.body.items.map((t: { name: string }) => t.name)).toEqual(['Alpha FC', 'Bravo FC']);
      expect(page1.body.nextCursor).toEqual(expect.any(String));

      const page2 = await request(server())
        .get(`/teams?city=Leeds&limit=2&cursor=${encodeURIComponent(page1.body.nextCursor)}`)
        .set('Authorization', `Bearer ${owner.accessToken}`)
        .expect(200);
      expect(page2.body.items.map((t: { name: string }) => t.name)).toEqual(['Zulu FC']);
      expect(page2.body.nextCursor).toBeNull();
    });
  });

  // ---------- Fixtures: permission model (Decision Log #255) ----------

  describe('POST /fixtures — permission model', () => {
    it('lets the creator of teamA schedule a fixture (teamB registered, different owner)', async () => {
      const orgA = await createUser('fx-a');
      const orgB = await createUser('fx-b');
      const teamA = await createTeam(orgA.accessToken, { name: 'A FC' });
      const teamB = await createTeam(orgB.accessToken, { name: 'B FC' });

      const res = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-01T14:00:00.000Z', venue: 'Hackney Marshes' })
        .expect(201);

      expect(res.body.status).toBe('scheduled');
      expect(res.body.teamA.id).toBe(teamA);
      expect(res.body.teamB.id).toBe(teamB);
      expect(res.body.result).toBeNull();
    });

    it('403s when the caller is not the creator of teamA (even if they own teamB)', async () => {
      const orgA = await createUser('fx-403-a');
      const orgB = await createUser('fx-403-b');
      const teamA = await createTeam(orgA.accessToken, { name: 'A FC' });
      const teamB = await createTeam(orgB.accessToken, { name: 'B FC' });

      await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${orgB.accessToken}`)
        .send({ teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(403);
    });

    it('404s (not 403) when teamA does not exist, before the authz check', async () => {
      const org = await createUser('fx-404');
      await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ teamAId: '11111111-1111-4111-8111-111111111111', scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(404);
    });

    it('400s when teamB === teamA', async () => {
      const org = await createUser('fx-same');
      const teamA = await createTeam(org.accessToken);
      await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ teamAId: teamA, teamBId: teamA, scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(400);
    });

    it('stores teamBId = null AND opponentName = null for the fully-TBD "Opponent TBC" state (Decision Log #256)', async () => {
      const org = await createUser('fx-tbc');
      const teamA = await createTeam(org.accessToken);

      const res = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ teamAId: teamA, scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);
      expect(res.body.teamBId).toBeNull();
      expect(res.body.teamB).toBeNull();
      expect(res.body.opponentName).toBeNull();

      const prisma = getTestPrismaClient();
      const row = await prisma.fixture.findUniqueOrThrow({ where: { id: res.body.id } });
      expect(row.teamBId).toBeNull();
      expect(row.opponentName).toBeNull();
    });
  });

  // ---------- Free-text opponent name (Decision Log #256, backend half) ----------

  describe('POST /fixtures — free-text opponentName', () => {
    it('persists a trimmed opponentName (teamBId null) and round-trips it through both fixture reads', async () => {
      const org = await createUser('fx-opp-name');
      const teamA = await createTeam(org.accessToken, { name: 'Home FC' });

      const created = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ teamAId: teamA, opponentName: '  Riverside FC  ', scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);
      expect(created.body.teamBId).toBeNull();
      expect(created.body.teamB).toBeNull();
      expect(created.body.opponentName).toBe('Riverside FC');

      const prisma = getTestPrismaClient();
      const row = await prisma.fixture.findUniqueOrThrow({ where: { id: created.body.id } });
      expect(row.opponentName).toBe('Riverside FC');

      const byId = await request(server())
        .get(`/fixtures/${created.body.id}`)
        .set('Authorization', `Bearer ${org.accessToken}`)
        .expect(200);
      expect(byId.body.opponentName).toBe('Riverside FC');

      const teamFixtures = await request(server())
        .get(`/teams/${teamA}/fixtures`)
        .set('Authorization', `Bearer ${org.accessToken}`)
        .expect(200);
      expect(teamFixtures.body.items[0].opponentName).toBe('Riverside FC');
    });

    it('400s when both teamBId and opponentName are supplied', async () => {
      const orgA = await createUser('fx-both-a');
      const orgB = await createUser('fx-both-b');
      const teamA = await createTeam(orgA.accessToken, { name: 'A FC' });
      const teamB = await createTeam(orgB.accessToken, { name: 'B FC' });

      await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ teamAId: teamA, teamBId: teamB, opponentName: 'Riverside FC', scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(400);

      const prisma = getTestPrismaClient();
      expect(await prisma.fixture.count()).toBe(0);
    });
  });

  // ---------- The status machine (Decision Log #254) ----------

  describe('PATCH /fixtures/:id/status + the full scheduled -> live -> result -> full_time machine', () => {
    async function scheduledFixture() {
      const orgA = await createUser('m-a');
      const orgB = await createUser('m-b');
      const teamA = await createTeam(orgA.accessToken, { name: 'A FC' });
      const teamB = await createTeam(orgB.accessToken, { name: 'B FC' });
      const res = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);
      // A fixture against another organiser's team counts once that organiser has accepted it.
      await request(server())
        .post(`/fixtures/${res.body.id}/accept`)
        .set('Authorization', `Bearer ${orgB.accessToken}`)
        .expect(200);
      return { fixtureId: res.body.id as string, orgA, orgB };
    }

    it('before teamB\'s organiser accepts, starting the match and logging a result are both 409; accepting is for teamB\'s organiser only', async () => {
      const orgA = await createUser('pend-a');
      const orgB = await createUser('pend-b');
      const teamA = await createTeam(orgA.accessToken, { name: 'A FC' });
      const teamB = await createTeam(orgB.accessToken, { name: 'B FC' });
      const res = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);
      const id = res.body.id as string;
      expect(res.body.teamBAcceptedAt).toBeNull();

      await request(server()).patch(`/fixtures/${id}/status`).set('Authorization', `Bearer ${orgA.accessToken}`).send({ status: 'live' }).expect(409);
      await request(server()).post(`/fixtures/${id}/result`).set('Authorization', `Bearer ${orgA.accessToken}`).send({ scoreA: 1, scoreB: 0 }).expect(409);
      // not listed on teamB's page while it waits, listed on teamA's
      const listB = await request(server()).get(`/teams/${teamB}/fixtures`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      expect(listB.body.items).toHaveLength(0);
      const listA = await request(server()).get(`/teams/${teamA}/fixtures`).set('Authorization', `Bearer ${orgA.accessToken}`).expect(200);
      expect(listA.body.items).toHaveLength(1);

      // the creating organiser cannot accept on the other side's behalf
      await request(server()).post(`/fixtures/${id}/accept`).set('Authorization', `Bearer ${orgA.accessToken}`).expect(403);
      await request(server()).post('/fixtures/missing/accept').set('Authorization', `Bearer ${orgB.accessToken}`).expect(404);

      const accepted = await request(server()).post(`/fixtures/${id}/accept`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      expect(accepted.body.teamBAcceptedAt).toEqual(expect.any(String));
      // accepting again changes nothing
      const again = await request(server()).post(`/fixtures/${id}/accept`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      expect(again.body.teamBAcceptedAt).toBe(accepted.body.teamBAcceptedAt);

      await request(server()).patch(`/fixtures/${id}/status`).set('Authorization', `Bearer ${orgA.accessToken}`).send({ status: 'live' }).expect(200);
      const listB2 = await request(server()).get(`/teams/${teamB}/fixtures`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      expect(listB2.body.items).toHaveLength(1);
    });

    it('a fixture between two teams of one organiser needs no acceptance, and one with a free-text opponent has nothing to accept', async () => {
      const org = await createUser('pend-self');
      const t1 = await createTeam(org.accessToken, { name: 'One FC' });
      const t2 = await createTeam(org.accessToken, { name: 'Two FC' });
      const own = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ teamAId: t1, teamBId: t2, scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);
      expect(own.body.teamBAcceptedAt).toEqual(expect.any(String));
      await request(server()).patch(`/fixtures/${own.body.id}/status`).set('Authorization', `Bearer ${org.accessToken}`).send({ status: 'live' }).expect(200);

      const free = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ teamAId: t1, opponentName: 'Riverside FC', scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);
      await request(server()).post(`/fixtures/${free.body.id}/accept`).set('Authorization', `Bearer ${org.accessToken}`).expect(409);
      await request(server()).patch(`/fixtures/${free.body.id}/status`).set('Authorization', `Bearer ${org.accessToken}`).send({ status: 'live' }).expect(200);
    });

    it('scheduled -> live (PATCH) -> full_time (POST result), each verified against Postgres', async () => {
      const { fixtureId, orgA } = await scheduledFixture();
      const prisma = getTestPrismaClient();

      const live = await request(server())
        .patch(`/fixtures/${fixtureId}/status`)
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ status: 'live' })
        .expect(200);
      expect(live.body.status).toBe('live');
      expect((await prisma.fixture.findUniqueOrThrow({ where: { id: fixtureId } })).status).toBe('live');

      const result = await request(server())
        .post(`/fixtures/${fixtureId}/result`)
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ scoreA: 3, scoreB: 2 })
        .expect(200);
      expect(result.body.status).toBe('full_time');
      expect(result.body.result).toMatchObject({ scoreA: 3, scoreB: 2 });

      const fixtureRow = await prisma.fixture.findUniqueOrThrow({ where: { id: fixtureId }, include: { result: true } });
      expect(fixtureRow.status).toBe('full_time');
      expect(fixtureRow.result).toMatchObject({ scoreA: 3, scoreB: 2, enteredById: orgA.userId });
    });

    it('the creator of teamB (not just teamA) can drive the machine', async () => {
      const { fixtureId, orgB } = await scheduledFixture();
      await request(server())
        .patch(`/fixtures/${fixtureId}/status`)
        .set('Authorization', `Bearer ${orgB.accessToken}`)
        .send({ status: 'live' })
        .expect(200);
      await request(server())
        .post(`/fixtures/${fixtureId}/result`)
        .set('Authorization', `Bearer ${orgB.accessToken}`)
        .send({ scoreA: 0, scoreB: 0 })
        .expect(200);
    });

    it('a stranger cannot PATCH status or log a result (403), and nothing changes', async () => {
      const { fixtureId } = await scheduledFixture();
      const stranger = await createUser('m-stranger');
      const prisma = getTestPrismaClient();

      await request(server())
        .patch(`/fixtures/${fixtureId}/status`)
        .set('Authorization', `Bearer ${stranger.accessToken}`)
        .send({ status: 'live' })
        .expect(403);
      await request(server())
        .post(`/fixtures/${fixtureId}/result`)
        .set('Authorization', `Bearer ${stranger.accessToken}`)
        .send({ scoreA: 9, scoreB: 9 })
        .expect(403);

      expect((await prisma.fixture.findUniqueOrThrow({ where: { id: fixtureId } })).status).toBe('scheduled');
      expect(await prisma.result.count({ where: { fixtureId } })).toBe(0);
    });

    it('rejects illegal transitions with 409, naming current + requested status', async () => {
      const { fixtureId, orgA } = await scheduledFixture();

      // scheduled -> full_time via PATCH is not allowed (that path is result-only)
      const badJump = await request(server())
        .patch(`/fixtures/${fixtureId}/status`)
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ status: 'full_time' })
        .expect(409);
      expect(badJump.body.message).toMatch(/"scheduled" to "full_time"/);

      // reach full_time, then any further PATCH is 409
      await request(server())
        .post(`/fixtures/${fixtureId}/result`)
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ scoreA: 1, scoreB: 1 })
        .expect(200);
      await request(server())
        .patch(`/fixtures/${fixtureId}/status`)
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ status: 'live' })
        .expect(409);
    });

    it('rejects PATCH status: "scheduled" at the DTO layer (400, not 409)', async () => {
      const { fixtureId, orgA } = await scheduledFixture();
      await request(server())
        .patch(`/fixtures/${fixtureId}/status`)
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ status: 'scheduled' })
        .expect(400);
    });
  });

  // ---------- "First write is final" + the genuine race (Decision Log #255) ----------

  describe('POST /fixtures/:id/result — first write is final', () => {
    async function scheduledFixtureOwnedBy(): Promise<{ fixtureId: string; org: { userId: string; accessToken: string } }> {
      const org = await createUser('race-owner');
      const teamA = await createTeam(org.accessToken, { name: 'A FC' });
      const res = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ teamAId: teamA, scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);
      return { fixtureId: res.body.id, org };
    }

    it('a second sequential submission is a 409, and the original score is untouched', async () => {
      const { fixtureId, org } = await scheduledFixtureOwnedBy();
      const prisma = getTestPrismaClient();

      await request(server())
        .post(`/fixtures/${fixtureId}/result`)
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ scoreA: 2, scoreB: 1 })
        .expect(200);

      const second = await request(server())
        .post(`/fixtures/${fixtureId}/result`)
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ scoreA: 5, scoreB: 5 })
        .expect(409);
      expect(second.body.message).toMatch(/already been recorded/i);

      const row = await prisma.result.findUniqueOrThrow({ where: { fixtureId } });
      expect(row).toMatchObject({ scoreA: 2, scoreB: 1 });
    });

    it('two concurrent submissions: exactly one 200 and one 409, and Postgres holds exactly one consistent Result', async () => {
      const { fixtureId, org } = await scheduledFixtureOwnedBy();
      const prisma = getTestPrismaClient();

      const fire = (scoreA: number, scoreB: number) =>
        request(server())
          .post(`/fixtures/${fixtureId}/result`)
          .set('Authorization', `Bearer ${org.accessToken}`)
          .send({ scoreA, scoreB });

      const [r1, r2] = await Promise.all([fire(1, 0), fire(0, 1)]);
      const statuses = [r1.status, r2.status].sort();
      expect(statuses).toEqual([200, 409]);

      const results = await prisma.result.findMany({ where: { fixtureId } });
      expect(results).toHaveLength(1);
      // The single stored result must match whichever request won.
      const winner = r1.status === 200 ? r1 : r2;
      expect(results[0]).toMatchObject({
        scoreA: winner.body.result.scoreA,
        scoreB: winner.body.result.scoreB,
      });
      expect((await prisma.fixture.findUniqueOrThrow({ where: { id: fixtureId } })).status).toBe('full_time');
    });
  });

  // ---------- GET /fixtures/:id + GET /teams/:id/fixtures ----------

  describe('GET /fixtures/:id + GET /teams/:id/fixtures', () => {
    it('GET /fixtures/:id 404s for a missing id and includes status + teams + result', async () => {
      const org = await createUser('get-fx');
      const teamA = await createTeam(org.accessToken);
      const created = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ teamAId: teamA, scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);

      await request(server()).get('/fixtures/missing').set('Authorization', `Bearer ${org.accessToken}`).expect(404);

      const got = await request(server())
        .get(`/fixtures/${created.body.id}`)
        .set('Authorization', `Bearer ${org.accessToken}`)
        .expect(200);
      expect(got.body).toMatchObject({ status: 'scheduled', result: null });
      expect(got.body.teamA).toMatchObject({ id: teamA });
    });

    it('GET /teams/:id/fixtures lists fixtures the team is in (as A or B), newest-scheduled-first, keyset-paginated', async () => {
      const org = await createUser('teamfx-owner');
      const opponentOrg = await createUser('teamfx-opp');
      const home = await createTeam(org.accessToken, { name: 'Home FC' });
      const away = await createTeam(opponentOrg.accessToken, { name: 'Away FC' });

      // home as teamA in two fixtures, home as teamB in one (created by the opponent)
      const mk = (token: string, teamAId: string, teamBId: string, when: string) =>
        request(server())
          .post('/fixtures')
          .set('Authorization', `Bearer ${token}`)
          .send({ teamAId, teamBId, scheduledAt: when })
          .expect(201);

      const f1 = await mk(org.accessToken, home, away, '2026-09-01T14:00:00.000Z');
      const f2 = await mk(org.accessToken, home, away, '2026-10-01T14:00:00.000Z');
      const f3 = await mk(opponentOrg.accessToken, away, home, '2026-11-01T14:00:00.000Z');
      // home is teamB in f3, so it is listed on home's page once home's organiser has accepted it
      await request(server()).post(`/fixtures/${f3.body.id}/accept`).set('Authorization', `Bearer ${org.accessToken}`).expect(200);

      const page1 = await request(server())
        .get(`/teams/${home}/fixtures?limit=2`)
        .set('Authorization', `Bearer ${org.accessToken}`)
        .expect(200);
      expect(page1.body.items.map((f: { id: string }) => f.id)).toEqual([f3.body.id, f2.body.id]);
      expect(page1.body.nextCursor).toEqual(expect.any(String));

      const page2 = await request(server())
        .get(`/teams/${home}/fixtures?limit=2&cursor=${encodeURIComponent(page1.body.nextCursor)}`)
        .set('Authorization', `Bearer ${org.accessToken}`)
        .expect(200);
      expect(page2.body.items.map((f: { id: string }) => f.id)).toEqual([f1.body.id]);
      expect(page2.body.nextCursor).toBeNull();

      await request(server())
        .get('/teams/does-not-exist/fixtures')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .expect(404);
    });
  });
  // sprint-5/grassroots-team-dormant-reclaim. Real Postgres: the (name, city)
  // match, the guarded reassignment, and the dormant-only delete, driven from
  // a genuinely anonymised organiser (the real AccountDeletionSweepService,
  // not a hand-set createdById = null) so the "dormant team exists in
  // practice" precondition is proven rather than assumed.
  describe('POST /teams — dormant reclaim + DELETE /teams/:id (admin-only)', () => {
    async function createAdmin(label: string, role: string): Promise<string> {
      const prisma = getTestPrismaClient();
      const admin = await prisma.adminUser.create({
        data: { email: `e2e-gr-admin-${label}-${Date.now()}@example.com`, passwordHash: 'unused', fullName: `E2E ${label}`, role },
      });
      const { accessToken } = await app.get(AdminTokenService).issueTokenPair(admin.id, admin.role);
      return accessToken.token;
    }

    const TEAM = { name: 'Hackney Wick FC', city: 'London', leagueType: 'informal' };

    async function anonymiseOrganiser(userId: string): Promise<void> {
      const prisma = getTestPrismaClient();
      await prisma.user.update({
        where: { id: userId },
        data: { accountStatus: 'pending_deletion', pendingDeletionAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) },
      });
      const result = await app.get(AccountDeletionSweepService).sweepPendingDeletions();
      expect(result.anonymizedUserIds).toContain(userId);
    }

    function post(token: string, body: object = TEAM) {
      return request(server()).post('/teams').set('Authorization', `Bearer ${token}`).send(body);
    }

    it('full trace: organiser anonymised -> dormant team -> new user registers same name/city -> reassigned, not duplicated -> new organiser runs fixtures/results', async () => {
      const prisma = getTestPrismaClient();
      const oldOrg = await createUser('old-org');
      const rival = await createUser('rival-org');
      const teamId = await createTeam(oldOrg.accessToken, TEAM);
      const rivalTeamId = await createTeam(rival.accessToken, { name: 'Rival FC' });
      // history that must survive the takeover
      const first = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${oldOrg.accessToken}`)
        .send({ teamAId: teamId, teamBId: rivalTeamId, scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);
      // the other team's organiser accepts it (a fixture against another organiser's team counts once accepted)
      await request(server()).post(`/fixtures/${first.body.id}/accept`).set('Authorization', `Bearer ${rival.accessToken}`).expect(200);

      await anonymiseOrganiser(oldOrg.userId);
      expect((await prisma.grassrootsTeam.findUnique({ where: { id: teamId } }))!.createdById).toBeNull();

      const newOrg = await createUser('new-org');
      const res = await post(newOrg.accessToken, { name: '  hackney wick fc ', city: 'LONDON', leagueType: 'school' }).expect(201);

      expect(res.body).toMatchObject({ id: teamId, createdById: newOrg.userId, reclaimed: true, name: 'Hackney Wick FC', leagueType: 'informal' });
      expect(res.body.message).toMatch(/no organiser/);
      expect(await prisma.grassrootsTeam.count({ where: { city: { equals: 'London', mode: 'insensitive' } } })).toBe(2); // Hackney Wick + Rival, no duplicate
      expect((await prisma.user.findUnique({ where: { id: newOrg.userId } }))!.isTeamOrganiser).toBe(true);
      expect(await prisma.fixture.findUnique({ where: { id: first.body.id } })).not.toBeNull();

      // the new organiser can now do everything an organiser can, on the reclaimed team
      const second = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${newOrg.accessToken}`)
        .send({ teamAId: teamId, teamBId: rivalTeamId, scheduledAt: '2026-10-08T14:00:00.000Z' })
        .expect(201);
      await request(server()).post(`/fixtures/${second.body.id}/accept`).set('Authorization', `Bearer ${rival.accessToken}`).expect(200);
      await request(server())
        .patch(`/fixtures/${second.body.id}/status`)
        .set('Authorization', `Bearer ${newOrg.accessToken}`)
        .send({ status: 'live' })
        .expect(200);
      await request(server())
        .post(`/fixtures/${second.body.id}/result`)
        .set('Authorization', `Bearer ${newOrg.accessToken}`)
        .send({ scoreA: 2, scoreB: 1 })
        .expect(200);
      // ...and it also may log a result on the pre-anonymisation fixture (teamA is now theirs)
      await request(server())
        .post(`/fixtures/${first.body.id}/result`)
        .set('Authorization', `Bearer ${newOrg.accessToken}`)
        .send({ scoreA: 1, scoreB: 1 })
        .expect(200);
      // the anonymised old organiser has no standing on it any more
      await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${oldOrg.accessToken}`)
        .send({ teamAId: teamId, scheduledAt: '2026-10-15T14:00:00.000Z' })
        .expect(403);
    });

    it('409s on a duplicate of a LIVE team (case-insensitive, trimmed) and creates nothing', async () => {
      const prisma = getTestPrismaClient();
      const org = await createUser('live-org');
      await createTeam(org.accessToken, TEAM);
      const other = await createUser('other');

      await post(other.accessToken, { name: 'HACKNEY WICK FC ', city: ' london', leagueType: 'informal' }).expect(409);

      expect(await prisma.grassrootsTeam.count()).toBe(1);
      expect((await prisma.user.findUnique({ where: { id: other.userId } }))!.isTeamOrganiser).toBe(false);
    });

    it('two concurrent claimants of one dormant team: exactly one wins, the other 409s, no duplicate row', async () => {
      const prisma = getTestPrismaClient();
      const oldOrg = await createUser('race-old');
      const teamId = await createTeam(oldOrg.accessToken, TEAM);
      await anonymiseOrganiser(oldOrg.userId);
      const a = await createUser('race-a');
      const b = await createUser('race-b');

      const [ra, rb] = await Promise.all([post(a.accessToken), post(b.accessToken)]);

      expect([ra.status, rb.status].sort()).toEqual([201, 409]);
      expect(await prisma.grassrootsTeam.count()).toBe(1);
      const winner = ra.status === 201 ? a : b;
      expect((await prisma.grassrootsTeam.findUnique({ where: { id: teamId } }))!.createdById).toBe(winner.userId);
    });

    it('two concurrent registrations of a brand-new name/city: exactly one team is created', async () => {
      const prisma = getTestPrismaClient();
      const a = await createUser('new-a');
      const b = await createUser('new-b');

      const [ra, rb] = await Promise.all([post(a.accessToken), post(b.accessToken)]);

      expect([ra.status, rb.status].sort()).toEqual([201, 409]);
      expect(await prisma.grassrootsTeam.count()).toBe(1);
    });

    it('DELETE: an admin (moderator) removes a dormant, fixture-less team; a genuinely new team can then be registered', async () => {
      const prisma = getTestPrismaClient();
      const oldOrg = await createUser('del-old');
      const teamId = await createTeam(oldOrg.accessToken, TEAM);
      await anonymiseOrganiser(oldOrg.userId);
      const newOrg = await createUser('del-new');
      const admin = await createAdmin('mod', 'moderator');

      await request(server()).delete(`/teams/${teamId}`).set('Authorization', `Bearer ${admin}`).expect(204);
      expect(await prisma.grassrootsTeam.findUnique({ where: { id: teamId } })).toBeNull();
      // The removal is recorded, with the team as the target.
      expect(await prisma.adminActionLog.count({ where: { action: 'grassroots_team.deleted', targetType: 'grassroots_team', targetId: teamId } })).toBe(1);

      const fresh = await post(newOrg.accessToken).expect(201);
      expect(fresh.body.id).not.toBe(teamId);
      expect(fresh.body.reclaimed).toBe(false);
    });

    it('DELETE: a regular user is rejected (401 — a User token is not an admin token) even on a genuinely dormant team; row untouched', async () => {
      const prisma = getTestPrismaClient();
      const oldOrg = await createUser('nonadmin-old');
      const teamId = await createTeam(oldOrg.accessToken, TEAM);
      await anonymiseOrganiser(oldOrg.userId);
      const stranger = await createUser('nonadmin-stranger');

      await request(server()).delete(`/teams/${teamId}`).set('Authorization', `Bearer ${stranger.accessToken}`).expect(401);
      await request(server()).delete(`/teams/${teamId}`).expect(401);
      expect(await prisma.grassrootsTeam.findUnique({ where: { id: teamId } })).not.toBeNull();
    });

    it('DELETE: an admin without moderator/superadmin (editor) gets 403; row untouched', async () => {
      const prisma = getTestPrismaClient();
      const oldOrg = await createUser('editor-old');
      const teamId = await createTeam(oldOrg.accessToken, TEAM);
      await anonymiseOrganiser(oldOrg.userId);
      const editor = await createAdmin('editor', 'editor');

      await request(server()).delete(`/teams/${teamId}`).set('Authorization', `Bearer ${editor}`).expect(403);
      expect(await prisma.grassrootsTeam.findUnique({ where: { id: teamId } })).not.toBeNull();
    });

    it('DELETE: refuses a LIVE team even for a superadmin; row untouched', async () => {
      const prisma = getTestPrismaClient();
      const org = await createUser('del-live');
      const teamId = await createTeam(org.accessToken, TEAM);
      const admin = await createAdmin('super', 'superadmin');

      await request(server()).delete(`/teams/${teamId}`).set('Authorization', `Bearer ${admin}`).expect(409);
      expect((await prisma.grassrootsTeam.findUnique({ where: { id: teamId } }))!.createdById).toBe(org.userId);
    });

    it('DELETE: refuses a dormant team that has fixtures (as either side) — history is kept, reclaim is the only route', async () => {
      const prisma = getTestPrismaClient();
      const oldOrg = await createUser('hist-old');
      const other = await createUser('hist-other');
      const dormantId = await createTeam(oldOrg.accessToken, TEAM);
      const otherTeamId = await createTeam(other.accessToken, { name: 'Other FC' });
      await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${other.accessToken}`)
        .send({ teamAId: otherTeamId, teamBId: dormantId, scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);
      await anonymiseOrganiser(oldOrg.userId);
      const admin = await createAdmin('hist', 'moderator');

      await request(server()).delete(`/teams/${dormantId}`).set('Authorization', `Bearer ${admin}`).expect(409);
      expect(await prisma.grassrootsTeam.findUnique({ where: { id: dormantId } })).not.toBeNull();
    });

    it('DELETE: 404 for a non-existent team (admin)', async () => {
      const admin = await createAdmin('404', 'moderator');
      await request(server()).delete('/teams/does-not-exist').set('Authorization', `Bearer ${admin}`).expect(404);
    });
  });

  // ---------- Pre-publication sensitive-content screen (Russmedia obligation) ----------

  describe('pre-publication sensitive-content screen', () => {
    async function moderatorToken(): Promise<string> {
      const prisma = getTestPrismaClient();
      const admin = await prisma.adminUser.create({
        data: {
          email: `e2e-gr-screen-admin-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
          passwordHash: 'unused',
          fullName: 'E2E Screen Mod',
          role: 'moderator',
        },
      });
      const { accessToken } = await app.get(AdminTokenService).issueTokenPair(admin.id, admin.role);
      return accessToken.token;
    }

    it('a flagged team name is refused with a 422, nothing is saved, and the submitter is not made an organiser', async () => {
      const prisma = getTestPrismaClient();
      const org = await createUser('screen-team-refused');

      const res = await request(server())
        .post('/teams')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ name: 'Cancer Survivors FC', city: 'London', leagueType: 'informal' })
        .expect(422);

      expect(res.body.code).toBe('sensitive_content_review_required');
      expect(res.body.flaggedFields).toEqual([{ field: 'name', categories: ['health'] }]);
      expect(JSON.stringify(res.body)).not.toMatch(/survivor/i);
      expect(await prisma.grassrootsTeam.count()).toBe(0);
      expect(await prisma.report.count()).toBe(0);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: org.userId } })).isTeamOrganiser).toBe(false);
    });

    it('confirming publishes the team AND the confirmed submission shows up in the admin Moderation Queue (no parallel queue)', async () => {
      const prisma = getTestPrismaClient();
      const org = await createUser('screen-team-confirmed');
      const mod = await moderatorToken();

      const created = await request(server())
        .post('/teams')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ name: 'Cancer Survivors FC', city: 'London', leagueType: 'informal', confirmSensitive: true })
        .expect(201);

      const rows = await prisma.report.findMany();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        reporterId: null,
        reporterContactEmail: null,
        targetType: 'grassroots_team',
        targetId: created.body.id,
        status: 'open',
        concernsMinor: false,
      });
      expect(rows[0].reason).toMatch(/^\[Automated: pre-publication sensitive-content screen\]/);
      expect(rows[0].reason).toContain('name (health)');
      expect(rows[0].reason).not.toMatch(/survivor/i);

      const queue = await request(server())
        .get('/admin/moderation/reports')
        .set('Authorization', `Bearer ${mod}`)
        .expect(200);
      expect(queue.body.items.map((r: { id: string }) => r.id)).toContain(rows[0].id);
    });

    it('a clean team creates no Report', async () => {
      const prisma = getTestPrismaClient();
      const org = await createUser('screen-team-clean');
      await createTeam(org.accessToken, { name: 'Hackney Wick FC' });
      expect(await prisma.report.count()).toBe(0);
    });

    it('fixtures: flagged venue -> 422 and no row; confirmed -> fixture saved + Report against the fixture, which the admin can action', async () => {
      const prisma = getTestPrismaClient();
      const org = await createUser('screen-fixture');
      const mod = await moderatorToken();
      const teamId = await createTeam(org.accessToken);
      const body = { teamAId: teamId, scheduledAt: '2026-11-01T14:00:00.000Z', venue: 'St Mary Church Hall' };

      const refused = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send(body)
        .expect(422);
      expect(refused.body.flaggedFields).toEqual([{ field: 'venue', categories: ['religion'] }]);
      expect(await prisma.fixture.count()).toBe(0);
      expect(await prisma.report.count()).toBe(0);

      const ok = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ ...body, confirmSensitive: true })
        .expect(201);
      expect(ok.body.venue).toBe('St Mary Church Hall');

      const report = await prisma.report.findFirstOrThrow();
      expect(report).toMatchObject({ targetType: 'fixture', targetId: ok.body.id, reporterId: null });

      // The reported user resolves to teamA's organiser, so the normal
      // action flow (which notifies the reported user) works on this row.
      await request(server())
        .patch(`/admin/moderation/reports/${report.id}`)
        .set('Authorization', `Bearer ${mod}`)
        .send({ action: 'dismissed' })
        .expect(200);
      expect((await prisma.report.findUniqueOrThrow({ where: { id: report.id } })).status).toBe('reviewed');
    });

    it('a non-organiser gets the 403, not the screen (no 422 for someone who may not create the fixture)', async () => {
      const owner = await createUser('screen-owner');
      const stranger = await createUser('screen-stranger');
      const teamId = await createTeam(owner.accessToken);

      await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${stranger.accessToken}`)
        .send({ teamAId: teamId, scheduledAt: '2026-11-01T14:00:00.000Z', venue: 'St Mary Church Hall' })
        .expect(403);
    });
  });

  // B-199 (Decision Log #411 item 6, #367, #370): Grassroots record-keeping is
  // limited while an account is restricted-pending. Every Grassroots WRITE carries
  // the consent and email guards (write-route-guards.spec.ts pins that at unit
  // level); this proves it end to end for a real minor whose guardian has not yet
  // approved, and that the reads stay open.
  describe('a restricted-pending minor (guardian consent not yet confirmed)', () => {
    async function createPendingMinor(): Promise<{ userId: string; accessToken: string }> {
      const prisma = getTestPrismaClient();
      const user = await prisma.user.create({
        data: {
          email: `e2e-grassroots-pending-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
          passwordHash: 'unused-in-this-e2e-spec-file',
          displayName: 'E2E Grassroots Pending Minor',
          verificationStatus: 'verified',
          username: `e2e_${Math.random().toString(36).slice(2, 12)}`,
          dateOfBirth: seedDob('2011-09-04'),
          isMinor: true,
          guardian: {
            create: {
              name: 'Guardian',
              email: `guardian-pending-${Date.now()}@example.com`,
              relationship: 'Parent',
              consentStatus: 'pending',
              consentTokenHash: hashGuardianToken(`tok-pending-${Date.now()}-${Math.random().toString(36).slice(2)}`),
              consentTokenExpiresAt: new Date(Date.now() + 86_400_000),
            },
          },
        },
      });
      const { accessToken } = await app.get(TokenService).issueTokenPair(user.id, user.role);
      return { userId: user.id, accessToken: accessToken.token };
    }

    it('is refused (403, guardian_consent_pending) on POST /teams, POST /fixtures, POST /fixtures/:id/result and PATCH /fixtures/:id/status', async () => {
      const organiser = await createUser('pending-organiser');
      const teamId = await createTeam(organiser.accessToken, { name: 'Pending Test FC' });
      const fixture = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${organiser.accessToken}`)
        .send({ teamAId: teamId, scheduledAt: '2026-11-01T14:00:00.000Z' })
        .expect(201);
      const fixtureId = fixture.body.id as string;

      const pending = await createPendingMinor();
      const auth = { Authorization: `Bearer ${pending.accessToken}` };

      const team = await request(server())
        .post('/teams')
        .set(auth)
        .send({ name: 'Minor FC', city: 'London', leagueType: 'school' })
        .expect(403);
      expect(team.body.code).toBe('guardian_consent_pending');

      await request(server())
        .post('/fixtures')
        .set(auth)
        .send({ teamAId: teamId, scheduledAt: '2026-11-02T14:00:00.000Z' })
        .expect(403);
      await request(server())
        .patch(`/fixtures/${fixtureId}/status`)
        .set(auth)
        .send({ status: 'live' })
        .expect(403);
      await request(server())
        .post(`/fixtures/${fixtureId}/result`)
        .set(auth)
        .send({ scoreA: 1, scoreB: 0 })
        .expect(403);

      // Nothing was written by any of the four refused calls.
      const prisma = getTestPrismaClient();
      expect(await prisma.grassrootsTeam.count({ where: { createdById: pending.userId } })).toBe(0);
      expect((await prisma.fixture.findUniqueOrThrow({ where: { id: fixtureId } })).status).toBe('scheduled');
      expect(await prisma.result.count({ where: { fixtureId } })).toBe(0);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: pending.userId } })).isTeamOrganiser).toBe(false);
    });

    it('can still read: GET /teams and GET /teams/:id are open', async () => {
      const organiser = await createUser('pending-reader-owner');
      const teamId = await createTeam(organiser.accessToken, { name: 'Readable FC' });
      const pending = await createPendingMinor();
      const auth = { Authorization: `Bearer ${pending.accessToken}` };

      await request(server()).get('/teams').set(auth).expect(200);
      await request(server()).get(`/teams/${teamId}`).set(auth).expect(200);
    });
  });

  // ---------- Fixtures waiting for the second team's organiser (W3-H) ----------

  describe('GET /fixtures/waiting + acceptance notifications', () => {
    async function waitingFixture(
      orgA: { accessToken: string },
      teamAId: string,
      teamBId: string,
      scheduledAt: string,
      venue?: string,
    ): Promise<string> {
      const res = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ teamAId, teamBId, scheduledAt, ...(venue ? { venue } : {}) })
        .expect(201);
      return res.body.id as string;
    }

    it("lists, newest first, only fixtures against the caller's own teams that they have not accepted, with no contact details; nobody else sees them", async () => {
      const orgA = await createUser('wl-a');
      const orgB = await createUser('wl-b');
      const stranger = await createUser('wl-s');
      const teamA = await createTeam(orgA.accessToken, { name: 'Marshes FC' });
      const teamB = await createTeam(orgB.accessToken, { name: 'Riverside FC' });
      const older = await waitingFixture(orgA, teamA, teamB, '2026-10-01T14:00:00.000Z', 'Hackney Marshes');
      const newer = await waitingFixture(orgA, teamA, teamB, '2026-10-08T14:00:00.000Z');

      const list = await request(server()).get('/fixtures/waiting').set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      expect(list.body.nextCursor).toBeNull();
      expect(list.body.items.map((f: { id: string }) => f.id)).toEqual([newer, older]);
      expect(list.body.items[1]).toEqual({
        id: older,
        scheduledAt: '2026-10-01T14:00:00.000Z',
        venue: 'Hackney Marshes',
        teamA: { id: teamA, name: 'Marshes FC' },
        teamB: { id: teamB, name: 'Riverside FC' },
      });

      // the creating organiser and a stranger have nothing waiting; no 403/404 either
      for (const who of [orgA, stranger]) {
        const other = await request(server()).get('/fixtures/waiting').set('Authorization', `Bearer ${who.accessToken}`).expect(200);
        expect(other.body).toEqual({ items: [], nextCursor: null });
      }
      await request(server()).get('/fixtures/waiting').expect(401);

      // accepting one takes it off the list (and accepting twice is harmless)
      await request(server()).post(`/fixtures/${older}/accept`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      await request(server()).post(`/fixtures/${older}/accept`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      const after = await request(server()).get('/fixtures/waiting').set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      expect(after.body.items.map((f: { id: string }) => f.id)).toEqual([newer]);
    });

    it('pages with a cursor', async () => {
      const orgA = await createUser('wl-pa');
      const orgB = await createUser('wl-pb');
      const teamA = await createTeam(orgA.accessToken, { name: 'A FC' });
      const teamB = await createTeam(orgB.accessToken, { name: 'B FC' });
      const f1 = await waitingFixture(orgA, teamA, teamB, '2026-10-01T14:00:00.000Z');
      const f2 = await waitingFixture(orgA, teamA, teamB, '2026-10-02T14:00:00.000Z');
      const f3 = await waitingFixture(orgA, teamA, teamB, '2026-10-03T14:00:00.000Z');
      const auth = { Authorization: `Bearer ${orgB.accessToken}` };

      const p1 = await request(server()).get('/fixtures/waiting?limit=2').set(auth).expect(200);
      expect(p1.body.items.map((f: { id: string }) => f.id)).toEqual([f3, f2]);
      expect(p1.body.nextCursor).toEqual(expect.any(String));
      const p2 = await request(server()).get(`/fixtures/waiting?limit=2&cursor=${encodeURIComponent(p1.body.nextCursor)}`).set(auth).expect(200);
      expect(p2.body.items.map((f: { id: string }) => f.id)).toEqual([f1]);
      expect(p2.body.nextCursor).toBeNull();
    });

    it('fixtures between one person\'s own teams and free-text opponents never wait', async () => {
      const org = await createUser('wl-self');
      const t1 = await createTeam(org.accessToken, { name: 'One FC' });
      const t2 = await createTeam(org.accessToken, { name: 'Two FC' });
      await waitingFixture({ accessToken: org.accessToken }, t1, t2, '2026-10-01T14:00:00.000Z');
      await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${org.accessToken}`)
        .send({ teamAId: t1, opponentName: 'Riverside FC', scheduledAt: '2026-10-02T14:00:00.000Z' })
        .expect(201);
      const list = await request(server()).get('/fixtures/waiting').set('Authorization', `Bearer ${org.accessToken}`).expect(200);
      expect(list.body.items).toEqual([]);
      expect(await getTestPrismaClient().notification.count()).toBe(0);
    });

    it('leaves out a fixture created by someone with a Block between them and the caller, either direction', async () => {
      const orgA = await createUser('wl-ba');
      const orgB = await createUser('wl-bb');
      const teamA = await createTeam(orgA.accessToken, { name: 'A FC' });
      const teamB = await createTeam(orgB.accessToken, { name: 'B FC' });
      await waitingFixture(orgA, teamA, teamB, '2026-10-01T14:00:00.000Z');
      const prisma = getTestPrismaClient();
      await prisma.block.create({ data: { blockerId: orgA.userId, blockedId: orgB.userId } });
      const list = await request(server()).get('/fixtures/waiting').set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      expect(list.body.items).toEqual([]);
    });

    it('tells the second organiser on creation and the creating organiser once on acceptance, and nobody on a repeat accept', async () => {
      const orgA = await createUser('wl-na');
      const orgB = await createUser('wl-nb');
      const teamA = await createTeam(orgA.accessToken, { name: 'A FC' });
      const teamB = await createTeam(orgB.accessToken, { name: 'B FC' });
      const id = await waitingFixture(orgA, teamA, teamB, '2026-10-01T14:00:00.000Z');
      const prisma = getTestPrismaClient();

      expect(await prisma.notification.findMany({ select: { userId: true, type: true, payloadRefId: true } })).toEqual([
        { userId: orgB.userId, type: 'fixture_scheduled', payloadRefId: id },
      ]);

      await request(server()).post(`/fixtures/${id}/accept`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      await request(server()).post(`/fixtures/${id}/accept`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);

      const accepted = await prisma.notification.findMany({ where: { type: 'fixture_accepted' }, select: { userId: true, payloadRefId: true } });
      expect(accepted).toEqual([{ userId: orgA.userId, payloadRefId: id }]);

      // and the creating organiser reads it through GET /notifications, naming the team that accepted
      const feed = await request(server()).get('/notifications').set('Authorization', `Bearer ${orgA.accessToken}`).expect(200);
      expect(feed.body.items[0]).toMatchObject({ type: 'fixture_accepted', data: { fixture: { id, teamBName: 'B FC' } } });
    });

    it("the scheduled-fixture notice names the second team (where the waiting list is) only while the fixture waits for the reader", async () => {
      const orgA = await createUser('wl-sa');
      const orgB = await createUser('wl-sb');
      const teamA = await createTeam(orgA.accessToken, { name: 'A FC' });
      const teamB = await createTeam(orgB.accessToken, { name: 'B FC' });
      const id = await waitingFixture(orgA, teamA, teamB, '2026-10-01T14:00:00.000Z');
      const read = async () =>
        (await request(server()).get('/notifications').set('Authorization', `Bearer ${orgB.accessToken}`).expect(200)).body.items[0];

      expect(await read()).toMatchObject({ type: 'fixture_scheduled', data: { fixture: { id, waitingTeamId: teamB } } });
      await request(server()).post(`/fixtures/${id}/accept`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      expect(await read()).toMatchObject({ type: 'fixture_scheduled', data: { fixture: { id, waitingTeamId: null } } });
    });
  });

  // ---------- Declining a waiting fixture ----------

  describe('POST /fixtures/:id/decline', () => {
    async function setup(label: string) {
      const orgA = await createUser(`${label}-a`);
      const orgB = await createUser(`${label}-b`);
      const stranger = await createUser(`${label}-s`);
      const teamA = await createTeam(orgA.accessToken, { name: 'A FC' });
      const teamB = await createTeam(orgB.accessToken, { name: 'B FC' });
      return { orgA, orgB, stranger, teamA, teamB };
    }
    async function schedule(org: { accessToken: string }, body: Record<string, unknown>): Promise<string> {
      const res = await request(server()).post('/fixtures').set('Authorization', `Bearer ${org.accessToken}`).send(body).expect(201);
      return res.body.id as string;
    }
    const decline = (token: string, id: string) =>
      request(server()).post(`/fixtures/${id}/decline`).set('Authorization', `Bearer ${token}`);

    it("only the second team's organiser can decline; anyone else gets the answers accept gives, and nothing changes", async () => {
      const { orgA, orgB, stranger, teamA, teamB } = await setup('dc-perm');
      const id = await schedule(orgA, { teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-01T14:00:00.000Z' });
      const prisma = getTestPrismaClient();

      await request(server()).post('/fixtures/f/decline').expect(401);
      await decline(orgA.accessToken, id).expect(403);
      await decline(stranger.accessToken, id).expect(403);
      await decline(orgB.accessToken, '00000000-0000-0000-0000-000000000000').expect(404);
      expect(await prisma.fixture.count()).toBe(1);
      expect(await prisma.notification.count()).toBe(1);

      await decline(orgB.accessToken, id).expect(204);
      expect(await prisma.fixture.count()).toBe(0);
    });

    it('removes the fixture and its scheduled notices, leaves other fixtures and every result alone, and a second decline is a 404', async () => {
      const { orgA, orgB, teamA, teamB } = await setup('dc-del');
      const prisma = getTestPrismaClient();
      const doomed = await schedule(orgA, { teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-01T14:00:00.000Z' });
      const other = await schedule(orgA, { teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-02T14:00:00.000Z' });
      const played = await schedule(orgA, { teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-03T14:00:00.000Z' });
      await request(server()).post(`/fixtures/${played}/accept`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      await request(server()).post(`/fixtures/${played}/result`).set('Authorization', `Bearer ${orgA.accessToken}`).send({ scoreA: 2, scoreB: 1 }).expect(200);
      const resultsBefore = await prisma.result.findMany();

      await decline(orgB.accessToken, doomed).expect(204);

      await request(server()).get(`/fixtures/${doomed}`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(404);
      expect(await prisma.fixture.findMany({ select: { id: true }, orderBy: { id: 'asc' } })).toEqual(
        [{ id: other }, { id: played }].sort((x, y) => x.id.localeCompare(y.id)),
      );
      expect(await prisma.notification.count({ where: { payloadRefId: doomed } })).toBe(0);
      // the other waiting fixture and the played one keep theirs
      expect(await prisma.notification.count({ where: { type: 'fixture_scheduled', payloadRefId: other } })).toBe(1);
      expect(await prisma.notification.count({ where: { type: 'fixture_scheduled', payloadRefId: played } })).toBe(1);
      expect(await prisma.result.findMany()).toEqual(resultsBefore);
      const waiting = await request(server()).get('/fixtures/waiting').set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      expect(waiting.body.items.map((f: { id: string }) => f.id)).toEqual([other]);

      // a repeat decline answers like any fixture that does not exist
      await decline(orgB.accessToken, doomed).expect(404);
    });

    it('is refused once the fixture is accepted, started or finished, and for a free-text or TBC opponent, with nothing removed', async () => {
      const { orgA, orgB, stranger, teamA, teamB } = await setup('dc-state');
      const prisma = getTestPrismaClient();
      const accept = (id: string) => request(server()).post(`/fixtures/${id}/accept`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);

      const accepted = await schedule(orgA, { teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-01T14:00:00.000Z' });
      await accept(accepted);
      await decline(orgB.accessToken, accepted).expect(409);

      const started = await schedule(orgA, { teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-02T14:00:00.000Z' });
      await accept(started);
      await request(server()).patch(`/fixtures/${started}/status`).set('Authorization', `Bearer ${orgA.accessToken}`).send({ status: 'live' }).expect(200);
      await decline(orgB.accessToken, started).expect(409);

      const finished = await schedule(orgA, { teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-03T14:00:00.000Z' });
      await accept(finished);
      await request(server()).post(`/fixtures/${finished}/result`).set('Authorization', `Bearer ${orgB.accessToken}`).send({ scoreA: 0, scoreB: 3 }).expect(200);
      await decline(orgB.accessToken, finished).expect(409);

      // free-text and TBC opponents have nothing to decline: teamA's organiser 409 (as accept), anyone else 403
      const freeText = await schedule(orgA, { teamAId: teamA, opponentName: 'Riverside FC', scheduledAt: '2026-10-04T14:00:00.000Z' });
      const tbc = await schedule(orgA, { teamAId: teamA, scheduledAt: '2026-10-05T14:00:00.000Z' });
      for (const id of [freeText, tbc]) {
        await decline(orgA.accessToken, id).expect(409);
        await decline(orgB.accessToken, id).expect(403);
        await decline(stranger.accessToken, id).expect(403);
      }

      expect(await prisma.fixture.count()).toBe(5);
      expect(await prisma.result.count()).toBe(1);
      expect(await prisma.notification.count({ where: { type: 'fixture_declined' } })).toBe(0);
    });

    it('tells the creating organiser once with a notice that names the declining team and opens the creating team, with no fixture left', async () => {
      const { orgA, orgB, teamA, teamB } = await setup('dc-note');
      const id = await schedule(orgA, { teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-01T14:00:00.000Z' });
      const prisma = getTestPrismaClient();

      await decline(orgB.accessToken, id).expect(204);
      await decline(orgB.accessToken, id).expect(404);

      const rows = await prisma.notification.findMany({ select: { userId: true, type: true, actorId: true, payloadRefId: true } });
      expect(rows).toEqual([{ userId: orgA.userId, type: 'fixture_declined', actorId: orgB.userId, payloadRefId: `${teamA}:${teamB}` }]);

      const feed = await request(server()).get('/notifications').set('Authorization', `Bearer ${orgA.accessToken}`).expect(200);
      expect(feed.body.items).toHaveLength(1);
      expect(feed.body.items[0]).toMatchObject({
        type: 'fixture_declined',
        data: { fixtureDeclined: { decliningTeam: { id: teamB, name: 'B FC' }, creatingTeam: { id: teamA, name: 'A FC' } } },
      });
      // the declining organiser is told nothing
      const mine = await request(server()).get('/notifications').set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      expect(mine.body.items).toEqual([]);
    });

    it('sends no notice where there is a Block between the two organisers, but still removes the fixture; a Block made later hides the notice', async () => {
      const prisma = getTestPrismaClient();
      const blocked = await setup('dc-blk');
      const id = await schedule(blocked.orgA, { teamAId: blocked.teamA, teamBId: blocked.teamB, scheduledAt: '2026-10-01T14:00:00.000Z' });
      await prisma.block.create({ data: { blockerId: blocked.orgB.userId, blockedId: blocked.orgA.userId } });
      await decline(blocked.orgB.accessToken, id).expect(204);
      expect(await prisma.fixture.count()).toBe(0);
      expect(await prisma.notification.count({ where: { type: 'fixture_declined' } })).toBe(0);

      await resetDatabase();
      const later = await setup('dc-late');
      const id2 = await schedule(later.orgA, { teamAId: later.teamA, teamBId: later.teamB, scheduledAt: '2026-10-01T14:00:00.000Z' });
      await decline(later.orgB.accessToken, id2).expect(204);
      const before = await request(server()).get('/notifications').set('Authorization', `Bearer ${later.orgA.accessToken}`).expect(200);
      expect(before.body.items).toHaveLength(1);
      await prisma.block.create({ data: { blockerId: later.orgA.userId, blockedId: later.orgB.userId } });
      const after = await request(server()).get('/notifications').set('Authorization', `Bearer ${later.orgA.accessToken}`).expect(200);
      expect(after.body.items).toEqual([]);
    });

    it('a decline and an accept at the same moment have exactly one winner; the loser is a 409', async () => {
      const prisma = getTestPrismaClient();
      for (let round = 0; round < 4; round += 1) {
        await resetDatabase();
        const { orgA, orgB, teamA, teamB } = await setup(`dc-race${round}`);
        const id = await schedule(orgA, { teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-01T14:00:00.000Z' });

        const [d, a] = await Promise.all([
          decline(orgB.accessToken, id),
          request(server()).post(`/fixtures/${id}/accept`).set('Authorization', `Bearer ${orgB.accessToken}`),
        ]);

        const declineWon = d.status === 204;
        if (declineWon) {
          expect(a.status).toBe(409);
          expect(await prisma.fixture.count()).toBe(0);
          expect(await prisma.notification.count({ where: { type: 'fixture_declined' } })).toBe(1);
          expect(await prisma.notification.count({ where: { type: 'fixture_accepted' } })).toBe(0);
          expect(await prisma.notification.count({ where: { type: 'fixture_scheduled' } })).toBe(0);
        } else {
          expect(d.status).toBe(409);
          expect(a.status).toBe(200);
          expect(await prisma.fixture.count({ where: { id, teamBAcceptedAt: { not: null } } })).toBe(1);
          expect(await prisma.notification.count({ where: { type: 'fixture_accepted' } })).toBe(1);
          expect(await prisma.notification.count({ where: { type: 'fixture_declined' } })).toBe(0);
        }
      }
    });
  });

  // ---------- Opting out of an accepted fixture ----------

  describe('POST /fixtures/:id/cancel', () => {
    async function acceptedFixture(label: string) {
      const orgA = await createUser(`${label}-a`);
      const orgB = await createUser(`${label}-b`);
      const teamA = await createTeam(orgA.accessToken, { name: `A FC ${label}` });
      const teamB = await createTeam(orgB.accessToken, { name: `B FC ${label}` });
      const res = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);
      const id = res.body.id as string;
      await request(server()).post(`/fixtures/${id}/accept`).set('Authorization', `Bearer ${orgB.accessToken}`).expect(200);
      return { id, orgA, orgB, teamA, teamB };
    }
    const cancel = (id: string, token: string) =>
      request(server()).post(`/fixtures/${id}/cancel`).set('Authorization', `Bearer ${token}`);

    it('either organiser can cancel an accepted fixture; the other is told once; cancelling again is harmless', async () => {
      for (const side of ['a', 'b'] as const) {
        await resetDatabase();
        const { id, orgA, orgB } = await acceptedFixture(`c-${side}`);
        const [actor, other] = side === 'a' ? [orgA, orgB] : [orgB, orgA];
        const prisma = getTestPrismaClient();

        const res = await cancel(id, actor.accessToken).expect(200);
        expect(res.body.status).toBe('cancelled');
        expect((await prisma.fixture.findUniqueOrThrow({ where: { id } })).status).toBe('cancelled');

        await cancel(id, actor.accessToken).expect(200);
        await cancel(id, other.accessToken).expect(200); // the other side opting out too changes nothing

        const told = await prisma.notification.findMany({ where: { type: 'fixture_cancelled' }, select: { userId: true, payloadRefId: true } });
        expect(told).toEqual([{ userId: other.userId, payloadRefId: id }]);

        // and the other organiser reads it through GET /notifications
        const feed = await request(server()).get('/notifications').set('Authorization', `Bearer ${other.accessToken}`).expect(200);
        expect(feed.body.items.find((n: { type: string }) => n.type === 'fixture_cancelled')).toMatchObject({
          data: { fixture: { id, status: 'cancelled' } },
        });
      }
    });

    it('a stranger gets 403 and a missing fixture 404; nothing changes', async () => {
      const { id } = await acceptedFixture('c-auth');
      const stranger = await createUser('c-stranger');
      await cancel(id, stranger.accessToken).expect(403);
      await cancel('missing', stranger.accessToken).expect(404);
      await request(server()).post(`/fixtures/${id}/cancel`).expect(401);
      expect((await getTestPrismaClient().fixture.findUniqueOrThrow({ where: { id } })).status).toBe('scheduled');
    });

    it('a cancelled fixture cannot be started, ended or given a result, stays on both team pages marked cancelled, and is not waiting', async () => {
      const { id, orgA, orgB, teamA, teamB } = await acceptedFixture('c-after');
      await cancel(id, orgA.accessToken).expect(200);
      const auth = { Authorization: `Bearer ${orgB.accessToken}` };
      await request(server()).patch(`/fixtures/${id}/status`).set(auth).send({ status: 'live' }).expect(409);
      await request(server()).post(`/fixtures/${id}/result`).set(auth).send({ scoreA: 1, scoreB: 0 }).expect(409);
      for (const [team, org] of [[teamA, orgA], [teamB, orgB]] as const) {
        const list = await request(server()).get(`/teams/${team}/fixtures`).set('Authorization', `Bearer ${org.accessToken}`).expect(200);
        expect(list.body.items.map((f: { id: string; status: string }) => [f.id, f.status])).toEqual([[id, 'cancelled']]);
      }
      const waiting = await request(server()).get('/fixtures/waiting').set(auth).expect(200);
      expect(waiting.body.items).toEqual([]);
    });

    it('409s once the match has started or has a result, naming the status', async () => {
      const live = await acceptedFixture('c-live');
      await request(server()).patch(`/fixtures/${live.id}/status`).set('Authorization', `Bearer ${live.orgA.accessToken}`).send({ status: 'live' }).expect(200);
      const r1 = await cancel(live.id, live.orgA.accessToken).expect(409);
      expect(r1.body.message).toMatch(/"live"/);

      const done = await acceptedFixture('c-done');
      await request(server()).post(`/fixtures/${done.id}/result`).set('Authorization', `Bearer ${done.orgA.accessToken}`).send({ scoreA: 2, scoreB: 1 }).expect(200);
      const r2 = await cancel(done.id, done.orgB.accessToken).expect(409);
      expect(r2.body.message).toMatch(/"full_time"/);
      expect(await getTestPrismaClient().notification.count({ where: { type: 'fixture_cancelled' } })).toBe(0);
    });

    it('409s on a fixture still waiting for acceptance (decline is separate), and works for a free-text opponent and for one organiser of both teams', async () => {
      const orgA = await createUser('c-w-a');
      const orgB = await createUser('c-w-b');
      const teamA = await createTeam(orgA.accessToken, { name: 'A FC' });
      const teamB = await createTeam(orgB.accessToken, { name: 'B FC' });
      const waiting = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ teamAId: teamA, teamBId: teamB, scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);
      await cancel(waiting.body.id, orgA.accessToken).expect(409);
      await cancel(waiting.body.id, orgB.accessToken).expect(409);

      const free = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ teamAId: teamA, opponentName: 'Riverside FC', scheduledAt: '2026-10-02T14:00:00.000Z' })
        .expect(201);
      expect((await cancel(free.body.id, orgA.accessToken).expect(200)).body.status).toBe('cancelled');

      const t2 = await createTeam(orgA.accessToken, { name: 'A Reserves' });
      const own = await request(server())
        .post('/fixtures')
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({ teamAId: teamA, teamBId: t2, scheduledAt: '2026-10-03T14:00:00.000Z' })
        .expect(201);
      await cancel(own.body.id, orgA.accessToken).expect(200);
      expect(await getTestPrismaClient().notification.count({ where: { type: 'fixture_cancelled' } })).toBe(0);
    });

    it('sends no notification where a Block stands between the two organisers, but still cancels', async () => {
      const { id, orgA, orgB } = await acceptedFixture('c-block');
      const prisma = getTestPrismaClient();
      await prisma.block.create({ data: { blockerId: orgB.userId, blockedId: orgA.userId } });
      await cancel(id, orgA.accessToken).expect(200);
      expect((await prisma.fixture.findUniqueOrThrow({ where: { id } })).status).toBe('cancelled');
      expect(await prisma.notification.count({ where: { type: 'fixture_cancelled' } })).toBe(0);
    });
  });
});
