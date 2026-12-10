import { test, expect } from '@playwright/test';
import { api, db, loginViaUi } from '../support/helpers';
import { restartApi } from '../support/api-process';
import { scheduleFor, waitFor, type ContestMember } from '../support/contest-clock';
import {
  activate,
  createJourneyCycle,
  createMembers,
  freshToken,
  seedFinalEntry,
  seedVote,
  seedWeeklyEntry,
  waitForRoundStatus,
  type JourneyCycle,
} from '../support/contest-journey';
import { buildContestMonthCalendar } from '../../services/api/src/modules/contest-notifications/contest-calendar.util';

// CH-Q3 (QA). The text and timing of the Contest notifications (docs/contest-spec.md section 14e). The sweep runs
// every five minutes by the REAL clock, so each scene starts the API on an instant, waits for the next sweep and
// reads what was created. The wording is the web app's own (NotificationCentrePage.tsx).

const MONTH = '2027-01'; // wholly GMT
const cal = buildContestMonthCalendar(2027, 1);
const MINUTE = 60_000;
const SWEEP = 5 * MINUTE;

test.describe.configure({ mode: 'serial' });

// 0-2 enter all three weeks; 3 and 4 vote. 0 never votes. Week 1 is won by 0 and 1, week 2 has no votes, week 3
// is won by 2. So 0, 1 and 2 are the finalists; only 1 uploads a final entry before the reminder.
let m: ContestMember[];
let cycle: JourneyCycle;

async function afterSweep(): Promise<void> {
  const next = Math.ceil((Date.now() + 1000) / SWEEP) * SWEEP;
  await new Promise((r) => setTimeout(r, next - Date.now() + 15_000));
}

async function sceneAt(at: Date): Promise<void> {
  await restartApi({ iso: at.toISOString() });
  await afterSweep();
}

/** "type:week" of every Contest notification the member holds (contest_win carries no week). */
async function noticesOf(i: number): Promise<string[]> {
  const rows = await db().notification.findMany({
    where: { userId: m[i].userId, type: { startsWith: 'contest_' } },
    select: { type: true, payloadRefId: true },
  });
  return rows
    .map((r: any) => {
      const week = r.payloadRefId.split(':')[1];
      return week ? `${r.type}:${week}` : r.type;
    })
    .sort();
}

const arrives = (i: number, notice: string) =>
  waitFor(`send ${notice} to member ${i}`, async () => (await noticesOf(i)).includes(notice), 420_000);

