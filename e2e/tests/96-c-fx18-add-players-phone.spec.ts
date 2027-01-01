import { randomInt } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import { api, db, me, registerViaApi, SAFE_LETTERS, verifiedAccount, verifyEmailViaApi, type Verified } from '../support/helpers';
import {
  createTournament,
  expectNoSidewaysScroll,
  rosterJoin,
  teamInTournament,
  webSignIn,
} from '../support/q2-tournaments';

// FX18: the "Add players" rows on a small phone, with the longest name the screen can show. The screen shows a
// username (30 characters at most), never the person's full name, so the username is 30 wide letters with no place
// to break, and the full name is made very long too to show it does not appear. Real Chrome against the real API.
// Screenshots go to the test's output folder, which the workflow uploads with its results.

const SUFFIX = Array.from({ length: 5 }, () => SAFE_LETTERS[randomInt(SAFE_LETTERS.length)]).join('');
const LONG_USERNAME = 'w'.repeat(30 - SUFFIX.length) + SUFFIX;
// 640 and 700: the stacked rows reach that far since #1509 (FX22 cover).
const WIDTHS = [360, 390, 640, 700];
const LONG_FULL_NAME = 'Wolfeschlegelsteinhausenbergerdorff Maximiliana Bartholomew-Worthington Oluwaseunfunmitan';

async function longNamedPlayer(): Promise<Verified> {
  const account = await registerViaApi({ age: 25, label: 'fx18long', displayName: LONG_FULL_NAME });
  await verifyEmailViaApi(account);
  const { token } = await me(account);
  const res = await api('PATCH', `/users/${account.userId}`, { token, body: { username: LONG_USERNAME } });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return { ...account, token, username: LONG_USERNAME };
}

/**
 * Everything wrong with the layout of the player rows, or nothing: a part off the screen or outside its row, text cut
 * off by its own box, or two parts (or two rows) on top of each other. Words are measured where they are drawn, so
 * text spilling out of its box counts.
 */
async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const screen = document.documentElement.clientWidth;
    const words = ['roster-person__name', 'roster-field__label', 'tn-hint', 'tn-note', 'tn-error'];
    const selector = [...words, 'roster-person__avatar', 'tp-add-form__input', 'roster-button', 'tp-chip'].map((c) => `.${c}`).join(', ');
    const overlaps = (a: DOMRect, b: DOMRect) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    const rows = Array.from(document.querySelectorAll('li.tp-row'));
    rows.forEach((row, index) => {
      const outer = row.getBoundingClientRect();
      const parts = Array.from(row.querySelectorAll<HTMLElement>(selector)).map((el) => {
        const isWords = words.some((c) => el.classList.contains(c));
        let box = el.getBoundingClientRect();
        if (isWords) {
          const range = document.createRange();
          range.selectNodeContents(el);
          box = range.getBoundingClientRect();
          if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) problems.push(`row ${index}: .${el.classList[0]} is cut off`);
        }
        return { name: `.${el.classList[0]}`, box };
      });
      for (const { name, box } of parts) {
        if (box.left < -0.5 || box.right > screen + 0.5) problems.push(`row ${index}: ${name} runs off the screen`);
        if (box.left < outer.left - 1 || box.right > outer.right + 1 || box.top < outer.top - 1 || box.bottom > outer.bottom + 1) {
          problems.push(`row ${index}: ${name} is outside its row`);
        }
      }
      for (let i = 0; i < parts.length; i += 1) {
        for (let j = i + 1; j < parts.length; j += 1) {
          if (overlaps(parts[i].box, parts[j].box)) problems.push(`row ${index}: ${parts[i].name} overlaps ${parts[j].name}`);
        }
      }
      for (const other of rows.slice(index + 1)) {
        if (overlaps(outer, other.getBoundingClientRect())) problems.push(`row ${index} overlaps another row`);
      }
    });
    for (const el of Array.from(document.querySelectorAll('.grassroots-form > *, .tn-stack > *'))) {
      const box = el.getBoundingClientRect();
      if (box.left < -0.5 || box.right > screen + 0.5) problems.push(`.${el.classList[0]} runs off the screen`);
    }
    return problems;
  });
}

test('Add players from 360 to 700px with a very long username: nothing overlaps or runs off the screen', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const tournament = await createTournament({ open: true });
  const te = await teamInTournament(tournament);
  const long = await longNamedPlayer();
  const short = await verifiedAccount('fx18short', 24);
  await rosterJoin(te.manager, te.team.id, long);
  await rosterJoin(te.manager, te.team.id, short);
  expect((await db().user.findUniqueOrThrow({ where: { id: long.userId }, select: { username: true } })).username).toBe(LONG_USERNAME);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await webSignIn(page, te.manager);
  await page.goto(`/grassroots/tournaments/entries/${te.entryId}/players/add`);
  const row = page.locator('li.tp-row').filter({ hasText: LONG_USERNAME });
  await expect(row).toBeVisible();
  await expect(page.getByText(LONG_FULL_NAME)).toHaveCount(0);

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 844 });
    await expect(row.getByRole('button', { name: `Add ${LONG_USERNAME}` })).toBeVisible();
    // The picture is taken first, so there is one to look at even when an assertion fails.
    await page.screenshot({ path: info.outputPath(`add-players-${width}.png`), fullPage: true });
    await expectNoSidewaysScroll(page);
    expect(await layoutProblems(page), `${width}px`).toEqual([]);
  }
  // The assertions after adding are soft, so that one run reports and photographs every width.
  const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  // After adding: the long name beside "Added", and in the line that says who was added.
  await row.getByRole('button', { name: `Add ${LONG_USERNAME}` }).click();
  await expect(page.getByRole('status').filter({ hasText: `${LONG_USERNAME} has been added.` })).toBeVisible();
  await expect(row.locator('.tp-chip')).toHaveText('Added');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 844 });
    await page.screenshot({ path: info.outputPath(`add-players-added-${width}.png`), fullPage: true });
    expect.soft(await sideways(), `${width}px after adding: the page scrolls sideways`).toBeLessThanOrEqual(1);
    expect.soft(await layoutProblems(page), `${width}px after adding`).toEqual([]);
  }
  await context.close();
});
