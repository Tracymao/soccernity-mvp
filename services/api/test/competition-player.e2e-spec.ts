import { INestApplication, ValidationPipe } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { APP_CLOCK } from '../src/clock/clock';
import { DobEncryptionService } from '../src/crypto/dob-encryption.service';
import { AccountDeletionSweepService } from '../src/modules/account-deletion/account-deletion-sweep.service';
import { TokenService } from '../src/modules/auth/token/token.service';
import { CompetitionLifecycleService } from '../src/modules/competition/competition-lifecycle.service';
import { buildDataExportFile } from '../src/modules/data-export/data-export-file.builder';
import { applyContentRemoval, restoreContentRemoval } from '../src/modules/moderation/content-removal.util';
import { PrismaService } from '../src/prisma/prisma.service';
import { seedDob } from './dob-seed';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';
import { hashGuardianToken } from '../src/modules/auth/guardian-consent/consent-token.constants';

// R116 (B-100 / B-052): the player's journey on real Postgres, on a fake clock: enter, predict, lock at
// kickoff, hidden predictions, commentary entry and feed hiding, vote, retract, removal and restore, publish,
// and account anonymisation.

const T0 = new Date('2027-03-01T12:00:00Z');
const hours = (h: number) => new Date(T0.getTime() + h * 3_600_000);

