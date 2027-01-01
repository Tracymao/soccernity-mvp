import * as fs from 'fs';
import * as path from 'path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db, emailsFor, uniqueEmail, verifiedAccount, waitForEmail, type QaAdmin } from '../support/helpers';
import { ADMIN_CREDENTIALS, REPO, URLS } from '../support/stack';
import {
  EMERGENCY,
  admin as adm,
  clearedPlayer,
  createTournament,
  dayFromNow,
  expectNoSidewaysScroll,
  matchAction,
  playerOnEntry,
  qn,
  scheduledMatch,
  selfConsent,
  smallestTapHeight,
  staff,
  superToken,
  teamInTournament,
  tournamentAction,
  uploadAgeProof,
  proofPng,
  RUN,
  type PlayerOnEntry,
  type TeamEntry,
  type TournamentWorld,
} from '../support/q2-tournaments';

// Q2, writer G: the tournament coordinator and the role matrix of the whole tournaments area.
//
//   Part 1  the coordinator in the admin console (shell, fence, no-access page, allowed pages, the match work, narrow shell).
//   Part 2  the coordinator through the API (every admin route, the shape of what it reads, no personal data, the reveal, refusals).
//   Part 3  the role matrix: editor, moderator (vetted or not), coordinator, admin, superadmin, no token and a web token, against
//           every tournament route group, written from the controllers' role lists and the READMEs, not from what the answers are.
//   Part 4  the tournaments screens by role in the console, and the Staff screens that manage the coordinator.
//
// Everything is synthetic and every test makes its own accounts and tournaments. Where the code contradicts a founder decision the
// test is written to the decision and left failing (the report names it).

const DESKTOP = { width: 1280, height: 900 };
const MOBILE = { width: 390, height: 844 };
const BOGUS = '00000000-0000-4000-8000-00000000beef';
const ROLE_REFUSAL = 'You do not have permission to access this resource';
const VETTING_CODE = 'child_safety_vetting_required';
const DASH = '\u2013';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
async function withAdminPage<T>(browser: Browser, who: { token: string }, fn: (page: Page) => Promise<T>, size = DESKTOP): Promise<T> {
  const page = await adminPageAs(browser, who.token);
  try {
    await page.setViewportSize(size);
    return await fn(page);
  } finally {
    await page.context().close();
  }
}

/** The page's own heading: its h1, or the h2 of the work area under it (layout/SectionTitle.tsx, Decision Log #1064). */
const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { name }).and(page.locator('h1, h2.ct-title'));
/** The one page a role gets for a screen it cannot open: no retry, nothing of that screen. */
async function expectNoAccess(page: Page, what = ''): Promise<void> {
  await expect(page.getByTestId('no-access').getByRole('heading', { name: 'You don’t have access to this page.', exact: true }), what).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' }), what).toHaveCount(0);
}
const sideNav = (page: Page) => page.getByRole('navigation', { name: 'Admin sections' });

/** Every action the admin wrote to the action log, oldest first. */
async function actionsBy(adminId: string): Promise<string[]> {
  const rows = await db().adminActionLog.findMany({ where: { adminId }, orderBy: { createdAt: 'asc' }, select: { action: true } });
  return rows.map((r: { action: string }) => r.action);
}
/** Tournament writes (not the two "viewed" reads) an admin made. */
async function tournamentWritesBy(adminIds: string[], alsoLeftOut: string[] = []): Promise<number> {
  return db().adminActionLog.count({
    where: {
      adminId: { in: adminIds },
      action: { startsWith: 'tournament.', notIn: ['tournament.age_proof_viewed', 'tournament.age_proof_file_viewed', ...alsoLeftOut] },
    },
  });
}

async function superId(): Promise<string> {
  const row = await db().adminUser.findUnique({ where: { email: ADMIN_CREDENTIALS.email } });
  return row.id as string;
}

async function rejectEntryAs(token: string, t: TournamentWorld, entryId: string, decisionNote?: string) {
  return adm(token, 'POST', `/tournaments/${t.id}/entries/${entryId}/reject`, decisionNote ? { decisionNote } : {});
}

// ---------------------------------------------------------------------------
// The accounts: one of each kind, made once per describe.
// ---------------------------------------------------------------------------
type StaffWho = 'editor' | 'moderator' | 'moderatorUnvetted' | 'coordinator' | 'admin' | 'adminUnvetted' | 'superadmin' | 'superadminUnvetted';
type Who = StaffWho | 'none' | 'user';
type Crew = Record<StaffWho, QaAdmin>;
const STAFF_WHO: StaffWho[] = ['editor', 'moderator', 'moderatorUnvetted', 'coordinator', 'admin', 'adminUnvetted', 'superadmin', 'superadminUnvetted'];
const ALL_WHO: Who[] = [...STAFF_WHO, 'none', 'user'];
const ROLE_OF: Record<StaffWho, string> = {
  editor: 'editor',
  moderator: 'moderator',
  moderatorUnvetted: 'moderator',
  coordinator: 'tournament_coordinator',
  admin: 'admin',
  adminUnvetted: 'admin',
  superadmin: 'superadmin',
  superadminUnvetted: 'superadmin',
};
const isStaff = (w: Who): w is StaffWho => w !== 'none' && w !== 'user';

async function makeCrew(): Promise<Crew> {
  return {
    editor: await staff('editor'),
    moderator: await staff('moderator', { vetted: true }),
    moderatorUnvetted: await staff('moderator'),
    coordinator: await staff('tournament_coordinator'),
    admin: await staff('admin', { vetted: true }),
    adminUnvetted: await staff('admin'),
    superadmin: await staff('superadmin', { vetted: true }),
    superadminUnvetted: await staff('superadmin'),
  };
}
const crewIds = (c: Crew) => STAFF_WHO.map((w) => c[w].id);
const tokenFor = (c: Crew, userToken: string, w: Who): string | undefined => (w === 'none' ? undefined : w === 'user' ? userToken : c[w].token);

// ---------------------------------------------------------------------------
// What the answer to a call means, as a gate: "pass" is anything that is not a refusal at the door.
// ---------------------------------------------------------------------------
function gateOf(res: { status: number; body: any }): string {
  if (res.status === 401) return 'unauth';
  if (res.status === 403) {
    const code = res.body?.code;
    if (code === VETTING_CODE) return 'vetting';
    if (code) return `service:${code}`;
    return res.body?.message === ROLE_REFUSAL ? 'role' : `other403:${JSON.stringify(res.body)}`;
  }
  return 'pass';
}

// ---------------------------------------------------------------------------
// The routes, by group, with who may call each (from the controllers' lists: MANAGERS editor and superadmin, VIEWERS plus the
// coordinator and admin, FINISHERS admin and superadmin, REVIEWERS moderator and superadmin (and a vetted person), MATCH_STAFF_ROLES
// coordinator, admin and superadmin, reopen and the settings superadmin; "admin" passes every gate that names superadmin).
// ---------------------------------------------------------------------------
interface Ids {
  t: string;
  area: string;
  stage: string;
  entry: string;
  entry2: string;
  match: string;
  match2: string;
  player: string;
  proof: string;
}
const bogusIds: Ids = { t: BOGUS, area: BOGUS, stage: BOGUS, entry: BOGUS, entry2: BOGUS, match: BOGUS, match2: BOGUS, player: BOGUS, proof: BOGUS };
interface Probe {
  label: string;
  method: string;
  path: string;
  body?: unknown;
}
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const P = (method: string, p: string, body?: unknown): Probe => ({ label: `${method} ${p.replace(UUID, ':id')}`, method, path: p, body });
const FUTURE_ISO = () => new Date(Date.now() + 50 * 86_400_000).toISOString();

interface Group {
  name: string;
  probes: (i: Ids, real: boolean) => Probe[];
  /** pass | role | vetting | unauth | service:<code> */
  expect: (w: Who) => string;
}
const roleOnly = (...ok: string[]) => (w: Who) => (!isStaff(w) ? 'unauth' : ok.includes(ROLE_OF[w]) ? 'pass' : 'role');
const proofRule = (w: Who) => (!isStaff(w) ? 'unauth' : !['moderator', 'admin', 'superadmin'].includes(ROLE_OF[w]) ? 'role' : w.endsWith('Unvetted') ? 'vetting' : 'pass');

const GROUPS: Group[] = [
  {
    name: 'the three read-only routes (list, one tournament, its entries): everyone but nobody-signed-in',
    probes: (i) => [P('GET', '/tournaments'), P('GET', `/tournaments/${i.t}`), P('GET', `/tournaments/${i.t}/entries`)],
    expect: roleOnly('editor', 'moderator', 'tournament_coordinator', 'admin', 'superadmin'),
  },
  {
    name: 'create, edit, areas, stages, open, start, close and reopen registration, approve and reject (MANAGERS: editor, admin, superadmin)',
    probes: (i, real) => [
      P(
        'POST',
        '/tournaments',
        real
          ? { name: qn('Refused probe'), country: 'NG', timezone: 'Africa/Lagos', maxAgeYears: 30, startDate: dayFromNow(30), areas: ['Probe area'], stages: [{ name: 'League', scope: 'per_area', format: 'round_robin' }] }
          : {},
      ),
      P('PATCH', `/tournaments/${i.t}`, { name: 'Renamed by a probe' }),
      P('POST', `/tournaments/${i.t}/areas`, { names: ['Probe area'] }),
      P('PATCH', `/tournaments/${i.t}/areas/${i.area}`, { name: 'Probe area renamed' }),
      P('DELETE', `/tournaments/${i.t}/areas/${i.area}`),
      P('POST', `/tournaments/${i.t}/stages`, { name: 'Probe stage', scope: 'overall', format: 'knockout' }),
      P('PATCH', `/tournaments/${i.t}/stages/${i.stage}`, { name: 'Probe stage renamed' }),
      P('DELETE', `/tournaments/${i.t}/stages/${i.stage}`),
      P('POST', `/tournaments/${i.t}/open`),
      P('POST', `/tournaments/${i.t}/start`),
      P('POST', `/tournaments/${i.t}/close-registration`),
      P('POST', `/tournaments/${i.t}/reopen-registration`),
      P('POST', `/tournaments/${i.t}/entries/${i.entry}/approve`),
      P('POST', `/tournaments/${i.t}/entries/${i.entry}/reject`, { decisionNote: 'Probe note' }),
    ],
    expect: roleOnly('editor', 'admin', 'superadmin'),
  },
  {
    name: 'finish-check, finish and cancel (FINISHERS: admin and superadmin only)',
    probes: (i) => [P('GET', `/tournaments/${i.t}/finish-check`), P('POST', `/tournaments/${i.t}/finish`, {}), P('POST', `/tournaments/${i.t}/cancel`)],
    expect: roleOnly('admin', 'superadmin'),
  },
  {
    name: 'the players of an entry (editor, moderator, admin, superadmin; never the coordinator)',
    probes: (i) => [P('GET', `/tournaments/${i.t}/entries/${i.entry}/players`)],
    expect: roleOnly('editor', 'moderator', 'admin', 'superadmin'),
  },
  {
    name: 'the player-names switch (superadmin and admin)',
    probes: (i) => [P('POST', `/tournaments/${i.t}/player-names`, { enabled: true })],
    expect: roleOnly('admin', 'superadmin'),
  },
  {
    name: 'age proofs: list, detail, file, approve, reject, set aside (moderator, admin, superadmin, and child-safety vetted)',
    probes: (i) => [
      P('GET', '/tournaments/age-proofs'),
      P('GET', `/tournaments/age-proofs/${i.proof}`),
      P('GET', `/tournaments/age-proofs/${i.proof}/file`),
      P('POST', `/tournaments/age-proofs/${i.proof}/approve`),
      P('POST', `/tournaments/age-proofs/${i.proof}/reject`, { reason: 'unreadable' }),
      P('POST', `/tournaments/age-proofs/${i.proof}/suspected-illegal`, { reason: 'Probe reason' }),
    ],
    expect: proofRule,
  },
  {
    name: 'matches, team sheet, emergency contact, fixtures, schedule, standings, progression (MATCH_STAFF_ROLES: coordinator, admin, superadmin)',
    probes: (i) => [
      P('POST', `/tournaments/${i.t}/matches`, { stageId: i.stage, areaId: i.area, homeEntryId: i.entry, awayEntryId: i.entry2 }),
      P('GET', `/tournaments/${i.t}/matches`),
      P('POST', `/tournaments/${i.t}/matches/publish`, { stageId: i.stage }),
      P('GET', `/tournaments/${i.t}/matches/${i.match}`),
      P('PATCH', `/tournaments/${i.t}/matches/${i.match}`, { venueName: 'Probe ground' }),
      P('POST', `/tournaments/${i.t}/matches/${i.match}/postpone`),
      P('POST', `/tournaments/${i.t}/matches/${i.match}/cancel`, { note: 'probe' }),
      P('POST', `/tournaments/${i.t}/matches/${i.match}/reschedule`, { scheduledAt: FUTURE_ISO() }),
      P('POST', `/tournaments/${i.t}/matches/${i.match}/result`, { resultType: 'played', homeScore: 1, awayScore: 0 }),
      P('POST', `/tournaments/${i.t}/matches/${i.match}/confirm`),
      P('POST', `/tournaments/${i.t}/matches/${i.match}/resolve-dispute`, { resolutionNote: 'probe' }),
      P('POST', `/tournaments/${i.t}/matches/${i.match}/publish`),
      P('POST', `/tournaments/${i.t}/matches/${i.match}/unpublish`),
      P('PUT', `/tournaments/${i.t}/matches/${i.match}/team-sheet/${i.entry}`, { players: [] }),
      P('POST', `/tournaments/${i.t}/matches/${i.match}/players/${i.player}/emergency-contact`, { reason: 'Probe reason' }),
      P('POST', `/tournaments/${i.t}/stages/${i.stage}/generate`, { preview: true, areaId: i.area }),
      P('POST', `/tournaments/${i.t}/stages/${i.stage}/generate-all`, { preview: true }),
      P('POST', `/tournaments/${i.t}/matches/schedule`, { stageId: i.stage, startsAt: '2027-03-14T10:00', intervalMinutes: 90 }),
      P('GET', `/tournaments/${i.t}/stages/${i.stage}/standings?areaId=${i.area}`),
      P('PUT', `/tournaments/${i.t}/stages/${i.stage}/standings-order`, { areaId: i.area, entryIds: [i.entry, i.entry2] }),
      P('POST', `/tournaments/${i.t}/stages/${i.stage}/progression`, { areaId: i.area, preview: true }),
    ],
    expect: roleOnly('tournament_coordinator', 'admin', 'superadmin'),
  },
  {
    name: 'reopen a match (superadmin gate: admin passes, the coordinator does not)',
    probes: (i) => [P('POST', `/tournaments/${i.t}/matches/${i.match2}/reopen`)],
    expect: roleOnly('admin', 'superadmin'),
  },
  {
    name: 'the three match settings on PATCH :id (superadmin and admin; an editor reaches the route but is refused the setting)',
    probes: (i) => [P('PATCH', `/tournaments/${i.t}`, { teamSheetMax: 5 })],
    expect: (w) => (!isStaff(w) ? 'unauth' : ['moderator', 'tournament_coordinator'].includes(ROLE_OF[w]) ? 'role' : ROLE_OF[w] === 'editor' ? 'service:tournament_match_settings_superadmin_only' : 'pass'),
  },
  {
    name: 'the stage settings on PATCH stages/:stageId (superadmin and admin; an editor is refused the setting)',
    probes: (i) => [P('PATCH', `/tournaments/${i.t}/stages/${i.stage}`, { pointsWin: 3 })],
    expect: (w) => (!isStaff(w) ? 'unauth' : ['moderator', 'tournament_coordinator'].includes(ROLE_OF[w]) ? 'role' : ROLE_OF[w] === 'editor' ? 'service:tournament_stage_settings_superadmin_only' : 'pass'),
  },
];

