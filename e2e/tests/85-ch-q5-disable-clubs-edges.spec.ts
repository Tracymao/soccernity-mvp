import { test, expect } from '@playwright/test';
import {
  api,
  db,
  dobForAge,
  linkPath,
  linkToken,
  uniqueEmail,
  userByEmail,
  verifiedAccount,
  waitForEmail,
  type Verified,
} from '../support/helpers';
import { USER_PASSWORD } from '../support/stack';
import {
  RUN,
  addClub,
  disable,
  enable,
  join,
  listedIds,
  logRows,
  member,
  memberCount,
  membershipCount,
  setDisabled,
} from '../support/clubs-q5';

// CH-Q5 task 3: edge cases.

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('a member of a disabled club saves other things, switches away, and cannot switch back', async () => {
  const old = await addClub(`Old Ground United ${RUN}`);
  const other = await addClub(`Other Ground United ${RUN}`);
  const who = await member('qfiveswitch', old.id);
  const profile = (body: unknown) => api('PATCH', `/users/${who.userId}`, { token: who.token, body });
  const represent = (clubId: string) => api('PATCH', `/users/${who.userId}/represented-club`, { token: who.token, body: { clubId } });
  expect((await profile({ preferredClubId: old.id })).status).toBe(200);
  expect((await represent(old.id)).status).toBe(200);
  await disable(old.id);

  // An unrelated change, with and without the unchanged club sent back by the form.
  expect((await profile({ bio: 'Left back' })).status).toBe(200);
  const resent = await profile({ bio: 'Left back, left foot', preferredClubId: old.id });
  expect(resent.status, JSON.stringify(resent.body)).toBe(200);
  expect(resent.body.preferredClubPage.id).toBe(old.id);

  // Switching to another club works.
  expect((await profile({ preferredClubId: other.id })).status).toBe(200);
  expect((await join(who, other.id)).status).toBe(200);
  expect((await represent(other.id)).status).toBe(200);

  // Switching back to the disabled one is refused both ways, and nothing is saved.
  const back = await profile({ preferredClubId: old.id, bio: 'should not save' });
  expect(back.status).toBe(400);
  expect(back.body.code).toBe('preferred_club_unknown');
  expect((await represent(old.id)).status).toBe(404);
  const row = await db().user.findUniqueOrThrow({ where: { id: who.userId } });
  expect([row.preferredClubId, row.representedClubId, row.bio]).toEqual([other.id, other.id, 'Left back, left foot']);

  // Leaving is still allowed; joining again is not.
  expect((await api('DELETE', `/clubs/${old.id}/join`, { token: who.token })).status).toBe(200);
  expect(await memberCount(old.id)).toBe(0);
  expect((await join(who, old.id)).status).toBe(404);
});

test('two clubs with one name in different leagues: only the enabled one is listed', async () => {
  const name = `Twin Harbour ${RUN}`;
  const off = await addClub(name, 'Coastal League');
  const on = await addClub(name, 'Inland League');
  await disable(off.id);
  const viewer = await verifiedAccount('qfivetwin', 33);
  expect(await listedIds(viewer.token, name)).toEqual([on.id]);
  const search = await api('GET', `/search?q=${encodeURIComponent(name)}&scope=clubs`);
  expect((search.body.items as Array<{ id: string }>).map((c) => c.id)).toEqual([on.id]);
  expect((await join(viewer, on.id)).status).toBe(200);
  expect((await join(viewer, off.id)).status).toBe(404);
});

test('disabled and enabled several times: one row, the same count, one entry per change', async () => {
  const club = await addClub(`Seesaw Town ${RUN}`);
  await member('qfiveseesaw', club.id);
  for (let i = 0; i < 4; i += 1) {
    await disable(club.id);
    await enable(club.id);
  }
  expect(await db().clubPage.count({ where: { name: club.name } })).toBe(1);
  const row = await db().clubPage.findUniqueOrThrow({ where: { id: club.id } });
  expect([row.disabledAt, row.memberCount, await membershipCount(club.id)]).toEqual([null, 1, 1]);
  expect((await logRows(club.id)).map((r) => r.action)).toEqual(['club.created', ...Array(4).fill(['club.disabled', 'club.enabled']).flat()]);
});

test('joins fired while the club is being disabled: every one is whole (in with the count, or out)', async () => {
  const fans: Verified[] = [];
  for (let i = 0; i < 6; i += 1) fans.push(await verifiedAccount(`qfiverace${'abcdef'[i]}`, 25));
  for (const delay of [0, 5, 15, 30]) {
    const club = await addClub(`Race Borough ${delay ? 'x'.repeat(delay / 5) : 'o'} ${RUN}`);
    const [joins] = await Promise.all([
      Promise.all(fans.map(async (f, i) => (await sleep(i * 4), join(f, club.id)))),
      sleep(delay).then(() => setDisabled(club.id, true)),
    ]);
    const joined = joins.filter((r) => r.status === 200).length;
    expect(joins.every((r) => r.status === 200 || r.status === 404), JSON.stringify(joins.map((r) => r.status))).toBe(true);
    expect(await membershipCount(club.id)).toBe(joined);
    expect(await memberCount(club.id)).toBe(joined);
  }
});

