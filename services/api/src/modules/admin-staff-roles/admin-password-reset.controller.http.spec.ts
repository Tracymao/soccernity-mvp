import { INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AuthLimitsInterceptor } from '../auth/rate-limit/auth-limits/auth-limits.interceptor';
import { AuthLimitExceeded, AuthLimitsService } from '../auth/rate-limit/auth-limits/auth-limits.service';
import { AdminPasswordResetController } from './admin-password-reset.controller';
import { AdminPasswordResetService } from './admin-password-reset.service';

// TRN-4O1: POST /admin/auth/reset-password. Public (no guard), validated like change-password, per-IP limited.
describe('AdminPasswordResetController (HTTP layer)', () => {
  let app: INestApplication;
  const service = { completeReset: jest.fn() };
  const limits = { enforceAdminResetUse: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminPasswordResetController],
      providers: [
        { provide: AdminPasswordResetService, useValue: service },
        { provide: AuthLimitsService, useValue: limits },
        AuthLimitsInterceptor,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => app.close());
  beforeEach(() => {
    jest.clearAllMocks();
    limits.enforceAdminResetUse.mockResolvedValue(undefined);
  });

  it('needs no sign-in: a good token and password answer 200', async () => {
    service.completeReset.mockResolvedValue(undefined);
    const res = await request(app.getHttpServer()).post('/admin/auth/reset-password').send({ token: 'id.secret', newPassword: 'long-enough-pw' }).expect(200);
    expect(service.completeReset).toHaveBeenCalledWith('id.secret', 'long-enough-pw');
    expect(JSON.stringify(res.body)).not.toContain('id.secret');
    expect(JSON.stringify(res.body)).not.toContain('long-enough-pw');
  });

  it('applies the staff password rule: a new password under 12 characters is 400 and the token is not consumed', async () => {
    await request(app.getHttpServer()).post('/admin/auth/reset-password').send({ token: 'id.secret', newPassword: 'short' }).expect(400);
    await request(app.getHttpServer()).post('/admin/auth/reset-password').send({ token: 'id.secret', newPassword: 'elevenchars' }).expect(400);
    expect(service.completeReset).not.toHaveBeenCalled();
    service.completeReset.mockResolvedValue(undefined);
    await request(app.getHttpServer()).post('/admin/auth/reset-password').send({ token: 'id.secret', newPassword: 'twelve-chars' }).expect(200);
  });

  it('a missing token is 400', async () => {
    await request(app.getHttpServer()).post('/admin/auth/reset-password').send({ newPassword: 'long-enough-pw' }).expect(400);
  });

  it('the one plain answer for a bad link is passed through unchanged (401)', async () => {
    service.completeReset.mockRejectedValue(
      new UnauthorizedException({ statusCode: 401, code: 'reset_link_unusable', message: "This link can't be used. It may have expired or been used already." }),
    );
    const res = await request(app.getHttpServer()).post('/admin/auth/reset-password').send({ token: 'x.y', newPassword: 'long-enough-pw' }).expect(401);
    expect(res.body.message).toBe("This link can't be used. It may have expired or been used already.");
  });

  it('is rate limited per IP: a spent limit is 429 and the token is not looked at', async () => {
    limits.enforceAdminResetUse.mockRejectedValue(new AuthLimitExceeded(120));
    await request(app.getHttpServer()).post('/admin/auth/reset-password').send({ token: 'x.y', newPassword: 'long-enough-pw' }).expect(429);
    expect(service.completeReset).not.toHaveBeenCalled();
  });
});
