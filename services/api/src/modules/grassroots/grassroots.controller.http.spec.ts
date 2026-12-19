import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { EmailVerifiedGuard } from '../auth/guards/email-verified.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { GrassrootsFixturesController } from './grassroots-fixtures.controller';
import { GrassrootsTeamsController } from './grassroots-teams.controller';
import { GrassrootsService } from './grassroots.service';

// Exercises the real HTTP layer: routing, DTO validation, guard wiring —
// following clubs.controller.http.spec.ts's precedent. Both JwtAuthGuard
// and GuardianConsentGuard are overridden (token verification / real
// consent lookup aren't this suite's concern).
describe('Grassroots controllers (HTTP layer)', () => {
  let app: INestApplication;
  const CALLER = { sub: 'user-1', role: 'fan' };
  let consentGuardCalls = 0;
  let adminGuardCalls = 0;
  let adminRolesGuardAllows = true;

  const grassroots = {
    createTeam: jest.fn(),
    deleteDormantTeam: jest.fn(),
    getTeamById: jest.fn(),
    listTeams: jest.fn(),
    listTeamFixtures: jest.fn(),
    createFixture: jest.fn(),
    getFixtureById: jest.fn(),
    logResult: jest.fn(),
    updateFixtureStatus: jest.fn(),
    acceptFixture: jest.fn(),
    declineFixture: jest.fn(),
    withdrawFixture: jest.fn(),
    listFixturesWaitingForMe: jest.fn(),
    cancelFixture: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [GrassrootsTeamsController, GrassrootsFixturesController],
      providers: [{ provide: GrassrootsService, useValue: grassroots }],
    })
      // W3 gates (B-026/B-118/B-027): guard behaviour is covered by the guard specs,
      // write-route-guards.spec.ts and test/w3-gates.e2e-spec.ts; pass-through here.
      .overrideGuard(EmailVerifiedGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().user = CALLER;
          return true;
        },
      })
      .overrideGuard(AdminJwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          adminGuardCalls += 1;
          context.switchToHttp().getRequest().admin = { sub: 'admin-1', role: 'admin', aud: 'admin-console' };
          return true;
        },
      })
      .overrideGuard(AdminRolesGuard)
      .useValue({ canActivate: () => adminRolesGuardAllows })
      .overrideGuard(GuardianConsentGuard)
      .useValue({
        canActivate: () => {
          consentGuardCalls += 1;
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => {
    jest.clearAllMocks();
    consentGuardCalls = 0;
  });

  // ---------- /teams ----------

  describe('POST /teams', () => {
    it('creates a team, delegating to GrassrootsService.createTeam(caller, dto) — and the consent guard ran', async () => {
      grassroots.createTeam.mockResolvedValue({ id: 't-1' });

      await request(app.getHttpServer())
        .post('/teams')
        .send({ name: 'Hackney Wick FC', city: 'London', leagueType: 'informal' })
        .expect(201);

      expect(grassroots.createTeam).toHaveBeenCalledWith('user-1', {
        name: 'Hackney Wick FC',
        city: 'London',
        leagueType: 'informal',
      });
      expect(consentGuardCalls).toBe(1);
    });

    it('rejects an unknown leagueType with 400', async () => {
      await request(app.getHttpServer())
        .post('/teams')
        .send({ name: 'A B', city: 'C D', leagueType: 'pro' })
        .expect(400);
      expect(grassroots.createTeam).not.toHaveBeenCalled();
    });

    it('rejects a missing name with 400', async () => {
      await request(app.getHttpServer()).post('/teams').send({ city: 'London', leagueType: 'school' }).expect(400);
    });

    it('strips an attempt to set createdById via the body (whitelist)', async () => {
      grassroots.createTeam.mockResolvedValue({});
      await request(app.getHttpServer())
        .post('/teams')
        .send({ name: 'A B', city: 'C D', leagueType: 'academy', createdById: 'someone-else' })
        .expect(400); // forbidNonWhitelisted
    });
  });

  describe('DELETE /teams/:id (admin-only, Decision Log #343)', () => {
    beforeEach(() => {
      adminGuardCalls = 0;
      adminRolesGuardAllows = true;
    });

    it('delegates to deleteDormantTeam(id), returns 204, runs the admin guard and NOT the user consent guard', async () => {
      grassroots.deleteDormantTeam.mockResolvedValue(undefined);
      const consentBefore = consentGuardCalls;

      await request(app.getHttpServer()).delete('/teams/t-1').expect(204);

      expect(grassroots.deleteDormantTeam).toHaveBeenCalledWith('t-1', 'admin-1');
      expect(adminGuardCalls).toBe(1);
      expect(consentGuardCalls).toBe(consentBefore);
    });

    it('403s when the admin role guard rejects, without calling the service', async () => {
      adminRolesGuardAllows = false;
      await request(app.getHttpServer()).delete('/teams/t-1').expect(403);
      expect(grassroots.deleteDormantTeam).not.toHaveBeenCalled();
    });

    it('surfaces the service\'s 409 for a live or fixture-bearing team', async () => {
      grassroots.deleteDormantTeam.mockRejectedValue(new ConflictException('Only a team with no organiser can be deleted'));

      await request(app.getHttpServer()).delete('/teams/t-1').expect(409);
    });
  });

  describe('GET /teams', () => {
    it('passes cursor/limit/city through', async () => {
      grassroots.listTeams.mockResolvedValue({ items: [], nextCursor: null });
      await request(app.getHttpServer()).get('/teams?limit=5&city=Bristol&cursor=abc').expect(200);
      expect(grassroots.listTeams).toHaveBeenCalledWith({ limit: 5, city: 'Bristol', cursor: 'abc' });
    });

    it('rejects a limit above the max with 400', async () => {
      await request(app.getHttpServer()).get('/teams?limit=999').expect(400);
      expect(grassroots.listTeams).not.toHaveBeenCalled();
    });

    it('does not shadow GET /teams/:id', async () => {
      grassroots.getTeamById.mockResolvedValue({ id: 't-1' });
      await request(app.getHttpServer()).get('/teams/t-1').expect(200);
      expect(grassroots.getTeamById).toHaveBeenCalledWith('t-1');
      expect(grassroots.listTeams).not.toHaveBeenCalled();
    });
  });

  describe('GET /teams/:id', () => {
    it('propagates a 404 from the service', async () => {
      grassroots.getTeamById.mockRejectedValue(new NotFoundException('Team not found'));
      await request(app.getHttpServer()).get('/teams/missing').expect(404);
    });
  });

  describe('GET /teams/:id/fixtures', () => {
    it('delegates to listTeamFixtures(id, query), no collision with GET /teams/:id', async () => {
      grassroots.listTeamFixtures.mockResolvedValue({ items: [], nextCursor: null });
      await request(app.getHttpServer()).get('/teams/t-1/fixtures?limit=3').expect(200);
      expect(grassroots.listTeamFixtures).toHaveBeenCalledWith('t-1', { limit: 3 });
      expect(grassroots.getTeamById).not.toHaveBeenCalled();
    });

    it('propagates a 404 for a missing team', async () => {
      grassroots.listTeamFixtures.mockRejectedValue(new NotFoundException('Team not found'));
      await request(app.getHttpServer()).get('/teams/missing/fixtures').expect(404);
    });
  });

  // ---------- /fixtures ----------

  describe('POST /fixtures', () => {
    it('creates a fixture, delegating with the caller id — consent guard ran', async () => {
      grassroots.createFixture.mockResolvedValue({ id: 'f-1' });
      await request(app.getHttpServer())
        .post('/fixtures')
        .send({ teamAId: '11111111-1111-4111-8111-111111111111', scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(201);
      expect(grassroots.createFixture).toHaveBeenCalledWith('user-1', {
        teamAId: '11111111-1111-4111-8111-111111111111',
        scheduledAt: '2026-10-01T14:00:00.000Z',
      });
      expect(consentGuardCalls).toBe(1);
    });

    it('passes a free-text opponentName through to the service (Decision Log #256)', async () => {
      grassroots.createFixture.mockResolvedValue({ id: 'f-1' });
      await request(app.getHttpServer())
        .post('/fixtures')
        .send({
          teamAId: '11111111-1111-4111-8111-111111111111',
          opponentName: 'Riverside FC',
          scheduledAt: '2026-10-01T14:00:00.000Z',
        })
        .expect(201);
      expect(grassroots.createFixture).toHaveBeenCalledWith('user-1', {
        teamAId: '11111111-1111-4111-8111-111111111111',
        opponentName: 'Riverside FC',
        scheduledAt: '2026-10-01T14:00:00.000Z',
      });
    });

    it('rejects an opponentName longer than 120 chars with 400', async () => {
      await request(app.getHttpServer())
        .post('/fixtures')
        .send({
          teamAId: '11111111-1111-4111-8111-111111111111',
          opponentName: 'x'.repeat(121),
          scheduledAt: '2026-10-01T14:00:00.000Z',
        })
        .expect(400);
      expect(grassroots.createFixture).not.toHaveBeenCalled();
    });

    it('propagates the service 400 when both teamBId and opponentName are supplied', async () => {
      grassroots.createFixture.mockRejectedValue(
        new BadRequestException(
          'Provide either a registered opponent team or an opponent name, not both.',
        ),
      );
      await request(app.getHttpServer())
        .post('/fixtures')
        .send({
          teamAId: '11111111-1111-4111-8111-111111111111',
          teamBId: '22222222-2222-4222-8222-222222222222',
          opponentName: 'Riverside FC',
          scheduledAt: '2026-10-01T14:00:00.000Z',
        })
        .expect(400);
    });

    it('rejects a non-UUID teamAId with 400', async () => {
      await request(app.getHttpServer())
        .post('/fixtures')
        .send({ teamAId: 'not-a-uuid', scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(400);
    });

    it('rejects a non-ISO scheduledAt with 400', async () => {
      await request(app.getHttpServer())
        .post('/fixtures')
        .send({ teamAId: '11111111-1111-4111-8111-111111111111', scheduledAt: 'next tuesday' })
        .expect(400);
    });

    it('propagates a 403 from the service (not teamA creator)', async () => {
      grassroots.createFixture.mockRejectedValue(new ForbiddenException());
      await request(app.getHttpServer())
        .post('/fixtures')
        .send({ teamAId: '11111111-1111-4111-8111-111111111111', scheduledAt: '2026-10-01T14:00:00.000Z' })
        .expect(403);
    });
  });

  describe('GET /fixtures/:id', () => {
    it('propagates a 404 from the service', async () => {
      grassroots.getFixtureById.mockRejectedValue(new NotFoundException('Fixture not found'));
      await request(app.getHttpServer()).get('/fixtures/missing').expect(404);
    });
  });

  describe('POST /fixtures/:id/result', () => {
    it('returns 200 (not 201) and delegates with the caller id — consent guard ran', async () => {
      grassroots.logResult.mockResolvedValue({ id: 'f-1', status: 'full_time' });
      await request(app.getHttpServer())
        .post('/fixtures/f-1/result')
        .send({ scoreA: 2, scoreB: 1 })
        .expect(200);
      expect(grassroots.logResult).toHaveBeenCalledWith('user-1', 'f-1', { scoreA: 2, scoreB: 1 });
      expect(consentGuardCalls).toBe(1);
    });

    it('rejects a negative score with 400', async () => {
      await request(app.getHttpServer()).post('/fixtures/f-1/result').send({ scoreA: -1, scoreB: 0 }).expect(400);
      expect(grassroots.logResult).not.toHaveBeenCalled();
    });

    it('rejects a non-integer score with 400', async () => {
      await request(app.getHttpServer()).post('/fixtures/f-1/result').send({ scoreA: 1.5, scoreB: 0 }).expect(400);
    });

    it('propagates a 409 from the service (result already exists / race)', async () => {
      grassroots.logResult.mockRejectedValue(new ConflictException('already recorded'));
      await request(app.getHttpServer()).post('/fixtures/f-1/result').send({ scoreA: 0, scoreB: 0 }).expect(409);
    });
  });

  describe('PATCH /fixtures/:id/status', () => {
    it('delegates to updateFixtureStatus with the caller id — consent guard ran', async () => {
      grassroots.updateFixtureStatus.mockResolvedValue({ id: 'f-1', status: 'live' });
      await request(app.getHttpServer()).patch('/fixtures/f-1/status').send({ status: 'live' }).expect(200);
      expect(grassroots.updateFixtureStatus).toHaveBeenCalledWith('user-1', 'f-1', { status: 'live' });
      expect(consentGuardCalls).toBe(1);
    });

    it('rejects status: "scheduled" with 400 (not a patchable target)', async () => {
      await request(app.getHttpServer()).patch('/fixtures/f-1/status').send({ status: 'scheduled' }).expect(400);
      expect(grassroots.updateFixtureStatus).not.toHaveBeenCalled();
    });

    it('rejects an unknown status value with 400', async () => {
      await request(app.getHttpServer()).patch('/fixtures/f-1/status').send({ status: 'postponed' }).expect(400);
    });

    it('propagates a 409 from the service (illegal transition)', async () => {
      grassroots.updateFixtureStatus.mockRejectedValue(new ConflictException('cannot move'));
      await request(app.getHttpServer()).patch('/fixtures/f-1/status').send({ status: 'full_time' }).expect(409);
    });
  });

  describe('POST /fixtures/:id/accept', () => {
    it('passes the token subject and the fixture id to the service and answers 200', async () => {
      grassroots.acceptFixture.mockResolvedValue({ id: 'f-1' });
      await request(app.getHttpServer()).post('/fixtures/f-1/accept').expect(200, { id: 'f-1' });
      expect(grassroots.acceptFixture).toHaveBeenCalledWith('user-1', 'f-1');
    });
  });

  describe('POST /fixtures/:id/decline', () => {
    it('passes the token subject and the fixture id to the service and answers 204 with no body', async () => {
      grassroots.declineFixture.mockResolvedValue(undefined);
      const res = await request(app.getHttpServer()).post('/fixtures/f-1/decline').expect(204);
      expect(res.body).toEqual({});
      expect(grassroots.declineFixture).toHaveBeenCalledWith('user-1', 'f-1');
    });

    it('propagates the service refusals: 403, 404 and 409', async () => {
      grassroots.declineFixture.mockRejectedValueOnce(new ForbiddenException('no'));
      await request(app.getHttpServer()).post('/fixtures/f-1/decline').expect(403);
      grassroots.declineFixture.mockRejectedValueOnce(new NotFoundException('gone'));
      await request(app.getHttpServer()).post('/fixtures/f-1/decline').expect(404);
      grassroots.declineFixture.mockRejectedValueOnce(new ConflictException('accepted'));
      await request(app.getHttpServer()).post('/fixtures/f-1/decline').expect(409);
    });
  });

  describe('POST /fixtures/:id/withdraw (A33-A)', () => {
    it('passes the token subject and the fixture id to the service and answers 204 with no body', async () => {
      grassroots.withdrawFixture.mockResolvedValue(undefined);
      const res = await request(app.getHttpServer()).post('/fixtures/f-1/withdraw').expect(204);
      expect(res.body).toEqual({});
      expect(grassroots.withdrawFixture).toHaveBeenCalledWith('user-1', 'f-1');
    });

    it('propagates the service refusals: 403, 404 and 409', async () => {
      grassroots.withdrawFixture.mockRejectedValueOnce(new ForbiddenException('no'));
      await request(app.getHttpServer()).post('/fixtures/f-1/withdraw').expect(403);
      grassroots.withdrawFixture.mockRejectedValueOnce(new NotFoundException('gone'));
      await request(app.getHttpServer()).post('/fixtures/f-1/withdraw').expect(404);
      grassroots.withdrawFixture.mockRejectedValueOnce(new ConflictException('accepted'));
      await request(app.getHttpServer()).post('/fixtures/f-1/withdraw').expect(409);
    });
  });

  describe('GET /fixtures/waiting', () => {
    it('is routed to the waiting list, not read as a fixture id, with the caller and the page query', async () => {
      grassroots.listFixturesWaitingForMe.mockResolvedValue({ items: [], nextCursor: null });
      await request(app.getHttpServer()).get('/fixtures/waiting?limit=5').expect(200, { items: [], nextCursor: null });
      expect(grassroots.listFixturesWaitingForMe).toHaveBeenCalledWith('user-1', { limit: 5 });
      expect(grassroots.getFixtureById).not.toHaveBeenCalled();
    });

    it('rejects a limit above the page maximum with 400', async () => {
      await request(app.getHttpServer()).get('/fixtures/waiting?limit=500').expect(400);
    });
  });

  describe('POST /fixtures/:id/cancel', () => {
    it('passes the token subject and the fixture id to the service and answers 200', async () => {
      grassroots.cancelFixture.mockResolvedValue({ id: 'f-1', status: 'cancelled' });
      await request(app.getHttpServer()).post('/fixtures/f-1/cancel').expect(200, { id: 'f-1', status: 'cancelled' });
      expect(grassroots.cancelFixture).toHaveBeenCalledWith('user-1', 'f-1');
      expect(consentGuardCalls).toBeGreaterThan(0);
    });

    it('propagates a 409 from the service', async () => {
      grassroots.cancelFixture.mockRejectedValue(new ConflictException('started'));
      await request(app.getHttpServer()).post('/fixtures/f-1/cancel').expect(409);
    });
  });
});