// The same race, made certain: the disable is held uncommitted while the join passes its "is it joinable" check, then
// commits before the join writes. The join must be refused; it must not land on a club that is already disabled.
test('a join that overlaps the disable is refused, never landed afterwards', async () => {
  const club = await addClub(`Overlap Borough ${RUN}`);
  const fan = await verifiedAccount('qfiveoverlap', 26);
  let release!: () => void;
  const released = new Promise<void>((r) => (release = r));
  let locked!: () => void;
  const isLocked = new Promise<void>((r) => (locked = r));
  const held = db().$transaction(
    async (tx: any) => {
      await tx.clubPage.update({ where: { id: club.id }, data: { disabledAt: new Date() } });
      locked();
      await released;
    },
    { timeout: 20_000 },
  );
  await isLocked;
  const joining = join(fan, club.id);
  await sleep(1_500);
  release();
  await held;
  const res = await joining;
  expect(res.status, JSON.stringify(res.body)).toBe(404);
  expect(await membershipCount(club.id)).toBe(0);
  expect(await memberCount(club.id)).toBe(0);
});

test('a club disabled between the sign-up form and the emailed link: the account is made without it', async () => {
  const club = await addClub(`Late Kickoff Wanderers ${RUN}`);
  const email = uniqueEmail('q5window');
  const signup = await api('POST', '/auth/register', {
    body: {
      email,
      password: USER_PASSWORD,
      displayName: 'Sam Latecomer',
      dateOfBirth: dobForAge(24).iso,
      countryCode: 'GB',
      clubId: club.id,
    },
  });
  expect(signup.status, JSON.stringify(signup.body)).toBe(202);
  await disable(club.id);

  const mail = await waitForEmail(email, 'signup-confirm');
  const done = await api('POST', '/auth/verify-email', { body: { token: linkToken(mail.data.link) } });
  expect(done.status, JSON.stringify(done.body)).toBe(200);
  // CH-H58: the answer carries one boolean saying the picked club is gone (nothing else about it, no personal data).
  expect(done.body).toEqual({ verified: true, nextStep: 'sign_in', clubUnavailable: true });
  const user = await userByEmail(email);
  expect(user).not.toBeNull();
  expect(user.preferredClubId).toBeNull();
  expect(await membershipCount(club.id)).toBe(0);
  expect(await memberCount(club.id)).toBe(0);
});

// CH-H58 (founder decision 2026-12-17): the screen the person lands on after confirming says so.
test('a club disabled before the emailed link is opened: the confirmed screen says the account was made without it', async ({ page }) => {
  const club = await addClub(`Late Whistle Rovers ${RUN}`);
  const email = uniqueEmail('q5note');
  const signup = await api('POST', '/auth/register', {
    body: {
      email,
      password: USER_PASSWORD,
      displayName: 'Robin Latecomer',
      dateOfBirth: dobForAge(24).iso,
      countryCode: 'GB',
      clubId: club.id,
    },
  });
  expect(signup.status, JSON.stringify(signup.body)).toBe(202);
  await disable(club.id);

  const mail = await waitForEmail(email, 'signup-confirm');
  await page.goto(linkPath(mail.data.link));
  await expect(page.getByRole('heading', { name: 'Your email is confirmed' })).toBeVisible();
  await expect(page.getByTestId('signup-club-unavailable')).toHaveText(
    'The club you picked isn’t available any more, so your account was made without one. You can choose a club in Settings.',
  );
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  expect((await userByEmail(email)).preferredClubId).toBeNull();
});

// CH-H58 (founder decision 2026-12-17): GET /clubs/:id says `disabled` (never the date), and a NEW club room is refused for
// a disabled club with the same 404 as an unknown club, even for a member; a room made before keeps working for its members.
test('a disabled club: GET /clubs/:id carries disabled, a new club room is refused, an existing room keeps working', async () => {
  const club = await addClub(`Closing Time Athletic ${RUN}`);
  const who = await member('qfiveroom', club.id);
  const outsider = await verifiedAccount('qfiveroomout');
  const outsiderToken = outsider.token;

  const before = await api('GET', `/clubs/${club.id}`, { token: who.token });
  expect(before.status).toBe(200);
  expect(before.body.disabled).toBe(false);

  const made = await api('POST', '/banter-rooms', {
    token: who.token,
    body: { name: `Before closing ${RUN}`, scopeType: 'club', scopeRef: club.id },
  });
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  const roomId = made.body.id as string;

  await disable(club.id);

  for (const token of [who.token, outsiderToken]) {
    const page = await api('GET', `/clubs/${club.id}`, { token });
    expect(page.status).toBe(200);
    expect(page.body.disabled).toBe(true);
    expect(JSON.stringify(page.body)).not.toMatch(/disabledAt/);
  }
  expect((await api('GET', `/clubs/${club.id}`, { token: who.token })).body.joined).toBe(true);
  expect((await api('GET', `/clubs/${club.id}`, { token: outsiderToken })).body.joined).toBe(false);

  const refused = await api('POST', '/banter-rooms', {
    token: who.token,
    body: { name: `After closing ${RUN}`, scopeType: 'club', scopeRef: club.id },
  });
  expect(refused.status).toBe(404);
  expect(refused.body.message).toBe('Club not found');
  const unknown = await api('POST', '/banter-rooms', {
    token: who.token,
    body: { name: `Nowhere ${RUN}`, scopeType: 'club', scopeRef: '00000000-0000-4000-8000-000000000000' },
  });
  expect(unknown.status).toBe(404);
  expect(unknown.body.message).toBe(refused.body.message);

  const stillThere = await api('GET', `/banter-rooms/${roomId}`, { token: who.token });
  expect(stillThere.status).toBe(200);
});
