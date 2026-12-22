import { test, expect } from '@playwright/test';
import { api, db } from '../support/helpers';
import {
  DESKTOP,
  MOBILE,
  RUN,
  adult,
  confirmedMinor,
  expectInsideWidth,
  expectNoSidewaysScroll,
  expectTapTargets,
  failOnce,
  pendingMinor,
  shot,
  signIn,
  type Verified,
} from '../support/q5-community';

// Q5 (92-a): Community Groups on the web. /groups (the way in), /groups/new and /groups/:groupId, in real Chrome against
// the real API, Postgres and Redis. Roles: signed out, adult, under-18 with consent (16 or 17: may create; under 16: may
// browse, join and leave but not create, Decision Log #346), and a restricted-pending minor (may read, refused every write).
// REAL: every request. STUBBED IN THE BROWSER: only the failed loads ("Try again"), which a healthy server cannot produce.
// Groups have no dialogs, so there is no focus-trap case on these screens.

let counter = 0;
const name = (label: string) => `Grp ${RUN} ${label} ${(counter += 1)}`;
const city = (label: string) => `Cityq ${RUN} ${label}`;

async function makeGroup(who: Verified, groupName: string, dimension: Record<string, string> = { city: city('default') }) {
  const res = await api('POST', '/community-groups', { token: who.token, body: { name: groupName, ...dimension } });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as { id: string; name: string; memberCount: number; joined: boolean };
}
const groupRow = (groupName: string) => db().communityGroup.findFirst({ where: { nameNormalized: groupName.trim().toLowerCase() } });
const memberRows = (groupId: string) => db().communityGroupMember.count({ where: { communityGroupId: groupId } });

