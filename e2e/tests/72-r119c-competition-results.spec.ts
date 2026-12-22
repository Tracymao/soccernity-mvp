// R119c (B-100 / B-052): publish-to-leaderboard against the real API and database. An editor publishes two
// scored Prediction competitions, one of them with a private leaderboard. The listed one appears in the
// Leaderboard's picker with the right rows and on its detail page; the private one never appears.
// Competitions and entries are seeded rows; publishing is the real admin endpoint.
import { expect, test } from '@playwright/test';
import { api, createQaAdmin, db, loginViaUi, verifiedAccount, type QaAdmin, type Verified } from '../support/helpers';

const RUN = Date.now().toString(36);
const HOUR = 3_600_000;
const from = (ms: number) => new Date(Date.now() + ms);

let editor: QaAdmin;
const players: Verified[] = [];

// An accuracy competition with no scorable fixture places nobody, so each has one finished match.
async function seedFinishedMatch(key: string): Promise<string> {
  const externalRef = `qa-r119c-${key}-${RUN}`;
  await db().matchData.create({
    data: {
      externalRef,
      competition: 'QA League',
      teams: ['Ashford Rovers', 'Brook Town'],
      status: 'finished',
      statusDetail: 'Full time',
      homeScore: 2,
      awayScore: 1,
      kickoffTime: from(-HOUR),
      leagueId: `qa-r119c-${RUN}`,
      leagueName: 'QA League',
      season: '2026',
      homeTeamId: `h-${key}`,
      homeTeamName: 'Ashford Rovers',
      awayTeamId: `a-${key}`,
      awayTeamName: 'Brook Town',
    },
  });
  return externalRef;
}

async function publishScored(name: string, leaderboardVisible: boolean): Promise<string> {
  const match = await seedFinishedMatch(leaderboardVisible ? 'listed' : 'private');
  const competition = await db().competition.create({
    data: {
      name,
      type: 'prediction',
      mechanism: 'accuracy',
      entryBrief: 'Call the scores.',
      status: 'scored',
      leaderboardVisible,
      opensAt: from(-48 * HOUR),
      closesAt: from(-HOUR),
      closedAt: from(-HOUR),
      createdByAdminId: editor.id,
      fixtures: { create: [{ matchExternalRef: match }] },
    },
  });
  const fixture = await db().competitionFixture.findFirst({ where: { competitionId: competition.id } });
  // players[0] places first, players[3] does not make the top three. Each entry has one saved pick: a Prediction entry with
  // no saved pick does not place (R120, competition-ranking.util.ts), so an entry seeded with a score alone would not rank.
  for (const [i, player] of players.entries()) {
    const entry = await db().competitionEntry.create({
      data: {
        competitionId: competition.id,
        userId: player.userId,
        sequence: 1,
        score: 12 - i * 3,
        accuracy: 90 - i * 20,
        submittedAt: from(-2 * HOUR + i * 1000),
      },
    });
    await db().competitionPrediction.create({
      data: { entryId: entry.id, fixtureId: fixture.id, predictedHomeGoals: 2, predictedAwayGoals: 1 },
    });
  }
  const published = await api('POST', `/admin/competitions/${competition.id}/publish`, { token: editor.token });
  expect(published.status, JSON.stringify(published.body)).toBeLessThan(300);
  return competition.id;
}

test.beforeAll(async () => {
  editor = await createQaAdmin('editor', 'Quinn Editor');
  for (const label of ['first', 'second', 'third', 'fourth']) players.push(await verifiedAccount(`res${label}`));
});

test('a published competition appears on the leaderboard with the right rows', async ({ page }) => {
  const listedName = `Listed predictor ${RUN}`;
  const hiddenName = `Private predictor ${RUN}`;
  const listed = await publishScored(listedName, true);
  await publishScored(hiddenName, false);

  await loginViaUi(page, players[1].email);
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto('/leaderboard');
  await page.getByRole('tab', { name: 'Competition' }).click();

  const picker = page.getByRole('combobox', { name: 'Competition', exact: true });
  // The private one was published last and still is not offered, so the listed one is the default.
  await expect(picker).toHaveValue(listed);
  await expect(picker.getByRole('option', { name: listedName })).toHaveCount(1);
  await expect(picker.getByRole('option', { name: hiddenName })).toHaveCount(0);
  await expect(page.getByText(/sample data/i)).toHaveCount(0);

  const rows = page.getByRole('table', { name: listedName }).locator('tbody tr');
  await expect(rows).toHaveCount(4);
  for (const [i, player] of players.entries()) {
    await expect(rows.nth(i)).toContainText(player.username);
    await expect(rows.nth(i)).toContainText(`${90 - i * 20}%`);
    await expect(rows.nth(i).locator('td').last()).toHaveText(String(12 - i * 3));
  }
  await expect(rows.nth(1)).toContainText('You');

  await page.goto(`/competitions/${listed}`);
  await expect(page.getByText('You placed 2nd')).toBeVisible();
  const podium = page.getByRole('list', { name: 'Top three' }).getByRole('listitem');
  await expect(podium).toHaveCount(3);
  await expect(podium.first()).toContainText('+500 points');
  await expect(page.getByRole('table', { name: 'Results' }).locator('tbody tr')).toHaveCount(4);
});
