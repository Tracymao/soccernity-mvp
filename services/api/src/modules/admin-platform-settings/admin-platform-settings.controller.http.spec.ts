import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { AdminPlatformSettingsController } from './admin-platform-settings.controller';
import { AdminPlatformSettingsService } from './admin-platform-settings.service';

// The real HTTP layer: routing, DTO validation and the real AdminRolesGuard; only token verification is bypassed.
describe('AdminPlatformSettingsController (HTTP layer)', () => {
  let app: INestApplication;
  const settings = { getPointsCaps: jest.fn(), updatePointsCaps: jest.fn() };
  let currentAdmin: { sub: string; role: string; aud: string };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminPlatformSettingsController],
      providers: [{ provide: AdminPlatformSettingsService, useValue: settings }, AdminRolesGuard],
    })
      .overrideGuard(AdminJwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().admin = currentAdmin;
          return true;
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => app.close());
  afterEach(() => jest.clearAllMocks());

  it.each(['moderator', 'editor'])('rejects a %s with 403 on GET and PUT', async (role) => {
    currentAdmin = { sub: 'a1', role, aud: 'admin-console' };
    await request(app.getHttpServer()).get('/admin/settings/points-caps').expect(403);
    await request(app.getHttpServer()).put('/admin/settings/points-caps').send({ given: 40, received: 20 }).expect(403);
    expect(settings.getPointsCaps).not.toHaveBeenCalled();
    expect(settings.updatePointsCaps).not.toHaveBeenCalled();
  });

  it('lets a superadmin read and save', async () => {
    currentAdmin = { sub: 'a1', role: 'superadmin', aud: 'admin-console' };
    settings.getPointsCaps.mockResolvedValue({ given: 40, received: 20 });
    settings.updatePointsCaps.mockResolvedValue({ given: 60, received: 25 });
    await request(app.getHttpServer()).get('/admin/settings/points-caps').expect(200);
    await request(app.getHttpServer()).put('/admin/settings/points-caps').send({ given: 60, received: 25 }).expect(200);
    expect(settings.updatePointsCaps).toHaveBeenCalledWith('a1', { given: 60, received: 25 });
  });

  it.each([
    [{ given: 0, received: 20 }],
    [{ given: 40, received: -1 }],
    [{ given: 1001, received: 20 }],
    [{ given: 2.5, received: 20 }],
    [{ given: '40', received: 20 }],
    [{ given: 40 }],
    [{ given: 40, received: 20, extra: 1 }],
  ])('rejects an invalid body %j with 400', async (body) => {
    currentAdmin = { sub: 'a1', role: 'superadmin', aud: 'admin-console' };
    await request(app.getHttpServer()).put('/admin/settings/points-caps').send(body).expect(400);
    expect(settings.updatePointsCaps).not.toHaveBeenCalled();
  });
});
