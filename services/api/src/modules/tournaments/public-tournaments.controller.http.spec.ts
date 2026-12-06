import { GUARDS_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { RequestMethod, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { SKIP_GLOBAL_WRITE_LIMIT_KEY } from '../../rate-limit/global-rate-limit.constants';
import { AuthThrottlerGuard } from '../auth/rate-limit/auth-throttler.guard';
import { PublicTournamentsController } from './public-tournaments.controller';
import { PublicTournamentsService } from './public-tournaments.service';

// TRN-2A: the public reads. No sign-in, GET only, rate limited like the other public reads, and the filters refuse a
// draft or cancelled status.

describe('PublicTournamentsController (HTTP layer)', () => {
  let app: INestApplication;
  const service = {
    list: jest.fn().mockResolvedValue({ items: [] }),
    detail: jest.fn().mockResolvedValue({ id: 't1' }),
    areaTeams: jest.fn().mockResolvedValue({ areaName: 'x', teams: [] }),
    teamPlayers: jest.fn().mockResolvedValue({ players: [] }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PublicTournamentsController],
      providers: [{ provide: PublicTournamentsService, useValue: service }],
    })
      .overrideGuard(AuthThrottlerGuard)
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

  it('answers without any Authorization header', async () => {
    await http().get('/public/tournaments').expect(200);
    await http().get('/public/tournaments/t1').expect(200);
    await http().get('/public/tournaments/t1/areas/a1/teams').expect(200);
    expect(service.areaTeams).toHaveBeenCalledWith('t1', 'a1');
    await http().get('/public/tournaments/t1/teams/team-1/players').expect(200);
    expect(service.teamPlayers).toHaveBeenCalledWith('t1', 'team-1');
  });

  it('filters by country (any case) and by a public status', async () => {
    await http().get('/public/tournaments?country=ke&status=running').expect(200);
    expect(service.list).toHaveBeenCalledWith({ country: 'KE', status: 'running' });
  });

  it.each(['draft', 'cancelled', 'anything'])('refuses status=%s with 400', async (status) => {
    await http().get(`/public/tournaments?status=${status}`).expect(400);
    expect(service.list).not.toHaveBeenCalled();
  });

  it('refuses an unknown query field and a country that is not two letters', async () => {
    await http().get('/public/tournaments?organiser=x').expect(400);
    await http().get('/public/tournaments?country=KEN').expect(400);
  });

  it('has no write route at all, and every handler carries the throttle guard and the writes-class exemption', () => {
    const proto = PublicTournamentsController.prototype as unknown as Record<string, object>;
    const handlers = Object.getOwnPropertyNames(proto).filter((n) => n !== 'constructor');
    expect(handlers.sort()).toEqual(['areaTeams', 'detail', 'list', 'teamPlayers']);
    for (const name of handlers) {
      expect(Reflect.getMetadata(METHOD_METADATA, proto[name])).toBe(RequestMethod.GET);
      expect(Reflect.getMetadata(GUARDS_METADATA, proto[name])).toContain(AuthThrottlerGuard);
      expect(Reflect.getMetadata(SKIP_GLOBAL_WRITE_LIMIT_KEY, proto[name])).toBe(true);
    }
  });

  it('refuses writes: nothing is routed for POST, PATCH or DELETE', async () => {
    await http().post('/public/tournaments').send({}).expect(404);
    await http().patch('/public/tournaments/t1').send({}).expect(404);
    await http().delete('/public/tournaments/t1').expect(404);
  });
});
