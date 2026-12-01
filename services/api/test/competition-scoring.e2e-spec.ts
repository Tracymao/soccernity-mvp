import { INestApplication, ValidationPipe } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { APP_CLOCK } from '../src/clock/clock';
import { AdminTokenService } from '../src/modules/admin/token/admin-token.service';
import { TokenService } from '../src/modules/auth/token/token.service';
import { CompetitionSchedulerService } from '../src/modules/competition-scheduler/competition-scheduler.service';
import { CompetitionResultsService } from '../src/modules/competition/competition-results.service';
import { LeaderboardRollupService } from '../src/modules/leaderboard/leaderboard-rollup.service';
import { getCurrentIsoWeekPeriod } from '../src/modules/leaderboard/iso-week.util';
import { applyContentRemoval, restoreContentRemoval } from '../src/modules/moderation/content-removal.util';
import { PrismaService } from '../src/prisma/prisma.service';
import { seedDob } from './dob-seed';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';

// R117 (B-100 / B-052): both kinds of competition end to end on real Postgres, over HTTP, on a fake clock:
// create, open, enter, the scheduler's jobs (each run twice), score or judge, publish, points in the ledger,
// the leaderboard, notifications, and a removal and restore after the lock.

const T0 = new Date('2027-03-01T12:00:00Z'); // a Monday
const hours = (h: number) => new Date(T0.getTime() + h * 3_600_000);