async function joinViaApi(who: Verified, groupId: string) {
  const res = await api('POST', `/community-groups/${groupId}/join`, { token: who.token });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

test.describe('Community Groups: signed out', () => {
  test('every groups route asks a signed-out visitor to log in and never calls the groups API', async ({ page }) => {
    const calls: string[] = [];
    page.on('request', (r) => {
      if (r.url().startsWith('http://localhost:3100') && /\/community-groups/.test(r.url())) calls.push(r.url());
    });

    await page.goto('/groups');
    await expect(page.getByRole('status').filter({ hasText: 'Log in to browse Community Groups.' })).toBeVisible();

    await page.goto('/groups/new');
    const prompt = page.getByRole('status').filter({ hasText: 'Log in to create a group.' });
    await expect(prompt).toBeVisible();
    await expect(page.getByLabel('Group name')).toHaveCount(0);

    await page.goto('/groups/00000000-0000-4000-8000-000000000001');
    await expect(page.getByRole('status').filter({ hasText: 'Log in to view this group.' })).toBeVisible();
    await page.getByRole('status').getByRole('link', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/login$/);

    expect(calls, 'a signed-out visit must not call the groups API').toEqual([]);
  });
});

test.describe('Create a group', () => {
  let creator: Verified;
  test.beforeAll(async () => {
    creator = await adult('grpcreator');
  });

  test('the form: Create group stays disabled until the name and the value are filled, the type swaps the field, and Cancel leaves nothing behind', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await signIn(page, creator);
    await page.goto('/groups/new');

    await expect(page.getByRole('heading', { level: 1, name: 'Create a group' })).toBeVisible();
    await expect(page.getByText('No group photo or logo')).toBeVisible();
    const submit = page.getByRole('button', { name: 'Create group' });
    await expect(submit).toBeDisabled();
    await expect(page.getByRole('radio', { name: 'City' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByLabel('City (required)')).toBeVisible();

    const draft = name('draft');
    await page.getByLabel('Group name').fill('x');
    await page.getByLabel('City (required)').fill('Lagos');
    await expect(submit, 'a one-letter name is not enough').toBeDisabled();
    await page.getByLabel('Group name').fill(draft);
    await expect(submit).toBeEnabled();
    await page.getByLabel('City (required)').fill('   ');
    await expect(submit, 'a blank value is not enough').toBeDisabled();

    // Choosing another type swaps the field and clears what was typed.
    await page.getByLabel('City (required)').fill('Lagos');
    await page.getByRole('radio', { name: 'Position' }).click();
    await expect(page.getByRole('radio', { name: 'Position' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: 'City' })).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByLabel('Position (required)')).toHaveValue('');
    await expect(page.getByLabel('Position (required)')).toHaveAttribute('placeholder', 'e.g. Striker');
    await page.getByRole('radio', { name: 'Career track' }).click();
    await expect(page.getByLabel('Career track (required)')).toHaveAttribute('placeholder', 'e.g. Coaching');
    await shot(page, '92a-create-form-desktop');

    // The name box stops at 120 characters.
    await page.getByLabel('Group name').fill('');
    await page.getByLabel('Group name').pressSequentially('n'.repeat(130));
    expect(await page.getByLabel('Group name').inputValue()).toHaveLength(120);

    await page.getByLabel('Group name').fill(draft);
    await page.getByLabel('Career track (required)').fill('Coaching');
    await page.getByRole('link', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(/\/groups$/);
    expect(await groupRow(draft), 'Cancel must not create a group').toBeNull();

    await page.goto('/groups/new');
    await page.getByRole('link', { name: '← Community Groups' }).click();
    await expect(page).toHaveURL(/\/groups$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Community Groups' })).toBeVisible();
  });

  test('an adult creates a group by position: it opens on its own page with one member, Joined, and the right rows in the database', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await signIn(page, creator);
    await page.goto('/groups/new');
    const groupName = name('byposition');
    await page.getByLabel('Group name').fill(`  ${groupName}  `);
    await page.getByRole('radio', { name: 'Position' }).click();
    await page.getByLabel('Position (required)').fill('Striker');
    await page.getByRole('button', { name: 'Create group' }).click();

    await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1, name: groupName })).toBeVisible();
    await expect(page.getByText('Position · Striker', { exact: true })).toBeVisible();
    await expect(page.locator('.groups-detail__members')).toHaveText('1 member');
    await expect(page.getByText('✓ Joined')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Leave group' })).toHaveAttribute('aria-pressed', 'true');
    // The creator is the one roster row, and has no Follow button on their own row.
    const rows = page.locator('.groups-roster__row');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(creator.username);
    await expect(rows.first().getByRole('button')).toHaveCount(0);

    const row = await groupRow(groupName);
    expect(row).not.toBeNull();
    expect(row.name).toBe(groupName); // stored trimmed, as typed
    expect(row.positionPlayed).toBe('Striker');
    expect(row.city).toBeNull();
    expect(row.careerTrack).toBeNull();
    expect(row.createdById).toBe(creator.userId);
    expect(row.memberCount).toBe(1);
    expect(await memberRows(row.id)).toBe(1);
  });

  test('a duplicate name is refused with the server message (also in another letter case), and no second group appears', async ({ page }) => {
    const groupName = name('dupe');
    const first = await makeGroup(creator, groupName);
    await page.setViewportSize(DESKTOP);
    await signIn(page, creator);
    await page.goto('/groups/new');
    await page.getByLabel('Group name').fill(groupName.toUpperCase());
    await page.getByLabel('City (required)').fill('Abuja');
    await page.getByRole('button', { name: 'Create group' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'A Community Group with this name already exists' })).toBeVisible();
    await expect(page).toHaveURL(/\/groups\/new$/);
    await expect(page.getByRole('button', { name: 'Create group' })).toBeEnabled();
    expect(await db().communityGroup.count({ where: { nameNormalized: groupName.toLowerCase() } })).toBe(1);
    expect((await groupRow(groupName)).id).toBe(first.id);
  });

  test('the API refuses a group with no type, a one-letter name and a name over 120 characters, and writes nothing', async () => {
    const before = await db().communityGroup.count({ where: { createdById: creator.userId } });
    const noType = await api('POST', '/community-groups', { token: creator.token, body: { name: name('notype') } });
    const shortName = await api('POST', '/community-groups', { token: creator.token, body: { name: 'x', city: 'Lagos' } });
    const longName = await api('POST', '/community-groups', { token: creator.token, body: { name: 'n'.repeat(121), city: 'Lagos' } });
    const emptyValue = await api('POST', '/community-groups', { token: creator.token, body: { name: name('emptyvalue'), city: '' } });
    for (const res of [noType, shortName, longName, emptyValue]) expect(res.status, JSON.stringify(res.body)).toBe(400);
    const signedOut = await api('POST', '/community-groups', { body: { name: name('anon'), city: 'Lagos' } });
    expect(signedOut.status).toBe(401);
    expect(await db().communityGroup.count({ where: { createdById: creator.userId } })).toBe(before);
  });
});

