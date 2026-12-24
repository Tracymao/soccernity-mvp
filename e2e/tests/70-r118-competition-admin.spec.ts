// R118 (B-100 / B-052): the Competition admin screens against the real API and database. An editor creates
// a Prediction competition, attaches fixtures, opens it, extends the closing date and closes it; a
// moderator sees the same pages with no write control, and the create page is the no-access page. The two matches are seeded rows, so the Sports Hub
// provider is not needed. Screenshots go to docs/r118-screens/.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db, type QaAdmin } from '../support/helpers';
import { REPO } from '../support/stack';

const SHOTS = path.join(REPO, 'docs', 'r118-screens');
const RUN = Date.now().toString(36);
// A league id is 1 to 9 digits (sports-params.ts LEAGUE_ID_PATTERN, PR #1334): a number unique to this run.
const LEAGUE = String(100_000_000 + (Date.now() % 899_999_999));
const NAME = `Matchday Predictions ${RUN}`;
const DRAFT_NAME = `Commentary draft ${RUN}`;

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const MATCH_DAY = day(5);

let editor: QaAdmin;
let moderator: QaAdmin;
let competitionId = '';

async function shot(page: Page, name: string, fullPage = true): Promise<void> {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
}

async function seedMatch(key: string, home: string, away: string): Promise<void> {
  await db().matchData.create({
    data: {
      externalRef: `qa-r118-${key}-${RUN}`,
      competition: 'QA League',
      teams: [home, away],
      status: 'scheduled',
      statusDetail: 'Not started',
      kickoffTime: new Date(`${MATCH_DAY}T14:00:00.000Z`),
      leagueId: LEAGUE,
      leagueName: 'QA League',
      season: '2026',
      homeTeamId: `h-${key}`,
      homeTeamName: home,
      awayTeamId: `a-${key}`,
      awayTeamName: away,
    },
  });
}

async function pageFor(browser: Parameters<typeof adminPageAs>[0], admin: QaAdmin): Promise<Page> {
  const page = await adminPageAs(browser, admin.token);
  await page.setViewportSize({ width: 1440, height: 900 });
  return page;
}

const row = () => db().competition.findUniqueOrThrow({ where: { id: competitionId } });
const WRITE_BUTTONS = /^(Open competition|Close entries|Cancel competition|Save changes|Save new dates|Find matches|Create Competition)$/;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  editor = await createQaAdmin('editor', 'Quinn Editor');
  moderator = await createQaAdmin('moderator', 'Morgan Moderator');
  await seedMatch('a', 'Ashford Rovers', 'Brook Town');
  await seedMatch('b', 'Carver United', 'Dale Athletic');
});

