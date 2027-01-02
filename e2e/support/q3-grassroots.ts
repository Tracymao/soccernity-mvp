import { randomBytes } from 'node:crypto';
import { expect, type Page, type Route } from '@playwright/test';
import {
  SAFE_LETTERS,
  api,
  db,
  linkPath,
  linkToken,
  loginViaUi,
  registerViaApi,
  verifiedAccount,
  waitForEmail,
  type Account,
  type LoggedEmail,
  type Verified,
} from './helpers';
import { URLS } from './stack';

// QA Q3 (pre-launch): grassroots teams, rosters and fixtures. Shared by specs 90-*.
// Every name is invented. RUN keeps the names of one run apart from any other run's, and `next()` keeps every name in
// one run apart, so no test depends on another test's data.

export const RUN = Array.from(randomBytes(4), (byte) => SAFE_LETTERS[byte % SAFE_LETTERS.length]).join('');
let counter = 0;
const next = (): number => (counter += 1);

/** A team name that the sensitive-content screen never flags (no health, religion, ethnicity, politics ... words). */
export const teamName = (tag = 'Harbour'): string => `Q3 ${tag} ${RUN} ${next()}`;
/** A city used by one test only, so the city filter shows exactly that test's teams. */
export const cityName = (tag = 'Town'): string => `Q3${tag}${RUN}${next()}`;

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------
export type Person = Verified;

/** An adult with a username, verified email and nothing else. */
export const adult = (tag: string): Promise<Person> => verifiedAccount(tag, 30);

/** An under-18 whose guardian has confirmed (the guardian address is `guardianEmail`). */
export const confirmedMinor = (tag: string, age = 16): Promise<Person> => verifiedAccount(tag, age);

/**
 * A restricted-pending under-18: signed up, email confirmed, guardian has NOT confirmed. No username (the profile
 * write is closed to this state), so it can sign in and read but every write is refused with guardian_consent_pending.
 */
export async function pendingMinor(tag: string, age = 16): Promise<Account & { token: string }> {
  const a = await registerViaApi({ age, label: tag });
  return { ...a, token: a.accessToken };
}

export async function signIn(page: Page, who: { email: string }): Promise<void> {
  await loginViaUi(page, who.email);
  await page.waitForURL((url) => !/\/login$/.test(url.pathname));
}

// ---------------------------------------------------------------------------
// Teams and fixtures, made through the real API
// ---------------------------------------------------------------------------
export interface Team {
  id: string;
  name: string;
  city: string;
  leagueType: string;
  createdById: string | null;
  verified: boolean;
}

export async function newTeam(
  owner: { token: string },
  opts: { name?: string; city?: string; leagueType?: string } = {},
): Promise<Team> {
  const res = await api('POST', '/teams', {
    token: owner.token,
    body: {
      name: opts.name ?? teamName(),
      city: opts.city ?? cityName(),
      leagueType: opts.leagueType ?? 'informal',
    },
  });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as Team;
}

export interface FixtureBody {
  id: string;
  teamAId: string;
  teamBId: string | null;
  opponentName: string | null;
  scheduledAt: string;
  venue: string | null;
  status: string;
  teamBAcceptedAt: string | null;
  teamA: { id: string; name: string };
  teamB: { id: string; name: string } | null;
  result: { scoreA: number; scoreB: number } | null;
}

/** An ISO instant `days` from now at `hourUtc` o'clock UTC. */
export function inDays(days: number, hourUtc = 15): string {
  const t = new Date();
  t.setUTCDate(t.getUTCDate() + days);
  t.setUTCHours(hourUtc, 0, 0, 0);
  return t.toISOString();
}

/** YYYY-MM-DD, `days` from now, for a date input. */
export function dateInput(days: number): string {
  return inDays(days).slice(0, 10);
}

export async function newFixture(
  owner: { token: string },
  teamAId: string,
  opts: { teamBId?: string; opponentName?: string; venue?: string; when?: string } = {},
): Promise<FixtureBody> {
  const when = opts.when ?? inDays(5);
  // The API only takes a match still to come (Decision Log #1063), so a past one is made first and then moved back.
  const played = new Date(when).getTime() < Date.now();
  const res = await api('POST', '/fixtures', {
    token: owner.token,
    body: {
      teamAId,
      ...(opts.teamBId ? { teamBId: opts.teamBId } : {}),
      ...(opts.opponentName ? { opponentName: opts.opponentName } : {}),
      ...(opts.venue ? { venue: opts.venue } : {}),
      scheduledAt: played ? inDays(1) : when,
    },
  });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  if (played) await db().fixture.update({ where: { id: res.body.id }, data: { scheduledAt: new Date(when) } });
  return { ...(res.body as FixtureBody), scheduledAt: when };
}

