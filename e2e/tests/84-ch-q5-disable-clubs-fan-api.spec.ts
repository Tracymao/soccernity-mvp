import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { test, expect } from '@playwright/test';
import { api, db, dobForAge, uniqueEmail, verifiedAccount, type Verified } from '../support/helpers';
import { REPO, USER_PASSWORD } from '../support/stack';
import {
  EVERYWHERE,
  NOWHERE,
  RUN,
  addClub,
  disable,
  enable,
  join,
  member,
  memberCount,
  membershipCount,
  shownIn,
  type Club,
} from '../support/clubs-q5';

// CH-Q5 task 2: what a fan (and a member) sees before a club is disabled, while it is, and after it is enabled.
// The Leaderboard club filter picker is apps/web/src/pages/leaderboard/ClubSearch.tsx, which reads GET /clubs?q= (and
// lists the viewer's represented club under "Your club"). The sign-up and profile pickers are useClubCatalogue.ts,
// which reads GET /clubs and GET /clubs?q=.

test.describe.configure({ mode: 'serial' });

let club: Club;
let adult: Verified;
let minor: Verified;
let outsider: Verified;
let roomId: string;

async function memberView(who: Verified) {
  const profile = await api('GET', `/users/${who.userId}`, { token: who.token });
  const page = await api('GET', `/clubs/${club.id}`, { token: who.token });
  const roster = await api('GET', `/clubs/${club.id}/members?limit=50`, { token: who.token });
  const feed = await api('GET', `/clubs/${club.id}/feed`, { token: who.token });
  const room = await api('GET', `/banter-rooms/${roomId}`, { token: who.token });
  const roomPosts = await api('GET', `/banter-rooms/${roomId}/posts`, { token: who.token });
  const board = await api('GET', `/leaderboard?period=all-time&clubId=${club.id}`, { token: who.token });
  const global = await api('GET', '/leaderboard?period=all-time&limit=50', { token: who.token });
  for (const r of [profile, page, roster, feed, room, roomPosts, board, global]) {
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  }
  return {
    preferred: profile.body.preferredClubPage?.id,
    represented: profile.body.representedClub?.id,
    joined: page.body.joined,
    memberCount: page.body.memberCount,
    roster: (roster.body.items as unknown[]).length,
    feed: (feed.body.items as Array<{ id: string }>).length,
    roomScope: room.body.scopeRef,
    roomPosts: (roomPosts.body.items as unknown[]).length,
    board: board.body.items as unknown[],
    global: global.body.items as unknown[],
  };
}

async function expectRefusedForNewcomer() {
  const joinRes = await join(outsider, club.id);
  expect(joinRes.status, JSON.stringify(joinRes.body)).toBe(404);
  const preferred = await api('PATCH', `/users/${outsider.userId}`, { token: outsider.token, body: { preferredClubId: club.id } });
  expect(preferred.status, JSON.stringify(preferred.body)).toBe(400);
  expect(preferred.body.code).toBe('preferred_club_unknown');
  const represent = await api('PATCH', `/users/${outsider.userId}/represented-club`, {
    token: outsider.token,
    body: { clubId: club.id },
  });
  expect(represent.status).toBe(400);
  const email = uniqueEmail('q5signup');
  const signup = await api('POST', '/auth/register', {
    body: {
      email,
      password: USER_PASSWORD,
      displayName: 'Robin Newcomer',
      dateOfBirth: dobForAge(27).iso,
      countryCode: 'GB',
      clubId: club.id,
    },
  });
  expect(signup.status, JSON.stringify(signup.body)).toBe(404);
  expect(await db().user.findUnique({ where: { email } })).toBeNull();
  expect(await membershipCount(club.id)).toBe(2);
  expect(await memberCount(club.id)).toBe(2);
}

test('set up: a club with an adult and an under-18 member, a Bants room, posts and standings', async () => {
  club = await addClub(`Harbourside Rovers ${RUN}`);
  adult = await member('qfiveadult', club.id, 30);
  minor = await member('qfiveteen', club.id, 16);
  outsider = await verifiedAccount('qfiveout', 28);
  for (const who of [adult, minor]) {
    const represented = await api('PATCH', `/users/${who.userId}/represented-club`, { token: who.token, body: { clubId: club.id } });
    expect(represented.status, JSON.stringify(represented.body)).toBe(200);
    const preferred = await api('PATCH', `/users/${who.userId}`, { token: who.token, body: { preferredClubId: club.id } });
    expect(preferred.status, JSON.stringify(preferred.body)).toBe(200);
  }
  const room = await api('POST', '/banter-rooms', {
    token: adult.token,
    body: { name: `Harbourside chat ${RUN}`, scopeType: 'club', scopeRef: club.id },
  });
  expect(room.status, JSON.stringify(room.body)).toBe(201);
  roomId = room.body.id;
  expect((await api('POST', `/banter-rooms/${roomId}/join`, { token: minor.token })).status).toBe(200);
  expect((await api('POST', `/banter-rooms/${roomId}/posts`, { token: adult.token, body: { contentText: 'Match on Saturday' } })).status).toBe(201);
  expect((await api('POST', '/posts', { token: adult.token, body: { contentText: 'Up the Harbourside', clubPageId: club.id } })).status).toBe(201);
  // Standings are written straight to LeaderboardEntry (as spec 37 does); the pages read them through GET /leaderboard.
  for (const [who, rank] of [
    [adult, 1],
    [minor, 2],
  ] as const) {
    await db().leaderboardEntry.create({
      data: { userId: who.userId, period: 'all-time', clubId: '', rank, quarterPoints: 100 - rank },
    });
  }
});

