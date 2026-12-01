import { INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailVerifiedGuard } from '../auth/guards/email-verified.guard';
import { GuardianConsentGuard } from '../auth/guards/guardian-consent.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ProfileCompleteGuard } from '../auth/guards/profile-complete.guard';
import { TokenService } from '../auth/token/token.service';
import { CompetitionPlayerController } from './competition-player.controller';
import { CompetitionPlayerService } from './competition-player.service';
import { CompetitionVotingService } from './competition-voting.service';

// R116: every player route against every kind of caller, with the REAL four guards (only the token check and
// the database are mocked). The services are mocked: their own specs cover them.

const ID = '11111111-1111-4111-8111-111111111111';
const ENTRY = '22222222-2222-4222-8222-222222222222';

type Caller = {
  verificationStatus: string;
  username: string | null;
  isMinor: boolean;
  consent: string | null;
  tokenRefused?: boolean;
};

const ok: Caller = { verificationStatus: 'verified', username: 'kim', isMinor: false, consent: null };
const CALLERS: Record<string, Caller> = {
  eligible: ok,
  unverified: { ...ok, verificationStatus: 'unverified' },
  incomplete: { ...ok, username: null },
  'minor-consented': { ...ok, isMinor: true, consent: 'confirmed' },
  'minor-pending': { ...ok, isMinor: true, consent: 'pending' },
  // A restricted (suspended, revoked) account is refused when its token is checked.
  restricted: { ...ok, tokenRefused: true },
};

type Route = { name: string; method: 'get' | 'post' | 'put' | 'delete'; url: string; body?: object };
const ROUTES: Route[] = [
  { name: 'list', method: 'get', url: '/competitions' },
  { name: 'detail', method: 'get', url: `/competitions/${ID}` },
  { name: 'entries', method: 'get', url: `/competitions/${ID}/entries` },
  { name: 'enter', method: 'post', url: `/competitions/${ID}/entries`, body: {} },
  { name: 'predict', method: 'put', url: `/competitions/${ID}/entries/${ENTRY}/predictions/m1`, body: { homeGoals: 1, awayGoals: 0 } },
  { name: 'vote', method: 'post', url: `/competitions/${ID}/votes`, body: { entryId: ENTRY } },
  { name: 'unvote', method: 'delete', url: `/competitions/${ID}/votes/${ENTRY}` },
  { name: 'myPosts', method: 'get', url: '/competitions/my-posts' },
];

const READS = { list: 200, detail: 200, entries: 200 };
const EXPECTED: Record<string, Record<string, number>> = {
  'signed-out': { myPosts: 401, list: 401, detail: 401, entries: 401, enter: 401, predict: 401, vote: 401, unvote: 401 },
  eligible: { myPosts: 200, ...READS, enter: 201, predict: 200, vote: 200, unvote: 200 },
  unverified: { myPosts: 403, ...READS, enter: 403, predict: 403, vote: 403, unvote: 200 },
  incomplete: { myPosts: 403, ...READS, enter: 403, predict: 403, vote: 200, unvote: 200 },
  'minor-consented': { myPosts: 200, ...READS, enter: 201, predict: 200, vote: 200, unvote: 200 },
  'minor-pending': { myPosts: 403, ...READS, enter: 403, predict: 403, vote: 403, unvote: 403 },
  restricted: { myPosts: 401, list: 401, detail: 401, entries: 401, enter: 401, predict: 401, vote: 401, unvote: 401 },
};