export async function acceptFixtureApi(owner: { token: string }, fixtureId: string): Promise<FixtureBody> {
  const res = await api('POST', `/fixtures/${fixtureId}/accept`, { token: owner.token });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body as FixtureBody;
}

/** A fixture against a registered team that has already been accepted. */
export async function acceptedFixture(
  a: { token: string },
  teamA: Team,
  b: { token: string },
  teamB: Team,
  opts: { venue?: string; when?: string } = {},
): Promise<FixtureBody> {
  const fx = await newFixture(a, teamA.id, { teamBId: teamB.id, ...opts });
  await acceptFixtureApi(b, fx.id);
  return fx;
}

// ---------------------------------------------------------------------------
// Rosters, through the real API
// ---------------------------------------------------------------------------
export const joinApi = (who: { token: string }, teamId: string) =>
  api('POST', `/teams/${teamId}/join-requests`, { token: who.token });
export const approveApi = (org: { token: string }, teamId: string, userId: string) =>
  api('POST', `/teams/${teamId}/members/${userId}/approve`, { token: org.token });
export const declineRequestApi = (org: { token: string }, teamId: string, userId: string) =>
  api('POST', `/teams/${teamId}/members/${userId}/decline`, { token: org.token });
export const inviteApi = (org: { token: string }, teamId: string, username: string) =>
  api('POST', `/teams/${teamId}/invitations`, { token: org.token, body: { username } });
export const acceptInvitationApi = (who: { token: string }, teamId: string, membershipId: string) =>
  api('POST', `/teams/${teamId}/invitations/${membershipId}/accept`, { token: who.token });
export const declineInvitationApi = (who: { token: string }, teamId: string, membershipId: string) =>
  api('POST', `/teams/${teamId}/invitations/${membershipId}/decline`, { token: who.token });
export const removeApi = (caller: { token: string }, teamId: string, userId: string) =>
  api('DELETE', `/teams/${teamId}/members/${userId}`, { token: caller.token });
export const rosterApi = (viewer: { token: string }, teamId: string) =>
  api('GET', `/teams/${teamId}/members`, { token: viewer.token });
export const pendingApi = (viewer: { token: string }, teamId: string) =>
  api('GET', `/teams/${teamId}/members/pending`, { token: viewer.token });

/** An adult who asked to join and was approved by the organiser: an active player. */
export async function activePlayer(org: { token: string }, team: Team, tag = 'player'): Promise<Person> {
  const p = await adult(tag);
  const asked = await joinApi(p, team.id);
  expect(asked.status, JSON.stringify(asked.body)).toBe(201);
  const ok = await approveApi(org, team.id, p.userId);
  expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  return p;
}

// ---------------------------------------------------------------------------
// Database reads (state checks only)
// ---------------------------------------------------------------------------
export const teamRow = (id: string) => db().grassrootsTeam.findUnique({ where: { id } });
export const teamsNamed = (name: string) => db().grassrootsTeam.findMany({ where: { name: { equals: name, mode: 'insensitive' } } });
export const memberRow = (teamId: string, userId: string) =>
  db().grassrootsTeamMember.findUnique({ where: { teamId_userId: { teamId, userId } } });
export const memberCount = (teamId: string) => db().grassrootsTeamMember.count({ where: { teamId } });
export const fixtureRow = (id: string) => db().fixture.findUnique({ where: { id }, include: { result: true } });
export const fixtureCount = (teamId: string) =>
  db().fixture.count({ where: { OR: [{ teamAId: teamId }, { teamBId: teamId }] } });
export const notices = (userId: string, type: string) =>
  db().notification.findMany({ where: { userId, type }, orderBy: { createdAt: 'asc' } });
export const consentEvents = (teamId: string, userId: string) =>
  db().guardianConsentEvent.findMany({ where: { kind: 'roster', subjectId: `${teamId}:${userId}` }, orderBy: { createdAt: 'asc' } });
export const organiserFlag = async (userId: string): Promise<boolean> =>
  (await db().user.findUniqueOrThrow({ where: { id: userId }, select: { isTeamOrganiser: true } })).isTeamOrganiser;

/**
 * WORKAROUND (labelled): what the account-deletion sweep does to a team when its organiser's account is anonymised
 * (Decision Log #341): the team keeps its rows but has no organiser. There is no web or API route that does this in one
 * step, and the grace period is days long, so the test writes the same column the sweep writes.
 */
export async function makeDormant(teamId: string): Promise<void> {
  await db().grassrootsTeam.update({ where: { id: teamId }, data: { createdById: null } });
}

