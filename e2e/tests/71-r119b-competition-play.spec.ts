// R119b (B-100 / B-052): a player's Competition screens against the real API and database.
//   1. Predict: start an entry, save a pick, and see the match lock when its kickoff passes.
//   2. Vote: vote, move the vote, and retract it.
// Matches, competitions and the other players' entries are seeded rows.
import { expect, test, type Page } from '@playwright/test';
import { createQaAdmin, db, loginViaUi, verifiedAccount, type Verified } from '../support/helpers';

const RUN = Date.now().toString(36);
// Long enough to sign in and save a pick before it, short enough to wait for.
const LOCK_AFTER_MS = 45_000;
const HOUR = 3_600_000;
const from = (ms: number) => new Date(Date.now() + ms);

let player: Verified;
let adminId = '';
const rivals: Verified[] = [];

async function signedIn(page: Page): Promise<void> {
  await loginViaUi(page, player.email);
  await expect(page).not.toHaveURL(/\/login/);
}

async function seedMatch(key: string, home: string, away: string, kickoffTime: Date): Promise<string> {
  const externalRef = `qa-r119b-${key}-${RUN}`;
  await db().matchData.create({
    data: {
      externalRef,
      competition: 'QA League',
      teams: [home, away],
      status: 'scheduled',
      statusDetail: 'Not started',
      kickoffTime,
      leagueId: `qa-r119b-${RUN}`,
      leagueName: 'QA League',
      season: '2026',
      homeTeamId: `h-${key}`,
      homeTeamName: home,
      awayTeamId: `a-${key}`,
      awayTeamName: away,
    },
  });
  return externalRef;
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  adminId = (await createQaAdmin('editor', 'Quinn Editor')).id;
  player = await verifiedAccount('rplayer');
  rivals.push(await verifiedAccount('rivalone'), await verifiedAccount('rivaltwo'));
});

test('a pick saves by itself and locks at kickoff', async ({ page }) => {
  test.setTimeout(180_000);
  await signedIn(page);
  const soon = await seedMatch('soon', 'Ashford Rovers', 'Brook Town', from(LOCK_AFTER_MS));
  const later = await seedMatch('later', 'Carver United', 'Dale Athletic', from(24 * HOUR));
  const competition = await db().competition.create({
    data: {
      name: `Predictor ${RUN}`,
      type: 'prediction',
      mechanism: 'accuracy',
      entryBrief: 'Call the scores.',
      status: 'open',
      opensAt: from(-HOUR),
      closesAt: from(48 * HOUR),
      createdByAdminId: adminId,
      fixtures: { create: [{ matchExternalRef: soon }, { matchExternalRef: later }] },
    },
  });

  await page.goto(`/competitions/${competition.id}`);
  await page.getByRole('link', { name: 'Enter', exact: true }).click();
  await expect(page).toHaveURL(/\/predict$/);
  await page.getByRole('button', { name: 'Start your picks' }).click();

  const first = page.getByRole('listitem', { name: 'Ashford Rovers v Brook Town' });
  await first.getByRole('spinbutton', { name: 'Ashford Rovers goals' }).fill('2');
  await first.getByRole('spinbutton', { name: 'Brook Town goals' }).fill('1');
  await expect(first.getByText('Saved')).toBeVisible();
  await expect(page.getByText('1 of 2 picks made')).toBeVisible();
  const stored = () => db().competitionPrediction.findMany({ where: { entry: { competitionId: competition.id } } });
  expect(await stored()).toMatchObject([{ predictedHomeGoals: 2, predictedAwayGoals: 1 }]);

  await expect(first.getByText('Locked at kickoff')).toBeVisible({ timeout: LOCK_AFTER_MS + 30_000 });
  await expect(first.getByRole('spinbutton')).toHaveCount(0);
  await expect(
    page.getByRole('listitem', { name: 'Carver United v Dale Athletic' }).getByRole('spinbutton'),
  ).toHaveCount(2);

  await page.reload();
  await expect(first.getByText('Locked at kickoff')).toBeVisible();
  expect(await stored()).toHaveLength(1);
});

test('a vote can be cast, moved and retracted', async ({ page }) => {
  const competition = await db().competition.create({
    data: {
      name: `Commentary ${RUN}`,
      type: 'commentary',
      mechanism: 'community_vote',
      entryBrief: 'Give your take.',
      status: 'closed',
      opensAt: from(-48 * HOUR),
      closesAt: from(-HOUR),
      closedAt: from(-HOUR),
      votingClosesAt: from(24 * HOUR),
      createdByAdminId: adminId,
    },
  });
  for (const [i, rival] of rivals.entries()) {
    const post = await db().post.create({ data: { authorId: rival.userId, contentText: `Take number ${i + 1}` } });
    await db().competitionEntry.create({
      data: { competitionId: competition.id, userId: rival.userId, sequence: 1, postId: post.id, submittedAt: from(-2 * HOUR + i) },
    });
  }
  const votes = () => db().competitionVote.findMany({ where: { competitionId: competition.id } });
  await signedIn(page);
  await page.goto(`/competitions/${competition.id}`);
  await page.getByRole('link', { name: 'Vote', exact: true }).click();
  await expect(page.getByText('You have 1 vote. You can change it until voting closes.', { exact: false })).toBeVisible();

  const one = page.getByRole('listitem', { name: rivals[0].username });
  const two = page.getByRole('listitem', { name: rivals[1].username });
  await one.getByRole('button', { name: /^Vote for/ }).click();
  await expect(one.getByText('Your vote')).toBeVisible();
  await expect.poll(async () => (await votes()).length).toBe(1);

  await two.getByRole('button', { name: /^Vote for/ }).click();
  await expect(two.getByText('You’ve already voted for another entry.')).toBeVisible();
  await two.getByRole('button', { name: 'Move my vote here' }).click();
  await expect(two.getByText('Your vote')).toBeVisible();
  await expect(one.getByText('Your vote')).toHaveCount(0);

  await two.getByRole('button', { name: /^Remove your vote/ }).click();
  await expect(page.getByText('Your vote')).toHaveCount(0);
  await expect.poll(async () => (await votes()).length).toBe(0);

  await page.reload();
  await expect(one).toBeVisible();
  await expect(page.getByText('Your vote')).toHaveCount(0);
});