test.describe('CH-Q3 Contest notifications', () => {
  test.beforeAll(async () => {
    test.setTimeout(600_000);
    await db().contestCycle.deleteMany({});
    m = await createMembers(5);
    cycle = await createJourneyCycle(MONTH);
    const entry: Record<number, string[]> = {};
    for (const week of [1, 2, 3] as const) {
      entry[week] = [];
      for (let i = 0; i < 3; i++) entry[week].push(await seedWeeklyEntry(cycle, week, m[i], i));
    }
    await seedVote(cycle, 1, m[3], entry[1][0], 0);
    await seedVote(cycle, 1, m[4], entry[1][0], 1);
    await seedVote(cycle, 1, m[1], entry[1][1], 2);
    await seedVote(cycle, 3, m[3], entry[3][2], 0);
    await db().notification.deleteMany({ where: { userId: { in: m.map((x) => x.userId) } } });
    await activate(cycle);
    expect(scheduleFor(MONTH).weeks[0].opensAt.toISOString()).toBe(cal.weekOpensAt[0].toISOString());
  });
  test.afterAll(async () => {
    test.setTimeout(300_000);
    await db().contestCycle.deleteMany({});
    await restartApi({});
  });

  test('week opens: nothing at 07:59 on day 1, sent to everyone from 08:00', async () => {
    test.setTimeout(900_000);
    await sceneAt(new Date(cal.weekOpensAt[0].getTime() - MINUTE));
    expect(await noticesOf(0)).toEqual([]);

    await sceneAt(new Date(cal.weekOpensAt[0].getTime() + MINUTE));
    await arrives(0, 'contest_week_opens:1');
    await arrives(3, 'contest_week_opens:1');
    expect(await noticesOf(0)).toEqual(['contest_week_opens:1']);
  });

  test('votes closing: at 19:00 on day 7, only to those who have not voted; no result yet', async () => {
    test.setTimeout(900_000);
    await sceneAt(new Date(cal.votesClosingReminderAt[0].getTime() + MINUTE));
    await arrives(0, 'contest_votes_closing:1');
    await arrives(2, 'contest_votes_closing:1');
    for (const voter of [1, 3, 4]) expect(await noticesOf(voter)).not.toContain('contest_votes_closing:1');
    expect(await noticesOf(0)).not.toContain('contest_week_result:1');
  });

  test('week result: at the 20:00 lock to everyone, and a personal notice to each winner only', async () => {
    test.setTimeout(900_000);
    await sceneAt(new Date(cal.votesLockAt[0].getTime() + MINUTE));
    await arrives(0, 'contest_week_result:1');
    await arrives(3, 'contest_week_result:1');
    await arrives(0, 'contest_win');
    await arrives(1, 'contest_win');
    for (const other of [2, 3, 4]) expect(await noticesOf(other)).not.toContain('contest_win');
  });

  test('finalists are told at the week-3 result; the no-vote week 2 sends no result and no "you won"', async () => {
    test.setTimeout(900_000);
    await restartApi({ iso: new Date(cal.votesLockAt[2].getTime() + MINUTE).toISOString() });
    await waitForRoundStatus(cycle, 2, 'judged');
    await waitForRoundStatus(cycle, 3, 'judged');
    await afterSweep();
    for (const finalist of [0, 1, 2]) await arrives(finalist, 'contest_finalist');
    await arrives(3, 'contest_week_result:3');
    expect(await noticesOf(3)).not.toContain('contest_finalist');
    expect(await db().contestRoundWinner.count({ where: { roundId: cycle.roundId(2) } })).toBe(0);
    for (let i = 0; i < 5; i++) expect(await noticesOf(i)).not.toContain('contest_week_result:2');
    // One personal notice per week won: week 1 for 0 and 1, week 3 for 2.
    for (const [i, wins] of [[0, 1], [1, 1], [2, 1], [3, 0]]) {
      expect((await noticesOf(i)).filter((n) => n === 'contest_win')).toHaveLength(wins);
    }
    expect(await noticesOf(0)).not.toContain('contest_upload_reminder');
  });

  test('upload reminder: 12:00 on day 24, to finalists who have not uploaded', async () => {
    test.setTimeout(900_000);
    await seedFinalEntry(cycle, m[1], 1);
    await sceneAt(new Date(cal.uploadReminderAt.getTime() + MINUTE));
    await arrives(0, 'contest_upload_reminder');
    await arrives(2, 'contest_upload_reminder');
    for (const other of [1, 3]) expect(await noticesOf(other)).not.toContain('contest_upload_reminder');
    expect(await noticesOf(0)).not.toContain('contest_reveal');
  });

  test('reveal at 00:00 on day 25, and the wording the Notification Centre shows', async ({ page }) => {
    test.setTimeout(900_000);
    await sceneAt(new Date(cal.revealAt.getTime() + MINUTE));
    await arrives(0, 'contest_reveal');
    await arrives(3, 'contest_reveal');

    const res = await api('GET', '/notifications', { token: await freshToken(m[0]) });
    expect(res.status).toBe(200);
    expect(res.body.items.filter((n: any) => n.type.startsWith('contest_')).every((n: any) => n.data?.cycle?.title === `QA Challenge ${MONTH}`)).toBe(true);

    await loginViaUi(page, m[0].email, m[0].password);
    await page.waitForURL((url) => !/\/login$/.test(url.pathname));
    await page.goto('/notifications');
    const body = page.locator('body');
    for (const text of [
      'Week 1 of the Contest is open. Post your entry.',
      'Week 1 voting closes soon. Cast your vote.',
      'Week 1 result is in. See the winners.',
      `Contest, you won a round in QA Challenge ${MONTH}`,
      'You’re a finalist. Upload your final entry during the upload window.',
      'Reminder: upload your final entry before the deadline at 23:59:59 on day 24.',
      'The final is live. See the finalists’ entries.',
    ]) {
      await expect(body).toContainText(text);
    }
    await page.screenshot({ path: '.run/artifacts/ch-q3-notifications.png', fullPage: true });
  });
});
