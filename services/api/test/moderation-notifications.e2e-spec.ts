import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { AdminTokenService } from '../src/modules/admin/token/admin-token.service';
import { TokenService } from '../src/modules/auth/token/token.service';
import { ReportRetentionService } from '../src/modules/moderation/report-retention.service';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';
import { seedDob } from './dob-seed';

// What GET /notifications says about a report, to each side, over real Postgres. The hidden rows of a dismissed report
// are found with raw SQL (moderation-notification.util.ts), and every read of the inbox must apply it.
describe('Report notifications e2e', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  beforeEach(async () => {
    await resetDatabase();
  });
  afterAll(async () => {
    await app.close();
    await disconnectTestPrismaClient();
  });

  const rand = () => Math.random().toString(36).slice(2);
  const server = () => app.getHttpServer();
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const prisma = () => getTestPrismaClient();

  async function createUser(label: string) {
    const user = await prisma().user.create({
      data: {
        email: `e2e-note-${label}-${rand()}@example.com`,
        passwordHash: 'unused',
        displayName: `E2E Note ${label}`,
        dateOfBirth: seedDob('1994-05-05'),
        isMinor: false,
      },
    });
    const { accessToken } = await app.get(TokenService).issueTokenPair(user.id, user.role);
    return { userId: user.id, token: accessToken.token };
  }

  async function createAdmin(label: string) {
    const admin = await prisma().adminUser.create({
      data: { email: `e2e-note-admin-${label}-${rand()}@example.com`, passwordHash: 'unused', fullName: label, role: 'moderator' },
    });
    const { accessToken } = await app.get(AdminTokenService).issueTokenPair(admin.id, admin.role);
    return accessToken.token;
  }

  async function setup() {
    const reporter = await createUser('reporter');
    const reported = await createUser('reported');
    const post = await prisma().post.create({
      data: { authorId: reported.userId, contentText: 'the reported words', mediaUrls: [] },
    });
    const res = await request(server())
      .post('/reports')
      .set(auth(reporter.token))
      .send({ targetType: 'post', targetId: post.id, reasonCategory: 'harassment_or_bullying', reason: 'private complaint text' })
      .expect(201);
    return { reporter, reported, postId: post.id, reportId: res.body.id as string, adminA: await createAdmin('a'), adminB: await createAdmin('b') };
  }

  const act = (reportId: string, admin: string, body: object) =>
    request(server()).patch(`/admin/moderation/reports/${reportId}`).set(auth(admin)).send(body).expect(200);
  const inbox = async (token: string) => (await request(server()).get('/notifications').set(auth(token)).expect(200)).body;
  const unread = async (token: string) =>
    (await request(server()).get('/notifications/unread-count').set(auth(token)).expect(200)).body.unreadCount as number;
  const said = async (token: string) =>
    (await inbox(token)).items.map((i: { data: { moderation?: { side: string; outcome: string } } | null }) =>
      i.data?.moderation ? `${i.data.moderation.side}:${i.data.moderation.outcome}` : null,
    );

  it('each side gets its side and the outcome, and nothing about the report or the other person', async () => {
    const { reporter, reported, postId, reportId, adminA } = await setup();
    await act(reportId, adminA, { action: 'warning_issued' });

    for (const [me, other, side] of [
      [reporter, reported, 'reporter'],
      [reported, reporter, 'reported'],
    ] as const) {
      const page = await inbox(me.token);
      expect(page.items).toHaveLength(1);
      expect(page.items[0].data).toEqual({ moderation: { side, outcome: 'warning_issued' } });
      expect(page.items[0].payloadRefId).toBe(reportId);
      const text = JSON.stringify(page);
      for (const secret of [other.userId, postId, 'private complaint text', 'the reported words', 'harassment_or_bullying']) {
        expect(text).not.toContain(secret);
      }
    }
  });

  it('appeal, reopen, then dismiss: old rows never repeat a withdrawn decision and the dismissal is never shown', async () => {
    const { reporter, reported, reportId, adminA, adminB } = await setup();
    await act(reportId, adminA, { action: 'warning_issued' });
    await request(server()).post(`/reports/${reportId}/appeal`).set(auth(reported.token)).send({ reason: 'not me' }).expect(201);
    await request(server())
      .patch(`/admin/moderation/reports/${reportId}/appeal`)
      .set(auth(adminB))
      .send({ decision: 'overturned' })
      .expect(200);

    expect(await said(reporter.token)).toEqual(['reporter:under_review']);
    expect(await said(reported.token)).toEqual(['reported:appeal_overturned', 'reported:under_review']);

    await act(reportId, adminB, { action: 'dismissed', reason: 'admin note text' });

    expect(await said(reporter.token)).toEqual(['reporter:dismissed', 'reporter:dismissed']);
    // The appeal result they were already told stays; the action row is hidden and no new one was written.
    expect(await said(reported.token)).toEqual(['reported:appeal_overturned']);
    expect(await unread(reported.token)).toBe(1);
    expect(JSON.stringify(await inbox(reported.token))).not.toMatch(/dismissed|admin note text/);
  });

  it('a row written before the rule, for the reported person of a dismissed report, is hidden from every read', async () => {
    const { reported, reportId, adminA } = await setup();
    await act(reportId, adminA, { action: 'dismissed' });
    const old = await prisma().notification.create({
      data: { userId: reported.userId, type: 'moderation_decision', payloadRefId: reportId },
    });

    expect((await inbox(reported.token)).items).toEqual([]);
    expect(await unread(reported.token)).toBe(0);
    await request(server()).patch(`/notifications/${old.id}/read`).set(auth(reported.token)).expect(404);
    const all = await request(server()).patch('/notifications/read-all').set(auth(reported.token)).expect(200);
    expect(all.body.markedRead).toBe(0);
    expect((await prisma().notification.findUniqueOrThrow({ where: { id: old.id } })).read).toBe(false);
  });

  it('once report retention removes a dismissed report, the reporter row stays without data and the reported one is gone', async () => {
    const { reporter, reported, reportId, adminA } = await setup();
    await act(reportId, adminA, { action: 'dismissed' });
    await prisma().notification.create({
      data: { userId: reported.userId, type: 'moderation_decision', payloadRefId: reportId },
    });
    await prisma().report.update({ where: { id: reportId }, data: { reviewedAt: new Date('2015-01-01T00:00:00Z') } });

    expect((await app.get(ReportRetentionService).purgeDue(new Date())).deletedReports).toBe(1);

    const page = await inbox(reporter.token);
    expect(page.items).toHaveLength(1);
    expect(page.items[0].data).toBeNull();
    await request(server()).patch(`/notifications/${page.items[0].id}/read`).set(auth(reporter.token)).expect(200);
    expect((await inbox(reported.token)).items).toEqual([]);
  });
});
