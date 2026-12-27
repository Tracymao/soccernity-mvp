import { INestApplication, ValidationPipe } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { SKIP_GLOBAL_WRITE_LIMIT_KEY } from '../../rate-limit/global-rate-limit.constants';
import { GuardianWithdrawalThrottlerGuard } from '../auth/guardian-consent/guardian-withdrawal-throttle';
import { AuthThrottlerGuard } from '../auth/rate-limit/auth-throttler.guard';
import { PublicTournamentConsentController } from './public-tournament-consent.controller';
import { TournamentConsentService } from './tournament-consent.service';
import { TournamentWithdrawLinkResendService } from './tournament-withdraw-link-resend.service';

// TRN-3A, stage 4: the guardian's pages. No sign-in at all; the token is the credential. 20 per minute per client IP.

const BASE = '/public/tournament-consent';
const CONTACT = { emergencyName: 'Pat Parent', emergencyRelationship: 'Parent', emergencyPhone: '+44 7000 000001' };

describe('PublicTournamentConsentController (HTTP layer)', () => {
  let app: INestApplication;
  const consent = {
    guardianView: jest.fn().mockResolvedValue({ playerName: '@kid' }),
    guardianApprove: jest.fn().mockResolvedValue({ status: 'approved' }),
    guardianDecline: jest.fn().mockResolvedValue({ status: 'declined' }),
    guardianWithdraw: jest.fn().mockResolvedValue({ status: 'withdrawn' }),
    guardianWithdrawView: jest.fn().mockResolvedValue({ consent: 'given' }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PublicTournamentConsentController],
      providers: [
        { provide: TournamentConsentService, useValue: consent },
        { provide: TournamentWithdrawLinkResendService, useValue: { resend: jest.fn().mockResolvedValue(undefined) } },
      ],
    })
      .overrideGuard(AuthThrottlerGuard)
      .useValue({ canActivate: () => true })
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
  beforeEach(() => jest.clearAllMocks());
  const http = () => request(app.getHttpServer());

  it('answers with no Authorization header at all', async () => {
    await http().get(`${BASE}?token=p.s`).expect(200, { playerName: '@kid' });
    expect(consent.guardianView).toHaveBeenCalledWith('p.s');
    await http().post(`${BASE}/approve`).send({ token: 'p.s', ...CONTACT }).expect(200);
    expect(consent.guardianApprove).toHaveBeenCalledWith({ token: 'p.s', ...CONTACT });
    await http().post(`${BASE}/decline`).send({ token: 'p.s' }).expect(200);
    expect(consent.guardianDecline).toHaveBeenCalledWith('p.s');
    await http().post(`${BASE}/withdraw`).send({ token: 'p.s' }).expect(200);
    expect(consent.guardianWithdraw).toHaveBeenCalledWith('p.s');
  });

  it('the consent read is never cached (TRN-4G), the same as the withdraw read', async () => {
    const res = await http().get(`${BASE}?token=p.s`).expect(200);
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('a missing token on the GET is passed on as an empty string, which the service answers with the dead-link 404', async () => {
    await http().get(BASE).expect(200);
    expect(consent.guardianView).toHaveBeenCalledWith('');
  });

  // The pages send the token in the X-Consent-Token header (they read it from the link's fragment), so it is never in a URL;
  // links already sent still carry ?token=. Both reach the service as the same string, and the answer is never cached.
  it.each([
    ['the consent read', BASE, 'guardianView'],
    ['the withdraw read', `${BASE}/withdraw`, 'guardianWithdrawView'],
  ] as const)('%s takes the token from the X-Consent-Token header, and the header wins over ?token=', async (_name, path, method) => {
    const viaHeader = await http().get(path).set('X-Consent-Token', 'p.header').expect(200);
    expect(consent[method]).toHaveBeenLastCalledWith('p.header');
    expect(viaHeader.headers['cache-control']).toContain('no-store');
    await http().get(`${path}?token=p.query`).expect(200);
    expect(consent[method]).toHaveBeenLastCalledWith('p.query');
    await http().get(`${path}?token=p.query`).set('X-Consent-Token', 'p.header').expect(200);
    expect(consent[method]).toHaveBeenLastCalledWith('p.header');
  });

  it.each([
    ['no emergency contact at all', { token: 'p.s' }],
    ['no name', { token: 'p.s', emergencyRelationship: 'Parent', emergencyPhone: '+44 7000 000001' }],
    ['a blank name', { token: 'p.s', ...CONTACT, emergencyName: '   ' }],
    ['no relationship', { token: 'p.s', emergencyName: 'Pat', emergencyPhone: '+44 7000 000001' }],
    ['no phone', { token: 'p.s', emergencyName: 'Pat', emergencyRelationship: 'Parent' }],
    ['a phone that is not a phone', { token: 'p.s', ...CONTACT, emergencyPhone: 'ask at the door' }],
    ['a name that is far too long', { token: 'p.s', ...CONTACT, emergencyName: 'x'.repeat(500) }],
    ['a medical detail', { token: 'p.s', ...CONTACT, allergies: 'peanuts' }],
    ['a body that sets the status', { token: 'p.s', ...CONTACT, consentStatus: 'given' }],
  ])('approve refuses %s with 400 before the service is reached', async (_l, body) => {
    await http().post(`${BASE}/approve`).send(body).expect(400);
    expect(consent.guardianApprove).not.toHaveBeenCalled();
  });

  it.each(['decline', 'withdraw'])('%s refuses a body with no token or an extra field', async (path) => {
    await http().post(`${BASE}/${path}`).send({}).expect(400);
    await http().post(`${BASE}/${path}`).send({ token: 'p.s', emergencyName: 'x' }).expect(400);
  });

  // TRN-3D1: GET /public/tournament-consent/withdraw?token=
  describe('the withdraw read route', () => {
    it('answers with no sign-in, hands over the token, and is never cached', async () => {
      const res = await http().get(`${BASE}/withdraw?token=p.s`).expect(200, { consent: 'given' });
      expect(res.headers['cache-control']).toContain('no-store');
      expect(consent.guardianWithdrawView).toHaveBeenCalledWith('p.s');
      expect(consent.guardianView).not.toHaveBeenCalled();
      expect(consent.guardianWithdraw).not.toHaveBeenCalled();
    });
    it('a missing token is passed on as an empty string, which the service answers with the dead-link 404', async () => {
      await http().get(`${BASE}/withdraw`).expect(200);
      expect(consent.guardianWithdrawView).toHaveBeenCalledWith('');
    });
    it('is a different route from the consent read and from the withdraw POST', async () => {
      await http().get(`${BASE}?token=p.s`).expect(200, { playerName: '@kid' });
      await http().post(`${BASE}/withdraw`).send({ token: 'p.s' }).expect(200, { status: 'withdrawn' });
      expect(consent.guardianWithdrawView).not.toHaveBeenCalled();
    });
  });

  it('every handler is throttled and exempt from the global per-user write limit (the guardian has no account)', () => {
    const proto = PublicTournamentConsentController.prototype as unknown as Record<string, object>;
    for (const name of ['view', 'viewWithdraw', 'approve', 'decline', 'withdraw']) {
      expect(Reflect.getMetadata(GUARDS_METADATA, proto[name])).toContain(AuthThrottlerGuard);
      expect(Reflect.getMetadata(SKIP_GLOBAL_WRITE_LIMIT_KEY, proto[name])).toBe(true);
    }
  });
});
