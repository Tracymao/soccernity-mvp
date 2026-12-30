import { randomUUID } from 'crypto';
import { test, expect, type Browser, type Locator, type Page } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import {
  adminPageAs,
  api,
  db,
  emailsFor,
  registerViaApi,
  verifiedAccount,
  type QaAdmin,
  type Verified,
} from '../support/helpers';
import { ADMIN_CREDENTIALS, URLS } from '../support/stack';
import {
  EMERGENCY,
  addPlayer,
  admin,
  approveEntry,
  approveProof,
  clearanceOf,
  clearedPlayer,
  consentEmail,
  createTournament,
  dayFromNow,
  enterTeam,
  expectNoSidewaysScroll,
  guardianApprove,
  guardianApproves,
  guardianDecline,
  logRow,
  makeManager,
  makeTeam,
  matchAction,
  playerOnEntry,
  playerRow,
  proofPng,
  reviewer,
  rosterJoin,
  scheduledMatch,
  selfConsent,
  smallestTapHeight,
  staff,
  superToken,
  teamInTournament,
  tournamentAction,
  uploadAgeProof,
  webSignIn,
  type TeamEntry,
  type TournamentWorld,
} from '../support/q2-tournaments';

// Q2 / writer B: a team ENTERS a tournament and its manager adds PLAYERS.
//   Web:   /grassroots/tournaments/:id/enter, "My entries" (a section of /grassroots, id my-entries), the Players panel under an
//          approved entry, /grassroots/tournaments/entries/:entryId/players/add.
//   Admin: /tournaments/:id/entries and /tournaments/:id/entries/:entryId/players.
// Code is the truth for wording; the README of each module is the truth for behaviour. Every test makes its own data.
//
// What this file spends from shared limits: 2 calls to the guardian resend route (the 5 per 15 minutes per IP limit), in test B38 only.
// No call to POST /public/tournament-consent/withdraw-link.
//
// Workarounds that write straight to the database are marked "DB WORKAROUND" where they are used. They only put a situation in
// place that no product route can reach (a team owned by a minor, an unverified email, a suspended account, a start date moved).

const DESK = { width: 1280, height: 900 };
const MOB = { width: 390, height: 844 };
const API_PORT = new URL(URLS.api).port;

// Wording, copied from the code (apostrophes are the typographic one the code uses).
const MSG = {
  cannotEnter: 'You can’t enter this tournament with this team right now.',
  notAnArea: 'That isn’t one of this tournament’s areas.',
  alreadyEntered: 'This team has already entered this tournament.',
  enteredForGood: 'This team can’t enter this tournament again.',
  entryRate: 'You have sent a lot of entries. Please try again in an hour.',
  startedNoWithdraw: 'This tournament has started, so the entry can’t be withdrawn here.',
  inFixtureNoWithdraw: 'This team is in a fixture, so the entry can’t be withdrawn here. Please contact the organisers.',
  cannotAdd: 'You can’t add this player.',
  guardianSaidNo: 'This guardian said no recently, so they can’t be asked again yet. Please try again in a few weeks.',
  guardianTooOften: 'We can’t send another request to this guardian right now. Please try again tomorrow.',
  guardianCantBeAsked: 'This player’s guardian can’t be asked yet.',
  playersClosed: 'This tournament is over, so its players can’t be changed.',
  resendNotAvailable: 'A new link can’t be sent for this player.',
  deadLink: 'This link has expired or has already been used.',
  consentPending: 'This account is awaiting guardian consent and cannot access this feature yet.',
  verifyEmail: 'Verify your email address to continue.',
  noPermission: 'You do not have permission to access this resource',
  notFound: 'Not found',
  startedPlayers: 'This tournament has started, so its players can’t be changed here.',
  alreadyDecided: 'This entry has already been decided or withdrawn',
  entriesLocked: 'Entries can only be decided while the tournament is a draft or open',
} as const;

const PHONE = '+234 803 555 0177';

// ---------------------------------------------------------------------------------------------------------------------
// Local helpers (this file only)
// ---------------------------------------------------------------------------------------------------------------------
const isApi = (u: URL, re: RegExp) => u.port === API_PORT && re.test(u.pathname);

/** A signed-in web page (real login page) at a given size, in its own browser context. */
async function signedInWeb(browser: Browser, who: { email: string }, size = DESK): Promise<Page> {
  const ctx = await browser.newContext({ viewport: size });
  const page = await ctx.newPage();
  await webSignIn(page, who);
  return page;
}

/** An admin console page: the QA superadmin (no staff given) or any staff account made with staff(). */
async function adminAs(browser: Browser, who: { token: string } | null, size = DESK): Promise<Page> {
  const page = who ? await adminPageAs(browser, who.token) : await adminPage(browser);
  await page.setViewportSize(size);
  return page;
}

/** Holds every matching API request until the returned function is called, then lets it through unchanged. */
async function hold(page: Page, method: string, re: RegExp): Promise<() => void> {
  let open!: () => void;
  const gate = new Promise<void>((r) => (open = r));
  await page.route(
    (u) => isApi(u, re),
    async (route) => {
      if (route.request().method() !== method) return route.fallback();
      await gate;
      await route.fallback();
    },
  );
  return open;
}

/** Answers every matching API request with a 500 until fix() is called, then lets them through to the real API. */
async function breakApi(page: Page, method: string, re: RegExp, status = 500) {
  let broken = true;
  await page.route(
    (u) => isApi(u, re),
    async (route) => {
      const req = route.request();
      if (!broken || req.method() !== method) return route.fallback();
      await route.fulfill({
        status,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': req.headers()['origin'] ?? '*', 'access-control-allow-credentials': 'true' },
        body: JSON.stringify({ statusCode: status, message: 'Qa forced failure' }),
      });
    },
  );
  return { fix: () => (broken = false) };
}

/** Counts matching API requests the page makes from now on. */
function counter(page: Page, method: string, re: RegExp): () => number {
  let n = 0;
  page.on('request', (r) => {
    if (r.method() === method && isApi(new URL(r.url()), re)) n += 1;
  });
  return () => n;
}

const annotate = (type: string, description: string) => test.info().annotations.push({ type, description });

/** A tournament that is open for entries (two areas, one round-robin stage) unless told otherwise. */
const openTournament = (opts: Parameters<typeof createTournament>[0] = {}) => createTournament({ open: true, ...opts });

/** A team (new, owned by `mgr`) entered in an area of `t`. */
async function entryOf(t: TournamentWorld, mgr: Verified, opts: { area?: number; approve?: boolean; name?: string } = {}) {
  const team = await makeTeam(mgr, opts.name);
  const res = await enterTeam(mgr, team.id, t.id, t.areaIds[opts.area ?? 0]);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  if (opts.approve) await approveEntry(t.id, res.body.id);
  return { team, entryId: res.body.id as string };
}

const entryRow = (id: string) => db().tournamentEntry.findUnique({ where: { id } });
const entryCount = (tournamentId: string, teamId?: string) => db().tournamentEntry.count({ where: { tournamentId, ...(teamId ? { teamId } : {}) } });
const playerCount = (userId: string) => db().tournamentPlayer.count({ where: { userId } });
const guardianMails = (guardianEmail: string) => emailsFor(guardianEmail, 'guardian-tournament-consent');

/** What a released registration looks like: every contact detail and every link is gone. */
function expectReleased(row: any) {
  expect(row.emergencyName).toBeNull();
  expect(row.emergencyRelationship).toBeNull();
  expect(row.emergencyPhone).toBeNull();
  expect(row.guardianPhone).toBeNull();
  expect(row.consentTokenHash).toBeNull();
  expect(row.consentTokenExpiresAt).toBeNull();
  expect(row.withdrawTokenHash).toBeNull();
}

/** True when the JSON carries the guardian's phone (or the field's name) anywhere. */
function leaksPhone(body: unknown): boolean {
  const s = JSON.stringify(body);
  return s.includes('555 0177') || s.includes('5550177') || /guardianPhone/i.test(s);
}

/** An adult manager whose team is set up for the "players" tests: an approved entry in an open tournament. */
async function approvedEntry(opts: { tournament?: TournamentWorld } = {}) {
  const t = opts.tournament ?? (await openTournament());
  const te = await teamInTournament(t);
  return { t, te };
}

/** A person on the team's roster who is NOT yet a tournament player. */
async function rosterOnly(te: TeamEntry, age: number, label = 'ros'): Promise<Verified> {
  const who = await verifiedAccount(label, age);
  await rosterJoin(te.manager, te.team.id, who);
  return who;
}

const addPageUrl = (entryId: string) => `/grassroots/tournaments/entries/${entryId}/players/add`;
const rowFor = (page: Page, text: string): Locator => page.locator('li.tp-row').filter({ hasText: text });
const myEntry = (page: Page, teamName: string): Locator => page.locator('#my-entries li.tn-entry').filter({ hasText: teamName });

