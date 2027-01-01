import * as fs from 'fs';
import * as path from 'path';
import { expect } from '@playwright/test';
import {
  adminToken,
  api,
  createQaAdmin,
  db,
  linkPath,
  registerUnverifiedViaApi,
  registerViaApi,
  userByEmail,
  verifiedAccount,
  waitForEmail,
  type Account,
  type Verified,
} from './helpers';
import { createContestCycle } from './contest-clock';
import { addClub } from './clubs-q5';
import { minorAwaitingGuardian, newFixture, newTeam } from './q3-grassroots';
import {
  consentEmail,
  createTournament,
  playerOnEntry,
  qn,
  scheduledMatch,
  teamInTournament,
} from './q2-tournaments';
import { requestResetLink } from './q4-account';
import { seedMatch } from './q5-community';
import { ADMIN_CREDENTIALS, RUN_DIR } from './stack';

// Pre-launch FX22 (specs 98-c and 98-d): one set of synthetic data that gives every web route something real to show.
// Built once and kept in .run/dark-world.json, so that a restarted worker (Playwright starts a new one after a failed
// test) does not build it again.

export interface WebWorld {
  me: Verified;
  friend: Verified;
  teen: Verified;
  player: Verified;
  pendingMinor: Account;
  unverified: Account;
  fresh: Account;
  postId: string;
  roomId: string;
  conversationId: string;
  groupId: string;
  teamId: string;
  fixtureId: string;
  clubId: string;
  articleId: string;
  matchRef: string;
  prediction: { id: string; entryId: string };
  creativeOpenId: string;
  votingId: string;
  pastCycleId: string;
  tournament: {
    id: string;
    areaId: string;
    matchId: string;
    entryId: string;
    playerId: string;
    openId: string;
  };
  links: {
    reset: string;
    verify: string;
    guardianConfirm: string;
    guardianTeam: string;
    guardianTournament: string;
  };
}

const CACHE = path.join(RUN_DIR, 'dark-world.json');
const HOUR = 3_600_000;
const from = (ms: number) => new Date(Date.now() + ms);

async function ok<T = any>(res: Promise<{ status: number; body: any }>): Promise<T> {
  const r = await res;
  expect(r.status < 300, `${r.status} ${JSON.stringify(r.body)}`).toBe(true);
  return r.body as T;
}

async function post(who: Verified, contentText: string): Promise<string> {
  return (await ok(api('POST', '/posts', { token: who.token, body: { contentText } }))).id;
}

async function competition(
  editorId: string,
  data: Record<string, unknown> & { name: string },
  matches: string[] = [],
): Promise<string> {
  const row = await db().competition.create({
    data: {
      type: 'prediction',
      mechanism: 'accuracy',
      entryBrief: 'Call the scores.',
      status: 'open',
      opensAt: from(-HOUR),
      closesAt: from(48 * HOUR),
      maxEntriesPerUser: 2,
      leaderboardVisible: true,
      openedAt: from(-HOUR),
      createdByAdminId: editorId,
      fixtures: matches.length ? { create: matches.map((m) => ({ matchExternalRef: m })) } : undefined,
      ...data,
    } as never,
  });
  return row.id;
}

/** A finished contest month in the far past, with weekly winners and monthly places. */
async function pastContest(winners: Verified[]): Promise<string> {
  const monthKey = `1952-0${1 + Math.floor(Math.random() * 8)}`;
  const existing = await db().contestCycle.findUnique({ where: { monthKey } });
  if (existing) return existing.id;
  const startsAt = new Date(`${monthKey}-01T00:00:00Z`);
  const endsAt = new Date(startsAt.getTime() + 28 * 86_400_000);
  const cycle = await db().contestCycle.create({
    data: {
      title: 'Skills month',
      status: 'completed',
      monthKey,
      startsAt,
      endsAt,
      finalOpenedAt: startsAt,
      crownedAt: endsAt,
      minimumTally: 1,
    },
  });
  for (let week = 1; week <= 4; week += 1) {
    const opensAt = new Date(startsAt.getTime() + (week - 1) * 7 * 86_400_000);
    const closesAt = new Date(opensAt.getTime() + 6 * 86_400_000);
    const round = await db().contestRound.create({
      data: { cycleId: cycle.id, weekNumber: week, status: 'judged', task: `Week ${week}`, opensAt, closesAt, judgedAt: closesAt },
    });
    if (week > 3) continue;
    for (let position = 1; position <= winners.length; position += 1) {
      const who = winners[position - 1];
      const row = await db().post.create({ data: { authorId: who.userId, contentText: `Week ${week} skill` } });
      const entry = await db().contestEntry.create({
        data: { cycleId: cycle.id, roundId: round.id, postId: row.id, userId: who.userId, submittedAt: opensAt },
      });
      await db().contestRoundWinner.create({ data: { roundId: round.id, entryId: entry.id, userId: who.userId, position } });
    }
  }
  for (let position = 1; position <= winners.length; position += 1) {
    await db().contestStanding.create({ data: { cycleId: cycle.id, userId: winners[position - 1].userId, position } });
  }
  return cycle.id;
}

