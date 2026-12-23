import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { AdminStaffRolesController } from './admin-staff-roles.controller';
import { AdminStaffRolesService } from './admin-staff-roles.service';

// Exercises the real HTTP layer: routing, DTO validation, AND the real
// AdminRolesGuard (only depends on the globally-available Reflector, no
// mocking needed) — same pattern admin-staff-vetting.controller.http.spec.ts /
// admin-users.controller.http.spec.ts already use. Only AdminJwtAuthGuard
// is overridden (bypassing real token verification).
describe('AdminStaffRolesController (HTTP layer)', () => {
  let app: INestApplication;
  const adminStaffRolesService = {
    listStaff: jest.fn(),
    updateAdminRole: jest.fn(),
    updateAdminStatus: jest.fn(),
    createStaff: jest.fn(),
    resetTwoFactor: jest.fn(),
    removeStaff: jest.fn(),
    sendPasswordResetLink: jest.fn(),
    getStaffDisplayName: jest.fn(),
  };

  let currentAdmin: { sub: string; role: string; aud: string };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminStaffRolesController],
      providers: [{ provide: AdminStaffRolesService, useValue: adminStaffRolesService }, AdminRolesGuard],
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

  afterAll(async () => {
    await app.close();
  });

  afterEach(() => jest.clearAllMocks());

  describe('GET /admin/staff/:id (display name)', () => {
    it.each(['editor', 'moderator', 'tournament_coordinator'])('rejects %s with 403', async (role) => {
      currentAdmin = { sub: 'admin-1', role, aud: 'admin-console' };
      await request(app.getHttpServer()).get('/admin/staff/target-1').expect(403);
      expect(adminStaffRolesService.getStaffDisplayName).not.toHaveBeenCalled();
    });

    it.each(['superadmin', 'admin'])('answers a %s with the id and the display name', async (role) => {
      currentAdmin = { sub: 'super-1', role, aud: 'admin-console' };
      adminStaffRolesService.getStaffDisplayName.mockResolvedValue({ id: 'target-1', displayName: 'Ada Lovelace' });
      await request(app.getHttpServer()).get('/admin/staff/target-1').expect(200, { id: 'target-1', displayName: 'Ada Lovelace' });
      expect(adminStaffRolesService.getStaffDisplayName).toHaveBeenCalledWith('target-1');
    });
  });

  describe('DELETE /admin/staff/:id (Decision Log #864)', () => {
    it.each(['editor', 'moderator', 'tournament_coordinator'])('rejects %s with 403', async (role) => {
      currentAdmin = { sub: 'admin-1', role, aud: 'admin-console' };
      await request(app.getHttpServer()).delete('/admin/staff/target-1').expect(403);
      expect(adminStaffRolesService.removeStaff).not.toHaveBeenCalled();
    });

    it('lets a superadmin through, passing the target, caller id and role', async () => {
      currentAdmin = { sub: 'super-1', role: 'superadmin', aud: 'admin-console' };
      adminStaffRolesService.removeStaff.mockResolvedValue({ id: 'target-1', removed: true });
      await request(app.getHttpServer()).delete('/admin/staff/target-1').expect(200, { id: 'target-1', removed: true });
      expect(adminStaffRolesService.removeStaff).toHaveBeenCalledWith('target-1', 'super-1', 'superadmin');
    });
  });

  describe('role gating (superadmin ONLY — not moderator, not editor)', () => {
    it('rejects an editor with 403 on GET /admin/staff', async () => {
      currentAdmin = { sub: 'admin-1', role: 'editor', aud: 'admin-console' };

      await request(app.getHttpServer()).get('/admin/staff').expect(403);
      expect(adminStaffRolesService.listStaff).not.toHaveBeenCalled();
    });

    it('rejects a moderator with 403 on GET /admin/staff (unlike every other role-gated route in this codebase, moderator is NOT enough here)', async () => {
      currentAdmin = { sub: 'admin-1', role: 'moderator', aud: 'admin-console' };

      await request(app.getHttpServer()).get('/admin/staff').expect(403);
      expect(adminStaffRolesService.listStaff).not.toHaveBeenCalled();
    });

    it('rejects an editor with 403 on PATCH /admin/staff/:id/role', async () => {
      currentAdmin = { sub: 'admin-1', role: 'editor', aud: 'admin-console' };

      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/role')
        .send({ role: 'moderator' })
        .expect(403);
      expect(adminStaffRolesService.updateAdminRole).not.toHaveBeenCalled();
    });

    it('rejects a moderator with 403 on PATCH /admin/staff/:id/role', async () => {
      currentAdmin = { sub: 'admin-1', role: 'moderator', aud: 'admin-console' };

      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/role')
        .send({ role: 'editor' })
        .expect(403);
      expect(adminStaffRolesService.updateAdminRole).not.toHaveBeenCalled();
    });

    it('rejects an editor with 403 on PATCH /admin/staff/:id/status', async () => {
      currentAdmin = { sub: 'admin-1', role: 'editor', aud: 'admin-console' };

      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/status')
        .send({ status: 'deactivated' })
        .expect(403);
      expect(adminStaffRolesService.updateAdminStatus).not.toHaveBeenCalled();
    });

    it('rejects a moderator with 403 on PATCH /admin/staff/:id/status', async () => {
      currentAdmin = { sub: 'admin-1', role: 'moderator', aud: 'admin-console' };

      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/status')
        .send({ status: 'active' })
        .expect(403);
      expect(adminStaffRolesService.updateAdminStatus).not.toHaveBeenCalled();
    });

    it('allows a superadmin through on all three routes', async () => {
      currentAdmin = { sub: 'admin-1', role: 'superadmin', aud: 'admin-console' };
      adminStaffRolesService.listStaff.mockResolvedValue({ items: [], nextCursor: null });
      adminStaffRolesService.updateAdminRole.mockResolvedValue({ id: 'target-admin-1', role: 'moderator' });
      adminStaffRolesService.updateAdminStatus.mockResolvedValue({ id: 'target-admin-1', accountStatus: 'deactivated' });

      await request(app.getHttpServer()).get('/admin/staff').expect(200);
      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/role')
        .send({ role: 'moderator' })
        .expect(200);
      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/status')
        .send({ status: 'deactivated' })
        .expect(200);
      expect(adminStaffRolesService.listStaff).toHaveBeenCalledTimes(1);
      expect(adminStaffRolesService.updateAdminRole).toHaveBeenCalledTimes(1);
      expect(adminStaffRolesService.updateAdminStatus).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET /admin/staff', () => {
    beforeEach(() => {
      currentAdmin = { sub: 'admin-1', role: 'superadmin', aud: 'admin-console' };
    });

    it('passes the query through to the service', async () => {
      adminStaffRolesService.listStaff.mockResolvedValue({ items: [{ id: 'admin-1' }], nextCursor: null });

      const res = await request(app.getHttpServer())
        .get('/admin/staff')
        .query({ role: 'moderator', limit: 10 })
        .expect(200);

      expect(adminStaffRolesService.listStaff).toHaveBeenCalledWith(
        { role: 'moderator', limit: 10 },
        { id: expect.any(String), role: 'superadmin' },
      );
      expect(res.body.items).toHaveLength(1);
    });

    it('lets an admin read the list and tells the service who is asking, so each row can carry its actionsAllowed hint (TRN-4A2)', async () => {
      currentAdmin = { sub: 'admin-9', role: 'admin', aud: 'admin-console' };
      adminStaffRolesService.listStaff.mockResolvedValue({ items: [], nextCursor: null });

      await request(app.getHttpServer()).get('/admin/staff').expect(200);

      expect(adminStaffRolesService.listStaff).toHaveBeenCalledWith({}, { id: 'admin-9', role: 'admin' });
    });

    it('rejects an invalid role filter', async () => {
      await request(app.getHttpServer()).get('/admin/staff').query({ role: 'bogus' }).expect(400);
      expect(adminStaffRolesService.listStaff).not.toHaveBeenCalled();
    });

    it('accepts every real role value as a filter', async () => {
      adminStaffRolesService.listStaff.mockResolvedValue({ items: [], nextCursor: null });

      await request(app.getHttpServer()).get('/admin/staff').query({ role: 'editor' }).expect(200);
      await request(app.getHttpServer()).get('/admin/staff').query({ role: 'moderator' }).expect(200);
      await request(app.getHttpServer()).get('/admin/staff').query({ role: 'superadmin' }).expect(200);
    });
  });

  describe('PATCH /admin/staff/:id/role', () => {
    beforeEach(() => {
      currentAdmin = { sub: 'superadmin-1', role: 'superadmin', aud: 'admin-console' };
    });

    it('assigns a new role, forwarding the TARGET admin id and the calling superadmin id separately', async () => {
      adminStaffRolesService.updateAdminRole.mockResolvedValue({
        id: 'target-admin-1',
        email: 'ed@example.com',
        fullName: 'An Editor',
        role: 'moderator',
        accountStatus: 'active',
        createdAt: '2026-09-27T00:00:00.000Z',
      });

      const res = await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/role')
        .send({ role: 'moderator' })
        .expect(200);

      expect(adminStaffRolesService.updateAdminRole).toHaveBeenCalledWith(
        'target-admin-1',
        'superadmin-1',
        'superadmin',
        { role: 'moderator' },
      );
      expect(res.body.role).toBe('moderator');
      // Never leaks passwordHash — response is an explicit allowlist.
      expect(res.body.passwordHash).toBeUndefined();
    });

    it('rejects a missing role', async () => {
      await request(app.getHttpServer()).patch('/admin/staff/target-admin-1/role').send({}).expect(400);
      expect(adminStaffRolesService.updateAdminRole).not.toHaveBeenCalled();
    });

    it('rejects a role outside the real editor/moderator/superadmin set', async () => {
      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/role')
        .send({ role: 'owner' })
        .expect(400);
      expect(adminStaffRolesService.updateAdminRole).not.toHaveBeenCalled();
    });

    it('rejects an unrecognised extra field (whitelist: true, forbidNonWhitelisted: true)', async () => {
      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/role')
        .send({ role: 'moderator', accountStatus: 'suspended' })
        .expect(400);
      expect(adminStaffRolesService.updateAdminRole).not.toHaveBeenCalled();
    });

    it('surfaces the service-level 409 for a last-active-superadmin demotion', async () => {
      const { ConflictException } = await import('@nestjs/common');
      adminStaffRolesService.updateAdminRole.mockRejectedValue(
        new ConflictException('Cannot change this role: it belongs to the last active superadmin account.'),
      );

      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/role')
        .send({ role: 'editor' })
        .expect(409);
    });
  });

  describe('PATCH /admin/staff/:id/status', () => {
    beforeEach(() => {
      currentAdmin = { sub: 'superadmin-1', role: 'superadmin', aud: 'admin-console' };
    });

    it('sets the TARGET admin status, forwarding the TARGET admin id and the calling superadmin id separately', async () => {
      adminStaffRolesService.updateAdminStatus.mockResolvedValue({
        id: 'target-admin-1',
        email: 'ed@example.com',
        fullName: 'An Editor',
        role: 'editor',
        accountStatus: 'deactivated',
        createdAt: '2026-09-28T00:00:00.000Z',
      });

      const res = await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/status')
        .send({ status: 'deactivated' })
        .expect(200);

      expect(adminStaffRolesService.updateAdminStatus).toHaveBeenCalledWith(
        'target-admin-1',
        'superadmin-1',
        'superadmin',
        { status: 'deactivated' },
      );
      expect(res.body.accountStatus).toBe('deactivated');
      // Never leaks passwordHash — response is an explicit allowlist.
      expect(res.body.passwordHash).toBeUndefined();
    });

    it('accepts "active" to reactivate', async () => {
      adminStaffRolesService.updateAdminStatus.mockResolvedValue({ id: 'target-admin-1', accountStatus: 'active' });

      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/status')
        .send({ status: 'active' })
        .expect(200);

      expect(adminStaffRolesService.updateAdminStatus).toHaveBeenCalledWith('target-admin-1', 'superadmin-1', 'superadmin', {
        status: 'active',
      });
    });

    it('rejects a missing status', async () => {
      await request(app.getHttpServer()).patch('/admin/staff/target-admin-1/status').send({}).expect(400);
      expect(adminStaffRolesService.updateAdminStatus).not.toHaveBeenCalled();
    });

    it('rejects a status outside the real active/deactivated set (e.g. a User-only value like "suspended")', async () => {
      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/status')
        .send({ status: 'suspended' })
        .expect(400);
      expect(adminStaffRolesService.updateAdminStatus).not.toHaveBeenCalled();
    });

    it('rejects an unrecognised extra field (whitelist: true, forbidNonWhitelisted: true)', async () => {
      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/status')
        .send({ status: 'deactivated', role: 'moderator' })
        .expect(400);
      expect(adminStaffRolesService.updateAdminStatus).not.toHaveBeenCalled();
    });

    it('surfaces the service-level 409 for a last-active-superadmin deactivation', async () => {
      const { ConflictException } = await import('@nestjs/common');
      adminStaffRolesService.updateAdminStatus.mockRejectedValue(
        new ConflictException('Cannot deactivate this account: it belongs to the last active superadmin account.'),
      );

      await request(app.getHttpServer())
        .patch('/admin/staff/target-admin-1/status')
        .send({ status: 'deactivated' })
        .expect(409);
    });

    it('surfaces a 404 for a non-existent target', async () => {
      const { NotFoundException } = await import('@nestjs/common');
      adminStaffRolesService.updateAdminStatus.mockRejectedValue(new NotFoundException('Admin account not found'));

      await request(app.getHttpServer())
        .patch('/admin/staff/missing-admin/status')
        .send({ status: 'deactivated' })
        .expect(404);
    });
  });

  describe('POST /admin/staff', () => {
    const body = { email: 'new@example.com', fullName: 'New Person', role: 'moderator' };

    it.each(['editor', 'moderator'])('rejects a %s with 403', async (role) => {
      currentAdmin = { sub: 'admin-1', role, aud: 'admin-console' };
      await request(app.getHttpServer()).post('/admin/staff').send(body).expect(403);
      expect(adminStaffRolesService.createStaff).not.toHaveBeenCalled();
    });

    it('lets a superadmin create, forwarding the calling admin id and dto', async () => {
      currentAdmin = { sub: 'superadmin-1', role: 'superadmin', aud: 'admin-console' };
      adminStaffRolesService.createStaff.mockResolvedValue({ id: 'new-1', ...body, temporaryPassword: 'generated' });

      const res = await request(app.getHttpServer()).post('/admin/staff').send(body).expect(201);

      expect(adminStaffRolesService.createStaff).toHaveBeenCalledWith('superadmin-1', 'superadmin', body);
      expect(res.body.temporaryPassword).toBe('generated');
    });

    it.each([
      ['invalid email', { ...body, email: 'nope' }],
      ['missing fullName', { email: body.email, role: 'editor' }],
      ['role outside the real set', { ...body, role: 'owner' }],
      ['password shorter than 8', { ...body, temporaryPassword: 'short' }],
      ['extra field (e.g. accountStatus)', { ...body, accountStatus: 'active' }],
    ])('rejects %s with 400', async (_label, payload) => {
      currentAdmin = { sub: 'superadmin-1', role: 'superadmin', aud: 'admin-console' };
      await request(app.getHttpServer()).post('/admin/staff').send(payload).expect(400);
      expect(adminStaffRolesService.createStaff).not.toHaveBeenCalled();
    });
  });

  describe('POST /admin/staff/:id/two-factor/reset (B-270, Decision Log #446)', () => {
    it('is superadmin ONLY: an editor and a moderator are 403 and nothing is reset', async () => {
      for (const role of ['editor', 'moderator']) {
        currentAdmin = { sub: 'admin-1', role, aud: 'admin-console' };
        await request(app.getHttpServer()).post('/admin/staff/target-1/two-factor/reset').expect(403);
      }
      expect(adminStaffRolesService.resetTwoFactor).not.toHaveBeenCalled();
    });

    it('passes the TARGET from the URL and the CALLER from the token (never from the body)', async () => {
      currentAdmin = { sub: 'super-1', role: 'superadmin', aud: 'admin-console' };
      adminStaffRolesService.resetTwoFactor.mockResolvedValue({ id: 'target-1', twoFactorEnabled: false });
      const res = await request(app.getHttpServer()).post('/admin/staff/target-1/two-factor/reset').expect(200);
      expect(res.body).toEqual({ id: 'target-1', twoFactorEnabled: false });
      expect(adminStaffRolesService.resetTwoFactor).toHaveBeenCalledWith('target-1', 'super-1', 'superadmin');
    });

    it('propagates the refusal of a self-reset as 403', async () => {
      currentAdmin = { sub: 'super-1', role: 'superadmin', aud: 'admin-console' };
      const { ForbiddenException } = jest.requireActual('@nestjs/common');
      adminStaffRolesService.resetTwoFactor.mockRejectedValue(
        new ForbiddenException({ statusCode: 403, code: 'cannot_reset_own_two_factor', message: 'no' }),
      );
      const res = await request(app.getHttpServer()).post('/admin/staff/super-1/two-factor/reset').expect(403);
      expect(res.body.code).toBe('cannot_reset_own_two_factor');
    });
  });
  describe('POST /admin/staff/:id/password-reset (TRN-4O1)', () => {
    it('is closed to an editor, a moderator and a coordinator (403) and sends nothing', async () => {
      for (const role of ['editor', 'moderator', 'tournament_coordinator']) {
        currentAdmin = { sub: 'admin-1', role, aud: 'admin-console' };
        await request(app.getHttpServer()).post('/admin/staff/target-1/password-reset').expect(403);
      }
      expect(adminStaffRolesService.sendPasswordResetLink).not.toHaveBeenCalled();
    });

    it('passes the TARGET from the URL and the CALLER from the token, and answers only { sent: true } (never a link or token)', async () => {
      currentAdmin = { sub: 'super-1', role: 'superadmin', aud: 'admin-console' };
      adminStaffRolesService.sendPasswordResetLink.mockResolvedValue({ sent: true });
      const res = await request(app.getHttpServer()).post('/admin/staff/target-1/password-reset').send({ token: 'x' }).expect(200);
      expect(res.body).toEqual({ sent: true });
      expect(adminStaffRolesService.sendPasswordResetLink).toHaveBeenCalledWith('target-1', 'super-1', 'superadmin');
    });

    it('lets an admin reach the service (which applies the managed-role rule)', async () => {
      currentAdmin = { sub: 'admin-1', role: 'admin', aud: 'admin-console' };
      adminStaffRolesService.sendPasswordResetLink.mockResolvedValue({ sent: true });
      await request(app.getHttpServer()).post('/admin/staff/target-1/password-reset').expect(200);
      expect(adminStaffRolesService.sendPasswordResetLink).toHaveBeenCalledWith('target-1', 'admin-1', 'admin');
    });
  });
});
