import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { hashGuardianToken } from '../src/modules/auth/guardian-consent/consent-token.constants';
import { TokenService } from '../src/modules/auth/token/token.service';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';
import { seedDob } from './dob-seed';

// Real Postgres and Redis: follow requests for accounts under 18, and the follow pacing (the Lua script runs here).
describe('Follow requests and follow pacing e2e', () => {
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

  interface Person {
    userId: string;
    accessToken: string;
  }

  async function createUser(
    label: string,
    over: { isMinor?: boolean; consent?: boolean; createdAt?: Date } = {},
  ): Promise<Person> {
    const prisma = getTestPrismaClient();
    const user = await prisma.user.create({
      data: {
        email: `e2e-fr-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        passwordHash: 'unused-in-this-e2e-spec-file',
        displayName: `Real Name ${label}`,
        username: `fr_${label}_${Math.random().toString(36).slice(2, 8)}`,
        verificationStatus: 'verified',
        dateOfBirth: seedDob(over.isMinor ? '2012-05-05' : '1994-05-05'),
        isMinor: over.isMinor ?? false,
        accountStatus: 'active',
        ...(over.createdAt ? { createdAt: over.createdAt } : {}),
      },
    });
    if (over.isMinor && over.consent !== false) {
      await prisma.guardian.create({
        data: {
          minorUserId: user.id,
          name: 'Guardian Person',
          email: `guardian-${label}-${Math.random().toString(36).slice(2, 8)}@example.com`,
          relationship: 'Parent',
          consentTokenHash: hashGuardianToken(`consent-${label}-${Math.random()}`),
          consentTokenExpiresAt: new Date(Date.now() + 48 * 3600 * 1000),
          consentStatus: 'confirmed',
        },
      });
    }
    const { accessToken } = await app.get(TokenService).issueTokenPair(user.id, user.role);
    return { userId: user.id, accessToken: accessToken.token };
  }

  const follow = (who: Person, targetId: string) =>
    request(app.getHttpServer()).post(`/users/${targetId}/follow`).set('Authorization', `Bearer ${who.accessToken}`);
  const get = (who: Person, path: string) =>
    request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${who.accessToken}`);
  const post = (who: Person, path: string) =>
    request(app.getHttpServer()).post(path).set('Authorization', `Bearer ${who.accessToken}`);

  describe('an adult following an account under 18', () => {
    it('becomes a request: no follow, one notification for the minor, nothing in lists or counts', async () => {
      const adult = await createUser('adult');
      const minor = await createUser('minor', { isMinor: true });

      const res = await follow(adult, minor.userId).expect(200);
      expect(res.body).toEqual({ following: false, requested: true });

      const prisma = getTestPrismaClient();
      expect(await prisma.follow.count()).toBe(0);
      expect(await prisma.followRequest.findMany()).toEqual([
        expect.objectContaining({ requesterId: adult.userId, targetId: minor.userId, status: 'pending' }),
      ]);
      const notes = await prisma.notification.findMany({ where: { userId: minor.userId } });
      expect(notes).toEqual([expect.objectContaining({ type: 'follow_request', payloadRefId: adult.userId })]);

      // pressing again: the same answer, still one request and one notification
      expect((await follow(adult, minor.userId).expect(200)).body).toEqual({ following: false, requested: true });
      expect(await prisma.followRequest.count()).toBe(1);
      expect(await prisma.notification.count({ where: { userId: minor.userId } })).toBe(1);

      const followers = await get(adult, `/users/${minor.userId}/followers`).expect(200);
      expect(followers.body.items).toEqual([]);
      const profile = await get(adult, `/users/${minor.userId}/public-profile`).expect(200);
      expect(profile.body).toMatchObject({ isFollowing: false, followRequested: true });
    });

    it('the minor sees the request, approves it, and the adult becomes a follower and is told', async () => {
      const adult = await createUser('adult');
      const minor = await createUser('minor', { isMinor: true });
      await follow(adult, minor.userId).expect(200);

      const list = await get(minor, '/users/me/follow-requests').expect(200);
      expect(list.body.items).toHaveLength(1);
      expect(list.body.items[0].requester).toMatchObject({ id: adult.userId });
      const requestId = list.body.items[0].id;

      expect((await post(minor, `/users/me/follow-requests/${requestId}/approve`).expect(200)).body).toEqual({
        id: requestId,
        status: 'approved',
      });

      const prisma = getTestPrismaClient();
      expect(await prisma.follow.count({ where: { followerId: adult.userId, followeeId: minor.userId } })).toBe(1);
      expect(
        await prisma.notification.count({ where: { userId: adult.userId, type: 'follow_request_approved', payloadRefId: minor.userId } }),
      ).toBe(1);
      expect((await get(minor, '/users/me/follow-requests').expect(200)).body.items).toEqual([]);
      const followers = await get(minor, `/users/${minor.userId}/followers`).expect(200);
      expect(followers.body.items.map((i: { id: string }) => i.id)).toEqual([adult.userId]);
      // approving a request cannot be done twice
      await post(minor, `/users/me/follow-requests/${requestId}/approve`).expect(404);
      // the adult now follows directly, and pressing Follow again changes nothing
      expect((await follow(adult, minor.userId).expect(200)).body).toEqual({ following: true });
    });

    it('a declined request tells the adult nothing and cannot be repeated for 30 days', async () => {
      const adult = await createUser('adult');
      const minor = await createUser('minor', { isMinor: true });
      await follow(adult, minor.userId).expect(200);
      const requestId = (await get(minor, '/users/me/follow-requests').expect(200)).body.items[0].id;

      await post(minor, `/users/me/follow-requests/${requestId}/decline`).expect(200);

      const prisma = getTestPrismaClient();
      expect(await prisma.follow.count()).toBe(0);
      expect(await prisma.notification.count({ where: { userId: adult.userId } })).toBe(0);
      expect((await follow(adult, minor.userId).expect(200)).body).toEqual({ following: false, requested: true });
      expect((await prisma.followRequest.findFirstOrThrow()).status).toBe('declined');
      expect((await get(adult, `/users/${minor.userId}/public-profile`).expect(200)).body.followRequested).toBe(true);

      // 31 days later the adult can ask again
      await prisma.followRequest.updateMany({ data: { decidedAt: new Date(Date.now() - 31 * 24 * 3600 * 1000) } });
      expect((await follow(adult, minor.userId).expect(200)).body).toEqual({ following: false, requested: true });
      expect((await prisma.followRequest.findFirstOrThrow()).status).toBe('pending');
    });

    it('someone else cannot see or act on the request: the same 404', async () => {
      const adult = await createUser('adult');
      const minor = await createUser('minor', { isMinor: true });
      const other = await createUser('other', { isMinor: true });
      await follow(adult, minor.userId).expect(200);
      const requestId = (await get(minor, '/users/me/follow-requests').expect(200)).body.items[0].id;

      await post(other, `/users/me/follow-requests/${requestId}/approve`).expect(404);
      await post(other, `/users/me/follow-requests/${requestId}/decline`).expect(404);
      await post(adult, `/users/me/follow-requests/${requestId}/approve`).expect(404);
      await post(minor, '/users/me/follow-requests/not-a-real-id/approve').expect(404);
      expect((await get(other, '/users/me/follow-requests').expect(200)).body.items).toEqual([]);
      expect(await getTestPrismaClient().follow.count()).toBe(0);
    });

    it('unfollow cancels a waiting request; blocking deletes it in either direction', async () => {
      const prisma = getTestPrismaClient();
      const adult = await createUser('adult');
      const minor = await createUser('minor', { isMinor: true });
      await follow(adult, minor.userId).expect(200);
      await request(app.getHttpServer())
        .delete(`/users/${minor.userId}/follow`)
        .set('Authorization', `Bearer ${adult.accessToken}`)
        .expect(200);
      expect(await prisma.followRequest.count()).toBe(0);

      await follow(adult, minor.userId).expect(200);
      expect(await prisma.followRequest.count()).toBe(1);
      await post(minor, `/users/${adult.userId}/block`).send({}).expect(200);
      expect(await prisma.followRequest.count()).toBe(0);
    });

    it('a minor whose guardian has not confirmed is the same 404 as a missing user', async () => {
      const adult = await createUser('adult');
      const restricted = await createUser('restricted', { isMinor: true, consent: false });
      const missing = await follow(adult, '00000000-0000-4000-8000-000000000000').expect(404);
      const pending = await follow(adult, restricted.userId).expect(404);
      expect(pending.body).toEqual(missing.body);
      expect(await getTestPrismaClient().followRequest.count()).toBe(0);
    });

    it('minors following minors and anyone following an adult stay direct follows', async () => {
      const minorA = await createUser('minora', { isMinor: true });
      const minorB = await createUser('minorb', { isMinor: true });
      const adultA = await createUser('adulta');
      const adultB = await createUser('adultb');
      expect((await follow(minorA, minorB.userId).expect(200)).body).toEqual({ following: true });
      expect((await follow(minorA, adultA.userId).expect(200)).body).toEqual({ following: true });
      expect((await follow(adultA, adultB.userId).expect(200)).body).toEqual({ following: true });
      expect(await getTestPrismaClient().followRequest.count()).toBe(0);
    });
  });

  describe('pacing (real Redis)', () => {
    it('a new account is stopped after 10 follows in an hour with a plain 429 and Retry-After, whoever the target is', async () => {
      const newcomer = await createUser('newcomer', { createdAt: new Date(Date.now() - 3600 * 1000) });
      const targets: Person[] = [];
      for (let i = 0; i < 11; i += 1) targets.push(await createUser(`t${i}`));
      const minor = await createUser('minor', { isMinor: true });
      const restricted = await createUser('restricted', { isMinor: true, consent: false });

      for (let i = 0; i < 9; i += 1) await follow(newcomer, targets[i].userId).expect(200);
      // the tenth is a request to a minor: it counts the same as a direct follow
      expect((await follow(newcomer, minor.userId).expect(200)).body).toEqual({ following: false, requested: true });

      const adultAnswer = await follow(newcomer, targets[10].userId).expect(429);
      expect(adultAnswer.body).toEqual({ statusCode: 429, message: "You're following people too quickly. Please wait a little and try again." });
      expect(Number(adultAnswer.headers['retry-after'])).toBeGreaterThan(0);
      // exactly the same answer for a missing user, a restricted-pending minor and a minor
      for (const id of ['00000000-0000-4000-8000-000000000000', restricted.userId, minor.userId]) {
        const res = await follow(newcomer, id).expect(429);
        expect(res.body).toEqual(adultAnswer.body);
        expect(res.headers['retry-after']).toBeDefined();
      }
      const prisma = getTestPrismaClient();
      expect(await prisma.follow.count({ where: { followerId: newcomer.userId } })).toBe(9);
    });

    it('pressing Follow on someone already followed or requested does not count; approving does not count for anybody', async () => {
      const newcomer = await createUser('newcomer', { createdAt: new Date(Date.now() - 3600 * 1000) });
      const minor = await createUser('minor', { isMinor: true });
      const friend = await createUser('friend');
      await follow(newcomer, friend.userId).expect(200);
      await follow(newcomer, minor.userId).expect(200);
      // 30 repeat presses: none counted (the limit is 10 an hour; only 2 slots are used)
      for (let i = 0; i < 15; i += 1) {
        await follow(newcomer, friend.userId).expect(200);
        await follow(newcomer, minor.userId).expect(200);
      }
      // the minor approves: not counted against the adult
      const requestId = (await get(minor, '/users/me/follow-requests').expect(200)).body.items[0].id;
      await post(minor, `/users/me/follow-requests/${requestId}/approve`).expect(200);
      // still 8 slots left
      for (let i = 0; i < 8; i += 1) {
        const other = await createUser(`o${i}`);
        await follow(newcomer, other.userId).expect(200);
      }
      const last = await createUser('last');
      await follow(newcomer, last.userId).expect(429);
    });

    it('unfollow then follow again counts again', async () => {
      const newcomer = await createUser('newcomer', { createdAt: new Date(Date.now() - 3600 * 1000) });
      const friend = await createUser('friend');
      for (let i = 0; i < 10; i += 1) {
        await follow(newcomer, friend.userId).expect(200);
        await request(app.getHttpServer())
          .delete(`/users/${friend.userId}/follow`)
          .set('Authorization', `Bearer ${newcomer.accessToken}`)
          .expect(200);
      }
      await follow(newcomer, friend.userId).expect(429);
    });
  });
});
