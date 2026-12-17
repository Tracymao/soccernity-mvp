import { GOOD_JPEG } from './tournament-age-proof.fixtures';
import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { MediaUploadsEnabledGuard } from '../../media-uploads/media-uploads-enabled.guard';
import { EmailVerifiedGuard } from '../auth/guards/email-verified.guard';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { MyTournamentPlayersController } from './my-tournament-players.controller';
import { MyTournamentPlayersService } from './my-tournament-players.service';
import { TournamentConsentService } from './tournament-consent.service';
import { AGE_PROOF_MAX_BYTES, AGE_PROOF_UPLOAD_LIMITS } from './tournament-player.constants';

// TRN-3A, stages 4 and 5: the player's own routes. The caller's id is always the token's, never the request's.

const BASE = '/users/me/tournament-players';
const CONTACT = { emergencyName: 'Sam Self', emergencyRelationship: 'Sibling', emergencyPhone: '+44 7000 000002' };
const PDF = GOOD_JPEG; // a real image (TRN-4N: the upload decodes it)

describe('My tournament player routes (HTTP layer)', () => {
  let app: INestApplication;
  const calls = { consent: 0, email: 0, uploads: 0 };
  const mine = { list: jest.fn(), submitAgeProof: jest.fn() };
  const consent = { selfConsent: jest.fn(), selfWithdraw: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MyTournamentPlayersController],
      providers: [
        { provide: MyTournamentPlayersService, useValue: mine },
        { provide: TournamentConsentService, useValue: consent },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().user = { sub: 'me', role: 'fan' };
          return true;
        },
      })
      .overrideGuard(GuardianConsentGuard)
      .useValue({ canActivate: () => ++calls.consent > 0 })
      .overrideGuard(EmailVerifiedGuard)
      .useValue({ canActivate: () => ++calls.email > 0 })
      .overrideGuard(MediaUploadsEnabledGuard)
      .useValue({ canActivate: () => ++calls.uploads > 0 })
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
    calls.consent = calls.email = calls.uploads = 0;
  });
  const http = () => request(app.getHttpServer());

  it('GET lists the caller’s own registrations only', async () => {
    mine.list.mockResolvedValue({ items: [] });
    await http().get(`${BASE}?userId=someone-else`).expect(200, { items: [] });
    expect(mine.list).toHaveBeenCalledWith('me');
  });

  it('POST consent gives an adult’s own consent with their own contact, behind the consent and email guards', async () => {
    consent.selfConsent.mockResolvedValue({ status: 'given' });
    await http().post(`${BASE}/p1/consent`).send(CONTACT).expect(200, { status: 'given' });
    expect(consent.selfConsent).toHaveBeenCalledWith('me', 'p1', CONTACT);
    expect(calls).toMatchObject({ consent: 1, email: 1 });
  });

  it.each([
    ['no contact', {}],
    ['no phone', { emergencyName: 'x', emergencyRelationship: 'y' }],
    ['a bad phone', { ...CONTACT, emergencyPhone: 'abc' }],
    ['a medical detail', { ...CONTACT, conditions: 'asthma' }],
    ['a body that names the player', { ...CONTACT, userId: 'someone-else' }],
  ])('consent refuses %s with 400', async (_l, body) => {
    await http().post(`${BASE}/p1/consent`).send(body).expect(400);
    expect(consent.selfConsent).not.toHaveBeenCalled();
  });

  it('POST withdraw-consent withdraws behind the consent guard only', async () => {
    consent.selfWithdraw.mockResolvedValue({ status: 'withdrawn' });
    await http().post(`${BASE}/p1/withdraw-consent`).expect(200, { status: 'withdrawn' });
    expect(consent.selfWithdraw).toHaveBeenCalledWith('me', 'p1');
    expect(calls).toMatchObject({ consent: 1, email: 0 });
  });

  describe('POST age-proof', () => {
    it('hands the multipart file and the TOKEN subject to the service, behind the upload switch and both guards', async () => {
      mine.submitAgeProof.mockResolvedValue({ ageProofStatus: 'submitted' });
      await http().post(`${BASE}/p1/age-proof`).attach('file', PDF, { filename: 'whatever.txt', contentType: 'text/plain' }).expect(200, { ageProofStatus: 'submitted' });
      const [userId, playerId, file] = mine.submitAgeProof.mock.calls[0];
      expect([userId, playerId]).toEqual(['me', 'p1']);
      expect(file.buffer.equals(PDF)).toBe(true);
      expect(calls).toEqual({ consent: 1, email: 1, uploads: 1 });
    });

    it('an upload over 5 MB is a 413 from multer before the service runs', async () => {
      await http().post(`${BASE}/p1/age-proof`).attach('file', Buffer.alloc(5 * 1024 * 1024 + 2048), { filename: 'big.pdf', contentType: 'application/pdf' }).expect(413);
      expect(mine.submitAgeProof).not.toHaveBeenCalled();
    });

    it('a second file is refused (400) before the service runs: one file only', async () => {
      await http().post(`${BASE}/p1/age-proof`).attach('file', PDF, 'a.jpg').attach('file', PDF, 'b.jpg').expect(400);
      expect(mine.submitAgeProof).not.toHaveBeenCalled();
    });

    it('a file under any other field name is refused (400)', async () => {
      await http().post(`${BASE}/p1/age-proof`).attach('document', PDF, 'a.jpg').expect(400);
      await http().post(`${BASE}/p1/age-proof`).attach('file', PDF, 'a.jpg').attach('extra', PDF, 'b.jpg').expect(400);
      expect(mine.submitAgeProof).not.toHaveBeenCalled();
    });

    it('a text field next to the file is refused (400): the part count and the field count are both closed', async () => {
      await http().post(`${BASE}/p1/age-proof`).field('note', 'hello').attach('file', PDF, 'a.jpg').expect(400);
      await http().post(`${BASE}/p1/age-proof`).attach('file', PDF, 'a.jpg').field('note', 'hello').expect(400);
      expect(mine.submitAgeProof).not.toHaveBeenCalled();
    });

    it('a file of exactly 5 MB gets past the multipart limit', async () => {
      mine.submitAgeProof.mockResolvedValue({ ageProofStatus: 'submitted' });
      await http().post(`${BASE}/p1/age-proof`).attach('file', Buffer.alloc(5 * 1024 * 1024), 'exact.jpg').expect(200);
      expect(mine.submitAgeProof).toHaveBeenCalledTimes(1);
    });

    it('the limits are the shared constant: one file, no fields, no other parts, the existing size cap', () => {
      expect(AGE_PROOF_UPLOAD_LIMITS).toEqual({ fileSize: AGE_PROOF_MAX_BYTES, files: 1, fields: 0, parts: 1 });
      expect(AGE_PROOF_MAX_BYTES).toBe(5 * 1024 * 1024);
    });

    it('a request with no file reaches the service with none (which answers 400)', async () => {
      mine.submitAgeProof.mockResolvedValue({ ageProofStatus: 'submitted' });
      await http().post(`${BASE}/p1/age-proof`).expect(200);
      expect(mine.submitAgeProof.mock.calls[0][2]).toBeUndefined();
    });
  });
});