// =====================================================================================================================
// 1. The enter page: /grassroots/tournaments/:id/enter
// =====================================================================================================================
test.describe('enter a team (web)', () => {
  test('B1: signed out, the page asks for a sign-in and reads no team data; the area chosen in the link is named', async ({ page }) => {
    const t = await openTournament();
    const label = t.detail.areaLabel as string;
    const requests: string[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (u.port === API_PORT) requests.push(`${r.method()} ${u.pathname}`);
    });
    await page.goto(`/grassroots/tournaments/${t.id}/enter?area=${t.areaIds[1]}`);
    await expect(page.getByRole('heading', { name: 'Enter your team', level: 1 })).toBeVisible();
    await expect(page.locator('.grassroots-form__lede')).toHaveText(`${t.name} · ${label}: ${t.areaNames[1]}`);
    await expect(page.getByRole('link', { name: `← ${t.areaNames[1]}` })).toHaveAttribute('href', `/grassroots/tournaments/${t.id}/areas/${t.areaIds[1]}`);
    await expect(page.getByRole('heading', { name: 'Sign in to enter a team' })).toBeVisible();
    await expect(page.getByText('Only a team’s organiser can enter it. Sign in to carry on.')).toBeVisible();
    await expect(page.locator('.tn-panel').getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', '/login');
    await expect(page.getByRole('button', { name: 'Submit entry' })).toHaveCount(0);
    expect(requests.some((r) => r.includes('/users/me/teams')), 'no team list is asked for without a session').toBe(false);
    expect(requests.some((r) => r.startsWith('POST') && r.includes('tournament-entries'))).toBe(false);

    // Without an area in the link the back link names the tournament.
    await page.goto(`/grassroots/tournaments/${t.id}/enter`);
    await expect(page.getByRole('link', { name: `← ${t.name}` })).toHaveAttribute('href', `/grassroots/tournaments/${t.id}`);
    await expect(page.locator('.grassroots-form__lede')).toHaveText(t.name);

    // Mobile: nothing cut off, the buttons and the back link are at least 44px.
    await page.setViewportSize(MOB);
    await expect(page.getByRole('heading', { name: 'Sign in to enter a team' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.grassroots-btn, .tn-back')).toBeGreaterThanOrEqual(44);
    expect(await entryCount(t.id)).toBe(0);
  });

  test('B2: loading state, then the load error with Try again (signed in)', async ({ browser }) => {
    const t = await openTournament();
    const mgr = await makeManager();
    const team = await makeTeam(mgr);
    const page = await signedInWeb(browser, mgr);
    const publicRead = /^\/public\/tournaments\/[^/]+$/;

    const open = await hold(page, 'GET', publicRead);
    await page.goto(`/grassroots/tournaments/${t.id}/enter`, { waitUntil: 'commit' });
    await expect(page.getByRole('status').filter({ hasText: 'Loading tournament…' })).toHaveCount(1);
    open();
    await expect(page.getByRole('button', { name: 'Submit entry' })).toBeVisible();
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    const broken = await breakApi(page, 'GET', publicRead);
    await page.goto(`/grassroots/tournaments/${t.id}/enter`);
    await expect(page.getByText('Couldn’t load this tournament. Please try again shortly.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Submit entry' })).toHaveCount(0);
    broken.fix();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('radio', { name: new RegExp(team.name) })).toBeVisible();
    await expect(page.getByText('Couldn’t load this tournament. Please try again shortly.')).toHaveCount(0);
    await page.context().close();
  });

  test('B3: a tournament that is not public (draft) or does not exist shows the not-found page', async ({ page }) => {
    const draft = await createTournament();
    for (const id of [draft.id, randomUUID()]) {
      await page.goto(`/grassroots/tournaments/${id}/enter`);
      await expect(page.getByText('Tournament not found', { exact: true })).toBeVisible();
      await expect(page.getByText('This tournament may not be open to the public, or the link may be wrong.')).toBeVisible();
      await expect(page.getByRole('link', { name: '← Tournaments' })).toHaveAttribute('href', '/grassroots/tournaments');
      await expect(page.getByRole('heading', { name: 'Enter your team' })).toHaveCount(0);
    }
    // A cancelled tournament is not public either.
    const cancelled = await openTournament();
    await tournamentAction(cancelled.id, 'cancel');
    await page.goto(`/grassroots/tournaments/${cancelled.id}/enter`);
    await expect(page.getByText('Tournament not found', { exact: true })).toBeVisible();
  });

  test('B4: registration closed, or tournament running: "Entries are closed", and the API refuses with the one plain sentence', async ({ browser }) => {
    const closed = await openTournament();
    await tournamentAction(closed.id, 'close-registration');
    const running = await createTournament({ start: true });
    const mgr = await makeManager();
    const team = await makeTeam(mgr);
    const page = await signedInWeb(browser, mgr);
    for (const t of [closed, running]) {
      await page.goto(`/grassroots/tournaments/${t.id}/enter`);
      await expect(page.getByRole('heading', { name: 'Entries are closed' })).toBeVisible();
      await expect(page.getByText(`${t.name} is not taking entries right now.`)).toBeVisible();
      await expect(page.getByRole('link', { name: `Back to ${t.name}` })).toHaveAttribute('href', `/grassroots/tournaments/${t.id}`);
      await expect(page.getByRole('button', { name: 'Submit entry' })).toHaveCount(0);
      const res = await enterTeam(mgr, team.id, t.id, t.areaIds[0]);
      expect(res.status).toBe(403);
      expect(res.body.message).toBe(MSG.cannotEnter);
      expect(await entryCount(t.id)).toBe(0);
    }
    // Mobile.
    await page.setViewportSize(MOB);
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.grassroots-btn, .tn-back')).toBeGreaterThanOrEqual(44);
    // A draft tournament is refused with the same sentence (and the page cannot even see it).
    const draft = await createTournament();
    const res = await enterTeam(mgr, team.id, draft.id, draft.areaIds[0]);
    expect([res.status, res.body.message]).toEqual([403, MSG.cannotEnter]);
    expect(await entryCount(draft.id)).toBe(0);
    await page.context().close();
  });

  test('B5: no team yet (adult, under-18 confirmed, restricted-pending minor): "You have no teams yet" and no form', async ({ browser }) => {
    const t = await openTournament();
    const adult = await makeManager('noteam');
    const teen = await verifiedAccount('teen', 15);
    const pending = await registerViaApi({ age: 15, label: 'pend' }); // DB-free: the guardian is simply never asked to confirm
    const posts: Array<() => number> = [];
    for (const [who, size] of [[adult, DESK], [teen, MOB], [pending, DESK]] as const) {
      const page = await signedInWeb(browser, who, size);
      posts.push(counter(page, 'POST', /tournament-entries$/));
      await page.goto(`/grassroots/tournaments/${t.id}/enter`);
      await expect(page.getByRole('heading', { name: 'You have no teams yet' })).toBeVisible();
      await expect(page.getByText('Register your team first, then come back and enter it.')).toBeVisible();
      await expect(page.locator('.tn-panel').getByRole('link', { name: 'Register your team' })).toHaveAttribute('href', '/grassroots/register');
      await expect(page.getByRole('button', { name: 'Submit entry' })).toHaveCount(0);
      await expectNoSidewaysScroll(page);
      if (size === MOB) expect(await smallestTapHeight(page, '.grassroots-btn, .tn-back')).toBeGreaterThanOrEqual(44);
      await page.context().close();
    }
    expect(posts.map((n) => n())).toEqual([0, 0, 0]);
    expect(await entryCount(t.id)).toBe(0);
  });

  test('B6: pick a team and an area, submit: "Entry submitted", the row is in the database, My entries shows it (1280 and 390)', async ({ browser }) => {
    test.setTimeout(180_000);
    const t = await openTournament();
    const label = t.detail.areaLabel as string;
    const mgr = await makeManager();
    const first = await makeTeam(mgr);
    const second = await makeTeam(mgr);
    const page = await signedInWeb(browser, mgr);
    await page.goto(`/grassroots/tournaments/${t.id}/enter`);
    // No area chosen yet: the placeholder, the plain hint and a disabled button.
    const submit = page.getByRole('button', { name: 'Submit entry' });
    await expect(page.getByRole('heading', { name: 'Enter your team', level: 1 })).toBeVisible();
    await expect(page.locator('#tn-area')).toHaveValue('');
    await expect(page.locator('#tn-area option[value=""]')).toHaveText(/^Choose an area$/);
    await expect(page.getByText('An admin will check the entry before it appears.')).toBeVisible();
    await expect(submit).toBeDisabled();
    // Both of the manager's teams are offered, and no one else's.
    await expect(page.locator('label.tn-choice')).toHaveCount(2);
    await page.locator('label.tn-choice').filter({ hasText: second.name }).click();
    await page.locator('#tn-area').selectOption({ label: t.areaNames[1] });
    await expect(page.getByText(`You are entering ${second.name} in ${t.areaNames[1]}. An admin will check the entry before it appears.`)).toBeVisible();
    await expect(page.locator('.grassroots-form__lede')).toHaveText(`${t.name} · ${label}: ${t.areaNames[1]}`);
    await expect(submit).toBeEnabled();
    // Cancel goes back to the area page.
    await expect(page.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', `/grassroots/tournaments/${t.id}/areas/${t.areaIds[1]}`);
    // Mobile layout of the form.
    await page.setViewportSize(MOB);
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.grassroots-btn, .tn-back, .tn-choice, #tn-area')).toBeGreaterThanOrEqual(44);
    await page.setViewportSize(DESK);

    await submit.click();
    await expect(page.getByRole('heading', { name: 'Entry submitted' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: `${second.name} is entered in ${t.areaNames[1]} and is waiting for approval. You can follow it under My entries.` })).toBeVisible();
    await expect(page.getByRole('link', { name: 'View my entries' })).toHaveAttribute('href', '/grassroots#my-entries');
    await expect(page.getByRole('link', { name: `Back to ${t.name}` })).toHaveAttribute('href', `/grassroots/tournaments/${t.id}`);
    // The database: exactly one entry, for the chosen team and area, submitted by this manager, not decided.
    const rows = await db().tournamentEntry.findMany({ where: { tournamentId: t.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ teamId: second.id, areaId: t.areaIds[1], status: 'submitted', submittedById: mgr.userId, decidedAt: null, decidedByAdminId: null });
    expect(await entryCount(t.id, first.id)).toBe(0);
    // Staff see it as submitted, with the organiser's username.
    const list = await admin(await superToken(), 'GET', `/tournaments/${t.id}/entries`);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0]).toMatchObject({ teamName: second.name, status: 'submitted', organiserUsername: mgr.username });
    // It is not public until approved.
    const pub = await api('GET', `/public/tournaments/${t.id}/areas/${t.areaIds[1]}/teams`);
    expect(JSON.stringify(pub.body)).not.toContain(second.name);

    // "View my entries" lands on the Grassroots page, section My entries.
    await page.getByRole('link', { name: 'View my entries' }).click();
    await expect(page).toHaveURL(/\/grassroots#my-entries$/);
    const row = myEntry(page, second.name);
    await expect(row).toBeVisible();
    await expect(row).toContainText(`${second.name} · ${label}: ${t.areaNames[1]}`);
    await expect(row.locator('.tn-pill')).toHaveText('Submitted');
    await expect(row.getByRole('link', { name: t.name })).toHaveAttribute('href', `/grassroots/tournaments/${t.id}`);
    await page.context().close();
  });

  test('B7: a team already entered (submitted, then approved) is refused with the server\'s sentence and nothing changes', async ({ browser }) => {
    const t = await openTournament();
    const mgr = await makeManager();
    const e = await entryOf(t, mgr);
    const page = await signedInWeb(browser, mgr);
    await page.goto(`/grassroots/tournaments/${t.id}/enter?area=${t.areaIds[1]}`);
    await page.getByRole('button', { name: 'Submit entry' }).click();
    await expect(page.getByRole('alert').filter({ hasText: MSG.alreadyEntered })).toBeVisible();
    expect(await entryCount(t.id)).toBe(1);
    expect(await entryRow(e.entryId)).toMatchObject({ status: 'submitted', areaId: t.areaIds[0] });
    // Choosing another area clears the message; approving the entry and trying again gives the same sentence.
    await page.locator('#tn-area').selectOption({ label: t.areaNames[0] });
    await expect(page.getByRole('alert').filter({ hasText: MSG.alreadyEntered })).toHaveCount(0);
    await approveEntry(t.id, e.entryId);
    await page.getByRole('button', { name: 'Submit entry' }).click();
    await expect(page.getByRole('alert').filter({ hasText: MSG.alreadyEntered })).toBeVisible();
    expect(await entryCount(t.id)).toBe(1);
    expect(await entryRow(e.entryId)).toMatchObject({ status: 'approved', areaId: t.areaIds[0] });
    await page.context().close();
  });

  test('B8: a rejected team cannot enter again: "This team can’t enter this tournament again."', async ({ browser }) => {
    const t = await openTournament();
    const mgr = await makeManager();
    const e = await entryOf(t, mgr);
    const rej = await admin(await superToken(), 'POST', `/tournaments/${t.id}/entries/${e.entryId}/reject`, { decisionNote: 'Not this year' });
    expect(rej.status).toBe(200);
    const page = await signedInWeb(browser, mgr);
    await page.goto(`/grassroots/tournaments/${t.id}/enter?area=${t.areaIds[1]}`);
    await page.getByRole('button', { name: 'Submit entry' }).click();
    await expect(page.getByRole('alert').filter({ hasText: MSG.enteredForGood })).toBeVisible();
    const row = await entryRow(e.entryId);
    expect(row).toMatchObject({ status: 'rejected', areaId: t.areaIds[0], decisionNote: 'Not this year' });
    expect(await entryCount(t.id)).toBe(1);
    await page.context().close();
  });

  test('B9: a team that is not the caller\'s gets the one plain refusal; an area of another tournament cannot be submitted', async ({ browser }) => {
    const t = await openTournament();
    const other = await openTournament();
    const mgr = await makeManager();
    const mine = await makeTeam(mgr);
    const stranger = await makeManager('stranger');
    const strangerTeam = await makeTeam(stranger);
    const page = await signedInWeb(browser, mgr);
    // The page only offers the caller's own teams. To get a foreign team in front of the real API, the real answer of
    // GET /users/me/teams is edited in the browser (the same trick a hand-made request would use).
    await page.route(
      (u) => isApi(u, /^\/users\/me\/teams$/),
      async (route) => {
        const res = await route.fetch();
        const body = await res.json();
        body.running = [{ id: strangerTeam.id, name: strangerTeam.name, city: 'Lagos', leagueType: 'informal' }, ...body.running];
        await route.fulfill({ response: res, json: body });
      },
    );
    await page.goto(`/grassroots/tournaments/${t.id}/enter?area=${t.areaIds[0]}`);
    await page.locator('label.tn-choice').filter({ hasText: strangerTeam.name }).click();
    await page.getByRole('button', { name: 'Submit entry' }).click();
    await expect(page.getByRole('alert').filter({ hasText: MSG.cannotEnter })).toBeVisible();
    expect(await entryCount(t.id)).toBe(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    // An area id from another tournament in the link: the page does not know it, so nothing can be submitted.
    await page.goto(`/grassroots/tournaments/${t.id}/enter?area=${other.areaIds[0]}`);
    // The select cannot show a value it does not have an option for, so the browser shows the first area while the page's
    // own state holds the unknown id. What counts: nothing can be submitted from here.
    await expect(page.getByRole('button', { name: 'Submit entry' })).toBeDisabled();
    await expect(page.getByRole('link', { name: '← ' + t.name })).toBeVisible();
    test.info().annotations.push({ type: 'observation', description: 'With an unknown ?area= id the area select shows the first area as chosen while Submit entry stays off.' });
    // The API says the same thing in its own words.
    const res = await enterTeam(mgr, mine.id, t.id, other.areaIds[0]);
    expect([res.status, res.body.message]).toEqual([400, MSG.notAnArea]);
    // A malformed id is a validation error, not a server fault.
    const bad = await api('POST', `/teams/${mine.id}/tournament-entries`, { token: mgr.token, body: { tournamentId: 'nope', areaId: 'nope' } });
    expect(bad.status).toBe(400);
    expect(await entryCount(t.id)).toBe(0);
    await page.context().close();
  });

  test('B10: the 21st entry attempt in an hour is refused with the rate sentence (every attempt counts), in the page too', async ({ browser }) => {
    test.setTimeout(180_000);
    const t = await openTournament();
    const mgr = await makeManager();
    const team = await makeTeam(mgr);
    for (let i = 0; i < 20; i += 1) {
      const res = await enterTeam(mgr, randomUUID(), t.id, t.areaIds[0]); // a team that does not exist: refused, still counted
      expect(res.status).toBe(403);
    }
    const page = await signedInWeb(browser, mgr);
    await page.goto(`/grassroots/tournaments/${t.id}/enter?area=${t.areaIds[0]}`);
    await page.locator('label.tn-choice').filter({ hasText: team.name }).click();
    await page.getByRole('button', { name: 'Submit entry' }).click();
    await expect(page.getByRole('alert').filter({ hasText: MSG.entryRate })).toBeVisible();
    expect(await entryCount(t.id)).toBe(0);
    const again = await enterTeam(mgr, team.id, t.id, t.areaIds[0]);
    expect([again.status, again.body.message]).toEqual([429, MSG.entryRate]);
    await page.context().close();
  });

  test('B11: who may enter, by role, at the API: signed out, someone else\'s team, under-18 owner, restricted-pending owner, unverified email', async () => {
    const t = await openTournament();
    const owner = await makeManager('own');
    const team = await makeTeam(owner);
    const body = { tournamentId: t.id, areaId: t.areaIds[0] };
    const post = (token?: string, teamId = team.id) => api('POST', `/teams/${teamId}/tournament-entries`, { token, body });

    expect((await post()).status).toBe(401);

    const adult = await makeManager('other');
    const notMine = await post(adult.token);
    expect([notMine.status, notMine.body.message]).toEqual([403, MSG.cannotEnter]);

    // DB WORKAROUND: a minor cannot register a team, so a team is handed to the minor in the database to reach the age check.
    const teen = await verifiedAccount('teenmgr', 15);
    const teenTeam = await makeTeam(owner);
    await db().grassrootsTeam.update({ where: { id: teenTeam.id }, data: { createdById: teen.userId } });
    const minorOwner = await post(teen.token, teenTeam.id);
    expect([minorOwner.status, minorOwner.body.message]).toEqual([403, MSG.cannotEnter]);

    // A restricted-pending minor (guardian never confirms) is stopped by the consent guard, with its own code.
    const pending = await registerViaApi({ age: 15, label: 'pendmgr' });
    const pendingTeam = await makeTeam(owner);
    await db().grassrootsTeam.update({ where: { id: pendingTeam.id }, data: { createdById: pending.userId } });
    const restricted = await post(pending.accessToken, pendingTeam.id);
    expect(restricted.status).toBe(403);
    expect(restricted.body).toMatchObject({ code: 'guardian_consent_pending', message: MSG.consentPending });

    // DB WORKAROUND: every sign-up path verifies the email, so an unverified manager is made by flipping the column.
    const unverified = await makeManager('unver');
    const unverifiedTeam = await makeTeam(unverified);
    await db().user.update({ where: { id: unverified.userId }, data: { verificationStatus: 'unverified' } });
    const unv = await post(unverified.token, unverifiedTeam.id);
    expect(unv.status).toBe(403);
    expect(unv.body).toMatchObject({ code: 'email_verification_required', message: MSG.verifyEmail });

    // Every refusal left nothing behind. The owner then enters, which proves the request itself was fine.
    expect(await entryCount(t.id)).toBe(0);
    const ok = await post(owner.token);
    expect(ok.status).toBe(201);
    expect(await entryCount(t.id)).toBe(1);
    // The list of "my entries" is the caller's own only.
    const mine = await api('GET', '/users/me/tournament-entries', { token: adult.token });
    expect(mine.body.items).toEqual([]);
    expect((await api('GET', '/users/me/tournament-entries')).status).toBe(401);
  });

  test('B12: the page shows the guardian-consent message and link when the server says the account is awaiting consent', async ({ browser }) => {
    const t = await openTournament();
    const owner = await makeManager('own');
    const team = await makeTeam(owner);
    const pending = await registerViaApi({ age: 15, label: 'pendui' });
    const page = await signedInWeb(browser, pending);
    // The page only lists the caller's own teams, so a team is shown to it through an edited answer; the submit is the real API's.
    await page.route(
      (u) => isApi(u, /^\/users\/me\/teams$/),
      async (route) => {
        const res = await route.fetch();
        const body = await res.json();
        body.running = [{ id: team.id, name: team.name, city: 'Lagos', leagueType: 'informal' }];
        await route.fulfill({ response: res, json: body });
      },
    );
    await page.goto(`/grassroots/tournaments/${t.id}/enter?area=${t.areaIds[0]}`);
    await page.getByRole('button', { name: 'Submit entry' }).click();
    const alert = page.getByRole('alert').filter({ hasText: MSG.consentPending });
    await expect(alert).toBeVisible();
    await expect(alert.getByRole('link', { name: 'Check consent status' })).toHaveAttribute('href', '/guardian-consent');
    expect(await entryCount(t.id)).toBe(0);
    await page.context().close();
  });
});

// =====================================================================================================================
// 2. My entries (Grassroots page, section id my-entries): statuses, notes, withdraw
// =====================================================================================================================
test.describe('my entries (web)', () => {
  test('B13: signed out the page asks for a log-in; signed in: loading, empty ("See tournaments") and the load error', async ({ browser, page }) => {
    await page.goto('/grassroots');
    await expect(page.getByText('Log in to browse grassroots teams.')).toBeVisible();
    await expect(page.locator('.grassroots-status').getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    await expect(page.locator('#my-entries')).toHaveCount(0);

    const mgr = await makeManager();
    const mine = await signedInWeb(browser, mgr);
    const read = /^\/users\/me\/tournament-entries$/;
    const open = await hold(mine, 'GET', read);
    await mine.goto('/grassroots#my-entries', { waitUntil: 'commit' });
    await expect(mine.locator('#my-entries').getByRole('status').filter({ hasText: 'Loading your entries…' })).toHaveCount(1);
    open();
    const section = mine.locator('#my-entries');
    await expect(section.getByRole('heading', { name: 'My entries' })).toBeVisible();
    await expect(section.getByText('You have not entered a team in a tournament yet.')).toBeVisible();
    await expect(section.getByRole('link', { name: 'See tournaments' })).toHaveAttribute('href', '/grassroots/tournaments');
    await mine.unrouteAll({ behavior: 'ignoreErrors' });

    const broken = await breakApi(mine, 'GET', read);
    await mine.reload();
    await expect(section.getByRole('alert').filter({ hasText: 'Couldn’t load your entries. Please try again shortly.' })).toBeVisible();
    await expect(section.locator('li.tn-entry')).toHaveCount(0);
    broken.fix();
    await mine.reload();
    await expect(section.getByText('You have not entered a team in a tournament yet.')).toBeVisible();
    await mine.context().close();
  });

  test('B14: every entry status is drawn (submitted, approved, rejected with and without a note, withdrawn); Withdraw only where it can work (1280 and 390)', async ({ browser }) => {
    test.setTimeout(180_000);
    const t = await openTournament();
    const label = t.detail.areaLabel as string;
    const mgr = await makeManager();
    const submitted = await entryOf(t, mgr, { area: 0 });
    const approved = await entryOf(t, mgr, { area: 0, approve: true });
    const rejectedNote = await entryOf(t, mgr, { area: 1 });
    const rejectedPlain = await entryOf(t, mgr, { area: 1 });
    const withdrawn = await entryOf(t, mgr, { area: 1 });
    const token = await superToken();
    expect((await admin(token, 'POST', `/tournaments/${t.id}/entries/${rejectedNote.entryId}/reject`, { decisionNote: 'Pitch not confirmed' })).status).toBe(200);
    expect((await admin(token, 'POST', `/tournaments/${t.id}/entries/${rejectedPlain.entryId}/reject`, {})).status).toBe(200);
    expect((await api('DELETE', `/teams/${withdrawn.team.id}/tournament-entries/${withdrawn.entryId}`, { token: mgr.token })).status).toBe(204);

    const page = await signedInWeb(browser, mgr);
    await page.goto('/grassroots#my-entries');
    const cases: Array<[typeof submitted, string, number]> = [
      [submitted, 'Submitted', 1],
      [approved, 'Approved', 1],
      [rejectedNote, 'Rejected', 0],
      [rejectedPlain, 'Rejected', 0],
      [withdrawn, 'Withdrawn', 0],
    ];
    await expect(page.locator('#my-entries li.tn-entry')).toHaveCount(5);
    for (const [e, pill, withdrawButtons] of cases) {
      const row = myEntry(page, e.team.name);
      await expect(row.locator('.tn-entry__row .tn-pill')).toHaveText(pill);
      await expect(row).toContainText(`${e.team.name} · ${label}: `);
      await expect(row.getByRole('link', { name: t.name, exact: true })).toHaveAttribute('href', `/grassroots/tournaments/${t.id}`);
      await expect(row.getByRole('button', { name: `Withdraw ${e.team.name} from ${t.name}`, exact: true })).toHaveCount(withdrawButtons);
    }
    // The decision note is shown to the manager as the admin wrote it, on the rejected entry only.
    await expect(myEntry(page, rejectedNote.team.name).locator('.tn-note')).toHaveText('Note from the admin: Pitch not confirmed');
    for (const e of [rejectedPlain, submitted, approved, withdrawn]) {
      await expect(myEntry(page, e.team.name)).not.toContainText('Note from the admin');
    }
    // Only the approved entry has the Players panel (with its empty state while the tournament is open).
    const panel = myEntry(page, approved.team.name).locator('section.tp-players');
    await expect(panel.getByRole('heading', { name: 'Players', exact: true })).toBeVisible();
    await expect(panel.getByRole('heading', { name: 'No players yet' })).toBeVisible();
    await expect(panel.getByText('Add players from your team’s roster. Each player has to be cleared before they can play.')).toBeVisible();
    await expect(panel.getByRole('link', { name: 'Add players' })).toHaveAttribute('href', addPageUrl(approved.entryId));
    for (const e of [submitted, rejectedNote, rejectedPlain, withdrawn]) {
      await expect(myEntry(page, e.team.name).locator('section.tp-players')).toHaveCount(0);
    }
    // Mobile.
    await page.setViewportSize(MOB);
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '#my-entries .roster-button, #my-entries .grassroots-btn')).toBeGreaterThanOrEqual(44);
    // The data the page drew is the server's: the API list says the same.
    const list = await api('GET', '/users/me/tournament-entries', { token: mgr.token });
    expect((list.body.items as any[]).map((i) => i.status).sort()).toEqual(['approved', 'rejected', 'rejected', 'submitted', 'withdrawn']);
    await page.context().close();
  });

  test('B15: withdraw an approved entry in the page: confirm by keyboard, Keep / Escape change nothing, then every player is released and the team can enter again', async ({ browser }) => {
    test.setTimeout(240_000);
    const { t, te } = await approvedEntry();
    const adult = await playerOnEntry(te, { age: 25 });
    expect((await selfConsent(adult.account, adult.id)).status).toBe(200);
    expect((await uploadAgeProof(adult.account, adult.id, proofPng())).status).toBe(200);
    const minor = await playerOnEntry(te, { age: 15 });
    const given = await guardianApproves(minor);
    const before = [await playerRow(adult.id), await playerRow(minor.id)];
    expect(before[0]).toMatchObject({ emergencyName: EMERGENCY.emergencyName, ageProofStatus: 'submitted', consentStatus: 'given' });
    expect(before[0].ageProofKey).toBeTruthy();
    expect(before[1].guardianPhone).toBeTruthy();
    expect(before[1].withdrawTokenHash).toBeTruthy();

    const page = await signedInWeb(browser, te.manager);
    await page.goto('/grassroots#my-entries');
    const row = myEntry(page, te.team.name);
    const opener = row.getByRole('button', { name: `Withdraw ${te.team.name} from ${t.name}`, exact: true });
    await expect(opener).toBeVisible();

    // Keyboard: Enter on Withdraw opens the confirmation (an inline group, not a modal dialog).
    await opener.focus();
    await page.keyboard.press('Enter');
    const group = row.getByRole('group', { name: 'Confirm withdrawal' });
    await expect(group).toBeVisible();
    await expect(group.getByRole('heading', { name: `Withdraw ${te.team.name} from ${t.name}?` })).toBeVisible();
    await expect(group.getByText(`Its entry in ${t.areaNames[0]} will be removed from the tournament. You can enter again while registration is open.`)).toBeVisible();
    annotate('focus', `after opening the withdraw confirmation, focus is on: ${await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? document.activeElement?.tagName)}`);
    // Escape changes nothing (the confirmation has no Escape handler; the entry is untouched either way).
    await page.keyboard.press('Escape');
    expect(await entryRow(te.entryId)).toMatchObject({ status: 'approved' });
    // Keep entry, by keyboard: the confirmation goes, the entry stays.
    await group.getByRole('button', { name: 'Keep entry' }).focus();
    await page.keyboard.press('Enter');
    await expect(group).toHaveCount(0);
    annotate('focus', `after Keep entry, focus is on: ${await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName)}`);
    expect(await entryRow(te.entryId)).toMatchObject({ status: 'approved' });
    expectReleasedNot(await playerRow(adult.id));
    await expect(row.locator('.tn-entry__row .tn-pill')).toHaveText('Approved');

    // Withdraw for real.
    await opener.click();
    await group.getByRole('button', { name: 'Withdraw entry', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: `${te.team.name} is withdrawn from ${t.name}.` })).toBeVisible();
    await expect(row.locator('.tn-entry__row .tn-pill')).toHaveText('Withdrawn');
    await expect(row.getByRole('button', { name: /^Withdraw / })).toHaveCount(0);
    await expect(row.locator('section.tp-players')).toHaveCount(0);

    // Data: the entry is withdrawn; both players are released in the same step (contact, phone, links), nothing else is lost.
    expect(await entryRow(te.entryId)).toMatchObject({ status: 'withdrawn' });
    for (const p of [adult, minor]) {
      const r = await playerRow(p.id);
      expectReleased(r);
      expect(r.removedAt).toBeNull();
      expect(r.consentStatus).toBe('given');
    }
    await expect.poll(async () => (await playerRow(adult.id)).ageProofKey, { message: 'the proof file pointer goes once the file is deleted' }).toBeNull();
    expect((await playerRow(adult.id)).ageProofStatus).toBe('none');
    // The guardian's withdraw link from before is dead (the registration no longer holds it).
    const dead = await api('POST', '/public/tournament-consent/withdraw', { body: { token: given.withdrawToken } });
    expect([dead.status, dead.body.message]).toEqual([404, MSG.deadLink]);
    expect(await clearanceOf(te, adult.id)).toBe('removed');
    // The team is gone from the public area list.
    const pub = await api('GET', `/public/tournaments/${t.id}/areas/${t.areaIds[0]}/teams`);
    expect(JSON.stringify(pub.body)).not.toContain(te.team.name);

    // It can enter again while registration is open: the same row is submitted again from scratch, in the area chosen now.
    await page.goto(`/grassroots/tournaments/${t.id}/enter?area=${t.areaIds[1]}`);
    await page.getByRole('button', { name: 'Submit entry' }).click();
    await expect(page.getByRole('heading', { name: 'Entry submitted' })).toBeVisible();
    expect(await entryRow(te.entryId)).toMatchObject({ status: 'submitted', areaId: t.areaIds[1], decidedAt: null, decidedByAdminId: null, decisionNote: null, submittedById: te.manager.userId });
    expect(await entryCount(t.id, te.team.id)).toBe(1);
    // Nothing is restored: the players are still without contact details, and once approved again they must be asked again.
    expectReleased(await playerRow(minor.id));
    await approveEntry(t.id, te.entryId);
    expect(await clearanceOf(te, adult.id)).toBe('awaiting_age_proof');
    expect(await clearanceOf(te, minor.id)).toBe('awaiting_age_proof');
    await page.context().close();
  });

  test('B16: withdraw refused once the tournament runs, and while the team is in a fixture; allowed again when the fixture is cancelled', async ({ browser }) => {
    test.setTimeout(180_000);
    // (a) running
    const { t, te } = await approvedEntry();
    const page = await signedInWeb(browser, te.manager);
    await page.goto('/grassroots#my-entries');
    const rowA = myEntry(page, te.team.name);
    await expect(rowA.locator('.tn-pill')).toHaveText('Approved');
    await tournamentAction(t.id, 'start');
    await page.reload();
    await rowA.getByRole('button', { name: `Withdraw ${te.team.name} from ${t.name}`, exact: true }).click();
    await rowA.getByRole('button', { name: 'Withdraw entry', exact: true }).click();
    await expect(page.locator('#my-entries').getByRole('alert').filter({ hasText: MSG.startedNoWithdraw })).toBeVisible();
    await expect(rowA.locator('.tn-entry__row .tn-pill')).toHaveText('Approved');
    expect(await entryRow(te.entryId)).toMatchObject({ status: 'approved' });
    const api409 = await api('DELETE', `/teams/${te.team.id}/tournament-entries/${te.entryId}`, { token: te.manager.token });
    expect([api409.status, api409.body.message]).toEqual([409, MSG.startedNoWithdraw]);
    await page.context().close();

    // (b) in a fixture
    const t2 = await openTournament();
    const one = await teamInTournament(t2);
    const two = await teamInTournament(t2);
    const match = await scheduledMatch(t2, one.entryId, two.entryId);
    const page2 = await signedInWeb(browser, one.manager);
    await page2.goto('/grassroots#my-entries');
    const rowB = myEntry(page2, one.team.name);
    await rowB.getByRole('button', { name: `Withdraw ${one.team.name} from ${t2.name}`, exact: true }).click();
    await rowB.getByRole('button', { name: 'Withdraw entry', exact: true }).click();
    await expect(page2.locator('#my-entries').getByRole('alert').filter({ hasText: MSG.inFixtureNoWithdraw })).toBeVisible();
    expect(await entryRow(one.entryId)).toMatchObject({ status: 'approved' });
    expect((await db().tournamentMatch.findUnique({ where: { id: match.id } })).status).not.toBe('cancelled');
    // A manager of another team cannot withdraw this entry at all: one plain "Not found", nothing changes.
    const intruder = await api('DELETE', `/teams/${one.team.id}/tournament-entries/${one.entryId}`, { token: two.manager.token });
    expect([intruder.status, intruder.body.message]).toEqual([404, MSG.notFound]);
    expect((await api('DELETE', `/teams/${one.team.id}/tournament-entries/${one.entryId}`)).status).toBe(401);
    // Once the match is cancelled the team is no longer "in a fixture": the same button now works.
    expect((await matchAction(await superToken(), t2.id, match.id, 'cancel', { note: 'QA' })).status).toBe(200);
    await rowB.getByRole('button', { name: 'Withdraw entry', exact: true }).click();
    await expect(page2.getByRole('status').filter({ hasText: `${one.team.name} is withdrawn from ${t2.name}.` })).toBeVisible();
    expect(await entryRow(one.entryId)).toMatchObject({ status: 'withdrawn' });
    await page2.context().close();
  });

  test('B17: withdrawn, rejected and decided entries at the API: only submitted or approved can be withdrawn; re-entering needs open registration', async () => {
    const t = await openTournament();
    const mgr = await makeManager();
    const del = (e: { team: { id: string }; entryId: string }) => api('DELETE', `/teams/${e.team.id}/tournament-entries/${e.entryId}`, { token: mgr.token });
    const a = await entryOf(t, mgr, { approve: true });
    expect((await del(a)).status).toBe(204);
    // Withdrawing an entry that is already withdrawn, and one that was rejected: the same plain 404, nothing changes.
    const again = await del(a);
    expect([again.status, again.body.message]).toEqual([404, MSG.notFound]);
    const b = await entryOf(t, mgr);
    expect((await admin(await superToken(), 'POST', `/tournaments/${t.id}/entries/${b.entryId}/reject`, {})).status).toBe(200);
    const rej = await del(b);
    expect([rej.status, rej.body.message]).toEqual([404, MSG.notFound]);
    expect(await entryRow(b.entryId)).toMatchObject({ status: 'rejected' });
    // A withdrawn team can enter again while registration is open, onto the same row, and its earlier decision is wiped.
    const reenter = await enterTeam(mgr, a.team.id, t.id, t.areaIds[1]);
    expect(reenter.status).toBe(201);
    expect(reenter.body.id).toBe(a.entryId);
    expect(await entryRow(a.entryId)).toMatchObject({ status: 'submitted', areaId: t.areaIds[1], decidedAt: null, decidedByAdminId: null });
    // After a withdraw, closing registration makes the same request refuse with the one plain sentence.
    expect((await del(a)).status).toBe(204);
    await tournamentAction(t.id, 'close-registration');
    const closed = await enterTeam(mgr, a.team.id, t.id, t.areaIds[0]);
    expect([closed.status, closed.body.message]).toEqual([403, MSG.cannotEnter]);
    expect(await entryRow(a.entryId)).toMatchObject({ status: 'withdrawn' });
    await tournamentAction(t.id, 'reopen-registration');
    expect((await enterTeam(mgr, a.team.id, t.id, t.areaIds[0])).status).toBe(201);
    // A cancelled tournament withdraws every live entry, and the withdraw route then says "Not found".
    await tournamentAction(t.id, 'cancel');
    expect(await entryRow(a.entryId)).toMatchObject({ status: 'withdrawn' });
    const late = await enterTeam(mgr, a.team.id, t.id, t.areaIds[0]);
    expect([late.status, late.body.message]).toEqual([403, MSG.cannotEnter]);
  });
});

/** The registration still holds its contact details (used to prove a Keep / Escape changed nothing). */
function expectReleasedNot(row: any) {
  expect(row.emergencyName).not.toBeNull();
  expect(row.removedAt).toBeNull();
}

// =====================================================================================================================
// 3. Add players: /grassroots/tournaments/entries/:entryId/players/add
// =====================================================================================================================
test.describe('add players (web)', () => {
  test('B18: signed out: sign-in prompt; not an approved entry of the caller (someone else, submitted, rejected, withdrawn, unknown, under-18, restricted-pending): "Entry not found"', async ({ browser, page }) => {
    test.setTimeout(180_000);
    const { t, te } = await approvedEntry();
    const submitted = await entryOf(t, te.manager);
    const rejected = await entryOf(t, te.manager);
    const withdrawn = await entryOf(t, te.manager);
    expect((await admin(await superToken(), 'POST', `/tournaments/${t.id}/entries/${rejected.entryId}/reject`, {})).status).toBe(200);
    expect((await api('DELETE', `/teams/${withdrawn.team.id}/tournament-entries/${withdrawn.entryId}`, { token: te.manager.token })).status).toBe(204);
    await page.goto(addPageUrl(te.entryId));
    await expect(page.getByRole('heading', { name: 'Add players', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: '← My entries' })).toHaveAttribute('href', '/grassroots#my-entries');
    await expect(page.getByRole('heading', { name: 'Sign in to add players' })).toBeVisible();
    await expect(page.getByText('Only a team’s organiser can add its players. Sign in to carry on.')).toBeVisible();
    await expect(page.locator('.tn-panel').getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', '/login');
    await expect(page.locator('.grassroots-form__lede')).toHaveCount(0);

    const stranger = await makeManager('stranger');
    const teen = await verifiedAccount('teen', 15);
    const pending = await registerViaApi({ age: 15, label: 'pend' });
    const cases: Array<[string, { email: string }, string]> = [
      ['someone else\'s entry', stranger, te.entryId],
      ['own entry, still submitted', te.manager, submitted.entryId],
      ['own entry, rejected', te.manager, rejected.entryId],
      ['own entry, withdrawn', te.manager, withdrawn.entryId],
      ['an id that does not exist', te.manager, randomUUID()],
      ['under-18 confirmed', teen, te.entryId],
      ['restricted-pending minor', pending, te.entryId],
    ];
    for (const [what, who, entryId] of cases) {
      const p = await signedInWeb(browser, who);
      await p.goto(addPageUrl(entryId));
      await expect(p.getByRole('heading', { name: 'Entry not found' }), what).toBeVisible();
      await expect(p.getByText('This entry may not be approved, or the link may be wrong.')).toBeVisible();
      await expect(p.getByRole('link', { name: 'Back to my entries' })).toHaveAttribute('href', '/grassroots#my-entries');
      await expect(p.getByRole('button', { name: /^Add / })).toHaveCount(0);
      await p.context().close();
    }
    expect(await db().tournamentPlayer.count({ where: { entryId: te.entryId } })).toBe(0);
  });

  test('B19: loading, load error with Try again, an empty roster, and "Show more" (error, then retry)', async ({ browser }) => {
    test.setTimeout(180_000);
    const { te } = await approvedEntry();
    const ros = await rosterOnly(te, 25);
    const page = await signedInWeb(browser, te.manager);
    const open = await hold(page, 'GET', /^\/users\/me\/tournament-entries$/);
    await page.goto(addPageUrl(te.entryId), { waitUntil: 'commit' });
    await expect(page.getByRole('status').filter({ hasText: 'Loading the roster…' })).toHaveCount(1);
    open();
    await expect(rowFor(page, ros.username)).toBeVisible();
    await expect(page.locator('.grassroots-form__lede')).toContainText(te.team.name);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    const members = /^\/teams\/[^/]+\/members$/;
    const broken = await breakApi(page, 'GET', members);
    await page.goto(addPageUrl(te.entryId));
    await expect(page.getByText('Couldn’t load the roster. Please try again shortly.')).toBeVisible();
    broken.fix();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(rowFor(page, ros.username)).toBeVisible();
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    // "Show more": the first page of the real roster is given a next page; the next page fails once, then answers empty.
    let more = 0;
    await page.route(
      (u) => isApi(u, members),
      async (route) => {
        const req = route.request();
        if (req.method() !== 'GET') return route.fallback();
        const origin = req.headers()['origin'] ?? '*';
        if (new URL(req.url()).searchParams.has('cursor')) {
          more += 1;
          const headers = { 'access-control-allow-origin': origin };
          if (more === 1) return route.fulfill({ status: 500, headers, contentType: 'application/json', body: JSON.stringify({ message: 'Qa forced failure' }) });
          return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ items: [], count: 0, nextCursor: null }) });
        }
        const res = await route.fetch();
        const body = await res.json();
        body.nextCursor = 'qa-cursor';
        await route.fulfill({ response: res, json: body });
      },
    );
    await page.goto(addPageUrl(te.entryId));
    await expect(rowFor(page, ros.username)).toBeVisible();
    await page.getByRole('button', { name: 'Show more' }).click();
    await expect(page.getByText('We couldn’t load more of the roster.')).toBeVisible();
    await expect(rowFor(page, ros.username)).toBeVisible(); // the rows already shown stay
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('That’s everyone on the roster.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    // An empty roster: "Nobody left to add".
    const bare = await teamInTournament((await openTournament()));
    const p2 = await signedInWeb(browser, bare.manager);
    await p2.goto(addPageUrl(bare.entryId));
    await expect(p2.getByRole('heading', { name: 'Nobody left to add' })).toBeVisible();
    await expect(p2.getByText('Everyone on your team’s roster is already registered for this tournament.')).toBeVisible();
    await expect(p2.getByRole('link', { name: 'Back to players' })).toHaveAttribute('href', '/grassroots#my-entries');
    await p2.context().close();
    await page.context().close();
  });

  test('B20: add an adult and an under-18 player from the roster: same form on every row, guardian phone stored and never returned, guardian emailed, chips in My entries (390 then 1280)', async ({ browser }) => {
    test.setTimeout(300_000);
    const { t, te } = await approvedEntry();
    const adult = await rosterOnly(te, 25, 'adl');
    const minor = await rosterOnly(te, 15, 'kid');
    const adult2 = await rosterOnly(te, 22, 'adl');
    const minor2 = await rosterOnly(te, 16, 'kid');

    // ---- 390px first: the roster rows, the inputs and the buttons.
    const page = await signedInWeb(browser, te.manager, MOB);
    await page.goto(addPageUrl(te.entryId));
    await expect(page.getByRole('heading', { name: 'Add players', level: 1 })).toBeVisible();
    await expect(page.locator('.grassroots-form__lede')).toHaveText(`${t.name} · ${te.team.name}`);
    await expect(page.getByText('Choose players from your team’s roster.')).toBeVisible();
    for (const who of [adult, minor, adult2, minor2]) await expect(rowFor(page, who.username)).toBeVisible();
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.tp-add-form .roster-button, .tp-add-form__input, .tn-back')).toBeGreaterThanOrEqual(44);
    await page.setViewportSize(DESK);

    // ---- The form is drawn the same on every row: the page cannot tell who is under 18.
    const formText = async (r: Locator) => (await r.locator('.tp-add-form').innerText()).replace(/\s+/g, ' ').trim();
    const adultForm = await formText(rowFor(page, adult.username));
    expect(adultForm).toContain('Guardian’s phone number (optional)');
    expect(adultForm).toContain('Only needed if the player has a guardian.');
    expect(await formText(rowFor(page, minor.username))).toBe(adultForm);
    await expect(rowFor(page, minor.username).getByLabel('Guardian’s phone number (optional)')).toHaveAttribute('maxlength', '30');

    // ---- An adult, with a phone typed by mistake: added, the phone ignored.
    const adultRow = rowFor(page, adult.username);
    await adultRow.getByLabel('Guardian’s phone number (optional)').fill(PHONE);
    await adultRow.getByRole('button', { name: `Add ${adult.username}`, exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: `${adult.username} has been added.` })).toBeVisible();
    await expect(adultRow.locator('.tp-chip--added')).toHaveText('Added');
    await expect(adultRow.getByRole('button', { name: /^Add / })).toHaveCount(0);
    const adultDb = await db().tournamentPlayer.findFirst({ where: { tournamentId: t.id, userId: adult.userId } });
    expect(adultDb).toMatchObject({ entryId: te.entryId, addedById: te.manager.userId, consentBy: 'self', consentStatus: 'none', guardianPhone: null, removedAt: null });
    expect(emailsFor(adult.email, 'guardian-tournament-consent')).toHaveLength(0);
    expect(await clearanceOf(te, adultDb.id)).toBe('awaiting_age_proof');

    // ---- A minor, with the guardian's phone: stored, the guardian is emailed.
    const minorRow = rowFor(page, minor.username);
    await minorRow.getByLabel('Guardian’s phone number (optional)').fill(PHONE);
    await minorRow.getByRole('button', { name: `Add ${minor.username}`, exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: `${minor.username} has been added.` })).toBeVisible();
    await expect(minorRow.locator('.tp-chip--added')).toHaveText('Added');
    const minorDb = await db().tournamentPlayer.findFirst({ where: { tournamentId: t.id, userId: minor.userId } });
    expect(minorDb).toMatchObject({ entryId: te.entryId, consentBy: 'guardian', consentStatus: 'pending', guardianPhone: PHONE, removedAt: null });
    expect(minorDb.consentTokenHash).toBeTruthy();
    const days = (minorDb.consentTokenExpiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(13);
    expect(days).toBeLessThan(15);
    const mail = await consentEmail(minor.guardianEmail!);
    expect(mail.mail.data).toMatchObject({ childName: `@${minor.username}`, tournamentName: t.name, teamName: te.team.name });
    expect(new URL(mail.link).pathname).toBe('/guardian-consent/tournament');
    expect(new URL(mail.link).hash).toMatch(/^#token=/);
    expect(guardianMails(minor.guardianEmail!)).toHaveLength(1);

    // ---- Two more, by the API, to prove what comes back never carries the phone.
    const viaApi = await addPlayer(te.manager, te.team.id, te.entryId, minor2.userId, PHONE);
    expect(viaApi.status).toBe(201);
    expect(Object.keys(viaApi.body).sort()).toEqual(['clearance', 'id', 'publicName', 'username']);
    expect(leaksPhone(viaApi.body)).toBe(false);
    const sup = await superToken();
    const sweeps = await Promise.all([
      api('GET', `/teams/${te.team.id}/tournament-entries/${te.entryId}/players`, { token: te.manager.token }),
      api('GET', '/users/me/tournament-entries', { token: te.manager.token }),
      api('GET', `/teams/${te.team.id}/members`, { token: te.manager.token }),
      api('GET', '/users/me/tournament-players', { token: minor.token }),
      api('GET', '/users/me/tournament-players', { token: adult.token }),
      api('GET', `/public/tournaments/${t.id}/teams/${te.team.id}/players`),
      admin(sup, 'GET', `/tournaments/${t.id}/entries/${te.entryId}/players`),
      admin(sup, 'GET', `/tournaments/${t.id}/entries`),
    ]);
    sweeps.forEach((r, i) => {
      expect(r.status, `read ${i}`).toBe(200);
      expect(leaksPhone(r.body), `read ${i} carries the guardian phone`).toBe(false);
    });
    expect(await playerRow(viaApi.body.id as string)).toMatchObject({ guardianPhone: PHONE });

    // ---- Add the last adult; with everyone registered the list gives way to "Nobody left to add".
    await rowFor(page, adult2.username).getByRole('button', { name: `Add ${adult2.username}`, exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: `${adult2.username} has been added.` })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Nobody left to add' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to players' })).toBeVisible();

    // ---- The Players panel under the approved entry: every player waits for a proof first; the count line; at 390 too.
    await page.goto('/grassroots#my-entries');
    const panel = myEntry(page, te.team.name).locator('section.tp-players');
    await expect(panel.locator('.tn-count')).toHaveText('0 of 4 players cleared');
    for (const who of [adult, minor, adult2, minor2]) {
      const r = panel.locator('li.tp-row').filter({ hasText: who.username });
      await expect(r.locator('.tp-chip')).toHaveText('Awaiting age proof');
      await expect(r.getByRole('button', { name: `Remove ${who.username}`, exact: true })).toBeVisible();
    }
    await expect(panel.getByRole('link', { name: 'Add players' })).toHaveAttribute('href', addPageUrl(te.entryId));
    await page.setViewportSize(MOB);
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.tp-players .roster-button, .tp-players .grassroots-btn')).toBeGreaterThanOrEqual(44);
    await page.context().close();
  });

  test('B21: "You can’t add this player." for someone too old and for someone already registered on another team; nothing is created', async ({ browser }) => {
    test.setTimeout(240_000);
    const t = await openTournament();
    const mine = await teamInTournament(t);
    const other = await teamInTournament(t);
    const old = await rosterOnly(mine, 40, 'old');
    const shared = await verifiedAccount('shr', 25);
    await rosterJoin(mine.manager, mine.team.id, shared);
    await rosterJoin(other.manager, other.team.id, shared);
    const first = await addPlayer(other.manager, other.team.id, other.entryId, shared.userId);
    expect(first.status).toBe(201);

    const page = await signedInWeb(browser, mine.manager);
    await page.goto(addPageUrl(mine.entryId));
    for (const who of [old, shared]) {
      const r = rowFor(page, who.username);
      await r.getByRole('button', { name: `Add ${who.username}`, exact: true }).click();
      await expect(r.getByRole('alert').filter({ hasText: MSG.cannotAdd })).toBeVisible();
      await expect(r.locator('.tp-chip--added')).toHaveCount(0);
    }
    await expect(page.getByRole('status').filter({ hasText: 'has been added.' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Nobody left to add' })).toHaveCount(0);
    expect(await playerCount(old.userId)).toBe(0);
    expect(await db().tournamentPlayer.count({ where: { userId: shared.userId } })).toBe(1);
    expect((await db().tournamentPlayer.findFirst({ where: { userId: shared.userId } })).entryId).toBe(other.entryId);
    await page.context().close();
  });

  test('B22: the add route refuses with the one plain sentence (not on the roster, only asked, blocked, suspended, too old, left the roster, already added, unknown) and validates the body', async () => {
    test.setTimeout(240_000);
    const { te } = await approvedEntry();
    const mgr = te.manager;
    const refused = async (userId: string, why: string) => {
      const r = await addPlayer(mgr, te.team.id, te.entryId, userId);
      expect([r.status, r.body.message], why).toEqual([403, MSG.cannotAdd]);
    };
    const stranger = await verifiedAccount('str', 25);
    await refused(stranger.userId, 'not on the roster');
    expect(await playerCount(stranger.userId)).toBe(0);

    const asked = await verifiedAccount('ask', 25);
    expect((await api('POST', `/teams/${te.team.id}/join-requests`, { token: asked.token })).status).toBe(201);
    await refused(asked.userId, 'asked to join, not approved');
    expect(await playerCount(asked.userId)).toBe(0);

    const blocked = await rosterOnly(te, 25, 'blk');
    expect((await api('POST', `/users/${blocked.userId}/block`, { token: mgr.token, body: {} })).status).toBe(200);
    await refused(blocked.userId, 'blocked');
    expect(await playerCount(blocked.userId)).toBe(0);

    const suspended = await rosterOnly(te, 25, 'sus');
    // DB WORKAROUND: an account that is not active (suspended) stays on the roster row; no product route is needed to reach the check.
    await db().user.update({ where: { id: suspended.userId }, data: { accountStatus: 'suspended' } });
    await refused(suspended.userId, 'not active');
    expect(await playerCount(suspended.userId)).toBe(0);

    const tooOld = await rosterOnly(te, 40, 'old');
    await refused(tooOld.userId, 'too old on the start date');
    expect(await playerCount(tooOld.userId)).toBe(0);

    const left = await rosterOnly(te, 25, 'lft');
    expect((await api('DELETE', `/teams/${te.team.id}/members/${left.userId}`, { token: mgr.token })).status).toBe(204);
    await refused(left.userId, 'left the roster');
    expect(await playerCount(left.userId)).toBe(0);

    await refused(randomUUID(), 'unknown person');

    const once = await rosterOnly(te, 25, 'one');
    expect((await addPlayer(mgr, te.team.id, te.entryId, once.userId)).status).toBe(201);
    await refused(once.userId, 'already registered');
    expect(await playerCount(once.userId)).toBe(1);

    // Body validation: a bad id, a bad phone, a phone longer than the limit. Nothing is created.
    const spare = await rosterOnly(te, 25, 'spr');
    const badId = await api('POST', `/teams/${te.team.id}/tournament-entries/${te.entryId}/players`, { token: mgr.token, body: { userId: 'nope' } });
    expect(badId.status).toBe(400);
    const badPhone = await addPlayer(mgr, te.team.id, te.entryId, spare.userId, 'abc');
    expect(badPhone.status).toBe(400);
    expect(JSON.stringify(badPhone.body.message)).toContain('guardianPhone must look like a phone number');
    const longPhone = await addPlayer(mgr, te.team.id, te.entryId, spare.userId, '+234 803 555 0101 0101 0101 0101 0101');
    expect(longPhone.status).toBe(400);
    expect(await playerCount(spare.userId)).toBe(0);
  });

  test('B23: a guardian phone that is not a phone number is refused in the row with the server\'s words; the field stops at 30 characters', async ({ browser }) => {
    const { te } = await approvedEntry();
    const kid = await rosterOnly(te, 15, 'kid');
    const page = await signedInWeb(browser, te.manager);
    await page.goto(addPageUrl(te.entryId));
    const r = rowFor(page, kid.username);
    const input = r.getByLabel('Guardian’s phone number (optional)');
    await input.fill('abc');
    await r.getByRole('button', { name: `Add ${kid.username}`, exact: true }).click();
    await expect(r.getByRole('alert').filter({ hasText: 'guardianPhone must look like a phone number' })).toBeVisible();
    expect(await playerCount(kid.userId)).toBe(0);
    expect(guardianMails(kid.guardianEmail!)).toHaveLength(0);
    // The field itself: 40 digits typed, 30 kept.
    await input.fill('');
    await input.pressSequentially('1'.repeat(40));
    await expect(input).toHaveValue('1'.repeat(30));
    // Corrected, it works (and the old error is gone once the add is tried again).
    await input.fill(PHONE);
    await r.getByRole('button', { name: `Add ${kid.username}`, exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: `${kid.username} has been added.` })).toBeVisible();
    await expect(r.getByRole('alert')).toHaveCount(0);
    expect(await db().tournamentPlayer.findFirst({ where: { userId: kid.userId } })).toMatchObject({ guardianPhone: PHONE });
    await page.context().close();
  });

  test('B24: add a minor whose guardian said no recently: added, but no email, and the page says why', async ({ browser }) => {
    test.setTimeout(240_000);
    const { te } = await approvedEntry();
    const kid = await playerOnEntry(te, { age: 15, label: 'kid' });
    const first = await consentEmail(kid.account.guardianEmail!);
    expect((await api('POST', '/public/tournament-consent/decline', { body: { token: first.token } })).status).toBe(200);
    expect(await clearanceOf(te, kid.id)).toBe('consent_withdrawn');
    // The manager removes the player and adds them again from the page.
    expect((await api('DELETE', `/teams/${te.team.id}/tournament-entries/${te.entryId}/players/${kid.id}`, { token: te.manager.token })).status).toBe(204);
    const page = await signedInWeb(browser, te.manager);
    await page.goto(addPageUrl(te.entryId));
    const r = rowFor(page, kid.account.username);
    await r.getByRole('button', { name: `Add ${kid.account.username}`, exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: `${kid.account.username} has been added.` })).toBeVisible();
    await expect(r.getByRole('alert').filter({ hasText: MSG.guardianSaidNo })).toBeVisible();
    // The row was added again (same registration), without a link, and the guardian got no second email.
    const row = await playerRow(kid.id);
    expect(row).toMatchObject({ removedAt: null, consentStatus: 'none', consentTokenHash: null });
    expect(guardianMails(kid.account.guardianEmail!)).toHaveLength(1);
    expect(await clearanceOf(te, kid.id)).toBe('awaiting_age_proof');
    await page.context().close();
  });

  test('B25: the daily limit of requests to one guardian address: the player is added, no email goes out, and the page says to try tomorrow', async ({ browser }) => {
    test.setTimeout(240_000);
    const { te } = await approvedEntry();
    const kid = await playerOnEntry(te, { age: 15, label: 'kid' });
    const guardian = kid.account.guardianEmail!;
    const del = () => api('DELETE', `/teams/${te.team.id}/tournament-entries/${te.entryId}/players/${kid.id}`, { token: te.manager.token });
    // Remove and add again until the address has had its share of new requests (5 a day, counted across every roster and tournament).
    let capped = false;
    for (let i = 0; i < 7 && !capped; i += 1) {
      expect((await del()).status).toBe(204);
      const res = await addPlayer(te.manager, te.team.id, te.entryId, kid.account.userId, PHONE);
      expect(res.status).toBe(201);
      if (res.body.notice) {
        expect(res.body.notice).toBe(MSG.guardianTooOften);
        capped = true;
      }
    }
    expect(capped, 'the daily cap was reached within 7 adds').toBe(true);
    const mailsAtCap = guardianMails(guardian).length;
    expect(await playerRow(kid.id)).toMatchObject({ removedAt: null, consentStatus: 'none', consentTokenHash: null });
    // Now the page: remove, add from the screen, the same answer.
    expect((await del()).status).toBe(204);
    const page = await signedInWeb(browser, te.manager);
    await page.goto(addPageUrl(te.entryId));
    const r = rowFor(page, kid.account.username);
    await r.getByRole('button', { name: `Add ${kid.account.username}`, exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: `${kid.account.username} has been added.` })).toBeVisible();
    await expect(r.getByRole('alert').filter({ hasText: MSG.guardianTooOften })).toBeVisible();
    expect(guardianMails(guardian)).toHaveLength(mailsAtCap);
    // The page sent no phone this time, so none is stored; the earlier one went with the removal.
    expect(await playerRow(kid.id)).toMatchObject({ removedAt: null, consentStatus: 'none', guardianPhone: null });
    await page.context().close();
  });

  test('B26: a minor whose guardian cannot be asked yet: added, no email, "This player’s guardian can’t be asked yet."', async ({ browser }) => {
    const { te } = await approvedEntry();
    const kid = await rosterOnly(te, 15, 'kid');
    // DB WORKAROUND: a vetted admin's "withhold guardian notices" mark is put on the child (the roster still lists the child, but the guardian may not be asked).
    await db().guardianNoticeWithhold.create({ data: { userId: kid.userId, setByAdminId: (await staff('superadmin', { vetted: true })).id, reason: 'Q2 QA test mark' } });
    const page = await signedInWeb(browser, te.manager);
    await page.goto(addPageUrl(te.entryId));
    const r = rowFor(page, kid.username);
    await r.getByRole('button', { name: `Add ${kid.username}`, exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: `${kid.username} has been added.` })).toBeVisible();
    await expect(r.getByRole('alert').filter({ hasText: MSG.guardianCantBeAsked })).toBeVisible();
    const row = await db().tournamentPlayer.findFirst({ where: { userId: kid.userId } });
    expect(row).toMatchObject({ consentBy: 'guardian', consentStatus: 'none', consentTokenHash: null });
    expect(guardianMails(kid.guardianEmail!)).toHaveLength(0);
    await page.context().close();
  });

  test('B27: once the tournament runs players cannot be added (page and API); a player added before can still be removed', async ({ browser }) => {
    test.setTimeout(240_000);
    const { t, te } = await approvedEntry();
    const adult = await playerOnEntry(te, { age: 25 });
    const waiting = await rosterOnly(te, 25, 'wtg');
    await tournamentAction(t.id, 'start');

    const page = await signedInWeb(browser, te.manager);
    await page.goto(addPageUrl(te.entryId));
    await expect(page.getByRole('alert').filter({ hasText: MSG.startedPlayers })).toBeVisible();
    const r = rowFor(page, waiting.username);
    await expect(r.getByRole('button', { name: `Add ${waiting.username}`, exact: true })).toBeDisabled();
    await expect(r.getByLabel('Guardian’s phone number (optional)')).toBeDisabled();
    const api403 = await addPlayer(te.manager, te.team.id, te.entryId, waiting.userId);
    expect([api403.status, api403.body.message]).toEqual([403, MSG.cannotAdd]);
    expect(await playerCount(waiting.userId)).toBe(0);

    // The Players panel: no "Add players" link, the players stay listed and can be removed.
    await page.goto('/grassroots#my-entries');
    const panel = myEntry(page, te.team.name).locator('section.tp-players');
    await expect(panel.getByRole('link', { name: 'Add players' })).toHaveCount(0);
    await expect(panel.locator('li.tp-row').filter({ hasText: adult.account.username })).toBeVisible();
    await panel.getByRole('button', { name: `Remove ${adult.account.username}`, exact: true }).click();
    await panel.getByRole('button', { name: `Yes, remove ${adult.account.username}`, exact: true }).click();
    await expect(panel.locator('li.tp-row')).toHaveCount(0);
    await expect(panel.getByText(MSG.startedPlayers)).toBeVisible(); // the empty state now names why nobody can be added
    expect((await playerRow(adult.id)).removedAt).not.toBeNull();
    await page.context().close();
  });

  test('B28: who may use the add, list, remove routes: signed out, not the team\'s organiser, under-18 owner, restricted-pending owner, unverified email, entry not approved', async () => {
    test.setTimeout(240_000);
    const { t, te } = await approvedEntry();
    const person = await rosterOnly(te, 25, 'ppl');
    const base = `/teams/${te.team.id}/tournament-entries/${te.entryId}/players`;
    const add = (token: string | undefined, path = base, userId = person.userId) => api('POST', path, { token, body: { userId } });
    expect((await add(undefined)).status).toBe(401);
    expect((await api('GET', base)).status).toBe(401);

    const stranger = await makeManager('stranger');
    const notOrganiser = await add(stranger.token);
    expect([notOrganiser.status, notOrganiser.body.message]).toEqual([403, MSG.cannotAdd]);
    const list = await api('GET', base, { token: stranger.token });
    expect([list.status, list.body.message]).toEqual([404, MSG.notFound]);

    // DB WORKAROUND: teams handed to an under-18 and to a restricted-pending minor (a minor cannot register a team).
    const teen = await verifiedAccount('teenown', 15);
    const teenTeam = await makeTeam(te.manager);
    const teenEntry = await enterTeam(te.manager, teenTeam.id, t.id, t.areaIds[0]);
    expect(teenEntry.status).toBe(201); // entered while the adult still owned it
    await approveEntry(t.id, teenEntry.body.id);
    await db().grassrootsTeam.update({ where: { id: teenTeam.id }, data: { createdById: teen.userId } });
    const underEighteen = await add(teen.token, `/teams/${teenTeam.id}/tournament-entries/${teenEntry.body.id}/players`);
    expect([underEighteen.status, underEighteen.body.message]).toEqual([403, MSG.cannotAdd]);

    const pending = await registerViaApi({ age: 15, label: 'pendown' });
    const pendTeam = await makeTeam(te.manager);
    const pendEntry = await enterTeam(te.manager, pendTeam.id, t.id, t.areaIds[0]);
    await approveEntry(t.id, pendEntry.body.id);
    await db().grassrootsTeam.update({ where: { id: pendTeam.id }, data: { createdById: pending.userId } });
    const restricted = await add(pending.accessToken, `/teams/${pendTeam.id}/tournament-entries/${pendEntry.body.id}/players`);
    expect(restricted.status).toBe(403);
    expect(restricted.body).toMatchObject({ code: 'guardian_consent_pending', message: MSG.consentPending });

    // An entry that is only submitted cannot take players.
    const submitted = await entryOf(t, te.manager);
    const early = await add(te.manager.token, `/teams/${submitted.team.id}/tournament-entries/${submitted.entryId}/players`);
    expect([early.status, early.body.message]).toEqual([403, MSG.cannotAdd]);

    // DB WORKAROUND: an unverified email address (every sign-up path verifies it).
    const unver = await makeManager('unver');
    const unverTeam = await entryOf(t, unver, { approve: true });
    const target = await verifiedAccount('tgt', 25);
    await rosterJoin(unver, unverTeam.team.id, target);
    await db().user.update({ where: { id: unver.userId }, data: { verificationStatus: 'unverified' } });
    const unv = await add(unver.token, `/teams/${unverTeam.team.id}/tournament-entries/${unverTeam.entryId}/players`, target.userId);
    expect(unv.status).toBe(403);
    expect(unv.body).toMatchObject({ code: 'email_verification_required', message: MSG.verifyEmail });

    for (const id of [person.userId, target.userId]) expect(await playerCount(id)).toBe(0);
    // The organiser can still do it: the person was only ever refused for the right reason.
    expect((await add(te.manager.token)).status).toBe(201);
    expect(await playerCount(person.userId)).toBe(1);
    // Removing: not the organiser, signed out, someone else's registration.
    const reg = (await db().tournamentPlayer.findFirst({ where: { userId: person.userId } })).id;
    expect((await api('DELETE', `${base}/${reg}`)).status).toBe(401);
    const del404 = await api('DELETE', `${base}/${reg}`, { token: stranger.token });
    expect([del404.status, del404.body.message]).toEqual([404, MSG.notFound]);
    expect((await playerRow(reg)).removedAt).toBeNull();
  });
});

