import { INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { AdminTokenService } from '../admin/token/admin-token.service';
import { AdminTournamentsController } from './admin-tournaments.controller';
import { AdminTournamentsService } from './admin-tournaments.service';

// TRN-4F1 (Decision Log #808, founder-decided 2026-12-07). The two finish routes, and the cancel route (the same two roles), against every caller, with the REAL admin guards
// (only the token check is stood in for): only an admin and a superadmin pass; an editor, a moderator and a tournament
// coordinator get the role refusal (403); a plain user's token and a signed-out caller get 401. Then the body rules.

const ADMIN_SECRET = 'admin-secret-for-this-spec';
const USER_SECRET = 'user-secret-for-this-spec';
const jwt = new JwtService({});
const sign = (payload: object, secret: string) => jwt.sign(payload, { secret });

const TOKENS = {
  superadmin: sign({ sub: 'a-super', role: 'superadmin' }, ADMIN_SECRET),
  admin: sign({ sub: 'a-admin', role: 'admin' }, ADMIN_SECRET),
  editor: sign({ sub: 'a-editor', role: 'editor' }, ADMIN_SECRET),
  moderator: sign({ sub: 'a-mod', role: 'moderator' }, ADMIN_SECRET),
  coordinator: sign({ sub: 'a-coord', role: 'tournament_coordinator' }, ADMIN_SECRET),
  user: sign({ sub: 'u-1' }, USER_SECRET),
};
type Caller = keyof typeof TOKENS;

const ROUTES = [
  { verb: 'get' as const, path: '/admin/tournaments/t1/finish-check', method: 'finishCheck', status: 200 },
  { verb: 'post' as const, path: '/admin/tournaments/t1/finish', method: 'finish', status: 200 },
  // Cancelling a tournament is the same two roles; an editor can still open, start and close one.
  { verb: 'post' as const, path: '/admin/tournaments/t1/cancel', method: 'cancel', status: 200 },
];

describe('the finish routes (HTTP layer)', () => {
  let app: INestApplication;
  const service = {
    finishCheck: jest.fn().mockResolvedValue({ ok: true }),
    finish: jest.fn().mockResolvedValue({ ok: true }),
    cancel: jest.fn().mockResolvedValue({ ok: true }),
  };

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

  const call = (verb: 'get' | 'post', path: string, caller: Caller | null, payload?: object) => {
    const req = request(app.getHttpServer())[verb](path);
    if (caller) req.set('Authorization', `Bearer ${TOKENS[caller]}`);
    return payload ? req.send(payload) : req;
  };

  describe.each(ROUTES)('$verb $path', ({ verb, path, method, status }) => {
    it.each(['admin', 'superadmin'] as const)('allows %s', async (caller) => {
      await call(verb, path, caller).expect(status);
      expect(service[method as 'cancel' | 'finish']).toHaveBeenCalledTimes(1);
    });
    it.each(['editor', 'moderator', 'coordinator'] as const)('refuses %s with the role 403, and the service is never reached', async (caller) => {
      const res = await call(verb, path, caller).expect(403);
      expect(res.body.message).toMatch(/permission/i);
      expect(service[method as 'cancel' | 'finish']).not.toHaveBeenCalled();
    });
    it('refuses a plain user token with 401', async () => {
      await call(verb, path, 'user').expect(401);
      expect(service[method as 'cancel' | 'finish']).not.toHaveBeenCalled();
    });
    it('refuses a signed-out caller with 401', async () => {
      await call(verb, path, null).expect(401);
      expect(service[method as 'cancel' | 'finish']).not.toHaveBeenCalled();
    });
  });

  it('passes the caller’s admin id and the id in the path to the finish service', async () => {
    await call('post', '/admin/tournaments/t1/finish', 'admin', { acknowledgeOpenMatches: true }).expect(200);
    expect(service.finish).toHaveBeenCalledWith('a-admin', 't1', { acknowledgeOpenMatches: true });
  });

  describe('the body', () => {
    it('may be empty', async () => {
      await call('post', '/admin/tournaments/t1/finish', 'superadmin').expect(200);
      expect(service.finish).toHaveBeenCalledTimes(1);
    });
    it.each([true, false])('takes acknowledgeOpenMatches: %s', async (value) => {
      await call('post', '/admin/tournaments/t1/finish', 'superadmin', { acknowledgeOpenMatches: value }).expect(200);
    });
    it.each([
      ['a string', { acknowledgeOpenMatches: 'true' }],
      ['a number', { acknowledgeOpenMatches: 1 }],
      ['null', { acknowledgeOpenMatches: null }],
      ['a field that is not part of the body', { acknowledgeOpenMatches: true, status: 'finished' }],
    ])('refuses %s with 400 and never reaches the service', async (_label, payload) => {
      await call('post', '/admin/tournaments/t1/finish', 'superadmin', payload).expect(400);
      expect(service.finish).not.toHaveBeenCalled();
    });
  });
});