async function currentContest(): Promise<void> {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit' }).format(new Date());
  const monthKey = parts.slice(0, 7);
  if (!(await db().contestCycle.findUnique({ where: { monthKey } }))) await createContestCycle(db(), monthKey, 'active');
}

async function build(): Promise<WebWorld> {
  const me = await verifiedAccount('dkme', 30);
  const friend = await verifiedAccount('dkfriend', 28);
  const other = await verifiedAccount('dkother', 26);
  const teen = await verifiedAccount('dkteen', 16);
  const pendingMinor = await registerViaApi({ age: 15, label: 'dkpending' });
  const unverified = await registerUnverifiedViaApi({ age: 30, label: 'dkunverified' });
  // The signed-out sweep follows a real verify link, which confirms its account, so it has one of its own.
  const toVerify = await registerUnverifiedViaApi({ age: 30, label: 'dkverifylink' });
  const fresh = await registerViaApi({ age: 30, label: 'dkfresh' });
  const editor = await createQaAdmin('editor', 'Quinn Editor');
  const superToken = await adminToken(ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password);

  // Posts, a comment, follows (which also makes notifications), a block and a follow request.
  const postId = await post(me, 'A good session on the training pitch today.');
  const friendPost = await post(friend, 'Looking forward to the weekend fixtures.');
  await ok(api('POST', `/posts/${postId}/comments`, { token: friend.token, body: { contentText: 'Great work, keep going.' } }));
  await ok(api('POST', `/posts/${friendPost}/comments`, { token: me.token, body: { contentText: 'Same here.' } }));
  await ok(api('POST', `/users/${me.userId}/follow`, { token: friend.token }));
  await ok(api('POST', `/users/${friend.userId}/follow`, { token: me.token }));
  await ok(api('POST', `/users/${teen.userId}/follow`, { token: me.token }));
  await ok(api('POST', `/users/${other.userId}/block`, { token: me.token }));

  // Banter, a conversation, a group.
  const room = await ok(api('POST', '/banter-rooms', { token: me.token, body: { name: qn('Matchday talk'), scopeType: 'topic' } }));
  await ok(api('POST', `/banter-rooms/${room.id}/join`, { token: friend.token }));
  await ok(api('POST', `/banter-rooms/${room.id}/posts`, { token: friend.token, body: { contentText: 'Who is playing on Saturday?' } }));
  await ok(api('POST', `/banter-rooms/${room.id}/posts`, { token: me.token, body: { contentText: 'We are, kick off is at ten.' } }));
  // Topics on another room, so that "Add topic" in the first room has some to pick from.
  const tagged = await ok(api('POST', '/banter-rooms', { token: friend.token, body: { name: qn('Derby talk'), scopeType: 'topic' } }));
  await ok(api('POST', `/banter-rooms/${tagged.id}/topics`, { token: friend.token, body: { names: [qn('derby day'), qn('five a side')] } }));
  const conversation = await ok(api('POST', '/conversations', { token: me.token, body: { recipientId: friend.userId } }));
  await ok(api('POST', `/conversations/${conversation.id}/messages`, { token: me.token, body: { contentText: 'Are you coming to training?' } }));
  await ok(api('POST', `/conversations/${conversation.id}/messages`, { token: friend.token, body: { contentText: 'Yes, see you there.' } }));
  const group = await ok(api('POST', '/community-groups', { token: me.token, body: { name: qn('Sunday Players'), city: 'Leeds' } }));
  await ok(api('POST', `/community-groups/${group.id}/join`, { token: friend.token }));

  // Grassroots: my team with a fixture, and a minor waiting for their guardian to approve joining it.
  const team = await newTeam(me);
  const fixture = await newFixture(me, team.id, { opponentName: 'Riverside Rovers', venue: 'Town Park' });
  const waiting = await minorAwaitingGuardian(me, team, 'dkroster', 16);

  // A tournament with my team and another in it, a published match, and an under-18 and an adult on my entry.
  const world = await createTournament({ open: true });
  const mine = await teamInTournament(world, { manager: me });
  const theirs = await teamInTournament(world, { label: 'dkopp' });
  const young = await playerOnEntry(mine, { age: 16, label: 'dkyoung' });
  const grown = await playerOnEntry(mine, { age: 25, label: 'dkgrown' });
  const consent = await consentEmail(young.account.guardianEmail!);
  const match = await scheduledMatch(world, mine.entryId, theirs.entryId);
  const openWorld = await createTournament({ open: true });

  // Club, article, match data, competitions and the contest.
  const club = await addClub(qn('Harbour Athletic'));
  const adminCall = (method: string, route: string, body: unknown) => api(method, `/admin${route}`, { token: superToken, body });
  const category = await ok(adminCall('POST', '/categories', { name: `Club news ${Date.now().toString(36).replace(/\d/g, '')}` }));
  const article = await ok(
    adminCall('POST', '/articles', {
      title: 'Grassroots round up',
      body: 'A quiet week across the leagues.\n\nTraining starts again on Tuesday.',
      categoryId: category.id,
      status: 'published',
    }),
  );
  const matchRef = await seedMatch('dark', 'Northfield Town', 'Eastgate United', from(72 * HOUR));
  const prediction = await competition(editor.id, { name: 'Weekend predictions' }, [matchRef]);
  const predictionEntry = await db().competitionEntry.create({
    data: { competitionId: prediction, userId: me.userId, sequence: 1, submittedAt: from(-HOUR / 2) },
  });
  const creativeOpenId = await competition(editor.id, {
    name: 'Best matchday story',
    type: 'commentary',
    mechanism: 'community_vote',
    entryBrief: 'Tell us your best matchday moment.',
    votingClosesAt: from(72 * HOUR),
  });
  const votingId = await competition(editor.id, {
    name: 'Goal of the week story',
    type: 'commentary',
    mechanism: 'community_vote',
    entryBrief: 'Describe the goal.',
    status: 'closed',
    closesAt: from(-HOUR),
    closedAt: from(-HOUR),
    votingClosesAt: from(48 * HOUR),
  });
  await db().competitionEntry.create({
    data: { competitionId: votingId, userId: friend.userId, sequence: 1, submittedAt: from(-2 * HOUR), postId: friendPost },
  });
  await currentContest();
  const pastCycleId = await pastContest([me, friend, teen]);

  // Emailed links.
  const reset = `/reset-password?token=${encodeURIComponent(await requestResetLink(friend.email))}`;
  const verify = linkPath((await waitForEmail(toVerify.email, 'verify-email')).data.link);
  const guardianConfirm = linkPath((await waitForEmail(pendingMinor.guardianEmail!, 'guardian-consent')).data.link);

  return {
    me,
    friend,
    teen,
    player: grown.account,
    pendingMinor,
    unverified,
    fresh,
    postId,
    roomId: room.id,
    conversationId: conversation.id,
    groupId: group.id,
    teamId: team.id,
    fixtureId: fixture.id,
    clubId: club.id,
    articleId: article.id,
    matchRef,
    prediction: { id: prediction, entryId: predictionEntry.id },
    creativeOpenId,
    votingId,
    pastCycleId,
    tournament: {
      id: world.id,
      areaId: world.areaIds[0],
      matchId: match.id,
      entryId: mine.entryId,
      playerId: grown.id,
      openId: openWorld.id,
    },
    links: {
      reset,
      verify,
      guardianConfirm,
      guardianTeam: waiting.link.path,
      guardianTournament: linkPath(consent.link),
    },
  };
}

/** The world for this run: read back if this run's database already has it, built otherwise. */
export async function webWorld(): Promise<WebWorld> {
  if (fs.existsSync(CACHE)) {
    const cached = JSON.parse(fs.readFileSync(CACHE, 'utf8')) as WebWorld;
    const row = await userByEmail(cached.me.email);
    if (row && row.id === cached.me.userId) return cached;
  }
  // A build that failed is not tried again by each restarted worker of the same run: the first error is repeated.
  const failed = `${CACHE}.failed`;
  if (fs.existsSync(failed)) {
    const before = JSON.parse(fs.readFileSync(failed, 'utf8')) as { run: number; error: string };
    if (before.run === process.ppid) throw new Error(`The seed data could not be built earlier in this run: ${before.error}`);
  }
  const world = await build().catch((error: Error) => {
    fs.mkdirSync(RUN_DIR, { recursive: true });
    fs.writeFileSync(failed, JSON.stringify({ run: process.ppid, error: String(error.message).slice(0, 2000) }));
    throw error;
  });
  fs.mkdirSync(RUN_DIR, { recursive: true });
  fs.writeFileSync(CACHE, JSON.stringify(world));
  return world;
}
