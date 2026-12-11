import { test, expect } from '@playwright/test';
import { restartApi } from '../support/api-process';
import {
  activate,
  createJourneyCycle,
  createMembers,
  seedFinalEntry,
  seedPodiumVotes,
  seedWeeklyEntry,
  waitForCycleStatus,
} from '../support/contest-journey';
import { db } from '../support/helpers';
import { london, shot, signIn } from '../support/late-start';

// CH-Q4 task 6 follow-up: at 390px a finalist's long unbroken username must not push the Final week tile past the
// card or make the page scroll sideways.

const MONTH = '2027-08';

test.describe('CH-Q4 Final week carousel on a phone', () => {
  test.afterAll(async () => {
    test.setTimeout(300_000);
    await db().contestCycle.deleteMany({});
    await restartApi({});
  });

  test('a 22-character username stays inside the card at 390px', async ({ page }) => {
    test.setTimeout(900_000);
    await db().contestCycle.deleteMany({});
    const m = await createMembers(9);
    for (let i = 0; i < 3; i++) await db().user.update({ where: { id: m[i].userId }, data: { username: `${'w'.repeat(20)}q${i}` } });
    const cycle = await createJourneyCycle(MONTH);
    const entry: string[] = [];
    for (let i = 0; i < 3; i++) entry.push(await seedWeeklyEntry(cycle, 3, m[i], i));
    await seedPodiumVotes(cycle, 3, m.slice(3), (i) => entry[i], [0, 1, 2]);
    for (let i = 0; i < 3; i++) await seedFinalEntry(cycle, m[i], i);
    await activate(cycle);
    await restartApi({ iso: london(`${MONTH}-25T10:00`).toISOString(), advance: true });
    await waitForCycleStatus(cycle, 'final');

    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, m[8]);
    await page.goto('/community');
    const carousel = page.getByTestId('final-week-carousel');
    await expect(carousel.getByRole('link')).toHaveCount(3);
    await expect(carousel).toContainText('w'.repeat(20));
    await shot(page, 'carousel-390-long-name');

    const card = (await carousel.boundingBox())!;
    for (const tile of await carousel.getByRole('link').all()) {
      const box = (await tile.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
});
