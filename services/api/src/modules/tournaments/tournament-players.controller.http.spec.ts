import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { GuardianWithdrawalThrottlerGuard } from '../auth/guardian-consent/guardian-withdrawal-throttle';
import { EmailVerifiedGuard } from '../auth/guards/email-verified.guard';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TournamentPlayersController } from './tournament-players.controller';
import { TournamentPlayersService } from './tournament-players.service';

// TRN-3A, stage 3: the organiser's player routes. Token verification is stood in for; what is checked is routing, DTO
// validation, that the caller’s id (never a body field) reaches the service, and which guards run on which route.

const USER = '33333333-3333-4333-8333-333333333333';
const BASE = '/teams/team-1/tournament-entries/entry-1/players';

describe('Tournament player routes (HTTP layer)', () => {
  let app: INestApplication;
  let signedIn = true;
  const calls = { consent: 0, email: 0 };
  const players = { list: jest.fn(), add: jest.fn(), remove: jest.fn(), resendConsent: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TournamentPlayersController],
      providers: [{ provide: TournamentPlayersService, useValue: players }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          if (!signedIn) return false;
          context.switchToHttp().getRequest().user = { sub: 'org-1', role: 'fan' };
          return true;
        },
      })
      .overrideGuard(GuardianConsentGuard)
      .useValue({ canActivate: () => ++calls.consent > 0 })
      .overrideGuard(EmailVerifiedGuard)
      .useValue({ canActivate: () => ++calls.email > 0 })
      .overrideGuard(GuardianWithdrawalThrottlerGuard)
      .useValue({ canActivate: () => true })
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

  it('GET lists with the caller’s id and takes no id from the request', async () => {
    players.list.mockResolvedValue({ items: [] });
    await http().get(`${BASE}?userId=someone`).expect(200, { items: [] });
    expect(players.list).toHaveBeenCalledWith('org-1', 'team-1', 'entry-1');
  });

  describe('POST', () => {
    it('adds with the caller’s id behind the consent and email guards', async () => {
      players.add.mockResolvedValue({ id: 'p1' });
      await http().post(BASE).send({ userId: USER, guardianPhone: '+44 7000 111111' }).expect(201);
      expect(players.add).toHaveBeenCalledWith('org-1', 'team-1', 'entry-1', { userId: USER, guardianPhone: '+44 7000 111111' });
      expect(calls).toEqual({ consent: 1, email: 1 });
    });

    it.each([
      ['no body', {}],
      ['an id that is not an id', { userId: 'x' }],
      ['a phone that is not a phone', { userId: USER, guardianPhone: 'call me' }],
      ['a phone that is far too long', { userId: USER, guardianPhone: '1'.repeat(80) }],
      ['a body that names the adder', { userId: USER, addedById: 'someone' }],
      ['a body that sets consent', { userId: USER, consentStatus: 'given' }],
      ['a body that sets the emergency contact (the guardian types it, not the organiser)', { userId: USER, emergencyName: 'x', emergencyPhone: '+44 7000 000001' }],
      ['a body that sets the age proof', { userId: USER, ageProofStatus: 'approved' }],
    ])('refuses %s with 400 before the service is reached', async (_l, body) => {
      await http().post(BASE).send(body).expect(400);
      expect(players.add).not.toHaveBeenCalled();
    });

    it('needs a signed-in caller', async () => {
      signedIn = false;
      await http().post(BASE).send({ userId: USER }).expect(403);
      expect(players.add).not.toHaveBeenCalled();
    });
  });

  it('DELETE removes with 204, behind the consent guard only', async () => {
    players.remove.mockResolvedValue(undefined);
    await http().delete(`${BASE}/p1`).expect(204);
    expect(players.remove).toHaveBeenCalledWith('org-1', 'team-1', 'entry-1', 'p1');
    expect(calls).toEqual({ consent: 1, email: 0 });
  });

  it('POST resend-consent asks again behind the consent and email guards, and answers 200', async () => {
    players.resendConsent.mockResolvedValue({ guardianAsked: true });
    await http().post(`${BASE}/p1/resend-consent`).expect(200, { guardianAsked: true });
    expect(players.resendConsent).toHaveBeenCalledWith('org-1', 'team-1', 'entry-1', 'p1');
    expect(calls).toEqual({ consent: 1, email: 1 });
  });

  it('the resend route is throttled by the same 5-per-15-minutes guard as the roster’s resend', () => {
    const proto = TournamentPlayersController.prototype as unknown as Record<string, object>;
    expect(Reflect.getMetadata(GUARDS_METADATA, proto.resendConsent)).toContain(GuardianWithdrawalThrottlerGuard);
  });
});
