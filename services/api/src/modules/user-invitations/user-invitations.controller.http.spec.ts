import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { AuthThrottlerGuard } from '../auth/rate-limit/auth-throttler.guard';
import { UserInvitationsAdminController } from './user-invitations.admin.controller';
import { UserInvitationsPublicController } from './user-invitations.public.controller';
import { UserInvitationsService } from './user-invitations.service';

// The real HTTP layer: routing, DTO validation and the real AdminRolesGuard. Only token verification and the throttler are bypassed.
describe('UserInvitations controllers (HTTP layer)', () => {
  let app: INestApplication;
  let currentAdmin: { sub: string; role: string; aud: string };
  const svc = { invite: jest.fn(), list: jest.fn(), resend: jest.fn(), cancel: jest.fn(), preview: jest.fn(), checkOptOut: jest.fn(), confirmOptOut: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UserInvitationsAdminController, UserInvitationsPublicController],
      providers: [{ provide: UserInvitationsService, useValue: svc }, AdminRolesGuard],
    })
      .overrideGuard(AdminJwtAuthGuard)
      .useValue({ canActivate: (c: ExecutionContext) => ((c.switchToHttp().getRequest().admin = currentAdmin), true) })
      .overrideGuard(AuthThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => app.close());
  afterEach(() => jest.clearAllMocks());

  it.each(['editor', 'tournament_coordinator'])('rejects %s with 403 on every admin route', async (role) => {
    currentAdmin = { sub: 'a1', role, aud: 'admin-console' };
    const http = app.getHttpServer();
    await request(http).post('/admin/user-invitations').send({ emails: ['a@b.com'], attested: true }).expect(403);
    await request(http).get('/admin/user-invitations').expect(403);
    await request(http).post('/admin/user-invitations/x/resend').expect(403);
    await request(http).post('/admin/user-invitations/x/cancel').expect(403);
    expect(svc.invite).not.toHaveBeenCalled();
  });

  it.each(['moderator', 'superadmin'])('lets %s send, list, resend and cancel', async (role) => {
    currentAdmin = { sub: 'a1', role, aud: 'admin-console' };
    svc.invite.mockResolvedValue({ batchId: 'b', results: [], counts: {}, duplicatesRemoved: 0 });
    await request(app.getHttpServer()).post('/admin/user-invitations').send({ emails: ['a@b.com'], attested: true }).expect(200);
    expect(svc.invite).toHaveBeenCalledWith('a1', { emails: ['a@b.com'], attested: true });
    svc.list.mockResolvedValue({ items: [], nextCursor: null });
    await request(app.getHttpServer()).get('/admin/user-invitations?status=pending&limit=10').expect(200);
    await request(app.getHttpServer()).post('/admin/user-invitations/i1/resend').expect(200);
    await request(app.getHttpServer()).post('/admin/user-invitations/i1/cancel').expect(200);
  });

  it('validates the body: no emails, a non-boolean attested and an unknown status are 400', async () => {
    currentAdmin = { sub: 'a1', role: 'moderator', aud: 'admin-console' };
    const http = app.getHttpServer();
    await request(http).post('/admin/user-invitations').send({ emails: [], attested: true }).expect(400);
    await request(http).post('/admin/user-invitations').send({ emails: ['a@b.com'] }).expect(400);
    await request(http).get('/admin/user-invitations?status=nope').expect(400);
    expect(svc.invite).not.toHaveBeenCalled();
  });

  it('the public routes need no sign-in', async () => {
    svc.preview.mockResolvedValue({ email: 'a@b.com' });
    await request(app.getHttpServer()).get('/auth/invitations/preview?token=abc').expect(200, { email: 'a@b.com' });
    expect(svc.preview).toHaveBeenCalledWith('abc');
    svc.checkOptOut.mockReturnValue({ valid: true });
    await request(app.getHttpServer()).get('/auth/invitations/opt-out?token=abc').expect(200);
    svc.confirmOptOut.mockResolvedValue({ optedOut: true });
    await request(app.getHttpServer()).post('/auth/invitations/opt-out').send({ token: 'abc' }).expect(200, { optedOut: true });
  });
});
