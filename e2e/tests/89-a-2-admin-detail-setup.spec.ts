import { test, expect, type Page, type Route } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import { adminPageAs, db } from '../support/helpers';
import { URLS } from '../support/stack';
import {
  admin,
  createTournament,
  dayFromNow,
  expectNoSidewaysScroll,
  logCount,
  logRow,
  playerOnEntry,
  qn,
  setPlayerNames,
  smallestTapHeight,
  staff,
  superToken,
  teamInTournament,
  tournamentAction,
  tournamentRow,
  type StaffRole,
} from '../support/q2-tournaments';

// Q2 writer A, file 2: the admin tournament page (/tournaments/:id): facts, Open / Close / Reopen / Start / Cancel, the start
// date, the Areas panel, the Stages panel, the Show player names switch, who sees what, narrow screens, and the PATCH rules
// that have no screen (age limit lock, tournament_locked, country lock). Code read: TournamentDetailPage.tsx,
// TournamentAreasPanel.tsx, TournamentStagesPanel.tsx, ShowPlayerNamesPanel.tsx, tournamentShared.tsx, TwoFactorDialog.tsx,
// tournaments.css, admin-tournaments.service.ts, admin-tournament-players.service.ts.
// The match settings and stage match settings panels (superadmin) are another writer's.

