import { INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { AdminTokenService } from '../admin/token/admin-token.service';
import { AdminTournamentsController } from './admin-tournaments.controller';
import { AdminTournamentsService } from './admin-tournaments.service';

// TRN-2A: every admin route against every caller, with the REAL admin guards (only the token verification is stood in
// for, by a JwtService on an admin-only secret), then the DTO rules. Editor and superadmin manage; a moderator only
// views; a plain user's token and a signed-out caller never get in.

const ADMIN_SECRET = 'admin-secret-for-this-spec';
const USER_SECRET = 'user-secret-for-this-spec';
const jwt = new JwtService({});
const sign = (payload: object, secret: string) => jwt.sign(payload, { secret });

const TOKENS = {
  editor: sign({ sub: 'a-editor', role: 'editor' }, ADMIN_SECRET),
  superadmin: sign({ sub: 'a-super', role: 'superadmin' }, ADMIN_SECRET),
  moderator: sign({ sub: 'a-mod', role: 'moderator' }, ADMIN_SECRET),
  user: sign({ sub: 'u-1' }, USER_SECRET),
};

type Verb = 'get' | 'post' | 'patch' | 'delete';
const create = () => ({ name: 'Cup', country: 'GB', timezone: 'Europe/London', maxAgeYears: 16 });

const ROUTES: { verb: Verb; path: string; method: string; read: boolean; status: number; body?: object }[] = [
  { verb: 'get', path: '/admin/tournaments', method: 'list', read: true, status: 200 },
  { verb: 'post', path: '/admin/tournaments', method: 'create', read: false, status: 201, body: create() },
  { verb: 'get', path: '/admin/tournaments/t1', method: 'detail', read: true, status: 200 },
  { verb: 'patch', path: '/admin/tournaments/t1', method: 'update', read: false, status: 200, body: { name: 'x' } },
  { verb: 'post', path: '/admin/tournaments/t1/areas', method: 'addAreas', read: false, status: 201, body: { names: ['One'] } },
  { verb: 'patch', path: '/admin/tournaments/t1/areas/a1', method: 'updateArea', read: false, status: 200, body: { position: 0 } },
  { verb: 'delete', path: '/admin/tournaments/t1/areas/a1', method: 'deleteArea', read: false, status: 200 },
  { verb: 'post', path: '/admin/tournaments/t1/stages', method: 'addStage', read: false, status: 201, body: { name: 'S', scope: 'overall', format: 'knockout' } },
  { verb: 'patch', path: '/admin/tournaments/t1/stages/s1', method: 'updateStage', read: false, status: 200, body: { name: 'T' } },
  { verb: 'delete', path: '/admin/tournaments/t1/stages/s1', method: 'deleteStage', read: false, status: 200 },
  { verb: 'post', path: '/admin/tournaments/t1/open', method: 'open', read: false, status: 200 },
  { verb: 'post', path: '/admin/tournaments/t1/start', method: 'start', read: false, status: 200 },
  { verb: 'post', path: '/admin/tournaments/t1/close-registration', method: 'closeRegistration', read: false, status: 200 },
  { verb: 'post', path: '/admin/tournaments/t1/reopen-registration', method: 'reopenRegistration', read: false, status: 200 },
  // POST /admin/tournaments/t1/cancel is admin and superadmin only: its roles are in admin-tournament-finish.controller.http.spec.ts.
  { verb: 'get', path: '/admin/tournaments/t1/entries', method: 'listEntries', read: true, status: 200 },
  { verb: 'post', path: '/admin/tournaments/t1/entries/e1/approve', method: 'approveEntry', read: false, status: 200 },
  { verb: 'post', path: '/admin/tournaments/t1/entries/e1/reject', method: 'rejectEntry', read: false, status: 200, body: { decisionNote: 'Not this time' } },
];

describe('AdminTournamentsController (HTTP layer)', () => {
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
      controllers: [AdminTournamentsController],
      providers: [{ provide: AdminTournamentsService, useValue: service }, { provide: AdminTokenService, useValue: tokens }, AdminJwtAuthGuard, AdminRolesGuard],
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
  describe.each(ROUTES)('$verb $path', ({ verb, path, method, read, status, body }) => {
    it.each(['editor', 'superadmin'] as const)('allows %s', async (caller) => {
      await call(verb, path, caller, body).expect(status);
      expect(service[method]).toHaveBeenCalledTimes(1);
    });
    it(read ? 'allows a moderator to view' : 'refuses a moderator with 403', async () => {
      await call(verb, path, 'moderator', body).expect(read ? status : 403);
      expect(service[method]).toHaveBeenCalledTimes(read ? 1 : 0);
    });
    it('refuses a plain user token with 401', async () => {
      await call(verb, path, 'user', body).expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });
    it('refuses a signed-out caller with 401', async () => {
      await call(verb, path, null, body).expect(401);
      expect(service[method]).not.toHaveBeenCalled();
    });
  });

  it('has no route that sets a tournament status directly (start and finish are the named actions; finish is in admin-tournament-finish.controller.http.spec.ts)', async () => {
    for (const verb of ['post', 'patch'] as const) {
      for (const action of ['run', 'close', 'status']) {
        await call(verb, `/admin/tournaments/t1/${action}`, 'superadmin', { status: 'running' }).expect(404);
      }
    }
  });

  describe('validation', () => {
    const post = (payload: object) => call('post', '/admin/tournaments', 'editor', payload);

    it('passes the admin id and a trimmed, typed body through', async () => {
      await post({ ...create(), name: '  Cup  ', startDate: '2027-02-01', areas: [' A ', 'B'], stages: [{ name: ' S ', scope: 'per_area', format: 'groups_knockout' }] }).expect(201);
      expect(service.create).toHaveBeenCalledWith('a-editor', expect.objectContaining({ name: 'Cup', areas: ['A', 'B'], stages: [{ name: 'S', scope: 'per_area', format: 'groups_knockout' }] }));
    });

    it.each([
      ['no name', { name: undefined }],
      ['an empty name', { name: '   ' }],
      ['a name over 120 characters', { name: 'x'.repeat(121) }],
      ['a country that is not two letters', { country: 'GBR' }],
      ['no timezone', { timezone: undefined }],
      ['an age limit below 5', { maxAgeYears: 4 }],
      ['an age limit above 30', { maxAgeYears: 31 }],
      ['a fractional age limit', { maxAgeYears: 16.5 }],
      ['no age limit (there is no default)', { maxAgeYears: undefined }],
      ['a start date with a time', { startDate: '2027-02-01T10:00:00Z' }],
      ['a start date that is not a date', { startDate: 'soon' }],
      ['an area label that is empty', { areaLabel: '' }],
      ['an area name that is empty', { areas: ['A', ''] }],
      ['more than 200 areas', { areas: Array.from({ length: 201 }, (_, i) => `A${i}`) }],
      ['a stage with an unknown scope', { stages: [{ name: 'S', scope: 'regional', format: 'knockout' }] }],
      ['a stage with an unknown format', { stages: [{ name: 'S', scope: 'overall', format: 'swiss' }] }],
      ['a stage with no name', { stages: [{ scope: 'overall', format: 'knockout' }] }],
      ['more than 20 stages', { stages: Array.from({ length: 21 }, () => ({ name: 'S', scope: 'overall', format: 'knockout' })) }],
      ['a status of the admin’s own choosing', { status: 'running' }],
      ['a team count (nothing like it is built in)', { teamsPerArea: 8 }],
    ])('refuses %s with 400', async (_label, over) => {
      await post({ ...create(), ...over }).expect(400);
      expect(service.create).not.toHaveBeenCalled();
    });

    it('takes any country code in the right shape (the list itself is checked in the service)', async () => {
      await post({ ...create(), country: 'ke' }).expect(201);
    });

    it('add areas takes one name or a list', async () => {
      await call('post', '/admin/tournaments/t1/areas', 'editor', { names: 'Single' }).expect(201);
      expect(service.addAreas).toHaveBeenLastCalledWith('a-editor', 't1', { names: ['Single'] });
      await call('post', '/admin/tournaments/t1/areas', 'editor', { names: [' A ', 'B'] }).expect(201);
      expect(service.addAreas).toHaveBeenLastCalledWith('a-editor', 't1', { names: ['A', 'B'] });
      await call('post', '/admin/tournaments/t1/areas', 'editor', {}).expect(400);
      await call('post', '/admin/tournaments/t1/areas', 'editor', { names: [] }).expect(400);
    });

    it('patch refuses an unknown field and a status change', async () => {
      await call('patch', '/admin/tournaments/t1', 'editor', { status: 'running' }).expect(400);
      await call('patch', '/admin/tournaments/t1', 'editor', { maxAgeYears: 40 }).expect(400);
      await call('patch', '/admin/tournaments/t1', 'editor', { regionName: null }).expect(200);
    });

    it('area and stage changes take a name and a position from 0', async () => {
      await call('patch', '/admin/tournaments/t1/areas/a1', 'editor', { position: -1 }).expect(400);
      await call('patch', '/admin/tournaments/t1/stages/s1', 'editor', { position: -1 }).expect(400);
      await call('patch', '/admin/tournaments/t1/stages/s1', 'editor', { format: 'swiss' }).expect(400);
      await call('post', '/admin/tournaments/t1/stages', 'editor', { name: 'S', scope: 'overall', format: 'knockout', position: 0 }).expect(201);
    });

    it('a rejection note is optional and at most 300 characters', async () => {
      await call('post', '/admin/tournaments/t1/entries/e1/reject', 'editor', {}).expect(200);
      await call('post', '/admin/tournaments/t1/entries/e1/reject', 'editor', { decisionNote: 'x'.repeat(300) }).expect(200);
      await call('post', '/admin/tournaments/t1/entries/e1/reject', 'editor', { decisionNote: 'x'.repeat(301) }).expect(400);
    });

    it('list filters are checked', async () => {
      await call('get', '/admin/tournaments?status=nonsense', 'editor').expect(400);
      await call('get', '/admin/tournaments?status=open&country=ke&limit=10', 'editor').expect(200);
      expect(service.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'open', country: 'KE', limit: 10 }), 'editor');
      await call('get', '/admin/tournaments/t1/entries?areaId=not-a-uuid', 'editor').expect(400);
      await call('get', '/admin/tournaments/t1/entries?status=submitted&limit=500', 'editor').expect(400);
      await call('get', '/admin/tournaments/t1/entries?status=submitted&areaId=11111111-1111-4111-8111-111111111111', 'editor').expect(200);
    });
  });
});