describe('Competition player API (e2e)', () => {
  let app: INestApplication;
  let clockNow = T0;
  const prisma = () => getTestPrismaClient();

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

  async function player(over: Record<string, unknown> = {}) {
    const tag = randomUUID().slice(0, 8);
    const user = await prisma().user.create({
      data: {
        email: `e2e-cp-${tag}@example.com`,
        passwordHash: 'unused',
        displayName: `P ${tag}`,
        username: `cp_${tag}`,
        verificationStatus: 'verified',
        dateOfBirth: seedDob('1990-01-01'),
        ...over,
      },
    });
    const { accessToken } = await app.get(TokenService).issueTokenPair(user.id, user.role);
    const auth = `Bearer ${accessToken.token}`;
    const http = () => request(app.getHttpServer());
    return {
      id: user.id,
      get: (url: string) => http().get(url).set('Authorization', auth),
      post: (url: string, body: object = {}) => http().post(url).set('Authorization', auth).send(body),
      put: (url: string, body: object) => http().put(url).set('Authorization', auth).send(body),
      del: (url: string) => http().delete(url).set('Authorization', auth),
    };
  }

  async function competition(over: Record<string, unknown> = {}) {
    const admin = await prisma().adminUser.create({
      data: { email: `e2e-cp-a-${randomUUID()}@example.com`, passwordHash: 'unused', fullName: 'A', role: 'editor' },
    });
    return prisma().competition.create({
      data: {
        name: 'C',
        type: 'prediction',
        mechanism: 'accuracy',
        entryBrief: 'brief',
        status: 'open',
        opensAt: hours(-1),
        closesAt: hours(48),
        createdByAdminId: admin.id,
        ...over,
      },
    });
  }

  async function fixture(competitionId: string, matchId: string, kickoffTime: Date) {
    await prisma().matchData.create({
      data: { externalRef: matchId, competition: 'League', teams: ['A', 'B'], status: 'scheduled', kickoffTime },
    });
    await prisma().competitionFixture.create({ data: { competitionId, matchExternalRef: matchId } });
  }

  it('predictions: enter to the limit, predict, hidden from others, locked at kickoff and by status', async () => {
    const c = await competition({ maxEntriesPerUser: 2 });
    await fixture(c.id, 'early', hours(2));
    await fixture(c.id, 'later', hours(30));
    await fixture(c.id, 'off', hours(31));
    const base = `/competitions/${c.id}`;
    const alice = await player();
    const bob = await player({ isMinor: true, dateOfBirth: seedDob('2012-01-01') });
    await prisma().guardian.create({
      data: {
        minorUserId: bob.id,
        name: 'G',
        relationship: 'parent',
        email: 'g@example.com',
        consentStatus: 'confirmed',
        consentTokenHash: hashGuardianToken(randomUUID()),
        consentTokenExpiresAt: hours(1000),
      },
    });

    const [first, second] = await Promise.all([alice.post(`${base}/entries`), alice.post(`${base}/entries`)]);
    expect([first.status, second.status]).toEqual([201, 201]);
    const third = await alice.post(`${base}/entries`).expect(409);
    expect(third.body.code).toBe('competition_entry_limit_reached');
    const entryId = first.body.entryId;

    clockNow = hours(1);
    const url = `${base}/entries/${entryId}/predictions`;
    const set = await alice.put(`${url}/early`, { homeGoals: 71, awayGoals: 83 }).expect(200);
    expect(set.body.submittedAt).toBe(hours(1).toISOString());
    clockNow = hours(1.5);
    // The same score again moves nothing; a change moves the entry time.
    await alice.put(`${url}/early`, { homeGoals: 71, awayGoals: 83 }).expect(200);
    expect((await prisma().competitionEntry.findUniqueOrThrow({ where: { id: entryId } })).submittedAt).toEqual(hours(1));
    await alice.put(`${url}/later`, { homeGoals: 97, awayGoals: 89 }).expect(200);
    expect((await prisma().competitionEntry.findUniqueOrThrow({ where: { id: entryId } })).submittedAt).toEqual(hours(1.5));

    // Bob (an under-18 with consent) enters too, and sees nothing of Alice's, on any route.
    const bobEntry = (await bob.post(`${base}/entries`).expect(201)).body.entryId;
    await bob.put(`${base}/entries/${bobEntry}/predictions/early`, { homeGoals: 1, awayGoals: 1 }).expect(200);
    await bob.put(`${url}/early`, { homeGoals: 0, awayGoals: 0 }).expect(404);
    const seen = [
      (await bob.get('/competitions').expect(200)).body,
      (await bob.get(base).expect(200)).body,
      (await bob.get(`${base}/entries`).expect(404)).body,
    ];
    const text = JSON.stringify(seen);
    for (const secret of [entryId, second.body.entryId, alice.id]) expect(text).not.toContain(secret);
    expect(text).not.toMatch(/"(homeGoals|awayGoals)":(71|83|97|89)\b/);
    expect(seen[1].myEntries).toHaveLength(1);
    expect(seen[0].open.items[0]).toMatchObject({ entryCount: 3, myEntryCount: 1 });

    // Kickoff: refused at the exact second, while the later fixture is still open.
    clockNow = hours(2);
    const locked = await alice.put(`${url}/early`, { homeGoals: 3, awayGoals: 3 }).expect(409);
    expect(locked.body.code).toBe('competition_prediction_locked');
    // A postponed match accepts nothing though its kickoff is ahead; a voided fixture accepts nothing.
    await prisma().matchData.update({ where: { externalRef: 'off' }, data: { status: 'postponed' } });
    await alice.put(`${url}/off`, { homeGoals: 1, awayGoals: 0 }).expect(409);
    await prisma().competitionFixture.updateMany({ where: { matchExternalRef: 'later' }, data: { voidedAt: clockNow } });
    expect((await alice.put(`${url}/later`, { homeGoals: 1, awayGoals: 0 }).expect(409)).body.code).toBe(
      'competition_fixture_voided',
    );

    const detail = (await alice.get(base).expect(200)).body;
    expect(detail).toMatchObject({ canEnter: false, cannotEnterReason: 'limit_reached' });
    expect(detail.fixtures.map((f: { locked: boolean }) => f.locked)).toEqual([true, true, true]);

    // The data export holds the caller's own entries and predictions only.
    const file = await buildDataExportFile(
      app.get(PrismaService),
      app.get(DobEncryptionService),
      bob.id,
      clockNow,
    );
    expect(file.competitionEntries).toEqual([
      expect.objectContaining({ id: bobEntry, predictions: [expect.objectContaining({ matchId: 'early', homeGoals: 1 })] }),
    ]);

    // Entries are refused once closed, on status, although closesAt is far ahead.
    await prisma().competition.update({ where: { id: c.id }, data: { status: 'closed' } });
    expect((await bob.post(`${base}/entries`).expect(409)).body.code).toBe('competition_entries_closed');
    await prisma().competition.update({ where: { id: c.id }, data: { status: 'cancelled' } });
    await bob.get(base).expect(404);
  });

  it('commentary: feed hiding, vote, retract, removal and restore, publish, anonymisation', async () => {
    const c = await competition({
      type: 'commentary',
      mechanism: 'community_vote',
      votingClosesAt: hours(120),
    });
    const base = `/competitions/${c.id}`;
    // A private adult profile: the entry is still viewable for voting, as a Contest entry is.
    const ann = await player({ isProfilePublic: false });
    const ben = await player();
    const voter1 = await player();
    const voter2 = await player();
    const post = (authorId: string, contentText: string) => prisma().post.create({ data: { authorId, contentText } });
    const annPost = await post(ann.id, 'ann says');
    const benPost = await post(ben.id, 'ben says');

    // someone else's post is the same 404 as a post that does not exist
    await ben.post(`${base}/entries`, { postId: annPost.id }).expect(404);
    const annEntry = (await ann.post(`${base}/entries`, { postId: annPost.id }).expect(201)).body.entryId;
    clockNow = hours(1);
    const benEntry = (await ben.post(`${base}/entries`, { postId: benPost.id }).expect(201)).body.entryId;

    const inFeed = async () =>
      (await ann.get('/posts/feed').expect(200)).body.items.some((p: { id: string }) => p.id === annPost.id);
    expect(await inFeed()).toBe(false);

    expect((await voter1.post(`${base}/votes`, { entryId: annEntry }).expect(409)).body.code).toBe(
      'competition_voting_not_open',
    );
    const lifecycle = app.get(CompetitionLifecycleService);
    await lifecycle.close(c.id, clockNow);
    clockNow = hours(50);
    expect(await inFeed()).toBe(false);

    expect((await voter1.post(`${base}/votes`, { entryId: annEntry }).expect(200)).body).toEqual({
      competitionId: c.id,
      entryId: annEntry,
      voted: true,
      callerVote: annEntry,
    });
    await voter1.post(`${base}/votes`, { entryId: annEntry }).expect(200);
    expect((await voter1.post(`${base}/votes`, { entryId: benEntry }).expect(409)).body.code).toBe(
      'competition_already_voted',
    );
    await voter1.del(`${base}/votes/${annEntry}`).expect(200);
    await voter1.post(`${base}/votes`, { entryId: annEntry }).expect(200);
    await voter2.post(`${base}/votes`, { entryId: annEntry }).expect(200);
    await ann.post(`${base}/votes`, { entryId: annEntry }).expect(200); // own entry
    expect(await prisma().competitionVote.count()).toBe(3);

    const list = (await voter1.get(`${base}/entries`).expect(200)).body;
    expect(list.items.map((i: { entryId: string }) => i.entryId)).toEqual([annEntry, benEntry]);
    expect(list.items.map((i: { votedByCaller: boolean }) => i.votedByCaller)).toEqual([true, false]);
    expect(JSON.stringify(list)).not.toContain('voteCount');
    const paged = (await voter1.get(`${base}/entries?limit=1`).expect(200)).body;
    const next = (await voter1.get(`${base}/entries?limit=1&cursor=${paged.nextCursor}`).expect(200)).body;
    expect([paged.items[0].entryId, next.items[0].entryId, next.nextCursor]).toEqual([annEntry, benEntry, null]);
    expect((await voter1.get('/competitions').expect(200)).body.voting.items.map((i: { id: string }) => i.id)).toEqual([c.id]);

    // A moderator removes Ann's post: votes freed, the slot kept, the entry gone from the list.
    const report = await prisma().report.create({
      data: { reporterId: ben.id, targetType: 'post', targetId: annPost.id, reason: 'x' },
    });
    const ref = { id: report.id, targetType: 'post', targetId: annPost.id };
    clockNow = hours(51);
    await prisma().$transaction((tx) => applyContentRemoval(tx, ref, clockNow));
    expect(await prisma().competitionVote.count()).toBe(0);
    expect((await voter1.get(base).expect(200)).body).toMatchObject({ entryCount: 1, callerVote: null });
    expect((await voter1.get(`${base}/entries`).expect(200)).body.items).toHaveLength(1);
    expect((await voter1.post(`${base}/votes`, { entryId: annEntry }).expect(409)).body.code).toBe(
      'competition_entry_not_votable',
    );
    expect((await ann.get(base).expect(200)).body.myEntries[0]).toMatchObject({ removed: true });
    // voter2 uses the freed slot; voter1 and Ann do not.
    await voter2.post(`${base}/votes`, { entryId: benEntry }).expect(200);

    clockNow = hours(52);
    await prisma().$transaction((tx) => restoreContentRemoval(tx, ref, clockNow));
    const after = await prisma().competitionVote.findMany();
    expect(after.filter((v) => v.entryId === annEntry).map((v) => v.voterId).sort()).toEqual([voter1.id, ann.id].sort());
    expect(after.find((v) => v.voterId === voter2.id)?.entryId).toBe(benEntry);

    // Voting ends at votingClosesAt: nothing can be cast or removed.
    clockNow = hours(120);
    expect((await voter1.del(`${base}/votes/${annEntry}`).expect(409)).body.code).toBe('competition_voting_closed');

    // Publish (the service R117 will call), with ranks as R117 would write them.
    await prisma().competitionEntry.update({ where: { id: annEntry }, data: { rank: 1 } });
    await prisma().competitionEntry.update({ where: { id: benEntry }, data: { rank: 2 } });
    await lifecycle.markJudged(c.id, clockNow);
    expect(await inFeed()).toBe(false);
    await lifecycle.publish(c.id, clockNow);
    expect(await inFeed()).toBe(true);
    expect((await voter1.get('/competitions').expect(200)).body.past.items).toHaveLength(1);

    // Ann's account is anonymised: her entry, the votes on it and her own votes go; Ben keeps rank 2.
    await app.get(AccountDeletionSweepService).anonymizeUser(ann.id, false, clockNow);
    expect(await prisma().competitionEntry.count({ where: { userId: ann.id } })).toBe(0);
    expect(await prisma().competitionVote.count({ where: { OR: [{ voterId: ann.id }, { entryId: annEntry }] } })).toBe(0);
    expect(await prisma().competitionVoteEvent.count({ where: { voterId: ann.id } })).toBe(0);
    expect(await prisma().post.count({ where: { id: annPost.id } })).toBe(1);
    const published = (await voter1.get(`${base}/entries`).expect(200)).body;
    expect(published.items.map((i: { entryId: string; rank: number }) => [i.entryId, i.rank])).toEqual([[benEntry, 2]]);
    expect((await voter1.get(base).expect(200)).body).toMatchObject({ entryCount: 1, callerVote: null });
    // Voter2's vote on Ben's entry is untouched.
    expect(await prisma().competitionVote.count({ where: { voterId: voter2.id } })).toBe(1);
  });
});