test.describe('Create and join by role', () => {
  test('a restricted-pending minor can read a group but is refused create, join and leave, with a link to the consent status', async ({ page }) => {
    const owner = await adult('grpowner1');
    const target = await makeGroup(owner, name('pendingtarget'));
    const pending = await pendingMinor('grppending', 15);
    const before = await db().communityGroup.count();

    // API: reads are open, every write is refused with the consent code.
    expect((await api('GET', `/community-groups/${target.id}`, { token: pending.token })).status).toBe(200);
    expect((await api('GET', '/community-groups', { token: pending.token })).status).toBe(200);
    const create = await api('POST', '/community-groups', { token: pending.token, body: { name: name('pendingmade'), city: 'Lagos' } });
    expect(create.status).toBe(403);
    expect(create.body.code).toBe('guardian_consent_pending');
    const join = await api('POST', `/community-groups/${target.id}/join`, { token: pending.token });
    expect(join.status).toBe(403);
    expect(join.body.code).toBe('guardian_consent_pending');
    expect((await api('DELETE', `/community-groups/${target.id}/join`, { token: pending.token })).status).toBe(403);

    await page.setViewportSize(DESKTOP);
    await signIn(page, pending);

    // Create: the page words the refusal and links to the status page.
    await page.goto('/groups/new');
    await page.getByLabel('Group name').fill(name('pendingui'));
    await page.getByLabel('City (required)').fill('Lagos');
    await page.getByRole('button', { name: 'Create group' }).click();
    const createAlert = page.getByRole('alert').filter({ hasText: 'Your account is awaiting guardian consent, so you can’t create a group yet.' });
    await expect(createAlert).toBeVisible();
    await expect(createAlert.getByRole('link', { name: 'Check your consent status' })).toHaveAttribute('href', '/guardian-consent');

    // The group page: readable, roster is the quiet line, Join is refused with the same notice.
    await page.goto(`/groups/${target.id}`);
    await expect(page.getByRole('heading', { level: 1, name: target.name })).toBeVisible();
    await expect(page.getByText('Join this group to see its members.')).toBeVisible();
    await page.getByRole('button', { name: 'Join group' }).click();
    const joinAlert = page.getByRole('alert').filter({ hasText: 'Your account is awaiting guardian consent, so you can’t join a group yet.' });
    await expect(joinAlert).toBeVisible();
    await expect(joinAlert.getByRole('link', { name: 'Check your consent status' })).toHaveAttribute('href', '/guardian-consent');
    await expect(page.getByRole('button', { name: 'Join group' })).toBeEnabled();

    expect(await db().communityGroup.count(), 'nothing may be created after the refusals').toBe(before);
    expect(await db().communityGroupMember.count({ where: { userId: pending.userId } })).toBe(0);
    expect((await groupRow(target.name)).memberCount).toBe(1);
  });

  test('an under-16 with consent may browse, join and leave but not create (the page says so in the plain under-16 line)', async ({ page }) => {
    const owner = await adult('grpowner2');
    const target = await makeGroup(owner, name('u16target'));
    const kid = await confirmedMinor('grpunder16', 15);
    const before = await db().communityGroup.count();

    const create = await api('POST', '/community-groups', { token: kid.token, body: { name: name('u16made'), city: 'Lagos' } });
    expect(create.status).toBe(403);
    expect(create.body.code).toBe('under_16_restricted');

    await page.setViewportSize(DESKTOP);
    await signIn(page, kid);
    await page.goto('/groups/new');
    await page.getByLabel('Group name').fill(name('u16ui'));
    await page.getByLabel('City (required)').fill('Lagos');
    await page.getByRole('button', { name: 'Create group' }).click();
    await expect(page.getByRole('alert').filter({ hasText: "This isn't available for your account yet." })).toBeVisible();
    expect(await db().communityGroup.count()).toBe(before);

    await page.goto(`/groups/${target.id}`);
    await page.getByRole('button', { name: 'Join group' }).click();
    await expect(page.getByRole('button', { name: 'Leave group' })).toBeVisible();
    await expect(page.locator('.groups-detail__members')).toHaveText('2 members');
    expect(await db().communityGroupMember.count({ where: { userId: kid.userId, communityGroupId: target.id } })).toBe(1);
    await page.getByRole('button', { name: 'Leave group' }).click();
    await expect(page.getByRole('button', { name: 'Join group' })).toBeVisible();
    expect(await db().communityGroupMember.count({ where: { userId: kid.userId, communityGroupId: target.id } })).toBe(0);
    expect((await groupRow(target.name)).memberCount).toBe(1);
  });

  test('a 17-year-old with consent may create a group', async ({ page }) => {
    const teen = await confirmedMinor('grpteen', 17);
    await page.setViewportSize(DESKTOP);
    await signIn(page, teen);
    await page.goto('/groups/new');
    const groupName = name('teenmade');
    await page.getByLabel('Group name').fill(groupName);
    await page.getByLabel('City (required)').fill('Kano');
    await page.getByRole('button', { name: 'Create group' }).click();
    await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1, name: groupName })).toBeVisible();
    expect((await groupRow(groupName)).createdById).toBe(teen.userId);
  });
});

