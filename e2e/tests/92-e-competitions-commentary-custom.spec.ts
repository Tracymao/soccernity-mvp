// QA Q5 (92-e): the player side of Competitions, Commentary type (community vote) and the Custom mechanism (hand
// scored, on either type): /enter, /vote, the detail page and the published results, from Open to Results, each role,
// desktop and 390 px. The Prediction type is in 92-d; specs 70 to 73 cover the admin screens and one vote cycle.
//
// REAL: the API, Postgres and the page. The admin steps (create, attach, open, close, scores, mark ready, publish)
// go through the real admin API with a minted editor token (createQaAdmin). Rows are SEEDED in Postgres only for
// states that need a clock (a closed competition, a vote window that is still open or already over, a published
// board). The community-vote journey waits for the real scheduler tick (every minute) to close the entries and to
// judge the votes. STUBBED IN THE BROWSER: load errors, a one-row page size (to walk "Show more" with few rows) and
// one failed write each (a healthy server never answers them).
import { expect, test, type Browser, type Page, type Route } from '@playwright/test';
import { api, createQaAdmin, db, me, type QaAdmin } from '../support/helpers';
import {
  DESKTOP,
  MOBILE,
  RUN,
  adult,
  confirmedMinor,
  createPost,
  expectNoSidewaysScroll,
  expectTapTargets,
  failOnce,
  follow,
  seedMatch,
  shot,
  signIn,
  type Verified,
  CORS_HEADERS,
} from '../support/q5-community';

const HOUR = 3_600_000;
const from = (ms: number) => new Date(Date.now() + ms);

let editor: QaAdmin;

test.beforeAll(async () => {
  editor = await createQaAdmin('editor', 'Quinn Editor');
});

// ---------------------------------------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------------------------------------
let seq = 0;
const label = (what: string) => `${what} ${RUN} ${(seq += 1)}`;
/** A post text that is never a substring of another one made by this file. */
const take = (what: string) => `Take ${what} ${RUN} no.${(seq += 1)}.`;
const freshToken = async (who: Verified) => (await me(who)).token;
const postFor = async (who: Verified, text: string) => createPost({ token: await freshToken(who) }, text);

/** An under-18 whose guardian has NOT confirmed (restricted-pending); see 92-d for why it is made this way. */
// The database refuses a rejected file with no decision on it (PostMedia_decision_coherent, PostMedia_rejectionReason_valid).
const DECIDED_REJECTED = { decisionSource: 'auto', decidedAt: new Date(), rejectionReason: 'QA: not allowed' };

async function pendingMinor(name: string, age = 15): Promise<Verified> {
  const minor = await confirmedMinor(name, age);
  await db().guardian.update({ where: { minorUserId: minor.userId }, data: { consentStatus: 'pending', consentTimestamp: null } });
  return minor;
}

/** A second browser window for another person (so one test can show two people). */
async function asUser(browser: Browser, who: Verified, viewport: { width: number; height: number } = DESKTOP) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await signIn(page, who);
  return { page, close: () => context.close() };
}

interface CompetitionSeed {
  name: string;
  status?: string;
  type?: string;
  mechanism?: string;
  opensAt?: Date;
  closesAt?: Date;
  votingClosesAt?: Date | null;
  max?: number;
  brief?: string;
  customScoringText?: string | null;
  leaderboardVisible?: boolean;
  matches?: string[];
  publishedAt?: Date | null;
}
/** A Commentary competition with a community vote unless told otherwise. */
async function seedCompetition(o: CompetitionSeed): Promise<string> {
  const status = o.status ?? 'open';
  const type = o.type ?? 'commentary';
  const mechanism = o.mechanism ?? (type === 'commentary' ? 'community_vote' : 'accuracy');
  const voting = mechanism === 'community_vote';
  const row = await db().competition.create({
    data: {
      name: o.name,
      type,
      mechanism,
      customScoringText: mechanism === 'custom' ? (o.customScoringText === undefined ? 'Judges score every entry out of 10.' : o.customScoringText) : null,
      entryBrief: o.brief ?? 'Tell us your best football moment in two lines.',
      status,
      opensAt: o.opensAt ?? from(-HOUR),
      closesAt: o.closesAt ?? from(status === 'open' ? 24 * HOUR : -HOUR),
      votingClosesAt: o.votingClosesAt !== undefined ? o.votingClosesAt : voting ? from(status === 'open' ? 72 * HOUR : 2 * HOUR) : null,
      maxEntriesPerUser: o.max ?? 1,
      leaderboardVisible: o.leaderboardVisible ?? true,
      openedAt: status === 'draft' ? null : from(-HOUR),
      closedAt: ['closed', 'scored', 'judged', 'published'].includes(status) ? from(-HOUR) : null,
      resultsReadyAt: ['scored', 'judged', 'published'].includes(status) ? from(-HOUR) : null,
      publishedAt: status === 'published' ? (o.publishedAt ?? from(-HOUR / 2)) : null,
      createdByAdminId: editor.id,
      fixtures: o.matches?.length ? { create: o.matches.map((m) => ({ matchExternalRef: m })) } : undefined,
    },
  });
  return row.id;
}

/** An entry row for `who`. `postId` makes it a Commentary entry. */
async function seedEntry(competitionId: string, who: Verified, extra: Record<string, unknown> = {}, sequence = 1) {
  return db().competitionEntry.create({
    data: { competitionId, userId: who.userId, sequence, submittedAt: from(-2 * HOUR + sequence * 1000), ...extra },
  });
}
/** A player, their post and their entry in one go. */
async function entrant(competitionId: string, name: string, extra: Record<string, unknown> = {}) {
  const who = await adult(name);
  const text = take(name);
  const postId = await postFor(who, text);
  const entry = await seedEntry(competitionId, who, { postId, ...extra });
  return { who, text, postId, entry };
}
async function seedVote(competitionId: string, voter: Verified, entryId: string, createdAt: Date = from(-HOUR)) {
  return db().competitionVote.create({ data: { competitionId, voterId: voter.userId, entryId, createdAt } });
}

/** The votes of a competition as [voter, entry] pairs. The page changes at once and the server answers a moment later, so a test polls this. */
const votesOf = (competitionId: string) => async () => (await db().competitionVote.findMany({ where: { competitionId } })).map((v: any) => [v.voterId, v.entryId]);
const entryRows = (competitionId: string) => db().competitionEntry.findMany({ where: { competitionId }, orderBy: { sequence: 'asc' } });
const voteRows = (competitionId: string) => db().competitionVote.findMany({ where: { competitionId } });

const yourVote = (page: Page) => page.locator('.competition-vote--mine .competition-chip', { hasText: 'Your vote' });
const radio = (page: Page, text: string) => page.locator('label.competition-pick', { hasText: text }).getByRole('radio');
const pickLabel = (page: Page, text: string) => page.locator('label.competition-pick', { hasText: text });
const tile = (page: Page, who: { username: string }) => page.getByRole('listitem', { name: who.username, exact: true });
const voteButton = (page: Page, who: { username: string }) => page.getByRole('button', { name: `Vote for ${who.username}`, exact: true });
const unvoteButton = (page: Page, who: { username: string }) => page.getByRole('button', { name: `Remove your vote for ${who.username}`, exact: true });

/** The picker, one post chosen, on the confirm step. */
async function toConfirm(page: Page, competitionId: string, text: string) {
  await page.goto(`/competitions/${competitionId}/enter`);
  await radio(page, text).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Enter this post' })).toBeVisible();
}

async function ok(res: { status: number; body: any }, wanted: number[] = [200, 201]) {
  expect(wanted, JSON.stringify(res.body)).toContain(res.status);
  return res.body;
}

const SENTENCE = {
  pending: 'You can enter once your parent or guardian has given consent.',
  unverified: 'Verify your email address to enter.',
  profile: 'Finish setting up your profile to enter.',
};