test('an editor creates, fills, opens, extends and closes a Prediction competition', async ({ browser }) => {
  const page = await pageFor(browser, editor);
  await page.goto('/competitions');
  await page.getByRole('link', { name: 'Create competition' }).click();

  await page.getByLabel(/^Competition name/).fill(NAME);
  await page.getByLabel(/^Entry brief/).fill('Predict the score of every match listed.');
  await page.getByLabel(/^Opens/).fill(`${day(1)}T09:00`);
  await page.getByLabel(/^Closes/).fill(`${day(3)}T18:00`);
  await shot(page, '01-create-form');
  await page.getByRole('button', { name: 'Create Competition' }).click();

  await expect(page).toHaveURL(/\/competitions\/(?!new)[^/]+$/);
  await expect(page.getByRole('heading', { name: NAME })).toBeVisible();
  competitionId = page.url().split('/').pop() as string;
  expect((await row()).status).toBe('draft');

  // Refused with no fixture: the API's own message is shown.
  await page.getByRole('button', { name: 'Open competition' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Open competition' }).click();
  await expect(page.getByRole('alert')).toContainText('needs 1 to 10 fixtures to open');

  await page.getByLabel(/^Match date/).fill(MATCH_DAY);
  await page.getByLabel(/^League/).selectOption(LEAGUE);
  await page.getByRole('button', { name: 'Find matches' }).click();
  await page.getByRole('button', { name: 'Attach Ashford Rovers v Brook Town' }).click();
  await expect(page.getByRole('button', { name: 'Remove Ashford Rovers v Brook Town' })).toBeVisible();
  await page.getByRole('button', { name: 'Attach Carver United v Dale Athletic' }).click();
  await expect(page.getByRole('heading', { name: 'Fixtures (2)' })).toBeVisible();
  await shot(page, '02-manage-draft');

  await page.getByRole('button', { name: 'Open competition' }).click();
  await expect(page.getByRole('dialog')).toContainText('Open this competition?');
  await shot(page, '03-confirm-open', false);
  await page.getByRole('dialog').getByRole('button', { name: 'Open competition' }).click();
  await expect(page.getByText('Competition opened.')).toBeVisible();
  expect((await row()).status).toBe('open');
  await expect(page.getByLabel(/^Competition name/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(0);

  const before = (await row()).closesAt.getTime();
  await page.getByRole('form', { name: 'Extend dates' }).getByLabel(/^Closes/).fill(`${day(4)}T18:00`);
  await page.getByRole('button', { name: 'Save new dates' }).click();
  await expect(page.getByText('New dates saved.')).toBeVisible();
  const after = (await row()).closesAt;
  expect(after.getTime()).toBeGreaterThan(before);
  // The stored instant reads as the London time that was typed.
  const london = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
  expect(london.format(after)).toBe('18:00');
  await shot(page, '04-manage-open');

  await page.getByRole('button', { name: 'Close entries' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close entries' }).click();
  await expect(page.getByText('Entries closed.')).toBeVisible();
  expect((await row()).status).toBe('closed');
  await expect(page.getByRole('form', { name: 'Extend dates' })).toHaveCount(0);
  await shot(page, '05-manage-closed');

  await page.goto('/competitions/created');
  await expect(page).toHaveURL(/\/competitions$/);
  await expect(page.getByRole('row').filter({ hasText: NAME })).toContainText('Closed');
  await shot(page, '06-list-editor');
  await page.context().close();
});

test('a moderator sees the same pages with no write control', async ({ browser }) => {
  const draft = await db().competition.create({
    data: {
      name: DRAFT_NAME,
      type: 'commentary',
      mechanism: 'community_vote',
      entryBrief: 'Record your commentary.',
      opensAt: new Date(`${day(1)}T09:00:00Z`),
      closesAt: new Date(`${day(3)}T18:00:00Z`),
      votingClosesAt: new Date(`${day(6)}T18:00:00Z`),
      createdByAdminId: editor.id,
    },
  });
  const page = await pageFor(browser, moderator);
  await page.goto('/competitions');
  await expect(page.getByRole('row').filter({ hasText: DRAFT_NAME })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Create competition' })).toHaveCount(0);
  await shot(page, '07-list-moderator');

  for (const id of [competitionId, draft.id]) {
    await page.goto(`/competitions/${id}`);
    await expect(page.getByText('View only. Editors and superadmins manage competitions.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Details' })).toBeVisible();
    await expect(page.getByRole('button', { name: WRITE_BUTTONS })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(Attach|Remove) / })).toHaveCount(0);
    await expect(page.getByRole('main').locator('input:not([aria-label="Search Soccernity"]), textarea, select')).toHaveCount(0);
    if (id === competitionId) await shot(page, '08-manage-moderator');
  }

  await page.goto('/competitions/new');
  await expect(page.getByTestId('no-access').getByRole('heading', { name: 'You don’t have access to this page.', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Create Competition' })).toHaveCount(0);
  // The API refuses the role as well.
  expect((await api('POST', '/admin/competitions', { token: moderator.token, body: {} })).status).toBe(403);
  await page.context().close();
});