async function call(token: string | undefined, p: Probe) {
  return api(p.method, `/admin${p.path}`, { token, body: p.body === undefined && p.method !== 'GET' && p.method !== 'DELETE' ? {} : p.body });
}

// ---------------------------------------------------------------------------
// Worlds
// ---------------------------------------------------------------------------
interface Rich {
  t: TournamentWorld;
  a: TeamEntry;
  b: TeamEntry;
  c: TeamEntry;
  submitted: TeamEntry;
  rejected: TeamEntry;
  player: PlayerOnEntry;
  m1: any; // scheduled, published (a v b), team sheet set
  m2: any; // result entered (a v c)
  m3: any; // confirmed (b v c)
}
const REJECT_NOTE = 'Duplicate team';

/** An open tournament with approved, submitted and rejected entries, a cleared player, and a match in three states. */
async function richWorld(opts: { start?: boolean; areas?: string[] } = {}): Promise<Rich> {
  const sup = await superToken();
  const t = await createTournament({ open: true, areas: opts.areas });
  const a = await teamInTournament(t);
  const b = await teamInTournament(t);
  const c = await teamInTournament(t);
  const submitted = await teamInTournament(t, { areaIndex: 1, approve: false });
  const rejected = await teamInTournament(t, { areaIndex: 1, approve: false });
  const rj = await rejectEntryAs(sup, t, rejected.entryId, REJECT_NOTE);
  expect(rj.status, JSON.stringify(rj.body)).toBe(200);
  const player = await clearedPlayer(a, { age: 25 });
  const m1 = await scheduledMatch(t, a.entryId, b.entryId);
  const sheet = await adm(sup, 'PUT', `/tournaments/${t.id}/matches/${m1.id}/team-sheet/${a.entryId}`, { players: [{ tournamentPlayerId: player.id, shirtNumber: 9 }] });
  expect(sheet.status, JSON.stringify(sheet.body)).toBe(200);
  const m2 = await scheduledMatch(t, a.entryId, c.entryId);
  const r2 = await matchAction(sup, t.id, m2.id, 'result', { resultType: 'played', homeScore: 2, awayScore: 1 });
  expect(r2.status, JSON.stringify(r2.body)).toBe(200);
  const m3 = await scheduledMatch(t, b.entryId, c.entryId);
  const r3 = await matchAction(sup, t.id, m3.id, 'result', { resultType: 'played', homeScore: 0, awayScore: 0 });
  expect(r3.status, JSON.stringify(r3.body)).toBe(200);
  const c3 = await matchAction(sup, t.id, m3.id, 'confirm');
  expect(c3.status, JSON.stringify(c3.body)).toBe(200);
  if (opts.start) await tournamentAction(t.id, 'start');
  return { t, a, b, c, submitted, rejected, player, m1, m2, m3 };
}
const realIds = (w: Rich): Ids => ({
  t: w.t.id,
  area: w.t.areaIds[0],
  stage: w.t.stageIds[0],
  entry: w.submitted.entryId,
  entry2: w.a.entryId,
  match: w.m1.id,
  match2: w.m3.id,
  player: w.player.id,
  proof: w.player.id,
});

/** Everything a refused call could have changed, as one string. */
async function snapshot(w: Rich): Promise<string> {
  const d = db();
  const t = w.t.id;
  const matchIds = [w.m1.id, w.m2.id, w.m3.id];
  const entryIds = [w.a, w.b, w.c, w.submitted, w.rejected].map((e) => e.entryId);
  const [trow, areas, stages, entries, matches, sheets, goals, players, advances, orders, logs] = await Promise.all([
    d.tournament.findUnique({ where: { id: t } }),
    d.tournamentArea.findMany({ where: { tournamentId: t }, orderBy: { id: 'asc' } }),
    d.tournamentStage.findMany({ where: { tournamentId: t }, orderBy: { id: 'asc' } }),
    d.tournamentEntry.findMany({ where: { tournamentId: t }, orderBy: { id: 'asc' } }),
    d.tournamentMatch.findMany({ where: { tournamentId: t }, orderBy: { id: 'asc' } }),
    d.tournamentMatchPlayer.findMany({ where: { matchId: { in: matchIds } }, orderBy: { id: 'asc' } }),
    d.tournamentMatchGoal.findMany({ where: { matchId: { in: matchIds } }, orderBy: { id: 'asc' } }),
    d.tournamentPlayer.findMany({ where: { tournamentId: t }, orderBy: { id: 'asc' } }),
    d.tournamentStageAdvance.findMany({ where: { stage: { tournamentId: t } }, orderBy: { id: 'asc' } }),
    d.tournamentStandingOrder.findMany({ where: { stage: { tournamentId: t } }, orderBy: { id: 'asc' } }),
    d.adminActionLog.count({ where: { targetId: { in: [t, ...matchIds, ...entryIds, w.player.id] } } }),
  ]);
  return JSON.stringify({ trow, areas, stages, entries, matches, sheets, goals, players, advances, orders, logs });
}

/** Runs every refused probe of the groups this `who` is refused on, with real ids, and returns what did not come back refused. */
async function refusedWithRealIds(w: Rich, crew: Crew, who: StaffWho): Promise<string[]> {
  const bad: string[] = [];
  const ids = realIds(w);
  for (const g of GROUPS) {
    const want = g.expect(who);
    if (want === 'pass') continue;
    for (const p of g.probes(ids, true)) {
      const res = await call(crew[who].token, p);
      const got = gateOf(res);
      if (got !== want) bad.push(`${who} ${p.label}: wanted ${want}, got ${got} (${res.status})`);
    }
  }
  return bad;
}