let adultBefore: Awaited<ReturnType<typeof memberView>>;
let minorBefore: Awaited<ReturnType<typeof memberView>>;

test('before: the club is in every list', async () => {
  expect(await shownIn(outsider.token, club)).toEqual(EVERYWHERE);
  expect(await shownIn(adult.token, club)).toEqual(EVERYWHERE);
  adultBefore = await memberView(adult);
  minorBefore = await memberView(minor);
  expect(adultBefore).toMatchObject({ preferred: club.id, represented: club.id, joined: true, memberCount: 2, roster: 2 });
  expect(adultBefore.board).toHaveLength(2);
  // Decision Log #954 / register Section 495 A: a club's member list is for members. The outsider is refused, a member is not.
  const closed = await api('GET', `/clubs/${club.id}/members?limit=50`, { token: outsider.token });
  expect(closed.status, JSON.stringify(closed.body)).toBe(403);
  expect(closed.body.code).toBe('club_members_only');
});

test('disabled: gone for a newcomer, everywhere it could be picked or browsed, and it cannot be joined or chosen', async () => {
  await disable(club.id);
  expect(await shownIn(outsider.token, club)).toEqual(NOWHERE);
  // Hidden from the pickers and lists for members too.
  expect(await shownIn(adult.token, club)).toEqual(NOWHERE);
  expect(await shownIn(minor.token, club)).toEqual(NOWHERE);
  await expectRefusedForNewcomer();
  // A direct link still works for a non-member, who is shown as not joined.
  const direct = await api('GET', `/clubs/${club.id}`, { token: outsider.token });
  expect(direct.status).toBe(200);
  expect(direct.body.joined).toBe(false);
});

test('disabled: both members keep everything, and can still post in the Bants room', async () => {
  expect(await memberView(adult)).toEqual(adultBefore);
  expect(await memberView(minor)).toEqual(minorBefore);
  for (const who of [adult, minor]) {
    const post = await api('POST', `/banter-rooms/${roomId}/posts`, { token: who.token, body: { contentText: 'Still here' } });
    expect(post.status, JSON.stringify(post.body)).toBe(201);
    const onClub = await api('POST', '/posts', { token: who.token, body: { contentText: 'Still ours', clubPageId: club.id } });
    expect(onClub.status, JSON.stringify(onClub.body)).toBe(201);
    // Sending back the choices the profile already has is not a new pick.
    expect((await api('PATCH', `/users/${who.userId}`, { token: who.token, body: { preferredClubId: club.id } })).status).toBe(200);
    expect((await api('PATCH', `/users/${who.userId}/represented-club`, { token: who.token, body: { clubId: club.id } })).status).toBe(200);
  }
  expect((await memberView(adult)).roomPosts).toBe(adultBefore.roomPosts + 2);
  expect(await memberCount(club.id)).toBe(2);
});

test('enabled again: back in every list and joinable', async () => {
  await enable(club.id);
  expect(await shownIn(outsider.token, club)).toEqual(EVERYWHERE);
  expect(await shownIn(adult.token, club)).toEqual(EVERYWHERE);
  const joinRes = await join(outsider, club.id);
  expect(joinRes.status).toBe(200);
  expect(joinRes.body.memberCount).toBe(3);
  expect((await api('GET', `/clubs/${club.id}/members?limit=50`, { token: outsider.token })).status).toBe(200);
  expect((await api('PATCH', `/users/${outsider.userId}`, { token: outsider.token, body: { preferredClubId: club.id } })).status).toBe(200);
});

test('re-running seed-clubs never re-enables a disabled club', async () => {
  const url = process.env.QA_DATABASE_URL ?? '';
  // Never let the seed reach anything but the harness's own scratch database. (The value is never printed.)
  expect(url.endsWith('/soccernity_qa')).toBe(true);
  const apiDir = path.join(REPO, 'services', 'api');
  const seed = () =>
    execFileSync('node', ['dist/scripts/seed-clubs.js', '--yes'], {
      cwd: apiDir,
      env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
      encoding: 'utf8',
    }).trim();
  seed();
  const firstRow = fs.readFileSync(path.join(apiDir, 'prisma', 'seed-data', 'clubs.csv'), 'utf8').split(/\r?\n/)[1];
  const name = firstRow.split(',')[0];
  const seeded = await db().clubPage.findFirstOrThrow({ where: { name } });
  await disable(seeded.id);
  const before = await db().clubPage.findUniqueOrThrow({ where: { id: seeded.id } });
  const total = await db().clubPage.count();

  const out = seed();
  expect(out).toContain('created 0,');
  const after = await db().clubPage.findUniqueOrThrow({ where: { id: seeded.id } });
  expect(after.disabledAt).toEqual(before.disabledAt);
  expect(after.disabledAt).not.toBeNull();
  expect(await db().clubPage.count()).toBe(total);
  expect(await db().clubPage.count({ where: { name } })).toBe(1);
  await enable(seeded.id);
});
