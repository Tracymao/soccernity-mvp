import { INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Readable } from 'node:stream';
import * as request from 'supertest';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { AdminTokenService } from '../admin/token/admin-token.service';
import { AdminTournamentAgeProofsController } from './admin-tournament-age-proofs.controller';
import { AdminTournamentAgeProofsService } from './admin-tournament-age-proofs.service';
import { AdminTournamentPlayersController } from './admin-tournament-players.controller';
import { AdminTournamentPlayersService } from './admin-tournament-players.service';
import { AdminTournamentsController } from './admin-tournaments.controller';
import { AdminTournamentsService } from './admin-tournaments.service';

// TRN-3A, stages 6 and 7: every new admin route against every caller, with the REAL admin guards (only token
// verification is stood in for). Age-proof review: moderator and superadmin; an editor is refused on EVERY route.
// A team's players: editor, moderator and superadmin. The player-names switch: superadmin only.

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
type Caller = keyof typeof TOKENS;
type Verb = 'get' | 'post';

const ROUTES: { verb: Verb; path: string; service: 'proofs' | 'players'; method: string; allowed: Caller[]; body?: object }[] = [
  { verb: 'get', path: '/admin/tournaments/age-proofs', service: 'proofs', method: 'list', allowed: ['moderator', 'superadmin'] },
  { verb: 'get', path: '/admin/tournaments/age-proofs/p1', service: 'proofs', method: 'detail', allowed: ['moderator', 'superadmin'] },
  { verb: 'get', path: '/admin/tournaments/age-proofs/p1/file', service: 'proofs', method: 'file', allowed: ['moderator', 'superadmin'] },
  { verb: 'post', path: '/admin/tournaments/age-proofs/p1/approve', service: 'proofs', method: 'approve', allowed: ['moderator', 'superadmin'] },
  { verb: 'post', path: '/admin/tournaments/age-proofs/p1/reject', service: 'proofs', method: 'reject', allowed: ['moderator', 'superadmin'], body: { reason: 'unreadable' } },
  { verb: 'get', path: '/admin/tournaments/t1/entries/e1/players', service: 'players', method: 'listEntryPlayers', allowed: ['editor', 'moderator', 'superadmin'] },
  { verb: 'post', path: '/admin/tournaments/t1/player-names', service: 'players', method: 'setPlayerNames', allowed: ['superadmin'], body: { enabled: true } },
];