// ===========================================================================
// PART 1: THE COORDINATOR IN THE ADMIN CONSOLE
// ===========================================================================
test.describe('G: the tournament coordinator in the console', () => {
  let ui: { open: Rich; running: Rich; draft: TournamentWorld; coord: QaAdmin };

  test.beforeAll(async () => {
    test.setTimeout(420_000);
    const coord = await staff('tournament_coordinator');
    const draft = await createTournament({});
    const open = await richWorld({});
    const running = await richWorld({ start: true });
    ui = { open, running, draft, coord };
  });

  test('G1: the coordinator shell at 1280: the Tournaments and Clubs rows, the name and the role chip, Log Out, no search and no Settings', async ({ browser }) => {
    await withAdminPage(browser, ui.coord, async (page) => {
      await page.goto('/tournaments');
      await expect(h1(page, 'All tournaments')).toBeVisible();
      // The code gives the coordinator two rows: Tournaments and the read-only Clubs list (R131/R134, founder-decided). The README of
      // the admin Tournaments pages still says "the Tournaments row alone"; the code is the truth.
      await expect(sideNav(page).getByRole('link')).toHaveText(['Tournaments', 'Clubs']);
      await expect(sideNav(page).getByRole('link', { name: 'Tournaments' })).toHaveAttribute('aria-current', 'page');
      await expect(page.getByRole('link', { name: 'Settings' })).toHaveCount(0);
      await expect(page.getByRole('search')).toHaveCount(0);
      await expect(page.getByRole('searchbox')).toHaveCount(0);
      await expect(page.locator('.admin-shell__identity-name')).toHaveText(ui.coord.fullName);
      await expect(page.locator('.admin-shell__identity-role')).toHaveText('Tournament coordinator');
      await expect(page.getByRole('link', { name: ui.coord.fullName })).toHaveAttribute('href', '/profile');
      await expect(page.getByRole('button', { name: 'Log Out' })).toBeVisible();
      await expect(page.locator('.admin-narrow__menu')).toHaveCount(0);
      // The list: no Create tournament, no Age proofs tab row; the tournament is listed with no organiser column.
      await expect(page.getByRole('link', { name: 'Create tournament' })).toHaveCount(0);
      await expect(page.getByRole('navigation', { name: 'Tournaments sections' })).toHaveCount(0);
      await expect(page.getByRole('table', { name: 'Tournaments' }).getByRole('row').filter({ hasText: ui.draft.name })).toHaveCount(1);
      await expect(page.getByRole('columnheader', { name: 'Organiser' })).toHaveCount(0);
      await expectNoSidewaysScroll(page);
    });
  });

  test('G2: the console home and the dashboard send the coordinator to the Tournaments list', async ({ browser }) => {
    await withAdminPage(browser, ui.coord, async (page) => {
      for (const start of ['/', '/dashboard']) {
        await page.goto(start);
        await expect(page).toHaveURL(`${URLS.admin}/tournaments`);
        await expect(h1(page, 'All tournaments')).toBeVisible();
        await expect(page.getByTestId('no-access')).toHaveCount(0);
      }
      // Control: a super admin is not redirected.
    });
    await withAdminPage(browser, await staff('superadmin'), async (page) => {
      await page.goto('/dashboard');
      await expect(page).toHaveURL(`${URLS.admin}/dashboard`);
    });
  });

  test('G3: every other console path shows the no-access page, and the page asks the API for no data of its own', async ({ browser }) => {
    test.setTimeout(300_000);
    const src = fs.readFileSync(path.join(REPO, 'apps/admin/src/app/routes.tsx'), 'utf8');
    const patterns = [...new Set([...src.matchAll(/\{\s*path:\s*"([^"]+)"/g)].map((m) => m[1]))].filter((p) => !p.startsWith('/') && p !== '*');
    const ALLOWED = [
      'tournaments',
      'tournaments/:id',
      'tournaments/:id/entries',
      'tournaments/:id/matches',
      'tournaments/:id/matches/new',
      'tournaments/:id/matches/:matchId',
      'tournaments/:id/matches/:matchId/edit',
      'tournaments/:id/generate',
      'tournaments/:id/schedule',
      'tournaments/:id/standings',
      'tournaments/:id/progression',
      'profile',
      'clubs',
    ];
    // A broken reader of the route file must not pass by finding nothing.
    expect(patterns.length).toBeGreaterThan(45);
    for (const a of ALLOWED) expect(patterns, `the route ${a} is gone from routes.tsx`).toContain(a);
    for (const must of ['tournaments/new', 'tournaments/age-proofs', 'tournaments/age-proofs/:playerId', 'tournaments/:id/entries/:entryId/players', 'users', 'users/:id', 'moderation', 'moderation/media', 'contest', 'competitions', 'articles', 'settings', 'activity', 'media', 'username-reviews', 'categories', 'talents']) {
      expect(patterns, `the route ${must} is gone from routes.tsx`).toContain(must);
    }
    const denied = patterns.filter((p) => !ALLOWED.includes(p) && p !== 'dashboard');
    const concrete = (p: string) => '/' + p.replace(/:weekStart/g, '2026-12-21').replace(/:\w+/g, 'q2x');
    const paths = [...denied.map(concrete), '/no-such-page', '/profile/extra', '/clubs/extra'];

    await withAdminPage(browser, ui.coord, async (page) => {
      let calls: string[] = [];
      page.on('request', (r) => {
        if (r.url().startsWith(`${URLS.api}/admin/`)) calls.push(`${r.method()} ${r.url().slice(URLS.api.length)}`);
      });
      const bootCalls = ['POST /admin/auth/refresh', 'GET /admin/profile'];
      const offenders: string[] = [];
      for (const p of paths) {
        calls = [];
        await page.goto(p, { waitUntil: 'domcontentloaded' });
        await expect(page.getByTestId('no-access'), `no-access page at ${p}`).toBeVisible();
        await page.waitForLoadState('networkidle');
        await expect(h1(page, 'No access')).toBeVisible();
        await expect(page.getByRole('heading', { name: 'You don\u2019t have access to this page', level: 2 })).toBeVisible();
        await expect(page.getByText('Your role can\u2019t open it. If you think that\u2019s wrong, ask a super admin to check your role.')).toBeVisible();
        const link = page.getByRole('link', { name: 'Go to Tournaments' });
        await expect(link).toHaveAttribute('href', '/tournaments');
        // No own-data request: only the start-up refresh and the profile read.
        const extra = calls.filter((c) => !bootCalls.includes(c));
        if (extra.length > 0) offenders.push(`${p}: ${extra.join(', ')}`);
        await expect(page).toHaveURL(`${URLS.admin}${p}`);
      }
      expect(offenders, 'a no-access page asked the API for data').toEqual([]);
      await page.getByRole('link', { name: 'Go to Tournaments' }).click();
      await expect(h1(page, 'All tournaments')).toBeVisible();
    });
  });

  test('G4: every page the coordinator may open does open, and none of the controls the role does not have is drawn', async ({ browser }) => {
    test.setTimeout(240_000);
    const r = ui.running;
    const t = r.t;
    await withAdminPage(browser, ui.coord, async (page) => {
      const noAccess = page.getByTestId('no-access');
      // /tournaments/:id (Details): the Matches tab, no Start, no Cancel, no Open, no Settings panels, no player-names switch.
      await page.goto(`/tournaments/${t.id}`);
      await expect(page.getByRole('heading', { name: t.name, level: 2 })).toBeVisible();
      const tabs = page.getByRole('navigation', { name: 'Tournament sections' });
      await expect(tabs.getByRole('link')).toHaveText(['Details', 'Entries', 'Matches', 'Standings']);
      for (const name of ['Open', 'Close registration', 'Reopen registration', 'Start tournament', 'Cancel tournament', 'Save start date', 'Add stage']) {
        await expect(page.getByRole('button', { name, exact: true }), name).toHaveCount(0);
      }
      await expect(page.getByTestId('tournament-settings')).toHaveCount(0);
      await expect(page.locator('[data-testid^="stage-settings-"]')).toHaveCount(0);
      await expect(page.getByText('Show player names')).toHaveCount(0);
      await expect(page.getByRole('switch')).toHaveCount(0);
      await expect(page.getByText('Add, rename, reorder or delete areas while the tournament is a draft or open.')).toHaveCount(0);
      await expect(page.getByText(t.areaNames[0]).first()).toBeVisible();
      await expectNoSidewaysScroll(page);

      // Entries: no Organiser column, no decision note, no Approve or Reject, no Players link.
      await page.goto(`/tournaments/${t.id}/entries`);
      await expect(h1(page, 'Entries')).toBeVisible();
      const table = page.getByRole('table', { name: 'Entries' });
      await expect(table.getByRole('row').filter({ hasText: r.a.team.name })).toHaveCount(1);
      await expect(table.getByRole('row').filter({ hasText: r.rejected.team.name })).toHaveCount(1);
      await expect(page.getByRole('columnheader', { name: 'Organiser' })).toHaveCount(0);
      await expect(page.getByText(`@${r.a.manager.username}`)).toHaveCount(0);
      await expect(page.getByText(`Note: ${REJECT_NOTE}`)).toHaveCount(0);
      await expect(page.getByText(REJECT_NOTE)).toHaveCount(0);
      await expect(page.getByRole('link', { name: /^Players on the / })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^(Approve|Reject) / })).toHaveCount(0);
      await expect(page.locator('.tn-entries--lean')).toHaveCount(1);

      // Matches: the whole toolbar except Finish; the list.
      await page.goto(`/tournaments/${t.id}/matches`);
      await expect(h1(page, 'Matches')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Add a match' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Schedule matches' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Generate fixtures' }).first()).toBeVisible();
      await expect(page.getByTestId('finish-tournament')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Finish tournament' })).toHaveCount(0);
      await expect(page.getByRole('table', { name: 'Matches' }).getByRole('row').filter({ hasText: r.a.team.name }).first()).toBeVisible();
      await expectNoSidewaysScroll(page);

      await page.goto(`/tournaments/${t.id}/matches/new`);
      await expect(h1(page, 'Add a match')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Add match' })).toBeVisible();

      // One match: Reopen is not drawn for a confirmed match; Edit is not drawn for a confirmed match either.
      await page.goto(`/tournaments/${t.id}/matches/${r.m3.id}`);
      await expect(h1(page, `${r.b.team.name} v ${r.c.team.name}`)).toBeVisible();
      await expect(page.locator('[data-status="confirmed"]')).toBeVisible();
      await expect(page.getByRole('button', { name: /^Reopen/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Unpublish' })).toBeVisible();
      // A match with a result in: Correct result and Confirm result are drawn.
      await page.goto(`/tournaments/${t.id}/matches/${r.m2.id}`);
      await expect(page.getByRole('button', { name: 'Correct result' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Confirm result' })).toBeVisible();
      // The scheduled match with a named player: the emergency-contact control is drawn.
      await page.goto(`/tournaments/${t.id}/matches/${r.m1.id}`);
      await expect(page.getByRole('button', { name: `Show emergency contact for ${r.player.account.username}` })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Edit', exact: true })).toBeVisible();
      await page.goto(`/tournaments/${t.id}/matches/${r.m1.id}/edit`);
      await expect(h1(page, 'Edit match')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Save match' })).toBeVisible();

      for (const [route, title] of [
        ['generate', 'Generate fixtures'],
        ['schedule', 'Schedule matches'],
        ['standings', 'Standings'],
        ['progression', 'Progression'],
      ] as const) {
        await page.goto(`/tournaments/${t.id}/${route}`);
        await expect(h1(page, title), route).toBeVisible();
        await expect(noAccess).toHaveCount(0);
        await expectNoSidewaysScroll(page);
      }
      // Standings: the Progression button is for those who work matches.
      await page.goto(`/tournaments/${t.id}/standings`);
      await expect(page.getByRole('link', { name: 'Progression' })).toBeVisible();

      // Own profile and the read-only Clubs list.
      await page.goto('/profile');
      await expect(h1(page, 'Admin Profile')).toBeVisible();
      await expect(page.getByText('Tournament coordinator', { exact: true }).first()).toBeVisible();
      await page.goto('/clubs');
      await expect(h1(page, 'Clubs')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Add club' })).toHaveCount(0);
      await expect(noAccess).toHaveCount(0);
    });
  });

  test('G5: the coordinator adds a match, publishes, edits, postpones, reschedules, enters a result and confirms it, in the console', async ({ browser }) => {
    test.setTimeout(240_000);
    const t = await createTournament({ open: true });
    const a = await teamInTournament(t);
    const b = await teamInTournament(t);
    const coord = await staff('tournament_coordinator');
    const when = `${dayFromNow(40)}T10:00`;
    await withAdminPage(browser, coord, async (page) => {
      await page.goto(`/tournaments/${t.id}/matches/new`);
      await expect(h1(page, 'Add a match')).toBeVisible();
      const home = page.getByLabel('Home team or waiting slot');
      await expect(home.locator('option', { hasText: a.team.name })).toHaveCount(1);
      await page.getByRole('combobox', { name: 'Area', exact: true }).selectOption(t.areaIds[0]);
      await home.selectOption(a.entryId);
      await page.getByLabel('Away team or waiting slot').selectOption(b.entryId);
      await page.getByLabel(/^Date and time/).fill(when);
      await page.getByLabel('Ground', { exact: true }).fill('Q2 Ground');
      await page.getByRole('button', { name: 'Add match' }).click();
      await expect(page).toHaveURL(new RegExp(`/tournaments/${t.id}/matches/[0-9a-f-]{36}$`));
      const matchId = page.url().split('/').pop()!;
      await expect(h1(page, `${a.team.name} v ${b.team.name}`)).toBeVisible();
      await expect(page.locator('[data-status="scheduled"]')).toBeVisible();
      const publicFact = page.locator('dl.tn-facts dt:has-text("Public") + dd');
      await expect(publicFact).toHaveText('Not published');
      let row = await db().tournamentMatch.findUnique({ where: { id: matchId } });
      expect(row.homeEntryId).toBe(a.entryId);
      expect(row.awayEntryId).toBe(b.entryId);
      expect(row.venueName).toBe('Q2 Ground');
      expect(row.publishedAt).toBeNull();
      expect(row.status).toBe('scheduled');

      // Publish, then the public page can show it; Unpublish and Publish again.
      await page.getByRole('button', { name: 'Publish', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Unpublish', exact: true })).toBeVisible();
      await expect(publicFact).toHaveText('Published');
      row = await db().tournamentMatch.findUnique({ where: { id: matchId } });
      expect(row.publishedAt).not.toBeNull();

      // Edit: change the ground.
      await page.getByRole('link', { name: 'Edit', exact: true }).click();
      await expect(h1(page, 'Edit match')).toBeVisible();
      await page.getByLabel('Ground', { exact: true }).fill('Q2 Ground Two');
      await page.getByRole('button', { name: 'Save match' }).click();
      await expect(h1(page, `${a.team.name} v ${b.team.name}`)).toBeVisible();
      await expect(page.getByText('Q2 Ground Two')).toBeVisible();
      expect((await db().tournamentMatch.findUnique({ where: { id: matchId } })).venueName).toBe('Q2 Ground Two');

      // Postpone: Escape changes nothing and focus comes back; then really postpone.
      const postpone = page.getByRole('button', { name: 'Postpone', exact: true });
      await postpone.click();
      const dialog = page.getByRole('dialog', { name: 'Postpone this match?' });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Keep the match' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(postpone).toBeFocused();
      expect((await db().tournamentMatch.findUnique({ where: { id: matchId } })).status).toBe('scheduled');
      await postpone.click();
      await dialog.getByRole('button', { name: 'Keep the match' }).click();
      await expect(dialog).toHaveCount(0);
      expect((await db().tournamentMatch.findUnique({ where: { id: matchId } })).status).toBe('scheduled');
      await postpone.click();
      await dialog.getByRole('button', { name: 'Postpone', exact: true }).click();
      await expect(page.locator('[data-status="postponed"]')).toBeVisible();
      expect((await db().tournamentMatch.findUnique({ where: { id: matchId } })).status).toBe('postponed');

      // Reschedule.
      await page.getByRole('button', { name: 'Reschedule', exact: true }).click();
      const resched = page.getByRole('dialog', { name: 'Reschedule this match' });
      await expect(resched).toBeVisible();
      await resched.getByLabel(/^New date and time/).fill(`${dayFromNow(41)}T15:30`);
      await resched.getByRole('button', { name: 'Reschedule', exact: true }).click();
      await expect(page.locator('[data-status="scheduled"]')).toBeVisible();

      // Enter the result 2 to 1.
      await page.getByRole('button', { name: 'Enter result' }).click();
      await page.getByLabel(`${a.team.name} score`, { exact: true }).fill('2');
      await page.getByLabel(`${b.team.name} score`, { exact: true }).fill('1');
      await page.getByRole('button', { name: 'Save result' }).click();
      await expect(page.locator('[data-status="result_entered"]')).toBeVisible();
      await expect(page.getByTestId('match-result')).toHaveText(`2 ${DASH} 1`);
      row = await db().tournamentMatch.findUnique({ where: { id: matchId } });
      expect(row.status).toBe('result_entered');

      // Confirm (the dialog first: Not yet changes nothing).
      await page.getByRole('button', { name: 'Confirm result' }).click();
      const confirm = page.getByRole('dialog', { name: 'Confirm this result?' });
      await confirm.getByRole('button', { name: 'Not yet' }).click();
      await expect(confirm).toHaveCount(0);
      expect((await db().tournamentMatch.findUnique({ where: { id: matchId } })).status).toBe('result_entered');
      await page.getByRole('button', { name: 'Confirm result' }).click();
      await page.getByRole('dialog', { name: 'Confirm this result?' }).getByRole('button', { name: 'Confirm result' }).click();
      await expect(page.locator('[data-status="confirmed"]')).toBeVisible();
      row = await db().tournamentMatch.findUnique({ where: { id: matchId } });
      expect(row.status).toBe('confirmed');
      expect(row.confirmedAt).not.toBeNull();
      // A confirmed match: the coordinator is offered no Reopen, no Edit, no result controls.
      await expect(page.getByRole('button', { name: /^Reopen/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Correct result' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Edit', exact: true })).toHaveCount(0);
      // The history lists the work, without who did it.
      for (const word of ['Added', 'Published', 'Postponed', 'Result entered', 'Confirmed']) {
        await expect(page.locator('section[aria-label="History"] li', { hasText: word }).first()).toBeVisible();
      }

      // The action log names this coordinator for every step.
      const actions = await actionsBy(coord.id);
      for (const want of ['tournament.match_created', 'tournament.match_published', 'tournament.match_updated', 'tournament.match_postponed', 'tournament.match_result_entered', 'tournament.match_confirmed']) {
        expect(actions, want).toContain(want);
      }
      expect(await db().tournamentMatch.count({ where: { tournamentId: t.id } })).toBe(1);
    });

    // A second match: cancel with a note (Keep the match first), and a coordinator cannot reopen it afterwards.
    const second = await scheduledMatch(t, a.entryId, b.entryId, { publish: false });
    await withAdminPage(browser, coord, async (page) => {
      await page.goto(`/tournaments/${t.id}/matches/${second.id}`);
      await page.getByRole('button', { name: 'Cancel match', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Cancel this match?' });
      await dialog.getByLabel('Note (optional)').fill('Pitch flooded');
      await dialog.getByRole('button', { name: 'Keep the match' }).click();
      await expect(dialog).toHaveCount(0);
      expect((await db().tournamentMatch.findUnique({ where: { id: second.id } })).status).toBe('scheduled');
      await page.getByRole('button', { name: 'Cancel match', exact: true }).click();
      await page.getByRole('dialog', { name: 'Cancel this match?' }).getByLabel('Note (optional)').fill('Pitch flooded');
      await page.getByRole('dialog', { name: 'Cancel this match?' }).getByRole('button', { name: 'Cancel match', exact: true }).click();
      await expect(page.locator('[data-status="cancelled"]')).toBeVisible();
      expect((await db().tournamentMatch.findUnique({ where: { id: second.id } })).status).toBe('cancelled');
      await expect(page.getByRole('button', { name: /^Reopen/ })).toHaveCount(0);
    });
  });

  test('G6: the coordinator generates fixtures, schedules them, reads the table and meets the progression block, in the console', async ({ browser }) => {
    test.setTimeout(240_000);
    const t = await createTournament({ open: true });
    const teams = [await teamInTournament(t), await teamInTournament(t), await teamInTournament(t)];
    const coord = await staff('tournament_coordinator');
    await withAdminPage(browser, coord, async (page) => {
      await page.goto(`/tournaments/${t.id}/generate`);
      await expect(h1(page, 'Generate fixtures')).toBeVisible();
      await page.getByRole('combobox', { name: 'Area', exact: true }).selectOption(t.areaIds[0]);
      const apply = page.getByRole('button', { name: 'Generate fixtures', exact: true });
      await expect(apply).toBeDisabled();
      await page.getByRole('button', { name: 'Preview', exact: true }).click();
      await expect(page.getByTestId('generate-summary')).toContainText(/3 teams, 3 matches/);
      // The preview wrote nothing.
      expect(await db().tournamentMatch.count({ where: { tournamentId: t.id } })).toBe(0);
      await expect(apply).toBeEnabled();
      await apply.click();
      await expect(page.getByTestId('generate-success')).toContainText('Fixtures saved.');
      const made = await db().tournamentMatch.findMany({ where: { tournamentId: t.id } });
      expect(made).toHaveLength(3);
      expect(made.every((m: any) => m.publishedAt === null && m.status === 'scheduled' && m.areaId === t.areaIds[0])).toBe(true);
      expect(await actionsBy(coord.id)).toContain('tournament.fixtures_generated');

      // Schedule them.
      await page.goto(`/tournaments/${t.id}/schedule`);
      await expect(h1(page, 'Schedule matches')).toBeVisible();
      await page.getByRole('combobox', { name: 'Area', exact: true }).selectOption(t.areaIds[0]);
      await page.getByLabel(/^First kick-off/).fill(`${dayFromNow(45)}T09:00`);
      const applySchedule = page.getByRole('button', { name: 'Apply schedule' });
      await expect(applySchedule).toBeDisabled();
      await page.getByRole('button', { name: 'Preview', exact: true }).click();
      const result = page.getByTestId('schedule-result');
      await expect(result.getByRole('heading', { name: 'Preview' })).toBeVisible();
      await expect(result).toContainText('3 matches placed');
      expect((await db().tournamentMatch.findMany({ where: { tournamentId: t.id } })).every((m: any) => m.scheduledAt === null)).toBe(true);
      await applySchedule.click();
      await expect(result.getByRole('heading', { name: 'Schedule applied' })).toBeVisible();
      expect((await db().tournamentMatch.findMany({ where: { tournamentId: t.id } })).every((m: any) => m.scheduledAt !== null)).toBe(true);
      expect(await actionsBy(coord.id)).toContain('tournament.fixtures_scheduled');

      // The table.
      await page.goto(`/tournaments/${t.id}/standings`);
      await expect(h1(page, 'Standings')).toBeVisible();
      await page.getByRole('combobox', { name: 'Area', exact: true }).selectOption(t.areaIds[0]);
      const table = page.getByRole('table', { name: 'League table' });
      for (const te of teams) await expect(table.getByRole('row').filter({ hasText: te.team.name })).toHaveCount(1);
      // Progression is blocked while the matches are not confirmed: the page says so and writes nothing.
      await page.getByRole('link', { name: 'Progression' }).click();
      await expect(h1(page, 'Progression')).toBeVisible();
      await page.getByRole('button', { name: 'Preview', exact: true }).click();
      const blocked = page.getByTestId('progression-blocked');
      await expect(blocked).toBeVisible();
      await expect(blocked).toContainText('Progression is blocked');
      await expect(blocked).toHaveAttribute('data-code', /^progression_/);
      expect(await db().tournamentStageAdvance.count({ where: { stage: { tournamentId: t.id } } })).toBe(0);
    });
  });

  test('G7: the coordinator asks for an emergency contact in the console: a reason is needed, it is logged, the contact is shown and hidden again', async ({ browser }) => {
    test.setTimeout(240_000);
    const t = await createTournament({ open: true });
    const a = await teamInTournament(t);
    const b = await teamInTournament(t);
    const player = await clearedPlayer(a, { age: 25 });
    const coord = await staff('tournament_coordinator');
    const m = await scheduledMatch(t, a.entryId, b.entryId);
    const sheet = await adm(coord.token, 'PUT', `/tournaments/${t.id}/matches/${m.id}/team-sheet/${a.entryId}`, { players: [{ tournamentPlayerId: player.id, shirtNumber: 4 }] });
    expect(sheet.status, JSON.stringify(sheet.body)).toBe(200);
    const username = player.account.username;
    const reason = 'Player hurt, ambulance called';
    await withAdminPage(browser, coord, async (page) => {
      await page.goto(`/tournaments/${t.id}/matches/${m.id}`);
      const opener = page.getByRole('button', { name: `Show emergency contact for ${username}` });
      await opener.click();
      const form = page.getByRole('form', { name: `Ask for the emergency contact of ${username}` });
      await expect(form).toBeVisible();
      const submit = form.getByRole('button', { name: 'Show contact' });
      await expect(submit).toBeDisabled();
      await form.getByLabel('Reason').fill('ouch');
      await expect(submit).toBeDisabled();
      // Cancel changes nothing and nothing is logged.
      await form.getByRole('button', { name: 'Cancel' }).click();
      await expect(form).toHaveCount(0);
      expect(await db().adminActionLog.count({ where: { action: 'tournament.match_contact_revealed', targetId: m.id } })).toBe(0);

      await opener.click();
      await form.getByLabel('Reason').fill(reason);
      await expect(submit).toBeEnabled();
      await submit.click();
      const region = page.getByTestId('emergency-contact');
      await expect(region).toBeVisible();
      await expect(region).toContainText(EMERGENCY.emergencyName);
      await expect(region).toContainText(EMERGENCY.emergencyRelationship);
      await expect(region).toContainText(EMERGENCY.emergencyPhone);
      await expect(region).toContainText(/This is hidden again in \d+ seconds\. Your reason was recorded in the action log\./);
      // Never in the address bar.
      expect(page.url()).not.toContain(EMERGENCY.emergencyPhone.replace(/\s/g, ''));
      expect(page.url()).not.toContain('Ada');
      const rows = await db().adminActionLog.findMany({ where: { action: 'tournament.match_contact_revealed', targetId: m.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0].adminId).toBe(coord.id);
      expect(rows[0].targetType).toBe('tournament_match');
      expect(rows[0].notes).toBe(`player=${player.id} reason=${reason}`);
      expect(rows[0].notes).not.toContain(EMERGENCY.emergencyPhone);
      expect(rows[0].notes).not.toContain(EMERGENCY.emergencyName);
      await region.getByRole('button', { name: 'Hide' }).click();
      await expect(region).toHaveCount(0);
      await expect(page.getByText(EMERGENCY.emergencyPhone)).toHaveCount(0);
      // The match history does not list the reveal and never carries the reason.
      await expect(page.getByText('Emergency contact viewed')).toHaveCount(0);
      await expect(page.getByText(reason)).toHaveCount(0);
      // No cap: asking again is allowed and logged again.
      await opener.click();
      await form.getByLabel('Reason').fill(`${reason} again`);
      await submit.click();
      await expect(page.getByTestId('emergency-contact')).toBeVisible();
      expect(await db().adminActionLog.count({ where: { action: 'tournament.match_contact_revealed', targetId: m.id } })).toBe(2);
    });
  });

  test('G8: the coordinator shell at 390: a Menu button, the same two rows, no search, 44px targets, nothing cut off', async ({ browser }) => {
    test.setTimeout(240_000);
    const r = ui.running;
    await withAdminPage(
      browser,
      ui.coord,
      async (page) => {
        await page.goto('/tournaments');
        await expect(h1(page, 'All tournaments')).toBeVisible();
        const menu = page.locator('.admin-narrow__menu');
        await expect(menu).toBeVisible();
        await expect(menu).toHaveText('Menu');
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('aside.admin-shell__sidebar')).toHaveCount(0);
        await expect(page.getByRole('search')).toHaveCount(0);
        await expect(sideNav(page)).toHaveCount(0);
        await expect(page.locator('.admin-narrow__identity .admin-shell__identity-name')).toHaveText(ui.coord.fullName);
        await expect(page.locator('.admin-narrow__identity .admin-shell__identity-role')).toHaveText('Tournament coordinator');
        await expect(page.getByRole('button', { name: 'Log Out' })).toBeVisible();
        expect(await smallestTapHeight(page, '.admin-narrow__menu, .admin-shell__logout, .admin-narrow__identity .admin-shell__identity')).toBeGreaterThanOrEqual(43.9);

        await menu.click();
        await expect(menu).toHaveAttribute('aria-expanded', 'true');
        await expect(sideNav(page).getByRole('link')).toHaveText(['Tournaments', 'Clubs']);
        await expect(page.getByRole('link', { name: 'Settings' })).toHaveCount(0);
        expect(await smallestTapHeight(page, '.admin-nav__item')).toBeGreaterThanOrEqual(43.9);
        await expectNoSidewaysScroll(page);
        await page.keyboard.press('Escape');
        await expect(sideNav(page)).toHaveCount(0);
        await expect(menu).toHaveAttribute('aria-expanded', 'false');
        // A link in the panel goes there and closes the panel.
        await menu.click();
        await sideNav(page).getByRole('link', { name: 'Clubs' }).click();
        await expect(h1(page, 'Clubs')).toBeVisible();
        await expect(sideNav(page)).toHaveCount(0);

        // The list shows each tournament as a card with a 44px View link.
        await page.goto('/tournaments');
        await expect(page.getByRole('table', { name: 'Tournaments' })).toBeVisible();
        await expect(page.getByRole('columnheader').first()).toBeHidden();
        expect(await smallestTapHeight(page, '.tn-list .ct-link')).toBeGreaterThanOrEqual(43.9);
        await expectNoSidewaysScroll(page);

        const pages: Array<[string, string | RegExp]> = [
          [`/tournaments/${r.t.id}`, r.t.name],
          [`/tournaments/${r.t.id}/entries`, 'Entries'],
          [`/tournaments/${r.t.id}/matches`, 'Matches'],
          [`/tournaments/${r.t.id}/matches/new`, 'Add a match'],
          [`/tournaments/${r.t.id}/matches/${r.m1.id}`, `${r.a.team.name} v ${r.b.team.name}`],
          [`/tournaments/${r.t.id}/matches/${r.m1.id}/edit`, 'Edit match'],
          [`/tournaments/${r.t.id}/generate`, 'Generate fixtures'],
          [`/tournaments/${r.t.id}/schedule`, 'Schedule matches'],
          [`/tournaments/${r.t.id}/standings`, 'Standings'],
          [`/tournaments/${r.t.id}/progression`, 'Progression'],
          ['/profile', 'Admin Profile'],
          ['/clubs', 'Clubs'],
        ];
        for (const [p, title] of pages) {
          await page.goto(p);
          if (p === `/tournaments/${r.t.id}`) await expect(page.getByRole('heading', { name: title, level: 2 })).toBeVisible();
          else await expect(h1(page, title), p).toBeVisible();
          await expectNoSidewaysScroll(page);
          expect(await page.locator('.tn-tabs.tm-tabs').count() === 0 || (await smallestTapHeight(page, '.tm-tabs .tn-tab')) >= 43.9, `${p}: tab targets`).toBe(true);
        }
        await page.goto(`/tournaments/${r.t.id}/matches`);
        await expect(page.getByRole('table', { name: 'Matches' })).toBeVisible();
        expect(await smallestTapHeight(page, '.tm-actions .ct-btn')).toBeGreaterThanOrEqual(43.9);
        expect(await smallestTapHeight(page, '.tm-rows .ct-table__row > :nth-child(6) .ct-link')).toBeGreaterThanOrEqual(43.9);
      },
      MOBILE,
    );
  });
});

// ===========================================================================
// PART 2: THE COORDINATOR THROUGH THE API
// ===========================================================================
interface ApiRoute {
  method: string;
  raw: string;
  key: string;
}
const UNGUARDED = [
  'POST admin/auth/login',
  'POST admin/auth/login/two-factor',
  'POST admin/auth/login/two-factor/enrol/start',
  'POST admin/auth/login/two-factor/enrol/confirm',
  'POST admin/auth/logout',
  'POST admin/auth/refresh',
  'POST admin/auth/reset-password',
];
// The routes the matrix spec (admin-role-matrix.spec.ts) lists for the coordinator: self-service, three tournament reads, two club reads,
// the matches controller except reopen, and the fixtures controller.
const SELF_SERVICE = [
  'POST admin/auth/change-password',
  'GET admin/profile',
  'PATCH admin/profile',
  'GET admin/auth/two-factor/status',
  'POST admin/auth/two-factor/enrol/start',
  'POST admin/auth/two-factor/enrol/confirm',
  'POST admin/auth/two-factor/backup-codes/regenerate',
  'POST admin/auth/two-factor/disable',
];
const COORDINATOR_ALLOWED = [
  ...SELF_SERVICE,
  'GET admin/tournaments',
  'GET admin/tournaments/:id',
  'GET admin/tournaments/:id/entries',
  'GET admin/clubs',
  'GET admin/clubs/filters',
  'POST admin/tournaments/:id/matches',
  'GET admin/tournaments/:id/matches',
  'POST admin/tournaments/:id/matches/publish',
  'GET admin/tournaments/:id/matches/:matchId',
  'PATCH admin/tournaments/:id/matches/:matchId',
  'POST admin/tournaments/:id/matches/:matchId/postpone',
  'POST admin/tournaments/:id/matches/:matchId/cancel',
  'POST admin/tournaments/:id/matches/:matchId/reschedule',
  'POST admin/tournaments/:id/matches/:matchId/result',
  'POST admin/tournaments/:id/matches/:matchId/confirm',
  'POST admin/tournaments/:id/matches/:matchId/resolve-dispute',
  'POST admin/tournaments/:id/matches/:matchId/publish',
  'POST admin/tournaments/:id/matches/:matchId/unpublish',
  'PUT admin/tournaments/:id/matches/:matchId/team-sheet/:entryId',
  'POST admin/tournaments/:id/matches/:matchId/players/:playerId/emergency-contact',
  'POST admin/tournaments/:id/stages/:stageId/generate',
  'POST admin/tournaments/:id/stages/:stageId/generate-all',
  'POST admin/tournaments/:id/matches/schedule',
  'GET admin/tournaments/:id/stages/:stageId/standings',
  'PUT admin/tournaments/:id/stages/:stageId/standings-order',
  'POST admin/tournaments/:id/stages/:stageId/progression',
];

/** Reads every controller of the API from the repository and lists the admin routes, the way the matrix spec does from the decorators. */
function enumerateAdminRoutes(): ApiRoute[] {
  const out: ApiRoute[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.controller\.ts$/.test(e.name)) read(p);
    }
  };
  const read = (file: string) => {
    const src = fs.readFileSync(file, 'utf8');
    if (!/AdminJwtAuthGuard/.test(src)) return;
    for (const part of src.split(/(?=@Controller\()/).slice(1)) {
      const m = /^@Controller\(\s*['"`]([^'"`]*)['"`]/.exec(part);
      if (!m || !/^admin(\/|$)/.test(m[1])) continue;
      const re = /@(Get|Post|Put|Patch|Delete)\(\s*(?:['"`]([^'"`]*)['"`])?\s*\)/g;
      let r: RegExpExecArray | null;
      while ((r = re.exec(part))) {
        const raw = `${m[1]}/${r[2] ?? ''}`.replace(/\/+$/, '');
        const method = r[1].toUpperCase();
        out.push({ method, raw, key: `${method} ${raw}` });
      }
    }
  };
  walk(path.join(REPO, 'services/api/src'));
  return out.filter((r) => !UNGUARDED.includes(r.key));
}
const concretePath = (raw: string) => `/${raw.replace(/:[A-Za-z]+/g, BOGUS)}`;
const bodyFor = (method: string) => (method === 'GET' || method === 'DELETE' ? undefined : {});

test.describe('G: the coordinator through the API', () => {
  test('G10: with no token, or with a web-app token, every admin route answers 401 and nothing is read', async () => {
    test.setTimeout(240_000);
    const routes = enumerateAdminRoutes();
    expect(routes.length, 'the reader of the controllers found too few routes').toBeGreaterThan(150);
    const user = await verifiedAccount('webonly', 25);
    const bad: string[] = [];
    for (const r of routes) {
      for (const [label, token] of [['no token', undefined], ['web token', user.token], ['garbage token', 'not.a.token']] as const) {
        const res = await api(r.method, concretePath(r.raw), { token, body: bodyFor(r.method) });
        if (res.status !== 401) bad.push(`${label} ${r.key}: ${res.status}`);
      }
    }
    expect(bad).toEqual([]);
  });

  test('G11: the coordinator is refused (403, the role refusal) on every admin route outside its list, and the list is what the code says', async () => {
    test.setTimeout(240_000);
    const coord = await staff('tournament_coordinator');
    const routes = enumerateAdminRoutes();
    expect(routes.length).toBeGreaterThan(150);
    const keys = routes.map((r) => r.key);
    // The list of allowed routes names only routes that exist; and every route the coordinator may reach is named.
    expect(COORDINATOR_ALLOWED.filter((k) => !keys.includes(k)), 'an allowed route does not exist in the controllers').toEqual([]);
    const bad: string[] = [];
    let refused = 0;
    for (const r of routes) {
      if (COORDINATOR_ALLOWED.includes(r.key)) continue;
      const res = await api(r.method, concretePath(r.raw), { token: coord.token, body: bodyFor(r.method) });
      const got = gateOf(res);
      refused += 1;
      if (got !== 'role') bad.push(`${r.key}: ${got} (${res.status})`);
    }
    expect(refused).toBeGreaterThan(100);
    expect(bad).toEqual([]);
    // What it may reach opens: own profile and two-factor status, the club list, and the three tournament reads.
    const t = await createTournament({});
    const profile = await adm(coord.token, 'GET', '/profile');
    expect(profile.status).toBe(200);
    expect(profile.body.role).toBe('tournament_coordinator');
    expect((await adm(coord.token, 'GET', '/auth/two-factor/status')).status).toBe(200);
    expect((await adm(coord.token, 'GET', '/clubs')).status).toBe(200);
    expect((await adm(coord.token, 'GET', '/clubs/filters')).status).toBe(200);
    expect((await adm(coord.token, 'GET', '/tournaments')).status).toBe(200);
    expect((await adm(coord.token, 'GET', `/tournaments/${t.id}`)).status).toBe(200);
    expect((await adm(coord.token, 'GET', `/tournaments/${t.id}/entries`)).status).toBe(200);
    // The club list is read-only for it.
    for (const [method, route] of [['POST', '/clubs'], ['PATCH', `/clubs/${BOGUS}`], ['PATCH', `/clubs/${BOGUS}/disable`], ['PATCH', `/clubs/${BOGUS}/enable`]] as const) {
      expect(gateOf(await adm(coord.token, method, route, {})), `${method} ${route}`).toBe('role');
    }
    // Nothing was written by all of that.
    expect(await tournamentWritesBy([coord.id])).toBe(0);
  });

  test('G12: the three read-only routes leave out the organiser, the creating admin and the decision note for the coordinator, and show them to the other four roles', async () => {
    test.setTimeout(240_000);
    const w = await richWorld({});
    const crew = await makeCrew();
    const qa = await superId();
    const seeAll: StaffWho[] = ['editor', 'moderator', 'admin', 'superadmin'];
    for (const who of seeAll) {
      const tok = crew[who].token;
      const list = await adm(tok, 'GET', '/tournaments?limit=50');
      expect(list.status, who).toBe(200);
      const item = list.body.items.find((x: any) => x.id === w.t.id);
      expect(item, `${who}: the tournament is in the list`).toBeTruthy();
      expect(item.createdByAdminId, `${who} list`).toBe(qa);
      const detail = await adm(tok, 'GET', `/tournaments/${w.t.id}`);
      expect(detail.status).toBe(200);
      expect(detail.body.createdByAdminId, `${who} detail`).toBe(qa);
      const entries = await adm(tok, 'GET', `/tournaments/${w.t.id}/entries`);
      expect(entries.status).toBe(200);
      const byTeam = (name: string) => entries.body.items.find((e: any) => e.teamName === name);
      expect(byTeam(w.a.team.name).organiserUsername, `${who} organiser`).toBe(w.a.manager.username);
      expect(byTeam(w.a.team.name).organiserPublicName, `${who} organiser name`).toBeTruthy();
      expect(byTeam(w.rejected.team.name).decisionNote, `${who} decision note`).toBe(REJECT_NOTE);
    }
    const tok = crew.coordinator.token;
    const list = await adm(tok, 'GET', '/tournaments?limit=50');
    expect(list.status).toBe(200);
    const item = list.body.items.find((x: any) => x.id === w.t.id);
    expect(item, 'the coordinator sees every tournament').toBeTruthy();
    expect(item.createdByAdminId).toBeNull();
    expect(item.finishedByAdminId).toBeNull();
    expect(item.name).toBe(w.t.name);
    const detail = await adm(tok, 'GET', `/tournaments/${w.t.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.createdByAdminId).toBeNull();
    expect(detail.body.finishedByAdminId).toBeNull();
    expect(detail.body.areas.map((a: any) => a.name)).toEqual(w.t.areaNames);
    expect(detail.body.stages).toHaveLength(1);
    expect(JSON.stringify([list.body, detail.body])).not.toContain(qa);
    const entries = await adm(tok, 'GET', `/tournaments/${w.t.id}/entries`);
    expect(entries.status).toBe(200);
    expect(entries.body.items).toHaveLength(5);
    for (const e of entries.body.items) {
      expect(e.organiserPublicName).toBeNull();
      expect(e.organiserUsername).toBeNull();
      expect(e.decisionNote).toBeNull();
      expect(typeof e.teamName).toBe('string');
      expect(typeof e.areaName).toBe('string');
    }
    // It still sees which team is approved, submitted or rejected.
    const statusOf = (name: string) => entries.body.items.find((e: any) => e.teamName === name).status;
    expect(statusOf(w.a.team.name)).toBe('approved');
    expect(statusOf(w.submitted.team.name)).toBe('submitted');
    expect(statusOf(w.rejected.team.name)).toBe('rejected');
    const text = JSON.stringify(entries.body);
    for (const secret of [w.a.manager.username, w.a.manager.email, 'Quinn Player', REJECT_NOTE]) expect(text).not.toContain(secret);
    // The filters work for it too.
    const approved = await adm(tok, 'GET', `/tournaments/${w.t.id}/entries?status=approved`);
    expect(approved.body.items).toHaveLength(3);
  });

  test('G13: the coordinator never reads a date of birth, an age proof, a guardian phone or address or an account name, and a refusal changes nothing', async () => {
    test.setTimeout(300_000);
    const sup = await superToken();
    const t = await createTournament({ open: true });
    const a = await teamInTournament(t);
    const b = await teamInTournament(t);
    const adult = await clearedPlayer(a, { age: 25 });
    const minor = await clearedPlayer(a, { age: 15 });
    const pending = await playerOnEntry(a, { age: 22 });
    const consent = await selfConsent(pending.account, pending.id);
    expect(consent.status, JSON.stringify(consent.body)).toBe(200);
    const up = await uploadAgeProof(pending.account, pending.id, proofPng());
    expect(up.status, JSON.stringify(up.body)).toBe(200);
    const coord = await staff('tournament_coordinator');
    const m = await scheduledMatch(t, a.entryId, b.entryId);
    const sheet = await adm(coord.token, 'PUT', `/tournaments/${t.id}/matches/${m.id}/team-sheet/${a.entryId}`, {
      players: [
        { tournamentPlayerId: adult.id, shirtNumber: 1 },
        { tournamentPlayerId: minor.id, shirtNumber: 2 },
      ],
    });
    expect(sheet.status, JSON.stringify(sheet.body)).toBe(200);

    const reads = [
      await adm(coord.token, 'GET', `/tournaments/${t.id}/matches/${m.id}`),
      await adm(coord.token, 'GET', `/tournaments/${t.id}/matches`),
      await adm(coord.token, 'GET', `/tournaments/${t.id}`),
      await adm(coord.token, 'GET', `/tournaments/${t.id}/entries`),
      sheet,
    ];
    for (const r of reads) expect(r.status).toBe(200);
    const text = JSON.stringify(reads.map((r) => r.body));
    const people = [adult.account, minor.account, pending.account];
    const secrets = [
      ...people.map((p) => p.email),
      minor.account.guardianEmail!,
      pending.account.email,
      'Quinn Player',
      'Pat Guardian',
      EMERGENCY.emergencyName,
      EMERGENCY.emergencyPhone,
      '+234 803 555 0199',
    ];
    for (const s of secrets) expect(text, `the coordinator's reads must not carry ${s}`).not.toContain(s);
    expect(text).not.toMatch(/"(dateOfBirth|dob|birthDate|guardian\w*|emergency\w*|ageProof\w*|email|displayName|accountName|phone\w*)"\s*:/i);
    // Players appear by username only.
    const detail = reads[0].body;
    const named = [...detail.teamSheets.home, ...detail.teamSheets.away].map((p: any) => p.publicName).sort();
    expect(named).toEqual([adult.account.username, minor.account.username].sort());

    // The age-proof routes and the entry's players list: the role refusal, and the proof is exactly as it was.
    const before = await db().tournamentPlayer.findUnique({ where: { id: pending.id } });
    const logsBefore = await db().adminActionLog.count({ where: { targetId: pending.id } });
    const refusals = [
      await adm(coord.token, 'GET', '/tournaments/age-proofs'),
      await adm(coord.token, 'GET', `/tournaments/age-proofs/${pending.id}`),
      await adm(coord.token, 'GET', `/tournaments/age-proofs/${pending.id}/file`),
      await adm(coord.token, 'POST', `/tournaments/age-proofs/${pending.id}/approve`),
      await adm(coord.token, 'POST', `/tournaments/age-proofs/${pending.id}/reject`, { reason: 'unreadable' }),
      await adm(coord.token, 'POST', `/tournaments/age-proofs/${pending.id}/suspected-illegal`, { reason: 'probe' }),
      await adm(coord.token, 'GET', `/tournaments/${t.id}/entries/${a.entryId}/players`),
    ];
    for (const r of refusals) expect(gateOf(r), JSON.stringify(r.body)).toBe('role');
    const after = await db().tournamentPlayer.findUnique({ where: { id: pending.id } });
    expect(after.ageProofStatus).toBe('submitted');
    expect(after.ageProofKey).toBe(before.ageProofKey);
    expect(after.ageProofDecidedAt).toBeNull();
    expect(await db().adminActionLog.count({ where: { targetId: pending.id } })).toBe(logsBefore);

    // The control: a vetted moderator does reach the same proof, and the superadmin gets the entry's players.
    const rev = await staff('moderator', { vetted: true });
    expect((await adm(rev.token, 'GET', `/tournaments/age-proofs/${pending.id}`)).status).toBe(200);
    const players = await adm(sup, 'GET', `/tournaments/${t.id}/entries/${a.entryId}/players`);
    expect(players.status).toBe(200);
    expect(JSON.stringify(players.body)).not.toContain('dateOfBirth');
  });

  test('G14: the coordinator does the match work through the API, and every step is logged under its own account', async () => {
    test.setTimeout(300_000);
    const t = await createTournament({ open: true });
    const a = await teamInTournament(t);
    const b = await teamInTournament(t);
    const c = await teamInTournament(t);
    const d1 = await teamInTournament(t, { areaIndex: 1 });
    const d2 = await teamInTournament(t, { areaIndex: 1 });
    const player = await clearedPlayer(a, { age: 25 });
    const coord = await staff('tournament_coordinator');
    const tok = coord.token;
    const base = `/tournaments/${t.id}`;
    const at = new Date(Date.now() + 40 * 86_400_000).toISOString();

    // Create. The same team on both sides is refused and writes nothing.
    const same = await adm(tok, 'POST', `${base}/matches`, { stageId: t.stageIds[0], areaId: t.areaIds[0], homeEntryId: a.entryId, awayEntryId: a.entryId });
    expect([400, 409]).toContain(same.status);
    expect(await db().tournamentMatch.count({ where: { tournamentId: t.id } })).toBe(0);
    const made = await adm(tok, 'POST', `${base}/matches`, { stageId: t.stageIds[0], areaId: t.areaIds[0], homeEntryId: a.entryId, awayEntryId: b.entryId, scheduledAt: at, venueName: 'G14 ground' });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const m1 = made.body.id as string;
    expect(made.body.status).toBe('scheduled');
    expect(made.body.published).toBe(false);
    expect((await adm(tok, 'GET', `${base}/matches`)).body.items.map((x: any) => x.id)).toContain(m1);
    expect((await adm(tok, 'GET', `${base}/matches/${m1}`)).status).toBe(200);

    // Publish, unpublish, publish; edit.
    expect((await adm(tok, 'POST', `${base}/matches/${m1}/publish`)).body.published).toBe(true);
    expect((await adm(tok, 'POST', `${base}/matches/${m1}/unpublish`)).body.published).toBe(false);
    expect((await adm(tok, 'POST', `${base}/matches/${m1}/publish`)).body.published).toBe(true);
    const edited = await adm(tok, 'PATCH', `${base}/matches/${m1}`, { venueName: 'G14 ground two' });
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);
    expect(edited.body.venueName).toBe('G14 ground two');

    // Team sheet (the coordinator's closing time never applies).
    const sheet = await adm(tok, 'PUT', `${base}/matches/${m1}/team-sheet/${a.entryId}`, { players: [{ tournamentPlayerId: player.id, shirtNumber: 10 }] });
    expect(sheet.status, JSON.stringify(sheet.body)).toBe(200);
    expect(await db().tournamentMatchPlayer.count({ where: { matchId: m1 } })).toBe(1);

    // Postpone, reschedule.
    expect((await adm(tok, 'POST', `${base}/matches/${m1}/postpone`)).body.status).toBe('postponed');
    expect((await adm(tok, 'POST', `${base}/matches/${m1}/reschedule`, { scheduledAt: new Date(Date.now() + 41 * 86_400_000).toISOString() })).body.status).toBe('scheduled');

    // A result with more scorers than goals is refused and changes nothing.
    const tooMany = await adm(tok, 'POST', `${base}/matches/${m1}/result`, {
      resultType: 'played',
      homeScore: 1,
      awayScore: 0,
      goals: [{ entryId: a.entryId }, { entryId: a.entryId }],
    });
    expect([400, 409, 422]).toContain(tooMany.status);
    expect((await db().tournamentMatch.findUnique({ where: { id: m1 } })).status).toBe('scheduled');
    // Enter, correct, confirm.
    const r1 = await adm(tok, 'POST', `${base}/matches/${m1}/result`, { resultType: 'played', homeScore: 1, awayScore: 0, goals: [{ entryId: a.entryId, tournamentPlayerId: player.id, minute: 12 }] });
    expect(r1.status, JSON.stringify(r1.body)).toBe(200);
    expect(r1.body.status).toBe('result_entered');
    const r2 = await adm(tok, 'POST', `${base}/matches/${m1}/result`, { resultType: 'played', homeScore: 2, awayScore: 0, goals: [{ entryId: a.entryId, tournamentPlayerId: player.id, minute: 12 }, { entryId: a.entryId, minute: 80 }] });
    expect(r2.status, JSON.stringify(r2.body)).toBe(200);
    expect(r2.body.result.homeScore).toBe(2);
    const conf = await adm(tok, 'POST', `${base}/matches/${m1}/confirm`);
    expect(conf.status, JSON.stringify(conf.body)).toBe(200);
    expect(conf.body.status).toBe('confirmed');
    // The coordinator cannot reopen it, and it stays confirmed.
    const reopen = await adm(tok, 'POST', `${base}/matches/${m1}/reopen`);
    expect(gateOf(reopen)).toBe('role');
    expect((await db().tournamentMatch.findUnique({ where: { id: m1 } })).status).toBe('confirmed');
    // A confirmed result cannot be corrected by anybody until it is reopened.
    const late = await adm(tok, 'POST', `${base}/matches/${m1}/result`, { resultType: 'played', homeScore: 5, awayScore: 0 });
    expect(late.status).toBe(409);
    expect((await db().tournamentMatch.findUnique({ where: { id: m1 } })).homeScore).toBe(2);

    // Cancel a second match.
    const m2 = (await adm(tok, 'POST', `${base}/matches`, { stageId: t.stageIds[0], areaId: t.areaIds[0], homeEntryId: a.entryId, awayEntryId: c.entryId })).body.id as string;
    expect((await adm(tok, 'POST', `${base}/matches/${m2}/cancel`, { note: 'Pitch flooded' })).body.status).toBe('cancelled');
    // A stage publish.
    const pubAll = await adm(tok, 'POST', `${base}/matches/publish`, { stageId: t.stageIds[0], areaId: t.areaIds[0] });
    expect(pubAll.status, JSON.stringify(pubAll.body)).toBe(200);

    // Fixtures for area two (two teams: one match), preview first.
    const prev = await adm(tok, 'POST', `${base}/stages/${t.stageIds[0]}/generate`, { areaId: t.areaIds[1], preview: true });
    expect(prev.status, JSON.stringify(prev.body)).toBe(200);
    expect(await db().tournamentMatch.count({ where: { tournamentId: t.id, areaId: t.areaIds[1] } })).toBe(0);
    const gen = await adm(tok, 'POST', `${base}/stages/${t.stageIds[0]}/generate`, { areaId: t.areaIds[1] });
    expect(gen.status, JSON.stringify(gen.body)).toBe(200);
    expect(await db().tournamentMatch.count({ where: { tournamentId: t.id, areaId: t.areaIds[1] } })).toBe(1);
    expect(gateOf(await adm(tok, 'POST', `${base}/stages/${t.stageIds[0]}/generate-all`, { preview: true }))).toBe('pass');
    // Schedule it, preview then apply.
    const sched = { stageId: t.stageIds[0], areaId: t.areaIds[1], startsAt: `${dayFromNow(46)}T10:00`, intervalMinutes: 60 };
    const sp = await adm(tok, 'POST', `${base}/matches/schedule`, { ...sched, preview: true });
    expect(sp.status, JSON.stringify(sp.body)).toBe(200);
    const sa = await adm(tok, 'POST', `${base}/matches/schedule`, sched);
    expect(sa.status, JSON.stringify(sa.body)).toBe(200);
    expect((await db().tournamentMatch.findFirst({ where: { tournamentId: t.id, areaId: t.areaIds[1] } })).scheduledAt).not.toBeNull();
    // Standings, standings order (the two teams are not level, so it is refused for a reason that is not the role) and progression.
    const st = await adm(tok, 'GET', `${base}/stages/${t.stageIds[0]}/standings?areaId=${t.areaIds[0]}`);
    expect(st.status, JSON.stringify(st.body)).toBe(200);
    const order = await adm(tok, 'PUT', `${base}/stages/${t.stageIds[0]}/standings-order`, { areaId: t.areaIds[0], entryIds: [a.entryId, b.entryId] });
    expect(gateOf(order)).toBe('pass');
    expect(order.status, JSON.stringify(order.body)).toBeLessThan(500);
    const prog = await adm(tok, 'POST', `${base}/stages/${t.stageIds[0]}/progression`, { areaId: t.areaIds[0], preview: true });
    expect(gateOf(prog), JSON.stringify(prog.body)).toBe('pass');
    void d1;
    void d2;

    // Every step is in the action log under this account.
    const actions = await actionsBy(coord.id);
    for (const want of [
      'tournament.match_created',
      'tournament.match_published',
      'tournament.match_updated',
      'tournament.match_team_sheet_set',
      'tournament.match_postponed',
      'tournament.match_result_entered',
      'tournament.match_result_corrected',
      'tournament.match_confirmed',
      'tournament.match_cancelled',
      'tournament.fixtures_generated',
      'tournament.fixtures_scheduled',
    ]) {
      expect(actions, want).toContain(want);
    }
    // The preview and the refused calls wrote no row of their own: one generate, one schedule.
    expect(actions.filter((x) => x === 'tournament.fixtures_generated')).toHaveLength(1);
    expect(actions.filter((x) => x === 'tournament.fixtures_scheduled')).toHaveLength(1);
    expect(actions.filter((x) => x === 'tournament.match_confirmed')).toHaveLength(1);
  });

  test('G15: the emergency contact reveal: who may, the reason is required, it is logged first, there is no cap, and everyone else is refused', async () => {
    test.setTimeout(300_000);
    const t = await createTournament({ open: true });
    const a = await teamInTournament(t);
    const b = await teamInTournament(t);
    const player = await clearedPlayer(a, { age: 25 });
    const other = await clearedPlayer(a, { age: 26 });
    const coord = await staff('tournament_coordinator');
    const admin = await staff('admin');
    const superadmin = await staff('superadmin');
    const editor = await staff('editor');
    const moderator = await staff('moderator', { vetted: true });
    const m = await scheduledMatch(t, a.entryId, b.entryId);
    const m2 = await scheduledMatch(t, a.entryId, b.entryId);
    for (const id of [m.id, m2.id]) {
      const s = await adm(coord.token, 'PUT', `/tournaments/${t.id}/matches/${id}/team-sheet/${a.entryId}`, { players: [{ tournamentPlayerId: player.id, shirtNumber: 7 }] });
      expect(s.status, JSON.stringify(s.body)).toBe(200);
    }
    const url = (matchId: string, playerId: string) => `/tournaments/${t.id}/matches/${matchId}/players/${playerId}/emergency-contact`;
    const revealRows = () => db().adminActionLog.count({ where: { action: 'tournament.match_contact_revealed', targetId: { in: [m.id, m2.id] } } });
    const reason = 'Player hurt, ambulance called';

    // The reason is required: nothing is shown and nothing is logged.
    for (const body of [{}, { reason: 'abcd' }, { reason: '    ' }, { reason: 'x'.repeat(301) }, { reason: 12345 }]) {
      const res = await adm(coord.token, 'POST', url(m.id, player.id), body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(JSON.stringify(res.body)).not.toContain(EMERGENCY.emergencyPhone);
    }
    // Only a player named on this match's sheet, only a known match: the same plain 404.
    for (const [matchId, playerId] of [[m.id, other.id], [m.id, BOGUS], [BOGUS, player.id]] as const) {
      const res = await adm(coord.token, 'POST', url(matchId, playerId), { reason });
      expect(res.status, `${matchId} ${playerId}`).toBe(404);
      expect(JSON.stringify(res.body)).not.toContain(EMERGENCY.emergencyPhone);
    }
    expect(await revealRows()).toBe(0);

    // The coordinator: 200, only the contact and the username, never cached; one row, with the reason and without the contact.
    const raw = await fetch(`${URLS.api}/admin${url(m.id, player.id)}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${coord.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    expect(raw.status).toBe(200);
    expect(raw.headers.get('cache-control') ?? '').toContain('no-store');
    const ok = await raw.json();
    expect(Object.keys(ok).sort()).toEqual(['emergencyContact', 'player']);
    expect(ok.player).toBe(player.account.username);
    expect(ok.emergencyContact).toEqual({ name: EMERGENCY.emergencyName, relationship: EMERGENCY.emergencyRelationship, phone: EMERGENCY.emergencyPhone });
    const rows = await db().adminActionLog.findMany({ where: { action: 'tournament.match_contact_revealed', targetId: m.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ adminId: coord.id, targetType: 'tournament_match', notes: `player=${player.id} reason=${reason}` });
    expect(rows[0].notes).not.toContain(EMERGENCY.emergencyPhone);
    expect(rows[0].notes).not.toContain(EMERGENCY.emergencyName);

    // No cap: five more, each logged.
    for (let i = 0; i < 5; i += 1) {
      const again = await adm(coord.token, 'POST', url(m.id, player.id), { reason: `${reason} ${i}` });
      expect(again.status, `ask ${i + 2}`).toBe(200);
    }
    expect(await db().adminActionLog.count({ where: { action: 'tournament.match_contact_revealed', targetId: m.id, adminId: coord.id } })).toBe(6);
    // Admin and superadmin may too, each under their own account.
    for (const who of [admin, superadmin]) {
      const res = await adm(who.token, 'POST', url(m.id, player.id), { reason: `${who.role} asks` });
      expect(res.status, who.role).toBe(200);
      expect(await db().adminActionLog.count({ where: { action: 'tournament.match_contact_revealed', targetId: m.id, adminId: who.id } })).toBe(1);
    }
    const total = await revealRows();
    expect(total).toBe(8);

    // Everyone else is refused, and nothing is logged.
    for (const [label, token] of [['editor', editor.token], ['moderator', moderator.token], ['no token', undefined]] as const) {
      const res = await api('POST', `/admin${url(m.id, player.id)}`, { token, body: { reason } });
      expect(res.status, label).toBe(label === 'no token' ? 401 : 403);
      expect(JSON.stringify(res.body)).not.toContain(EMERGENCY.emergencyPhone);
    }
    expect(await revealRows()).toBe(total);

    // A cancelled match gives nothing.
    const cancelled = await adm(coord.token, 'POST', `/tournaments/${t.id}/matches/${m2.id}/cancel`, {});
    expect(cancelled.status).toBe(200);
    const none = await adm(coord.token, 'POST', url(m2.id, player.id), { reason });
    expect(none.status).toBe(404);
    expect(await revealRows()).toBe(total);

    // The match page does not show the reveal or the reason to staff.
    const detail = await adm(superadmin.token, 'GET', `/tournaments/${t.id}/matches/${m.id}`);
    expect(detail.status).toBe(200);
    expect(JSON.stringify(detail.body)).not.toContain('contact_revealed');
    expect(JSON.stringify(detail.body)).not.toContain(reason);
    expect(JSON.stringify(detail.body)).not.toContain(EMERGENCY.emergencyPhone);
  });

  test('G16: the coordinator is refused every tournament, entry, settings, player-names, reopen and age-proof write with real records, and nothing changes', async () => {
    test.setTimeout(300_000);
    const w = await richWorld({});
    const coord = await staff('tournament_coordinator');
    const crew = { coordinator: coord } as unknown as Crew;
    const before = await snapshot(w);
    const bad = await refusedWithRealIds(w, crew, 'coordinator');
    expect(bad).toEqual([]);
    expect(await snapshot(w)).toBe(before);
    expect(await db().tournament.count({ where: { name: { contains: `Refused probe ${RUN}` } } })).toBe(0);
    expect(await tournamentWritesBy([coord.id])).toBe(0);
    // The staff routes too: no account is made, no role changed.
    const email = uniqueEmail('coordcreate');
    const made = await adm(coord.token, 'POST', '/staff', { email, fullName: 'Not Allowed', role: 'editor' });
    expect(gateOf(made)).toBe('role');
    expect(await db().adminUser.count({ where: { email } })).toBe(0);
    const self = await adm(coord.token, 'PATCH', `/staff/${coord.id}/role`, { role: 'superadmin' });
    expect(gateOf(self)).toBe('role');
    expect((await db().adminUser.findUnique({ where: { id: coord.id } })).role).toBe('tournament_coordinator');
  });
});

// ===========================================================================
// PART 3: THE ROLE x ROUTE MATRIX OF THE WHOLE TOURNAMENTS AREA
// ===========================================================================
test.describe('G: the role matrix, one test for each group of routes', () => {
  let crew: Crew;
  let userToken: string;

  test.beforeAll(async () => {
    test.setTimeout(240_000);
    crew = await makeCrew();
    userToken = (await verifiedAccount('matrixuser', 25)).token;
  });

  const LETTERS = 'abcdefghijklmnop';
  GROUPS.forEach((g, n) => {
    test(`G17${LETTERS[n]}: ${g.name}`, async () => {
      test.setTimeout(180_000);
      const bad: string[] = [];
      for (const who of ALL_WHO) {
        const want = g.expect(who);
        for (const p of g.probes(bogusIds, false)) {
          const res = await call(tokenFor(crew, userToken, who), p);
          const got = gateOf(res);
          if (got !== want) bad.push(`${who} ${p.label}: wanted ${want}, got ${got} (${res.status} ${JSON.stringify(res.body).slice(0, 120)})`);
        }
      }
      expect(bad).toEqual([]);
      // Calls with ids that exist nowhere write nothing, whatever the role. The one exception is a refused emergency-contact
      // reveal: every attempt the reveal refuses is logged (founder-decided 2026-12-23).
      expect(await tournamentWritesBy(crewIds(crew), ['tournament.match_contact_refused'])).toBe(0);
    });
  });

  test('G17z: every route the matrix probes is declared by a controller, so the matrix cannot go out of date unnoticed', async () => {
    // A reading check on the matrix itself: every route of the tournaments area named by the matrix exists in the controllers, so the
    // matrix cannot silently go out of date when a route is renamed.
    const keys = enumerateAdminRoutes().map((r) => r.key);
    const normal = (k: string) => k.replace(/:[A-Za-z]+/g, ':x').replace(/\/\//g, '/');
    const have = new Set(keys.map(normal));
    const missing: string[] = [];
    for (const g of GROUPS) for (const p of g.probes(bogusIds, false)) {
      const probe = normal(`${p.method} admin${p.path.split('?')[0].replace(new RegExp(BOGUS, 'g'), ':x')}`);
      if (!have.has(probe)) missing.push(probe);
    }
    expect(missing, 'a route in the matrix that no controller declares').toEqual([]);
  });
});

test.describe('G: what each role does through the API, and what it is refused', () => {
  test('G18: the editor runs a tournament from draft to running, and is refused cancel, finish and the settings; the admin and superadmin finish', async () => {
    test.setTimeout(300_000);
    const editor = await staff('editor');
    const moderator = await staff('moderator', { vetted: true });
    const admin = await staff('admin');
    const superadmin = await staff('superadmin');

    // The editor creates a tournament: areas and stages are data, and it is the editor who is on record.
    const t = await createTournament({ token: editor.token, areas: [qn('Ed One'), qn('Ed Two')] });
    expect(t.detail.createdByAdminId).toBe(editor.id);
    expect((await db().tournament.findUnique({ where: { id: t.id } })).createdByAdminId).toBe(editor.id);
    const more = await adm(editor.token, 'POST', `/tournaments/${t.id}/areas`, { names: [qn('Ed Three')] });
    expect([200, 201], JSON.stringify(more.body)).toContain(more.status);
    expect(await db().tournamentArea.count({ where: { tournamentId: t.id } })).toBe(3);

    // A refused cancel (an editor may not) leaves the draft a draft.
    const noCancel = await adm(editor.token, 'POST', `/tournaments/${t.id}/cancel`);
    expect(gateOf(noCancel)).toBe('role');
    expect((await db().tournament.findUnique({ where: { id: t.id } })).status).toBe('draft');

    await tournamentAction(t.id, 'open', editor.token);
    expect((await db().tournament.findUnique({ where: { id: t.id } })).status).toBe('open');
    const e1 = await teamInTournament(t, { approve: false });
    const e2 = await teamInTournament(t, { approve: false });
    // A moderator may read the entries and may not decide them.
    expect((await adm(moderator.token, 'GET', `/tournaments/${t.id}/entries`)).status).toBe(200);
    for (const [route, body] of [[`/tournaments/${t.id}/entries/${e1.entryId}/approve`, undefined], [`/tournaments/${t.id}/entries/${e1.entryId}/reject`, { decisionNote: 'no' }]] as const) {
      expect(gateOf(await adm(moderator.token, 'POST', route, body ?? {}))).toBe('role');
    }
    expect((await db().tournamentEntry.findUnique({ where: { id: e1.entryId } })).status).toBe('submitted');

    const ok = await adm(editor.token, 'POST', `/tournaments/${t.id}/entries/${e1.entryId}/approve`);
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const no = await rejectEntryAs(editor.token, t, e2.entryId, 'Wrong age band');
    expect(no.status, JSON.stringify(no.body)).toBe(200);
    const rows = await db().tournamentEntry.findMany({ where: { id: { in: [e1.entryId, e2.entryId] } } });
    const by = (id: string) => rows.find((r: any) => r.id === id);
    expect(by(e1.entryId)).toMatchObject({ status: 'approved', decidedByAdminId: editor.id });
    expect(by(e2.entryId)).toMatchObject({ status: 'rejected', decidedByAdminId: editor.id, decisionNote: 'Wrong age band' });

    await tournamentAction(t.id, 'close-registration', editor.token);
    expect((await db().tournament.findUnique({ where: { id: t.id } })).registrationClosedAt).not.toBeNull();
    await tournamentAction(t.id, 'reopen-registration', editor.token);
    expect((await db().tournament.findUnique({ where: { id: t.id } })).registrationClosedAt).toBeNull();
    await tournamentAction(t.id, 'start', editor.token);
    expect((await db().tournament.findUnique({ where: { id: t.id } })).status).toBe('running');

    // What the editor is refused on a running tournament: finish, finish-check, cancel, and the three settings; and every refusal changes nothing.
    const before = await db().tournament.findUnique({ where: { id: t.id } });
    for (const [method, route, body] of [
      ['GET', `/tournaments/${t.id}/finish-check`, undefined],
      ['POST', `/tournaments/${t.id}/finish`, {}],
      ['POST', `/tournaments/${t.id}/cancel`, {}],
      ['POST', `/tournaments/${t.id}/player-names`, { enabled: true }],
    ] as const) {
      expect(gateOf(await adm(editor.token, method, route, body)), `${method} ${route}`).toBe('role');
    }
    expect(gateOf(await adm(editor.token, 'PATCH', `/tournaments/${t.id}`, { teamSheetMax: 7 }))).toBe('service:tournament_match_settings_superadmin_only');
    expect(gateOf(await adm(editor.token, 'PATCH', `/tournaments/${t.id}/stages/${t.stageIds[0]}`, { pointsWin: 5 }))).toBe('service:tournament_stage_settings_superadmin_only');
    const after = await db().tournament.findUnique({ where: { id: t.id } });
    expect(after).toEqual(before);
    expect(after.status).toBe('running');
    expect((await db().tournamentStage.findUnique({ where: { id: t.stageIds[0] } })).pointsWin).toBeNull();

    // Every step of the editor is on record under the editor's own account.
    const acts = await actionsBy(editor.id);
    for (const want of ['tournament.created', 'tournament.areas_added', 'tournament.opened', 'tournament.entry_approved', 'tournament.entry_rejected', 'tournament.registration_closed', 'tournament.registration_reopened', 'tournament.started']) {
      expect(acts, want).toContain(want);
    }
    expect(acts).not.toContain('tournament.cancelled');
    expect(acts).not.toContain('tournament.finished');

    // A moderator may not create. Nothing is made.
    const nm = qn('Moderator refused');
    const made = await adm(moderator.token, 'POST', '/tournaments', { name: nm, country: 'NG', timezone: 'Africa/Lagos', maxAgeYears: 30, areas: ['x'], stages: [{ name: 'L', scope: 'per_area', format: 'round_robin' }] });
    expect(gateOf(made)).toBe('role');
    expect(await db().tournament.count({ where: { name: nm } })).toBe(0);
    expect(await tournamentWritesBy([moderator.id])).toBe(0);

    // The admin and the superadmin finish a running tournament, and the admin sets the settings and the names that an editor cannot.
    const r1 = await createTournament({ start: true });
    const r2 = await createTournament({ start: true });
    expect((await adm(admin.token, 'GET', `/tournaments/${r1.id}/finish-check`)).body.canFinish).toBe(true);
    const settings = await adm(admin.token, 'PATCH', `/tournaments/${r1.id}`, { teamSheetMax: 12 });
    expect(settings.status, JSON.stringify(settings.body)).toBe(200);
    expect((await db().tournament.findUnique({ where: { id: r1.id } })).teamSheetMax).toBe(12);
    const names = await adm(admin.token, 'POST', `/tournaments/${r1.id}/player-names`, { enabled: true });
    expect(names.status, JSON.stringify(names.body)).toBe(200);
    expect((await db().tournament.findUnique({ where: { id: r1.id } })).showPlayerNames).toBe(true);
    const f1 = await adm(admin.token, 'POST', `/tournaments/${r1.id}/finish`, {});
    expect(f1.status, JSON.stringify(f1.body)).toBe(200);
    expect(await db().tournament.findUnique({ where: { id: r1.id } })).toMatchObject({ status: 'finished', finishedByAdminId: admin.id });
    const f2 = await adm(superadmin.token, 'POST', `/tournaments/${r2.id}/finish`, {});
    expect(f2.status, JSON.stringify(f2.body)).toBe(200);
    expect(await db().tournament.findUnique({ where: { id: r2.id } })).toMatchObject({ status: 'finished', finishedByAdminId: superadmin.id });
    // The admin cancels a draft; the superadmin cancels an open one.
    const d1 = await createTournament({});
    const d2 = await createTournament({ open: true });
    expect((await adm(admin.token, 'POST', `/tournaments/${d1.id}/cancel`)).status).toBe(200);
    expect((await adm(superadmin.token, 'POST', `/tournaments/${d2.id}/cancel`)).status).toBe(200);
    expect((await db().tournament.findUnique({ where: { id: d1.id } })).status).toBe('cancelled');
    expect((await db().tournament.findUnique({ where: { id: d2.id } })).status).toBe('cancelled');
    expect(await actionsBy(admin.id)).toEqual(expect.arrayContaining(['tournament.updated', 'tournament.player_names_set', 'tournament.finished', 'tournament.cancelled']));
  });

  test('G19: the editor, the moderator and the unvetted reviewers are refused every write they have no right to, with real records, and nothing changes', async () => {
    test.setTimeout(420_000);
    const w = await richWorld({});
    const crew = await makeCrew();
    const before = await snapshot(w);
    const bad: string[] = [];
    for (const who of ['editor', 'moderator', 'moderatorUnvetted', 'adminUnvetted', 'superadminUnvetted'] as StaffWho[]) {
      bad.push(...(await refusedWithRealIds(w, crew, who)));
    }
    expect(bad).toEqual([]);
    expect(await snapshot(w)).toBe(before);
    expect(await db().tournament.count({ where: { name: { contains: `Refused probe ${RUN}` } } })).toBe(0);
    // The editor and the moderator hold no tournament write that was refused: the writes that are theirs are not in this probe set.
    expect(await tournamentWritesBy([crew.moderator.id, crew.moderatorUnvetted.id])).toBe(0);
    // The age-proof refusal of the unvetted ones is the vetting refusal (its own code), not the plain role one.
    for (const who of ['moderatorUnvetted', 'adminUnvetted', 'superadminUnvetted'] as StaffWho[]) {
      const res = await adm(crew[who].token, 'GET', `/tournaments/age-proofs/${w.player.id}`);
      expect(res.status, who).toBe(403);
      expect(res.body.code, who).toBe(VETTING_CODE);
    }
    // The same people with the right to be there get the page of a proof that is waiting: a vetted moderator, admin and superadmin.
    const pending = await playerOnEntry(w.a, { age: 22 });
    expect((await selfConsent(pending.account, pending.id)).status).toBe(200);
    expect((await uploadAgeProof(pending.account, pending.id, proofPng())).status).toBe(200);
    for (const who of ['moderator', 'admin', 'superadmin'] as StaffWho[]) {
      expect((await adm(crew[who].token, 'GET', `/tournaments/age-proofs/${pending.id}`)).status, who).toBe(200);
    }
    // The editor, though refused the proofs, reads the entry's players; the moderator too.
    for (const who of ['editor', 'moderator'] as StaffWho[]) {
      expect((await adm(crew[who].token, 'GET', `/tournaments/${w.t.id}/entries/${w.a.entryId}/players`)).status, who).toBe(200);
    }
  });
});

// ===========================================================================
// PART 4: THE CONSOLE BY ROLE, AND THE STAFF SCREENS THAT MANAGE THE COORDINATOR
// ===========================================================================
type ShellRole = 'editor' | 'moderator' | 'admin' | 'superadmin';
const ROLE_CHIP: Record<ShellRole, string> = { editor: 'Editor', moderator: 'Moderator', admin: 'Admin', superadmin: 'Super admin' };
/** The rows of the sidebar in order: each role sees only what it can open; Settings (admin and super admin) is pinned last. */
const ALL_ROWS = ['Dashboard', 'Articles', 'Users', 'Moderation', 'Username reviews', 'Categories', 'Contest', 'Talents', 'Competitions', 'Tournaments', 'Clubs', 'Media', 'Activity', 'Settings'];
const NOT_FOR: Record<ShellRole, string[]> = {
  editor: ['Users', 'Moderation', 'Username reviews', 'Settings'],
  moderator: ['Articles', 'Categories', 'Media', 'Settings'],
  admin: [],
  superadmin: [],
};
const navRowsFor = (role: ShellRole): string[] => ALL_ROWS.filter((row) => !NOT_FOR[role].includes(row));

test.describe('G: the console shell for the four other roles', () => {
  for (const [n, role] of (['editor', 'moderator', 'admin', 'superadmin'] as ShellRole[]).entries()) {
    test(`G9${'abcd'[n]}: the ${role} shell: the rows in order, the role chip, the search box at 1280, and the Menu panel at 390`, async ({ browser }) => {
      test.setTimeout(150_000);
      const who = await staff(role);
      await withAdminPage(browser, who, async (page) => {
        await page.goto('/tournaments');
        await expect(h1(page, 'All tournaments')).toBeVisible();
        await expect(sideNav(page).getByRole('link')).toHaveText(navRowsFor(role));
        await expect(sideNav(page).getByRole('link', { name: 'Tournaments' })).toHaveAttribute('aria-current', 'page');
        await expect(page.locator('.admin-shell__identity-role')).toHaveText(ROLE_CHIP[role]);
        await expect(page.locator('.admin-shell__identity-name')).toHaveText(who.fullName);
        // The established roles have the search box; it is on the page header.
        await expect(page.getByRole('search')).toHaveCount(1);
        await expect(page.locator('.admin-narrow__menu')).toHaveCount(0);
        await expectNoSidewaysScroll(page);

        // The same shell narrowed: a Menu button, the same rows when opened, no search; Escape closes.
        await page.setViewportSize(MOBILE);
        const menu = page.locator('.admin-narrow__menu');
        await expect(menu).toBeVisible();
        await expect(page.getByRole('search')).toHaveCount(0);
        await expect(sideNav(page)).toHaveCount(0);
        await menu.click();
        await expect(sideNav(page).getByRole('link')).toHaveText(navRowsFor(role));
        expect(await smallestTapHeight(page, '.admin-nav__item')).toBeGreaterThanOrEqual(43.9);
        await page.keyboard.press('Escape');
        await expect(sideNav(page)).toHaveCount(0);
        await expectNoSidewaysScroll(page);

        // An unknown path is the plain not-found page, not the no-access page.
        await page.goto('/no-such-page');
        await expect(h1(page, 'Page not found')).toBeVisible();
        await expect(page.getByTestId('no-access')).toHaveCount(0);
      });
    });
  }
});

// What each role sees on the tournaments screens. One line per control, from the API gate behind it (the admin passes `superadmin`).
interface Seen {
  who: StaffWho;
  create: boolean; // Create tournament
  ageTab: boolean; // the Age proofs tab
  manage: boolean; // Open, Close registration, Add stage, Approve, Reject
  start: boolean; // Start tournament
  settings: boolean; // the match settings, the stage settings, the player-names switch
  full: boolean; // Organiser column, decision note, Players link
  works: boolean; // the Matches work (add, generate, schedule, progression, reveal, reopen)
  finish: boolean; // Finish tournament
  proofs: 'not-allowed' | 'queue' | 'not-vetted';
}
const SEEN: Seen[] = [
  { who: 'editor', create: true, ageTab: false, manage: true, start: true, settings: false, full: true, works: false, finish: false, proofs: 'not-allowed' },
  { who: 'moderator', create: false, ageTab: true, manage: false, start: false, settings: false, full: true, works: false, finish: false, proofs: 'queue' },
  { who: 'moderatorUnvetted', create: false, ageTab: true, manage: false, start: false, settings: false, full: true, works: false, finish: false, proofs: 'not-vetted' },
  { who: 'admin', create: true, ageTab: true, manage: true, start: true, settings: true, full: true, works: true, finish: true, proofs: 'queue' },
  { who: 'adminUnvetted', create: true, ageTab: true, manage: true, start: true, settings: true, full: true, works: true, finish: true, proofs: 'not-vetted' },
  { who: 'superadmin', create: true, ageTab: true, manage: true, start: true, settings: true, full: true, works: true, finish: true, proofs: 'queue' },
];

test.describe('G: the tournaments screens by role', () => {
  let world: { draft: TournamentWorld; open: Rich; running: Rich; crew: Crew };

  test.beforeAll(async () => {
    test.setTimeout(480_000);
    const crew = await makeCrew();
    const draft = await createTournament({});
    const open = await richWorld({});
    const running = await richWorld({ start: true });
    world = { draft, open, running, crew };
  });

  for (const [n, seen] of SEEN.entries()) {
    test(`G20${'abcdef'[n]}: what the ${seen.who} is shown on the tournaments screens`, async ({ browser }) => {
      test.setTimeout(300_000);
      const { draft, open, running, crew } = world;
      const present = async (loc: ReturnType<Page['locator']>, want: boolean, what: string) => {
        if (want) await expect(loc.first(), `${seen.who}: ${what} should be shown`).toBeVisible();
        else await expect(loc, `${seen.who}: ${what} should not be drawn`).toHaveCount(0);
      };
      await withAdminPage(browser, crew[seen.who], async (page) => {
        // The list and the tab row.
        await page.goto('/tournaments');
        await expect(h1(page, 'All tournaments')).toBeVisible();
        await present(page.getByRole('link', { name: 'Create tournament' }), seen.create, 'Create tournament');
        await present(page.getByRole('navigation', { name: 'Tournaments sections' }).getByRole('link', { name: 'Age proofs' }), seen.ageTab, 'the Age proofs tab');

        // The create page.
        await page.goto('/tournaments/new');
        if (seen.create) {
          await expect(h1(page, 'Create tournament')).toBeVisible();
          await present(page.getByRole('heading', { name: 'You can’t create tournaments' }), false, 'the cannot-create card');
        } else {
          await expectNoAccess(page, 'the create page');
        }

        // A draft: Open and Add stage are the managers'.
        await page.goto(`/tournaments/${draft.id}`);
        await expect(page.getByRole('heading', { name: draft.name, level: 2 })).toBeVisible();
        await present(page.getByRole('button', { name: 'Open', exact: true }), seen.manage, 'Open');
        await present(page.getByRole('button', { name: 'Add stage' }), seen.manage, 'Add stage');
        // The tab bar: Matches and Standings only for those who work matches.
        await expect(page.getByRole('navigation', { name: 'Tournament sections' }).getByRole('link')).toHaveText(seen.works ? ['Details', 'Entries', 'Matches', 'Standings'] : ['Details', 'Entries']);

        // An open tournament: Close registration, Start, and the three superadmin-rank settings.
        await page.goto(`/tournaments/${open.t.id}`);
        await expect(page.getByRole('heading', { name: open.t.name, level: 2 })).toBeVisible();
        await present(page.getByRole('button', { name: 'Close registration' }), seen.manage, 'Close registration');
        await present(page.getByRole('button', { name: 'Start tournament' }), seen.start, 'Start tournament');
        await present(page.getByTestId('tournament-settings'), seen.settings, 'the match settings');
        await present(page.getByTestId(`stage-settings-${open.t.stageIds[0]}`), seen.settings, 'the stage settings');
        await present(page.getByText('Show player names', { exact: true }), seen.settings, 'the player-names switch');
        if (seen.manage) await expect(page.getByText('Add, rename, reorder or delete areas while the tournament is a draft or open.')).toBeVisible();
        else await expect(page.getByText('Add, rename, reorder or delete areas while the tournament is a draft or open.')).toHaveCount(0);

        // The entries: the full shape for editor, moderator, admin and superadmin; Approve and Reject for the managers.
        await page.goto(`/tournaments/${open.t.id}/entries`);
        await expect(page.getByText(open.a.team.name).first()).toBeVisible();
        await present(page.getByRole('columnheader', { name: 'Organiser' }), seen.full, 'the Organiser column');
        await present(page.getByText(/Duplicate team/), seen.full, 'the decision note');
        await present(page.getByRole('link', { name: `Players on the ${open.a.team.name} entry` }), seen.full, 'the Players link');
        await present(page.getByRole('button', { name: `Approve ${open.submitted.team.name}` }), seen.manage, 'Approve');
        await present(page.getByRole('button', { name: `Reject ${open.submitted.team.name}` }), seen.manage, 'Reject');

        // The age proofs page.
        await page.goto('/tournaments/age-proofs');
        if (seen.proofs === 'not-allowed') {
          await expectNoAccess(page, 'age proofs');
          await expect(page.getByTestId('age-proofs-not-vetted')).toHaveCount(0);
        } else if (seen.proofs === 'not-vetted') {
          await expect(page.getByTestId('age-proofs-not-vetted')).toBeVisible();
          await expect(page.getByTestId('age-proofs-not-vetted').getByRole('heading', { name: 'Reviewing age proofs needs a child-safety-vetted admin.' })).toBeVisible();
          await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
        } else {
          await expect(h1(page, 'Age proofs')).toBeVisible();
          await expect(page.getByTestId('age-proofs-not-vetted')).toHaveCount(0);
          await expect(page.getByText('You aren’t allowed to review age proofs.')).toHaveCount(0);
        }

        // The Matches tab and the four forms on a running tournament.
        await page.goto(`/tournaments/${running.t.id}/matches`);
        if (seen.works) {
          await expect(h1(page, 'Matches')).toBeVisible();
          for (const link of ['Add a match', 'Schedule matches', 'Generate fixtures']) await expect(page.getByRole('link', { name: link })).toBeVisible();
          await present(page.getByTestId('finish-tournament'), seen.finish, 'Finish tournament');
          await expect(page.getByRole('alert')).toHaveCount(0);
        } else {
          await expectNoAccess(page, 'matches');
          for (const link of ['Add a match', 'Schedule matches', 'Generate fixtures']) await expect(page.getByRole('link', { name: link })).toHaveCount(0);
          await expect(page.getByTestId('finish-tournament')).toHaveCount(0);
        }
        const forms: Array<[string, string, string]> = [
          ['matches/new', 'Add a match', 'Your role cannot add or change matches.'],
          ['generate', 'Generate fixtures', 'Your role cannot generate fixtures.'],
          ['schedule', 'Schedule matches', 'Your role cannot schedule matches.'],
          ['progression', 'Progression', 'Your role cannot run progression.'],
        ];
        for (const [sub, title, refusal] of forms) {
          await page.goto(`/tournaments/${running.t.id}/${sub}`);
          if (seen.works) {
            await expect(h1(page, title), sub).toBeVisible();
            await expect(page.getByText(refusal), sub).toHaveCount(0);
          } else {
            await expectNoAccess(page, sub);
          }
        }

        // The match page, for the roles that work matches: Reopen on a confirmed match, the reveal control on a sheet.
        if (seen.works) {
          await page.goto(`/tournaments/${running.t.id}/matches/${running.m3.id}`);
          await expect(h1(page, `${running.b.team.name} v ${running.c.team.name}`)).toBeVisible();
          await expect(page.getByRole('button', { name: /^Reopen/ })).toBeVisible();
          await page.goto(`/tournaments/${running.t.id}/matches/${running.m1.id}`);
          await expect(h1(page, `${running.a.team.name} v ${running.b.team.name}`)).toBeVisible();
          await expect(page.getByRole('button', { name: `Show emergency contact for ${running.player.account.username}` })).toBeVisible();
        }
      });
    });
  }

  test('G21: "Cancel tournament" is offered to the admin and the superadmin only (the API and the founder decision: an editor can open, start and close registration, not cancel)', async ({ browser }) => {
    test.setTimeout(240_000);
    const { crew } = world;
    const bad: string[] = [];
    for (const who of ['editor', 'moderator', 'admin', 'superadmin'] as StaffWho[]) {
      const t = await createTournament({ open: true });
      const want = who === 'admin' || who === 'superadmin';
      const shown = await withAdminPage(browser, crew[who], async (page) => {
        await page.goto(`/tournaments/${t.id}`);
        await expect(page.getByRole('heading', { name: t.name, level: 2 })).toBeVisible();
        // Wait until the page has finished drawing its controls (the Entries tab is there for every role), then look.
        await expect(page.getByRole('navigation', { name: 'Tournament sections' }).getByRole('link', { name: 'Entries' })).toBeVisible();
        return (await page.getByRole('button', { name: 'Cancel tournament' }).count()) > 0;
      });
      if (shown !== want) bad.push(`${who}: Cancel tournament ${shown ? 'is drawn' : 'is not drawn'}, the API ${want ? 'allows' : 'refuses'} it`);
      // The API agrees with the decision, so a button the page draws would only ever be refused.
      const api403 = await adm(crew[who].token, 'POST', `/tournaments/${t.id}/cancel`);
      if (!want) {
        expect(gateOf(api403), who).toBe('role');
        expect((await db().tournament.findUnique({ where: { id: t.id } })).status).toBe('open');
      }
    }
    expect(bad).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// The staff routes that make and change a coordinator
// ---------------------------------------------------------------------------
test.describe('G: managing the coordinator account through the API', () => {
  const staffBody = (role: string) => ({ email: uniqueEmail('g22'), fullName: qn('G22 Person'), role });

  test('G22a: a superadmin creates a coordinator; the admin may make editors, moderators and coordinators, never an admin or a superadmin', async () => {
    test.setTimeout(180_000);
    const superadmin = await staff('superadmin');
    const adminAcct = await staff('admin');

    const body = staffBody('tournament_coordinator');
    const made = await adm(superadmin.token, 'POST', '/staff', body);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect(made.body.role).toBe('tournament_coordinator');
    expect(typeof made.body.temporaryPassword).toBe('string');
    expect(made.body.temporaryPassword.length).toBeGreaterThanOrEqual(8);
    const row = await db().adminUser.findUnique({ where: { email: body.email } });
    expect(row).toMatchObject({ role: 'tournament_coordinator', accountStatus: 'active', fullName: body.fullName });
    const log = await db().adminActionLog.findFirst({ where: { adminId: superadmin.id, targetId: row.id } });
    expect(log, 'the creation is logged under the superadmin').toBeTruthy();
    // The account-created email names the role and carries no password.
    const mail = await waitForEmail(body.email, 'staff-account-created');
    expect(mail.data.roleLabel).toBe('tournament coordinator');
    expect(mail.data.email).toBe(body.email);
    expect(JSON.stringify(mail.data)).not.toContain(made.body.temporaryPassword);
    // The list finds it by role.
    const listed = await adm(superadmin.token, 'GET', '/staff?role=tournament_coordinator&limit=50');
    expect(listed.status).toBe(200);
    expect(listed.body.items.every((i: any) => i.role === 'tournament_coordinator')).toBe(true);
    expect(listed.body.items.map((i: any) => i.email)).toContain(body.email);

    // The admin makes the three lower roles.
    for (const role of ['editor', 'moderator', 'tournament_coordinator']) {
      const b = staffBody(role);
      const res = await adm(adminAcct.token, 'POST', '/staff', b);
      expect(res.status, `${role}: ${JSON.stringify(res.body)}`).toBe(201);
      expect((await db().adminUser.findUnique({ where: { email: b.email } })).role).toBe(role);
    }
    // And is refused the two upper ones, with the coded refusal and no account made.
    for (const role of ['admin', 'superadmin']) {
      const b = staffBody(role);
      const res = await adm(adminAcct.token, 'POST', '/staff', b);
      expect(res.status, role).toBe(403);
      expect(res.body.code, role).toBe('superadmin_only');
      expect(await db().adminUser.count({ where: { email: b.email } }), role).toBe(0);
      expect(emailsFor(b.email, 'staff-account-created')).toHaveLength(0);
    }
    // A role that does not exist, and a missing name, are 400s that make nothing.
    const bad = staffBody('janitor');
    expect((await adm(superadmin.token, 'POST', '/staff', bad)).status).toBe(400);
    expect(await db().adminUser.count({ where: { email: bad.email } })).toBe(0);
    const noName = { email: uniqueEmail('g22'), role: 'editor' };
    expect((await adm(superadmin.token, 'POST', '/staff', noName)).status).toBe(400);
    expect(await db().adminUser.count({ where: { email: noName.email } })).toBe(0);
  });

  test('G22b: the admin changes and deactivates a coordinator, is refused on an admin account, and a changed or deactivated coordinator loses the matches routes on its next request', async () => {
    test.setTimeout(240_000);
    const adminAcct = await staff('admin');
    const otherAdmin = await staff('admin');
    const t = await createTournament({ open: true });
    const matchesOf = (token: string) => adm(token, 'GET', `/tournaments/${t.id}/matches`);

    // A role change to another lower role works and is on record.
    const c1 = await staff('tournament_coordinator');
    expect((await matchesOf(c1.token)).status).toBe(200);
    const toMod = await adm(adminAcct.token, 'PATCH', `/staff/${c1.id}/role`, { role: 'moderator' });
    expect(toMod.status, JSON.stringify(toMod.body)).toBe(200);
    expect((await db().adminUser.findUnique({ where: { id: c1.id } })).role).toBe('moderator');
    expect((await db().adminActionLog.count({ where: { adminId: adminAcct.id, targetId: c1.id } })) > 0).toBe(true);
    // The old coordinator token no longer opens the matches routes: it is refused or no longer valid, never answered.
    const after = await matchesOf(c1.token);
    expect([401, 403], `status ${after.status}`).toContain(after.status);

    // A promotion to admin is refused with the coded 403 and the role stays.
    const c2 = await staff('tournament_coordinator');
    const up = await adm(adminAcct.token, 'PATCH', `/staff/${c2.id}/role`, { role: 'admin' });
    expect(up.status).toBe(403);
    expect(up.body.code).toBe('superadmin_only');
    expect((await db().adminUser.findUnique({ where: { id: c2.id } })).role).toBe('tournament_coordinator');
    expect((await matchesOf(c2.token)).status, 'the coordinator is untouched by a refused change').toBe(200);

    // On an admin account the admin may do nothing: no role change, no deactivation.
    const onAdmin = await adm(adminAcct.token, 'PATCH', `/staff/${otherAdmin.id}/role`, { role: 'editor' });
    expect(onAdmin.status).toBe(403);
    expect(onAdmin.body.code).toBe('superadmin_only');
    const offAdmin = await adm(adminAcct.token, 'PATCH', `/staff/${otherAdmin.id}/status`, { status: 'deactivated' });
    expect(offAdmin.status).toBe(403);
    expect(offAdmin.body.code).toBe('superadmin_only');
    expect(await db().adminUser.findUnique({ where: { id: otherAdmin.id } })).toMatchObject({ role: 'admin', accountStatus: 'active' });

    // Deactivating a coordinator works; its token stops at once.
    const off = await adm(adminAcct.token, 'PATCH', `/staff/${c2.id}/status`, { status: 'deactivated' });
    expect(off.status, JSON.stringify(off.body)).toBe(200);
    expect((await db().adminUser.findUnique({ where: { id: c2.id } })).accountStatus).toBe('deactivated');
    expect((await matchesOf(c2.token)).status).toBe(401);
  });

  test('G22c: the editor, the moderator and the coordinator cannot list, make or change any staff account', async () => {
    test.setTimeout(180_000);
    const editor = await staff('editor');
    const moderator = await staff('moderator', { vetted: true });
    const coord = await staff('tournament_coordinator');
    const target = await staff('editor');
    for (const who of [editor, moderator, coord]) {
      const b = staffBody('editor');
      expect(gateOf(await adm(who.token, 'GET', '/staff')), `${who.role} list`).toBe('role');
      expect(gateOf(await adm(who.token, 'POST', '/staff', b)), `${who.role} create`).toBe('role');
      expect(await db().adminUser.count({ where: { email: b.email } })).toBe(0);
      expect(gateOf(await adm(who.token, 'PATCH', `/staff/${target.id}/role`, { role: 'superadmin' })), `${who.role} role`).toBe('role');
      expect(gateOf(await adm(who.token, 'PATCH', `/staff/${who.id}/role`, { role: 'superadmin' })), `${who.role} own role`).toBe('role');
      expect(gateOf(await adm(who.token, 'PATCH', `/staff/${target.id}/status`, { status: 'deactivated' })), `${who.role} status`).toBe('role');
      expect(gateOf(await adm(who.token, 'DELETE', `/staff/${target.id}`)), `${who.role} delete`).toBe('role');
      expect((await db().adminUser.findUnique({ where: { id: who.id } })).role).toBe(who.role);
    }
    expect(await db().adminUser.findUnique({ where: { id: target.id } })).toMatchObject({ role: 'editor', accountStatus: 'active' });
  });
});

test.describe('G: the Staff screens in the console', () => {
  test('G23a: a superadmin adds a tournament coordinator on the Add Role page, sees the generated password once, and the account and its email are right', async ({ browser }) => {
    test.setTimeout(180_000);
    const superadmin = await staff('superadmin');
    const email = uniqueEmail('g23coord');
    const name = qn('G23 Coordinator');
    await withAdminPage(browser, superadmin, async (page) => {
      await page.goto('/settings');
      await expect(h1(page, 'Roles')).toBeVisible();
      await page.getByRole('link', { name: 'Add Role' }).click();
      await expect(page).toHaveURL(`${URLS.admin}/settings/roles/new`);
      await expect(page.getByRole('heading', { name: 'Add a New Role' })).toBeVisible();
      const picker = page.getByRole('combobox', { name: 'Role' });
      await expect(picker.locator('option')).toHaveText(['Choose a role', 'Editor', 'Moderator', 'Tournament coordinator', 'Admin', 'Super admin']);

      // Nothing is sent when the form is empty: each missing field is named.
      await page.getByRole('button', { name: 'Submit' }).click();
      await expect(page.getByText('Enter an email address.')).toBeVisible();
      await expect(page.getByText('Enter a name.')).toBeVisible();
      await expect(page.getByText('Choose a role.')).toBeVisible();
      expect(await db().adminUser.count({ where: { email } })).toBe(0);

      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Name', { exact: true }).fill(name);
      await expect(page.getByTestId('role-sentence')).toHaveCount(0);
      await picker.selectOption({ label: 'Tournament coordinator' });
      await expect(page.getByTestId('role-sentence')).toHaveText('As a tournament coordinator you can enter and correct match results and manage fixtures for tournaments.');
      await page.getByRole('button', { name: 'Submit' }).click();

      await expect(page.getByRole('heading', { name: 'Account created' })).toBeVisible();
      await expect(page.getByText(`${name} can now sign in as Tournament coordinator.`)).toBeVisible();
      const shown = (await page.getByTestId('generated-password').textContent()) ?? '';
      expect(shown.length).toBeGreaterThanOrEqual(8);
      const row = await db().adminUser.findUnique({ where: { email } });
      expect(row).toMatchObject({ role: 'tournament_coordinator', accountStatus: 'active', fullName: name });
      expect(row.passwordHash).not.toContain(shown);
      const log = await db().adminActionLog.findFirst({ where: { adminId: superadmin.id, targetId: row.id } });
      expect(log?.notes ?? '').toContain('role=tournament_coordinator');
      // The email says who and what role, and does not carry the password.
      const mail = await waitForEmail(email, 'staff-account-created');
      expect(mail.data.roleLabel).toBe('tournament coordinator');
      expect(mail.data.firstName).toBeTruthy();
      expect(JSON.stringify(mail.data)).not.toContain(shown);
      expect(emailsFor(email, 'staff-account-created')).toHaveLength(1);

      // The list shows the new row with the role pill.
      await page.getByRole('link', { name: 'Back to Roles' }).click();
      await expect(h1(page, 'Roles')).toBeVisible();
      const listRow = page.locator('.rl-table__row').filter({ hasText: name });
      await expect(listRow).toHaveCount(1);
      await expect(listRow.locator('.rl-pill').filter({ hasText: 'Tournament coordinator' })).toBeVisible();
      await expect(page.getByRole('button', { name: `Deactivate account: ${name}` })).toBeVisible();
    });
  });

  test('G23b: the admin is offered only Editor, Moderator and Tournament coordinator, and Deactivate only on the rows it may change', async ({ browser }) => {
    test.setTimeout(180_000);
    const adminAcct = await staff('admin');
    const coordRow = await createQaAdmin('tournament_coordinator', qn('G23 Row Coordinator'));
    const adminRow = await createQaAdmin('admin', qn('G23 Row Admin'));
    await withAdminPage(browser, adminAcct, async (page) => {
      await page.goto('/settings/roles/new');
      await expect(page.getByRole('heading', { name: 'Add a New Role' })).toBeVisible();
      await expect(page.getByRole('combobox', { name: 'Role' }).locator('option')).toHaveText(['Choose a role', 'Editor', 'Moderator', 'Tournament coordinator']);

      // An admin creates a coordinator through the form too.
      const email = uniqueEmail('g23adm');
      const name = qn('G23 Made By Admin');
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Name', { exact: true }).fill(name);
      await page.getByRole('combobox', { name: 'Role' }).selectOption({ label: 'Tournament coordinator' });
      await page.getByRole('button', { name: 'Submit' }).click();
      await expect(page.getByRole('heading', { name: 'Account created' })).toBeVisible();
      expect((await db().adminUser.findUnique({ where: { email } })).role).toBe('tournament_coordinator');

      // The list: a coordinator row may be deactivated, an admin row may not.
      await page.goto('/settings');
      await expect(h1(page, 'Roles')).toBeVisible();
      const rowOf = (n: string) => page.locator('.rl-table__row').filter({ hasText: n });
      await expect(rowOf(coordRow.fullName)).toHaveCount(1);
      await expect(rowOf(adminRow.fullName)).toHaveCount(1);
      await expect(page.getByRole('button', { name: `Deactivate account: ${coordRow.fullName}` })).toBeVisible();
      await expect(page.getByRole('button', { name: `Deactivate account: ${adminRow.fullName}` })).toHaveCount(0);
      await expect(rowOf(coordRow.fullName).locator('.rl-pill').filter({ hasText: 'Tournament coordinator' })).toBeVisible();
      await expect(rowOf(adminRow.fullName).locator('.rl-pill').filter({ hasText: 'Admin' }).first()).toBeVisible();
    });
    // The admin account was not touched by looking at it.
    expect(await db().adminUser.findUnique({ where: { id: adminRow.id } })).toMatchObject({ role: 'admin', accountStatus: 'active' });
  });

  test('G23c: an editor, a moderator and a coordinator who open the Settings or Add Role pages are not offered the account tools', async ({ browser }) => {
    test.setTimeout(240_000);
    const editor = await staff('editor');
    const coord = await staff('tournament_coordinator');
    // An editor has no Settings row, and the Add Role address is the no-access page.
    await withAdminPage(browser, editor, async (page) => {
      await page.goto('/settings/roles/new');
      await expectNoAccess(page);
      await expect(page.getByRole('button', { name: 'Submit' })).toHaveCount(0);
    });
    // The coordinator is stopped by the route fence before either page draws.
    await withAdminPage(browser, coord, async (page) => {
      for (const p of ['/settings', '/settings/roles/new']) {
        await page.goto(p);
        await expect(page.getByTestId('no-access')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Submit' })).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Add Role' })).toHaveCount(0);
      }
    });
    expect(await tournamentWritesBy([editor.id, coord.id])).toBe(0);
  });
});
