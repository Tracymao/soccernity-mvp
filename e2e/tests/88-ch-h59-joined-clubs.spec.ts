import { test, expect } from '@playwright/test';
import { api, db, loginViaUi, verifiedAccount, type Verified } from '../support/helpers';
import { RUN, addClub, disable, join, type Club } from '../support/clubs-q5';

// CH-H59: GET /clubs/joined, Settings > Club representation showing every joined club (no 400-club limit), the Bants
// "Create a room" club list, and the club page roster refreshing on Join and Leave. Real Chrome, real API, Postgres.
//
// The catalogue is padded with more than 450 invented clubs, and the fan joins one at the very end of the alphabet (so it
// is far past the 400th name, where the old 20-page walk stopped) and one that staff disable after the fan joined.

test.describe.configure({ mode: 'serial' });

const FILLER = 470;

let late: Club; // enabled, last by name
let dormant: Club; // joined, then disabled by staff
let left: Club; // joined, then left
let elsewhere: Club; // only the other person belongs
let fan: Verified;
let other: Verified;

async function clubsBefore(name: string): Promise<number> {
  return db().clubPage.count({ where: { name: { lt: name } } });
}

test.describe('CH-H59 joined clubs', () => {
  test.beforeAll(async () => {
    await db().clubPage.createMany({
      data: Array.from({ length: FILLER }, (_, n) => ({
        name: `Aldermoor ${RUN} ${String(n).padStart(3, '0')}`,
        league: 'Filler League',
        country: 'Valoria',
      })),
    });
    late = await addClub(`Zzyzx Rangers ${RUN}`);
    dormant = await addClub(`Zzyzy Dormant ${RUN}`);
    left = await addClub(`Marlowe Left ${RUN}`);
    elsewhere = await addClub(`Nethermere Elsewhere ${RUN}`);

    fan = await verifiedAccount('h59fan');
    other = await verifiedAccount('h59other');
    for (const club of [late, dormant, left]) {
      const res = await join(fan, club.id);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
    }
    expect((await api('DELETE', `/clubs/${left.id}/join`, { token: fan.token })).status).toBe(200);
    expect((await join(other, elsewhere.id)).status).toBe(200);
    await disable(dormant.id);
  });

  test('the setup puts both clubs far past the 400th name, where the old walk of GET /clubs stopped', async () => {
    expect(await clubsBefore(late.name)).toBeGreaterThan(450);
    expect(await clubsBefore(dormant.name)).toBeGreaterThan(450);
  });

  test('GET /clubs/joined: 401 with no token; returns exactly the caller\'s clubs, disabled one included, by name', async () => {
    expect((await api('GET', '/clubs/joined')).status).toBe(401);

    const res = await api('GET', '/clubs/joined', { token: fan.token });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    // Not read as a club id by GET /clubs/:id: the answer is a list, not a 404 or 400.
    const items = res.body.items as Array<{ id: string; name: string; joined: boolean; disabled: boolean }>;
    expect(items.map((c) => c.id)).toEqual([late.id, dormant.id]);
    expect(items.map((c) => c.name)).toEqual([...items.map((c) => c.name)].sort());
    expect(items.map((c) => [c.joined, c.disabled])).toEqual([
      [true, false],
      [true, true],
    ]);
    expect(JSON.stringify(res.body)).not.toContain('disabledAt');
    // The club the fan left and the club only someone else belongs to are not there.
    expect(items.some((c) => c.id === left.id || c.id === elsewhere.id)).toBe(false);

    const theirs = await api('GET', '/clubs/joined', { token: other.token });
    expect((theirs.body.items as Array<{ id: string }>).map((c) => c.id)).toEqual([elsewhere.id]);
  });

  test('Settings, Club representation lists both clubs and saves the late-alphabet one', async ({ page }) => {
    await loginViaUi(page, fan.email);
    await page.waitForURL((url) => !/\/login$/.test(url.pathname));
    await page.goto('/settings/account/club-representation');

    const group = page.getByRole('radiogroup', { name: 'Clubs you have joined' });
    await expect(group.getByRole('radio')).toHaveCount(2);
    await expect(page.getByText("You haven't joined any club pages yet.")).toHaveCount(0);
    await expect(group.getByRole('radio', { name: new RegExp(late.name) })).toBeVisible();
    await expect(group.getByRole('radio', { name: new RegExp(dormant.name) })).toBeVisible();

    await group.getByRole('radio', { name: new RegExp(late.name) }).check();
    await page.getByRole('button', { name: 'Save represented club' }).click();
    await expect(page.getByText(`Saved. You now represent ${late.name}.`)).toBeVisible();

    const row = await db().user.findUniqueOrThrow({ where: { id: fan.userId }, select: { representedClubId: true } });
    expect(row.representedClubId).toBe(late.id);
  });

  test('Bants "Create a room" offers the late-alphabet club (not the one the fan left, nor the disabled one)', async ({ page }) => {
    await loginViaUi(page, fan.email);
    await page.waitForURL((url) => !/\/login$/.test(url.pathname));
    await page.goto('/banter');
    await page.getByRole('button', { name: 'Create a room' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Create a topic' })).toBeVisible();
    await dialog.getByLabel('Scope').selectOption('club');
    const clubSelect = dialog.getByLabel('Club', { exact: true });
    await expect(clubSelect.locator('option', { hasText: late.name })).toHaveCount(1);
    await expect(clubSelect.locator('option', { hasText: left.name })).toHaveCount(0);
    await expect(clubSelect.locator('option', { hasText: dormant.name })).toHaveCount(0);
    await expect(clubSelect.locator('option', { hasText: elsewhere.name })).toHaveCount(0);
  });

  test('the club page roster is replaced by the members-only line on Leave and returns on Join, without a reload', async ({ page }) => {
    await loginViaUi(page, fan.email);
    await page.waitForURL((url) => !/\/login$/.test(url.pathname));
    await page.goto(`/clubs/${late.id}`);

    const roster = page.locator('.clubs-roster');
    await expect(roster.getByText(fan.username, { exact: true })).toBeVisible();

    const gone = page.waitForResponse((r) => r.url().includes(`/clubs/${late.id}/members`) && r.request().method() === 'GET');
    await page.getByRole('button', { name: 'Leave' }).click();
    await gone;
    await expect(page.getByRole('button', { name: 'Join' })).toBeVisible();
    await expect(page.locator('.clubs-roster').getByText(fan.username, { exact: true })).toHaveCount(0);
    // Decision Log #954 / register Section 495 A: the member list is for members, so after Leave the page shows one quiet line.
    await expect(page.getByText('Join this club to see its members.')).toBeVisible();
    await expect(page.locator('.clubs-roster')).toHaveCount(0);

    await page.getByRole('button', { name: 'Join' }).click();
    await expect(page.getByText('Join this club to see its members.')).toHaveCount(0);
    await expect(page.locator('.clubs-roster').getByText(fan.username, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Leave' })).toBeVisible();
  });
});
