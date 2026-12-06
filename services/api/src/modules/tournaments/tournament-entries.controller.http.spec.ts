import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { EmailVerifiedGuard } from '../auth/guards/email-verified.guard';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { MyTournamentEntriesController, TeamTournamentEntriesController } from './tournament-entries.controller';
import { TournamentEntriesService } from './tournament-entries.service';

// TRN-2A: the organiser's routes. Token verification is stood in for; what is checked is routing, DTO validation, that
// the caller's id (never a body field) is what the service receives, and which guards run on which route.

const TOURNAMENT = '11111111-1111-4111-8111-111111111111';
const AREA = '22222222-2222-4222-8222-222222222222';

describe('Tournament entry routes (HTTP layer)', () => {
  let app: INestApplication;
  let signedIn = true;
  const calls = { consent: 0, email: 0 };
  const entries = { submit: jest.fn(), withdraw: jest.fn(), myEntries: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TeamTournamentEntriesController, MyTournamentEntriesController],
      providers: [{ provide: TournamentEntriesService, useValue: entries }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          if (!signedIn) return false;
          context.switchToHttp().getRequest().user = { sub: 'user-1', role: 'fan' };
          return true;
        },
      })
      .overrideGuard(GuardianConsentGuard)
      .useValue({ canActivate: () => ++calls.consent > 0 })
      .overrideGuard(EmailVerifiedGuard)
      .useValue({ canActivate: () => ++calls.email > 0 })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    signedIn = true;
    calls.consent = 0;
    calls.email = 0;
  });

  const http = () => request(app.getHttpServer());

  describe('POST /teams/:teamId/tournament-entries', () => {
    it('submits with the caller’s own id, the team from the path, and the tournament and area from the body', async () => {
      entries.submit.mockResolvedValue({ id: 'e1', status: 'submitted' });
      await http().post('/teams/team-1/tournament-entries').send({ tournamentId: TOURNAMENT, areaId: AREA }).expect(201);
      expect(entries.submit).toHaveBeenCalledWith('user-1', 'team-1', TOURNAMENT, AREA);
      expect(calls).toEqual({ consent: 1, email: 1 });
    });

    it.each([
      ['no body', {}],
      ['a tournament id that is not an id', { tournamentId: 'x', areaId: AREA }],
      ['an area id that is not an id', { tournamentId: TOURNAMENT, areaId: 'x' }],
      ['a body that names the submitter', { tournamentId: TOURNAMENT, areaId: AREA, submittedById: 'someone-else' }],
      ['a body that sets the status', { tournamentId: TOURNAMENT, areaId: AREA, status: 'approved' }],
    ])('refuses %s with 400 before the service is reached', async (_l, body) => {
      await http().post('/teams/team-1/tournament-entries').send(body).expect(400);
      expect(entries.submit).not.toHaveBeenCalled();
    });

    it('needs a signed-in caller', async () => {
      signedIn = false;
      await http().post('/teams/team-1/tournament-entries').send({ tournamentId: TOURNAMENT, areaId: AREA }).expect(403);
      expect(entries.submit).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /teams/:teamId/tournament-entries/:entryId', () => {
    it('withdraws with 204, behind the consent guard only (removing forms are not email-gated)', async () => {
      entries.withdraw.mockResolvedValue(undefined);
      await http().delete('/teams/team-1/tournament-entries/e1').expect(204);
      expect(entries.withdraw).toHaveBeenCalledWith('user-1', 'team-1', 'e1');
      expect(calls).toEqual({ consent: 1, email: 0 });
    });
  });

  describe('GET /users/me/tournament-entries', () => {
    it('reads the caller’s own entries, and takes no id from the request', async () => {
      entries.myEntries.mockResolvedValue({ items: [] });
      // a userId in the query is ignored: the route has no such input
      await http().get('/users/me/tournament-entries?userId=someone-else').expect(200);
      expect(entries.myEntries).toHaveBeenLastCalledWith('user-1');
      await http().get('/users/me/tournament-entries').expect(200, { items: [] });
      expect(entries.myEntries).toHaveBeenCalledWith('user-1');
    });
  });
});
