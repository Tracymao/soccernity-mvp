import { test, expect, type Page } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db } from '../support/helpers';
import { createContestCycle, scheduleFor } from '../support/contest-clock';
import { DESKTOP, MOBILE, failRequests, monthKeyOf, monthKeyPlus, serverNow, settled, sidewaysOverflow, superToken } from '../support/q6-admin';

// Q6 part c: /contest/cycles/:id/edit. What an admin may change before the contest starts and after it has started, and what
// the server refuses. Code: apps/admin/src/pages/contest/ContestFormPage.tsx, services/api/src/modules/contest/contest-editability.util.ts
// (docs/contest-spec.md section 4a, Decision Log #399 E4 and #402). The flags the API sends are checked against the
// calendar (the spec's own rules) and the screen is checked against the flags.

test.describe.configure({ mode: 'serial' });
test.use({ viewport: DESKTOP });

const LOCKED_NOTE = 'This contest has started. Some fields are locked and cannot be changed now; they are shown but disabled.';
const LOCKED_409 = 'Some of these fields can no longer be edited.';

let token: string;
let now: Date;
let futureMonth: string;
let currentMonth: string;
let pastMonth: string;
let futureId: string;
let currentId: string;
let pastId: string;

const SETTINGS = { weekly: [10, 6, 3], monthly: [20, 12, 6] };
function createBody(month: string, title: string) {
  return {
    month,
    title,
    description: 'Show us a skill.',
    weeks: [1, 2, 3].map((n) => ({ weekNumber: n, task: `Week ${n}: show a trick`, viewWatchLimitSeconds: 10 * n })),
    finalTask: 'The final: your best goal.',
    minimumTally: 5,
    placementPoints: SETTINGS,
    followersExcludedWeek4: false,
    exposureTolerancePercent: 10,
    exposureViewerDailyCap: 3,
  };
}

test.beforeAll(async () => {
  token = await superToken();
  now = await serverNow(token);
  futureMonth = monthKeyPlus(now, 6);
  currentMonth = monthKeyOf(now);
  pastMonth = monthKeyPlus(now, -3);
  await db().contestCycle.deleteMany({ where: { monthKey: { in: [futureMonth, currentMonth, pastMonth] } } });
  const made = await api('POST', '/admin/contest/cycles', { token, body: createBody(futureMonth, `Q6 Future ${futureMonth}`) });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  futureId = made.body.cycle.id;
  currentId = (await createContestCycle(db(), currentMonth, 'draft')).id;
  pastId = (await createContestCycle(db(), pastMonth, 'draft')).id;
});

test.afterAll(async () => {
  await db().contestCycle.deleteMany({ where: { monthKey: { in: [futureMonth, currentMonth, pastMonth] } } });
});