// ---------------------------------------------------------------------------
// Guardian email, read through the harness email capture
// ---------------------------------------------------------------------------
export interface GuardianLink {
  mail: LoggedEmail;
  /** The path the guardian's browser is sent to: pathname + search + hash (the token is after #). */
  path: string;
  token: string;
}

/** The nth "guardian-roster-request" email to this minor's guardian address. */
export async function guardianLink(minor: { guardianEmail?: string }, nth = 1): Promise<GuardianLink> {
  const mail = await waitForEmail(minor.guardianEmail!, 'guardian-roster-request', nth);
  return { mail, path: linkPath(mail.data.link), token: linkToken(mail.data.link) };
}

export const guardianViewApi = (token: string) =>
  api('GET', '/public/grassroots/membership-approval', { headers: { 'X-Consent-Token': token } });
export const guardianDecideApi = (token: string, decision: 'approve' | 'cancel') =>
  api('POST', '/public/grassroots/membership-approval', { body: { token, decision } });

/** A minor (confirmed guardian) who has asked to join and been approved by the organiser, so the guardian link is out. */
export async function minorAwaitingGuardian(org: { token: string }, team: Team, tag = 'minor', age = 16) {
  const minor = await confirmedMinor(tag, age);
  const asked = await joinApi(minor, team.id);
  expect(asked.status, JSON.stringify(asked.body)).toBe(201);
  const ok = await approveApi(org, team.id, minor.userId);
  expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  const link = await guardianLink(minor);
  return { minor, link };
}

// ---------------------------------------------------------------------------
// Browser helpers
// ---------------------------------------------------------------------------
export const MOBILE = { width: 390, height: 844 } as const;
export const DESKTOP = { width: 1280, height: 900 } as const;

/** No sideways scroll: the page is not wider than the window. */
export async function expectNoSideScroll(page: Page): Promise<void> {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(o.sw, `page is ${o.sw}px wide in a ${o.iw}px window`).toBeLessThanOrEqual(o.iw + 1);
}

/** Heights of every visible element matching `selector`. */
export async function heightsOf(page: Page, selector: string): Promise<number[]> {
  return page.locator(selector).evaluateAll((els) =>
    els
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => r.height),
  );
}

/** Every visible element matching `selector` is at least 44px tall (the tap target the code sets on a phone). */
export async function expectTapTargets(page: Page, selector: string): Promise<void> {
  const heights = await heightsOf(page, selector);
  expect(heights.length, `no visible element matches ${selector}`).toBeGreaterThan(0);
  for (const h of heights) expect(h, `${selector} is ${h}px tall`).toBeGreaterThanOrEqual(43.9);
}

/** No element matching `selector` has text cut off (its content is not wider than its box). */
export async function expectNoClippedText(page: Page, selector: string): Promise<void> {
  const clipped = await page.locator(selector).evaluateAll((els) =>
    els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => (el.textContent ?? '').trim().slice(0, 60)),
  );
  expect(clipped, `text cut off in ${selector}`).toEqual([]);
}

const CORS = {
  'access-control-allow-origin': URLS.web,
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'content-type, authorization, x-auth-mode, x-consent-token',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  vary: 'Origin',
};

/** Answer a GET of the app with this JSON (used for states a shared database cannot produce, such as "no teams at all"). */
export async function stubGet(page: Page, test: (url: URL) => boolean, body: unknown, status = 200): Promise<void> {
  await page.route(
    (url) => url.origin === URLS.api && test(url),
    async (route: Route) => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      if (req.method() !== 'GET') return route.fallback();
      return route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    },
  );
}

/** Make every GET the page sends to a matching API address fail at the network (the app's "could not load" state). */
export async function failGet(page: Page, test: (url: URL) => boolean): Promise<void> {
  await page.route(
    (url) => url.origin === URLS.api && test(url),
    (route: Route) => (route.request().method() === 'GET' ? route.abort('failed') : route.fallback()),
  );
}

/** Hold every matching GET for `ms` before it goes on (the app's "loading" state). */
export async function slowGet(page: Page, test: (url: URL) => boolean, ms = 2500): Promise<void> {
  await page.route(
    (url) => url.origin === URLS.api && test(url),
    async (route: Route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      await new Promise((r) => setTimeout(r, ms));
      return route.fallback();
    },
  );
}

/** Counts the API requests a page sends whose path matches. */
export function countApiRequests(page: Page, pathPattern: RegExp): { count: () => number } {
  let n = 0;
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (url.origin === URLS.api && pathPattern.test(url.pathname)) n += 1;
  });
  return { count: () => n };
}

/** The visible text of the whole page, for "this word appears nowhere" checks. */
export async function pageText(page: Page): Promise<string> {
  return page.evaluate(() => document.body.innerText);
}
