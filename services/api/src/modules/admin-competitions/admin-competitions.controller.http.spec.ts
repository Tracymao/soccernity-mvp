import { INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { AdminTokenService } from '../admin/token/admin-token.service';
import { AdminCompetitionsController } from './admin-competitions.controller';
import { AdminCompetitionsService } from './admin-competitions.service';

// R115 (B-100): every endpoint against every caller, with the REAL admin guards (only the token
// verification is stood in for, by a JwtService on an admin-only secret), then the DTO rules.

const ADMIN_SECRET = 'admin-secret-for-this-spec';
const USER_SECRET = 'user-secret-for-this-spec';
const jwt = new JwtService({});
const sign = (payload: object, secret: string) => jwt.sign(payload, { secret });

const TOKENS = {
  editor: sign({ sub: 'a-editor', role: 'editor' }, ADMIN_SECRET),
  superadmin: sign({ sub: 'a-super', role: 'superadmin' }, ADMIN_SECRET),
  moderator: sign({ sub: 'a-mod', role: 'moderator' }, ADMIN_SECRET),
  // A plain Soccernity user's access token: signed with the user secret, so not an admin token at all.
  user: sign({ sub: 'u-1' }, USER_SECRET),
};

const body = () => ({
  name: 'Weekend scores',
  type: 'prediction',
  entryBrief: 'Predict every score.',
  opensAt: '2026-12-01T09:00:00Z',
  closesAt: '2026-12-05T12:00:00+01:00',
});

type Verb = 'get' | 'post' | 'patch' | 'put' | 'delete';
const ENTRY = '11111111-1111-4111-8111-111111111111';

const ROUTES: { verb: Verb; path: string; method: string; read: boolean; status: number; body?: object }[] = [
  { verb: 'get', path: '/admin/competitions', method: 'list', read: true, status: 200 },
  { verb: 'get', path: '/admin/competitions/c1', method: 'detail', read: true, status: 200 },
  { verb: 'post', path: '/admin/competitions', method: 'create', read: false, status: 201, body: body() },
  { verb: 'patch', path: '/admin/competitions/c1', method: 'update', read: false, status: 200, body: { name: 'x' } },
  { verb: 'post', path: '/admin/competitions/c1/fixtures', method: 'attachFixtures', read: false, status: 201, body: { matchIds: ['m1'] } },
  { verb: 'delete', path: '/admin/competitions/c1/fixtures/m1', method: 'detachFixture', read: false, status: 200 },
  { verb: 'post', path: '/admin/competitions/c1/open', method: 'open', read: false, status: 200 },
  { verb: 'post', path: '/admin/competitions/c1/close', method: 'close', read: false, status: 200 },
  { verb: 'post', path: '/admin/competitions/c1/cancel', method: 'cancel', read: false, status: 200 },
  // R117
  { verb: 'get', path: '/admin/competitions/c1/results', method: 'results', read: true, status: 200 },
  { verb: 'put', path: '/admin/competitions/c1/scores', method: 'setScores', read: false, status: 200, body: { scores: [{ entryId: ENTRY, score: 7 }] } },
  { verb: 'post', path: '/admin/competitions/c1/mark-ready', method: 'markReady', read: false, status: 200 },
  { verb: 'post', path: '/admin/competitions/c1/publish', method: 'publish', read: false, status: 200 },
];

describe('AdminCompetitionsController (HTTP layer)', () => {
  let app: INestApplication;
  const service: Record<string, jest.Mock> = Object.fromEntries(ROUTES.map((r) => [r.method, jest.fn().mockResolvedValue({ ok: true })]));

  beforeAll(async () => {
    const tokens = {
      verifyActiveAccessToken: async (token: string) => {
        try {
          return await jwt.verifyAsync(token, { secret: ADMIN_SECRET });
        } catch {
          throw new UnauthorizedException('Invalid or expired token');
        }
      },
    };
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminCompetitionsController],
      providers: [
        { provide: AdminCompetitionsService, useValue: service },
        { provide: AdminTokenService, useValue: tokens },
        AdminJwtAuthGuard,
        AdminRolesGuard,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => Object.values(service).forEach((mock) => mock.mockClear()));

  const call = (verb: Verb, path: string, caller: keyof typeof TOKENS | null, payload?: object) => {
    const req = request(app.getHttpServer())[verb](path);
    if (caller) req.set('Authorization', `Bearer ${TOKENS[caller]}`);
    return payload ? req.send(payload) : req;
  };

  describe.each(ROUTES)('$verb $path', ({ verb, path, method, read, status, body: payload }) => {
    it.each(['editor', 'superadmin'] as const)('allows %s', async (caller) => {
      await call(verb, path, caller, payload).expect(status);
      expect(service[method]).toHaveBeenCalledTimes(1);
    });

    it(read ? 'allows a moderator to view' : 'refuses a moderator with 403', async () => {
      await call(verb, path, 'moderator', payload).expect(read ? status : 403);
      expect(service[method]).toHaveBeenCalledTimes(read ? 1 : 0);
    });

    it('refuses a plain user token with 401', async () => {
      await call(verb, path, 'user', payload).expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });

    it('refuses a signed-out caller with 401', async () => {
      await call(verb, path, null, payload).expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });
  });

  describe('validation', () => {
    const create = (payload: object) => call('post', '/admin/competitions', 'editor', payload);

    it('passes the admin id and the trimmed fields through', async () => {
      await create({ ...body(), name: '  Weekend scores  ' }).expect(201);
      expect(service.create).toHaveBeenCalledWith('a-editor', expect.objectContaining({ name: 'Weekend scores' }));
    });

    it.each([
      ['a missing name', { name: undefined }],
      ['a blank name', { name: '   ' }],
      ['an 81-character name', { name: 'x'.repeat(81) }],
      ['an unknown type', { type: 'fantasy' }],
      ['an unknown mechanism', { mechanism: 'dice' }],
      ['a missing brief', { entryBrief: undefined }],
      ['a time with no offset', { opensAt: '2026-12-01T09:00:00' }],
      ['a bare date', { closesAt: '2026-12-05' }],
      ['an impossible date', { closesAt: '2026-02-30T00:00:00Z' }],
      ['0 entries per player', { maxEntriesPerUser: 0 }],
      ['6 entries per player', { maxEntriesPerUser: 6 }],
      ['a null leaderboard flag', { leaderboardVisible: null }],
      ['a prize', { prize: 'A football' }],
      ['a money field', { entryFee: 5 }],
      ['placement points', { placementPoints: [1000, 500, 100] }],
      ['a status', { status: 'published' }],
    ])('rejects %s', async (_label, change) => {
      await create({ ...body(), ...change }).expect(400);
      expect(service.create).not.toHaveBeenCalled();
    });

    it.each([
      ['an empty list', { matchIds: [] }],
      ['eleven matches', { matchIds: Array.from({ length: 11 }, (_, i) => `m${i}`) }],
      ['a non-string id', { matchIds: [1] }],
      ['no list', {}],
    ])('rejects fixtures with %s', async (_label, payload) => {
      await call('post', '/admin/competitions/c1/fixtures', 'editor', payload).expect(400);
      expect(service.attachFixtures).not.toHaveBeenCalled();
    });

    it('refuses to null a required field on update', async () => {
      await call('patch', '/admin/competitions/c1', 'editor', { name: null }).expect(400);
      expect(service.update).not.toHaveBeenCalled();
    });

    it.each([
      ['an empty list', { scores: [] }],
      ['a negative score', { scores: [{ entryId: ENTRY, score: -1 }] }],
      ['a fraction', { scores: [{ entryId: ENTRY, score: 1.5 }] }],
      ['a score over the maximum', { scores: [{ entryId: ENTRY, score: 1_000_001 }] }],
      ['an id that is not a uuid', { scores: [{ entryId: 'e1', score: 1 }] }],
      ['the same entry twice', { scores: [{ entryId: ENTRY, score: 1 }, { entryId: ENTRY, score: 2 }] }],
      ['a points field', { scores: [{ entryId: ENTRY, score: 1, points: 900 }] }],
    ])('rejects custom scores with %s', async (_label, payload) => {
      await call('put', '/admin/competitions/c1/scores', 'editor', payload).expect(400);
      expect(service.setScores).not.toHaveBeenCalled();
    });

    it('passes the scores through', async () => {
      await call('put', '/admin/competitions/c1/scores', 'editor', { scores: [{ entryId: ENTRY, score: 7 }] }).expect(200);
      expect(service.setScores).toHaveBeenCalledWith('a-editor', 'c1', [{ entryId: ENTRY, score: 7 }]);
    });

    it('pages the results and caps the page size', async () => {
      await call('get', '/admin/competitions/c1/results?cursor=20&limit=50', 'moderator').expect(200);
      expect(service.results).toHaveBeenCalledWith('c1', { cursor: 20, limit: 50 });
      await call('get', '/admin/competitions/c1/results?limit=51', 'editor').expect(400);
      await call('get', '/admin/competitions/c1/results?cursor=-1', 'editor').expect(400);
    });

    it('accepts the list filters and rejects unknown ones', async () => {
      await call('get', '/admin/competitions?status=open&type=commentary&limit=5', 'moderator').expect(200);
      expect(service.list).toHaveBeenCalledWith({ status: 'open', type: 'commentary', limit: 5 });
      await call('get', '/admin/competitions?status=live', 'editor').expect(400);
      await call('get', '/admin/competitions?limit=51', 'editor').expect(400);
    });
  });
});
