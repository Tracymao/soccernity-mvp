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
import { ContestLifecycleService } from '../src/modules/contest/contest-lifecycle.service';
import { SportsDataClient } from '../src/sports-data/sports-data-client';
import { DirectUploadStorageService } from '../src/storage/direct-upload-storage.service';
import { seedDob } from './dob-seed';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';
import { seedContestVideoPost } from './support/contest-entry-post';
import { hashGuardianToken } from '../src/modules/auth/guardian-consent/consent-token.constants';

// R120 (B-100 / B-052): the list's sections and topThree, own posts, the entry list's media fields, a
// minor's club, the region filter, a pickless Prediction entry, one post in one of Contest or Competition,
// and the pick lock's refresh, on real Postgres and Redis over HTTP, on a fake clock. Only the sports
// provider and the object store are faked.

const T0 = new Date('2027-03-01T12:00:00Z'); // a Monday, week 1 of March's Contest
const hours = (h: number) => new Date(T0.getTime() + h * 3_600_000);

describe('Competition follow-ups (e2e)', () => {
  let app: INestApplication;
  let clockNow = T0;
  const prisma = () => getTestPrismaClient();
  const scheduler = () => app.get(CompetitionSchedulerService);
  const http = () => request(app.getHttpServer());
  // What the faked provider answers for a match; a ref not listed here fails.
  const provider = new Map<string, { date: Date; description: string }>();
  const sportsClient = {
    getMatchById: jest.fn(async (ref: string) => {
      const m = provider.get(ref);
      if (!m) throw new Error('provider down');
      return {
        id: ref,
        date: m.date.toISOString(),
        homeTeam: { id: 1, name: 'A' },
        awayTeam: { id: 2, name: 'B' },
        state: { description: m.description },
      };
    }),
    getMatches: jest.fn(async () => ({ items: [] })),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CLOCK)
      .useValue({ now: () => new Date(clockNow) })
      .overrideProvider(SportsDataClient)
      .useValue(sportsClient)
      .overrideProvider(DirectUploadStorageService)
      .useValue({ createDownloadUrl: async (key: string) => `https://signed.test/${key}` })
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
    provider.clear();
    sportsClient.getMatchById.mockClear();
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
      del: (url: string) => http().delete(url).set('Authorization', auth),
    };
  }

  async function player(over: Record<string, unknown> = {}) {
    const tag = randomUUID().slice(0, 8);
    const user = await prisma().user.create({
      data: {
        email: `e2e-cf-${tag}@example.com`,
        passwordHash: 'unused',
        displayName: `P ${tag}`,
        username: `cf_${tag}`,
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
      data: { email: `e2e-cf-a-${randomUUID()}@example.com`, passwordHash: 'unused', fullName: 'A', role },
    });
    const { accessToken } = await app.get(AdminTokenService).issueTokenPair(row.id, row.role);
    return { id: row.id, ...client(accessToken.token) };
  }

  const match = async (kickoffTime: Date) => {
    const externalRef = `cf-${randomUUID()}`;
    await prisma().matchData.create({
      data: { externalRef, competition: 'League', teams: ['A', 'B'], status: 'scheduled', kickoffTime },
    });
    return externalRef;
  };

  async function openCompetition(editor: Awaited<ReturnType<typeof admin>>, over: object, matchIds: string[] = []) {
    const body = {
      name: 'Weekend',
      type: 'prediction',
      entryBrief: 'brief',
      opensAt: hours(0).toISOString(),
      closesAt: hours(24).toISOString(),
      ...over,
    };
    const id = (await editor.post('/admin/competitions', body).expect(201)).body.id as string;
    if (matchIds.length) await editor.post(`/admin/competitions/${id}/fixtures`, { matchIds }).expect(201);
    await editor.post(`/admin/competitions/${id}/open`).expect(200);
    return id;
  }

  const newPost = async (authorId: string, text = 'a post') =>
    (await prisma().post.create({ data: { authorId, contentText: text } })).id;

  async function attachPendingVideo(userId: string, postId: string) {
    const url = `https://cdn.test/${randomUUID()}.mp4`;
    await prisma().post.update({ where: { id: postId }, data: { mediaUrls: [url] } });
    return prisma().postMedia.create({
      data: {
        uploaderId: userId,
        kind: 'video',
        declaredContentType: 'video/mp4',
        declaredSize: 10,
        uploadState: 'ready',
        status: 'pending',
        privateKey: `private/${randomUUID()}`,
        publicUrl: url,
        postId,
      },
    });
  }

  it('prediction: closed section, a pickless entry does not place, topThree, minors’ club and region', async () => {
    const editor = await admin();
    const club = await prisma().clubPage.create({ data: { name: `Club ${randomUUID()}` } });
    const minor = await player({
      isMinor: true,
      dateOfBirth: seedDob('2012-01-01'),
      representedClubId: club.id,
      profileCountry: 'NG',
    });
    await prisma().guardian.create({
      data: {
        minorUserId: minor.id,
        name: 'G',
        relationship: 'parent',
        email: 'g@example.com',
        consentStatus: 'confirmed',
        consentTokenHash: hashGuardianToken(randomUUID()),
        consentTokenExpiresAt: hours(1000),
      },
    });
    const european = await player({ profileCountry: 'DE' });
    const pickless = await player();
    const m1 = await match(hours(30));
    const id = await openCompetition(editor, {}, [m1]);

    const enter = async (p: typeof european) => (await p.post(`/competitions/${id}/entries`).expect(201)).body.entryId;
    const minorEntry = await enter(minor);
    const europeanEntry = await enter(european);
    const picklessEntry = await enter(pickless);
    await minor.put(`/competitions/${id}/entries/${minorEntry}/predictions/${m1}`, { homeGoals: 2, awayGoals: 0 }).expect(200);
    await european.put(`/competitions/${id}/entries/${europeanEntry}/predictions/${m1}`, { homeGoals: 0, awayGoals: 1 }).expect(200);

    // Closed, no voting: in "closed" and in no other section.
    clockNow = hours(24);
    await scheduler().runOnce();
    const listed = (await minor.get('/competitions').expect(200)).body;
    expect(Object.keys(listed)).toEqual(['open', 'voting', 'closed', 'past']);
    expect(listed.closed.items.map((c: { id: string }) => c.id)).toEqual([id]);
    expect([listed.open.items, listed.voting.items, listed.past.items]).toEqual([[], [], []]);
    expect(listed.closed.items[0]).toMatchObject({ entryBrief: 'brief', maxEntriesPerUser: 1, topThree: [], entryCount: 3, myEntryCount: 1 });

    await prisma().matchData.update({
      where: { externalRef: m1 },
      data: { status: 'finished', statusDetail: 'Finished', homeScore: 2, awayScore: 0 },
    });
    clockNow = hours(33);
    await scheduler().runOnce();

    const preview = (await editor.get(`/admin/competitions/${id}/results`).expect(200)).body.items;
    expect(
      preview.map((r: Record<string, unknown>) => [r.entryId, r.rank, r.eligibleToPlace, r.cannotPlaceReason]),
    ).toEqual([
      [minorEntry, 1, true, null],
      [europeanEntry, 2, true, null],
      [picklessEntry, null, false, 'no_picks'],
    ]);
    await editor.post(`/admin/competitions/${id}/publish`).expect(200);
    expect(await prisma().pointsLedgerEntry.count({ where: { refId: id, userId: pickless.id } })).toBe(0);

    const past = (await european.get('/competitions?section=past').expect(200)).body.past.items[0];
    expect(past.topThree.map((t: { rank: number; medal: string }) => [t.rank, t.medal])).toEqual([
      [1, 'gold'],
      [2, 'silver'],
    ]);

    const detail = (await european.get(`/competitions/${id}`).expect(200)).body;
    expect(detail.results.items[0]).toMatchObject({ userId: minor.id, club: { id: club.id, name: club.name } });

    const board = (query: string) => european.get(`/leaderboard/competition-results?competitionId=${id}${query}`);
    const africa = (await board('&region=Africa').expect(200)).body.items;
    expect(africa.map((r: { userId: string; rank: number }) => [r.userId, r.rank])).toEqual([[minor.id, 1]]);
    const europe = (await board('&region=Europe').expect(200)).body.items;
    expect(europe.map((r: { userId: string; rank: number }) => [r.userId, r.rank])).toEqual([[european.id, 2]]);
    await board('&region=Atlantis').expect(400);
  });

  it('commentary: own posts, entry fields, no double entry either way, and the entry’s file stays', async () => {
    const owner = await admin('superadmin');
    clockNow = new Date('2027-02-20T12:00:00Z');
    await owner
      .post('/admin/contest/cycles', {
        month: '2027-03',
        title: '2027-03 Challenge',
        description: 'Show us your best skill.',
        weeks: [
          { weekNumber: 1, task: 'Juggling', viewWatchLimitSeconds: 10 },
          { weekNumber: 2, task: 'Dribbling', viewWatchLimitSeconds: 20 },
          { weekNumber: 3, task: 'Finishing', viewWatchLimitSeconds: 30 },
        ],
        finalTask: 'Your best goal',
        minimumTally: 5,
      })
      .expect(201);
    clockNow = T0;
    await app.get(ContestLifecycleService).runOnce(new Date(T0));

    const editor = await admin();
    const ann = await player({ mediaSensitive: true });
    const ben = await player();
    const id = await openCompetition(editor, { type: 'commentary', maxEntriesPerUser: 3 });

    const video = await newPost(ann.id, 'with video');
    await prisma().post.update({ where: { id: video }, data: { createdAt: new Date(T0) } }); // CH-H51: inside the week's entry window
    const media = await attachPendingVideo(ann.id, video);
    const forContest = await seedContestVideoPost(prisma(), ann.id, new Date(T0), 'for the contest'); // CH-H51: entries are videos
    const plain = await newPost(ann.id, 'plain');
    await newPost(ben.id, 'not hers');

    await ann.post(`/competitions/${id}/entries`, { postId: video }).expect(201);

    // Competition first, then Contest (before Ann has a Contest entry, which would be refused first).
    const toContest = await ann.post('/contest/entries', { postId: video }).expect(409);
    expect(toContest.body.code).toBe('contest_post_in_competition');
    await ann.post('/contest/entries', { postId: forContest }).expect(201);
    // Contest first, then Competition.
    const toCompetition = await ann.post(`/competitions/${id}/entries`, { postId: forContest }).expect(409);
    expect(toCompetition.body.code).toBe('competition_post_not_eligible');

    const own = (await ann.get('/competitions/my-posts').expect(200)).body;
    const byId = new Map(own.items.map((i: { postId: string }) => [i.postId, i]));
    expect([...byId.keys()].sort()).toEqual([video, plain].sort());
    expect(byId.get(video)).toMatchObject({
      contentText: 'with video',
      mediaState: 'checking',
      inCompetition: true,
      mediaKinds: ['video'],
      mediaSensitive: true,
      media: [{ id: media.id, kind: 'video', viewUrl: `https://signed.test/${media.privateKey}` }],
    });
    expect(byId.get(plain)).toMatchObject({ mediaState: 'ready', inCompetition: false, mediaSensitive: false, media: [] });
    const first = (await ann.get('/competitions/my-posts?limit=1').expect(200)).body;
    const second = (await ann.get(`/competitions/my-posts?limit=1&cursor=${first.nextCursor}`).expect(200)).body;
    expect([first.items[0].postId, second.items[0].postId].sort()).toEqual([video, plain].sort());

    const mine = (await ann.get(`/competitions/${id}/entries`).expect(200)).body.items[0];
    expect(mine).toMatchObject({
      mediaKinds: ['video'],
      mediaSensitive: true,
      media: [{ id: media.id, kind: 'video', viewUrl: `https://signed.test/${media.privateKey}` }],
      post: { id: video, contentText: 'with video', likeCount: 0, commentCount: 0 },
      votedByCaller: false,
      rank: null,
    });
    expect(mine.post).not.toHaveProperty('media');
    // Still being checked: nobody else sees the entry at all.
    expect((await ben.get(`/competitions/${id}/entries`).expect(200)).body.items).toEqual([]);

    const refused = await ann.del(`/media/uploads/${media.id}`).expect(409);
    expect(refused.body.code).toBe('media_in_competition_entry');
    expect(await prisma().postMedia.count({ where: { id: media.id } })).toBe(1);
  });

  it('the pick lock re-reads a near match, keeps the stored row when the provider fails, and refreshes on a timer', async () => {
    const editor = await admin();
    const ann = await player();
    const broughtForward = await match(hours(2));
    const providerDown = await match(hours(2));
    const postponedAndBack = await match(hours(20));
    const id = await openCompetition(editor, {}, [broughtForward, providerDown, postponedAndBack]);
    const entry = (await ann.post(`/competitions/${id}/entries`).expect(201)).body.entryId;
    const pick = (ref: string) => ann.put(`/competitions/${id}/entries/${entry}/predictions/${ref}`, { homeGoals: 1, awayGoals: 1 });

    provider.set(broughtForward, { date: hours(-0.25), description: 'Not started' });
    expect((await pick(broughtForward).expect(409)).body.code).toBe('competition_prediction_locked');
    await pick(providerDown).expect(200);
    // More than 3 hours away: stored row only.
    await pick(postponedAndBack).expect(200);
    expect(sportsClient.getMatchById.mock.calls.map((c) => c[0]).sort()).toEqual([broughtForward, providerDown].sort());

    // The 15-minute job. A new date from the provider replaces the stored one; the pick survives it.
    provider.set(postponedAndBack, { date: hours(70), description: 'Not started' });
    await scheduler().refreshUpcomingFixtures();
    const row = await prisma().matchData.findUniqueOrThrow({ where: { externalRef: postponedAndBack } });
    expect(row.kickoffTime).toEqual(hours(70));
    expect(await prisma().competitionPrediction.count({ where: { entryId: entry } })).toBe(2);
    clockNow = hours(23);
    await ann.put(`/competitions/${id}/entries/${entry}/predictions/${postponedAndBack}`, { homeGoals: 3, awayGoals: 0 }).expect(200);
  });

  it('cancelling marks the "is open" notice read', async () => {
    const editor = await admin();
    const ann = await player();
    const id = await openCompetition(editor, { type: 'commentary' });
    await scheduler().runOnce();
    const notice = () => prisma().notification.findFirstOrThrow({ where: { userId: ann.id, type: 'competition_opens' } });
    expect((await notice()).read).toBe(false);
    await editor.post(`/admin/competitions/${id}/cancel`).expect(200);
    expect((await notice()).read).toBe(true);
    await ann.get(`/competitions/${id}`).expect(404);
  });
});
