import { test, expect } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import { restartApi } from '../support/api-process';
import { type ContestMember } from '../support/contest-clock';
import { createMembers } from '../support/contest-journey';
import { db } from '../support/helpers';
import { at, london, memberGet, postCycle, roundRows, shot, weekBody } from '../support/late-start';

// CH-Q4 task 1. The creation windows of the late start (docs/contest-spec.md section 5a), through the admin API on
// the test clock, and twice through the real admin form.

const MONTH = '2027-02'; // wholly GMT
const OPENS = [1, 8, 15].map((d) => `2027-02-${String(d).padStart(2, '0')}T08:00:00.000Z`);

test.describe.configure({ mode: 'serial' });

let m: ContestMember[];

test.describe('CH-Q4 creation windows', () => {
  test.beforeAll(async () => {
    test.setTimeout(600_000);
    await db().contestCycle.deleteMany({});
    m = await createMembers(1);
  });
  test.afterAll(async () => {
    test.setTimeout(300_000);
    await db().contestCycle.deleteMany({});
    await restartApi({});
  });

  const cases: [string, string, number][] = [
    ['07:59 on day 1: an ordinary month', '2027-02-01T07:59', 1],
    ['08:00:00 on day 1: week 1 does not run', '2027-02-01T08:00', 2],
    ['day 3: week 1 does not run', '2027-02-03T12:00', 2],
    ['07:59:59 on day 8: still weeks 2 and 3', '2027-02-08T07:59:59', 2],
    ['08:00:00 on day 8: week 3 only', '2027-02-08T08:00', 3],
    ['day 12: week 3 only', '2027-02-12T12:00', 3],
    ['07:59:59 on day 15: still allowed', '2027-02-15T07:59:59', 3],
  ];

  for (const [name, wall, first] of cases) {
    test(name, async () => {
      test.setTimeout(600_000);
      await db().contestCycle.deleteMany({});
      await at(london(wall));
      const weeks = [1, 2, 3].filter((n) => n >= first);

      // A week that will not run may not be given a task.
      if (first > 1) expect((await postCycle(MONTH, [1, 2, 3])).status).toBe(400);

      const res = await postCycle(MONTH, weeks);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      expect(res.body.notRunWeeks).toEqual([1, 2, 3].filter((n) => n < first));

      const rows = await roundRows(MONTH);
      expect(rows.map((r: any) => r.status)).toEqual([1, 2, 3, 4].map((n) => (n < first ? 'not_run' : 'open')));
      for (const r of rows.slice(0, 3)) {
        expect(r.task === null, `week ${r.weekNumber} task`).toBe(r.weekNumber < first);
        expect(r.viewWatchLimitSeconds === null).toBe(r.weekNumber < first);
      }
      const cycle = await db().contestCycle.findUniqueOrThrow({ where: { monthKey: MONTH }, select: { startsAt: true } });
      expect(cycle.startsAt.toISOString()).toBe(OPENS[first - 1]);

      const current = await memberGet(m[0], '/contest/current');
      if (london(wall).toISOString() < OPENS[first - 1]) {
        expect(current.calendarState).toEqual({ kind: 'upcoming', opensAt: OPENS[first - 1] });
      } else {
        expect(current.calendarState.kind).toBe('week_entries');
      }
    });
  }

  test('08:00:00 on day 15 and later: refused, "can no longer be started"', async () => {
    test.setTimeout(600_000);
    await db().contestCycle.deleteMany({});
    await at(london('2027-02-15T08:00'));
    for (const weeks of [[3], [1, 2, 3]]) {
      const res = await postCycle(MONTH, weeks);
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('contest_month_started');
      expect(res.body.message).toContain('can no longer be started');
    }
    expect(await db().contestCycle.count()).toBe(0);
  });

  for (const [day, line, notRun] of [
    [3, /Week 1 will not run\. The first week opens on 8 Feb 2027 at 08:00\./, [1]],
    [12, /Weeks 1 to 2 will not run\. The first week opens on 15 Feb 2027 at 08:00\./, [1, 2]],
  ] as const) {
    test(`the admin form on day ${day} names the weeks that will not run and creates the month`, async ({ browser }) => {
      test.setTimeout(600_000);
      await db().contestCycle.deleteMany({});
      const instant = london(`2027-02-${String(day).padStart(2, '0')}T12:00`);
      await at(instant);
      const page = await adminPage(browser);
      await page.clock.setFixedTime(instant); // the form picks its month on the client
      await page.goto('/contest/cycles/new');
      await page.getByLabel('Contest month').selectOption(MONTH);
      await expect(page.getByTestId('late-start-line')).toHaveText(line);
      await expect(page.getByTestId('tally-hint')).toBeVisible();
      for (const week of notRun) await expect(page.getByTestId(`week-${week}-not-run`)).toBeVisible();
      await shot(page, `admin-form-day-${day}`);

      await page.getByLabel(/Contest title/).fill(`QA form day ${day}`);
      await page.getByLabel(/Minimum tally/).fill('3');
      for (const week of [1, 2, 3].filter((n) => !(notRun as readonly number[]).includes(n))) {
        await page.getByLabel(`Weekly task (week ${week})`).fill(weekBody(week).task);
        await page.getByLabel(new RegExp(`watch limit, week ${week}`)).fill('10');
        await expect(page.getByLabel(`Weekly task (week ${week})`)).toBeVisible();
      }
      for (const week of notRun) await expect(page.getByLabel(`Weekly task (week ${week})`)).toHaveCount(0);
      await page.getByRole('button', { name: 'Create contest' }).click();
      await expect.poll(async () => db().contestCycle.count()).toBe(1);
      expect((await roundRows(MONTH)).filter((r: any) => r.status === 'not_run').map((r: any) => r.weekNumber)).toEqual([...notRun]);
      await page.context().close();
    });
  }
});