// =====================================================================================================================
// 4. The Players panel under an approved entry: remove, send the guardian link again, every clearance chip
// =====================================================================================================================
test.describe('players panel (web)', () => {
  test('B29: remove a player: confirm by keyboard, Keep / Escape change nothing, then the contact, phone, links and proof are gone', async ({ browser }) => {
    test.setTimeout(240_000);
    const { t, te } = await approvedEntry();
    const adult = await playerOnEntry(te, { age: 25, label: 'adl' });
    expect((await selfConsent(adult.account, adult.id)).status).toBe(200);
    expect((await uploadAgeProof(adult.account, adult.id, proofPng())).status).toBe(200);
    const keeper = await playerOnEntry(te, { age: 22, label: 'kpr' });
    expect((await selfConsent(keeper.account, keeper.id)).status).toBe(200);
    const kid = await playerOnEntry(te, { age: 15, label: 'kid' });
    const rev = await reviewer();
    const queue = async () => ((await admin(rev.token, 'GET', `/tournaments/age-proofs?tournamentId=${t.id}`)).body.items as any[]).map((i) => i.playerId);
    expect(await queue()).toContain(adult.id);
    const kidBefore = await playerRow(kid.id);
    expect(kidBefore.guardianPhone).toBeTruthy();
    expect(kidBefore.consentTokenHash).toBeTruthy();
    const kidLink = await consentEmail(kid.account.guardianEmail!);

    const page = await signedInWeb(browser, te.manager);
    await page.goto('/grassroots#my-entries');
    const panel = myEntry(page, te.team.name).locator('section.tp-players');
    const rowOf = (who: PlayerOnEntryLike) => panel.locator('li.tp-row').filter({ hasText: who.account.username });
    await expect(panel.locator('.tn-count')).toHaveText('0 of 3 players cleared');
    const removeBtn = panel.getByRole('button', { name: `Remove ${adult.account.username}`, exact: true });

    // Keyboard: Enter opens the confirmation in the row; Escape changes nothing; Keep (Enter) puts the row back.
    await removeBtn.focus();
    await page.keyboard.press('Enter');
    await expect(panel.getByRole('button', { name: `Yes, remove ${adult.account.username}`, exact: true })).toBeVisible();
    await expect(removeBtn).toHaveCount(0);
    await expect(panel.getByRole('button', { name: `Remove ${keeper.account.username}`, exact: true })).toBeVisible(); // other rows are untouched
    annotate('focus', `after opening the remove confirmation, focus is on: ${await page.evaluate(() => document.activeElement?.textContent ?? document.activeElement?.tagName)}`);
    await page.keyboard.press('Escape');
    expect((await playerRow(adult.id)).removedAt).toBeNull();
    await rowOf(adult).getByRole('button', { name: 'Keep', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(removeBtn).toBeVisible();
    annotate('focus', `after Keep, focus is on: ${await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName)}`);
    expect(await playerRow(adult.id)).toMatchObject({ removedAt: null, emergencyName: EMERGENCY.emergencyName, ageProofStatus: 'submitted' });

    // Remove for real.
    await removeBtn.click();
    await panel.getByRole('button', { name: `Yes, remove ${adult.account.username}`, exact: true }).click();
    await expect(rowOf(adult)).toHaveCount(0);
    await expect(panel.locator('.tn-count')).toHaveText('0 of 2 players cleared');
    const gone = await playerRow(adult.id);
    expect(gone.removedAt).not.toBeNull();
    expectReleased(gone);
    expect(gone.ageProofStatus).toBe('none');
    expect(gone.consentStatus).toBe('given');
    expect(gone.consentGivenAt).not.toBeNull(); // the consent record is kept for the audit
    await expect.poll(async () => (await playerRow(adult.id)).ageProofKey).toBeNull();
    expect(await queue()).not.toContain(adult.id); // it left the reviewers' queue
    // The other player of the entry is exactly as it was.
    expect(await playerRow(keeper.id)).toMatchObject({ removedAt: null, emergencyName: EMERGENCY.emergencyName });

    // An under-18 whose guardian has not answered: removing kills the link in the guardian's email and clears the phone.
    await rowOf(kid).getByRole('button', { name: `Remove ${kid.account.username}`, exact: true }).click();
    await rowOf(kid).getByRole('button', { name: `Yes, remove ${kid.account.username}`, exact: true }).click();
    await expect(rowOf(kid)).toHaveCount(0);
    const kidAfter = await playerRow(kid.id);
    expect(kidAfter.removedAt).not.toBeNull();
    expectReleased(kidAfter);
    const dead = await guardianApprove(kidLink.token);
    expect([dead.status, dead.body.message]).toEqual([404, MSG.deadLink]);
    expect(await playerRow(kid.id)).toMatchObject({ consentStatus: 'pending' }); // a dead link changes nothing
    expect(guardianMails(kid.account.guardianEmail!)).toHaveLength(1);

    // Add the removed minor again: the same registration is reused and starts from scratch with a new link.
    const again = await addPlayer(te.manager, te.team.id, te.entryId, kid.account.userId, PHONE);
    expect(again.status).toBe(201);
    expect(again.body.id).toBe(kid.id);
    const fresh = await playerRow(kid.id);
    expect(fresh).toMatchObject({ removedAt: null, consentStatus: 'pending', guardianPhone: PHONE });
    expect(fresh.consentTokenHash).not.toBe(kidBefore.consentTokenHash);
    expect((await consentEmail(kid.account.guardianEmail!, 2)).token).not.toBe(kidLink.token);

    // Removing again, a player who is not on the entry, or after the tournament is over, is refused and changes nothing.
    const base = `/teams/${te.team.id}/tournament-entries/${te.entryId}/players`;
    const twice = await api('DELETE', `${base}/${adult.id}`, { token: te.manager.token });
    expect([twice.status, twice.body.message]).toEqual([404, MSG.notFound]);
    await tournamentAction(t.id, 'cancel');
    const over = await api('DELETE', `${base}/${keeper.id}`, { token: te.manager.token });
    expect([over.status, over.body.message]).toEqual([409, MSG.playersClosed]);
    expect((await playerRow(keeper.id)).removedAt).toBeNull();
    await page.context().close();
  });

  test('B30: "Send the guardian link again": a new email, the old link dies, the new one works; someone else cannot ask for it (2 resend calls)', async ({ browser }) => {
    test.setTimeout(240_000);
    const { te } = await approvedEntry();
    const kid = await playerOnEntry(te, { age: 15, label: 'kid' });
    const rev = await reviewer();
    expect((await uploadAgeProof(kid.account, kid.id, proofPng())).status).toBe(200);
    expect((await approveProof(rev, kid.id)).status).toBe(200);
    expect(await clearanceOf(te, kid.id)).toBe('awaiting_guardian');
    const first = await consentEmail(kid.account.guardianEmail!);
    const hashBefore = (await playerRow(kid.id)).consentTokenHash;

    const page = await signedInWeb(browser, te.manager);
    await page.goto('/grassroots#my-entries');
    const panel = myEntry(page, te.team.name).locator('section.tp-players');
    const row = panel.locator('li.tp-row').filter({ hasText: kid.account.username });
    await expect(row.locator('.tp-chip')).toHaveText('Awaiting guardian');
    const resend = row.getByRole('button', { name: `Send the guardian link again for ${kid.account.username}`, exact: true });
    await expect(resend).toHaveText('Send the guardian link again');
    await resend.click(); // resend call 1 of 2
    await expect(row.getByRole('status').filter({ hasText: 'We’ve emailed the guardian a new link. The old link no longer works.' })).toBeVisible();
    const second = await consentEmail(kid.account.guardianEmail!, 2);
    expect(second.token).not.toBe(first.token);
    expect(second.mail.data).toMatchObject({ childName: `@${kid.account.username}` });
    const hashAfter = (await playerRow(kid.id)).consentTokenHash;
    expect(hashAfter).toBeTruthy();
    expect(hashAfter).not.toBe(hashBefore);
    const old = await guardianApprove(first.token);
    expect([old.status, old.body.message]).toEqual([404, MSG.deadLink]);
    const view = await api('GET', '/public/tournament-consent', { headers: { 'x-consent-token': second.token } });
    expect(view.status).toBe(200);
    expect(JSON.stringify(view.body)).toContain(te.team.name);
    expect(await playerRow(kid.id)).toMatchObject({ consentStatus: 'pending' }); // opening a link changes nothing

    // Mobile: the button wraps inside the row and stays a 44px target.
    await page.setViewportSize(MOB);
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.tp-players .roster-button')).toBeGreaterThanOrEqual(44);
    await page.context().close();

    // Someone who does not run the team cannot ask for it (resend call 2 of 2): one plain "Not found", nothing sent, nothing changed.
    const stranger = await makeManager('stranger');
    const res = await api('POST', `/teams/${te.team.id}/tournament-entries/${te.entryId}/players/${kid.id}/resend-consent`, { token: stranger.token });
    expect([res.status, res.body.message]).toEqual([404, MSG.notFound]);
    expect(guardianMails(kid.account.guardianEmail!)).toHaveLength(2);
    expect((await playerRow(kid.id)).consentTokenHash).toBe(hashAfter);
    expect((await api('GET', '/public/tournament-consent', { headers: { 'x-consent-token': second.token } })).status).toBe(200);
  });

  test('B31: the Players panel loads with a loading state, an error with Try again, and an empty state with the Add players link', async ({ browser }) => {
    const { te } = await approvedEntry();
    const page = await signedInWeb(browser, te.manager);
    const list = /^\/teams\/[^/]+\/tournament-entries\/[^/]+\/players$/;
    const open = await hold(page, 'GET', list);
    await page.goto('/grassroots#my-entries', { waitUntil: 'commit' });
    await expect(page.getByRole('status').filter({ hasText: 'Loading the players…' })).toHaveCount(1);
    open();
    const panel = myEntry(page, te.team.name).locator('section.tp-players');
    await expect(panel.getByRole('heading', { name: 'No players yet' })).toBeVisible();
    await expect(panel.getByText('A player can play once they are cleared. A player is cleared when their age proof and approval are done.')).toBeVisible();
    // Nobody to count, so there is no count line: the heading above already says there are no players.
    await expect(panel.locator('.tn-count')).toHaveCount(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    const broken = await breakApi(page, 'GET', list);
    await page.reload();
    await expect(panel.getByRole('alert').filter({ hasText: 'Couldn’t load the players. Please try again shortly.' })).toBeVisible();
    await expect(panel.locator('.tn-count')).toHaveCount(0);
    broken.fix();
    await panel.getByRole('button', { name: 'Try again' }).click();
    await expect(panel.getByRole('heading', { name: 'No players yet' })).toBeVisible();
    await panel.getByRole('link', { name: 'Add players' }).click();
    await expect(page).toHaveURL(new RegExp(`/grassroots/tournaments/entries/${te.entryId}/players/add$`));
    await page.context().close();
  });
});

type PlayerOnEntryLike = { account: Verified; id: string };

// =====================================================================================================================
// 5. One entry with a player in every clearance: the manager's chips, then the staff view of the same entry
// =====================================================================================================================
test.describe('every clearance on one entry', () => {
  test.describe.configure({ mode: 'serial' });

  type World = {
    t: TournamentWorld;
    te: TeamEntry;
    rev: QaAdmin;
    p: Record<'proofless' | 'waitingAdult' | 'waitingGuardian' | 'cleared' | 'withdrawn' | 'ineligible' | 'removed', PlayerOnEntryLike>;
  };
  let W: World;
  const WORDS: Record<keyof World['p'], string> = {
    proofless: 'Awaiting age proof',
    waitingAdult: 'Awaiting player',
    waitingGuardian: 'Awaiting guardian',
    cleared: 'Cleared',
    withdrawn: 'Consent withdrawn',
    ineligible: 'Can’t play in this tournament',
    removed: 'Removed',
  };

  test.beforeAll(async () => {
    test.setTimeout(420_000);
    const { t, te } = await approvedEntry();
    const rev = await reviewer();
    const proofed = async (who: PlayerOnEntryLike) => {
      expect((await uploadAgeProof(who.account, who.id, proofPng())).status).toBe(200);
      expect((await approveProof(rev, who.id)).status).toBe(200);
    };
    const proofless = await playerOnEntry(te, { age: 25, label: 'prf' });
    const waitingAdult = await playerOnEntry(te, { age: 24, label: 'wta' });
    await proofed(waitingAdult);
    const waitingGuardian = await playerOnEntry(te, { age: 15, label: 'wtg' });
    await proofed(waitingGuardian);
    const cleared = await clearedPlayer(te, { age: 23, label: 'clr', reviewer: rev });
    const withdrawn = await playerOnEntry(te, { age: 16, label: 'wdr' });
    expect((await guardianDecline((await consentEmail(withdrawn.account.guardianEmail!)).token)).status).toBe(200);
    const ineligible = await playerOnEntry(te, { age: 29, label: 'inl' });
    const removed = await playerOnEntry(te, { age: 21, label: 'rmv' });
    expect((await api('DELETE', `/teams/${te.team.id}/members/${removed.account.userId}`, { token: te.manager.token })).status).toBe(204);
    // DB WORKAROUND: the start date moves two years on, so the 29-year-old is over the limit on it (the product refuses that edit
    // while players are registered, by design). Everyone else is still inside the limit.
    await db().tournament.update({ where: { id: t.id }, data: { startDate: new Date(`${dayFromNow(760)}T00:00:00.000Z`) } });
    W = { t, te, rev, p: { proofless, waitingAdult, waitingGuardian, cleared, withdrawn, ineligible, removed } };
    for (const k of Object.keys(W.p) as Array<keyof World['p']>) {
      const want: Record<string, string> = {
        proofless: 'awaiting_age_proof', waitingAdult: 'awaiting_player_consent', waitingGuardian: 'awaiting_guardian', cleared: 'cleared',
        withdrawn: 'consent_withdrawn', ineligible: 'not_eligible', removed: 'removed',
      };
      expect(await clearanceOf(te, W.p[k].id), k).toBe(want[k]);
    }
  });

  test('B32: the manager\'s Players panel draws a chip for every clearance and offers the guardian link only on "Awaiting guardian" (1280 and 390)', async ({ browser }) => {
    const page = await signedInWeb(browser, W.te.manager);
    await page.goto('/grassroots#my-entries');
    const panel = myEntry(page, W.te.team.name).locator('section.tp-players');
    await expect(panel.locator('li.tp-row')).toHaveCount(7);
    for (const k of Object.keys(W.p) as Array<keyof World['p']>) {
      const row = panel.locator('li.tp-row').filter({ hasText: W.p[k].account.username });
      await expect(row.locator('.tp-chip'), k).toHaveText(WORDS[k]);
      // Controls: Remove on everyone still counted, none on a player who has left the roster.
      await expect(row.getByRole('button', { name: `Remove ${W.p[k].account.username}`, exact: true })).toHaveCount(k === 'removed' ? 0 : 1);
      await expect(row.getByRole('button', { name: `Send the guardian link again for ${W.p[k].account.username}`, exact: true })).toHaveCount(k === 'waitingGuardian' ? 1 : 0);
    }
    // Two of the chips are alerts: they carry a dot as well as a colour.
    for (const k of ['withdrawn', 'ineligible'] as const) {
      await expect(panel.locator('li.tp-row').filter({ hasText: W.p[k].account.username }).locator('.tp-chip__dot')).toHaveCount(1);
    }
    // "Removed" is listed but not counted.
    await expect(panel.locator('.tn-count')).toHaveText('1 of 6 players cleared');
    await page.setViewportSize(MOB);
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.tp-players .roster-button, .tp-players .grassroots-btn')).toBeGreaterThanOrEqual(44);
    await page.context().close();
  });

  test('B33: staff: Players on this entry shows usernames and statuses only (tiles per status), from the entries list and by direct link (1280 and 390)', async ({ browser }) => {
    const page = await adminAs(browser, null);
    await page.goto(`/tournaments/${W.t.id}/entries`);
    await page.getByRole('link', { name: `Players on the ${W.te.team.name} entry` }).click();
    await expect(page).toHaveURL(new RegExp(`/tournaments/${W.t.id}/entries/${W.te.entryId}/players$`));
    await expect(page.getByRole('heading', { name: 'Players on this entry', level: 1 })).toBeVisible();
    await expect(page.locator('.ct-note').first()).toHaveText(`${W.te.team.name} · ${W.t.name}`);
    const tiles = page.getByRole('list', { name: 'Players by status' });
    const tile = (label: string) => tiles.locator('li').filter({ has: page.locator('.tn-tile__label', { hasText: new RegExp(`^${label}$`) }) }).locator('.tn-tile__count');
    for (const label of ['Cleared', 'Awaiting age proof', 'Awaiting guardian', 'Awaiting player', 'Consent withdrawn', 'Can’t play in this tournament', 'Removed']) {
      await expect(tile(label), label).toHaveText('1');
    }
    const table = page.getByRole('table', { name: 'Players on this entry' });
    await expect(table.getByRole('columnheader')).toHaveText(['Username', 'Status']);
    await expect(table.getByRole('row')).toHaveCount(8); // the head and seven players
    for (const k of Object.keys(W.p) as Array<keyof World['p']>) {
      const row = table.getByRole('row').filter({ hasText: W.p[k].account.username });
      await expect(row.locator('.tn-chip'), k).toHaveText(WORDS[k]);
    }
    await expect(page.getByText('This page shows usernames and statuses only. It shows no dates and no contact details.')).toBeVisible();
    // Nothing personal is on the screen: no contact, no guardian address, no sign-in email, no age or date.
    const text = await page.locator('.ct-page').first().innerText();
    expect(text).not.toContain(EMERGENCY.emergencyName);
    expect(text).not.toContain('803');
    for (const k of Object.keys(W.p) as Array<keyof World['p']>) {
      expect(text).not.toContain(W.p[k].account.email);
      if (W.p[k].account.guardianEmail) expect(text).not.toContain(W.p[k].account.guardianEmail!);
    }
    expect(text).not.toMatch(/\b(19|20)\d\d\b/);
    // Back to the entries list.
    await page.getByRole('link', { name: '‹ Back to entries' }).click();
    await expect(page).toHaveURL(new RegExp(`/tournaments/${W.t.id}/entries$`));

    // Direct link (no router state): the subtitle then names the tournament only. Mobile layout.
    await page.setViewportSize(MOB);
    await page.goto(`/tournaments/${W.t.id}/entries/${W.te.entryId}/players`);
    await expect(page.locator('.ct-note').first()).toHaveText(W.t.name);
    await expect(table.getByRole('row')).toHaveCount(8);
    await expectNoSidewaysScroll(page);
    await page.context().close();
  });

  test('B34: the API list of an entry\'s players: editor, moderator, admin and superadmin read it; the coordinator and a signed-out caller are refused; no personal field is in it', async ({ browser }) => {
    const url = `/tournaments/${W.t.id}/entries/${W.te.entryId}/players`;
    const [editor, moderator, admin1, coordinator] = [await staff('editor'), await staff('moderator'), await staff('admin'), await staff('tournament_coordinator')];
    for (const who of [editor, moderator, admin1, { token: await superToken(), role: 'superadmin' }]) {
      const res = await admin(who.token, 'GET', url);
      expect(res.status, who.role).toBe(200);
      expect(res.body.players).toHaveLength(7);
      for (const p of res.body.players) expect(Object.keys(p).sort()).toEqual(['clearance', 'playerId', 'publicName', 'username']);
      expect(res.body.counts).toMatchObject({ total: 7, cleared: 1 });
      const s = JSON.stringify(res.body);
      expect(s).not.toContain(EMERGENCY.emergencyName);
      expect(s).not.toMatch(/dateOfBirth|email|phone|guardianEmail|guardianName/i);
    }
    const refused = await admin(coordinator.token, 'GET', url);
    expect([refused.status, refused.body.message]).toEqual([403, MSG.noPermission]);
    expect((await api('GET', `/admin${url}`)).status).toBe(401);
    // Another tournament's id, or an entry that does not exist: a plain 404.
    const other = await openTournament();
    const wrong = await admin(editor.token, 'GET', `/tournaments/${other.id}/entries/${W.te.entryId}/players`);
    expect([wrong.status, wrong.body.code]).toEqual([404, 'tournament_not_found']);
    expect((await admin(editor.token, 'GET', `/tournaments/${W.t.id}/entries/${randomUUID()}/players`)).status).toBe(404);

    // The page, by role: an editor, a moderator and an admin open it; the coordinator gets the refusal in a callout with Try again, and no table.
    for (const who of [editor, moderator, admin1]) {
      const page = await adminAs(browser, who);
      await page.goto(url);
      await expect(page.getByRole('table', { name: 'Players on this entry' }).getByRole('row')).toHaveCount(8);
      await page.context().close();
    }
    const cp = await adminAs(browser, coordinator);
    await cp.goto(url);
    // The console's own role gate stops the coordinator before the page asks the API.
    await expect(cp.getByRole('heading', { name: 'No access', level: 1 })).toBeVisible();
    await expect(cp.getByRole('heading', { name: 'You don’t have access to this page' })).toBeVisible();
    await expect(cp.getByRole('link', { name: 'Go to Tournaments' })).toHaveAttribute('href', '/tournaments');
    await expect(cp.getByRole('table', { name: 'Players on this entry' })).toHaveCount(0);
    await cp.context().close();
  });
});

test.describe('players on an entry: states (admin)', () => {
  test('B44: Players on this entry: loading, the error with Try again, the empty state with its four tiles, and "This entry was not found."', async ({ browser }) => {
    const { t, te } = await approvedEntry();
    const other = await openTournament();
    const page = await adminAs(browser, null);
    const url = `/tournaments/${t.id}/entries/${te.entryId}/players`;
    const read = /^\/admin\/tournaments\/[^/]+\/entries\/[^/]+\/players$/;
    const open = await hold(page, 'GET', read);
    await page.goto(url, { waitUntil: 'commit' });
    await expect(page.getByText('Loading players…')).toBeVisible();
    open();
    await expect(page.getByRole('heading', { name: 'No players on this entry yet' })).toBeVisible();
    await expect(page.getByText('The team manager adds players from their team page.')).toBeVisible();
    // The four tiles the empty frame draws, all at 0, and no others.
    const tiles = page.getByRole('list', { name: 'Players by status' }).locator('li');
    await expect(tiles).toHaveCount(4);
    await expect(tiles).toHaveText([/^0\s*Cleared$/, /^0\s*Awaiting age proof$/, /^0\s*Awaiting guardian$/, /^0\s*Awaiting player$/]);
    await expect(page.getByRole('table', { name: 'Players on this entry' })).toHaveCount(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    const broken = await breakApi(page, 'GET', read);
    await page.goto(url);
    await expect(page.getByRole('alert').filter({ hasText: 'Qa forced failure' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Players by status' })).toHaveCount(0);
    broken.fix();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'No players on this entry yet' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);

    // An entry that does not exist, or that belongs to another tournament: the same plain page, nothing to retry.
    for (const bad of [`/tournaments/${t.id}/entries/${randomUUID()}/players`, `/tournaments/${other.id}/entries/${te.entryId}/players`]) {
      await page.goto(bad);
      await expect(page.getByRole('alert').filter({ hasText: 'This entry was not found.' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
      await expect(page.getByRole('list', { name: 'Players by status' })).toHaveCount(0);
    }
    await page.context().close();
  });
});

// =====================================================================================================================
// 6. Admin: /tournaments/:id/entries
// =====================================================================================================================
const entriesUrl = (id: string) => `/tournaments/${id}/entries`;
const adminRow = (page: Page, text: string): Locator => page.getByRole('table', { name: 'Entries' }).getByRole('row').filter({ hasText: text });
const qaAdminId = async () => (await db().adminUser.findUnique({ where: { email: ADMIN_CREDENTIALS.email } })).id as string;

test.describe('entries list (admin)', () => {
  test('B35: the list: columns use the tournament\'s own area word, organiser by username, the decision note, filters, "No entries match", Clear filters', async ({ browser }) => {
    test.setTimeout(240_000);
    const t = await openTournament({ areaLabel: 'County' });
    const m1 = await makeManager('om');
    const m2 = await makeManager('om');
    const m3 = await makeManager('om');
    const submitted = await entryOf(t, m1, { area: 0 });
    const approved = await entryOf(t, m1, { area: 0, approve: true });
    const rejected = await entryOf(t, m2, { area: 1 });
    const withdrawn = await entryOf(t, m2, { area: 1 });
    const latest = await entryOf(t, m3, { area: 1 });
    expect((await admin(await superToken(), 'POST', `/tournaments/${t.id}/entries/${rejected.entryId}/reject`, { decisionNote: 'Needs a clearer pitch address' })).status).toBe(200);
    expect((await api('DELETE', `/teams/${withdrawn.team.id}/tournament-entries/${withdrawn.entryId}`, { token: m2.token })).status).toBe(204);

    const page = await adminAs(browser, null);
    await page.goto(entriesUrl(t.id));
    await expect(page.getByRole('heading', { name: 'Entries', level: 1 })).toBeVisible();
    await expect(page.locator('.tn-head__title .ct-note')).toHaveText(t.name);
    await expect(page.locator('.tn-head__title .ct-pill')).toHaveText('Open');
    const tabs = page.getByRole('navigation', { name: 'Tournament sections' });
    await expect(tabs.getByRole('link', { name: 'Entries' })).toHaveAttribute('aria-current', 'page');
    await expect(tabs.getByRole('link', { name: 'Details' })).toHaveAttribute('href', `/tournaments/${t.id}`);
    await expect(page.getByText('5 entries', { exact: true })).toBeVisible();
    const table = page.getByRole('table', { name: 'Entries' });
    await expect(table.getByRole('columnheader')).toHaveText(['Team', 'City', 'Organiser', 'County', 'Status']);
    await expect(table.getByRole('row')).toHaveCount(6);
    await expect(table.getByRole('row').nth(1)).toContainText(latest.team.name); // newest first
    // Each row: team, city, organiser username, the county, the status; actions only where they apply.
    const expectRow = async (e: { team: { name: string } }, mgr: Verified, area: string, pill: string, approve: boolean, players: boolean) => {
      const r = adminRow(page, e.team.name);
      await expect(r).toContainText('Lagos');
      await expect(r).toContainText(`@${mgr.username}`);
      await expect(r).toContainText(area);
      await expect(r.locator('.ct-pill')).toHaveText(pill);
      await expect(r.getByRole('button', { name: `Approve ${e.team.name}`, exact: true })).toHaveCount(approve ? 1 : 0);
      await expect(r.getByRole('button', { name: `Reject ${e.team.name}`, exact: true })).toHaveCount(approve ? 1 : 0);
      await expect(r.getByRole('link', { name: `Players on the ${e.team.name} entry`, exact: true })).toHaveCount(players ? 1 : 0);
    };
    await expectRow(submitted, m1, t.areaNames[0], 'Submitted', true, false);
    await expectRow(approved, m1, t.areaNames[0], 'Approved', false, true);
    await expectRow(rejected, m2, t.areaNames[1], 'Rejected', false, false);
    await expectRow(withdrawn, m2, t.areaNames[1], 'Withdrawn', false, false);
    await expectRow(latest, m3, t.areaNames[1], 'Submitted', true, false);
    await expect(adminRow(page, rejected.team.name).locator('.tn-note-text')).toHaveText('Note: Needs a clearer pitch address');
    await expect(table.locator('.tn-note-text')).toHaveCount(1);

    // Filters: by county, by status, both; "No entries match"; Clear filters.
    const county = page.getByRole('combobox', { name: 'County', exact: true });
    const status = page.getByRole('combobox', { name: 'Status', exact: true });
    await expect(county.locator('option').first()).toHaveText('Any county');
    await expect(page.getByRole('button', { name: 'Clear filters' })).toHaveCount(0);
    await county.selectOption({ label: t.areaNames[1] });
    await expect(page).toHaveURL(new RegExp(`area=${t.areaIds[1]}`));
    await expect(page.getByText('3 entries', { exact: true })).toBeVisible();
    await expect(adminRow(page, submitted.team.name)).toHaveCount(0);
    await status.selectOption({ label: 'Submitted' });
    await expect(page.getByText('1 entry', { exact: true })).toBeVisible();
    await expect(adminRow(page, latest.team.name)).toHaveCount(1);
    await county.selectOption({ label: t.areaNames[0] });
    await status.selectOption({ label: 'Withdrawn' });
    await expect(page.getByRole('heading', { name: 'No entries match' })).toBeVisible();
    await expect(page.getByText('Try different filters, or clear them.')).toBeVisible();
    await expect(table).toHaveCount(0);
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByText('5 entries', { exact: true })).toBeVisible();
    await expect(page).not.toHaveURL(/area=/);
    await expect(status).toHaveValue('');
    // Same filters at the API, and its own validation.
    const sup = await superToken();
    const byStatus = await admin(sup, 'GET', `/tournaments/${t.id}/entries?status=rejected&areaId=${t.areaIds[1]}`);
    expect((byStatus.body.items as any[]).map((i) => i.teamName)).toEqual([rejected.team.name]);
    for (const q of ['status=bogus', 'areaId=nope', 'limit=0', 'limit=101', 'cursor=garbage']) {
      expect((await admin(sup, 'GET', `/tournaments/${t.id}/entries?${q}`)).status, q).toBe(400);
    }
    await page.context().close();
  });

  test('B36: empty list, loading, the error with Try again, and a tournament that does not exist', async ({ browser }) => {
    const t = await openTournament();
    const page = await adminAs(browser, null);
    const list = /^\/admin\/tournaments\/[^/]+\/entries$/;
    const open = await hold(page, 'GET', list);
    await page.goto(entriesUrl(t.id), { waitUntil: 'commit' });
    await expect(page.getByText('Loading entries…')).toBeVisible();
    open();
    await expect(page.getByRole('heading', { name: 'No entries yet' })).toBeVisible();
    await expect(page.getByText('Entries appear here when a team organiser enters a team.')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Entries' })).toHaveCount(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    const mgr = await makeManager();
    const e = await entryOf(t, mgr);
    const broken = await breakApi(page, 'GET', list);
    await page.goto(entriesUrl(t.id));
    await expect(page.getByRole('alert').filter({ hasText: 'Qa forced failure' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Entries' })).toHaveCount(0);
    broken.fix();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(adminRow(page, e.team.name)).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);

    await page.goto(entriesUrl(randomUUID()));
    await expect(page.getByRole('alert').filter({ hasText: 'Tournament not found' }).first()).toBeVisible();
    await expect(page.getByRole('table', { name: 'Entries' })).toHaveCount(0);
    await page.context().close();
  });

  test('B37: "Load more": the list pages by cursor (two at a time here), the count line says "so far" until the end', async ({ browser }) => {
    test.setTimeout(180_000);
    const t = await openTournament();
    const mgr = await makeManager();
    const names: string[] = [];
    for (let i = 0; i < 3; i += 1) names.push((await entryOf(t, mgr)).team.name);
    const page = await adminAs(browser, null);
    await page.route(
      (u) => isApi(u, /^\/admin\/tournaments\/[^/]+\/entries$/),
      async (route) => {
        const u = new URL(route.request().url());
        u.searchParams.set('limit', '2');
        await route.continue({ url: u.toString() });
      },
    );
    await page.goto(entriesUrl(t.id));
    await expect(page.getByText('2 entries so far', { exact: true })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Entries' }).getByRole('row')).toHaveCount(3);
    await page.getByRole('button', { name: 'Load more' }).click();
    await expect(page.getByText('3 entries', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0);
    for (const n of names) await expect(adminRow(page, n)).toHaveCount(1);
    await page.context().close();
  });
});

test.describe('approve and reject (admin)', () => {
  test('B38: Approve in the page: the status changes, the Players link appears, the action is logged; the manager sees it approved', async ({ browser }) => {
    const t = await openTournament();
    const te = await teamInTournament(t, { approve: false });
    const bystander = await teamInTournament(t, { approve: false });
    const page = await adminAs(browser, null);
    await page.goto(entriesUrl(t.id));
    const row = adminRow(page, te.team.name);
    await expect(row.locator('.ct-pill')).toHaveText('Submitted');
    await row.getByRole('button', { name: `Approve ${te.team.name}`, exact: true }).click();
    await expect(row.locator('.ct-pill')).toHaveText('Approved');
    await expect(row.getByRole('button', { name: /^(Approve|Reject) / })).toHaveCount(0);
    await expect(row.getByRole('link', { name: `Players on the ${te.team.name} entry` })).toBeVisible();
    await expect(adminRow(page, bystander.team.name).locator('.ct-pill')).toHaveText('Submitted');

    const after = await entryRow(te.entryId);
    expect(after).toMatchObject({ status: 'approved', decisionNote: null });
    expect(after.decidedAt).not.toBeNull();
    expect(after.decidedByAdminId).toBe(await qaAdminId());
    expect(await entryRow(bystander.entryId)).toMatchObject({ status: 'submitted' });
    const log = await logRow('tournament.entry_approved', t.id);
    expect(log).toMatchObject({ adminId: await qaAdminId(), notes: `entry=${te.entryId} team=${te.team.id} area=${t.areaIds[0]}` });
    // The manager: approved, and now with a Players panel; the team is public.
    const mine = await api('GET', '/users/me/tournament-entries', { token: te.manager.token });
    expect(mine.body.items[0]).toMatchObject({ status: 'approved', decisionNote: null });
    const pub = await api('GET', `/public/tournaments/${t.id}/areas/${t.areaIds[0]}/teams`);
    expect(JSON.stringify(pub.body)).toContain(te.team.name);
    expect(JSON.stringify(pub.body)).not.toContain(bystander.team.name);
    await page.context().close();
  });

  test('B39: a stale page: an entry decided or withdrawn meanwhile answers "This entry has already been decided or withdrawn"; a tournament that has started refuses the decision', async ({ browser }) => {
    test.setTimeout(180_000);
    const t = await openTournament();
    const decided = await teamInTournament(t, { approve: false });
    const withdrawn = await teamInTournament(t, { approve: false });
    const late = await teamInTournament(t, { approve: false });
    const page = await adminAs(browser, null);
    await page.goto(entriesUrl(t.id));
    await expect(adminRow(page, late.team.name)).toBeVisible();
    // Meanwhile: one is approved elsewhere, one is withdrawn by its manager.
    await approveEntry(t.id, decided.entryId);
    expect((await api('DELETE', `/teams/${withdrawn.team.id}/tournament-entries/${withdrawn.entryId}`, { token: withdrawn.manager.token })).status).toBe(204);

    const callout = page.getByRole('alert').filter({ hasText: MSG.alreadyDecided });
    await adminRow(page, decided.team.name).getByRole('button', { name: `Reject ${decided.team.name}`, exact: true }).click();
    await page.getByRole('dialog', { name: 'Reject this entry?' }).getByRole('button', { name: 'Reject entry' }).click();
    await expect(callout).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(adminRow(page, decided.team.name).locator('.ct-pill')).toHaveText('Approved'); // the list reloaded
    expect(await entryRow(decided.entryId)).toMatchObject({ status: 'approved', decisionNote: null });
    await expect(adminRow(page, withdrawn.team.name).locator('.ct-pill')).toHaveText('Withdrawn');
    expect(await entryRow(withdrawn.entryId)).toMatchObject({ status: 'withdrawn' });

    // Now the tournament starts while the page is open: the buttons are still drawn, the API refuses.
    await tournamentAction(t.id, 'start');
    await adminRow(page, late.team.name).getByRole('button', { name: `Approve ${late.team.name}`, exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: MSG.entriesLocked })).toBeVisible();
    expect(await entryRow(late.entryId)).toMatchObject({ status: 'submitted' });
    // The API, directly: both decisions refused with the code; unknown entry, an entry of another tournament and an unknown tournament: 404.
    const sup = await superToken();
    for (const action of ['approve', 'reject']) {
      const r = await admin(sup, 'POST', `/tournaments/${t.id}/entries/${late.entryId}/${action}`);
      expect([r.status, r.body.code, r.body.message], action).toEqual([409, 'tournament_entries_locked', MSG.entriesLocked]);
    }
    const other = await openTournament();
    const foreign = await entryRow(late.entryId);
    expect(foreign.tournamentId).toBe(t.id);
    const wrongTournament = await admin(sup, 'POST', `/tournaments/${other.id}/entries/${late.entryId}/approve`);
    expect([wrongTournament.status, wrongTournament.body.message]).toEqual([404, 'Entry not found']);
    const unknownEntry = await admin(sup, 'POST', `/tournaments/${other.id}/entries/${randomUUID()}/reject`);
    expect([unknownEntry.status, unknownEntry.body.message]).toEqual([404, 'Entry not found']);
    const unknownTournament = await admin(sup, 'POST', `/tournaments/${randomUUID()}/entries/${late.entryId}/approve`);
    expect([unknownTournament.status, unknownTournament.body.message]).toEqual([404, 'Tournament not found']);
    expect(await entryRow(late.entryId)).toMatchObject({ status: 'submitted' });
    await page.context().close();
  });

  test('B40: the Reject dialog by keyboard: focus moves in, Tab stays inside, Escape and Cancel change nothing and focus returns; the note is capped at 300; Reject entry rejects and the manager sees the note', async ({ browser }) => {
    test.setTimeout(180_000);
    const t = await openTournament();
    const te = await teamInTournament(t, { approve: false });
    const page = await adminAs(browser, null);
    await page.goto(entriesUrl(t.id));
    const opener = page.getByRole('button', { name: `Reject ${te.team.name}`, exact: true });
    const dialog = page.getByRole('dialog', { name: 'Reject this entry?' });
    const note = dialog.getByRole('textbox');
    const unchanged = async () => {
      expect(await entryRow(te.entryId)).toMatchObject({ status: 'submitted', decisionNote: null, decidedAt: null });
      expect(await logRow('tournament.entry_rejected', t.id)).toBeNull();
    };

    // Open with the keyboard: focus lands in the dialog (the note field), the words are the code's.
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(note).toBeFocused();
    await expect(dialog.getByText(`${te.team.name}, Lagos, ${t.areaNames[0]}. The organiser will see your note next to the entry. The note is optional.`)).toBeVisible();
    await expect(dialog.getByText('Note (optional)')).toBeVisible();
    await expect(dialog.getByText('0 / 300')).toBeVisible();
    // Tab stays inside: Shift+Tab from the first control goes to the last, Tab from the last wraps to the first.
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name: 'Reject entry' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(note).toBeFocused();
    // Escape closes with no change and focus goes back to the button that opened it.
    await note.fill('typed and then abandoned');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await unchanged();
    // Cancel: the same. The note typed before is not kept.
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(note).toHaveValue('');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await unchanged();
    // The note stops at 300 characters.
    await page.keyboard.press('Enter');
    await note.focus();
    await page.keyboard.type('y'.repeat(310));
    await expect(note).toHaveValue('y'.repeat(300));
    await expect(dialog.getByText('300 / 300')).toBeVisible();
    await note.fill('  Kit colours clash with another team  ');
    await dialog.getByRole('button', { name: 'Reject entry' }).click();
    await expect(dialog).toHaveCount(0);
    const row = adminRow(page, te.team.name);
    await expect(row.locator('.ct-pill')).toHaveText('Rejected');
    await expect(row.locator('.tn-note-text')).toHaveText('Note: Kit colours clash with another team');
    await expect(row.getByRole('button', { name: /^(Approve|Reject) / })).toHaveCount(0);
    expect(await entryRow(te.entryId)).toMatchObject({ status: 'rejected', decisionNote: 'Kit colours clash with another team', decidedByAdminId: await qaAdminId() });
    expect(await logRow('tournament.entry_rejected', t.id)).toMatchObject({ adminId: await qaAdminId(), notes: `entry=${te.entryId} team=${te.team.id} area=${t.areaIds[0]}` });

    // The manager sees the note next to the entry, and cannot withdraw or re-enter.
    const mgrPage = await signedInWeb(browser, te.manager);
    await mgrPage.goto('/grassroots#my-entries');
    const mine = myEntry(mgrPage, te.team.name);
    await expect(mine.locator('.tn-entry__row .tn-pill')).toHaveText('Rejected');
    await expect(mine.locator('.tn-note')).toHaveText('Note from the admin: Kit colours clash with another team');
    await expect(mine.getByRole('button', { name: /^Withdraw/ })).toHaveCount(0);
    await mgrPage.context().close();
    await page.context().close();
  });

  test('B41: rejecting: the note limit and trimming at the API; a rejection releases the entry\'s players in the same step and nothing else; approving releases nothing; a rejected team cannot enter or be decided again', async () => {
    test.setTimeout(300_000);
    const sup = await superToken();
    const t = await openTournament();
    const reject = (entryId: string, body?: unknown) => admin(sup, 'POST', `/tournaments/${t.id}/entries/${entryId}/reject`, body);
    const approve = (entryId: string) => admin(sup, 'POST', `/tournaments/${t.id}/entries/${entryId}/approve`);

    // An entry whose players hold contact details. DB WORKAROUND: no product route moves an approved entry back to "submitted";
    // the entry is put back so that the rejection path meets live registrations.
    const live = async (te: TeamEntry) => {
      const adult = await playerOnEntry(te, { age: 25, label: 'adl' });
      expect((await selfConsent(adult.account, adult.id)).status).toBe(200);
      expect((await uploadAgeProof(adult.account, adult.id, proofPng())).status).toBe(200);
      const kid = await playerOnEntry(te, { age: 15, label: 'kid' });
      await guardianApproves(kid);
      expect(await playerRow(adult.id)).toMatchObject({ emergencyName: EMERGENCY.emergencyName });
      return { adult, kid };
    };
    const target = await teamInTournament(t);
    const bystander = await teamInTournament(t);
    const approving = await teamInTournament(t);
    const a = await live(target);
    const b = await live(bystander);
    const c = await live(approving);
    for (const te of [target, approving]) await db().tournamentEntry.update({ where: { id: te.entryId }, data: { status: 'submitted' } });

    // Validation: 301 characters refused (nothing changes); 300 accepted.
    const tooLong = await reject(target.entryId, { decisionNote: 'z'.repeat(301) });
    expect(tooLong.status).toBe(400);
    expect(JSON.stringify(tooLong.body.message)).toContain('decisionNote');
    expect(await entryRow(target.entryId)).toMatchObject({ status: 'submitted', decisionNote: null });
    expect(await logRow('tournament.entry_rejected', t.id)).toBeNull();
    expect(await playerRow(a.adult.id)).toMatchObject({ emergencyName: EMERGENCY.emergencyName });
    const notAString = await reject(target.entryId, { decisionNote: 5 });
    expect(notAString.status).toBe(400);

    // Approving an entry releases nothing (its players keep their details); only that entry's status moves.
    expect((await approve(approving.entryId)).status).toBe(200);
    for (const p of [c.adult, c.kid]) expect(await playerRow(p.id)).toMatchObject({ emergencyName: EMERGENCY.emergencyName, removedAt: null });
    expect(await entryRow(approving.entryId)).toMatchObject({ status: 'approved' });

    // Rejecting (a note of exactly 300 characters): the entry's players are released together with the status change.
    const ok = await reject(target.entryId, { decisionNote: `  ${'n'.repeat(300)}  ` });
    expect(ok.status).toBe(200);
    expect(await entryRow(target.entryId)).toMatchObject({ status: 'rejected', decisionNote: 'n'.repeat(300) });
    for (const p of [a.adult, a.kid]) {
      const r = await playerRow(p.id);
      expectReleased(r);
      expect(r.removedAt).toBeNull();
      expect(r.consentStatus).toBe('given');
    }
    expect((await playerRow(a.adult.id)).ageProofStatus).toBe('none');
    await expect.poll(async () => (await playerRow(a.adult.id)).ageProofKey).toBeNull();
    // Other entries are untouched.
    for (const p of [b.adult, b.kid]) expect(await playerRow(p.id)).toMatchObject({ emergencyName: EMERGENCY.emergencyName });
    expect((await playerRow(b.adult.id)).ageProofStatus).toBe('submitted');
    expect(await logRow('tournament.entry_rejected', t.id)).toMatchObject({ notes: `entry=${target.entryId} team=${target.team.id} area=${t.areaIds[0]}` });
    // The manager's list says the players are no longer in play.
    expect(await clearanceOf(target, a.adult.id)).toBe('removed');
    // Decided already: both decisions are refused and change nothing; the team cannot enter again; its manager cannot withdraw it.
    for (const r of [await approve(target.entryId), await reject(target.entryId, {})]) {
      expect([r.status, r.body.code, r.body.message]).toEqual([409, 'tournament_entry_already_decided', MSG.alreadyDecided]);
    }
    const reenter = await enterTeam(target.manager, target.team.id, t.id, t.areaIds[1]);
    expect([reenter.status, reenter.body.message]).toEqual([409, MSG.enteredForGood]);
    const withdraw = await api('DELETE', `/teams/${target.team.id}/tournament-entries/${target.entryId}`, { token: target.manager.token });
    expect([withdraw.status, withdraw.body.message]).toEqual([404, MSG.notFound]);
    expect(await entryRow(target.entryId)).toMatchObject({ status: 'rejected' });
    expect(await entryCount(t.id, target.team.id)).toBe(1);

    // Without a note, or with spaces only: no note is stored and the manager sees none.
    const plain = await entryOf(t, await makeManager());
    expect((await reject(plain.entryId, { decisionNote: '   ' })).status).toBe(200);
    expect(await entryRow(plain.entryId)).toMatchObject({ status: 'rejected', decisionNote: null });
  });
});

// =====================================================================================================================
// 7. Admin: who may do what, by role (page and API), and the layout at 1280 and 390
// =====================================================================================================================
test.describe('entries by role and size (admin)', () => {
  test('B42: editor, admin, superadmin decide; moderator reads (players link, organiser, note); coordinator sees teams, areas and statuses only', async ({ browser }) => {
    test.setTimeout(300_000);
    const t = await openTournament();
    const mgr = await makeManager('om');
    const [e1, e2, e3, e4] = [await entryOf(t, mgr), await entryOf(t, mgr), await entryOf(t, mgr), await entryOf(t, mgr)];
    const rejected = await entryOf(t, mgr, { area: 1 });
    const approved = await entryOf(t, mgr, { area: 1, approve: true });
    const sup = await superToken();
    expect((await admin(sup, 'POST', `/tournaments/${t.id}/entries/${rejected.entryId}/reject`, { decisionNote: 'Needs proof of address' })).status).toBe(200);
    const roles = {
      editor: await staff('editor'),
      moderator: await staff('moderator'),
      coordinator: await staff('tournament_coordinator'),
      admin: await staff('admin'),
    };

    // ---- the page, role by role
    const look = async (who: { token: string } | null, expectation: { decide: boolean; organiser: boolean; note: boolean; players: boolean }, label: string) => {
      const page = await adminAs(browser, who);
      await page.goto(entriesUrl(t.id));
      await expect(adminRow(page, e1.team.name), label).toBeVisible();
      const table = page.getByRole('table', { name: 'Entries' });
      const heads = ['Team', 'City', ...(expectation.organiser ? ['Organiser'] : []), 'Area', 'Status'];
      await expect(table.getByRole('columnheader'), label).toHaveText(heads);
      await expect(page.getByRole('button', { name: new RegExp(`^(Approve|Reject) ${e1.team.name}$`) }), label).toHaveCount(expectation.decide ? 2 : 0);
      await expect(page.getByRole('button', { name: /^(Approve|Reject) / }), label).toHaveCount(expectation.decide ? 8 : 0);
      if (expectation.organiser) await expect(page.getByText(`@${mgr.username}`).first(), label).toBeVisible();
      else await expect(page.getByText(`@${mgr.username}`), label).toHaveCount(0);
      await expect(table.locator('.tn-note-text'), label).toHaveCount(expectation.note ? 1 : 0);
      await expect(page.getByRole('link', { name: `Players on the ${approved.team.name} entry`, exact: true }), label).toHaveCount(expectation.players ? 1 : 0);
      await page.context().close();
    };
    await look(roles.editor, { decide: true, organiser: true, note: true, players: true }, 'editor');
    await look(roles.admin, { decide: true, organiser: true, note: true, players: true }, 'admin');
    await look(null, { decide: true, organiser: true, note: true, players: true }, 'superadmin');
    await look(roles.moderator, { decide: false, organiser: true, note: true, players: true }, 'moderator');
    await look(roles.coordinator, { decide: false, organiser: false, note: false, players: false }, 'coordinator');

    // ---- the API, role by role. First what each reads.
    const url = `/tournaments/${t.id}/entries`;
    for (const [name, who] of Object.entries({ ...roles, superadmin: { token: sup } })) {
      const res = await admin(who.token, 'GET', url);
      expect(res.status, name).toBe(200);
      const row = (res.body.items as any[]).find((i) => i.teamId === rejected.team.id);
      if (name === 'coordinator') {
        expect(row, name).toMatchObject({ organiserUsername: null, organiserPublicName: null, decisionNote: null, status: 'rejected' });
      } else {
        expect(row, name).toMatchObject({ organiserUsername: mgr.username, decisionNote: 'Needs proof of address' });
      }
    }
    expect((await api('GET', `/admin${url}`)).status).toBe(401);
    // Then who may decide: editor, admin and superadmin; the moderator and the coordinator are refused and nothing changes.
    for (const [name, who, entry] of [['editor', roles.editor, e1], ['admin', roles.admin, e2], ['superadmin', { token: sup }, e3]] as const) {
      const r = await admin(who.token, 'POST', `${url}/${entry.entryId}/approve`);
      expect([name, r.status]).toEqual([name, 200]);
    }
    for (const who of [roles.moderator, roles.coordinator]) {
      for (const action of ['approve', 'reject']) {
        const r = await admin(who.token, 'POST', `${url}/${e4.entryId}/${action}`, action === 'reject' ? { decisionNote: 'no' } : undefined);
        expect([who.role, action, r.status, r.body.message]).toEqual([who.role, action, 403, MSG.noPermission]);
      }
    }
    expect(await entryRow(e4.entryId)).toMatchObject({ status: 'submitted', decisionNote: null, decidedAt: null });
    const decidedBy = (await db().tournamentEntry.findMany({ where: { id: { in: [e1.entryId, e2.entryId, e3.entryId] } }, orderBy: { id: 'asc' } })).map((r: any) => r.decidedByAdminId).sort();
    expect(decidedBy).toEqual([roles.editor.id, roles.admin.id, await qaAdminId()].sort());
    expect(await db().adminActionLog.count({ where: { action: 'tournament.entry_approved', targetId: t.id } })).toBeGreaterThanOrEqual(4); // e1, e2, e3 now, the earlier approved entry
    expect(await db().adminActionLog.count({ where: { action: 'tournament.entry_rejected', targetId: t.id } })).toBe(1);
    expect((await admin('', 'POST', `${url}/${e4.entryId}/approve`)).status).toBe(401);
  });

  test('B43: the page at 1280 and at 390: cards on a phone, no sideways scroll, 44px actions, and the Reject dialog fits the screen', async ({ browser }) => {
    test.setTimeout(240_000);
    const t = await openTournament();
    const mgr = await makeManager('om');
    const submitted = await entryOf(t, mgr);
    const approved = await entryOf(t, mgr, { approve: true });
    const rejected = await entryOf(t, mgr, { area: 1 });
    expect((await admin(await superToken(), 'POST', `/tournaments/${t.id}/entries/${rejected.entryId}/reject`, { decisionNote: 'Please send the registration form again' })).status).toBe(200);

    const page = await adminAs(browser, null, DESK);
    await page.goto(entriesUrl(t.id));
    await expect(adminRow(page, submitted.team.name)).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Organiser' })).toBeVisible();
    await expectNoSidewaysScroll(page);

    await page.setViewportSize(MOB);
    await page.goto(entriesUrl(t.id));
    await expect(adminRow(page, submitted.team.name)).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Organiser' })).toBeHidden(); // the head row is not drawn; each row is a card
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.tn-entries .ct-form-actions .ct-btn')).toBeGreaterThanOrEqual(44);
    await expect(adminRow(page, rejected.team.name)).toContainText('Note: Please send the registration form again');
    await expect(adminRow(page, approved.team.name).getByRole('link', { name: `Players on the ${approved.team.name} entry` })).toBeVisible();
    for (const r of [submitted, approved, rejected]) {
      const box = await adminRow(page, r.team.name).boundingBox();
      expect(box, r.team.name).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(MOB.width + 1);
    }
    // The dialog on a phone: inside the screen, its buttons reachable.
    await page.getByRole('button', { name: `Reject ${submitted.team.name}`, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Reject this entry?' });
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(MOB.width + 1);
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeInViewport();
    await expect(dialog.getByRole('button', { name: 'Reject entry' })).toBeInViewport();
    await expectNoSidewaysScroll(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(await entryRow(submitted.entryId)).toMatchObject({ status: 'submitted' });
    await page.context().close();
  });
});