describe('Admin tournament player routes (HTTP layer)', () => {
  let app: INestApplication;
  const proofs: Record<string, jest.Mock> = {
    list: jest.fn().mockResolvedValue({ items: [], nextCursor: null }),
    detail: jest.fn().mockResolvedValue({ ok: true }),
    file: jest.fn(),
    approve: jest.fn().mockResolvedValue({ ageProofStatus: 'approved' }),
    reject: jest.fn().mockResolvedValue({ ageProofStatus: 'rejected' }),
    setAsideSuspectedIllegal: jest.fn().mockResolvedValue({ id: 'rec-1', kind: 'tournament_age_proof' }),
  };
  const players: Record<string, jest.Mock> = {
    listEntryPlayers: jest.fn().mockResolvedValue({ players: [], counts: {} }),
    setPlayerNames: jest.fn().mockResolvedValue({ showPlayerNames: true }),
  };
  const tournaments = { detail: jest.fn().mockResolvedValue({ id: 'age-proofs' }) };
  const services = { proofs, players };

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
      // The same order as the module: the fixed "age-proofs" path is matched before "admin/tournaments/:id".
      controllers: [AdminTournamentAgeProofsController, AdminTournamentPlayersController, AdminTournamentsController],
      providers: [
        { provide: AdminTournamentAgeProofsService, useValue: proofs },
        { provide: AdminTournamentPlayersService, useValue: players },
        { provide: AdminTournamentsService, useValue: tournaments },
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
  beforeEach(() => {
    for (const m of [...Object.values(proofs), ...Object.values(players), tournaments.detail]) m.mockClear();
    proofs.file.mockImplementation(async () => ({ stream: Readable.from([Buffer.from('%PDF-1.7 bytes')]), contentType: 'application/pdf' }));
  });

  const call = (verb: Verb, path: string, caller: Caller | null, payload?: object) => {
    const req = request(app.getHttpServer())[verb](path);
    if (caller) req.set('Authorization', `Bearer ${TOKENS[caller]}`);
    return payload ? req.send(payload) : req;
  };

  describe.each(ROUTES)('$verb $path', ({ verb, path, service, method, allowed, body }) => {
    const mock = () => services[service][method];
    it.each(allowed)('allows %s', async (caller) => {
      await call(verb, path, caller, body).expect(200);
      expect(mock()).toHaveBeenCalledTimes(1);
    });
    it('refuses every other staff role with 403 and never reaches the service', async () => {
      for (const caller of (['editor', 'moderator', 'superadmin'] as Caller[]).filter((c) => !allowed.includes(c))) {
        await call(verb, path, caller, body).expect(403);
      }
      expect(mock()).not.toHaveBeenCalled();
    });
    it('refuses a signed-out caller and a plain user’s token', async () => {
      await call(verb, path, null, body).expect(401);
      await call(verb, path, 'user', body).expect(401);
      expect(mock()).not.toHaveBeenCalled();
    });
  });

  it('"age-proofs" is never read as a tournament id', async () => {
    await call('get', '/admin/tournaments/age-proofs', 'moderator').expect(200);
    expect(proofs.list).toHaveBeenCalledTimes(1);
    expect(tournaments.detail).not.toHaveBeenCalled();
  });

  it('hands the admin’s own id (from the token) to the review routes', async () => {
    await call('get', '/admin/tournaments/age-proofs', 'moderator').expect(200);
    expect(proofs.list).toHaveBeenCalledWith('a-mod', {});
    await call('get', '/admin/tournaments/age-proofs/p1', 'moderator').expect(200);
    expect(proofs.detail).toHaveBeenCalledWith('a-mod', 'p1');
    await call('post', '/admin/tournaments/age-proofs/p1/approve', 'superadmin').expect(200);
    expect(proofs.approve).toHaveBeenCalledWith('a-super', 'p1');
    await call('post', '/admin/tournaments/t1/player-names', 'superadmin', { enabled: false }).expect(200);
    expect(players.setPlayerNames).toHaveBeenCalledWith('a-super', 't1', false);
  });

  describe('the file route', () => {
    it('sends the document inline, never cached, typed by the service and never sniffed', async () => {
      const res = await call('get', '/admin/tournaments/age-proofs/p1/file', 'moderator').expect(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['content-disposition']).toBe('inline');
      expect(res.headers['content-type']).toMatch(/^application\/pdf/);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.body.toString()).toBe('%PDF-1.7 bytes');
      expect(proofs.file).toHaveBeenCalledWith('a-mod', 'p1');
    });
  });

  // TRN-3D1 (B-206 extended): 201 like the media route, moderator and superadmin only (the service adds the vetting gate).
  describe('suspected-illegal', () => {
    const path = '/admin/tournaments/age-proofs/p1/suspected-illegal';
    it.each(['moderator', 'superadmin'] as Caller[])('allows %s with a reason, answers 201 and hands over the admin’s own id', async (caller) => {
      await call('post', path, caller, { reason: '  looks wrong  ' }).expect(201);
      expect(proofs.setAsideSuspectedIllegal).toHaveBeenCalledWith(caller === 'moderator' ? 'a-mod' : 'a-super', 'p1', { reason: 'looks wrong' });
    });
    it('refuses an editor, a signed-out caller and a plain user, before the service', async () => {
      await call('post', path, 'editor', { reason: 'x' }).expect(403);
      await call('post', path, null, { reason: 'x' }).expect(401);
      await call('post', path, 'user', { reason: 'x' }).expect(401);
      expect(proofs.setAsideSuspectedIllegal).not.toHaveBeenCalled();
    });
    it.each([
      ['no reason', {}],
      ['an empty reason', { reason: '' }],
      ['a blank reason', { reason: '   ' }],
      ['a reason over 500 characters', { reason: 'x'.repeat(501) }],
      ['a reason that is not text', { reason: 12 }],
      ['an extra field', { reason: 'x', reportId: 'r1' }],
    ])('refuses %s with 400 before the service is reached', async (_l, body) => {
      await call('post', path, 'moderator', body).expect(400);
      expect(proofs.setAsideSuspectedIllegal).not.toHaveBeenCalled();
    });
    it('accepts a reason of exactly 1 and exactly 500 characters', async () => {
      await call('post', path, 'moderator', { reason: 'x' }).expect(201);
      await call('post', path, 'moderator', { reason: 'x'.repeat(500) }).expect(201);
    });
  });

  describe('reject', () => {
    it.each([
      ['no reason', {}],
      ['a reason that is not in the list', { reason: 'too_young' }],
      ['a note over 200 characters', { reason: 'other', note: 'x'.repeat(201) }],
      ['a body that sets the status', { reason: 'other', ageProofStatus: 'approved' }],
    ])('refuses %s with 400', async (_l, body) => {
      await call('post', '/admin/tournaments/age-proofs/p1/reject', 'moderator', body).expect(400);
      expect(proofs.reject).not.toHaveBeenCalled();
    });
    it('accepts a reason code with an optional 200-character note', async () => {
      await call('post', '/admin/tournaments/age-proofs/p1/reject', 'moderator', { reason: 'dob_mismatch', note: 'x'.repeat(200) }).expect(200);
      expect(proofs.reject).toHaveBeenCalledWith('a-mod', 'p1', { reason: 'dob_mismatch', note: 'x'.repeat(200) });
    });
  });

  it('the age-proof list refuses an unknown status and a tournament id that is not an id', async () => {
    await call('get', '/admin/tournaments/age-proofs?status=none', 'moderator').expect(400);
    await call('get', '/admin/tournaments/age-proofs?tournamentId=x', 'moderator').expect(400);
    await call('get', '/admin/tournaments/age-proofs?status=rejected&limit=50', 'moderator').expect(200);
    expect(proofs.list).toHaveBeenCalledWith('a-mod', { status: 'rejected', limit: 50 });
  });

  it('the player-names switch needs a real boolean', async () => {
    await call('post', '/admin/tournaments/t1/player-names', 'superadmin', {}).expect(400);
    await call('post', '/admin/tournaments/t1/player-names', 'superadmin', { enabled: 'yes' }).expect(400);
    expect(players.setPlayerNames).not.toHaveBeenCalled();
  });
});