// ---------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------
const fmtDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};
const todayIn = (tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const shiftDay = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const gate = () => {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait, open };
};
const cors = (origin: string) => ({
  'access-control-allow-origin': origin,
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'content-type, authorization, x-auth-mode',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  vary: 'Origin',
});
async function reply(route: Route, status: number, body: unknown) {
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors(URLS.admin) });
  return route.fulfill({ status, headers: { ...cors(URLS.admin), 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

const stagesSec = (page: Page) => page.locator('section[aria-labelledby="tn-stages-title"]');
const areasSec = (page: Page) => page.locator('section[aria-labelledby="tn-areas-title"]');
const startSec = (page: Page) => page.locator('section[aria-labelledby="tn-start-title"]');
const headActions = (page: Page) => page.locator('.tn-head .ct-form-actions');
const areaRow = (page: Page, name: string) => areasSec(page).getByRole('row').filter({ hasText: name });
/** A row that is being renamed shows its name in an input, not as text. */
const editingRow = (page: Page, name: string) => areasSec(page).getByRole('row').filter({ has: page.getByLabel(`New name for ${name}`) });
const apiDetail = async (id: string) => (await admin(await superToken(), 'GET', `/tournaments/${id}`)).body;
const areaNames = async (id: string): Promise<string[]> => (await apiDetail(id)).areas.map((a: { name: string }) => a.name);
const stageNames = async (id: string): Promise<string[]> => (await apiDetail(id)).stages.map((s: { name: string }) => s.name);

async function openDetail(page: Page, id: string, width = 1280) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/tournaments/${id}`);
  await expect(page.locator('.tn-head__title h2')).toBeVisible();
}
const btn = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

// ===========================================================================
// The page, its states and its facts
// ===========================================================================
test('A26: detail of a draft as a superadmin at 1280: heading, pill, facts, tabs, buttons, the four cards', async ({ browser }) => {
  const t = await createTournament({ areas: [qn('Alpha'), qn('Bravo')], stages: [{ name: 'League', scope: 'per_area', format: 'round_robin' }] });
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  await expect(page.getByRole('heading', { name: t.name, level: 2 })).toBeVisible();
  await expect(page.locator('.tn-head .ct-pill')).toHaveText('Draft');
  await expect(page.locator('dl.tn-facts dt')).toHaveText(['Where', 'Time zone', 'Areas are called', 'Maximum player age on the start date']);
  await expect(page.locator('dl.tn-facts dd')).toHaveText(['Lagos State, Nigeria', 'Africa/Lagos', 'Area', '30']);
  await expect(page.getByRole('link', { name: '← Tournaments' })).toHaveAttribute('href', '/tournaments');
  const tabs = page.getByRole('navigation', { name: 'Tournament sections' });
  await expect(tabs.getByRole('link')).toHaveText(['Details', 'Entries', 'Matches', 'Standings']);
  await expect(tabs.getByRole('link', { name: 'Details' })).toHaveAttribute('aria-current', 'page');
  await expect(tabs.getByRole('link', { name: 'Entries' })).toHaveAttribute('href', `/tournaments/${t.id}/entries`);
  // A draft that is ready offers Open and Cancel, nothing else, and no "not available" callout.
  await expect(headActions(page).getByRole('button')).toHaveText(['Open', 'Cancel tournament']);
  await expect(btn(page, 'Open')).toBeEnabled();
  await expect(page.getByText('Open is not available yet')).toHaveCount(0);
  // Start date
  await expect(startSec(page).getByRole('heading', { name: 'Start date' })).toBeVisible();
  await expect(startSec(page).locator('input[type="date"]')).toHaveValue(t.detail.startDate);
  await expect(btn(page, 'Save start date')).toBeDisabled();
  await expect(page.getByText('The start date is when ages are counted from. A tournament cannot open without one.')).toBeVisible();
  // Stages
  await expect(stagesSec(page).getByText('The order here is the order the stages are played in. Stages can be changed while the tournament is a draft.')).toBeVisible();
  await expect(stagesSec(page).getByText('Stage 1')).toBeVisible();
  await expect(stagesSec(page).getByLabel('Name of stage 1')).toHaveValue('League');
  await expect(stagesSec(page).getByText('1 of 20 added')).toBeVisible();
  // Areas
  await expect(areasSec(page).getByRole('heading', { name: 'Teams by area' })).toBeVisible();
  await expect(areasSec(page).getByText('Add, rename, reorder or delete areas while the tournament is a draft or open. An area that has entries can’t be deleted.')).toBeVisible();
  await expect(areasSec(page).getByText('0 submitted · 0 approved')).toBeVisible();
  await expect(areasSec(page).getByRole('columnheader')).toHaveText(['Area', 'Submitted', 'Approved']);
  await expect(areasSec(page).getByText('2 of 200 added')).toBeVisible();
  await expect(areasSec(page).getByRole('link', { name: 'All entries' })).toHaveAttribute('href', `/tournaments/${t.id}/entries`);
  await expect(areaRow(page, t.areaNames[0]).getByRole('link', { name: `View entries for ${t.areaNames[0]}` })).toHaveAttribute(
    'href',
    `/tournaments/${t.id}/entries?area=${encodeURIComponent(t.areaIds[0])}`,
  );
  await expectNoSidewaysScroll(page);
  await page.context().close();
});

test('A27: detail states: loading, "Tournament not found." for an unknown id (no Try again), a server error with Try again', async ({ browser }) => {
  const t = await createTournament({ name: qn('Q2 Detail States') });
  const page = await adminPage(browser);
  const isDetail = (u: URL) => u.origin === URLS.api && u.pathname === `/admin/tournaments/${t.id}`;
  const g = gate();
  let mode: 'gate' | 'fail' | 'real' = 'gate';
  await page.route(isDetail, async (route) => {
    if (mode === 'gate') {
      await g.wait;
      return route.continue();
    }
    if (mode === 'fail') return reply(route, 500, { statusCode: 500, message: 'The tournament could not be read.' });
    return route.continue();
  });
  await page.goto(`/tournaments/${t.id}`);
  await expect(page.getByText('Loading tournament…')).toBeVisible();
  await expect(page.getByRole('link', { name: '← Tournaments' })).toBeVisible();
  g.open();
  await expect(page.getByRole('heading', { name: t.name, level: 2 })).toBeVisible();

  // A server error: shows the API's words and Try again; Try again reads again.
  mode = 'fail';
  await page.goto(`/tournaments/${t.id}`);
  await expect(page.getByRole('alert').filter({ hasText: 'The tournament could not be read.' })).toBeVisible();
  mode = 'real';
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: t.name, level: 2 })).toBeVisible();

  // A tournament that does not exist.
  await page.goto('/tournaments/00000000-0000-4000-8000-000000000000');
  await expect(page.getByRole('alert').filter({ hasText: 'Tournament not found.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '← Tournaments' })).toBeVisible();
  await page.context().close();
});

// ===========================================================================
// Open: every refusal, and the way out of each
// ===========================================================================
test('A28: Open is blocked while there is no start date, no area and no stage (in the tournament’s own word), and opens once each is fixed on screen', async ({ browser }) => {
  const t = await createTournament({ areas: [], stages: [], startInDays: null, areaLabel: 'Ward' });
  const token = await superToken();
  // The API refuses the same way, with the list of what is missing.
  const refused = await admin(token, 'POST', `/tournaments/${t.id}/open`);
  expect(refused.status).toBe(409);
  expect(refused.body.code).toBe('tournament_not_ready');
  expect(refused.body.missing).toEqual(['start_date', 'area', 'stage']);
  expect(refused.body.message).toBe('Before opening, the tournament needs a start date in the future, at least one area and at least one stage');
  expect((await tournamentRow(t.id)).status).toBe('draft');
  expect(await logCount('tournament.opened', t.id)).toBe(0);

  const page = await adminPage(browser);
  await openDetail(page, t.id);
  const callout = page.getByRole('note').filter({ hasText: 'Open is not available yet' });
  await expect(callout).toBeVisible();
  await expect(callout.getByRole('listitem')).toHaveText(['The start date has not been set.', 'No ward has been added.', 'No stages have been added.']);
  await expect(btn(page, 'Open')).toBeDisabled();
  await expect(stagesSec(page).getByText('No stages yet. Add at least one stage to open the tournament.')).toBeVisible();
  await expect(areasSec(page).getByText('Nothing here yet. Add at least one ward to open the tournament.')).toBeVisible();
  // The area panel speaks the tournament's word.
  await expect(areasSec(page).getByRole('heading', { name: 'Teams by ward' })).toBeVisible();
  await expect(areasSec(page).getByPlaceholder('Ward name')).toBeVisible();

  // Set the date.
  await startSec(page).locator('input[type="date"]').fill(dayFromNow(20));
  await btn(page, 'Save start date').click();
  await expect(callout.getByRole('listitem')).toHaveText(['No ward has been added.', 'No stages have been added.']);
  // Add the ward.
  await areasSec(page).getByPlaceholder('Ward name').fill('Ward One');
  await btn(page, 'Add ward').click();
  await expect(callout.getByRole('listitem')).toHaveText(['No stages have been added.']);
  await expect(btn(page, 'Open')).toBeDisabled();
  // Add the stage.
  await btn(page, 'Add stage').click();
  await stagesSec(page).getByLabel('Name of stage 1').fill('Knockout');
  await stagesSec(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(callout).toHaveCount(0);
  await expect(btn(page, 'Open')).toBeEnabled();
  await btn(page, 'Open').click();
  await expect(page.locator('.tn-head .ct-pill')).toHaveText('Open');
  expect((await tournamentRow(t.id)).status).toBe('open');
  expect((await logRow('tournament.opened', t.id))?.targetType).toBe('tournament');
  await page.context().close();
});

test('A29: a start date that is today or past blocks Open ("The start date has passed. Choose a later one."), on screen and in the API', async ({ browser }) => {
  const t = await createTournament({});
  const today = todayIn('Africa/Lagos');
  const page = await adminPage(browser);
  for (const [label, day] of [['yesterday', shiftDay(today, -1)], ['today', today]] as const) {
    await db().tournament.update({ where: { id: t.id }, data: { startDate: new Date(`${day}T00:00:00.000Z`) } });
    await openDetail(page, t.id);
    const callout = page.getByRole('note').filter({ hasText: 'Open is not available yet' });
    await expect(callout.getByRole('listitem'), label).toHaveText(['The start date has passed. Choose a later one.']);
    await expect(btn(page, 'Open')).toBeDisabled();
    const res = await admin(await superToken(), 'POST', `/tournaments/${t.id}/open`);
    expect(res.status).toBe(409);
    expect(res.body.missing).toEqual(['start_date_in_future']);
  }
  expect((await tournamentRow(t.id)).status).toBe('draft');
  // Tomorrow is fine.
  await db().tournament.update({ where: { id: t.id }, data: { startDate: new Date(`${shiftDay(today, 1)}T00:00:00.000Z`) } });
  await openDetail(page, t.id);
  await expect(btn(page, 'Open')).toBeEnabled();
  await page.context().close();
});

test('A30: the start date on screen: saves a later day, refuses today with the API’s words, and is plain text once the tournament runs', async ({ browser }) => {
  const t = await createTournament({});
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  const date = startSec(page).locator('input[type="date"]');
  const save = btn(page, 'Save start date');
  await expect(save).toBeDisabled();
  const today = todayIn('Africa/Lagos');
  await date.fill(today);
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByRole('alert').filter({ hasText: 'The start date must be in the future' })).toBeVisible();
  expect((await apiDetail(t.id)).startDate).toBe(t.detail.startDate);
  expect(await logCount('tournament.updated', t.id)).toBe(0);
  const later = dayFromNow(75);
  await date.fill(later);
  // The error clears, the field holds the new date and Save is off (busy) as soon as it is pressed, so none of those says
  // the save has been answered. Wait for the answer to the PATCH itself before reading what is stored.
  const [saved] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname.endsWith(`/admin/tournaments/${t.id}`) && r.request().method() === 'PATCH'),
    save.click(),
  ]);
  expect(saved.status()).toBe(200);
  await expect(page.getByRole('alert').filter({ hasText: 'The start date must be in the future' })).toHaveCount(0);
  await expect(date).toHaveValue(later);
  await expect(save).toBeDisabled();
  expect((await apiDetail(t.id)).startDate).toBe(later);
  expect((await logRow('tournament.updated', t.id))?.notes).toBe('fields=startDate');
  // Running: the date is text, formatted as a day, with no input.
  await tournamentAction(t.id, 'open');
  await tournamentAction(t.id, 'start');
  await openDetail(page, t.id);
  await expect(startSec(page).locator('input')).toHaveCount(0);
  await expect(startSec(page).getByText(fmtDay(later))).toBeVisible();
  await expect(btn(page, 'Save start date')).toHaveCount(0);
  await page.context().close();
});

// ===========================================================================
// Open, close, reopen, start, cancel
// ===========================================================================
test('A31: Open, Close registration, Reopen registration, Start: each button, the pill, the database and the audit row', async ({ browser }) => {
  const t = await createTournament({});
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  const pill = page.locator('.tn-head .ct-pill');
  await btn(page, 'Open').click();
  await expect(pill).toHaveText('Open');
  await expect(headActions(page).getByRole('button')).toHaveText(['Close registration', 'Start tournament', 'Cancel tournament']);
  expect((await tournamentRow(t.id)).status).toBe('open');
  expect((await tournamentRow(t.id)).registrationClosedAt).toBeNull();
  expect(await logCount('tournament.opened', t.id)).toBe(1);

  await btn(page, 'Close registration').click();
  await expect(pill).toHaveText('Registration closed');
  await expect(headActions(page).getByRole('button')).toHaveText(['Reopen registration', 'Start tournament', 'Cancel tournament']);
  expect((await tournamentRow(t.id)).registrationClosedAt).not.toBeNull();
  expect(await logCount('tournament.registration_closed', t.id)).toBe(1);

  await btn(page, 'Reopen registration').click();
  await expect(pill).toHaveText('Open');
  expect((await tournamentRow(t.id)).registrationClosedAt).toBeNull();
  expect(await logCount('tournament.registration_reopened', t.id)).toBe(1);

  // Close and reopen are idempotent in the API, and a repeat that changes nothing writes no audit row.
  const token = await superToken();
  expect((await admin(token, 'POST', `/tournaments/${t.id}/reopen-registration`)).status).toBe(200);
  expect(await logCount('tournament.registration_reopened', t.id)).toBe(1);
  expect((await admin(token, 'POST', `/tournaments/${t.id}/close-registration`)).status).toBe(200);
  expect((await admin(token, 'POST', `/tournaments/${t.id}/close-registration`)).status).toBe(200);
  expect(await logCount('tournament.registration_closed', t.id)).toBe(2);
  expect((await admin(token, 'POST', `/tournaments/${t.id}/reopen-registration`)).status).toBe(200);
  // A draft cannot be closed: 409 tournament_not_open.
  const draft = await createTournament({});
  const bad = await admin(token, 'POST', `/tournaments/${draft.id}/close-registration`);
  expect(bad.status).toBe(409);
  expect(bad.body.code).toBe('tournament_not_open');
  expect(bad.body.message).toBe('Registration can only be changed while the tournament is open');

  await page.reload();
  await expect(pill).toHaveText('Open');
  await btn(page, 'Start tournament').click();
  const dlg = page.getByRole('dialog', { name: 'Start this tournament?' });
  await expect(dlg).toBeVisible();
  await dlg.getByRole('button', { name: 'Start tournament' }).click();
  await expect(pill).toHaveText('Running');
  await expect(headActions(page).getByRole('button')).toHaveText(['Cancel tournament']);
  expect((await tournamentRow(t.id)).status).toBe('running');
  expect(await logCount('tournament.started', t.id)).toBe(1);
  // Nothing goes back: open again, start again, reopen: all 409.
  const again = await admin(token, 'POST', `/tournaments/${t.id}/start`);
  expect(again.status).toBe(409);
  expect(again.body.code).toBe('tournament_not_open');
  expect(again.body.message).toBe('Only an open tournament can be started');
  const reopen = await admin(token, 'POST', `/tournaments/${t.id}/open`);
  expect(reopen.status).toBe(409);
  expect(reopen.body.code).toBe('tournament_not_draft');
  expect(reopen.body.message).toBe('Only a draft tournament can be opened');
  expect(await logCount('tournament.started', t.id)).toBe(1);
  await page.context().close();
});

test('A32: Start dialog by keyboard: focus moves in, "Not yet" and Escape change nothing, focus goes back to the button that opened it', async ({ browser }) => {
  const t = await createTournament({ open: true });
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  const opener = headActions(page).getByRole('button', { name: 'Start tournament', exact: true });
  const dlg = page.getByRole('dialog', { name: 'Start this tournament?' });
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText(`${t.name} moves from Open to Running. Registration closes and fixtures can be drawn and played. It cannot go back to Open.`)).toBeVisible();
  await expect(dlg.getByRole('button', { name: 'Not yet' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect((await tournamentRow(t.id)).status).toBe('open');
  await page.keyboard.press('Enter');
  await expect(dlg).toBeVisible();
  await dlg.getByRole('button', { name: 'Not yet' }).click();
  await expect(dlg).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect((await tournamentRow(t.id)).status).toBe('open');
  expect(await logCount('tournament.started', t.id)).toBe(0);
  // Tab stays inside the dialog.
  await page.keyboard.press('Enter');
  await expect(dlg).toBeVisible();
  for (let i = 0; i < 5; i += 1) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  await page.keyboard.press('Escape');
  await page.context().close();
});

test('A33: Cancel tournament: "Keep tournament" and Escape change nothing; confirming withdraws every live entry, says it is final, and writes the row', async ({ browser }) => {
  const t = await createTournament({ open: true });
  const approved = await teamInTournament(t, { approve: true });
  const submitted = await teamInTournament(t, { approve: false, areaIndex: 1 });
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  const opener = btn(page, 'Cancel tournament');
  const dlg = page.getByRole('dialog', { name: 'Cancel this tournament?' });
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText(`${t.name} will be marked as cancelled and registration will close. Entries still in play are withdrawn. This cannot be undone.`)).toBeVisible();
  await expect(dlg.getByRole('button', { name: 'Keep tournament' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(opener).toBeFocused();
  await page.keyboard.press('Enter');
  await dlg.getByRole('button', { name: 'Keep tournament' }).click();
  await expect(dlg).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect((await tournamentRow(t.id)).status).toBe('open');
  expect(await db().tournamentEntry.count({ where: { tournamentId: t.id, status: 'withdrawn' } })).toBe(0);
  expect(await logCount('tournament.cancelled', t.id)).toBe(0);

  await opener.click();
  await dlg.getByRole('button', { name: 'Cancel tournament' }).click();
  await expect(page.locator('.tn-head .ct-pill')).toHaveText('Cancelled');
  await expect(page.getByText('This tournament is cancelled. It cannot be reopened.')).toBeVisible();
  await expect(headActions(page).getByRole('button')).toHaveCount(0);
  const row = await tournamentRow(t.id);
  expect(row.status).toBe('cancelled');
  expect(row.cancelledAt).not.toBeNull();
  expect(await db().tournamentEntry.count({ where: { tournamentId: t.id, status: 'withdrawn' } })).toBe(2);
  expect((await logRow('tournament.cancelled', t.id))?.notes).toBe('from=open entriesWithdrawn=2');
  void approved;
  void submitted;
  // The page now says nothing can change, and the API agrees with each of its words.
  await expect(areasSec(page).getByText('This tournament is cancelled, so nothing here can be changed.')).toBeVisible();
  await expect(stagesSec(page).getByText('Stages can only be changed while the tournament is a draft.')).toBeVisible();
  const token = await superToken();
  const expectRefused = async (method: string, path: string, body: unknown, code: string) => {
    const res = await admin(token, method, path, body);
    expect(res.status, `${method} ${path}: ${JSON.stringify(res.body)}`).toBe(409);
    expect(res.body.code).toBe(code);
  };
  await expectRefused('PATCH', `/tournaments/${t.id}`, { name: 'New name' }, 'tournament_not_editable');
  await expectRefused('POST', `/tournaments/${t.id}/areas`, { names: ['Late'] }, 'tournament_areas_locked');
  await expectRefused('POST', `/tournaments/${t.id}/stages`, { name: 'Late', scope: 'overall', format: 'knockout' }, 'tournament_stages_locked');
  await expectRefused('POST', `/tournaments/${t.id}/open`, undefined, 'tournament_not_draft');
  await expectRefused('POST', `/tournaments/${t.id}/start`, undefined, 'tournament_not_open');
  await expectRefused('POST', `/tournaments/${t.id}/close-registration`, undefined, 'tournament_not_open');
  // Cancelling again is a quiet no-op: 200 and no second audit row.
  expect((await admin(token, 'POST', `/tournaments/${t.id}/cancel`)).status).toBe(200);
  expect(await logCount('tournament.cancelled', t.id)).toBe(1);
  await page.context().close();
});

test('A34: a draft can be cancelled too (the audit note says from=draft, no entries); a finished tournament cannot', async () => {
  const token = await superToken();
  const d = await createTournament({});
  const res = await admin(token, 'POST', `/tournaments/${d.id}/cancel`);
  expect(res.status).toBe(200);
  expect(res.body.status).toBe('cancelled');
  expect((await logRow('tournament.cancelled', d.id))?.notes).toBe('from=draft entriesWithdrawn=0');
  const f = await createTournament({ start: true });
  await tournamentAction(f.id, 'finish');
  const refused = await admin(token, 'POST', `/tournaments/${f.id}/cancel`);
  expect(refused.status).toBe(409);
  expect(refused.body.code).toBe('tournament_finished');
  expect(refused.body.message).toBe('A finished tournament can’t be cancelled');
  expect((await tournamentRow(f.id)).status).toBe('finished');
  expect(await logCount('tournament.cancelled', f.id)).toBe(0);
});

test('A35: what each status draws on the Areas and Stages cards (open, running, finished, cancelled)', async ({ browser }) => {
  const open = await createTournament({ open: true });
  const running = await createTournament({ start: true });
  const finished = await createTournament({ start: true });
  await tournamentAction(finished.id, 'finish');
  const cancelled = await createTournament({ open: true });
  await tournamentAction(cancelled.id, 'cancel');
  const page = await adminPage(browser);

  await openDetail(page, open.id);
  await expect(page.locator('.tn-head .ct-pill')).toHaveText('Open');
  // Areas still change while open, stages do not.
  await expect(areasSec(page).getByText('Add, rename, reorder or delete areas while the tournament is a draft or open.', { exact: false })).toBeVisible();
  await expect(areasSec(page).getByPlaceholder('Area name')).toBeVisible();
  await expect(stagesSec(page).getByText('Stages can only be changed while the tournament is a draft.')).toBeVisible();
  await expect(stagesSec(page).getByRole('textbox')).toHaveCount(0);
  await expect(stagesSec(page).getByRole('button')).toHaveCount(0);
  await expect(stagesSec(page).locator('.tn-stage-row')).toHaveCount(1);
  await expect(stagesSec(page).locator('.tn-stage-row strong')).toHaveText('League');
  await expect(stagesSec(page).locator('.tn-stage-row__meta')).toHaveText('Per area · Round robin');
  await expect(btn(page, 'Open')).toHaveCount(0);

  for (const [t, word, pillText] of [[running, 'running', 'Running'], [finished, 'finished', 'Finished'], [cancelled, 'cancelled', 'Cancelled']] as const) {
    await openDetail(page, t.id);
    await expect(page.locator('.tn-head .ct-pill')).toHaveText(pillText);
    await expect(areasSec(page).getByText(`This tournament is ${word}, so nothing here can be changed.`)).toBeVisible();
    await expect(areasSec(page).getByPlaceholder('Area name')).toHaveCount(0);
    await expect(areasSec(page).getByRole('button', { name: /^(Rename|Delete|Move)/ })).toHaveCount(0);
    await expect(stagesSec(page).getByText('Stages can only be changed while the tournament is a draft.')).toBeVisible();
    await expect(stagesSec(page).getByRole('button')).toHaveCount(0);
    await expect(startSec(page).locator('input')).toHaveCount(0);
  }
  await page.context().close();
});

// ===========================================================================
// Areas
// ===========================================================================
test('A36: Areas panel: add, add a duplicate (refused in the API’s words), rename, rename to a duplicate, blank rename, Escape and Cancel, reorder, delete', async ({ browser }) => {
  const names = [qn('Alpha'), qn('Bravo'), qn('Charlie')];
  const t = await createTournament({ areas: names });
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  const panel = areasSec(page);
  const add = panel.getByPlaceholder('Area name');
  const addBtn = btn(page, 'Add area');
  await expect(addBtn).toBeDisabled();

  // Add
  const delta = qn('Delta');
  await add.fill(delta);
  await expect(addBtn).toBeEnabled();
  await addBtn.click();
  await expect(areaRow(page, delta)).toBeVisible();
  await expect(add).toHaveValue('');
  await expect(panel.getByText('4 of 200 added')).toBeVisible();
  expect(await areaNames(t.id)).toEqual([...names, delta]);
  expect((await logRow('tournament.areas_added', t.id))?.notes).toBe('added=1');
  // Add a duplicate (any case): refused, the typed name is in the sentence, nothing is added.
  const dup = names[0].toUpperCase();
  await add.fill(dup);
  await addBtn.click();
  await expect(panel.getByRole('alert')).toHaveText(`There is already an area called “${dup}”`);
  expect(await areaNames(t.id)).toEqual([...names, delta]);
  expect(await logCount('tournament.areas_added', t.id)).toBe(1);
  await add.fill('');

  // Rename
  const renamed = qn('Alpha Renamed');
  await btn(page, `Rename ${names[0]}`).click();
  const editBox = panel.getByLabel(`New name for ${names[0]}`);
  await expect(editBox).toBeFocused();
  await editBox.fill(renamed);
  await editBox.press('Enter');
  await expect(areaRow(page, renamed)).toBeVisible();
  await expect(areaRow(page, names[0])).toHaveCount(0);
  expect((await areaNames(t.id))[0]).toBe(renamed);
  expect((await logRow('tournament.area_updated', t.id))?.notes).toMatch(/^area=[0-9a-f-]{36} fields=name$/);
  // Rename to the other area's name in another case: refused on the row, the row stays in edit mode.
  await btn(page, `Rename ${names[1]}`).click();
  await panel.getByLabel(`New name for ${names[1]}`).fill(renamed.toLowerCase());
  await btn(page, 'Save').click();
  await expect(editingRow(page, names[1]).getByRole('alert')).toHaveText(`There is already an area called “${renamed.toLowerCase()}”`);
  expect((await areaNames(t.id))[1]).toBe(names[1]);
  // A blank name is refused before any call.
  await panel.getByLabel(`New name for ${names[1]}`).fill('   ');
  const updatesBefore = await logCount('tournament.area_updated', t.id);
  await btn(page, 'Save').click();
  await expect(editingRow(page, names[1]).getByRole('alert')).toHaveText('Give this area a name.');
  expect(await logCount('tournament.area_updated', t.id)).toBe(updatesBefore);
  // Escape leaves edit mode and changes nothing.
  await panel.getByLabel(`New name for ${names[1]}`).fill('Something else');
  await panel.getByLabel(`New name for ${names[1]}`).press('Escape');
  await expect(panel.getByLabel(`New name for ${names[1]}`)).toHaveCount(0);
  await expect(areaRow(page, names[1])).toBeVisible();
  expect((await areaNames(t.id))[1]).toBe(names[1]);
  // Cancel does the same.
  await btn(page, `Rename ${names[1]}`).click();
  await panel.getByLabel(`New name for ${names[1]}`).fill('Something else');
  await btn(page, 'Cancel').click();
  await expect(panel.getByLabel(`New name for ${names[1]}`)).toHaveCount(0);
  expect((await areaNames(t.id))[1]).toBe(names[1]);
  // A new case of the same name is allowed (it is the same area).
  await btn(page, `Rename ${names[1]}`).click();
  await panel.getByLabel(`New name for ${names[1]}`).fill(names[1].toUpperCase());
  await btn(page, 'Save').click();
  await expect(areaRow(page, names[1].toUpperCase())).toBeVisible();
  expect((await areaNames(t.id))[1]).toBe(names[1].toUpperCase());
  const bravo = names[1].toUpperCase();

  // Reorder
  await expect(btn(page, `Move ${renamed} up`)).toBeDisabled();
  await expect(btn(page, `Move ${delta} down`)).toBeDisabled();
  await btn(page, `Move ${names[2]} up`).click();
  await expect.poll(() => areaNames(t.id)).toEqual([renamed, names[2], bravo, delta]);
  await btn(page, `Move ${renamed} down`).click();
  await expect.poll(() => areaNames(t.id)).toEqual([names[2], renamed, bravo, delta]);
  const positions = (await apiDetail(t.id)).areas.map((a: { position: number }) => a.position);
  expect(positions).toEqual([0, 1, 2, 3]);
  expect((await logRow('tournament.area_updated', t.id))?.notes).toMatch(/fields=position$/);

  // Delete: one press, no confirmation, the rest are renumbered.
  await btn(page, `Delete ${delta}`).click();
  await expect(areaRow(page, delta)).toHaveCount(0);
  expect(await areaNames(t.id)).toEqual([names[2], renamed, bravo]);
  expect((await apiDetail(t.id)).areas.map((a: { position: number }) => a.position)).toEqual([0, 1, 2]);
  expect((await logRow('tournament.area_deleted', t.id))?.notes).toMatch(/^area=[0-9a-f-]{36}$/);
  await expect(panel.getByText('3 of 200 added')).toBeVisible();
  await page.context().close();
});

test('A37: an area that has entries cannot be deleted (the row says so, nothing is removed); rename and reorder still work while open', async ({ browser }) => {
  const t = await createTournament({ open: true });
  await teamInTournament(t, { approve: false, areaIndex: 0 });
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  const [first, second] = t.areaNames;
  await btn(page, `Delete ${first}`).click();
  await expect(areaRow(page, first).getByRole('alert')).toHaveText('This area has entries, so it can’t be deleted');
  await expect(areaRow(page, first)).toBeVisible();
  expect(await areaNames(t.id)).toEqual([first, second]);
  expect(await logCount('tournament.area_deleted', t.id)).toBe(0);
  // The empty one can go.
  await btn(page, `Delete ${second}`).click();
  await expect(areaRow(page, second)).toHaveCount(0);
  expect(await areaNames(t.id)).toEqual([first]);
  // The API says the same, with its code.
  const res = await admin(await superToken(), 'DELETE', `/tournaments/${t.id}/areas/${t.areaIds[0]}`);
  expect(res.status).toBe(409);
  expect(res.body.code).toBe('tournament_area_has_entries');
  // An area that is not this tournament's: 404.
  const other = await createTournament({});
  const foreign = await admin(await superToken(), 'DELETE', `/tournaments/${t.id}/areas/${other.areaIds[0]}`);
  expect(foreign.status).toBe(404);
  expect(foreign.body.code).toBe('tournament_area_not_found');
  expect(await areaNames(other.id)).toHaveLength(2);
  // Counts show on the card: 1 submitted, 0 approved.
  await expect(areasSec(page).getByText('1 submitted · 0 approved')).toBeVisible();
  await page.context().close();
});

test('A38: Paste many on the tournament page: adds in order, skips repeats, and its dialog by keyboard changes nothing on Escape or Cancel', async ({ browser }) => {
  const t = await createTournament({ areas: [qn('Alpha')] });
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  const opener = btn(page, 'Paste many');
  const dlg = page.getByRole('dialog', { name: 'Paste area names' });
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole('textbox')).toBeFocused();
  await page.keyboard.type('Pasted One\nPasted Two');
  await expect(dlg.getByRole('status')).toContainText('2 names found. They will be added to the end of the list.');
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(await areaNames(t.id)).toHaveLength(1);
  await page.keyboard.press('Enter');
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  await expect(dlg).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(await areaNames(t.id)).toHaveLength(1);
  expect(await logCount('tournament.areas_added', t.id)).toBe(0);

  await opener.click();
  const existing = t.areaNames[0];
  await dlg.getByRole('textbox').fill(`${existing.toUpperCase()}\n\nPasted One\nPasted Two\npasted one\n  Pasted Three `);
  await expect(dlg.getByRole('status')).toContainText('3 names found.');
  await dlg.getByRole('button', { name: 'Add 3 names' }).click();
  await expect(dlg).toHaveCount(0);
  await expect(areaRow(page, 'Pasted Three')).toBeVisible();
  expect(await areaNames(t.id)).toEqual([existing, 'Pasted One', 'Pasted Two', 'Pasted Three']);
  expect((await logRow('tournament.areas_added', t.id))?.notes).toBe('added=3');
  await expect(areasSec(page).getByText('4 of 200 added')).toBeVisible();
  // The API, for what the screen never sends: a name already there is a 409, one repeated in the request is a 400, none is a 400.
  const token = await superToken();
  const dup = await admin(token, 'POST', `/tournaments/${t.id}/areas`, { names: [existing.toUpperCase()] });
  expect(dup.status).toBe(409);
  expect(dup.body.code).toBe('tournament_area_duplicate');
  const twice = await admin(token, 'POST', `/tournaments/${t.id}/areas`, { names: ['Same', 'same'] });
  expect(twice.status).toBe(400);
  expect(twice.body.code).toBe('tournament_area_duplicate');
  const none = await admin(token, 'POST', `/tournaments/${t.id}/areas`, { names: [] });
  expect(none.status).toBe(400);
  expect(await areaNames(t.id)).toHaveLength(4);
  await page.context().close();
});

test('A39: the limits: 200 areas and 20 stages fill their cards, the add controls switch off, and the API refuses one more', async ({ browser }) => {
  const manyAreas = await createTournament({ areas: Array.from({ length: 200 }, (_, i) => `Place ${i + 1}`) });
  const page = await adminPage(browser);
  await openDetail(page, manyAreas.id);
  const panel = areasSec(page);
  await expect(panel.getByText('200 of 200 added')).toBeVisible();
  await expect(panel.getByText('A tournament can have at most 200 areas.')).toBeVisible();
  await expect(panel.getByPlaceholder('Area name')).toBeDisabled();
  await expect(btn(page, 'Paste many')).toBeDisabled();
  await expect(btn(page, 'Add area')).toBeDisabled();
  // 200 rows scroll inside their card, not the page.
  const scrolls = await panel.locator('.tn-areas').evaluate((el) => el.scrollHeight > el.clientHeight);
  expect(scrolls, 'the long list scrolls inside its card').toBe(true);
  await expectNoSidewaysScroll(page);
  const more = await admin(await superToken(), 'POST', `/tournaments/${manyAreas.id}/areas`, { names: ['One more'] });
  expect(more.status).toBe(400);
  expect(more.body.code).toBe('tournament_too_many_areas');
  expect(more.body.message).toBe('A tournament can have at most 200 areas');
  expect(await areaNames(manyAreas.id)).toHaveLength(200);

  const manyStages = await createTournament({ stages: Array.from({ length: 20 }, (_, i) => ({ name: `Stage ${i + 1}`, scope: 'overall' as const, format: 'knockout' as const })) });
  await openDetail(page, manyStages.id);
  await expect(stagesSec(page).getByText('20 of 20 added')).toBeVisible();
  await expect(stagesSec(page).getByText('A tournament can have at most 20 stages.')).toBeVisible();
  await expect(btn(page, 'Add stage')).toBeDisabled();
  const moreStage = await admin(await superToken(), 'POST', `/tournaments/${manyStages.id}/stages`, { name: 'One more', scope: 'overall', format: 'knockout' });
  expect(moreStage.status).toBe(400);
  expect(moreStage.body.code).toBe('tournament_too_many_stages');
  expect(moreStage.body.message).toBe('A tournament can have at most 20 stages');
  await page.context().close();
});

// ===========================================================================
// Stages
// ===========================================================================
test('A40: Stages card on a draft: edit with Save changes and Cancel, scope and format, validation, add, reorder and delete', async ({ browser }) => {
  const t = await createTournament({
    stages: [
      { name: 'Pools', scope: 'per_area', format: 'round_robin' },
      { name: 'Finals', scope: 'overall', format: 'knockout' },
    ],
  });
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  const sec = stagesSec(page);
  const name1 = sec.getByLabel('Name of stage 1');
  const name2 = sec.getByLabel('Name of stage 2');
  await expect(sec.getByText('Save changes')).toHaveCount(0);
  await expect(sec.getByLabel('Format of stage 1')).toHaveValue('round_robin');
  await expect(sec.getByRole('group', { name: 'Scope of stage 1' }).getByRole('button', { name: 'Per area' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sec.getByRole('group', { name: 'Scope of stage 2' }).getByRole('button', { name: 'Overall' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sec.getByLabel('Format of stage 2').locator('option')).toHaveText(['Knockout', 'Groups then knockout', 'Round robin']);

  // Edit, then Cancel: back to what is stored, no call.
  await name1.fill('Pools renamed');
  await expect(sec.getByText('Unsaved changes')).toBeVisible();
  await sec.getByRole('button', { name: 'Cancel' }).click();
  await expect(name1).toHaveValue('Pools');
  await expect(sec.getByText('Unsaved changes')).toHaveCount(0);
  expect(await logCount('tournament.stage_updated', t.id)).toBe(0);
  // Blank and too long: refused under the field before any call.
  await name1.fill('   ');
  await sec.getByRole('button', { name: 'Save changes' }).click();
  await expect(sec.getByText('Give this stage a name.')).toBeVisible();
  await name1.fill('S'.repeat(81));
  await sec.getByRole('button', { name: 'Save changes' }).click();
  await expect(sec.getByText('Use 80 characters or fewer.')).toBeVisible();
  expect(await stageNames(t.id)).toEqual(['Pools', 'Finals']);
  expect(await logCount('tournament.stage_updated', t.id)).toBe(0);
  // Save a rename and a scope together. (A change of format is its own test, A40b: saving one crashes the page.)
  await name1.fill('Group round');
  await sec.getByRole('group', { name: 'Scope of stage 1' }).getByRole('button', { name: 'Overall' }).click();
  await sec.getByRole('button', { name: 'Save changes' }).click();
  await expect(sec.getByText('Unsaved changes')).toHaveCount(0);
  const d = await apiDetail(t.id);
  expect(d.stages[0]).toMatchObject({ name: 'Group round', scope: 'overall', format: 'round_robin' });
  const upd = await logRow('tournament.stage_updated', t.id);
  expect(upd?.notes).toMatch(/^stage=[0-9a-f-]{36} fields=/);
  for (const f of ['name', 'scope']) expect(upd?.notes).toContain(f);

  // Reorder
  await expect(btn(page, 'Move Group round up')).toBeDisabled();
  await btn(page, 'Move Group round down').click();
  await expect.poll(() => stageNames(t.id)).toEqual(['Finals', 'Group round']);
  await expect(name1).toHaveValue('Finals');
  await btn(page, 'Move Group round up').click();
  await expect.poll(() => stageNames(t.id)).toEqual(['Group round', 'Finals']);

  // Add: a new card that is not stored until saved.
  await btn(page, 'Add stage').click();
  await expect(sec.getByText('Stage 3')).toBeVisible();
  await expect(btn(page, 'Add stage')).toBeDisabled();
  await sec.getByRole('button', { name: 'Save changes' }).click();
  await expect(sec.getByText('Give this stage a name.')).toBeVisible();
  expect(await stageNames(t.id)).toHaveLength(2);
  await sec.getByRole('button', { name: 'Cancel' }).click();
  await expect(sec.getByText('Stage 3')).toHaveCount(0);
  await btn(page, 'Add stage').click();
  await sec.getByLabel('Name of stage 3').fill('Third place');
  await sec.getByLabel('Format of stage 3').selectOption('round_robin');
  // Wait for the answer: the field already holds the typed name, so it cannot tell us the stage is stored.
  const added = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith(`/tournaments/${t.id}/stages`));
  await sec.getByRole('button', { name: 'Save changes' }).click();
  expect((await added).status()).toBe(201);
  await expect(sec.getByLabel('Name of stage 3')).toHaveValue('Third place');
  expect(await stageNames(t.id)).toEqual(['Group round', 'Finals', 'Third place']);
  expect((await apiDetail(t.id)).stages[2]).toMatchObject({ scope: 'per_area', format: 'round_robin' });
  expect(await logCount('tournament.stage_added', t.id)).toBe(1);
  await expect(sec.getByText('3 of 20 added')).toBeVisible();

  // Delete: one press.
  await btn(page, 'Delete Finals').click();
  await expect(sec.getByLabel('Name of stage 3')).toHaveCount(0);
  expect(await stageNames(t.id)).toEqual(['Group round', 'Third place']);
  expect((await apiDetail(t.id)).stages.map((s: { position: number }) => s.position)).toEqual([0, 1]);
  expect(await logCount('tournament.stage_deleted', t.id)).toBe(1);
  await page.context().close();
});

test('A40b: changing the format of a stage on a draft saves and the page stays up (Stage settings then asks for the new format\'s fields)', async ({ browser }) => {
  const t = await createTournament({ stages: [{ name: 'Pools', scope: 'overall', format: 'round_robin' }] });
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  const sec = stagesSec(page);
  await sec.getByLabel('Format of stage 1').selectOption('groups_knockout');
  await sec.getByRole('button', { name: 'Save changes' }).click();
  // The API stores it.
  await expect.poll(async () => (await apiDetail(t.id)).stages[0].format).toBe('groups_knockout');
  // The page must still be the tournament page, not the application error page.
  await expect(page.getByRole('heading', { name: 'Unexpected Application Error!' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: t.name })).toBeVisible();
  await expect(sec.getByLabel('Format of stage 1')).toHaveValue('groups_knockout');
  await page.context().close();
});

test('A41: stages are locked once the tournament is open: the API says so in its words for add, change and delete', async () => {
  const t = await createTournament({ open: true });
  const token = await superToken();
  const add = await admin(token, 'POST', `/tournaments/${t.id}/stages`, { name: 'Late', scope: 'overall', format: 'knockout' });
  const patch = await admin(token, 'PATCH', `/tournaments/${t.id}/stages/${t.stageIds[0]}`, { name: 'Renamed' });
  const move = await admin(token, 'PATCH', `/tournaments/${t.id}/stages/${t.stageIds[0]}`, { position: 0 });
  const del = await admin(token, 'DELETE', `/tournaments/${t.id}/stages/${t.stageIds[0]}`);
  for (const res of [add, patch, move, del]) {
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body.code).toBe('tournament_stages_locked');
    expect(res.body.message).toBe('Stages can only be changed while the tournament is a draft');
  }
  expect(await stageNames(t.id)).toEqual(['League']);
  // An unknown stage in a draft is a 404.
  const d = await createTournament({});
  const missing = await admin(token, 'PATCH', `/tournaments/${d.id}/stages/${t.stageIds[0]}`, { name: 'x' });
  expect(missing.status).toBe(404);
  expect(missing.body.code).toBe('tournament_stage_not_found');
  const empty = await admin(token, 'PATCH', `/tournaments/${d.id}/stages/${d.stageIds[0]}`, {});
  expect(empty.status).toBe(400);
  expect(empty.body.code).toBe('tournament_nothing_to_update');
});

// ===========================================================================
// Editing the tournament itself (the API; the page edits the start date only)
// ===========================================================================
test('A42: PATCH rules: name, region, area label and a later start edit while draft or open; country locks; running locks date, age and zone; finished and cancelled lock everything', async ({ browser }) => {
  const token = await superToken();
  const t = await createTournament({ areaLabel: 'Area' });
  const patch = (id: string, body: Record<string, unknown>) => admin(token, 'PATCH', `/tournaments/${id}`, body);
  const none = await patch(t.id, {});
  expect(none.status).toBe(400);
  expect(none.body.code).toBe('tournament_nothing_to_update');

  const ok = await patch(t.id, { name: `${t.name} II`, regionName: 'Ogun State', areaLabel: 'Division', maxAgeYears: 28, timezone: 'Africa/Accra', country: 'GH' });
  expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  expect(ok.body).toMatchObject({ name: `${t.name} II`, regionName: 'Ogun State', areaLabel: 'Division', maxAgeYears: 28, timezone: 'Africa/Accra', country: 'GH' });
  expect((await logRow('tournament.updated', t.id))?.notes).toMatch(/^fields=/);
  // The page speaks the new word at once.
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  await expect(areasSec(page).getByRole('heading', { name: 'Teams by division' })).toBeVisible();
  await expect(page.locator('dl.tn-facts dd')).toHaveText(['Ogun State, Ghana', 'Africa/Accra', 'Division', '28']);
  await expect(btn(page, 'Add division')).toBeDisabled();
  await page.context().close();

  // A region can be cleared with an empty string.
  const cleared = await patch(t.id, { regionName: '' });
  expect(cleared.status).toBe(200);
  expect(cleared.body.regionName).toBeNull();
  // Bad values.
  expect((await patch(t.id, { maxAgeYears: 4 })).status).toBe(400);
  expect((await patch(t.id, { maxAgeYears: 31 })).status).toBe(400);
  expect((await patch(t.id, { name: '' })).status).toBe(400);
  const badZone = await patch(t.id, { timezone: 'Nowhere/Land' });
  expect(badZone.status).toBe(400);
  expect(badZone.body.code).toBe('tournament_timezone_invalid');
  const badCountry = await patch(t.id, { country: 'ZZ' });
  expect(badCountry.status).toBe(400);
  expect(badCountry.body.code).toBe('tournament_country_invalid');
  const past = await patch(t.id, { startDate: shiftDay(todayIn('Africa/Accra'), -1) });
  expect(past.status).toBe(400);
  expect(past.body.code).toBe('tournament_start_date_not_future');
  // The same start date again is not a change and is not asked to be in the future.
  const same = await patch(t.id, { startDate: t.detail.startDate });
  expect(same.status).toBe(200);

  // Open with an entry: the country locks.
  await tournamentAction(t.id, 'open');
  await teamInTournament(t, { approve: false });
  const locked = await patch(t.id, { country: 'NG' });
  expect(locked.status).toBe(409);
  expect(locked.body.code).toBe('tournament_country_locked');
  expect(locked.body.message).toBe('The country can only change while the tournament is a draft with no entries');
  expect((await patch(t.id, { country: 'gh' })).status, 'the same country, in any case, is not a change').toBe(200);
  expect((await patch(t.id, { name: 'Renamed while open' })).status).toBe(200);

  // Running: date, age and zone are locked, the name is not.
  await tournamentAction(t.id, 'start');
  for (const body of [{ startDate: dayFromNow(90) }, { maxAgeYears: 20 }, { timezone: 'Africa/Lagos' }]) {
    const res = await patch(t.id, body);
    expect(res.status, JSON.stringify(body)).toBe(409);
    expect(res.body.code).toBe('tournament_locked');
    expect(res.body.message).toBe('The start date, age limit and timezone can only change before the tournament is running');
  }
  expect((await patch(t.id, { name: 'Renamed while running' })).status).toBe(200);
  expect((await tournamentRow(t.id)).name).toBe('Renamed while running');

  // Finished and cancelled: nothing at all.
  await tournamentAction(t.id, 'finish');
  const fin = await patch(t.id, { name: 'Too late' });
  expect(fin.status).toBe(409);
  expect(fin.body.code).toBe('tournament_not_editable');
  expect(fin.body.message).toBe('A finished or cancelled tournament can’t be changed');
  expect((await tournamentRow(t.id)).name).toBe('Renamed while running');
  const c = await createTournament({});
  await tournamentAction(c.id, 'cancel');
  expect((await patch(c.id, { name: 'Too late' })).status).toBe(409);
  expect((await patch('00000000-0000-4000-8000-000000000000', { name: 'x' })).status).toBe(404);
});

test('A43: the age limit cannot be lowered past a player who is registered (409 tournament_age_limit_locked); the same, a higher, or a lowered limit that still fits is accepted', async () => {
  const token = await superToken();
  const t = await createTournament({ open: true, maxAgeYears: 30 });
  const patch = (body: Record<string, unknown>) => admin(token, 'PATCH', `/tournaments/${t.id}`, body);
  // With nobody registered any limit may be set.
  expect((await patch({ maxAgeYears: 18 })).status).toBe(200);
  expect((await patch({ maxAgeYears: 30 })).status).toBe(200);
  const te = await teamInTournament(t);
  const adult = await playerOnEntry(te, { age: 25 });
  void adult;
  const before = await logCount('tournament.updated', t.id);
  const refused = await patch({ maxAgeYears: 20 });
  expect(refused.status, JSON.stringify(refused.body)).toBe(409);
  expect(refused.body.code).toBe('tournament_age_limit_locked');
  expect(refused.body.message).toBe('The age limit can’t be lowered because players have already registered who it would leave out.');
  // The answer names nobody and gives no count.
  expect(JSON.stringify(refused.body)).not.toMatch(/userId|username/i);
  expect((await tournamentRow(t.id)).maxAgeYears).toBe(30);
  expect(await logCount('tournament.updated', t.id)).toBe(before);
  // The same, a higher one (cannot exceed 30, so lower first to something that fits), and one that still fits.
  expect((await patch({ maxAgeYears: 30 })).status).toBe(200);
  expect((await patch({ maxAgeYears: 26 })).status).toBe(200);
  expect((await tournamentRow(t.id)).maxAgeYears).toBe(26);
  expect((await patch({ maxAgeYears: 29 })).status).toBe(200);
  // Lowering again, below the registered player's age on the start date, is refused again and nothing changes.
  const refusedAgain = await patch({ maxAgeYears: 24 });
  expect(refusedAgain.status).toBe(409);
  expect(refusedAgain.body.code).toBe('tournament_age_limit_locked');
  expect((await tournamentRow(t.id)).maxAgeYears).toBe(29);
});

// ===========================================================================
// Show player names (superadmin and admin)
// ===========================================================================
test('A44: Show player names switch: off by default, Cancel and Escape change nothing, confirming turns it on, turning off asks nothing; focus returns to the switch', async ({ browser }) => {
  const t = await createTournament({ open: true });
  const token = await superToken();
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  const panel = page.locator('section[aria-labelledby="tn-names-title"]');
  const sw = panel.getByRole('switch', { name: 'Show player names' });
  await expect(panel.getByRole('heading', { name: 'Show player names' })).toBeVisible();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(panel.getByText('Off. The public pages show teams only. Cleared players are not listed anywhere.')).toBeVisible();
  await expect(panel.getByText('Only a super admin or an admin can change this. Usernames only: no avatar, age or any other detail is shown.')).toBeVisible();

  const dlg = page.getByRole('dialog', { name: 'Show player names publicly?' });
  await sw.focus();
  await page.keyboard.press('Enter');
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText('Anyone can then see the usernames of cleared players on each team of this tournament. No avatars, ages or other details are shown. You can turn it off again at any time.')).toBeVisible();
  await expect(dlg.getByRole('button', { name: 'Show player names' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(sw).toBeFocused();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  expect((await tournamentRow(t.id)).showPlayerNames).toBe(false);
  await page.keyboard.press('Enter');
  await expect(dlg).toBeVisible();
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  await expect(dlg).toHaveCount(0);
  await expect(sw).toBeFocused();
  expect((await tournamentRow(t.id)).showPlayerNames).toBe(false);
  expect(await logCount('tournament.player_names_set', t.id)).toBe(0);

  await sw.click();
  await dlg.getByRole('button', { name: 'Show player names' }).click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(panel.getByText('On. The public team page can show each team’s cleared players by username.')).toBeVisible();
  expect((await tournamentRow(t.id)).showPlayerNames).toBe(true);
  expect((await logRow('tournament.player_names_set', t.id))?.notes).toBe('enabled=true');
  expect((await admin(token, 'GET', `/tournaments/${t.id}`)).body.showPlayerNames).toBe(true);

  // Off: no question.
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(dlg).toHaveCount(0);
  expect((await tournamentRow(t.id)).showPlayerNames).toBe(false);
  expect(await logCount('tournament.player_names_set', t.id)).toBe(2);
  expect((await logRow('tournament.player_names_set', t.id))?.notes).toBe('enabled=false');
  await page.context().close();
});

test('A45: Show player names on a cancelled tournament: ON is refused (409 tournament_cancelled, nothing written), OFF still works; draft, open, running and finished accept ON', async ({ browser }) => {
  const token = await superToken();
  const t = await createTournament({ open: true });
  expect((await setPlayerNames(t.id, true)).status).toBe(200);
  await tournamentAction(t.id, 'cancel');
  const page = await adminPage(browser);
  await openDetail(page, t.id);
  const panel = page.locator('section[aria-labelledby="tn-names-title"]');
  const sw = panel.getByRole('switch', { name: 'Show player names' });
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.click(); // OFF: allowed on a cancelled tournament
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  expect((await tournamentRow(t.id)).showPlayerNames).toBe(false);
  const rows = await logCount('tournament.player_names_set', t.id);
  await sw.click();
  await page.getByRole('dialog', { name: 'Show player names publicly?' }).getByRole('button', { name: 'Show player names' }).click();
  await expect(panel.getByRole('alert')).toHaveText('Player names can’t be switched on for a cancelled tournament.');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  expect((await tournamentRow(t.id)).showPlayerNames).toBe(false);
  expect(await logCount('tournament.player_names_set', t.id)).toBe(rows);
  const api = await setPlayerNames(t.id, true);
  expect(api.status).toBe(409);
  expect(api.body.code).toBe('tournament_cancelled');
  expect((await setPlayerNames(t.id, false)).status).toBe(200);
  await page.context().close();

  const draft = await createTournament({});
  const running = await createTournament({ start: true });
  const finished = await createTournament({ start: true });
  await tournamentAction(finished.id, 'finish');
  for (const x of [draft, running, finished]) {
    expect((await setPlayerNames(x.id, true)).status).toBe(200);
    expect((await tournamentRow(x.id)).showPlayerNames).toBe(true);
  }
  // Not a boolean, and an unknown tournament.
  const bad = await admin(token, 'POST', `/tournaments/${draft.id}/player-names`, { enabled: 'yes' });
  expect(bad.status).toBe(400);
  expect((await setPlayerNames('00000000-0000-4000-8000-000000000000', true)).status).toBe(404);
});

test('A46: who may switch player names: only a superadmin and an admin see the panel and pass the API (editor, moderator, coordinator, signed out are refused)', async ({ browser }) => {
  const t = await createTournament({ open: true });
  const roles: StaffRole[] = ['superadmin', 'admin', 'editor', 'moderator', 'tournament_coordinator'];
  for (const role of roles) {
    const who = role === 'superadmin' ? null : await staff(role);
    const token = who ? who.token : await superToken();
    const page = who ? await adminPageAs(browser, who.token) : await adminPage(browser);
    await openDetail(page, t.id);
    const mayChange = role === 'superadmin' || role === 'admin';
    await expect(page.getByRole('switch'), role).toHaveCount(mayChange ? 1 : 0);
    await expect(page.getByRole('heading', { name: 'Show player names' }), role).toHaveCount(mayChange ? 1 : 0);
    await page.context().close();
    const res = await admin(token, 'POST', `/tournaments/${t.id}/player-names`, { enabled: true });
    expect(res.status, `${role}: ${JSON.stringify(res.body)}`).toBe(mayChange ? 200 : 403);
    if (!mayChange) expect((await tournamentRow(t.id)).showPlayerNames).toBe(false);
    if (mayChange) await setPlayerNames(t.id, false);
  }
  expect((await admin('', 'POST', `/tournaments/${t.id}/player-names`, { enabled: true })).status).toBe(401);
  expect((await tournamentRow(t.id)).showPlayerNames).toBe(false);
});

// ===========================================================================
// Who sees what on the page, and what the API refuses
// ===========================================================================
type Expect = { open: boolean; cancel: boolean; startDateInput: boolean; stageControls: boolean; areaControls: boolean; start: boolean; close: boolean };
const BY_ROLE: Record<StaffRole, Expect> = {
  superadmin: { open: true, cancel: true, startDateInput: true, stageControls: true, areaControls: true, start: true, close: true },
  admin: { open: true, cancel: true, startDateInput: true, stageControls: true, areaControls: true, start: true, close: true },
  // The API names the editor for every manager route EXCEPT cancel (admin and superadmin only, founder decision 2026-12-07,
  // services/api admin-tournaments README "an editor can open, start and close registration but not cancel"). The page must not
  // draw a control the API will refuse ("hidden controls are not drawn, not disabled").
  editor: { open: true, cancel: false, startDateInput: true, stageControls: true, areaControls: true, start: true, close: true },
  moderator: { open: false, cancel: false, startDateInput: false, stageControls: false, areaControls: false, start: false, close: false },
  tournament_coordinator: { open: false, cancel: false, startDateInput: false, stageControls: false, areaControls: false, start: false, close: false },
};
for (const role of Object.keys(BY_ROLE) as Array<keyof typeof BY_ROLE>) {
  test(`A47-${role}: a draft and an open tournament as the ${role}: which buttons and controls are drawn`, async ({ browser }) => {
    const want = BY_ROLE[role];
    const draft = await createTournament({});
    const open = await createTournament({ open: true });
    const who = role === 'superadmin' ? null : await staff(role);
    const page = who ? await adminPageAs(browser, who.token) : await adminPage(browser);
    await openDetail(page, draft.id);
    await expect(btn(page, 'Open')).toHaveCount(want.open ? 1 : 0);
    await expect(btn(page, 'Cancel tournament'), 'Cancel tournament on a draft').toHaveCount(want.cancel ? 1 : 0);
    await expect(startSec(page).locator('input[type="date"]')).toHaveCount(want.startDateInput ? 1 : 0);
    await expect(stagesSec(page).getByLabel('Name of stage 1')).toHaveCount(want.stageControls ? 1 : 0);
    await expect(stagesSec(page).getByRole('button', { name: 'Add stage' })).toHaveCount(want.stageControls ? 1 : 0);
    await expect(areasSec(page).getByPlaceholder('Area name')).toHaveCount(want.areaControls ? 1 : 0);
    if (want.areaControls) await expect(btn(page, `Rename ${draft.areaNames[0]}`)).toBeVisible();
    else await expect(areasSec(page).getByRole('button')).toHaveCount(0);
    // The read-only roles still see everything about the tournament.
    await expect(page.locator('dl.tn-facts dd')).toHaveText(['Lagos State, Nigeria', 'Africa/Lagos', 'Area', '30']);
    await expect(areaRow(page, draft.areaNames[0])).toBeVisible();
    if (want.stageControls) await expect(stagesSec(page).getByLabel('Name of stage 1')).toHaveValue('League');
    else await expect(stagesSec(page).getByText('League')).toBeVisible();
    // Only a role that can act sees the explanations and the "not available yet" callout.
    await expect(areasSec(page).getByText('Add, rename, reorder or delete areas', { exact: false })).toHaveCount(want.areaControls ? 1 : 0);
    await expect(stagesSec(page).getByText('Stages can be changed while the tournament is a draft.', { exact: false })).toHaveCount(want.stageControls ? 1 : 0);

    await openDetail(page, open.id);
    await expect(btn(page, 'Close registration')).toHaveCount(want.close ? 1 : 0);
    await expect(headActions(page).getByRole('button', { name: 'Start tournament', exact: true })).toHaveCount(want.start ? 1 : 0);
    await expect(btn(page, 'Cancel tournament'), 'Cancel tournament on an open tournament').toHaveCount(want.cancel ? 1 : 0);
    await page.context().close();
  });
}

test('A48: the API refuses every write to a moderator and to a coordinator (403) and changes nothing; an editor is refused cancel, finish and player names; an admin may cancel', async () => {
  const t = await createTournament({ areas: [qn('One'), qn('Two')] });
  const mod = await staff('moderator');
  const coord = await staff('tournament_coordinator');
  const editor = await staff('editor');
  const adm = await staff('admin');
  const before = JSON.stringify(await apiDetail(t.id));
  const calls: Array<[string, string, unknown?]> = [
    ['POST', '/tournaments', { name: qn('Nope'), country: 'NG', timezone: 'Africa/Lagos', maxAgeYears: 17 }],
    ['PATCH', `/tournaments/${t.id}`, { name: 'Nope' }],
    ['POST', `/tournaments/${t.id}/areas`, { names: ['Nope'] }],
    ['PATCH', `/tournaments/${t.id}/areas/${t.areaIds[0]}`, { name: 'Nope' }],
    ['DELETE', `/tournaments/${t.id}/areas/${t.areaIds[1]}`],
    ['POST', `/tournaments/${t.id}/stages`, { name: 'Nope', scope: 'overall', format: 'knockout' }],
    ['PATCH', `/tournaments/${t.id}/stages/${t.stageIds[0]}`, { name: 'Nope' }],
    ['DELETE', `/tournaments/${t.id}/stages/${t.stageIds[0]}`],
    ['POST', `/tournaments/${t.id}/open`],
    ['POST', `/tournaments/${t.id}/start`],
    ['POST', `/tournaments/${t.id}/close-registration`],
    ['POST', `/tournaments/${t.id}/reopen-registration`],
    ['POST', `/tournaments/${t.id}/cancel`],
    ['POST', `/tournaments/${t.id}/finish`, {}],
    ['GET', `/tournaments/${t.id}/finish-check`],
    ['POST', `/tournaments/${t.id}/player-names`, { enabled: true }],
  ];
  for (const who of [mod, coord]) {
    for (const [method, path, body] of calls) {
      const res = await admin(who.token, method, path, body);
      expect(res.status, `${who.role} ${method} ${path}: ${JSON.stringify(res.body)}`).toBe(403);
    }
  }
  expect(JSON.stringify(await apiDetail(t.id))).toBe(before);
  expect(await logCount('tournament.created', t.id)).toBe(1);
  expect(await logCount('tournament.updated', t.id)).toBe(0);
  // An editor: the manager routes pass, cancel, finish and the player-names switch do not.
  for (const [method, path, body] of calls.filter(([, p]) => /\/(cancel|finish|finish-check|player-names)$/.test(p))) {
    const res = await admin(editor.token, method, path, body);
    expect(res.status, `editor ${method} ${path}`).toBe(403);
  }
  expect((await tournamentRow(t.id)).status).toBe('draft');
  expect((await admin(editor.token, 'PATCH', `/tournaments/${t.id}`, { name: `${t.name} edited` })).status).toBe(200);
  // An admin passes the superadmin gates: it may cancel.
  const res = await admin(adm.token, 'POST', `/tournaments/${t.id}/cancel`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  expect((await logRow('tournament.cancelled', t.id))?.adminId).toBe(adm.id);
});

// ===========================================================================
// Nothing hard-coded: a different tournament shows exactly its own data
// ===========================================================================
test('A49: two different tournaments (3 counties, label County, age 14, Kenya; 20 regions, label Region, age 17, Ireland, no region name) each show exactly their own data on the list and the detail page', async ({ browser }) => {
  test.setTimeout(120_000);
  const first = await createTournament({
    name: qn('Q2 Kenya'),
    country: 'KE',
    regionName: 'Coast Region',
    timezone: 'Africa/Nairobi',
    areaLabel: 'County',
    maxAgeYears: 14,
    areas: ['Mombasa', 'Kilifi', 'Lamu'],
    stages: [
      { name: 'Pools', scope: 'per_area', format: 'round_robin' },
      { name: 'Playoffs', scope: 'overall', format: 'knockout' },
    ],
  });
  const second = await createTournament({
    name: qn('Q2 Ireland'),
    country: 'IE',
    regionName: null,
    timezone: 'Europe/Dublin',
    areaLabel: 'Region',
    maxAgeYears: 17,
    areas: Array.from({ length: 20 }, (_, i) => `Region ${i + 1} ${qn('R')}`),
    stages: [{ name: 'Cup', scope: 'overall', format: 'groups_knockout' }],
  });
  const page = await adminPage(browser);
  await page.goto('/tournaments');
  await expect(page.getByRole('row').filter({ hasText: first.name }).getByRole('cell')).toHaveText([first.name, 'Kenya', 'Coast Region', 'Draft', fmtDay(first.detail.startDate), '3', '0', 'View ›']);
  await expect(page.getByRole('row').filter({ hasText: second.name }).getByRole('cell')).toHaveText([second.name, 'Ireland', '—', 'Draft', fmtDay(second.detail.startDate), '20', '0', 'View ›']);

  await page.getByRole('link', { name: `View ${first.name}` }).click();
  await expect(page.getByRole('heading', { name: first.name, level: 2 })).toBeVisible();
  await expect(page.locator('dl.tn-facts dd')).toHaveText(['Coast Region, Kenya', 'Africa/Nairobi', 'County', '14']);
  await expect(areasSec(page).getByRole('heading', { name: 'Teams by county' })).toBeVisible();
  await expect(areasSec(page).getByRole('columnheader').first()).toHaveText('County');
  await expect(areasSec(page).getByPlaceholder('County name')).toBeVisible();
  await expect(btn(page, 'Add county')).toBeVisible();
  await expect(areasSec(page).locator('.ct-table__row:not(.ct-table__row--head)')).toHaveCount(3);
  await expect(areasSec(page).getByText('3 of 200 added')).toBeVisible();
  await expect(stagesSec(page).getByLabel('Name of stage 1')).toHaveValue('Pools');
  await expect(stagesSec(page).getByRole('group', { name: 'Scope of stage 1' }).getByRole('button')).toHaveText(['Per county', 'Overall']);
  await expect(stagesSec(page).getByLabel('Name of stage 2')).toHaveValue('Playoffs');
  await expect(stagesSec(page).getByLabel('Format of stage 2')).toHaveValue('knockout');
  await expect(page.getByText('Region 1')).toHaveCount(0);

  await page.goto('/tournaments');
  await page.getByRole('link', { name: `View ${second.name}` }).click();
  await expect(page.getByRole('heading', { name: second.name, level: 2 })).toBeVisible();
  await expect(page.locator('dl.tn-facts dd')).toHaveText(['Ireland', 'Europe/Dublin', 'Region', '17']);
  await expect(areasSec(page).getByRole('heading', { name: 'Teams by region' })).toBeVisible();
  await expect(areasSec(page).getByPlaceholder('Region name')).toBeVisible();
  await expect(areasSec(page).locator('.ct-table__row:not(.ct-table__row--head)')).toHaveCount(20);
  await expect(areasSec(page).getByText('20 of 200 added')).toBeVisible();
  await expect(stagesSec(page).getByLabel('Name of stage 1')).toHaveValue('Cup');
  await expect(stagesSec(page).getByLabel('Name of stage 2')).toHaveCount(0);
  await expect(stagesSec(page).getByRole('group', { name: 'Scope of stage 1' }).getByRole('button')).toHaveText(['Per region', 'Overall']);
  await expect(page.getByText('Mombasa')).toHaveCount(0);
  await expect(page.getByText('Pools')).toHaveCount(0);
  // The first tournament was not touched.
  expect(await areaNames(first.id)).toEqual(['Mombasa', 'Kilifi', 'Lamu']);
  await page.context().close();
});

// ===========================================================================
// Narrow screens
// ===========================================================================
test('A50: detail at 1280 and 390 (draft with 20 areas): no sideways scroll, area rows are cards on a phone with 44px controls, dialogs fit', async ({ browser }) => {
  const t = await createTournament({ areas: Array.from({ length: 20 }, (_, i) => `Narrow place number ${i + 1} with a long enough name to wrap on a phone`), stages: [{ name: 'A stage whose name is long enough to wrap on a phone screen', scope: 'per_area', format: 'round_robin' }] });
  const page = await adminPage(browser);
  await openDetail(page, t.id, 1280);
  await expectNoSidewaysScroll(page);
  await expect(areasSec(page).getByRole('columnheader')).toHaveCount(3);

  await openDetail(page, t.id, 390);
  await expectNoSidewaysScroll(page);
  await expect(areasSec(page).getByRole('columnheader')).toHaveCount(0);
  // The row controls are 44 px on a phone.
  expect(await smallestTapHeight(page, '.tn-areas .tn-row-controls .tn-icon-btn')).toBeGreaterThanOrEqual(44);
  expect(await smallestTapHeight(page, '.tn-areas .tn-row-controls .ct-btn')).toBeGreaterThanOrEqual(44);
  expect(await smallestTapHeight(page, '.tn-areas .ct-table__row a.ct-link')).toBeGreaterThanOrEqual(44);
  const widthOk = await page.evaluate(() => Array.from(document.querySelectorAll('.tn-areas .tn-row-controls .tn-icon-btn')).every((b) => (b as HTMLElement).getBoundingClientRect().width >= 44));
  expect(widthOk).toBe(true);
  // Rename mode on a phone: the input is 44 px high.
  await btn(page, `Rename ${t.areaNames[0]}`).click();
  expect(await smallestTapHeight(page, '.tn-areas .tn-rename-input')).toBeGreaterThanOrEqual(44);
  await expectNoSidewaysScroll(page);
  await page.keyboard.press('Escape');

  // Dialogs sit inside the phone.
  await btn(page, 'Paste many').click();
  let dlg = page.getByRole('dialog', { name: 'Paste area names' });
  let box = await dlg.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 390, 'paste dialog fits').toBe(true);
  await page.keyboard.press('Escape');
  await tournamentAction(t.id, 'open');
  await openDetail(page, t.id, 390);
  await expectNoSidewaysScroll(page);
  await headActions(page).getByRole('button', { name: 'Start tournament', exact: true }).click();
  dlg = page.getByRole('dialog', { name: 'Start this tournament?' });
  box = await dlg.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 390, 'start dialog fits').toBe(true);
  await expectNoSidewaysScroll(page);
  await page.keyboard.press('Escape');
  await btn(page, 'Cancel tournament').click();
  dlg = page.getByRole('dialog', { name: 'Cancel this tournament?' });
  box = await dlg.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 390, 'cancel dialog fits').toBe(true);
  await page.keyboard.press('Escape');
  await page.context().close();
});

test('A51: detail at 390 in every other state (open, running, cancelled): no sideways scroll, nothing cut off', async ({ browser }) => {
  const open = await createTournament({ open: true });
  const running = await createTournament({ start: true });
  const cancelled = await createTournament({ open: true });
  await tournamentAction(cancelled.id, 'cancel');
  const page = await adminPage(browser);
  for (const t of [open, running, cancelled]) {
    await openDetail(page, t.id, 390);
    await expect(areasSec(page)).toBeVisible();
    await expectNoSidewaysScroll(page);
    // Every heading and the status are inside the viewport width.
    const inside = await page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      return Array.from(document.querySelectorAll('.tn-head, .ct-card')).every((el) => el.getBoundingClientRect().right <= w + 1);
    });
    expect(inside).toBe(true);
  }
  await page.context().close();
});
