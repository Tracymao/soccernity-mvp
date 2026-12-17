import { ExecutionContext, INestApplication, NotFoundException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { AuthThrottlerGuard } from '../auth/rate-limit/auth-throttler.guard';
import { PublicTournamentMatchesController } from './public-tournament-matches.controller';
import { PublicTournamentMatchesService } from './public-tournament-matches.service';
import { PublicTournamentStandingsController } from './public-tournament-standings.controller';
import { PublicTournamentStandingsService } from './public-tournament-standings.service';

// The public match, table and bracket reads: the cache policy the other public pages use, set only on a good answer, and
// the sign-in dependent match page (player names) kept out of shared caches for a signed-in visitor.

describe('the public match, table and bracket routes (HTTP layer)', () => {
  let app: INestApplication;
  const matches = { list: jest.fn(), detail: jest.fn() };
  const standings = { standingsFor: jest.fn(), bracket: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PublicTournamentMatchesController, PublicTournamentStandingsController],
      providers: [
        { provide: PublicTournamentMatchesService, useValue: matches },
        { provide: PublicTournamentStandingsService, useValue: standings },
      ],
    })
      .overrideGuard(AuthThrottlerGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(OptionalJwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest();
          if (req.headers.authorization) req.user = { sub: 'viewer-1' };
          return true;
        },
      })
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
    matches.list.mockResolvedValue({ items: [] });
    matches.detail.mockResolvedValue({ id: 'm1' });
    standings.standingsFor.mockResolvedValue({ tables: [] });
    standings.bracket.mockResolvedValue({ rounds: [] });
  });
  const http = () => request(app.getHttpServer());

  it('the match list, the table and the bracket carry the shared public cache policy', async () => {
    for (const path of ['/public/tournaments/t1/matches', '/public/tournaments/t1/stages/s1/standings?areaId=a1', '/public/tournaments/t1/stages/s1/bracket?areaId=a1']) {
      const res = await http().get(path).expect(200);
      expect(res.headers['cache-control']).toBe('public, max-age=300');
    }
  });

  it('the match page is cached for a signed-out visitor, with Vary: Authorization, and passes no viewer', async () => {
    const res = await http().get('/public/tournaments/t1/matches/m1').expect(200);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    expect(res.headers['vary']).toMatch(/Authorization/i);
    expect(matches.detail).toHaveBeenCalledWith('t1', 'm1', undefined);
  });

  it('the match page for a signed-in visitor passes the viewer and is not kept by a shared cache', async () => {
    const res = await http().get('/public/tournaments/t1/matches/m1').set('Authorization', 'Bearer x').expect(200);
    expect(res.headers['cache-control']).toMatch(/no-store/);
    expect(res.headers['vary']).toMatch(/Authorization/i);
    expect(matches.detail).toHaveBeenCalledWith('t1', 'm1', 'viewer-1');
  });

  it('a missing page is not cached', async () => {
    matches.detail.mockRejectedValue(new NotFoundException());
    const res = await http().get('/public/tournaments/t1/matches/nope').expect(404);
    expect(res.headers['cache-control']).not.toBe('public, max-age=300');
    standings.standingsFor.mockRejectedValue(new NotFoundException());
    const table = await http().get('/public/tournaments/t1/stages/s1/standings?areaId=a1').expect(404);
    expect(table.headers['cache-control']).not.toBe('public, max-age=300');
  });
});
