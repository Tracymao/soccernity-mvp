import { GUARDS_METADATA } from '@nestjs/common/constants';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { SKIP_GLOBAL_WRITE_LIMIT_KEY } from '../../rate-limit/global-rate-limit.constants';
import { GuardianWithdrawalThrottlerGuard } from '../auth/guardian-consent/guardian-withdrawal-throttle';
import { AuthRateLimitModule } from '../auth/rate-limit/rate-limit.module';
import { PublicTournamentConsentController } from './public-tournament-consent.controller';
import { TournamentConsentService } from './tournament-consent.service';
import { TournamentPlayersService } from './tournament-players.service';
import { TournamentWithdrawLinkResendService } from './tournament-withdraw-link-resend.service';
import { CONTACT, lastConsentToken, playerWorld } from './test-support/player-world';

// POST /public/tournament-consent/withdraw-link, over HTTP with the real service on the in-memory database and the real
// per-IP limit. The answer is the same for every registration and every state, and it is sent BEFORE the work runs.

const URL = '/public/tournament-consent/withdraw-link';
const UNKNOWN = '11111111-1111-4111-8111-111111111111';
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

async function build() {
  const w = playerWorld();
  const consent = new TournamentConsentService(w.prisma, w.email as never, w.storage as never, w.world.clock);
  const players = new TournamentPlayersService(w.prisma, w.email as never, w.storage as never, w.clearance, w.world.dobEncryption() as never, w.world.clock, w.budget);
  const resend = new TournamentWithdrawLinkResendService(w.prisma, w.email as never, w.budget);
  const added = await players.add('org', 'team-1', w.e17, { userId: 'kid' });
  await consent.guardianApprove({ token: lastConsentToken(w.email), ...CONTACT });

  const moduleRef = await Test.createTestingModule({
    imports: [AuthRateLimitModule],
    controllers: [PublicTournamentConsentController],
    providers: [
      { provide: TournamentConsentService, useValue: {} },
      { provide: TournamentWithdrawLinkResendService, useValue: resend },
    ],
  }).compile();
  const app: INestApplication = moduleRef.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  await app.init();
  return { ...w, app, id: added.id, post: (body: unknown) => request(app.getHttpServer()).post(URL).send(body as object) };
}

describe('POST /public/tournament-consent/withdraw-link', () => {
  const apps: INestApplication[] = [];
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((a) => a.close()));
  });
  const make = async () => {
    const b = await build();
    apps.push(b.app);
    return b;
  };

  it('asks with no sign-in, answers 200 with the one body, and the new link is emailed after the answer', async () => {
    const b = await make();
    const res = await b.post({ registrationId: b.id }).expect(200, { status: 'requested' });
    expect(res.headers['retry-after']).toBeUndefined();
    await settle();
    expect(b.email.sendTournamentWithdrawLinkEmail).toHaveBeenCalledTimes(1);
  });

  it('the status, body and headers are identical for a real registration, an unknown id, and every state that does nothing', async () => {
    const answers: string[] = [];
    const answerOf = async (arrange: (b: Awaited<ReturnType<typeof make>>) => void, useUnknown = false) => {
      const b = await make();
      arrange(b);
      const res = await b.post({ registrationId: useUnknown ? UNKNOWN : b.id });
      await settle();
      const headers: Record<string, unknown> = { ...res.headers };
      for (const volatile of ['date', 'etag', 'content-length']) delete headers[volatile];
      answers.push(JSON.stringify([res.status, res.body, headers]));
      return b;
    };
    const real = await answerOf(() => undefined);
    expect(real.email.sendTournamentWithdrawLinkEmail).toHaveBeenCalledTimes(1);
    for (const [arrange, useUnknown] of [
      [() => undefined, true],
      [(b: any) => { b.world.players.find((p: any) => p.id === b.id).consentStatus = 'withdrawn'; }, false],
      [(b: any) => { b.world.players.find((p: any) => p.id === b.id).consentStatus = 'pending'; }, false],
      [(b: any) => { b.world.players.find((p: any) => p.id === b.id).removedAt = new Date(); }, false],
      [(b: any) => { b.world.users.find((u: any) => u.id === 'kid').guardian.email = ''; }, false],
    ] as Array<[(b: any) => void, boolean]>) {
      const b = await answerOf(arrange, useUnknown);
      expect(b.email.sendTournamentWithdrawLinkEmail).not.toHaveBeenCalled();
    }
    expect(answers).toHaveLength(6);
    expect(new Set(answers).size).toBe(1);
  });

  it('refuses a body that is not exactly one registration id, before the service is reached', async () => {
    const b = await make();
    for (const body of [{}, { registrationId: '' }, { registrationId: 'not-an-id' }, { registrationId: b.id, email: 'x@example.test' }, { registrationId: [b.id] }]) {
      await b.post(body).expect(400);
    }
    await settle();
    expect(b.email.sendTournamentWithdrawLinkEmail).not.toHaveBeenCalled();
  });

  it('is limited per client IP: the sixth ask in the window is a bare 429 and nothing runs for it', async () => {
    const b = await make();
    for (let i = 0; i < 5; i++) await b.post({ registrationId: UNKNOWN }).expect(200);
    const blocked = await b.post({ registrationId: b.id }).expect(429);
    expect(blocked.body).toEqual({ statusCode: 429, message: 'Too many attempts' });
    expect(Object.keys(blocked.headers).filter((h) => /^(retry-after|x-ratelimit)/i.test(h))).toEqual([]);
    await settle();
    expect(b.email.sendTournamentWithdrawLinkEmail).not.toHaveBeenCalled();
  });

  it('is exempt from the global per-user write limit and uses the guardian throttle', () => {
    const handler = (PublicTournamentConsentController.prototype as unknown as Record<string, object>).requestWithdrawLink;
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(GuardianWithdrawalThrottlerGuard);
    expect(Reflect.getMetadata(SKIP_GLOBAL_WRITE_LIMIT_KEY, handler)).toBe(true);
  });
});