describe('Competition scoring, points and results (e2e)', () => {
  let app: INestApplication;
  let clockNow = T0;
  const prisma = () => getTestPrismaClient();
  const scheduler = () => app.get(CompetitionSchedulerService);
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CLOCK)
      .useValue({ now: () => new Date(clockNow) })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await app.listen(0, '127.0.0.1');
    for (const job of app.get(SchedulerRegistry).getCronJobs().values()) job.stop();
  });

  beforeEach(async () => {
    await resetDatabase();
    clockNow = T0;
  });

  afterAll(async () => {
    await app.close();
    await disconnectTestPrismaClient();
  });

  function client(token: string) {
    const auth = `Bearer ${token}`;
    return {
      get: (url: string) => http().get(url).set('Authorization', auth),
      post: (url: string, body: object = {}) => http().post(url).set('Authorization', auth).send(body),
      put: (url: string, body: object) => http().put(url).set('Authorization', auth).send(body),
    };
  }

  async function player(over: Record<string, unknown> = {}) {
    const tag = randomUUID().slice(0, 8);
    const user = await prisma().user.create({
      data: {
        email: `e2e-cs-${tag}@example.com`,
        passwordHash: 'unused',
        displayName: `P ${tag}`,
        username: `cs_${tag}`,
        verificationStatus: 'verified',
        dateOfBirth: seedDob('1990-01-01'),
        ...over,
      },
    });
    const { accessToken } = await app.get(TokenService).issueTokenPair(user.id, user.role);
    return { id: user.id, ...client(accessToken.token) };
  }

  async function admin(role = 'editor') {
    const row = await prisma().adminUser.create({
      data: { email: `e2e-cs-a-${randomUUID()}@example.com`, passwordHash: 'unused', fullName: 'A', role },
    });
    const { accessToken } = await app.get(AdminTokenService).issueTokenPair(row.id, row.role);
    return { id: row.id, ...client(accessToken.token) };
  }

  const createBody = (over: object) => ({
    name: 'Weekend',
    type: 'prediction',
    entryBrief: 'brief',
    opensAt: hours(0).toISOString(),
    closesAt: hours(24).toISOString(),
    ...over,
  });

  const match = (externalRef: string, kickoffTime: Date) =>
    prisma().matchData.create({
      data: { externalRef, competition: 'League', teams: ['A', 'B'], status: 'scheduled', kickoffTime },
    });

  const finish = (externalRef: string, homeScore: number, awayScore: number) =>
    prisma().matchData.update({
      where: { externalRef },
      data: { status: 'finished', statusDetail: 'Finished', homeScore, awayScore },
    });

  const notices = async (type: string) =>
    (await prisma().notification.findMany({ where: { type } })).map((n) => n.userId).sort();

  const ledger = async (competitionId: string) =>
    (await prisma().pointsLedgerEntry.findMany({ where: { source: 'competition_result', refId: competitionId } }))
      .map((r) => [r.userId, r.quarterPoints / 4, r.revokedAt === null ? 'live' : 'revoked'])
      .sort((a, b) => Number(b[1]) - Number(a[1]) || String(a[2]).localeCompare(String(b[2])));

  const status = async (id: string) => (await prisma().competition.findUniqueOrThrow({ where: { id } })).status;

  it('prediction: create, open, enter, finish, score, publish, points, leaderboard', async () => {
    const editor = await admin();
    const club = await prisma().clubPage.create({ data: { name: `Club ${randomUUID()}` } });
    const ann = await player({ representedClubId: club.id, clubMemberships: { connect: { id: club.id } } });
    const ben = await player();
    const cam = await player({ representedClubId: club.id });
    const dee = await player();
    const noUsername = await player({ username: null });
    await match('m1', hours(30));
    await match('m2', hours(31));
    await match('m3', hours(32));

    const created = await editor.post('/admin/competitions', createBody({ maxEntriesPerUser: 2 })).expect(201);
    const id = created.body.id;
    await editor.post(`/admin/competitions/${id}/fixtures`, { matchIds: ['m1', 'm2', 'm3'] }).expect(201);
    await editor.post(`/admin/competitions/${id}/open`).expect(200);

    // The "opens" notice: once, to every account that could enter.
    await expect(scheduler().runOnce()).resolves.toMatchObject({ opensNotified: 4, closed: 0 });
    await expect(scheduler().runOnce()).resolves.toMatchObject({ opensNotified: 0 });
    expect(await notices('competition_opens')).toEqual([ann.id, ben.id, cam.id, dee.id].sort());
    expect(await notices('competition_opens')).not.toContain(noUsername.id);

    const enter = async (p: typeof ann, scores: [number, number][]) => {
      const entryId = (await p.post(`/competitions/${id}/entries`).expect(201)).body.entryId;
      for (const [i, [homeGoals, awayGoals]] of scores.entries()) {
        await p.put(`/competitions/${id}/entries/${entryId}/predictions/m${i + 1}`, { homeGoals, awayGoals }).expect(200);
      }
      return entryId as string;
    };
    // Results will be m1 2-1, m2 0-0, m3 postponed.
    clockNow = hours(1);
    const annBest = await enter(ann, [[2, 1], [0, 0], [9, 9]]); // 6, 100%
    clockNow = hours(2);
    const annSecond = await enter(ann, [[2, 1], [1, 1]]); // 4, 100%: does not place
    clockNow = hours(3);
    await enter(ben, [[1, 0], [2, 2]]); // 2, submitted before cam
    clockNow = hours(4);
    await enter(cam, [[3, 1], [1, 1]]); // 2
    clockNow = hours(5);
    await enter(dee, [[0, 3]]); // 0

    // Closes at closesAt, once.
    clockNow = hours(24);
    await expect(scheduler().runOnce()).resolves.toMatchObject({ closed: 1, scored: 0 });
    await expect(scheduler().runOnce()).resolves.toMatchObject({ closed: 0, scored: 0 });
    expect(await status(id)).toBe('closed');

    // Not scored while a match is unfinished; the postponed one is voided.
    clockNow = hours(36);
    await finish('m1', 2, 1);
    await prisma().matchData.update({ where: { externalRef: 'm3' }, data: { status: 'postponed' } });
    await expect(scheduler().runOnce()).resolves.toMatchObject({ fixturesVoided: 1, scored: 0 });
    await editor.get(`/admin/competitions/${id}/results`).expect(409);
    await finish('m2', 0, 0);
    await expect(scheduler().runOnce()).resolves.toMatchObject({ fixturesVoided: 0, scored: 1 });
    await expect(scheduler().runOnce()).resolves.toMatchObject({ scored: 0 });
    expect(await status(id)).toBe('scored');
    expect(await ledger(id)).toEqual([]);

    const moderator = await admin('moderator');
    const preview = (await moderator.get(`/admin/competitions/${id}/results`).expect(200)).body;
    expect(preview.items.map((r: Record<string, unknown>) => [r.userId, r.rank, r.score, r.accuracy])).toEqual([
      [ann.id, 1, 6, 100],
      [ben.id, 2, 2, 100],
      [cam.id, 3, 2, 100],
      [dee.id, 4, 0, 0],
      [ann.id, null, 4, 100],
    ]);
    expect(preview.items[4].entryId).toBe(annSecond);
    await moderator.post(`/admin/competitions/${id}/publish`).expect(403);

    // Publish: points once, notices once, however often it is asked.
    await editor.post(`/admin/competitions/${id}/publish`).expect(200);
    await editor.post(`/admin/competitions/${id}/publish`).expect(200);
    expect(await ledger(id)).toEqual([
      [ann.id, 500, 'live'],
      [ben.id, 300, 'live'],
      [cam.id, 150, 'live'],
    ]);
    expect(await notices('competition_results')).toEqual([ann.id, ben.id, cam.id, dee.id].sort());
    expect(await notices('competition_placed')).toEqual([ann.id, ben.id, cam.id].sort());
    expect(await prisma().adminActionLog.count({ where: { action: 'competition.published', targetId: id } })).toBe(1);

    // A crash between the commit and the notices: running the step again adds nothing twice.
    await prisma().competition.update({ where: { id }, data: { resultsNotifiedAt: null } });
    await prisma().notification.deleteMany({ where: { userId: dee.id, type: 'competition_results' } });
    await expect(scheduler().runOnce()).resolves.toMatchObject({ resultsNotified: 1 });
    expect(await notices('competition_results')).toHaveLength(4);
    expect(await notices('competition_placed')).toHaveLength(3);

    // The opens and results sends are themselves deduplicated.
    await prisma().competition.update({ where: { id }, data: { status: 'open', opensNotifiedAt: null, closesAt: hours(999) } });
    await expect(app.get(CompetitionResultsService).sendOpensNotifications(id, clockNow)).resolves.toBe(0);
    await prisma().competition.update({ where: { id }, data: { status: 'published', closesAt: hours(24) } });

    const note = (await ann.get('/notifications').expect(200)).body.items.find(
      (n: { type: string }) => n.type === 'competition_placed',
    );
    expect(note.data).toEqual({
      competition: { id, name: 'Weekend' },
      message: '[COPY PENDING] You placed in Weekend.',
      link: `/competitions/${id}`,
    });

    // The player's own view.
    const detail = (await ann.get(`/competitions/${id}`).expect(200)).body;
    expect(detail.results.mine).toMatchObject({ entryId: annBest, rank: 1, score: 6, accuracy: 100, medal: 'gold' });
    expect(detail.results.items).toHaveLength(4);

    // The Competition tab, and its club filter (Decision Log #660).
    expect((await ben.get('/leaderboard/competitions').expect(200)).body.items).toEqual([
      expect.objectContaining({ id, name: 'Weekend', metric: 'accuracy' }),
    ]);
    const board = (await ben.get('/leaderboard/competition-results').expect(200)).body;
    expect(board.competition.id).toBe(id);
    expect(board.items[0]).toMatchObject({ userId: ann.id, rank: 1, score: 6, accuracy: 100, medal: 'gold', club: { id: club.id } });
    const clubBoard = (await ann.get(`/leaderboard/competition-results?clubId=${club.id}`).expect(200)).body;
    expect(clubBoard.items.map((r: Record<string, unknown>) => [r.userId, r.rank, r.overallRank])).toEqual([
      [ann.id, 1, 1],
      [cam.id, 2, 3],
    ]);
    const secondPage = (await ann.get(`/leaderboard/competition-results?clubId=${club.id}&limit=1&cursor=1`).expect(200)).body;
    expect(secondPage.items).toEqual([expect.objectContaining({ userId: cam.id, rank: 2 })]);
    // A club the caller has not joined matches nobody.
    expect((await ben.get(`/leaderboard/competition-results?clubId=${club.id}`).expect(200)).body.items).toEqual([]);

    // competition_result flows into the weekly, all-time and club boards like Contest points.
    const week = getCurrentIsoWeekPeriod(clockNow);
    const rollup = app.get(LeaderboardRollupService);
    await rollup.rollupPeriod(week);
    await rollup.rollupPeriod('all-time');
    for (const period of [week, 'all-time']) {
      const items = (await ann.get(`/leaderboard?period=${period}`).expect(200)).body.items;
      expect(items.map((r: Record<string, unknown>) => [r.userId, r.points])).toEqual([
        [ann.id, 500],
        [ben.id, 300],
        [cam.id, 150],
      ]);
    }
    const clubPoints = (await ann.get(`/leaderboard?period=${week}&clubId=${club.id}`).expect(200)).body.items;
    expect(clubPoints.map((r: Record<string, unknown>) => r.points)).toEqual([500, 150]);

    // A private leaderboard is not listed, and shows a player only their own result.
    await prisma().competition.update({ where: { id }, data: { leaderboardVisible: false } });
    expect((await ben.get('/leaderboard/competitions').expect(200)).body.items).toEqual([]);
    await ben.get(`/leaderboard/competition-results?competitionId=${id}`).expect(404);
    const hidden = (await ben.get(`/competitions/${id}`).expect(200)).body.results;
    expect(hidden).toMatchObject({ items: [], mine: { rank: 2 } });
  });

  it('every fixture void: published with no placings and no points', async () => {
    const editor = await admin();
    const ann = await player();
    await match('v1', hours(30));
    const id = (await editor.post('/admin/competitions', createBody({})).expect(201)).body.id;
    await editor.post(`/admin/competitions/${id}/fixtures`, { matchIds: ['v1'] }).expect(201);
    await editor.post(`/admin/competitions/${id}/open`).expect(200);
    await ann.post(`/competitions/${id}/entries`).expect(201);
    // Abandoned arrives as status 'live' with the provider's own word.
    await prisma().matchData.update({ where: { externalRef: 'v1' }, data: { status: 'live', statusDetail: 'Abandoned' } });
    clockNow = hours(31);
    await expect(scheduler().runOnce()).resolves.toMatchObject({ closed: 1, fixturesVoided: 1, scored: 1 });
    await editor.post(`/admin/competitions/${id}/publish`).expect(200);
    expect(await ledger(id)).toEqual([]);
    expect(await notices('competition_results')).toEqual([ann.id]);
    expect(await notices('competition_placed')).toEqual([]);
  });

  it('commentary: vote, judge, publish, then removal and restore after the lock', async () => {
    const editor = await admin();
    const entrants = [await player(), await player(), await player(), await player()];
    const [ann, ben, cam, dee] = entrants;
    const voters = [await player(), await player(), await player()];
    const suspended = await player();
    const id = (await editor.post('/admin/competitions', createBody({ type: 'commentary' })).expect(201)).body.id;
    await editor.post(`/admin/competitions/${id}/open`).expect(200);

    const posts: string[] = [];
    const entryIds: string[] = [];
    for (const [i, p] of entrants.entries()) {
      clockNow = hours(i + 1);
      const post = await prisma().post.create({ data: { authorId: p.id, contentText: `entry ${i}` } });
      posts.push(post.id);
      entryIds.push((await p.post(`/competitions/${id}/entries`, { postId: post.id }).expect(201)).body.entryId);
    }

    clockNow = hours(24);
    await scheduler().runOnce();
    clockNow = hours(25);
    const vote = (p: typeof ann, i: number) => p.post(`/competitions/${id}/votes`, { entryId: entryIds[i] }).expect(200);
    await vote(voters[0], 0); // ann: 2
    await vote(voters[1], 0);
    await vote(voters[2], 1); // ben: 1, reached before cam
    clockNow = hours(26);
    await vote(ann, 2); // cam: 1
    await vote(suspended, 3); // dee: 0 once the voter stops counting
    await prisma().user.update({ where: { id: suspended.id }, data: { accountStatus: 'suspended' } });

    // Judged at votingClosesAt (closesAt + 72 hours), once.
    clockNow = hours(96 - 1 / 3600);
    await expect(scheduler().runOnce()).resolves.toMatchObject({ judged: 0 });
    clockNow = hours(96);
    await expect(scheduler().runOnce()).resolves.toMatchObject({ judged: 1 });
    await expect(scheduler().runOnce()).resolves.toMatchObject({ judged: 0 });

    const results = async () =>
      (await editor.get(`/admin/competitions/${id}/results`).expect(200)).body.items
        .filter((r: { rank: number | null }) => r.rank !== null)
        .map((r: Record<string, unknown>) => [r.userId, r.rank, r.votes]);
    expect(await results()).toEqual([
      [ann.id, 1, 2],
      [ben.id, 2, 1],
      [cam.id, 3, 1],
    ]);

    await editor.post(`/admin/competitions/${id}/publish`).expect(200);
    expect(await ledger(id)).toEqual([
      [ann.id, 500, 'live'],
      [ben.id, 300, 'live'],
      [cam.id, 150, 'live'],
    ]);
    expect(await notices('competition_placed')).toEqual([ann.id, ben.id, cam.id].sort());

    // A like on the winning post earns baseline points; they go and come back with the post (#495 a).
    await ben.post(`/posts/${posts[0]}/like`).expect((r) => expect(r.status).toBeLessThan(300));
    const baseline = () => prisma().pointsLedgerEntry.count({ where: { postId: posts[0], revokedAt: null } });
    const earned = await baseline();
    expect(earned).toBeGreaterThan(0);

    const report = await prisma().report.create({
      data: { reporterId: dee.id, targetType: 'post', targetId: posts[0], reason: 'spam' },
    });
    const target = { id: report.id, targetType: 'post', targetId: posts[0] };
    await app.get(PrismaService).$transaction((tx) => applyContentRemoval(tx, target, clockNow));
    expect(await baseline()).toBe(0);
    // The winner is gone: both others move up; dee has no vote, so nobody takes third.
    expect(await results()).toEqual([
      [ben.id, 1, 1],
      [cam.id, 2, 1],
    ]);
    expect(await ledger(id)).toEqual([
      [ben.id, 500, 'live'],
      [ann.id, 500, 'revoked'],
      [cam.id, 300, 'live'],
    ]);
    // Neither mover is a first-time winner.
    expect(await notices('competition_placed')).toHaveLength(3);

    await app.get(PrismaService).$transaction((tx) => restoreContentRemoval(tx, target, clockNow));
    expect(await baseline()).toBe(earned);
    expect(await results()).toEqual([
      [ann.id, 1, 2],
      [ben.id, 2, 1],
      [cam.id, 3, 1],
    ]);
    expect(await ledger(id)).toEqual([
      [ann.id, 500, 'live'],
      [ben.id, 300, 'live'],
      [cam.id, 150, 'live'],
    ]);
    expect(await prisma().pointsLedgerEntry.count({ where: { refId: id } })).toBe(3);
    expect(await notices('competition_placed')).toHaveLength(3);
  });

  it('commentary with no votes publishes with no placings and no points', async () => {
    const editor = await admin();
    const ann = await player();
    const id = (await editor.post('/admin/competitions', createBody({ type: 'commentary' })).expect(201)).body.id;
    await editor.post(`/admin/competitions/${id}/open`).expect(200);
    const post = await prisma().post.create({ data: { authorId: ann.id, contentText: 'only' } });
    await ann.post(`/competitions/${id}/entries`, { postId: post.id }).expect(201);
    clockNow = hours(200);
    await expect(scheduler().runOnce()).resolves.toMatchObject({ closed: 1, judged: 1 });
    await editor.post(`/admin/competitions/${id}/publish`).expect(200);
    expect(await ledger(id)).toEqual([]);
    expect((await ann.get('/leaderboard/competition-results').expect(200)).body.items).toEqual([]);
  });

  it('custom mechanism: entered by hand, never scored by the scheduler, then marked ready and published', async () => {
    const editor = await admin();
    const ann = await player();
    const ben = await player();
    const id = (
      await editor
        .post('/admin/competitions', createBody({ type: 'commentary', mechanism: 'custom', customScoringText: 'judged' }))
        .expect(201)
    ).body.id;
    await editor.post(`/admin/competitions/${id}/open`).expect(200);
    const entryIds: string[] = [];
    for (const p of [ann, ben]) {
      const post = await prisma().post.create({ data: { authorId: p.id, contentText: 'x' } });
      entryIds.push((await p.post(`/competitions/${id}/entries`, { postId: post.id }).expect(201)).body.entryId);
    }
    await editor.put(`/admin/competitions/${id}/scores`, { scores: [{ entryId: entryIds[0], score: 5 }] }).expect(409);
    clockNow = hours(200);
    await expect(scheduler().runOnce()).resolves.toMatchObject({ closed: 1, judged: 0, scored: 0 });
    expect(await status(id)).toBe('closed');
    // The entries can be listed before they are scored.
    expect((await editor.get(`/admin/competitions/${id}/results`).expect(200)).body.items).toHaveLength(2);

    await editor.put(`/admin/competitions/${id}/scores`, { scores: [{ entryId: entryIds[1], score: 8 }] }).expect(200);
    expect((await editor.post(`/admin/competitions/${id}/mark-ready`).expect(409)).body.code).toBe(
      'competition_scores_missing',
    );
    await editor.put(`/admin/competitions/${id}/scores`, { scores: [{ entryId: entryIds[0], score: 5 }] }).expect(200);
    await editor.post(`/admin/competitions/${id}/mark-ready`).expect(200);
    await editor.put(`/admin/competitions/${id}/scores`, { scores: [{ entryId: entryIds[0], score: 9 }] }).expect(409);
    await editor.post(`/admin/competitions/${id}/publish`).expect(200);
    expect(await ledger(id)).toEqual([
      [ben.id, 500, 'live'],
      [ann.id, 300, 'live'],
    ]);
  });
});