// =========================================================================================================
test.describe('Commentary: choosing a post at /enter', () => {
  test('the picker lists your own posts newest first and says why a post cannot be chosen', async ({ page }) => {
    const who = await adult('pk');
    const other = await adult('pko');
    const olderComp = await seedCompetition({ name: label('Already elsewhere') });
    const id = await seedCompetition({ name: label('Picker'), brief: 'Describe the goal you will never forget.' });
    const texts = { first: take('first'), checking: take('checking'), rejected: take('rejected'), inside: take('inside'), last: take('last') };
    const posts = {
      first: await postFor(who, texts.first),
      checking: await postFor(who, texts.checking),
      rejected: await postFor(who, texts.rejected),
      inside: await postFor(who, texts.inside),
      last: await postFor(who, texts.last),
    };
    const theirs = take('theirs');
    await postFor(other, theirs);
    for (const [postId, status] of [[posts.checking, 'pending'], [posts.rejected, 'rejected']] as const) {
      await db().postMedia.create({
        data: { uploaderId: who.userId, postId, kind: 'image', declaredContentType: 'image/png', declaredSize: 1000, uploadState: 'ready', status, ...(status === 'rejected' ? DECIDED_REJECTED : {}) },
      });
    }
    await seedEntry(olderComp, who, { postId: posts.inside });

    await signIn(page, who);
    await page.goto(`/competitions/${id}/enter`);
    await expect(page.getByText('Enter Commentary', { exact: true })).toBeVisible();
    await expect(page.locator('h1.competition-title')).toHaveText((await db().competition.findUniqueOrThrow({ where: { id } })).name);
    await expect(page.getByText('Describe the goal you will never forget.')).toBeVisible();
    await expect(page.getByText('Choose one of your posts')).toBeVisible();

    // Newest first, and only mine.
    const rows = page.locator('label.competition-pick');
    await expect(rows).toHaveCount(5);
    for (const [i, key] of (['last', 'inside', 'rejected', 'checking', 'first'] as const).entries()) {
      await expect(rows.nth(i)).toContainText(texts[key]);
    }
    await expect(page.getByText(theirs)).toHaveCount(0);

    // A post that cannot be chosen is greyed, named, and cannot be ticked.
    await expect(pickLabel(page, texts.checking)).toContainText('Checking');
    await expect(pickLabel(page, texts.rejected)).toContainText('Not approved');
    await expect(pickLabel(page, texts.inside)).toContainText('Already in a competition');
    for (const key of ['checking', 'rejected', 'inside'] as const) await expect(radio(page, texts[key])).toBeDisabled();
    for (const key of ['first', 'last'] as const) await expect(radio(page, texts[key])).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();

    await radio(page, texts.first).check();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled();
    await shot(page, 'e-enter-picker-desktop');

    // Confirm step: the post, how many entries are left, two ways on.
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Enter this post' })).toBeVisible();
    await expect(page.getByText(texts.first)).toBeVisible();
    await expect(page.getByText('This is your last entry for this competition.')).toBeVisible();
    await page.getByRole('button', { name: 'Choose a different post' }).click();
    await expect(radio(page, texts.first)).toBeChecked();
    await page.getByRole('button', { name: 'Continue' }).click();

    await page.getByRole('button', { name: 'Enter this post' }).click();
    await expect(page.getByRole('heading', { name: 'You’re in' })).toBeVisible();
    await expect(page.getByText('Your post is entered. It stays out of the Community feed until the results are out.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'View your entry' })).toHaveAttribute('href', `/posts/${posts.first}`);
    // The limit is one: no way to add another.
    await expect(page.getByRole('button', { name: 'Enter another post' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Back to the competition' }).first()).toHaveAttribute('href', `/competitions/${id}`);

    const rowsInDb = await entryRows(id);
    expect(rowsInDb.map((e: any) => [e.userId, e.postId, e.sequence])).toEqual([[who.userId, posts.first, 1]]);

    // The detail page now lists the entry with its post.
    await page.goto(`/competitions/${id}`);
    await expect(page.getByText('Entry 1')).toBeVisible();
    await expect(page.getByRole('link', { name: 'View post' })).toHaveAttribute('href', `/posts/${posts.first}`);
    await expect(page.getByText(/matches picked/)).toHaveCount(0);
  });

  test('an entered post stays out of everyone else’s feed until the competition is published', async ({ page }) => {
    const who = await adult('hold');
    const watcher = await adult('holdw');
    await follow(watcher, who);
    const id = await seedCompetition({ name: label('Held back') });
    const entered = take('entered');
    const free = take('free');
    const enteredId = await postFor(who, entered);
    const freeId = await postFor(who, free);

    await signIn(page, who);
    await toConfirm(page, id, entered);
    await page.getByRole('button', { name: 'Enter this post' }).click();
    await expect(page.getByRole('heading', { name: 'You’re in' })).toBeVisible();

    const feedIds = async () => ((await api('GET', '/posts/feed?limit=50', { token: await freshToken(watcher) })).body.items as Array<{ id: string }>).map((p) => p.id);
    const before = await feedIds();
    expect(before, 'a post that is not entered still shows (so the check below means something)').toContain(freeId);
    expect(before).not.toContain(enteredId);
    // Published: the post is released.
    await db().competition.update({ where: { id }, data: { status: 'published', publishedAt: new Date(), closedAt: new Date(), resultsReadyAt: new Date() } });
    expect(await feedIds()).toContain(enteredId);
  });

  test('two entries: "Enter another post" goes back to the picker, and the last one uses the limit up', async ({ page }) => {
    const who = await adult('two');
    const id = await seedCompetition({ name: label('Two entries'), max: 2 });
    const [a, b, c] = [take('a'), take('b'), take('c')];
    const ids = [await postFor(who, a), await postFor(who, b), await postFor(who, c)];

    await signIn(page, who);
    await toConfirm(page, id, a);
    await expect(page.getByText('You have 2 entries left, including this one.')).toBeVisible();
    await page.getByRole('button', { name: 'Enter this post' }).click();
    await expect(page.getByRole('heading', { name: 'You’re in' })).toBeVisible();
    await page.getByRole('button', { name: 'Enter another post' }).click();

    // Back at the picker: the post just entered is now marked, the others can be chosen.
    await expect(pickLabel(page, a)).toContainText('Already in a competition');
    await expect(radio(page, a)).toBeDisabled();
    await radio(page, b).check();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('This is your last entry for this competition.')).toBeVisible();
    await page.getByRole('button', { name: 'Enter this post' }).click();
    await expect(page.getByRole('heading', { name: 'You’re in' })).toBeVisible();

    expect((await entryRows(id)).map((e: any) => [e.sequence, e.postId])).toEqual([[1, ids[0]], [2, ids[1]]]);

    // Opening /enter again names the latest entry and says the limit is used.
    await page.goto(`/competitions/${id}/enter`);
    await expect(page.getByRole('heading', { name: 'You’re in' })).toBeVisible();
    await expect(page.getByText('You’ve used all your entries.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'View your entry' })).toHaveAttribute('href', `/posts/${ids[1]}`);
    await expect(page.getByRole('radio')).toHaveCount(0);
    // The detail page: both entries, the action disabled with its reason.
    await page.goto(`/competitions/${id}`);
    await expect(page.getByText('Entry 1')).toBeVisible();
    await expect(page.getByText('Entry 2')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enter', exact: true })).toBeDisabled();
    await expect(page.getByText('You’ve used all your entries.')).toBeVisible();
    // The API agrees: a third entry is refused and writes nothing.
    const third = await api('POST', `/competitions/${id}/entries`, { token: await freshToken(who), body: { postId: ids[2] } });
    expect([third.status, third.body.code]).toEqual([409, 'competition_entry_limit_reached']);
    expect(await entryRows(id)).toHaveLength(2);
  });

  test('?post= ticks that post; "Write a new post" goes to the composer and comes back with the new post ticked', async ({ page }) => {
    const who = await adult('cmp');
    const id = await seedCompetition({ name: label('Compose') });
    const good = take('good');
    const held = take('held');
    const goodId = await postFor(who, good);
    const heldId = await postFor(who, held);
    await db().postMedia.create({
      data: { uploaderId: who.userId, postId: heldId, kind: 'image', declaredContentType: 'image/png', declaredSize: 1000, uploadState: 'ready', status: 'pending' },
    });

    await signIn(page, who);
    await page.goto(`/competitions/${id}/enter?post=${goodId}`);
    await expect(radio(page, good)).toBeChecked();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled();
    // A post that cannot be chosen is not ticked by the address.
    await page.goto(`/competitions/${id}/enter?post=${heldId}`);
    await expect(radio(page, held)).toBeDisabled();
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();

    await expect(page.getByRole('link', { name: 'Write a new post' })).toHaveAttribute('href', `/community?forCompetition=${id}`);
    await page.getByRole('link', { name: 'Write a new post' }).click();
    await expect(page).toHaveURL(new RegExp(`/community\\?forCompetition=${id}$`));
    await expect(page.getByText('Writing a post for a competition. Post it, then choose it to enter.')).toBeVisible();
    // The way out, without posting.
    await page.getByRole('link', { name: 'Back without posting' }).click();
    await expect(page).toHaveURL(new RegExp(`/competitions/${id}/enter$`));

    // Post from the composer: back at the picker with the new post ticked.
    await page.goto(`/community?forCompetition=${id}`);
    const fresh = take('fresh');
    await page.getByLabel("What's happening?").fill(fresh);
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/competitions/${id}/enter\\?post=`));
    await expect(radio(page, fresh)).toBeChecked();
    await expect(page.locator('label.competition-pick').first()).toContainText(fresh);
    await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  test('no posts yet, a long list ("Show older posts"), and a list that fails to load', async ({ page }) => {
    const empty = await adult('emp');
    const who = await adult('long');
    const id = await seedCompetition({ name: label('Long list') });
    const texts = [take('p1'), take('p2'), take('p3')];
    for (const t of texts) await postFor(who, t);

    // No posts: the sentence, the way to write one, and nothing to continue with.
    await signIn(page, empty);
    await page.goto(`/competitions/${id}/enter`);
    await expect(page.getByText('You have no posts to enter yet.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Write a new post' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Show older posts' })).toHaveCount(0);

    // A list that fails to load names it and "Try again" loads it.
    await page.context().clearCookies();
    await signIn(page, who);
    await failOnce(page, /localhost:3100\/competitions\/my-posts/);
    await page.goto(`/competitions/${id}/enter`);
    await expect(page.getByRole('alert')).toContainText('Couldn’t load your posts. Please try again.');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('label.competition-pick')).toHaveCount(3);

    // One post per page: "Show older posts" adds the next; when that fails the list stays and the line says so.
    const oneAtATime = (route: Route) => {
      const url = new URL(route.request().url());
      url.searchParams.set('limit', '1');
      return route.continue({ url: url.toString() });
    };
    const myPosts = /localhost:3100\/competitions\/my-posts/;
    await page.route(myPosts, oneAtATime);
    await page.goto(`/competitions/${id}/enter`);
    await expect(page.locator('label.competition-pick')).toHaveCount(1);
    await page.getByRole('button', { name: 'Show older posts' }).click();
    await expect(page.locator('label.competition-pick')).toHaveCount(2);
    await page.unroute(myPosts, oneAtATime);
    const refuse = (route: Route) => route.fulfill({ status: 500, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
    await page.route(/localhost:3100\/competitions\/my-posts\?.*cursor=/, refuse);
    await page.getByRole('button', { name: 'Show older posts' }).click();
    await expect(page.getByRole('alert')).toHaveText('Couldn’t load more posts. Please try again.');
    await expect(page.locator('label.competition-pick')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Show older posts' })).toBeVisible();
  });

  test.describe('a refusal at the last step says which rule it was and writes nothing', () => {
    test('the post went into a competition while the page was open', async ({ page }) => {
      const who = await adult('rf1');
      const id = await seedCompetition({ name: label('Race post'), max: 2 });
      const text = take('race');
      const postId = await postFor(who, text);
      await signIn(page, who);
      await toConfirm(page, id, text);
      await ok(await api('POST', `/competitions/${id}/entries`, { token: await freshToken(who), body: { postId } }));
      await page.getByRole('button', { name: 'Enter this post' }).click();
      await expect(page.getByRole('alert')).toHaveText('That post is already in a competition.');
      await expect(page.getByRole('heading', { name: 'Enter this post' })).toBeVisible();
      expect(await entryRows(id)).toHaveLength(1);
    });

    test('the post was deleted while the page was open', async ({ page }) => {
      const who = await adult('rf2');
      const id = await seedCompetition({ name: label('Deleted post') });
      const text = take('gone');
      const postId = await postFor(who, text);
      await signIn(page, who);
      await toConfirm(page, id, text);
      await ok(await api('DELETE', `/posts/${postId}`, { token: await freshToken(who) }), [200, 204]);
      await page.getByRole('button', { name: 'Enter this post' }).click();
      await expect(page.getByRole('alert')).toHaveText('That post is no longer available.');
      expect(await entryRows(id)).toHaveLength(0);
    });

    test('entries closed while the page was open', async ({ page }) => {
      const who = await adult('rf3');
      const id = await seedCompetition({ name: label('Closed meanwhile') });
      const text = take('late');
      await postFor(who, text);
      await signIn(page, who);
      await toConfirm(page, id, text);
      await db().competition.update({ where: { id }, data: { closesAt: from(-60_000) } });
      await page.getByRole('button', { name: 'Enter this post' }).click();
      await expect(page.getByRole('alert')).toHaveText('Entries are closed.');
      expect(await entryRows(id)).toHaveLength(0);
    });

    test('the limit was used up in another window', async ({ page }) => {
      const who = await adult('rf4');
      const id = await seedCompetition({ name: label('Limit meanwhile') });
      const [mine, theirs] = [take('mine'), take('theirs')];
      await postFor(who, mine);
      const other = await postFor(who, theirs);
      await signIn(page, who);
      await toConfirm(page, id, mine);
      await ok(await api('POST', `/competitions/${id}/entries`, { token: await freshToken(who), body: { postId: other } }));
      await page.getByRole('button', { name: 'Enter this post' }).click();
      await expect(page.getByRole('alert')).toHaveText('You’ve used all your entries.');
      expect(await entryRows(id)).toHaveLength(1);
    });

    test('a server fault says so in plain words and the button is usable again', async ({ page }) => {
      const who = await adult('rf5');
      const id = await seedCompetition({ name: label('Server fault') });
      const text = take('fault');
      await postFor(who, text);
      await signIn(page, who);
      await toConfirm(page, id, text);
      let calls = 0;
      await page.route(new RegExp(`localhost:3100/competitions/${id}/entries$`), (route) => {
        if (route.request().method() !== 'POST') return route.continue();
        calls += 1;
        return calls === 1 ? route.fulfill({ status: 500, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' }) : route.continue();
      });
      await page.getByRole('button', { name: 'Enter this post' }).click();
      await expect(page.getByRole('alert')).toHaveText('That didn’t work. Please try again.');
      await expect(page.getByRole('button', { name: 'Enter this post' })).toBeEnabled();
      await page.getByRole('button', { name: 'Enter this post' }).click();
      await expect(page.getByRole('heading', { name: 'You’re in' })).toBeVisible();
      expect(await entryRows(id)).toHaveLength(1);
    });
  });

  test('the API refuses a post that is not yours, one already entered, one with a file that was not approved, and a missing post', async () => {
    const who = await adult('apr');
    const other = await adult('apro');
    const id = await seedCompetition({ name: label('API refusals'), max: 3 });
    const otherId = await seedCompetition({ name: label('API refusals other'), max: 3 });
    const mine = await postFor(who, take('mine'));
    const theirs = await postFor(other, take('theirs'));
    const used = await postFor(who, take('used'));
    const bad = await postFor(who, take('bad'));
    await db().postMedia.create({
      data: { uploaderId: who.userId, postId: bad, kind: 'image', declaredContentType: 'image/png', declaredSize: 1000, uploadState: 'ready', status: 'rejected', ...DECIDED_REJECTED },
    });
    await seedEntry(otherId, who, { postId: used });
    const enter = async (postId?: string) => api('POST', `/competitions/${id}/entries`, { token: await freshToken(who), body: postId === undefined ? undefined : { postId } });

    const results = {
      someoneElses: await enter(theirs),
      alreadyIn: await enter(used),
      rejectedFile: await enter(bad),
      missing: await enter('00000000-0000-4000-8000-000000000000'),
      noPost: await enter(),
    };
    expect([results.someoneElses.status, results.someoneElses.body.code]).toEqual([404, 'competition_post_not_found']);
    expect([results.alreadyIn.status, results.alreadyIn.body.code]).toEqual([409, 'competition_post_already_entered']);
    expect([results.rejectedFile.status, results.rejectedFile.body.code]).toEqual([409, 'competition_post_not_eligible']);
    expect([results.missing.status, results.missing.body.code]).toEqual([404, 'competition_post_not_found']);
    expect([results.noPost.status, results.noPost.body.code]).toEqual([400, 'competition_post_required']);
    expect(await entryRows(id)).toHaveLength(0);
    // The one good post goes in.
    const good = await enter(mine);
    expect(good.status, JSON.stringify(good.body)).toBe(201);
    expect(await entryRows(id)).toHaveLength(1);
    // A signed-out call is refused.
    expect((await api('POST', `/competitions/${id}/entries`, { body: { postId: mine } })).status).toBe(401);
  });
});

// =========================================================================================================
test.describe('Who may enter or vote in a Commentary competition', () => {
  test('a confirmed under-18 can enter with a post and can vote', async ({ page }) => {
    const minor = await confirmedMinor('mnr', 15);
    const id = await seedCompetition({ name: label('Minor enters') });
    const text = take('minor');
    const postId = await postFor(minor, text);
    await signIn(page, minor);
    await toConfirm(page, id, text);
    await page.getByRole('button', { name: 'Enter this post' }).click();
    await expect(page.getByRole('heading', { name: 'You’re in' })).toBeVisible();
    expect((await entryRows(id)).map((e: any) => e.postId)).toEqual([postId]);

    // And vote in another competition.
    const voteId = await seedCompetition({ name: label('Minor votes'), status: 'closed' });
    const a = await entrant(voteId, 'mva');
    await page.goto(`/competitions/${voteId}/vote`);
    await voteButton(page, a.who).click();
    await expect(unvoteButton(page, a.who)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(votesOf(voteId)).toEqual([[minor.userId, a.entry.id]]);
  });

  test('a restricted-pending minor is told why, on the enter screen, the vote screen and the API, and nothing is written', async ({ page }) => {
    const minor = await pendingMinor('pnd', 15);
    const enterId = await seedCompetition({ name: label('Pending enters') });
    const voteId = await seedCompetition({ name: label('Pending votes'), status: 'closed' });
    const a = await entrant(voteId, 'pnva');
    // A post that does not exist: the eligibility rule answers before the post is looked at.
    const postId = '00000000-0000-4000-8000-000000000000';

    await signIn(page, minor);
    await page.goto(`/competitions/${enterId}`);
    await expect(page.getByRole('button', { name: 'Enter', exact: true })).toBeDisabled();
    await expect(page.getByText(SENTENCE.pending)).toBeVisible();
    await page.goto(`/competitions/${enterId}/enter`);
    await expect(page.getByText(SENTENCE.pending)).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(0);
    await page.goto(`/competitions/${voteId}/vote`);
    await expect(page.getByText(SENTENCE.pending)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Vote for/ })).toHaveCount(0);
    await page.goto(`/competitions/${voteId}`);
    await expect(page.getByText(SENTENCE.pending)).toBeVisible();

    const token = await freshToken(minor);
    const entry = await api('POST', `/competitions/${enterId}/entries`, { token, body: { postId } });
    expect([entry.status, entry.body.code]).toEqual([403, 'guardian_consent_pending']);
    const vote = await api('POST', `/competitions/${voteId}/votes`, { token, body: { entryId: a.entry.id } });
    expect([vote.status, vote.body.code]).toEqual([403, 'guardian_consent_pending']);
    const unvote = await api('DELETE', `/competitions/${voteId}/votes/${a.entry.id}`, { token });
    expect([unvote.status, unvote.body.code]).toEqual([403, 'guardian_consent_pending']);
    expect(await entryRows(enterId)).toHaveLength(0);
    expect(await voteRows(voteId)).toHaveLength(0);
    // Reading is still allowed.
    expect((await api('GET', `/competitions/${voteId}`, { token })).status).toBe(200);
  });

  test('an unverified email cannot enter or vote; an account without a username cannot enter but can vote', async ({ page }) => {
    const unverified = await adult('unv');
    const noName = await adult('nnm');
    const enterId = await seedCompetition({ name: label('Eligibility enter') });
    const voteId = await seedCompetition({ name: label('Eligibility vote'), status: 'closed' });
    const a = await entrant(voteId, 'elva');
    const unvText = take('unv');
    const unvPost = await postFor(unverified, unvText);
    const nnmPost = await postFor(noName, take('nnm'));

    await signIn(page, unverified);
    await db().user.update({ where: { id: unverified.userId }, data: { verificationStatus: 'unverified' } });
    await page.goto(`/competitions/${enterId}/enter`);
    await expect(page.getByText(SENTENCE.unverified)).toBeVisible();
    await page.goto(`/competitions/${voteId}/vote`);
    await expect(page.getByText(SENTENCE.unverified)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Vote for/ })).toHaveCount(0);
    const token = await freshToken(unverified);
    expect((await api('POST', `/competitions/${enterId}/entries`, { token, body: { postId: unvPost } })).body.code).toBe('email_verification_required');
    expect((await api('POST', `/competitions/${voteId}/votes`, { token, body: { entryId: a.entry.id } })).body.code).toBe('email_verification_required');
    expect(await entryRows(enterId)).toHaveLength(0);
    expect(await voteRows(voteId)).toHaveLength(0);

    await page.context().clearCookies();
    await signIn(page, noName);
    await db().user.update({ where: { id: noName.userId }, data: { username: null } });
    await page.goto(`/competitions/${enterId}/enter`);
    await expect(page.getByText(SENTENCE.profile)).toBeVisible();
    const noNameToken = await freshToken(noName);
    expect((await api('POST', `/competitions/${enterId}/entries`, { token: noNameToken, body: { postId: nnmPost } })).body.code).toBe('profile_incomplete');
    // Voting needs consent and a verified email, not a username.
    await page.goto(`/competitions/${voteId}/vote`);
    await voteButton(page, a.who).click();
    await expect(unvoteButton(page, a.who)).toBeVisible();
    await expect.poll(votesOf(voteId)).toHaveLength(1);
  });

  test('every state of /enter: not open yet, closed, results out, not available, and a detail that fails to load', async ({ page }) => {
    const who = await adult('st');
    const states = {
      notYet: await seedCompetition({ name: label('Not yet'), opensAt: from(3 * HOUR), closesAt: from(30 * HOUR) }),
      closed: await seedCompetition({ name: label('Closed enter'), status: 'closed' }),
      judged: await seedCompetition({ name: label('Judged enter'), status: 'judged' }),
      published: await seedCompetition({ name: label('Published enter'), status: 'published' }),
      draft: await seedCompetition({ name: label('Draft enter'), status: 'draft' }),
      cancelled: await seedCompetition({ name: label('Cancelled enter'), status: 'cancelled' }),
    };
    await postFor(who, take('state'));
    await signIn(page, who);
    const back = page.getByRole('link', { name: 'Back to the competition' }).first();

    await page.goto(`/competitions/${states.notYet}/enter`);
    await expect(page.getByText('This competition hasn’t opened yet.')).toBeVisible();
    await expect(back).toHaveAttribute('href', `/competitions/${states.notYet}`);
    for (const id of [states.closed, states.judged, states.published]) {
      await page.goto(`/competitions/${id}/enter`);
      await expect(page.getByText('Entries are closed.')).toBeVisible();
      await expect(page.getByRole('radio')).toHaveCount(0);
    }
    for (const id of [states.draft, states.cancelled, '00000000-0000-4000-8000-000000000000']) {
      await page.goto(`/competitions/${id}/enter`);
      await expect(page.getByText('This competition isn’t available.')).toBeVisible();
    }
    const res = await api('POST', `/competitions/${states.notYet}/entries`, { token: await freshToken(who), body: { postId: '00000000-0000-4000-8000-000000000000' } });
    expect([res.status, res.body.code]).toEqual([409, 'competition_not_open_yet']);
    const late = await api('POST', `/competitions/${states.closed}/entries`, { token: await freshToken(who), body: { postId: '00000000-0000-4000-8000-000000000000' } });
    expect([late.status, late.body.code]).toEqual([409, 'competition_entries_closed']);

    // A detail that fails to load: "Try again" loads the page.
    await failOnce(page, new RegExp(`localhost:3100/competitions/${states.notYet}$`));
    await page.goto(`/competitions/${states.notYet}/enter`);
    await expect(page.getByRole('alert')).toContainText('Couldn’t load this page. Please try again.');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('This competition hasn’t opened yet.')).toBeVisible();
  });
});

// =========================================================================================================
test.describe('Commentary: the detail page and the list', () => {
  test('open, voting and closed each show their own pill, time line and action', async ({ page }) => {
    const who = await adult('dtl');
    const votingEnds = from(5 * HOUR);
    const open = await seedCompetition({ name: label('Detail open'), brief: 'A line about your club.' });
    const voting = await seedCompetition({ name: label('Detail voting'), status: 'closed', votingClosesAt: votingEnds });
    const over = await seedCompetition({ name: label('Detail vote over'), status: 'closed', votingClosesAt: from(-HOUR / 2) });
    const judged = await seedCompetition({ name: label('Detail judged'), status: 'judged', votingClosesAt: from(-HOUR / 2) });
    const entry = await entrant(voting, 'dtle');
    await seedEntry(open, who, { postId: await postFor(who, take('mine')) });

    await signIn(page, who);
    await page.goto(`/competitions/${open}`);
    await expect(page.getByText('Commentary', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Open', { exact: true })).toBeVisible();
    await expect(page.getByText('A line about your club.')).toBeVisible();
    await expect(page.getByText('Post your take, then the community votes.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Matches' })).toHaveCount(0);
    await expect(page.getByText('Closes', { exact: false }).first()).toBeVisible();
    // The one entry I hold: the action is disabled as the limit is one.
    await expect(page.getByRole('button', { name: 'Enter', exact: true })).toBeDisabled();
    await expect(page.getByText('You’ve used all your entries.')).toBeVisible();

    await page.goto(`/competitions/${voting}`);
    await expect(page.getByText('Voting', { exact: true }).first()).toBeVisible();
    await expect(page.locator(`time[datetime="${votingEnds.toISOString()}"]`)).toHaveCount(1);
    await expect(page.getByText(/^Voting ends/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Vote', exact: true })).toHaveAttribute('href', `/competitions/${voting}/vote`);
    await expect(page.getByRole('heading', { name: 'Results' })).toHaveCount(0);

    // The vote window is over: Closed, and no way to enter.
    await page.goto(`/competitions/${over}`);
    await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Vote', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Enter', exact: true })).toBeDisabled();
    await expect(page.getByText('Entries are closed.')).toBeVisible();
    await page.goto(`/competitions/${judged}`);
    await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Results' })).toHaveCount(0);

    // The list: an open competition under "Open now", one in its vote window under "Voting" with its end time.
    await page.goto('/competitions');
    const section = (key: string) => page.locator(`section[aria-labelledby="competition-${key}"]`);
    const card = async (key: string, name: string) => {
      const scope = section(key);
      const c = scope.locator('a.competition-card', { hasText: name });
      for (let i = 0; i < 20 && (await c.count()) === 0; i += 1) {
        const more = scope.getByRole('button', { name: 'Show more' });
        if ((await more.count()) === 0) break;
        await more.click();
        await expect(more).toBeEnabled();
      }
      return c;
    };
    const votingCard = await card('voting', (await db().competition.findUniqueOrThrow({ where: { id: voting } })).name);
    await expect(votingCard).toContainText('Commentary');
    await expect(votingCard).toContainText('Voting ends');
    await expect(votingCard).toContainText('1 entry');
    await expect(votingCard).toContainText('Not entered');
    await votingCard.click();
    await expect(page).toHaveURL(new RegExp(`/competitions/${voting}$`));
    expect(entry.postId).toBeTruthy();
  });
});

// =========================================================================================================
test.describe('Commentary: voting at /vote', () => {
  test('intro, the entries oldest first, one vote that can be moved or taken back, and no counts anywhere', async ({ page }) => {
    const id = await seedCompetition({ name: label('Vote flow'), status: 'closed' });
    const votingEnds = (await db().competition.findUniqueOrThrow({ where: { id } })).votingClosesAt as Date;
    const a = await entrant(id, 'vfa', { submittedAt: from(-3 * HOUR) });
    const b = await entrant(id, 'vfb', { submittedAt: from(-2 * HOUR) });
    const c = await entrant(id, 'vfc', { submittedAt: from(-1 * HOUR) });
    const voter = await adult('vfv');

    await signIn(page, voter);
    await page.goto(`/competitions/${id}`);
    await page.getByRole('link', { name: 'Vote', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/competitions/${id}/vote$`));
    await expect(page.getByRole('heading', { name: 'Entries', level: 1 })).toBeVisible();
    await expect(page.getByText('You have 1 vote. You can change it until voting closes.')).toBeVisible();
    await expect(page.locator(`time[datetime="${votingEnds.toISOString()}"]`)).toHaveCount(1);

    // Oldest entry first, with the entrant's username, the post and a link to it.
    const items = page.locator('ul.voting-entries > li');
    await expect(items).toHaveCount(3);
    for (const [i, e] of [a, b, c].entries()) {
      await expect(items.nth(i)).toHaveAttribute('aria-label', e.who.username);
      await expect(items.nth(i)).toContainText(e.text);
      await expect(items.nth(i).getByRole('link', { name: e.who.username })).toHaveAttribute('href', `/users/${e.who.userId}`);
      await expect(items.nth(i).getByRole('link', { name: 'View post' })).toHaveAttribute('href', `/posts/${e.postId}`);
      await expect(voteButton(page, e.who)).toHaveAttribute('aria-pressed', 'false');
    }
    await expect(page.getByText('Quinn Player')).toHaveCount(0);
    await expect(page.getByText(/^\d+ votes?$/)).toHaveCount(0);
    await expect(page.locator('.vote-toggle__count')).toHaveCount(0);
    await shot(page, 'e-vote-desktop');

    // Vote for b.
    await voteButton(page, b.who).click();
    await expect(unvoteButton(page, b.who)).toHaveAttribute('aria-pressed', 'true');
    await expect(unvoteButton(page, b.who)).toHaveText('Voted');
    await expect(tile(page, b.who)).toContainText('Your vote');
    await expect(yourVote(page)).toHaveCount(1);
    await expect.poll(votesOf(id)).toEqual([[voter.userId, b.entry.id]]);
    await page.reload();
    await expect(unvoteButton(page, b.who)).toBeVisible();

    // Another entry: the page offers to move the vote, or to keep it. Keeping changes nothing.
    await voteButton(page, a.who).click();
    const offer = tile(page, a.who).getByRole('alert');
    await expect(offer).toContainText('You’ve already voted for another entry.');
    await expect(offer.getByRole('button', { name: 'Move my vote here' })).toBeVisible();
    await offer.getByRole('button', { name: 'Keep my vote' }).click();
    await expect(offer).toHaveCount(0);
    await expect(unvoteButton(page, b.who)).toBeVisible();
    await expect.poll(votesOf(id)).toEqual([[voter.userId, b.entry.id]]);

    // Move it to c.
    await voteButton(page, c.who).click();
    await tile(page, c.who).getByRole('button', { name: 'Move my vote here' }).click();
    await expect(unvoteButton(page, c.who)).toBeVisible();
    await expect(voteButton(page, b.who)).toHaveAttribute('aria-pressed', 'false');
    await expect(yourVote(page)).toHaveCount(1);
    await expect.poll(votesOf(id)).toEqual([[voter.userId, c.entry.id]]);
    const events = async () =>
      (await db().competitionVoteEvent.findMany({ where: { competitionId: id, voterId: voter.userId }, orderBy: { occurredAt: 'asc' } })).map((e: any) => [e.action, e.entryId]);
    await expect.poll(events).toEqual([['cast', b.entry.id], ['retract', b.entry.id], ['cast', c.entry.id]]);

    // Take it back.
    await unvoteButton(page, c.who).click();
    await expect(voteButton(page, c.who)).toHaveAttribute('aria-pressed', 'false');
    await expect(yourVote(page)).toHaveCount(0);
    await expect.poll(votesOf(id)).toHaveLength(0);
  });

  test('an author may vote for their own entry', async ({ page }) => {
    const id = await seedCompetition({ name: label('Own vote'), status: 'closed' });
    const mine = await entrant(id, 'own');
    await entrant(id, 'ownb');
    await signIn(page, mine.who);
    await page.goto(`/competitions/${id}/vote`);
    await voteButton(page, mine.who).click();
    await expect(unvoteButton(page, mine.who)).toBeVisible();
    await expect.poll(votesOf(id)).toEqual([[mine.who.userId, mine.entry.id]]);
  });

  test('every state of /vote: not opened, over, no entries, results out, not available', async ({ page }) => {
    const who = await adult('vst');
    const notYet = await seedCompetition({ name: label('Vote not yet') });
    const over = await seedCompetition({ name: label('Vote over'), status: 'closed', votingClosesAt: from(-HOUR / 2) });
    const judged = await seedCompetition({ name: label('Vote judged'), status: 'judged', votingClosesAt: from(-HOUR / 2) });
    const published = await seedCompetition({ name: label('Vote published'), status: 'published', votingClosesAt: from(-HOUR / 2) });
    const empty = await seedCompetition({ name: label('Vote empty'), status: 'closed' });
    const draft = await seedCompetition({ name: label('Vote draft'), status: 'draft' });
    const cancelled = await seedCompetition({ name: label('Vote cancelled'), status: 'cancelled' });
    await entrant(over, 'vsto');
    await signIn(page, who);

    await page.goto(`/competitions/${notYet}/vote`);
    await expect(page.getByText('Voting hasn’t opened yet.')).toBeVisible();
    await expect(page.getByText('You have 1 vote.')).toHaveCount(0);
    for (const id of [over, judged, published]) {
      await page.goto(`/competitions/${id}/vote`);
      await expect(page.getByText('Voting isn’t open.')).toBeVisible();
      await expect(page.getByRole('button', { name: /^Vote for/ })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Back to the competition' }).first()).toHaveAttribute('href', `/competitions/${id}`);
    }
    await page.goto(`/competitions/${empty}/vote`);
    await expect(page.getByText('No entries to vote on')).toBeVisible();
    for (const id of [draft, cancelled, '00000000-0000-4000-8000-000000000000']) {
      await page.goto(`/competitions/${id}/vote`);
      await expect(page.getByText('This competition isn’t available.')).toBeVisible();
    }
  });

  test('the API: one vote per person, a vote can be repeated or taken back safely, and each refusal has its code', async () => {
    const id = await seedCompetition({ name: label('Vote API'), status: 'closed' });
    const a = await entrant(id, 'vaa');
    const b = await entrant(id, 'vab');
    const voter = await adult('vav');
    const token = await freshToken(voter);
    const cast = (entryId: string, t = token, cid = id) => api('POST', `/competitions/${cid}/votes`, { token: t, body: { entryId } });
    const retract = (entryId: string, t = token, cid = id) => api('DELETE', `/competitions/${cid}/votes/${entryId}`, { token: t });

    const first = await cast(a.entry.id);
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    expect(first.body).toMatchObject({ voted: true, callerVote: a.entry.id });
    // The same entry again: nothing changes.
    expect((await cast(a.entry.id)).body.callerVote).toBe(a.entry.id);
    expect(await voteRows(id)).toHaveLength(1);
    // Another entry: refused, and the answer names the entry the vote is on.
    const second = await cast(b.entry.id);
    expect([second.status, second.body.code, second.body.votedEntryId]).toEqual([409, 'competition_already_voted', a.entry.id]);
    // Taking back a vote that is not on that entry changes nothing; taking back the real one removes it, twice is fine.
    expect((await retract(b.entry.id)).body).toMatchObject({ voted: false, callerVote: a.entry.id });
    expect(await voteRows(id)).toHaveLength(1);
    expect((await retract(a.entry.id)).body).toMatchObject({ voted: false, callerVote: null });
    expect((await retract(a.entry.id)).body).toMatchObject({ voted: false, callerVote: null });
    expect(await voteRows(id)).toHaveLength(0);
    // An entry that is not in this competition.
    const stranger = await cast('00000000-0000-4000-8000-000000000000');
    expect([stranger.status, stranger.body.code]).toEqual([404, 'competition_entry_not_found']);
    // An entry whose post a moderator removed can no longer take a vote.
    await db().post.update({ where: { id: b.postId }, data: { removedByModerationAt: new Date() } });
    const removed = await cast(b.entry.id);
    expect([removed.status, removed.body.code]).toEqual([409, 'competition_entry_not_votable']);
    expect(await voteRows(id)).toHaveLength(0);
    // Signed out.
    expect((await api('POST', `/competitions/${id}/votes`, { body: { entryId: a.entry.id } })).status).toBe(401);

    // Windows: not opened, over, a competition with no voting at all, and the entry list of a Prediction.
    const open = await seedCompetition({ name: label('Vote API open') });
    const openEntry = await entrant(open, 'vao');
    const notOpen = await cast(openEntry.entry.id, token, open);
    expect([notOpen.status, notOpen.body.code]).toEqual([409, 'competition_voting_not_open']);
    const over = await seedCompetition({ name: label('Vote API over'), status: 'closed', votingClosesAt: from(-HOUR / 2) });
    const overEntry = await entrant(over, 'vaz');
    const closed = await cast(overEntry.entry.id, token, over);
    expect([closed.status, closed.body.code]).toEqual([409, 'competition_voting_closed']);
    const published = await seedCompetition({ name: label('Vote API published'), status: 'published' });
    const pubEntry = await entrant(published, 'vap');
    expect((await cast(pubEntry.entry.id, token, published)).body.code).toBe('competition_voting_closed');
    const custom = await seedCompetition({ name: label('Vote API custom'), mechanism: 'custom', status: 'closed' });
    const customEntry = await entrant(custom, 'vac');
    expect((await cast(customEntry.entry.id, token, custom)).body.code).toBe('competition_voting_not_available');
    expect(await voteRows(open)).toHaveLength(0);
    expect(await voteRows(over)).toHaveLength(0);
    const prediction = await seedCompetition({ name: label('Vote API prediction'), type: 'prediction', mechanism: 'accuracy', status: 'closed' });
    const list = await api('GET', `/competitions/${prediction}/entries`, { token });
    expect([list.status, list.body.code]).toEqual([404, 'competition_entries_not_available']);
  });

  test('"Show more", a list that fails to load, an entry removed meanwhile, and a vote window that ends meanwhile', async ({ page }) => {
    const id = await seedCompetition({ name: label('Vote edges'), status: 'closed' });
    const a = await entrant(id, 've1', { submittedAt: from(-3 * HOUR) });
    const b = await entrant(id, 've2', { submittedAt: from(-2 * HOUR) });
    const c = await entrant(id, 've3', { submittedAt: from(-1 * HOUR) });
    const voter = await adult('vev');
    await signIn(page, voter);

    // A list that fails to load names it; "Try again" loads it.
    await failOnce(page, new RegExp(`localhost:3100/competitions/${id}/entries`));
    await page.goto(`/competitions/${id}/vote`);
    await expect(page.getByRole('alert')).toContainText('Couldn’t load this page. Please try again.');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('ul.voting-entries > li')).toHaveCount(3);

    // One entry per page: "Show more" adds the next one; when it fails the list stays and the line says so.
    const oneAtATime = (route: Route) => {
      const url = new URL(route.request().url());
      url.searchParams.set('limit', '1');
      return route.continue({ url: url.toString() });
    };
    const entriesUrl = new RegExp(`localhost:3100/competitions/${id}/entries`);
    await page.route(entriesUrl, oneAtATime);
    await page.goto(`/competitions/${id}/vote`);
    await expect(page.locator('ul.voting-entries > li')).toHaveCount(1);
    await page.getByRole('button', { name: 'Show more' }).click();
    await expect(page.locator('ul.voting-entries > li')).toHaveCount(2);
    await page.unroute(entriesUrl, oneAtATime);
    const refuse = (route: Route) => route.fulfill({ status: 500, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
    const moreUrl = new RegExp(`localhost:3100/competitions/${id}/entries\\?.*cursor=`);
    await page.route(moreUrl, refuse);
    await page.getByRole('button', { name: 'Show more' }).click();
    await expect(page.getByRole('alert')).toHaveText('Couldn’t load more. Please try again.');
    await expect(page.locator('ul.voting-entries > li')).toHaveCount(2);
    await page.unroute(moreUrl, refuse);

    // An entry whose post was removed while the page was open: the vote is refused, the entry leaves the list.
    await page.goto(`/competitions/${id}/vote`);
    await expect(page.locator('ul.voting-entries > li')).toHaveCount(3);
    await db().post.update({ where: { id: b.postId }, data: { removedByModerationAt: new Date() } });
    await voteButton(page, b.who).click();
    await expect(page.getByRole('alert').filter({ hasText: 'That entry can no longer be voted on.' })).toBeVisible();
    await expect(tile(page, b.who)).toHaveCount(0);
    await expect(tile(page, a.who)).toBeVisible();
    expect(await voteRows(id)).toHaveLength(0);

    // A vote that fails for another reason: the button goes back and the entry says so.
    let calls = 0;
    await page.route(new RegExp(`localhost:3100/competitions/${id}/votes$`), (route) => {
      calls += 1;
      return calls === 1 ? route.fulfill({ status: 500, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' }) : route.continue();
    });
    await voteButton(page, a.who).click();
    await expect(tile(page, a.who).getByRole('alert')).toHaveText('Couldn’t update your vote. Please try again.');
    await expect(voteButton(page, a.who)).toHaveAttribute('aria-pressed', 'false');
    expect(await voteRows(id)).toHaveLength(0);

    // The window ends while the page is open: the next vote is refused and the page says voting is over.
    await db().competition.update({ where: { id }, data: { votingClosesAt: from(-60_000) } });
    await voteButton(page, c.who).click();
    await expect(page.getByText('Voting isn’t open.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Vote for/ })).toHaveCount(0);
    expect(await voteRows(id)).toHaveLength(0);
  });

  test('moving a vote whose new vote fails says the old one was removed', async ({ page }) => {
    const id = await seedCompetition({ name: label('Half move'), status: 'closed' });
    const a = await entrant(id, 'hma');
    const b = await entrant(id, 'hmb');
    const voter = await adult('hmv');
    await seedVote(id, voter, a.entry.id);
    await signIn(page, voter);
    await page.goto(`/competitions/${id}/vote`);
    await expect(unvoteButton(page, a.who)).toBeVisible();
    // The first vote attempt (which the page answers with the offer to move) reaches the server; the second POST,
    // the new vote after the old one was taken back, fails with a server fault.
    let posts = 0;
    await page.route(new RegExp(`localhost:3100/competitions/${id}/votes$`), (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      posts += 1;
      return posts === 1 ? route.continue() : route.fulfill({ status: 500, headers: CORS_HEADERS, contentType: 'application/json', body: '{}' });
    });
    await voteButton(page, b.who).click();
    await tile(page, b.who).getByRole('button', { name: 'Move my vote here' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Your old vote was removed, but this one wasn’t saved. Vote again.' })).toBeVisible();
    await expect(tile(page, b.who).getByRole('alert')).toHaveText('Couldn’t update your vote. Please try again.');
    expect(await voteRows(id)).toHaveLength(0);
    await expect(yourVote(page)).toHaveCount(0);
  });

  test('the vote page does not load for a signed-out visitor, and a detail that fails to load can be retried', async ({ page }) => {
    const id = await seedCompetition({ name: label('Vote signed out'), status: 'closed' });
    await entrant(id, 'vso');
    await page.goto(`/competitions/${id}/vote`);
    await expect(page.getByText('Log in to see competitions.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    const who = await adult('vsoa');
    await signIn(page, who);
    await failOnce(page, new RegExp(`localhost:3100/competitions/${id}$`));
    await page.goto(`/competitions/${id}/vote`);
    await expect(page.getByRole('alert')).toContainText('Couldn’t load this page. Please try again.');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Entries', level: 1 })).toBeVisible();
  });
});

// =========================================================================================================
test.describe('Commentary: from Open to Results with the real scheduler', () => {
  test('entries, the close, votes, the judging, the publish, and what each person sees', async ({ page, browser }) => {
    test.setTimeout(540_000);
    const [p1, p2, p3, p4] = [await adult('jc1'), await adult('jc2'), await adult('jc3'), await adult('jc4')];
    const [v1, v2, v3, v4] = [await adult('jv1'), await adult('jv2'), await adult('jv3'), await adult('jv4')];
    await follow(v1, p1);
    const texts = [take('j1'), take('j2'), take('j3'), take('j4')];
    const posts = [await postFor(p1, texts[0]), await postFor(p2, texts[1]), await postFor(p3, texts[2]), await postFor(p4, texts[3])];
    // A post p1 does not enter: it shows in the feed all along (so "held back" below is a real difference).
    const control = await postFor(p1, take('control'));
    const token = editor.token;

    const name = label('Journey Commentary');
    const created = await api('POST', '/admin/competitions', {
      token,
      body: {
        name,
        type: 'commentary',
        entryBrief: 'Your best moment, two lines.',
        opensAt: from(-HOUR).toISOString(),
        closesAt: from(3 * HOUR).toISOString(),
        votingClosesAt: from(30 * HOUR).toISOString(),
        maxEntriesPerUser: 1,
      },
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = created.body.id as string;
    // A draft is not visible to players.
    expect((await api('GET', `/competitions/${id}`, { token: await freshToken(p1) })).status).toBe(404);
    expect((await api('POST', `/admin/competitions/${id}/open`, { token })).status).toBe(200);

    // p1 enters through the page; the others through the API.
    await signIn(page, p1);
    await toConfirm(page, id, texts[0]);
    await page.getByRole('button', { name: 'Enter this post' }).click();
    await expect(page.getByRole('heading', { name: 'You’re in' })).toBeVisible();
    for (const [i, who] of [p2, p3, p4].entries()) {
      await ok(await api('POST', `/competitions/${id}/entries`, { token: await freshToken(who), body: { postId: posts[i + 1] } }));
    }
    const entries = await entryRows(id);
    expect(entries).toHaveLength(4);
    const entryOf = (who: Verified) => entries.find((e: any) => e.userId === who.userId).id as string;
    // Nobody can vote while entries are open, and the entered posts are held out of the feed.
    const early = await api('POST', `/competitions/${id}/votes`, { token: await freshToken(v1), body: { entryId: entryOf(p1) } });
    expect([early.status, early.body.code]).toEqual([409, 'competition_voting_not_open']);
    const feed = async () => ((await api('GET', '/posts/feed?limit=50', { token: await freshToken(v1) })).body.items as Array<{ id: string }>).map((p) => p.id);
    expect(await feed()).not.toContain(posts[0]);
    expect(await feed()).toContain(control);

    // Entries end; the scheduler closes the competition.
    await db().competition.update({ where: { id }, data: { closesAt: from(-60_000) } });
    await expect.poll(async () => (await db().competition.findUniqueOrThrow({ where: { id } })).status, { timeout: 200_000, intervals: [3000] }).toBe('closed');
    const lateEntry = await api('POST', `/competitions/${id}/entries`, { token: await freshToken(v1), body: { postId: await postFor(v1, take('late')) } });
    expect([lateEntry.status, lateEntry.body.code]).toEqual([409, 'competition_entries_closed']);

    // Voting: p1's neighbour votes through the page, the rest through the API, in an order that ties two entries.
    // p2's entry reaches two votes first (v1, v2); p1's entry (made first) reaches two votes later (v3, v4); p3 votes for its own entry.
    await page.context().clearCookies();
    const voter1 = await asUser(browser, v1);
    await voter1.page.goto(`/competitions/${id}`);
    await expect(voter1.page.getByText('Voting', { exact: true }).first()).toBeVisible();
    await voter1.page.getByRole('link', { name: 'Vote', exact: true }).click();
    await expect(voter1.page.locator('ul.voting-entries > li')).toHaveCount(4);
    await voteButton(voter1.page, p2).click();
    await expect(unvoteButton(voter1.page, p2)).toBeVisible();
    await expect.poll(votesOf(id)).toHaveLength(1);
    await voter1.close();
    const vote = async (who: Verified, target: Verified) => ok(await api('POST', `/competitions/${id}/votes`, { token: await freshToken(who), body: { entryId: entryOf(target) } }));
    await vote(v2, p2);
    await vote(v3, p1);
    await vote(v4, p1);
    await vote(p3, p3);
    expect(await voteRows(id)).toHaveLength(5);
    // Vote window ends now (every vote is before it); a vote after it is refused.
    await db().competition.update({ where: { id }, data: { votingClosesAt: new Date() } });
    const afterEnd = await api('POST', `/competitions/${id}/votes`, { token: await freshToken(p4), body: { entryId: entryOf(p2) } });
    expect([afterEnd.status, afterEnd.body.code]).toEqual([409, 'competition_voting_closed']);
    await expect.poll(async () => (await db().competition.findUniqueOrThrow({ where: { id } })).status, { timeout: 200_000, intervals: [3000] }).toBe('judged');

    // Judged is not published: no results, no numbers, the posts still held back.
    const mid = await api('GET', `/competitions/${id}`, { token: await freshToken(p1) });
    expect(mid.body.results).toBeNull();
    expect(await feed()).not.toContain(posts[0]);
    const stored = Object.fromEntries((await entryRows(id)).map((e: any) => [e.userId, e.score]));
    expect([stored[p1.userId], stored[p2.userId], stored[p3.userId], stored[p4.userId]]).toEqual([2, 2, 1, 0]);

    expect((await api('POST', `/admin/competitions/${id}/publish`, { token })).status).toBe(200);
    const places = Object.fromEntries((await entryRows(id)).map((e: any) => [e.userId, e.rank]));
    // Tied on two votes: p2's entry got there first, even though p1's entry was made earlier.
    expect([places[p2.userId], places[p1.userId], places[p3.userId], places[p4.userId]]).toEqual([1, 2, 3, null]);

    const mine = await asUser(browser, p1);
    await mine.page.goto(`/competitions/${id}`);
    await expect(mine.page.getByText('Results', { exact: true }).first()).toBeVisible();
    await expect(mine.page.getByText('You placed 2nd')).toBeVisible();
    const podium = mine.page.getByRole('list', { name: 'Top three' }).getByRole('listitem');
    await expect(podium).toHaveCount(3);
    for (const [i, [who, points]] of ([[p2, 500], [p1, 300], [p3, 150]] as const).entries()) {
      await expect(podium.nth(i)).toContainText(who.username);
      await expect(podium.nth(i)).toContainText(`+${points} points`);
    }
    const table = mine.page.getByRole('table', { name: 'Results' });
    await expect(table.getByRole('columnheader')).toHaveText(['Rank', 'Player', 'Club', 'Votes', 'Score']);
    const body = table.locator('tbody tr');
    await expect(body).toHaveCount(3);
    for (const [i, [who, votes]] of ([[p2, '2'], [p1, '2'], [p3, '1']] as const).entries()) {
      await expect(body.nth(i).locator('.lb-player__name-text')).toHaveText(who.username);
      await expect(body.nth(i).locator('td').nth(3)).toHaveText(votes);
    }
    await expect(body.nth(1)).toContainText('You');
    await expect(mine.page.getByRole('link', { name: /^(Enter|Vote)$/ })).toHaveCount(0);
    await shot(mine.page, 'e-results-commentary-desktop');
    await mine.close();

    // The entrant with no votes sees that they did not place; a voter who never entered sees no personal line.
    const last = await asUser(browser, p4);
    await last.page.goto(`/competitions/${id}`);
    await expect(last.page.getByText('You entered but didn’t place.')).toBeVisible();
    await last.close();
    const bystander = await asUser(browser, v3);
    await bystander.page.goto(`/competitions/${id}`);
    await expect(bystander.page.getByText(/You placed|You entered but/)).toHaveCount(0);
    await expect(bystander.page.getByRole('table', { name: 'Results' }).locator('tbody tr')).toHaveCount(3);
    await bystander.close();

    // The places paid points and told the entrants; the posts are out of the hold.
    expect(await db().pointsLedgerEntry.count({ where: { source: 'competition_result', refId: id } })).toBe(3);
    const types = (await db().notification.findMany({ where: { payloadRefId: id } })).map((n: any) => n.type);
    expect(types.filter((t: string) => t === 'competition_results')).toHaveLength(4);
    expect(types.filter((t: string) => t === 'competition_placed')).toHaveLength(3);
    expect(await feed()).toContain(posts[0]);
  });
});

// =========================================================================================================
test.describe('Published results of a Commentary competition', () => {
  test('the Votes column, one place per player, a private board and your own place, in usernames only', async ({ page }) => {
    const id = await seedCompetition({ name: label('Commentary results'), status: 'published', closesAt: from(-5 * HOUR), votingClosesAt: from(-3 * HOUR) });
    const first = await entrant(id, 'rs1', { rank: 1, score: 7, tieReachedAt: from(-4 * HOUR) });
    const second = await entrant(id, 'rs2', { rank: 2, score: 4, tieReachedAt: from(-4 * HOUR) });
    const third = await entrant(id, 'rs3', { rank: 3, score: 4, tieReachedAt: from(-3.5 * HOUR) });
    const unplaced = await entrant(id, 'rs4', { score: 0 });
    const bystander = await adult('rsb');
    const privateId = await seedCompetition({ name: label('Commentary private'), status: 'published', leaderboardVisible: false, votingClosesAt: from(-3 * HOUR) });
    const privateTop = await entrant(privateId, 'rsp1', { rank: 1, score: 3 });
    const privateSecond = await entrant(privateId, 'rsp2', { rank: 2, score: 1 });

    await signIn(page, second.who);
    await page.goto(`/competitions/${id}`);
    await expect(page.getByText('You placed 2nd')).toBeVisible();
    // The caller's own figures: votes and score.
    const mine = page.locator('.competition-mine-result');
    await expect(mine.getByText('Votes', { exact: true })).toBeVisible();
    await expect(mine.locator('dd').first()).toHaveText('4');
    const table = page.getByRole('table', { name: 'Results' });
    await expect(table.getByRole('columnheader')).toHaveText(['Rank', 'Player', 'Club', 'Votes', 'Score']);
    const names = table.locator('tbody tr .lb-player__name-text');
    await expect(names).toHaveText([first.who.username, second.who.username, third.who.username]);
    await expect(table.locator('tbody tr').nth(1)).toContainText('You');
    await expect(page.getByText('Quinn Player')).toHaveCount(0);
    await expect(page.getByText(unplaced.who.username)).toHaveCount(0);
    await expect(page.getByRole('list', { name: 'Top three' })).toContainText('+500 points');

    // A private board: only the caller's own place, no table, no one else's name.
    await page.goto(`/competitions/${privateId}`);
    await expect(page.getByText('Placings for this competition aren’t public.')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Results' })).toHaveCount(0);
    await expect(page.getByText(privateTop.who.username)).toHaveCount(0);
    const detail = await api('GET', `/competitions/${privateId}`, { token: await freshToken(bystander) });
    expect(detail.body.results.items).toEqual([]);
    const own = await api('GET', `/competitions/${privateId}`, { token: await freshToken(privateSecond.who) });
    expect(own.body.results.mine.rank).toBe(2);
    // The entry list of a private board hides every rank but the caller's.
    const list = await api('GET', `/competitions/${privateId}/entries`, { token: await freshToken(privateSecond.who) });
    expect(Object.fromEntries(list.body.items.map((i: any) => [i.entrant.userId, i.rank]))).toEqual({ [privateTop.who.userId]: null, [privateSecond.who.userId]: 2 });
  });
});

// =========================================================================================================
test.describe('Custom mechanism (scored by hand)', () => {
  test('"How it works" shows the editor’s text, or the fallback sentence when there is none; a Custom Commentary has no voting', async ({ page }) => {
    const who = await adult('cus');
    const text = 'Three judges score tone and detail out of 10.';
    const withText = await seedCompetition({ name: label('Custom text'), mechanism: 'custom', customScoringText: text });
    const noText = await seedCompetition({ name: label('Custom no text'), mechanism: 'custom', customScoringText: null });
    const closed = await seedCompetition({ name: label('Custom closed'), mechanism: 'custom', status: 'closed' });
    const judged = await seedCompetition({ name: label('Custom judged'), mechanism: 'custom', status: 'judged' });
    const m = await seedMatch(`cus-${(seq += 1)}`, `Custom Home ${RUN}`, `Custom Away ${RUN}`, from(24 * HOUR), {});
    const prediction = await seedCompetition({ name: label('Custom prediction'), type: 'prediction', mechanism: 'custom', customScoringText: 'Bonus for bold picks.', matches: [m] });

    await signIn(page, who);
    await page.goto(`/competitions/${withText}`);
    await expect(page.getByRole('heading', { name: 'How it works' })).toBeVisible();
    await expect(page.getByText(text)).toBeVisible();
    await expect(page.getByText('Post your take, then the community votes.')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Enter', exact: true })).toHaveAttribute('href', `/competitions/${withText}/enter`);
    await page.goto(`/competitions/${noText}`);
    await expect(page.getByText('Entries are scored by Soccernity.')).toBeVisible();

    // No voting at any point: no Vote action, and the vote page offers nothing to vote on.
    for (const id of [closed, judged]) {
      await page.goto(`/competitions/${id}`);
      await expect(page.getByRole('link', { name: 'Vote', exact: true })).toHaveCount(0);
      await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible();
      await page.goto(`/competitions/${id}/vote`);
      await expect(page.getByRole('button', { name: /^Vote for/ })).toHaveCount(0);
      await expect(page.getByText('Voting isn’t open.')).toBeVisible();
    }
    await page.goto(`/competitions/${withText}/vote`);
    await expect(page.getByRole('button', { name: /^Vote for/ })).toHaveCount(0);

    // A Custom Prediction keeps the picks screen but shows the custom text instead of the 3-and-1 sentence.
    await page.goto(`/competitions/${prediction}`);
    await expect(page.getByText('Bonus for bold picks.')).toBeVisible();
    await expect(page.getByText(/3 points for the exact score/)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Matches' })).toBeVisible();
  });

  test('a Custom Commentary from Open to Results: scores are set by hand, the competition is marked ready, then published', async ({ page, browser }) => {
    test.setTimeout(240_000);
    const [p1, p2, p3, p4] = [await adult('cc1'), await adult('cc2'), await adult('cc3'), await adult('cc4')];
    const text = 'Judges score humour and detail out of 10.';
    const texts = [take('c1'), take('c2'), take('c3'), take('c4')];
    const posts = [await postFor(p1, texts[0]), await postFor(p2, texts[1]), await postFor(p3, texts[2]), await postFor(p4, texts[3])];
    const token = editor.token;
    const created = await api('POST', '/admin/competitions', {
      token,
      body: {
        name: label('Journey Custom Commentary'),
        type: 'commentary',
        mechanism: 'custom',
        customScoringText: text,
        entryBrief: 'Make us laugh in two lines.',
        opensAt: from(-HOUR).toISOString(),
        closesAt: from(3 * HOUR).toISOString(),
      },
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = created.body.id as string;
    expect((await api('POST', `/admin/competitions/${id}/open`, { token })).status).toBe(200);

    await signIn(page, p1);
    await page.goto(`/competitions/${id}`);
    await expect(page.getByText(text)).toBeVisible();
    await toConfirm(page, id, texts[0]);
    await page.getByRole('button', { name: 'Enter this post' }).click();
    await expect(page.getByRole('heading', { name: 'You’re in' })).toBeVisible();
    for (const [i, who] of [p2, p3, p4].entries()) {
      await ok(await api('POST', `/competitions/${id}/entries`, { token: await freshToken(who), body: { postId: posts[i + 1] } }));
    }
    const entries = await entryRows(id);
    const entryOf = (who: Verified) => entries.find((e: any) => e.userId === who.userId).id as string;

    // Close by hand. Nothing is judged by the scheduler; voting never opens.
    expect([200, 201]).toContain((await api('POST', `/admin/competitions/${id}/close`, { token })).status);
    await page.goto(`/competitions/${id}`);
    await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Vote', exact: true })).toHaveCount(0);

    // Not ready until every entry has a score.
    const early = await api('POST', `/admin/competitions/${id}/mark-ready`, { token });
    expect([early.status, early.body.code]).toEqual([409, 'competition_scores_missing']);
    expect((await db().competition.findUniqueOrThrow({ where: { id } })).status).toBe('closed');
    const unknown = await api('PUT', `/admin/competitions/${id}/scores`, { token, body: { scores: [{ entryId: '00000000-0000-4000-8000-000000000000', score: 3 }] } });
    expect([unknown.status, unknown.body.code]).toEqual([400, 'competition_entry_not_found']);
    const set = await api('PUT', `/admin/competitions/${id}/scores`, {
      token,
      body: { scores: [{ entryId: entryOf(p1), score: 6 }, { entryId: entryOf(p2), score: 9 }, { entryId: entryOf(p3), score: 6 }, { entryId: entryOf(p4), score: 0 }] },
    });
    expect([set.status, set.body.changed]).toEqual([200, 4]);
    expect((await api('POST', `/admin/competitions/${id}/mark-ready`, { token })).status).toBe(200);
    expect((await db().competition.findUniqueOrThrow({ where: { id } })).status).toBe('judged');
    // Judged: players still see no results.
    expect((await api('GET', `/competitions/${id}`, { token: await freshToken(p1) })).body.results).toBeNull();
    expect((await api('POST', `/admin/competitions/${id}/publish`, { token })).status).toBe(200);

    const places = Object.fromEntries((await entryRows(id)).map((e: any) => [e.userId, e.rank]));
    // p1 and p3 tie on 6: the earlier entry (p1) places first.
    expect([places[p2.userId], places[p1.userId], places[p3.userId], places[p4.userId]]).toEqual([1, 2, 3, 4]);

    await page.goto(`/competitions/${id}`);
    await expect(page.getByText('You placed 2nd')).toBeVisible();
    await expect(page.getByText(text)).toBeVisible();
    const table = page.getByRole('table', { name: 'Results' });
    // Hand scored: no Votes and no Accuracy column.
    await expect(table.getByRole('columnheader')).toHaveText(['Rank', 'Player', 'Club', 'Score']);
    const body = table.locator('tbody tr');
    await expect(body).toHaveCount(4);
    for (const [i, [who, score]] of ([[p2, '9'], [p1, '6'], [p3, '6'], [p4, '0']] as const).entries()) {
      await expect(body.nth(i).locator('.lb-player__name-text')).toHaveText(who.username);
      await expect(body.nth(i).locator('td').last()).toHaveText(score);
    }
    await shot(page, 'e-results-custom-desktop');
    const other = await asUser(browser, p4);
    await other.page.goto(`/competitions/${id}`);
    await expect(other.page.getByText('You placed 4th')).toBeVisible();
    await other.close();
    expect(await db().pointsLedgerEntry.count({ where: { source: 'competition_result', refId: id } })).toBe(3);
    expect(await db().pointsLedgerEntry.count({ where: { source: 'competition_result', refId: id, userId: p4.userId } })).toBe(0);
  });

  test('a Custom Prediction: picks as usual, scores by hand, and an entry with no pick does not place', async ({ page, browser }) => {
    test.setTimeout(240_000);
    const [p1, p2, p3] = [await adult('cp1'), await adult('cp2'), await adult('cp3')];
    const home = `CustomJ Home ${RUN}`;
    const away = `CustomJ Away ${RUN}`;
    const ref = await seedMatch(`cpj-${(seq += 1)}`, home, away, from(8 * HOUR), {});
    const token = editor.token;
    const created = await api('POST', '/admin/competitions', {
      token,
      body: {
        name: label('Journey Custom Prediction'),
        type: 'prediction',
        mechanism: 'custom',
        customScoringText: 'Bonus points for the boldest pick.',
        entryBrief: 'Call the score.',
        opensAt: from(-HOUR).toISOString(),
        closesAt: from(3 * HOUR).toISOString(),
      },
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = created.body.id as string;
    expect((await api('POST', `/admin/competitions/${id}/fixtures`, { token, body: { matchIds: [ref] } })).status).toBeLessThan(300);
    expect((await api('POST', `/admin/competitions/${id}/open`, { token })).status).toBe(200);

    await signIn(page, p1);
    await page.goto(`/competitions/${id}/predict`);
    await page.getByRole('button', { name: 'Start your picks' }).click();
    const row = page.getByRole('listitem', { name: `${home} v ${away}` });
    await row.getByRole('spinbutton', { name: `${home} goals` }).fill('2');
    await row.getByRole('spinbutton', { name: `${away} goals` }).fill('1');
    await expect(row.getByText('Saved')).toBeVisible();
    // p2 picks through the API; p3 enters and picks nothing.
    const entry2 = await ok(await api('POST', `/competitions/${id}/entries`, { token: await freshToken(p2) }));
    await ok(await api('PUT', `/competitions/${id}/entries/${entry2.entryId}/predictions/${ref}`, { token: await freshToken(p2), body: { homeGoals: 0, awayGoals: 0 } }), [200, 201]);
    await ok(await api('POST', `/competitions/${id}/entries`, { token: await freshToken(p3) }));

    expect([200, 201]).toContain((await api('POST', `/admin/competitions/${id}/close`, { token })).status);
    const entries = await entryRows(id);
    const entryOf = (who: Verified) => entries.find((e: any) => e.userId === who.userId).id as string;
    await ok(await api('PUT', `/admin/competitions/${id}/scores`, { token, body: { scores: [{ entryId: entryOf(p1), score: 4 }, { entryId: entryOf(p2), score: 7 }, { entryId: entryOf(p3), score: 9 }] } }));
    expect((await api('POST', `/admin/competitions/${id}/mark-ready`, { token })).status).toBe(200);
    expect((await db().competition.findUniqueOrThrow({ where: { id } })).status).toBe('scored');
    expect((await api('POST', `/admin/competitions/${id}/publish`, { token })).status).toBe(200);

    await page.goto(`/competitions/${id}`);
    await expect(page.getByText('You placed 2nd')).toBeVisible();
    await expect(page.getByText('Bonus points for the boldest pick.')).toBeVisible();
    await expect(page.getByText('Your pick: 2–1')).toBeVisible();
    const table = page.getByRole('table', { name: 'Results' });
    await expect(table.getByRole('columnheader')).toHaveText(['Rank', 'Player', 'Club', 'Score']);
    await expect(table.locator('tbody tr .lb-player__name-text')).toHaveText([p2.username, p1.username]);
    const nobody = await asUser(browser, p3);
    await nobody.page.goto(`/competitions/${id}`);
    await expect(nobody.page.getByText('You entered but didn’t place.')).toBeVisible();
    await nobody.close();
    expect(await db().pointsLedgerEntry.count({ where: { source: 'competition_result', refId: id } })).toBe(2);
  });
});

// =========================================================================================================
test.describe('Mobile (390 px)', () => {
  test.use({ viewport: MOBILE });

  test('the picker, the confirm step, the vote page and the results fit the window, and the buttons are at least 44 px', async ({ page }) => {
    const who = await adult('mob');
    const enterId = await seedCompetition({ name: label('Mobile enter') });
    const text = take('mobile');
    await postFor(who, text);
    const voteId = await seedCompetition({ name: label('Mobile vote'), status: 'closed' });
    const a = await entrant(voteId, 'mva');
    await entrant(voteId, 'mvb');
    const resultsId = await seedCompetition({ name: label('Mobile results'), status: 'published', votingClosesAt: from(-3 * HOUR) });
    await seedEntry(resultsId, who, { postId: await postFor(who, take('mobile result')), rank: 1, score: 5 });
    const rival = await entrant(resultsId, 'mvr', { rank: 2, score: 3 });
    expect(rival.postId).toBeTruthy();

    await signIn(page, who);
    await page.goto(`/competitions/${enterId}/enter`);
    await expect(radio(page, text)).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(pickLabel(page, text), 44);
    await expectTapTargets(page.getByRole('link', { name: 'Write a new post' }), 44);
    await radio(page, text).check();
    await expectTapTargets(page.getByRole('button', { name: 'Continue' }), 44);
    await shot(page, 'e-enter-picker-mobile');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(page.getByRole('button', { name: 'Enter this post' }), 44);
    await expectTapTargets(page.getByRole('button', { name: 'Choose a different post' }), 44);

    await page.goto(`/competitions/${voteId}/vote`);
    await expect(voteButton(page, a.who)).toBeVisible();
    await expectNoSidewaysScroll(page);
    // "View post" is an inline text link (.competition-link) with no size set in the code, so it is not measured against 44 px.
    await expect(page.getByRole('link', { name: 'View post' }).first()).toBeVisible();
    await shot(page, 'e-vote-mobile');

    await page.goto(`/competitions/${resultsId}`);
    await expect(page.getByText('You placed 1st')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Results' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await shot(page, 'e-results-mobile');
  });

  // The vote button is its own test: the shared control is 40 px high (VoteToggle.css), below the 44 px rule.
  test('the Vote button is at least 44 px high', async ({ page }) => {
    const voteId = await seedCompetition({ name: label('Mobile vote tap'), status: 'closed' });
    const a = await entrant(voteId, 'mvt');
    const voter = await adult('mvtv');
    await signIn(page, voter);
    await page.goto(`/competitions/${voteId}/vote`);
    await expect(voteButton(page, a.who)).toBeVisible();
    await expectTapTargets(voteButton(page, a.who), 44);
  });
});