describe('CompetitionPlayerController (HTTP layer)', () => {
  let app: INestApplication;
  const competitions = {
    list: jest.fn().mockResolvedValue({}),
    detail: jest.fn().mockResolvedValue({}),
    listEntries: jest.fn().mockResolvedValue({}),
    createEntry: jest.fn().mockResolvedValue({}),
    setPrediction: jest.fn().mockResolvedValue({}),
    listOwnPosts: jest.fn().mockResolvedValue({}),
  };
  const voting = { castVote: jest.fn().mockResolvedValue({}), retractVote: jest.fn().mockResolvedValue({}) };
  const prisma = { user: { findUnique: jest.fn() }, guardian: { findUnique: jest.fn() } };
  const tokens = {
    verifyActiveAccessToken: jest.fn(async (token: string) => {
      if (CALLERS[token]?.tokenRefused) throw new UnauthorizedException('revoked');
      return { sub: token, role: 'fan' };
    }),
  };

  beforeAll(async () => {
    prisma.user.findUnique.mockImplementation(async ({ where }) => CALLERS[where.id] ?? null);
    prisma.guardian.findUnique.mockImplementation(async ({ where }) => {
      const consent = CALLERS[where.minorUserId]?.consent;
      return consent ? { consentStatus: consent } : null;
    });
    const moduleRef = await Test.createTestingModule({
      controllers: [CompetitionPlayerController],
      providers: [
        { provide: CompetitionPlayerService, useValue: competitions },
        { provide: CompetitionVotingService, useValue: voting },
        { provide: PrismaService, useValue: prisma },
        { provide: TokenService, useValue: tokens },
        JwtAuthGuard,
        GuardianConsentGuard,
        EmailVerifiedGuard,
        ProfileCompleteGuard,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    for (const fn of [...Object.values(competitions), ...Object.values(voting)]) fn.mockClear();
  });

  const send = (route: Route, caller?: string, body: object | undefined = route.body) => {
    let req = request(app.getHttpServer())[route.method](route.url);
    if (caller) req = req.set('Authorization', `Bearer ${caller}`);
    return body ? req.send(body) : req;
  };
  const serviceCalls = () =>
    [...Object.values(competitions), ...Object.values(voting)].reduce((n, fn) => n + fn.mock.calls.length, 0);

  describe.each(Object.keys(EXPECTED))('%s caller', (caller) => {
    it.each(ROUTES.map((r) => [r.name, r] as const))('%s', async (name, route) => {
      const res = await send(route, caller === 'signed-out' ? undefined : caller);
      expect(res.status).toBe(EXPECTED[caller][name]);
      expect(serviceCalls()).toBe(res.status < 400 ? 1 : 0);
    });
  });

  it('passes the ids, body and caller through', async () => {
    await send(ROUTES[4], 'eligible').expect(200);
    expect(competitions.setPrediction).toHaveBeenCalledWith('eligible', ID, ENTRY, 'm1', { homeGoals: 1, awayGoals: 0 });
    await send(ROUTES[5], 'eligible').expect(200);
    expect(voting.castVote).toHaveBeenCalledWith('eligible', ID, ENTRY);
    await send(ROUTES[6], 'eligible').expect(200);
    expect(voting.retractVote).toHaveBeenCalledWith('eligible', ID, ENTRY);
  });

  it.each([
    [{ homeGoals: -1, awayGoals: 0 }],
    [{ homeGoals: 100, awayGoals: 0 }],
    [{ homeGoals: 1.5, awayGoals: 0 }],
    [{ homeGoals: '1', awayGoals: 0 }],
    [{ homeGoals: 1 }],
    [{ homeGoals: 1, awayGoals: 0, points: 3 }],
  ])('refuses the prediction body %j', async (body) => {
    await send(ROUTES[4], 'eligible', body).expect(400);
    expect(competitions.setPrediction).not.toHaveBeenCalled();
  });

  it('accepts 0 and 99', async () => {
    await send(ROUTES[4], 'eligible', { homeGoals: 0, awayGoals: 99 }).expect(200);
  });

  it('refuses a bad entry body, vote body and list query', async () => {
    await send(ROUTES[3], 'eligible', { postId: 'not-a-uuid' }).expect(400);
    await send(ROUTES[3], 'eligible', { userId: ID }).expect(400);
    await send(ROUTES[5], 'eligible', {}).expect(400);
    await request(app.getHttpServer())
      .get('/competitions?section=draft')
      .set('Authorization', 'Bearer eligible')
      .expect(400);
  });
});

// R120.
describe('CompetitionPlayerController, R120 queries', () => {
  let app: INestApplication;
  const competitions = { list: jest.fn().mockResolvedValue({}), listOwnPosts: jest.fn().mockResolvedValue({}), detail: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [CompetitionPlayerController],
      providers: [
        { provide: CompetitionPlayerService, useValue: competitions },
        { provide: CompetitionVotingService, useValue: {} },
        { provide: PrismaService, useValue: { user: { findUnique: jest.fn().mockResolvedValue(CALLERS.eligible) }, guardian: {} } },
        { provide: TokenService, useValue: { verifyActiveAccessToken: jest.fn().mockResolvedValue({ sub: 'eligible', role: 'fan' }) } },
        JwtAuthGuard,
        GuardianConsentGuard,
        EmailVerifiedGuard,
        ProfileCompleteGuard,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (url: string) => request(app.getHttpServer()).get(url).set('Authorization', 'Bearer eligible');

  it('accepts section=closed and refuses an unknown section', async () => {
    await get('/competitions?section=closed').expect(200);
    expect(competitions.list).toHaveBeenCalledWith('eligible', { section: 'closed' });
    await get('/competitions?section=judging').expect(400);
  });

  it('routes my-posts to the own-posts list, not to a competition id, and validates its paging', async () => {
    await get('/competitions/my-posts?limit=5').expect(200);
    expect(competitions.listOwnPosts).toHaveBeenCalledWith('eligible', { limit: 5 });
    expect(competitions.detail).not.toHaveBeenCalled();
    await get('/competitions/my-posts?limit=51').expect(400);
    await get('/competitions/my-posts?authorId=x').expect(400);
  });
});