test.describe('A group page: join, leave and the members-only roster', () => {
  test('before joining the roster is one quiet line; joining shows the list; leaving brings the line back, and the database follows', async ({ page }) => {
    const owner = await adult('grpjoinowner');
    const joiner = await adult('grpjoiner');
    const group = await makeGroup(owner, name('joinleave'), { careerTrack: 'Coaching' });

    // The API holds the same line: a non-member is refused the roster with the code the page reads.
    const refused = await api('GET', `/community-groups/${group.id}/members`, { token: joiner.token });
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('group_members_only');
    expect(refused.body.message).toBe('Join this group to see its members.');
    expect((await api('GET', `/community-groups/${group.id}/members`, { token: owner.token })).status).toBe(200);
    expect((await api('GET', `/community-groups/${group.id}/members`)).status).toBe(401);

    await page.setViewportSize(DESKTOP);
    await signIn(page, joiner);
    await page.goto(`/groups/${group.id}`);
    await expect(page.getByRole('heading', { level: 1, name: group.name })).toBeVisible();
    await expect(page.getByText('Career track · Coaching', { exact: true })).toBeVisible();
    await expect(page.locator('.groups-detail__members')).toHaveText('1 member');
    await expect(page.getByText('✓ Joined')).toHaveCount(0);
    await expect(page.getByText('Join this group to see its members.')).toBeVisible();
    await expect(page.locator('.groups-roster__row')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Join group' })).toHaveAttribute('aria-pressed', 'false');
    await shot(page, '92a-group-not-joined-desktop');

    await page.getByRole('button', { name: 'Join group' }).click();
    await expect(page.getByRole('button', { name: 'Leave group' })).toBeVisible();
    await expect(page.getByText('✓ Joined')).toBeVisible();
    await expect(page.locator('.groups-detail__members')).toHaveText('2 members');
    await expect(page.locator('.groups-section__count')).toHaveText('2 members');
    await expect(page.getByText('Join this group to see its members.')).toHaveCount(0);
    const rows = page.locator('.groups-roster__row');
    await expect(rows).toHaveCount(2);
    await expect(rows.filter({ hasText: owner.username })).toHaveCount(1);
    // Own row: no Follow button. The owner's row: a Follow button.
    await expect(rows.filter({ hasText: joiner.username }).getByRole('button')).toHaveCount(0);
    expect(await memberRows(group.id)).toBe(2);
    expect((await groupRow(group.name)).memberCount).toBe(2);
    await shot(page, '92a-group-joined-desktop');

    // Follow from the roster, and the follow is real.
    const ownerRow = rows.filter({ hasText: owner.username });
    await ownerRow.getByRole('button', { name: 'Follow' }).click();
    await expect(ownerRow.getByRole('button', { name: 'Following' })).toBeVisible();
    expect(await db().follow.count({ where: { followerId: joiner.userId, followeeId: owner.userId } })).toBe(1);

    // The state survives a reload (it comes from the server).
    await page.reload();
    await expect(page.getByRole('button', { name: 'Leave group' })).toBeVisible();
    await expect(page.locator('.groups-roster__row')).toHaveCount(2);

    await page.getByRole('button', { name: 'Leave group' }).click();
    await expect(page.getByRole('button', { name: 'Join group' })).toBeVisible();
    await expect(page.getByText('Join this group to see its members.')).toBeVisible();
    await expect(page.locator('.groups-roster__row')).toHaveCount(0);
    await expect(page.locator('.groups-detail__members')).toHaveText('1 member');
    await expect(page.getByText('✓ Joined')).toHaveCount(0);
    expect(await memberRows(group.id)).toBe(1);
    expect((await groupRow(group.name)).memberCount).toBe(1);
  });

  test('join and leave are safe to repeat through the API (the count never drifts), and a missing group is a 404', async () => {
    const owner = await adult('grpidemowner');
    const person = await adult('grpidem');
    const group = await makeGroup(owner, name('idempotent'));
    await joinViaApi(person, group.id);
    await joinViaApi(person, group.id);
    expect((await groupRow(group.name)).memberCount).toBe(2);
    expect(await memberRows(group.id)).toBe(2);
    for (let i = 0; i < 2; i += 1) {
      const left = await api('DELETE', `/community-groups/${group.id}/join`, { token: person.token });
      expect(left.status).toBe(200);
      expect(left.body).toMatchObject({ groupId: group.id, joined: false, memberCount: 1 });
    }
    expect((await groupRow(group.name)).memberCount).toBe(1);
    const missing = '00000000-0000-4000-8000-0000000000aa';
    expect((await api('POST', `/community-groups/${missing}/join`, { token: person.token })).status).toBe(404);
    expect((await api('DELETE', `/community-groups/${missing}/join`, { token: person.token })).status).toBe(404);
    expect((await api('GET', `/community-groups/${missing}`, { token: person.token })).status).toBe(404);
    expect((await api('GET', `/community-groups/${missing}/members`, { token: person.token })).status).toBe(404);
  });

  test('the roster pages by 20: "Load more members" appends the 21st and then goes away', async ({ page }) => {
    test.setTimeout(300_000);
    const owner = await adult('grprosterowner');
    const group = await makeGroup(owner, name('bigroster'));
    // The owner plus 20 joiners = 21 members. Made in small parallel batches to keep the setup short.
    const joiners: Verified[] = [];
    for (let batch = 0; batch < 4; batch += 1) {
      const made = await Promise.all(Array.from({ length: 5 }, (_, i) => adult(`grproster${batch}${'abcde'[i]}`)));
      joiners.push(...made);
    }
    for (const j of joiners) await joinViaApi(j, group.id);
    expect(await memberRows(group.id)).toBe(21);

    await page.setViewportSize(DESKTOP);
    await signIn(page, owner);
    await page.goto(`/groups/${group.id}`);
    await expect(page.locator('.groups-detail__members')).toHaveText('21 members');
    await expect(page.locator('.groups-roster__row')).toHaveCount(20);
    await page.getByRole('button', { name: 'Load more members' }).click();
    await expect(page.locator('.groups-roster__row')).toHaveCount(21);
    await expect(page.getByRole('button', { name: 'Load more members' })).toHaveCount(0);
  });
});

test.describe('Group page and list: not found and load errors', () => {
  let person: Verified;
  test.beforeAll(async () => {
    person = await adult('grpstates');
  });

  test('a missing group (a real id that no group has, and junk) shows "Group not found" with a way back', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await signIn(page, person);
    for (const id of ['00000000-0000-4000-8000-0000000000bb', 'not-a-group']) {
      await page.goto(`/groups/${id}`);
      const status = page.getByRole('status').filter({ hasText: 'Group not found.' });
      await expect(status).toBeVisible();
      await status.getByRole('link', { name: 'Back to all groups' }).click();
      await expect(page).toHaveURL(/\/groups$/);
    }
  });

  test('a failed group load says so, "Try again" repeats the request, and the page then shows the group', async ({ page }) => {
    const group = await makeGroup(person, name('groupretry'));
    await page.setViewportSize(DESKTOP);
    await signIn(page, person);
    await failOnce(page, new RegExp(`/community-groups/${group.id}$`));
    await page.goto(`/groups/${group.id}`);
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this group. Please try again shortly.' })).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { level: 1, name: group.name })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('a failed roster load shows its own "Try again" under Members and leaves the rest of the page alone', async ({ page }) => {
    const group = await makeGroup(person, name('membersretry'));
    await page.setViewportSize(DESKTOP);
    await signIn(page, person);
    await failOnce(page, new RegExp(`/community-groups/${group.id}/members`));
    await page.goto(`/groups/${group.id}`);
    await expect(page.getByRole('heading', { level: 1, name: group.name })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this group’s members.' })).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('.groups-roster__row')).toHaveCount(1);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('a failed list load says so and "Try again" brings the groups back', async ({ page }) => {
    const group = await makeGroup(person, name('listretry'), { city: city('listretry') });
    await page.setViewportSize(DESKTOP);
    await signIn(page, person);
    await failOnce(page, /\/community-groups(\?[^/]*)?$/);
    await page.goto('/groups');
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load groups. Please try again shortly.' })).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.getByLabel('1 · City').fill(city('listretry'));
    await expect(page.getByRole('link', { name: new RegExp(group.name) })).toBeVisible();
  });
});

test.describe('The groups list (the way into a group)', () => {
  test('filters by one dimension, shows the empty and no-match lines, resets, searches by name, and pages by 20', async ({ page }) => {
    test.setTimeout(180_000);
    const owner = await adult('grplist');
    const unique = city('filters');
    const names: string[] = [];
    for (let i = 0; i < 21; i += 1) {
      const n = name(`listed${String(i).padStart(2, '0')}`);
      names.push(n);
      await makeGroup(owner, n, { city: unique });
    }
    const odd = name('oddposition');
    await makeGroup(owner, odd, { positionPlayed: `Posq ${RUN}` });

    await page.setViewportSize(DESKTOP);
    await signIn(page, owner);
    await page.goto('/groups');
    await expect(page.getByRole('heading', { level: 1, name: 'Community Groups' })).toBeVisible();
    await expect(page.getByRole('link', { name: '+ Create a group' })).toHaveAttribute('href', '/groups/new');

    // One dimension: 21 groups in the city -> 20 cards and "Load more" -> 21 and no button.
    await page.getByLabel('1 · City').fill(unique);
    await expect(page.locator('.groups-filterbar__chips .groups-chip', { hasText: `City · ${unique}` })).toBeVisible();
    const cards = page.locator('a.groups-card');
    await expect(cards).toHaveCount(20);
    await page.getByRole('button', { name: 'Load more' }).click();
    await expect(cards).toHaveCount(21);
    await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0);
    // A card shows the monogram's letter, the name, the badge and the member line.
    const first = page.getByRole('link', { name: new RegExp(names[0]) });
    await expect(first).toContainText('City · ' + unique);
    await expect(first).toContainText('1 member');

    // Name search (client side, over what is loaded).
    await page.getByLabel('Search groups by name').fill(names[3]);
    await expect(cards).toHaveCount(1);
    await page.getByLabel('Search groups by name').fill(`no such group ${RUN}`);
    await expect(page.getByRole('status').filter({ hasText: 'No groups match that name.' })).toBeVisible();
    await page.getByLabel('Search groups by name').fill('');

    // A filter nobody has: the one-dimension empty state and its link.
    await page.getByLabel('1 · City').fill(`Nowhere ${RUN}`);
    await expect(page.getByText(`No groups in Nowhere ${RUN} yet`)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Create the first group' })).toHaveAttribute('href', '/groups/new');
    // Two filters with no result: the "more than one" state.
    await page.getByLabel('2 · Position played').fill(`Posq ${RUN}`);
    await expect(page.getByText('No groups match those filters')).toBeVisible();
    // Reset puts everything back.
    await page.getByRole('button', { name: 'Reset filters' }).first().click();
    await expect(page.getByLabel('1 · City')).toHaveValue('');
    await expect(page.getByLabel('2 · Position played')).toHaveValue('');

    // The position group is found by its own filter, and a card opens its page.
    await page.getByLabel('2 · Position played').fill(`Posq ${RUN}`);
    await expect(cards).toHaveCount(1);
    await cards.first().click();
    await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1, name: odd })).toBeVisible();
  });
});

