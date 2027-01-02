import { INestApplication, ServiceUnavailableException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { withStatementTimeout } from '../src/db/statement-timeout';
import { TokenService } from '../src/modules/auth/token/token.service';
import { encodeSearchPostCursor } from '../src/modules/search/cursor.util';
import { GuardianContactGate } from '../src/modules/users/guardian-contact-gate.service';
import { MinorsSeenGate } from '../src/modules/users/minors-seen-gate.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RedisService } from '../src/redis/redis.service';
import { sealCursor } from '../src/signed-cursor/signed-cursor';
import { hashGuardianToken } from '../src/modules/auth/guardian-consent/consent-token.constants';
import { seedDob } from './dob-seed';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';

// W2-D against real Postgres and real Redis: what a caller with no sign-in sees in search and trending, wildcard text,
// signed cursors and their page limit, the per-address limit, the statement time limit, and the two brakes on showing
// another person's guardian contact.

const rand = () => Math.random().toString(36).slice(2, 10);
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('W2-D: search limits, adults-only results for signed-out callers, guardian contact brakes', () => {
  let app: INestApplication;
  let redis: RedisService;
  const http = () => app.getHttpServer();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    redis = app.get(RedisService);
  });

  beforeEach(async () => {
    await resetDatabase();
    for (const pattern of ['anon-ip-limit:*', 'guardian-contact:*']) {
      const keys = await redis.keys(pattern);
      if (keys.length > 0) await redis.del(...keys);
    }
  });

  afterAll(async () => {
    await app.close();
    await disconnectTestPrismaClient();
  });

  interface Seed {
    label?: string;
    username?: string | null;
    isMinor?: boolean;
    consentStatus?: 'pending' | 'confirmed';
    verified?: boolean;
    createdAt?: Date;
  }

  async function seedUser(o: Seed = {}) {
    const prisma = getTestPrismaClient();
    const suffix = `${Date.now()}-${rand()}`;
    const user = await prisma.user.create({
      data: {
        email: `e2e-w2d-${o.label ?? 'u'}-${suffix}@example.com`,
        passwordHash: 'unused-in-this-spec',
        displayName: `Real Name ${o.label ?? 'u'}`,
        username: o.username === undefined ? `u_${rand()}` : o.username,
        dateOfBirth: seedDob(o.isMinor ? '2012-03-03' : '1994-05-05'),
        isMinor: o.isMinor ?? false,
        verificationStatus: o.verified === false ? 'unverified' : 'verified',
        ...(o.createdAt ? { createdAt: o.createdAt } : {}),
      },
    });
    if (o.isMinor) {
      await prisma.guardian.create({
        data: {
          minorUserId: user.id,
          name: 'Guardian Person',
          email: `guardian-${suffix}@example.com`,
          relationship: 'Parent',
          consentTokenHash: hashGuardianToken(`consent-${suffix}`),
          consentTokenExpiresAt: new Date(Date.now() + 48 * 3600 * 1000),
          consentStatus: o.consentStatus ?? 'confirmed',
        },
      });
    }
    const { accessToken } = await app.get(TokenService).issueTokenPair(user.id, user.role);
    return { id: user.id, username: user.username as string, auth: bearer(accessToken.token) };
  }

  const seedPost = (authorId: string, contentText: string, createdAt?: Date) =>
    getTestPrismaClient().post.create({ data: { authorId, contentText, ...(createdAt ? { createdAt } : {}) } });

  describe('a caller with no sign-in sees adults only', () => {
    // Founder decision 2026-12-24: an adult never finds an under-18 in people search.
    it('users: a confirmed minor is found by an under-18 caller, and not by an adult or a signed-out one', async () => {
      const adult = await seedUser({ label: 'adult', username: 'zq_adult' });
      const minor = await seedUser({ label: 'minor', username: 'zq_minor', isMinor: true, consentStatus: 'confirmed' });
      const viewer = await seedUser({ label: 'viewer' });

      const signedOut = await request(http()).get('/search').query({ q: 'zq_', scope: 'users' }).expect(200);
      expect(signedOut.body.items.map((i: { id: string }) => i.id)).toEqual([adult.id]);

      const asAdult = await request(http()).get('/search').query({ q: 'zq_', scope: 'users' }).set(viewer.auth).expect(200);
      expect(asAdult.body.items.map((i: { id: string }) => i.id)).toEqual([adult.id]);

      const child = await seedUser({ label: 'child', isMinor: true, consentStatus: 'confirmed' });
      const asChild = await request(http()).get('/search').query({ q: 'zq_', scope: 'users' }).set(child.auth).expect(200);
      expect(asChild.body.items.map((i: { id: string }) => i.id).sort()).toEqual([adult.id, minor.id].sort());
    });

    it('posts: a confirmed minor\'s post is found by a signed-in caller and not by a signed-out one', async () => {
      const adult = await seedUser({ label: 'adult' });
      const minor = await seedUser({ label: 'minor', isMinor: true, consentStatus: 'confirmed' });
      const viewer = await seedUser({ label: 'viewer' });
      const adultPost = await seedPost(adult.id, 'zqpost from an adult');
      const minorPost = await seedPost(minor.id, 'zqpost from a minor');

      const signedOut = await request(http()).get('/search').query({ q: 'zqpost', scope: 'posts' }).expect(200);
      expect(signedOut.body.items.map((i: { id: string }) => i.id)).toEqual([adultPost.id]);

      const signedIn = await request(http()).get('/search').query({ q: 'zqpost', scope: 'posts' }).set(viewer.auth).expect(200);
      expect(signedIn.body.items.map((i: { id: string }) => i.id).sort()).toEqual([adultPost.id, minorPost.id].sort());
    });

    it('the combined search applies the same rule to both lists', async () => {
      const adult = await seedUser({ label: 'adult', username: 'zc_adult' });
      const minor = await seedUser({ label: 'minor', username: 'zc_minor', isMinor: true, consentStatus: 'confirmed' });
      await seedPost(adult.id, 'zc_ adult post');
      await seedPost(minor.id, 'zc_ minor post');

      const res = await request(http()).get('/search').query({ q: 'zc_' }).expect(200);
      expect(res.body.users.items.map((i: { id: string }) => i.id)).toEqual([adult.id]);
      expect(res.body.posts.items).toHaveLength(1);
      expect(JSON.stringify(res.body)).not.toContain(minor.id);
    });

    it('trending: a signed-out caller\'s counts leave out minors\' posts; a signed-in caller\'s do not', async () => {
      const prisma = getTestPrismaClient();
      const adult = await seedUser({ label: 'adult' });
      const minor = await seedUser({ label: 'minor', isMinor: true, consentStatus: 'confirmed' });
      const viewer = await seedUser({ label: 'viewer' });
      const tag = await prisma.hashtag.create({ data: { tag: 'zqtrend', postCount: 2 } });
      for (const authorId of [adult.id, minor.id]) {
        const post = await seedPost(authorId, '#zqtrend');
        await prisma.postHashtag.create({ data: { postId: post.id, hashtagId: tag.id, createdAt: new Date() } });
      }

      const signedOut = await request(http()).get('/trending').expect(200);
      expect(signedOut.body.items).toEqual([expect.objectContaining({ tag: 'zqtrend', postCount: 1 })]);
      const signedIn = await request(http()).get('/trending').set(viewer.auth).expect(200);
      expect(signedIn.body.items).toEqual([expect.objectContaining({ tag: 'zqtrend', postCount: 2 })]);
    });
  });

  describe('wildcard characters are plain text', () => {
    it('% in a post search matches only a literal percent sign', async () => {
      const author = await seedUser({ label: 'author' });
      const withPercent = await seedPost(author.id, 'it was 100% sure');
      await seedPost(author.id, 'it was 1000 sure');

      const res = await request(http()).get('/search').query({ q: '0% s', scope: 'posts' }).expect(200);
      expect(res.body.items.map((i: { id: string }) => i.id)).toEqual([withPercent.id]);

      const only = await request(http()).get('/search').query({ q: '%%', scope: 'posts' }).expect(200);
      expect(only.body.items).toEqual([]);
    });

    it('_ in a user search matches only a literal underscore', async () => {
      const withUnderscore = await seedUser({ label: 'a', username: 'wq_one' });
      await seedUser({ label: 'b', username: 'wqxone' });

      const res = await request(http()).get('/search').query({ q: 'wq_one', scope: 'users' }).expect(200);
      expect(res.body.items.map((i: { id: string }) => i.id)).toEqual([withUnderscore.id]);

      const bare = await request(http()).get('/search').query({ q: 'q_', scope: 'users' }).expect(200);
      expect(bare.body.items.map((i: { id: string }) => i.id)).toEqual([withUnderscore.id]);
    });

    it('a one-character query such as % or _ is still refused as too short', async () => {
      await request(http()).get('/search').query({ q: '%' }).expect(400);
      await request(http()).get('/search').query({ q: '_' }).expect(400);
    });
  });

  describe('signed cursors', () => {
    it('a page cursor can be followed, an edited one is a 400, and one made for another list is a 400', async () => {
      const author = await seedUser({ label: 'author' });
      for (let i = 0; i < 3; i += 1) await seedPost(author.id, `zcur post ${i}`, new Date(Date.now() - i * 60_000));

      const first = await request(http()).get('/search').query({ q: 'zcur', scope: 'posts', limit: 1 }).expect(200);
      expect(first.body.items).toHaveLength(1);
      expect(first.body.nextCursor).toMatch(/^s1\.1\./);
      const second = await request(http()).get('/search').query({ q: 'zcur', scope: 'posts', limit: 1, cursor: first.body.nextCursor }).expect(200);
      expect(second.body.items).toHaveLength(1);
      expect(second.body.nextCursor).toMatch(/^s1\.2\./);

      const parts = (first.body.nextCursor as string).split('.');
      await request(http()).get('/search').query({ q: 'zcur', scope: 'posts', cursor: [parts[0], '0', parts[2], parts[3]].join('.') }).expect(400);
      await request(http()).get('/search').query({ q: 'zcur', scope: 'clubs', cursor: first.body.nextCursor }).expect(400);
      await request(http()).get('/search').query({ q: 'zcur', scope: 'posts', cursor: 'not-a-cursor!' }).expect(400);
    });

    it('a signed-out reader gets an empty last page after 20 pages; a signed-in reader goes on', async () => {
      const author = await seedUser({ label: 'author' });
      const viewer = await seedUser({ label: 'viewer' });
      await seedPost(author.id, 'zdeep post', new Date(Date.now() - 3_600_000));
      const inner = encodeSearchPostCursor({ createdAt: new Date(), id: 'ffffffff-ffff-ffff-ffff-ffffffffffff' });
      const after20 = sealCursor(inner, 'search:posts', 20) as string;

      const out = await request(http()).get('/search').query({ q: 'zdeep', scope: 'posts', cursor: after20 }).expect(200);
      expect(out.body).toEqual({ items: [], nextCursor: null });
      const inn = await request(http()).get('/search').query({ q: 'zdeep', scope: 'posts', cursor: after20 }).set(viewer.auth).expect(200);
      expect(inn.body.items).toHaveLength(1);
      const after100 = sealCursor(inner, 'search:posts', 100) as string;
      const stop = await request(http()).get('/search').query({ q: 'zdeep', scope: 'posts', cursor: after100 }).set(viewer.auth).expect(200);
      expect(stop.body).toEqual({ items: [], nextCursor: null });
    });

    it('followers: the list cursor is signed and the same rules apply', async () => {
      const target = await seedUser({ label: 'target' });
      const viewer = await seedUser({ label: 'viewer' });
      for (let i = 0; i < 3; i += 1) {
        const f = await seedUser({ label: `f${i}` });
        await getTestPrismaClient().follow.create({ data: { followerId: f.id, followeeId: target.id } });
      }
      const first = await request(http()).get(`/users/${target.id}/followers`).query({ limit: 2 }).set(viewer.auth).expect(200);
      expect(first.body.items).toHaveLength(2);
      expect(first.body.nextCursor).toMatch(/^s1\.1\./);
      const second = await request(http()).get(`/users/${target.id}/followers`).query({ limit: 2, cursor: first.body.nextCursor }).set(viewer.auth).expect(200);
      expect(second.body.items).toHaveLength(1);
      await request(http()).get(`/users/${target.id}/followers`).query({ cursor: `${first.body.nextCursor}x` }).set(viewer.auth).expect(400);
      // the same cursor cannot be used on the other list
      await request(http()).get(`/users/${target.id}/following`).query({ cursor: first.body.nextCursor }).set(viewer.auth).expect(400);
    });
  });

  describe('per-address limit for signed-out searches', () => {
    it('the 21st search in a minute is a 429 with Retry-After; a signed-in caller is never counted', async () => {
      const viewer = await seedUser({ label: 'viewer' });
      for (let i = 0; i < 20; i += 1) await request(http()).get('/search').query({ q: `abc${i}`, scope: 'users' }).expect(200);
      const blocked = await request(http()).get('/search').query({ q: 'abc99', scope: 'users' });
      expect(blocked.status).toBe(429);
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
      for (let i = 0; i < 25; i += 1) await request(http()).get('/search').query({ q: `abc${i}`, scope: 'users' }).set(viewer.auth).expect(200);
    });
  });

  describe('the time limit', () => {
    it('stops a slow statement and answers a plain 503, against a real Postgres', async () => {
      const prisma = app.get(PrismaService);
      const err = await withStatementTimeout(prisma, 'e2e', (tx) => tx.$queryRaw`SELECT pg_sleep(3)`, 200).catch((e) => e);
      expect(err).toBeInstanceOf(ServiceUnavailableException);
    });

    it('does not leave the limit on the connection for the next user', async () => {
      const prisma = app.get(PrismaService);
      await withStatementTimeout(prisma, 'e2e', (tx) => tx.$queryRaw`SELECT 1`, 200);
      const rows = await prisma.$queryRaw<{ statement_timeout: string }[]>`SHOW statement_timeout`;
      expect(rows[0].statement_timeout).not.toBe('200ms');
    });
  });

  describe('guardian contact on GET /users/:id/public-profile', () => {
    const profile = (id: string, auth: Record<string, string>) => request(http()).get(`/users/${id}/public-profile`).set(auth);
    const oldAccount = () => new Date(Date.now() - 400 * 86_400_000);
    // Asked, not yet approved: an approved follow is not counted towards the daily limit.
    const ask = (requesterId: string, targetId: string) => getTestPrismaClient().followRequest.create({ data: { requesterId, targetId } });

    // Decision Log #1063 (founder, 2027-01-01).
    it('a stranger is shown no contact and uses up no daily allowance; asking to follow shows it', async () => {
      const minor = await seedUser({ label: 'minor', isMinor: true, consentStatus: 'confirmed' });
      const viewer = await seedUser({ label: 'viewer', createdAt: oldAccount() });
      expect((await profile(minor.id, viewer.auth).expect(200)).body.guardianContact).toBeNull();
      expect(await redis.zcard(`guardian-contact:viewed:${viewer.id}`)).toBe(0);

      await request(http()).post(`/users/${minor.id}/follow`).set(viewer.auth).expect((r) => expect(r.status).toBeLessThan(300));
      const asked = await profile(minor.id, viewer.auth).expect(200);
      expect(asked.body).toMatchObject({ followRequested: true, viewerFollows: false });
      expect(asked.body.guardianContact).toEqual({ label: 'Guardian contact', email: expect.any(String) });
    });

    it('a verified viewer with a complete profile is shown the contact; the rest of the body is the same when it is withheld', async () => {
      const minor = await seedUser({ label: 'minor', isMinor: true, consentStatus: 'confirmed' });
      const good = await seedUser({ label: 'good', createdAt: oldAccount() });
      const unverified = await seedUser({ label: 'unverified', verified: false, createdAt: oldAccount() });
      const noName = await seedUser({ label: 'noname', username: null, createdAt: oldAccount() });

      for (const v of [good, unverified, noName]) await ask(v.id, minor.id);

      const shown = await profile(minor.id, good.auth).expect(200);
      expect(shown.body.guardianContact).toEqual({ label: 'Guardian contact', email: expect.stringContaining('@example.com') });

      for (const viewer of [unverified, noName]) {
        const hidden = await profile(minor.id, viewer.auth).expect(200);
        expect(hidden.body.guardianContact).toBeNull();
        expect({ ...hidden.body, guardianContact: shown.body.guardianContact }).toEqual(shown.body);
      }
    });

    it('a minor sees their own guardian contact', async () => {
      const minor = await seedUser({ label: 'minor', isMinor: true, consentStatus: 'confirmed' });
      const res = await profile(minor.id, minor.auth).expect(200);
      expect(res.body.guardianContact).toEqual({ label: 'Guardian contact', email: expect.any(String) });
    });

    it('the same minor shown again does not count twice', async () => {
      const minor = await seedUser({ label: 'minor', isMinor: true, consentStatus: 'confirmed' });
      const viewer = await seedUser({ label: 'viewer', createdAt: oldAccount() });
      await ask(viewer.id, minor.id);
      await profile(minor.id, viewer.auth).expect(200);
      await profile(minor.id, viewer.auth).expect(200);
      expect(await redis.zcard(`guardian-contact:viewed:${viewer.id}`)).toBe(1);
    });

    it('an account under 28 days old stops at 50 different minors; the 51st is withheld and a repeat of an earlier one is still shown', async () => {
      const gate = app.get(GuardianContactGate);
      const viewerRow = await seedUser({ label: 'new-viewer' });
      const viewer = await getTestPrismaClient().user.findUniqueOrThrow({ where: { id: viewerRow.id } });
      for (let i = 0; i < 50; i += 1) expect(await gate.mayShow(viewer, `minor-${i}`)).toBe(true);
      expect(await gate.mayShow(viewer, 'minor-50')).toBe(false);
      expect(await gate.mayShow(viewer, 'minor-3')).toBe(true);
      expect(await redis.zcard(`guardian-contact:viewed:${viewer.id}`)).toBe(50);
      // the first refusal of the day is marked once
      expect(await redis.exists(`guardian-contact:ceiling-reported:${viewer.id}:${new Date().toISOString().slice(0, 10)}`)).toBe(1);
    });

    it('an older account stops at 200', async () => {
      const gate = app.get(GuardianContactGate);
      const viewerRow = await seedUser({ label: 'old-viewer', createdAt: oldAccount() });
      const viewer = await getTestPrismaClient().user.findUniqueOrThrow({ where: { id: viewerRow.id } });
      for (let i = 0; i < 200; i += 1) expect(await gate.mayShow(viewer, `minor-${i}`)).toBe(true);
      expect(await gate.mayShow(viewer, 'minor-200')).toBe(false);
    });

    it('at the ceiling the real route withholds a new minor\'s contact and still answers 200 with the same body', async () => {
      const gate = app.get(GuardianContactGate);
      const minor = await seedUser({ label: 'minor', isMinor: true, consentStatus: 'confirmed' });
      const viewerRow = await seedUser({ label: 'viewer' });
      await ask(viewerRow.id, minor.id);
      const viewer = await getTestPrismaClient().user.findUniqueOrThrow({ where: { id: viewerRow.id } });
      for (let i = 0; i < 50; i += 1) await gate.mayShow(viewer, `other-${i}`);
      const res = await profile(minor.id, viewerRow.auth).expect(200);
      expect(res.body.guardianContact).toBeNull();
      expect(res.body.id).toBe(minor.id);
    });
  });

  // One daily count of how many DIFFERENT under-18 people an adult account is shown through member lists, people search
  // and other people's follower and following lists, shared with the guardian contact above.
  describe('daily limit on different under-18 people shown to an adult', () => {
    const profile = (id: string, auth: Record<string, string>) => request(http()).get(`/users/${id}/public-profile`).set(auth);
    const ids = (body: { items: Array<{ id: string }> }) => body.items.map((i) => i.id).sort();

    // Puts `n` made-up under-18 ids into a new account's count, so the next different one is the (n+1)th.
    async function fillCount(viewerId: string, n: number) {
      const allowed = await app.get(MinorsSeenGate).allowedAmong(
        { id: viewerId, createdAt: new Date(), isMinor: false },
        Array.from({ length: n }, (_, i) => `filler-${i}`),
      );
      expect(allowed.size).toBe(n);
    }

    async function seedClub(memberIds: string[]) {
      const club = await getTestPrismaClient().clubPage.create({ data: { name: `Limit FC ${rand()}`, memberCount: memberIds.length } });
      await getTestPrismaClient().clubPage.update({ where: { id: club.id }, data: { members: { connect: memberIds.map((id) => ({ id })) } } });
      return club;
    }

    // Founder decision 2026-12-24: people search shows an adult no under-18, so it neither uses nor depends on the count.
    it('people search: an adult gets every adult and no child, below or at the limit, and nothing is counted', async () => {
      const adult = await seedUser({ label: 'adult', username: 'lim_adult' });
      const kid = await seedUser({ label: 'kid', username: 'lim_kid', isMinor: true });
      const viewer = await seedUser({ label: 'viewer' });

      const res = await request(http()).get('/search').query({ q: 'lim_', scope: 'users' }).set(viewer.auth).expect(200);
      expect(ids(res.body)).toEqual([adult.id]);
      expect(JSON.stringify(res.body)).not.toContain(kid.id);
      expect(await redis.zcard(`guardian-contact:viewed:${viewer.id}`)).toBe(0);

      await fillCount(viewer.id, 50);
      const atLimit = await request(http()).get('/search').query({ q: 'lim_', scope: 'users' }).set(viewer.auth).expect(200);
      expect(ids(atLimit.body)).toEqual([adult.id]);
    });

    it('the combined search: no child in an adult\'s people results, and a child\'s post is still found', async () => {
      const kid = await seedUser({ label: 'kid', username: 'cmb_kid', isMinor: true });
      const viewer = await seedUser({ label: 'viewer' });
      const post = await seedPost(kid.id, 'cmb post by the child');
      const res = await request(http()).get('/search').query({ q: 'cmb' }).set(viewer.auth).expect(200);
      expect(res.body.users.items).toEqual([]);
      expect(res.body.posts.items.map((i: { id: string }) => i.id)).toEqual([post.id]);
    });

    it('a child the viewer already follows is shown at the limit and does not use up the count', async () => {
      const followed = await seedUser({ label: 'followed', username: 'fol_kid_a', isMinor: true });
      const other = await seedUser({ label: 'other', username: 'fol_kid_b', isMinor: true });
      const viewer = await seedUser({ label: 'viewer', username: 'fol_viewer' });
      await getTestPrismaClient().follow.create({ data: { followerId: viewer.id, followeeId: followed.id } });
      const club = await seedClub([followed.id, other.id, viewer.id]);
      await fillCount(viewer.id, 50);

      const res = await request(http()).get(`/clubs/${club.id}/members`).set(viewer.auth).expect(200);
      expect(ids(res.body)).toEqual([followed.id, viewer.id].sort());
      expect(await redis.zcard(`guardian-contact:viewed:${viewer.id}`)).toBe(50);
      expect(JSON.stringify(res.body)).not.toContain(other.id);
    });

    it('a child viewer is never limited', async () => {
      const kidA = await seedUser({ label: 'a', username: 'chl_kid_a', isMinor: true });
      const kidB = await seedUser({ label: 'b', username: 'chl_kid_b', isMinor: true });
      const viewer = await seedUser({ label: 'viewer', isMinor: true });
      await fillCount(viewer.id, 50);
      const res = await request(http()).get('/search').query({ q: 'chl_kid', scope: 'users' }).set(viewer.auth).expect(200);
      expect(ids(res.body)).toEqual([kidA.id, kidB.id].sort());
    });

    it('the club roster: a member at the limit still sees every adult and only the children already counted', async () => {
      const adult = await seedUser({ label: 'adult', username: 'clb_adult' });
      const kidA = await seedUser({ label: 'a', username: 'clb_kid_a', isMinor: true });
      const kidB = await seedUser({ label: 'b', username: 'clb_kid_b', isMinor: true });
      const viewer = await seedUser({ label: 'viewer', username: 'clb_viewer' });
      const club = await seedClub([adult.id, kidA.id, kidB.id, viewer.id]);
      await fillCount(viewer.id, 49);

      const res = await request(http()).get(`/clubs/${club.id}/members`).set(viewer.auth).expect(200);
      expect(ids(res.body)).toEqual([adult.id, kidA.id, viewer.id].sort());
      expect((await getTestPrismaClient().clubPage.findUniqueOrThrow({ where: { id: club.id } })).memberCount).toBe(4); // unchanged
    });

    it('the community group roster: the same', async () => {
      const prisma = getTestPrismaClient();
      const adult = await seedUser({ label: 'adult', username: 'grp_adult' });
      const kidA = await seedUser({ label: 'a', username: 'grp_kid_a', isMinor: true });
      const kidB = await seedUser({ label: 'b', username: 'grp_kid_b', isMinor: true });
      const viewer = await seedUser({ label: 'viewer', username: 'grp_viewer' });
      const group = await prisma.communityGroup.create({
        data: { name: `Limit Group ${rand()}`, nameNormalized: `limit group ${rand()}`, city: 'Lagos', createdById: viewer.id, memberCount: 4 },
      });
      for (const u of [adult, kidA, kidB, viewer]) await prisma.communityGroupMember.create({ data: { userId: u.id, communityGroupId: group.id } });
      await fillCount(viewer.id, 49);

      const res = await request(http()).get(`/community-groups/${group.id}/members`).set(viewer.auth).expect(200);
      expect(ids(res.body)).toEqual([adult.id, kidA.id, viewer.id].sort());
    });

    it("someone else's followers and following lists are limited; the viewer's own lists are not", async () => {
      const prisma = getTestPrismaClient();
      const target = await seedUser({ label: 'target', username: 'tgt_person' });
      const adult = await seedUser({ label: 'adult', username: 'tgt_adult' });
      const kidA = await seedUser({ label: 'a', username: 'tgt_kid_a', isMinor: true });
      const kidB = await seedUser({ label: 'b', username: 'tgt_kid_b', isMinor: true });
      const viewer = await seedUser({ label: 'viewer', username: 'tgt_viewer' });
      for (const u of [adult, kidA, kidB]) {
        await prisma.follow.create({ data: { followerId: u.id, followeeId: target.id } }); // they follow the target
        await prisma.follow.create({ data: { followerId: target.id, followeeId: u.id } }); // the target follows them
        await prisma.follow.create({ data: { followerId: u.id, followeeId: viewer.id } }); // they follow the viewer
      }
      await fillCount(viewer.id, 49);

      // kidA is the 50th different child; kidB is over. The order within a page does not decide who is counted
      // first here, so assert the counts: all adults, exactly one child.
      const followers = await request(http()).get(`/users/${target.id}/followers`).set(viewer.auth).expect(200);
      expect(followers.body.items).toHaveLength(2);
      expect(followers.body.items.map((i: { id: string }) => i.id)).toContain(adult.id);
      const following = await request(http()).get(`/users/${target.id}/following`).set(viewer.auth).expect(200);
      expect(following.body.items).toHaveLength(2); // adult + the same one child (already counted)
      expect(ids(following.body)).toEqual(ids(followers.body));

      // the viewer's OWN followers list shows everyone, whatever the count
      const own = await request(http()).get(`/users/${viewer.id}/followers`).set(viewer.auth).expect(200);
      expect(ids(own.body)).toEqual([adult.id, kidA.id, kidB.id].sort());
    });

    it('is one count with the guardian contact: children seen in a list use up the contacts, and the other way round', async () => {
      const kidA = await seedUser({ label: 'a', username: 'shr_kid_a', isMinor: true });
      const kidB = await seedUser({ label: 'b', username: 'shr_kid_b', isMinor: true });
      const kidC = await seedUser({ label: 'c', username: 'shr_kid_c', isMinor: true });
      const viewer = await seedUser({ label: 'viewer', username: 'shr_viewer' });
      // the contact is shown only once the viewer has asked to follow (Decision Log #1063)
      for (const kid of [kidA, kidB, kidC]) await getTestPrismaClient().followRequest.create({ data: { requesterId: viewer.id, targetId: kid.id } });
      const firstTwo = await seedClub([kidA.id, kidB.id, viewer.id]);
      const all = await seedClub([kidA.id, kidB.id, kidC.id, viewer.id]);
      await fillCount(viewer.id, 48);

      // a contact uses the 49th place ...
      expect((await profile(kidA.id, viewer.auth).expect(200)).body.guardianContact).not.toBeNull();
      // ... a list takes the 50th (alphabetical: kid_a already counted, kid_b new) ...
      const res = await request(http()).get(`/clubs/${firstTwo.id}/members`).set(viewer.auth).expect(200);
      expect(ids(res.body)).toEqual([kidA.id, kidB.id, viewer.id].sort());
      // ... so a third child's contact is now withheld, with the same body otherwise, and the third is left out of lists
      expect((await profile(kidC.id, viewer.auth).expect(200)).body.guardianContact).toBeNull();
      expect((await profile(kidB.id, viewer.auth).expect(200)).body.guardianContact).not.toBeNull(); // already counted
      const later = await request(http()).get(`/clubs/${all.id}/members`).set(viewer.auth).expect(200);
      expect(ids(later.body)).toEqual([kidA.id, kidB.id, viewer.id].sort());
    });
  });
});
