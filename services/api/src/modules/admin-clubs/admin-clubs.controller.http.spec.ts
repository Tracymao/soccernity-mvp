import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AdminJwtAuthGuard } from '../admin/guards/admin-jwt-auth.guard';
import { AdminRolesGuard } from '../admin/guards/admin-roles.guard';
import { AdminClubsController } from './admin-clubs.controller';
import { AdminClubsService } from './admin-clubs.service';

// The real AdminRolesGuard runs; only AdminJwtAuthGuard is overridden (same pattern as the staff-roles http spec).
describe('AdminClubsController (HTTP layer)', () => {
  let app: INestApplication;
  const service = { listClubs: jest.fn(), getFilters: jest.fn(), createClub: jest.fn(), updateClub: jest.fn(), setClubDisabled: jest.fn() };
  let currentAdmin: { sub: string; role: string; aud: string };
  const as = (role: string) => (currentAdmin = { sub: 'admin-1', role, aud: 'admin-console' });
  const body = { name: 'Chelsea', league: 'Premier League', country: 'England' };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminClubsController],
      providers: [{ provide: AdminClubsService, useValue: service }, AdminRolesGuard],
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
  beforeEach(() => {
    jest.clearAllMocks();
    service.listClubs.mockResolvedValue({ items: [], nextCursor: null });
    service.getFilters.mockResolvedValue({ countries: [], leagues: [] });
    service.createClub.mockResolvedValue({ id: 'n1' });
    service.updateClub.mockResolvedValue({ id: 'c1' });
    service.setClubDisabled.mockResolvedValue({ id: 'c1' });
  });

  it.each(['editor', 'moderator', 'superadmin', 'admin', 'tournament_coordinator'])('%s may read the list', async (role) => {
    as(role);
    await request(app.getHttpServer()).get('/admin/clubs').expect(200);
    expect(service.listClubs).toHaveBeenCalled();
  });

  it.each(['editor', 'moderator', 'superadmin', 'admin', 'tournament_coordinator'])('%s may read the filters', async (role) => {
    as(role);
    const res = await request(app.getHttpServer()).get('/admin/clubs/filters').expect(200);
    expect(res.body).toEqual({ countries: [], leagues: [] });
    expect(service.getFilters).toHaveBeenCalled();
    expect(service.listClubs).not.toHaveBeenCalled();
  });

  it.each(['editor', 'admin', 'superadmin'])('%s may create and edit', async (role) => {
    as(role);
    await request(app.getHttpServer()).post('/admin/clubs').send(body).expect(201);
    await request(app.getHttpServer()).patch('/admin/clubs/c1').send({ name: 'Chelsea FC' }).expect(200);
    expect(service.createClub).toHaveBeenCalledWith('admin-1', body);
    expect(service.updateClub).toHaveBeenCalledWith('admin-1', 'c1', { name: 'Chelsea FC' });
  });

  it.each(['moderator', 'tournament_coordinator'])('%s gets 403 on POST and PATCH (and the service is never called)', async (role) => {
    as(role);
    await request(app.getHttpServer()).post('/admin/clubs').send(body).expect(403);
    await request(app.getHttpServer()).patch('/admin/clubs/c1').send({ name: 'Chelsea FC' }).expect(403);
    expect(service.createClub).not.toHaveBeenCalled();
    expect(service.updateClub).not.toHaveBeenCalled();
  });

  // CH-H57: the same write gate as create and update.
  it.each(['editor', 'admin', 'superadmin'])('%s may disable and enable a club', async (role) => {
    as(role);
    await request(app.getHttpServer()).patch('/admin/clubs/c1/disable').expect(200);
    await request(app.getHttpServer()).patch('/admin/clubs/c1/enable').expect(200);
    expect(service.setClubDisabled).toHaveBeenNthCalledWith(1, 'admin-1', 'c1', true);
    expect(service.setClubDisabled).toHaveBeenNthCalledWith(2, 'admin-1', 'c1', false);
  });

  it.each(['moderator', 'tournament_coordinator'])('%s gets 403 on disable and enable (the service is never called)', async (role) => {
    as(role);
    await request(app.getHttpServer()).patch('/admin/clubs/c1/disable').expect(403);
    await request(app.getHttpServer()).patch('/admin/clubs/c1/enable').expect(403);
    expect(service.setClubDisabled).not.toHaveBeenCalled();
  });

  it('has no delete route', async () => {
    as('superadmin');
    await request(app.getHttpServer()).delete('/admin/clubs/c1').expect(404);
  });

  describe('validation', () => {
    beforeEach(() => as('editor'));
    it('trims and collapses spaces before the service sees them', async () => {
      await request(app.getHttpServer()).post('/admin/clubs').send({ name: '  Man   United ', league: ' Premier  League', country: 'England ' }).expect(201);
      expect(service.createClub).toHaveBeenCalledWith('admin-1', { name: 'Man United', league: 'Premier League', country: 'England' });
    });
    it.each([
      [{ ...body, name: ' ' }],
      [{ ...body, name: 'A' }],
      [{ ...body, name: 'A'.repeat(81) }],
      [{ ...body, league: 'L'.repeat(81) }],
      [{ ...body, country: 'C'.repeat(61) }],
      [{ name: 'Chelsea', league: 'Premier League' }],
      [{ ...body, memberCount: 99 }],
      [{ ...body, logoUrl: 'https://x.test/a.png' }],
    ])('rejects %j with 400', async (payload) => {
      await request(app.getHttpServer()).post('/admin/clubs').send(payload).expect(400);
      expect(service.createClub).not.toHaveBeenCalled();
    });
    it('PATCH refuses memberCount and members', async () => {
      await request(app.getHttpServer()).patch('/admin/clubs/c1').send({ memberCount: 5 }).expect(400);
      await request(app.getHttpServer()).patch('/admin/clubs/c1').send({ members: [] }).expect(400);
    });
    it('PATCH cannot set disabledAt (only the disable and enable routes can)', async () => {
      await request(app.getHttpServer()).patch('/admin/clubs/c1').send({ disabledAt: null }).expect(400);
      expect(service.updateClub).not.toHaveBeenCalled();
    });
    it('the list status filter accepts all, active and disabled and refuses anything else', async () => {
      for (const status of ['all', 'active', 'disabled']) await request(app.getHttpServer()).get(`/admin/clubs?status=${status}`).expect(200);
      await request(app.getHttpServer()).get('/admin/clubs?status=deleted').expect(400);
      expect(service.listClubs).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'disabled' }));
    });
    it('the list limit may not pass 50', async () => {
      await request(app.getHttpServer()).get('/admin/clubs?limit=51').expect(400);
      await request(app.getHttpServer()).get('/admin/clubs?limit=50&q=ars&country=England&league=Premier%20League').expect(200);
    });
  });
});