test.describe('Mobile (390px)', () => {
  test('the list, the create form and a group page fit the window, with 44px+ controls where the code sets them', async ({ page }) => {
    const owner = await adult('grpmobile');
    const other = await adult('grpmobilejoin');
    const group = await makeGroup(owner, name('mobile'), { city: city('mobile') });
    await page.setViewportSize(MOBILE);

    await signIn(page, other);
    await page.goto('/groups');
    await expect(page.getByRole('heading', { level: 1, name: 'Community Groups' })).toBeVisible();
    await page.getByLabel('1 · City').fill(city('mobile'));
    await expect(page.getByRole('link', { name: new RegExp(group.name) })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectInsideWidth(page.getByRole('link', { name: '+ Create a group' }), MOBILE.width);
    await expectInsideWidth(page.locator('a.groups-card').first(), MOBILE.width);
    await shot(page, '92a-list-mobile');

    await page.goto('/groups/new');
    await expect(page.getByRole('heading', { level: 1, name: 'Create a group' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectTapTargets(page.getByRole('radio'), 44);
    await expectTapTargets(page.getByRole('button', { name: 'Create group' }), 44);
    await expectTapTargets(page.getByRole('link', { name: 'Cancel' }), 44);
    await expectInsideWidth(page.getByRole('button', { name: 'Create group' }), MOBILE.width);
    await shot(page, '92a-create-mobile');

    await page.goto(`/groups/${group.id}`);
    await expect(page.getByRole('heading', { level: 1, name: group.name })).toBeVisible();
    const join = page.getByRole('button', { name: 'Join group' });
    await expectTapTargets(join, 44);
    const box = await join.boundingBox();
    expect(box!.width, 'the Join button is full width on a phone').toBeGreaterThan(MOBILE.width * 0.7);
    await expectNoSidewaysScroll(page);
    await join.click();
    await expect(page.getByRole('button', { name: 'Leave group' })).toBeVisible();
    await expectTapTargets(page.getByRole('button', { name: 'Leave group' }), 44);
    await expect(page.locator('.groups-roster__row')).toHaveCount(2);
    await expectTapTargets(page.locator('.groups-roster__row').filter({ hasText: owner.username }).getByRole('button'), 40);
    await expectNoSidewaysScroll(page);
    await shot(page, '92a-group-joined-mobile');
  });
});
