import { Controller, Get, INestApplication, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { NO_STORE_CACHE_CONTROL, NoStore } from './no-store.interceptor';

@Controller('probe')
class ProbeController {
  @Get('plain') plain() {
    return { ok: true };
  }
  @NoStore() @Get('guarded') guarded() {
    return { ok: true };
  }
  @NoStore() @Get('rejects') rejects() {
    throw new NotFoundException('nope');
  }
}

@NoStore()
@Controller('whole')
class WholeController {
  @Get() one() {
    return { ok: true };
  }
}

describe('@NoStore() (W1-C)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [ProbeController, WholeController] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });
  afterAll(async () => app.close());

  it('sets Cache-Control: no-store on a decorated route', async () => {
    const res = await request(app.getHttpServer()).get('/probe/guarded').expect(200);
    expect(res.headers['cache-control']).toBe(NO_STORE_CACHE_CONTROL);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.headers['pragma']).toBe('no-cache');
    expect(res.headers['expires']).toBe('0');
  });

  it('also sets it when the route REJECTS the request (an error page for a bad token must not be cached either)', async () => {
    const res = await request(app.getHttpServer()).get('/probe/rejects').expect(404);
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('covers every route of a decorated controller', async () => {
    const res = await request(app.getHttpServer()).get('/whole').expect(200);
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('leaves undecorated routes alone', async () => {
    const res = await request(app.getHttpServer()).get('/probe/plain').expect(200);
    expect(res.headers['cache-control']).toBeUndefined();
  });
});
