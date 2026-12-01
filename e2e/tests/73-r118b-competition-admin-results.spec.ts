// R118b (B-100 / B-052): the Custom mechanism from end to end against the real API and database. An editor
// creates a Commentary competition, opens it, players enter through the player API, then the editor closes
// it, scores every entry, marks the results ready and publishes. A moderator sees it read-only at each of
// Closed, Scored and Published. Screenshots go to docs/r118b-screens/.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db, verifiedAccount, type QaAdmin, type Verified } from '../support/helpers';
import { REPO } from '../support/stack';

const SHOTS = path.join(REPO, 'docs', 'r118b-screens');
const RUN = Date.now().toString(36);
const NAME = `Commentary of the week ${RUN}`;
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

let editor: QaAdmin;
let moderator: QaAdmin;
const players: Verified[] = [];

async function shot(page: Page, name: string, fullPage = true): Promise<void> {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
}

async function pageFor(browser: Browser, admin: QaAdmin): Promise<Page> {
  const page = await adminPageAs(browser, admin.token);
  await page.setViewportSize({ width: 1440, height: 900 });
  return page;
}

/** The moderator's view of the competition: the given card, and no control that writes. */
async function moderatorSees(browser: Browser, id: string, heading: string, shotName: string): Promise<void> {
  const page = await pageFor(browser, moderator);
  await page.goto(`/competitions/${id}`);
  await expect(page.getByText('View only. Editors and superadmins manage competitions.')).toBeVisible();
  await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(
    page.getByRole('button', { name: /^(Save scores|Mark results ready|Publish results|Cancel competition)$/ }),
  ).toHaveCount(0);
  await expect(page.getByLabel(/^Score for /)).toHaveCount(0);
  await shot(page, shotName);
  await page.context().close();
}

test.beforeAll(async () => {
  editor = await createQaAdmin('editor', 'Quinn Editor');
  moderator = await createQaAdmin('moderator', 'Morgan Moderator');
  for (const label of ['first', 'second', 'third', 'fourth']) players.push(await verifiedAccount(`adm${label}`));
});

test('create, open, enter, close, score, mark ready and publish a Custom competition', async ({ browser }) => {
  test.setTimeout(180_000);
  const page = await pageFor(browser, editor);
  await page.goto('/competitions/new');
  await page.getByLabel(/^Competition name/).fill(NAME);
  await page.getByLabel(/^Competition type/).selectOption('commentary');
  await page.getByLabel(/^(Scoring mechanism|Mechanism)/).selectOption('custom');
  await page.getByLabel(/^Custom scoring method/).fill('Scored by the editorial team out of 100.');
  await page.getByLabel(/^Entry brief/).fill('Call the last minute of the match.');
  await page.getByLabel(/^Opens/).fill(`${day(-1)}T09:00`);
  await page.getByLabel(/^Closes/).fill(`${day(3)}T18:00`);
  await page.getByRole('button', { name: 'Create Competition' }).click();
  await expect(page).toHaveURL(/\/competitions\/(?!new)[^/]+$/);
  const id = page.url().split('/').pop() as string;
  const row = () => db().competition.findUniqueOrThrow({ where: { id } });

  await page.getByRole('button', { name: 'Open competition' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Open competition' }).click();
  await expect(page.getByText('Competition opened.')).toBeVisible();

  for (const [i, player] of players.entries()) {
    const post = await db().post.create({ data: { authorId: player.userId, contentText: `Take number ${i + 1}` } });
    const entered = await api('POST', `/competitions/${id}/entries`, { token: player.token, body: { postId: post.id } });
    expect(entered.status, JSON.stringify(entered.body)).toBe(201);
  }

  await page.reload();
  await page.getByRole('button', { name: 'Close entries' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close entries' }).click();
  await expect(page.getByText('Entries closed.')).toBeVisible();
  await expect(page.getByText('0 of 4 scored')).toBeVisible();
  const markReady = page.getByRole('button', { name: 'Mark results ready' });
  await expect(markReady).toBeDisabled();

  const inputs = page.getByLabel(/^Score for /);
  await expect(inputs).toHaveCount(4);
  for (const [i, score] of ['40', '90', '70'].entries()) await inputs.nth(i).fill(score);
  await page.getByRole('button', { name: 'Save scores' }).click();
  await expect(page.getByText('Batch 1 (3 scores): Saved')).toBeVisible();
  await expect(page.getByText('3 of 4 scored')).toBeVisible();
  await expect(markReady).toBeDisabled();
  await shot(page, '01-score-entry');
  await moderatorSees(browser, id, 'Scores', '02-moderator-closed');

  await inputs.nth(3).fill('10');
  await page.getByRole('button', { name: 'Save scores' }).click();
  await expect(page.getByText('4 of 4 scored')).toBeVisible();
  await markReady.click();
  await expect(page.getByRole('dialog')).toContainText('Mark results ready?');
  await shot(page, '03-confirm-mark-ready', false);
  await page.getByRole('dialog').getByRole('button', { name: 'Mark results ready' }).click();
  await expect(page.getByText('Results marked ready.')).toBeVisible();
  expect((await row()).status).toBe('judged');

  const results = page.getByRole('table', { name: 'Results' });
  await expect(results.getByRole('row')).toHaveCount(5);
  for (const points of ['+500', '+300', '+150']) await expect(results.getByText(points)).toBeVisible();
  await expect(page.getByLabel(/^Score for /)).toHaveCount(0);
  await shot(page, '04-results-preview');
  await moderatorSees(browser, id, 'Results preview', '05-moderator-preview');

  // Cancel is offered here; look at its confirm and back out.
  await page.getByRole('button', { name: 'Cancel competition' }).click();
  await expect(page.getByRole('dialog')).toContainText('Nothing is paid and players are not notified of points.');
  await shot(page, '06-confirm-cancel', false);
  await page.getByRole('dialog').getByRole('button', { name: 'Go back' }).click();

  await page.getByRole('button', { name: 'Publish results' }).click();
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(3);
  await shot(page, '07-confirm-publish', false);
  await page.getByRole('dialog').getByRole('button', { name: 'Publish results' }).click();
  await expect(page.getByText(/^Published \d/)).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Points paid' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Publish results|Cancel competition)$/ })).toHaveCount(0);
  await shot(page, '08-published');

  expect((await row()).status).toBe('published');
  const ledger = await db().pointsLedgerEntry.findMany({ where: { source: 'competition_result', refId: id } });
  expect(ledger.map((l: { quarterPoints: number }) => l.quarterPoints).sort((a: number, b: number) => b - a)).toEqual([
    2000, 1200, 600,
  ]);
  await moderatorSees(browser, id, 'Results', '09-moderator-published');
  await page.context().close();
});