async function open(browser: import('@playwright/test').Browser, id: string, size = DESKTOP, adminToken?: string): Promise<Page> {
  const page = await adminPageAs(browser, adminToken ?? token);
  await page.setViewportSize(size);
  await page.goto(`/contest/cycles/${id}/edit`);
  await settled(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Edit a Contest' }).first()).toBeVisible();
  await expect(page.getByLabel('Contest title (required)')).toBeVisible();
  return page;
}

const field = {
  title: (p: Page) => p.getByLabel('Contest title (required)'),
  month: (p: Page) => p.getByLabel('Contest month'),
  description: (p: Page) => p.getByLabel('Contest description'),
  tally: (p: Page) => p.getByLabel('Minimum tally (required)'),
  points: (p: Page, kind: 'Weekly' | 'Monthly', place: '1st' | '2nd' | '3rd') => p.getByLabel(`${kind} placement points, ${place}`),
  task: (p: Page, n: number) => p.getByLabel(`Weekly task (week ${n})`),
  limit: (p: Page, n: number) => p.getByLabel(`View-qualifying watch limit, week ${n} (required)`),
  finalTask: (p: Page) => p.getByLabel('Final task'),
  followers: (p: Page) => p.getByLabel(/Followers-excluded counting/),
  tolerance: (p: Page) => p.getByLabel('Exposure tolerance (%)'),
  cap: (p: Page) => p.getByLabel('Views per viewer per day'),
  save: (p: Page) => p.getByRole('button', { name: 'Save changes' }),
};

/** What the spec says is editable at `at` for a contest whose four weeks all run (docs/contest-spec.md 4a). */
function expectedFlags(month: string, at: Date) {
  const s = scheduleFor(month);
  const t = at.getTime();
  const over = t >= s.final.monthEndAt.getTime();
  const beforeLaunch = t < s.weeks[0].opensAt.getTime();
  const week4Started = t >= s.final.opensAt.getTime();
  const started = (n: number) => t >= s.weeks[n - 1].opensAt.getTime();
  return {
    beforeLaunch,
    over,
    title: beforeLaunch,
    description: !over,
    tally: beforeLaunch,
    points: beforeLaunch,
    task: (n: number) => !over && !started(n),
    limit: (n: number) => !over && !started(n),
    finalTask: !over && !week4Started,
    week4: !over && !week4Started,
  };
}

async function expectScreenMatches(page: Page, month: string, at: Date) {
  const f = expectedFlags(month, at);
  const en = async (l: ReturnType<typeof field.title>, want: boolean, what: string) => {
    if (want) await expect(l, `${what} should be editable`).toBeEnabled();
    else await expect(l, `${what} should be locked`).toBeDisabled();
  };
  await en(field.title(page), f.title, 'title');
  await expect(field.month(page)).toBeDisabled();
  await en(field.description(page), f.description, 'description');
  await en(field.tally(page), f.tally, 'minimum tally');
  for (const kind of ['Weekly', 'Monthly'] as const) for (const place of ['1st', '2nd', '3rd'] as const) await en(field.points(page, kind, place), f.points, `${kind} points ${place}`);
  for (const n of [1, 2, 3]) {
    await en(field.task(page, n), f.task(n), `week ${n} task`);
    await en(field.limit(page, n), f.limit(n), `week ${n} watch limit`);
  }
  await en(field.finalTask(page), f.finalTask, 'final task');
  await en(field.followers(page), f.week4, 'followers switch');
  await en(field.tolerance(page), f.week4, 'tolerance');
  await en(field.cap(page), f.week4, 'cap');
  if (f.beforeLaunch) await expect(page.getByTestId('ct-locked-note')).toHaveCount(0);
  else await expect(page.getByTestId('ct-locked-note')).toHaveText(LOCKED_NOTE);
}

test('the API sends the editability flags the contest spec describes, for a month ahead, this month and a month that is over', async () => {
  for (const [id, month] of [[futureId, futureMonth], [currentId, currentMonth], [pastId, pastMonth]] as const) {
    const res = await api('GET', `/admin/contest/cycles/${id}`, { token });
    expect(res.status).toBe(200);
    const e = res.body.editable;
    const f = expectedFlags(month, await serverNow(token));
    expect({ month, beforeLaunch: e.beforeLaunch, title: e.title, description: e.description, minimumTally: e.minimumTally, placementPoints: e.placementPoints }).toEqual({
      month,
      beforeLaunch: f.beforeLaunch,
      title: f.title,
      description: f.description,
      minimumTally: f.tally,
      placementPoints: f.points,
    });
    expect([1, 2, 3, 4].map((n) => e.taskByWeek[n])).toEqual([f.task(1), f.task(2), f.task(3), f.finalTask]);
    expect([1, 2, 3].map((n) => e.watchLimitByWeek[n])).toEqual([f.limit(1), f.limit(2), f.limit(3)]);
    expect([e.followersExcludedWeek4, e.exposureTolerancePercent, e.exposureViewerDailyCap]).toEqual([f.week4, f.week4, f.week4]);
  }
});

test('before launch: every field but the month is editable, no locked note; a change saves, shows "Saved." and survives a reload', async ({ browser }) => {
  const page = await open(browser, futureId);
  await expectScreenMatches(page, futureMonth, await serverNow(token));
  await expect(field.title(page)).toHaveValue(`Q6 Future ${futureMonth}`);
  await expect(field.tally(page)).toHaveValue('5');
  await expect(field.points(page, 'Weekly', '1st')).toHaveValue('10');
  await expect(field.points(page, 'Monthly', '3rd')).toHaveValue('6');
  await expect(field.limit(page, 2)).toHaveValue('20');

  await field.title(page).fill(`Q6 Future renamed ${futureMonth}`);
  await field.tally(page).fill('8');
  await field.points(page, 'Weekly', '1st').fill('12');
  await field.limit(page, 3).fill('45');
  await field.task(page, 1).fill('Week 1: juggle ten times');
  await field.tolerance(page).fill('15');
  await field.followers(page).check();
  await field.save(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();

  const row = await db().contestCycle.findUnique({ where: { id: futureId }, include: { rounds: true } });
  expect(row.title).toBe(`Q6 Future renamed ${futureMonth}`);
  expect(row.minimumTally).toBe(8);
  expect(row.rounds.find((r: { weekNumber: number }) => r.weekNumber === 3).viewWatchLimitSeconds).toBe(45);
  expect(row.rounds.find((r: { weekNumber: number }) => r.weekNumber === 1).task).toBe('Week 1: juggle ten times');

  await page.reload();
  await settled(page);
  await expect(field.title(page)).toHaveValue(`Q6 Future renamed ${futureMonth}`);
  await expect(field.points(page, 'Weekly', '1st')).toHaveValue('12');
  await expect(field.tolerance(page)).toHaveValue('15');
  await expect(field.followers(page)).toBeChecked();
  await page.context().close();
});

test('Cancel and "← Back to console" leave the contest as it was; saving with no change says Saved and sends nothing', async ({ browser }) => {
  const before = await db().contestCycle.findUnique({ where: { id: futureId } });
  const page = await open(browser, futureId);
  await field.title(page).fill('Typed but not saved');
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/contest$/);
  expect((await db().contestCycle.findUnique({ where: { id: futureId } })).title).toBe(before.title);

  await page.goto(`/contest/cycles/${futureId}/edit`);
  await settled(page);
  await field.title(page).fill('Typed again');
  await page.getByRole('link', { name: '← Back to console' }).click();
  await expect(page).toHaveURL(/\/contest$/);
  expect((await db().contestCycle.findUnique({ where: { id: futureId } })).title).toBe(before.title);

  await page.goto(`/contest/cycles/${futureId}/edit`);
  await settled(page);
  let patches = 0;
  page.on('request', (r) => {
    if (r.method() === 'PATCH' && r.url().includes('/admin/contest/cycles/')) patches += 1;
  });
  await field.save(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  expect(patches).toBe(0);
  await page.context().close();
});

test('a blank title is refused by the server, the message is shown and nothing changes', async ({ browser }) => {
  const before = await db().contestCycle.findUnique({ where: { id: futureId } });
  const page = await open(browser, futureId);
  await field.title(page).fill('');
  await field.save(page).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  expect((await db().contestCycle.findUnique({ where: { id: futureId } })).title).toBe(before.title);
  await page.context().close();
});

test('after the contest has started: title, minimum tally, points and started weeks are locked (shown, disabled) with the note; the rest follows the calendar', async ({ browser }) => {
  const at = await serverNow(token);
  const f = expectedFlags(currentMonth, at);
  test.skip(f.beforeLaunch || f.over, 'this month is not running on the server clock');
  const page = await open(browser, currentId);
  await expectScreenMatches(page, currentMonth, at);
  await expect(field.title(page)).toHaveValue(`QA Challenge ${currentMonth}`);

  // The description and every field the calendar still allows can be saved.
  await field.description(page).fill('A new description.');
  if (f.finalTask) await field.finalTask(page).fill('A new final task.');
  await field.save(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  const row = await db().contestCycle.findUnique({ where: { id: currentId }, include: { rounds: true } });
  expect(row.description).toBe('A new description.');
  if (f.finalTask) expect(row.rounds.find((r: { weekNumber: number }) => r.weekNumber === 4).task).toBe('A new final task.');
  await page.context().close();
});

test('the server refuses a locked field with the plain message and changes nothing, even when the form is bypassed', async () => {
  const at = await serverNow(token);
  const f = expectedFlags(currentMonth, at);
  test.skip(f.beforeLaunch || f.over, 'this month is not running on the server clock');
  const before = await db().contestCycle.findUnique({ where: { id: currentId }, include: { rounds: true } });
  const tries: Array<[string, unknown]> = [
    ['title', { title: 'Sneaky new title' }],
    ['minimumTally', { minimumTally: 99 }],
    ['placementPoints', { placementPoints: { weekly: [1, 1, 1], monthly: [1, 1, 1] } }],
    ['week 1 watch limit', { weeks: [{ weekNumber: 1, viewWatchLimitSeconds: 99 }] }],
    ['week 1 task', { weeks: [{ weekNumber: 1, task: 'Changed after it started' }] }],
  ];
  for (const [label, body] of tries) {
    const res = await api('PATCH', `/admin/contest/cycles/${currentId}`, { token, body });
    expect(res.status, `${label}: ${JSON.stringify(res.body)}`).toBe(409);
    expect(res.body.message, label).toBe(LOCKED_409);
    expect(res.body.code, label).toBe('contest_field_locked');
  }
  const after = await db().contestCycle.findUnique({ where: { id: currentId }, include: { rounds: true } });
  expect({ title: after.title, tally: after.minimumTally }).toEqual({ title: before.title, tally: before.minimumTally });
  expect(JSON.stringify(after.rounds.map((r: { weekNumber: number; task: string; viewWatchLimitSeconds: number | null }) => [r.weekNumber, r.task, r.viewWatchLimitSeconds]).sort())).toBe(
    JSON.stringify(before.rounds.map((r: { weekNumber: number; task: string; viewWatchLimitSeconds: number | null }) => [r.weekNumber, r.task, r.viewWatchLimitSeconds]).sort()),
  );
});

test('a locked field sent with its unchanged value is not a change (the form always sends only what changed)', async () => {
  const at = await serverNow(token);
  test.skip(expectedFlags(currentMonth, at).over, 'month is over');
  const row = await db().contestCycle.findUnique({ where: { id: currentId } });
  const res = await api('PATCH', `/admin/contest/cycles/${currentId}`, { token, body: { title: row.title } });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
});

test('a month that is over: every field is locked, the note shows, and even the description is refused', async ({ browser }) => {
  const page = await open(browser, pastId);
  await expectScreenMatches(page, pastMonth, await serverNow(token));
  await expect(page.getByTestId('ct-locked-note')).toHaveText(LOCKED_NOTE);
  const res = await api('PATCH', `/admin/contest/cycles/${pastId}`, { token, body: { description: 'Too late.' } });
  expect(res.status).toBe(409);
  expect(res.body.message).toBe(LOCKED_409);
  expect((await db().contestCycle.findUnique({ where: { id: pastId } })).description).not.toBe('Too late.');
  await page.context().close();
});

test('a contest id that does not exist shows a plain message, no form and the way back', async ({ browser }) => {
  const page = await adminPageAs(browser, token);
  await page.goto('/contest/cycles/00000000-0000-4000-8000-0000000000c3/edit');
  await settled(page);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Contest title (required)')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '← Back to console' })).toBeVisible();
  await page.context().close();
});

test('a server fault while loading shows the error with "Try again", and Try again opens the form', async ({ browser }) => {
  const page = await adminPageAs(browser, token);
  const fault = await failRequests(page, new RegExp(`/admin/contest/cycles/${futureId}$`), { times: 1, status: 500 });
  await page.goto(`/contest/cycles/${futureId}/edit`);
  await settled(page);
  await expect(page.getByRole('alert')).toBeVisible();
  expect(fault.failed()).toBe(1);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(field.title(page)).toBeVisible();
  await page.context().close();
});

test('a server fault when saving shows the message, keeps what was typed and Save changes works the second time', async ({ browser }) => {
  const page = await open(browser, futureId);
  const fault = await failRequests(page, new RegExp(`/admin/contest/cycles/${futureId}$`), { times: 1, method: 'PATCH', status: 500 });
  await field.description(page).fill('Saved on the second try.');
  await field.save(page).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  expect(fault.failed()).toBe(1);
  await expect(field.description(page)).toHaveValue('Saved on the second try.');
  await field.save(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  expect((await db().contestCycle.findUnique({ where: { id: futureId } })).description).toBe('Saved on the second try.');
  await page.context().close();
});

test('roles: an editor may edit; a tournament coordinator gets the no-access page and the API refuses them', async ({ browser }) => {
  const editor = await createQaAdmin('editor', 'Ed Contest');
  const coordinator = await createQaAdmin('tournament_coordinator', 'Co Contest');
  const page = await open(browser, futureId, DESKTOP, editor.token);
  await field.description(page).fill('Edited by an editor.');
  await field.save(page).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
  await page.context().close();

  const denied = await adminPageAs(browser, coordinator.token);
  await denied.goto(`/contest/cycles/${futureId}/edit`);
  await settled(denied);
  await expect(denied.getByTestId('no-access')).toBeVisible();
  const res = await api('PATCH', `/admin/contest/cycles/${futureId}`, { token: coordinator.token, body: { description: 'Nope.' } });
  expect(res.status).toBe(403);
  expect((await db().contestCycle.findUnique({ where: { id: futureId } })).description).toBe('Edited by an editor.');
  await denied.context().close();
});

test('at 390px the edit form fits the screen with nothing cut off', async ({ browser }) => {
  const page = await open(browser, futureId, MOBILE);
  expect(await sidewaysOverflow(page)).toBe(0);
  const box = await field.title(page).boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(MOBILE.width);
  await field.save(page).scrollIntoViewIfNeeded();
  await expect(field.save(page)).toBeVisible();
  await page.context().close();
});
