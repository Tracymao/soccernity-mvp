import { test, expect } from '@playwright/test';
import { api, db, me, registerViaApi, verifiedAccount, type Verified } from '../support/helpers';
import { addClub } from '../support/clubs-q5';
import {
  CONTACT_LIMIT_ESTABLISHED,
  CONTACT_LIMIT_NEW,
  DESKTOP,
  MOBILE,
  ageAccount,
  contactApprovedFollow,
  contactAsk,
  contactClear,
  contactCount,
  contactCreateGroup,
  contactFollow,
  contactIds,
  contactJoinClub,
  contactJoinGroup,
  contactProfile,
  contactRename,
  contactSetCount,
  contactTag,
  expectNoSidewaysScroll,
  signedInPage,
} from '../support/q4-account';

// Q4: who is shown a minor's guardian contact, and the one daily count of DIFFERENT under-18 people an adult account is
// shown (50 for an account under 28 days old, 200 after), shared by the guardian contact, the club and Community Group
// member lists and other people's follower lists (Decision Log #954, register Section 495). People search is not one of
// them: it shows an adult no under-18 at all (founder decision 2026-12-24).
// Since Decision Log #1063 the contact itself is shown only to someone who follows the minor or has asked to (contactAsk).
//
// The count is checked with a handful of minors and a short helper that sets the viewer's counter (support/q4-account.ts,
// contactSetCount): the counter is put one below the ceiling, so the next different person is the last one shown and the
// one after is left out. Nothing here makes fifty accounts.
//
// Names are letters only. Minors get a suffix that sorts FIRST ("b..") and adults one that sorts last ("x.."), because
// every list is ordered by username, so a page of the roster starts with the under-18 people.

const TAG = contactTag(8);
const name = (suffix: string) => `${TAG}${suffix}`;

interface World {
  clubId: string;
  groupId: string;
  viewer: Verified; // an adult, new account, member of the club and the group
  second: Verified; // another adult member
  x: Verified; // an adult whom the minors follow
  minors: Verified[]; // m1..m3, confirmed, 15 years old, members, follow x and follow viewer
  minorViewer: Verified; // an under-18 member who looks at the lists
}
let w: World;
const fresh = async (who: Verified): Promise<Verified> => ({ ...who, token: (await me(who)).token });

test.describe.serial('Q4 k: the guardian contact and the daily count of under-18 people', () => {
  test.beforeAll(async () => {
    test.setTimeout(300_000);
    const club = await addClub(`Q4K Club ${TAG}`);
    const viewer = await verifiedAccount('kviewer', 30);
    const second = await verifiedAccount('ksecond', 30);
    const x = await verifiedAccount('kx', 30);
    const minors: Verified[] = [];
    for (const label of ['km1', 'km2', 'km3']) minors.push(await verifiedAccount(label, 15));
    const minorViewer = await verifiedAccount('kmv', 16);
    await contactRename(viewer.userId, name('xb'));
    await contactRename(second.userId, name('xd'));
    await contactRename(x.userId, name('xg'));
    await contactRename(minors[0].userId, name('bb'));
    await contactRename(minors[1].userId, name('bd'));
    await contactRename(minors[2].userId, name('bg'));
    await contactRename(minorViewer.userId, name('bj'));
    const groupId = await contactCreateGroup(x, `Q4K Group ${TAG}`);
    for (const who of [viewer, second, x, ...minors, minorViewer]) {
      await contactJoinClub(who, club.id);
      if (who.userId !== x.userId) await contactJoinGroup(who, groupId);
    }
    // The under-18 people follow x and the viewer (an under-18 account follows anyone directly, no request).
    for (const m of [...minors, minorViewer]) {
      expect((await contactFollow(m, x.userId)).status).toBe(200);
      expect((await contactFollow(m, viewer.userId)).status).toBe(200);
    }
    // The viewer has asked to follow the three minors; the under-18 viewer follows them directly.
    await contactAsk(viewer, ...minors);
    await contactAsk(minorViewer, ...minors);
    w = { clubId: club.id, groupId, viewer, second, x, minors, minorViewer };
  });

  test('k0: a viewer who has not asked to follow is shown no guardian contact and nothing is counted; asking shows it', async () => {
    const v = await verifiedAccount('kstranger', 30);
    const m1 = w.minors[0];
    const stranger = await contactProfile(v, m1.userId);
    expect(stranger.status).toBe(200);
    expect(stranger.body.guardianContact).toBeNull();
    expect(await contactCount(v.userId)).toBe(0);
    await contactAsk(v, m1);
    const asked = await contactProfile(v, m1.userId);
    expect(asked.body.followRequested).toBe(true);
    expect(asked.body.guardianContact).toEqual({ label: 'Guardian contact', email: m1.guardianEmail });
  });

  test('k1: a verified adult with a username is shown the guardian contact, once counted, and again without a second count', async () => {
    const viewer = await fresh(w.viewer);
    await contactClear(viewer.userId);
    const m1 = w.minors[0];
    const first = await contactProfile(viewer, m1.userId);
    expect(first.status).toBe(200);
    expect(first.body.guardianContact).toEqual({ label: 'Guardian contact', email: m1.guardianEmail });
    expect(await contactCount(viewer.userId)).toBe(1);
    const again = await contactProfile(viewer, m1.userId);
    expect(again.body.guardianContact).toEqual({ label: 'Guardian contact', email: m1.guardianEmail });
    expect(await contactCount(viewer.userId), 'the same person again is not counted twice').toBe(1);
    // An adult's profile never carries one.
    expect((await contactProfile(viewer, w.x.userId)).body.guardianContact).toBeNull();
  });

  test('k2: a viewer with no username is shown no guardian contact, the rest of the profile is the same, and nothing is counted', async () => {
    const noName = await registerViaApi({ age: 30, label: 'knoname' });
    const viewer = await fresh(w.viewer);
    await contactClear(viewer.userId);
    const m1 = w.minors[0];
    const shown = await contactProfile(viewer, m1.userId);
    const noNameToken = { token: (await me(noName)).token };
    await contactAsk(noNameToken, m1);
    const refused = await contactProfile(noNameToken, m1.userId);
    expect(refused.status).toBe(200);
    expect(refused.body.guardianContact).toBeNull();
    expect(shown.body.guardianContact).not.toBeNull();
    // Same keys, same public name: nothing in the answer says why.
    expect(Object.keys(refused.body).sort()).toEqual(Object.keys(shown.body).sort());
    expect(refused.body.publicName).toBe(shown.body.publicName);
    expect(await contactCount(noName.userId)).toBe(0);
  });

  test('k3: a viewer whose email is not verified is shown none, and it comes back on the next request once verified', async () => {
    const v = await verifiedAccount('kunver', 30);
    const m1 = w.minors[0];
    await contactAsk(v, m1);
    expect((await contactProfile(v, m1.userId)).body.guardianContact).not.toBeNull();
    await db().user.update({ where: { id: v.userId }, data: { verificationStatus: 'unverified' } });
    const refused = await contactProfile(v, m1.userId);
    expect(refused.status).toBe(200);
    expect(refused.body.guardianContact).toBeNull();
    await db().user.update({ where: { id: v.userId }, data: { verificationStatus: 'verified' } });
    expect((await contactProfile(v, m1.userId)).body.guardianContact).not.toBeNull();
  });

  test('k4: a viewer under 18 is never limited and never counted, even with the counter at the ceiling', async () => {
    const mv = await fresh(w.minorViewer);
    await contactSetCount(mv.userId, CONTACT_LIMIT_NEW);
    for (const m of w.minors) {
      const res = await contactProfile(mv, m.userId);
      expect(res.body.guardianContact).toEqual({ label: 'Guardian contact', email: m.guardianEmail });
    }
    expect(await contactCount(mv.userId), 'nothing was added').toBe(CONTACT_LIMIT_NEW);
    const roster = await api('GET', `/clubs/${w.clubId}/members?limit=50`, { token: mv.token });
    expect(roster.status).toBe(200);
    for (const m of w.minors) expect(contactIds(roster.body)).toContain(m.userId);
    await contactClear(mv.userId);
  });

  test('k5: a minor sees their own guardian contact on their own profile, not counted', async () => {
    const m1 = await fresh(w.minors[0]);
    await contactClear(m1.userId);
    const own = await contactProfile(m1, m1.userId);
    expect(own.body.guardianContact).toEqual({ label: 'Guardian contact', email: m1.guardianEmail });
    expect(await contactCount(m1.userId)).toBe(0);
  });

  test('k6: ceiling for an account under 28 days old is 50: the last place is shown, the next different person is not, the counted one still is, and clearing restores', async () => {
    const viewer = await fresh(w.viewer);
    await ageAccount(viewer.userId, 3);
    await contactSetCount(viewer.userId, CONTACT_LIMIT_NEW - 1);
    const [m1, m2] = w.minors;
    const last = await contactProfile(viewer, m1.userId);
    expect(last.body.guardianContact).not.toBeNull();
    expect(await contactCount(viewer.userId)).toBe(CONTACT_LIMIT_NEW);
    const dropped = await contactProfile(viewer, m2.userId);
    expect(dropped.status).toBe(200);
    expect(dropped.body.guardianContact).toBeNull();
    expect(Object.keys(dropped.body).sort(), 'nothing in the answer says a limit exists').toEqual(Object.keys(last.body).sort());
    expect(await contactCount(viewer.userId), 'a refusal records nothing').toBe(CONTACT_LIMIT_NEW);
    expect((await contactProfile(viewer, m1.userId)).body.guardianContact, 'already counted: still shown').not.toBeNull();
    await contactClear(viewer.userId);
    expect((await contactProfile(viewer, m2.userId)).body.guardianContact).not.toBeNull();
    expect(await contactCount(viewer.userId)).toBe(1);
  });

  test('k7: the boundary is 28 days: at day 27 the ceiling is 50, at day 28 it is 200', async () => {
    const v = await verifiedAccount('kage', 30);
    const [m1, m2, m3] = w.minors;
    await contactAsk(v, m1, m2, m3);
    await ageAccount(v.userId, 27);
    await contactSetCount(v.userId, CONTACT_LIMIT_NEW);
    expect((await contactProfile(v, m1.userId)).body.guardianContact, 'day 27, count 50: refused').toBeNull();
    await ageAccount(v.userId, 28);
    expect((await contactProfile(v, m1.userId)).body.guardianContact, 'day 28, count 50 of 200: shown').not.toBeNull();
    expect(await contactCount(v.userId)).toBe(CONTACT_LIMIT_NEW + 1);
    await contactSetCount(v.userId, CONTACT_LIMIT_ESTABLISHED - 1);
    expect((await contactProfile(v, m2.userId)).body.guardianContact, 'the 200th place').not.toBeNull();
    expect(await contactCount(v.userId)).toBe(CONTACT_LIMIT_ESTABLISHED);
    expect((await contactProfile(v, m3.userId)).body.guardianContact, 'the 201st').toBeNull();
    expect((await contactProfile(v, m2.userId)).body.guardianContact, 'counted already').not.toBeNull();
  });

  test('k8: one count is shared by the profile, both member lists and someone else’s follower list; people search shows an adult no under-18; the viewer’s own followers and an approved follow are not limited', async () => {
    const u = await verifiedAccount('kshare', 30);
    await contactRename(u.userId, name('xj'));
    await contactJoinClub(u, w.clubId);
    await contactJoinGroup(u, w.groupId);
    const minorIds = [...w.minors, w.minorViewer].map((m) => m.userId);
    const adultIds = [w.viewer, w.second, w.x, u].map((a) => a.userId);
    // The minors follow u too, so u has a followers list of its own to read.
    for (const m of [...w.minors, w.minorViewer]) expect((await contactFollow(m, u.userId)).status).toBe(200);

    await contactSetCount(u.userId, CONTACT_LIMIT_NEW - 1);
    const club = await api('GET', `/clubs/${w.clubId}/members?limit=50`, { token: u.token });
    expect(club.status).toBe(200);
    const clubIds = contactIds(club.body);
    for (const id of adultIds) expect(clubIds, 'adults are never affected').toContain(id);
    const shownMinors = clubIds.filter((id) => minorIds.includes(id));
    expect(shownMinors, 'exactly one more different under-18 person fits').toHaveLength(1);
    const allowed = shownMinors[0];
    expect(await contactCount(u.userId)).toBe(CONTACT_LIMIT_NEW);
    const dropped = minorIds.filter((id) => id !== allowed);

    // The same count answers on every other surface: the person already counted is shown, the others are left out.
    const group = await api('GET', `/community-groups/${w.groupId}/members?limit=50`, { token: u.token });
    expect(group.status).toBe(200);
    expect(contactIds(group.body).filter((id) => minorIds.includes(id))).toEqual([allowed]);
    for (const id of [w.viewer.userId, w.second.userId, w.x.userId]) expect(contactIds(group.body)).toContain(id);

    // People search: no under-18 for an adult, not even the one already counted (founder decision 2026-12-24).
    const search = await api('GET', `/search?q=${TAG}&scope=users&limit=50`, { token: u.token });
    expect(search.status).toBe(200);
    expect(contactIds(search.body).filter((id) => minorIds.includes(id))).toEqual([]);
    for (const id of adultIds) expect(contactIds(search.body)).toContain(id);

    const xFollowers = await api('GET', `/users/${w.x.userId}/followers?limit=50`, { token: u.token });
    expect(xFollowers.status).toBe(200);
    expect(contactIds(xFollowers.body).filter((id) => minorIds.includes(id))).toEqual([allowed]);
    const xFollowing = await api('GET', `/users/${w.minors[0].userId}/following?limit=50`, { token: u.token });
    expect(xFollowing.status).toBe(200);
    expect(contactIds(xFollowing.body), 'a list of an adult account the minor follows: adults are never affected').toContain(w.x.userId);

    // u asks the one who was counted and one who was not, so only the count can hide the second contact.
    await contactAsk(u, { userId: allowed }, { userId: dropped[0] });
    const shownProfile = await contactProfile(u, allowed);
    expect(shownProfile.body.guardianContact).not.toBeNull();
    const droppedProfile = await contactProfile(u, dropped[0]);
    expect(droppedProfile.status).toBe(200);
    expect(droppedProfile.body.guardianContact).toBeNull();
    expect(await contactCount(u.userId), 'refusals record nothing').toBe(CONTACT_LIMIT_NEW);

    // The viewer's OWN follower list is not limited.
    const own = await api('GET', `/users/${u.userId}/followers?limit=50`, { token: u.token });
    expect(own.status).toBe(200);
    for (const id of minorIds) expect(contactIds(own.body), 'own followers list').toContain(id);
    expect(await contactCount(u.userId)).toBe(CONTACT_LIMIT_NEW);

    // An under-18 account the viewer follows with its approval is shown and not counted.
    const target = w.minors.find((m) => m.userId === dropped[0])!;
    await contactApprovedFollow(u, { token: (await me(target)).token, userId: target.userId });
    const after = await api('GET', `/clubs/${w.clubId}/members?limit=50`, { token: u.token });
    expect(contactIds(after.body)).toContain(target.userId);
    expect(await contactCount(u.userId), 'the followed one is not counted').toBe(CONTACT_LIMIT_NEW);

    // Clearing the counter brings everyone back.
    await contactClear(u.userId);
    const all = await api('GET', `/clubs/${w.clubId}/members?limit=50`, { token: u.token });
    for (const id of minorIds) expect(contactIds(all.body)).toContain(id);
  });

  test('k9: a page that loses under-18 rows keeps its cursor and shape, and can come back empty; the next page still works', async () => {
    const u = await verifiedAccount('kpage', 30);
    await contactRename(u.userId, name('xp'));
    await contactJoinClub(u, w.clubId);
    const mv = await fresh(w.minorViewer);
    const minorIds = [...w.minors, w.minorViewer].map((m) => m.userId);
    await contactSetCount(u.userId, CONTACT_LIMIT_NEW);

    // Four under-18 members sort first, so a page of three is all under-18 people.
    const full = await api('GET', `/clubs/${w.clubId}/members?limit=3`, { token: mv.token });
    const limited = await api('GET', `/clubs/${w.clubId}/members?limit=3`, { token: u.token });
    expect(full.status).toBe(200);
    expect(limited.status).toBe(200);
    expect(contactIds(full.body).every((id) => minorIds.includes(id))).toBe(true);
    expect(contactIds(limited.body), 'every row on the page was an under-18 person').toEqual([]);
    expect(limited.body.nextCursor, 'the cursor is the one the full page had').toBe(full.body.nextCursor);
    expect(Object.keys(limited.body).sort()).toEqual(Object.keys(full.body).sort());

    // Following the cursor reaches the adults.
    const next = await api('GET', `/clubs/${w.clubId}/members?limit=50&cursor=${encodeURIComponent(limited.body.nextCursor)}`, { token: u.token });
    expect(next.status).toBe(200);
    expect(contactIds(next.body)).toContain(w.viewer.userId);
    expect(contactIds(next.body)).toContain(u.userId);
    expect(contactIds(next.body).some((id) => minorIds.includes(id))).toBe(false);

    // The same page for a smaller count: one place left, so the first of the three is shown.
    await contactSetCount(u.userId, CONTACT_LIMIT_NEW - 1);
    const one = await api('GET', `/clubs/${w.clubId}/members?limit=3`, { token: u.token });
    expect(contactIds(one.body)).toEqual([contactIds(full.body)[0]]);
    expect(one.body.nextCursor).toBe(full.body.nextCursor);
  });

  test('k10: a person who is not a member is refused the member lists with the exact words, nothing is read, and joining then leaving changes it', async () => {
    const n = await verifiedAccount('knon', 30);
    await contactClear(n.userId);
    const club = await api('GET', `/clubs/${w.clubId}/members`, { token: n.token });
    expect(club.status).toBe(403);
    expect(club.body.code).toBe('club_members_only');
    expect(club.body.message).toBe('Join this club to see its members.');
    expect(club.body.items, 'nothing from the list').toBeUndefined();
    const group = await api('GET', `/community-groups/${w.groupId}/members`, { token: n.token });
    expect(group.status).toBe(403);
    expect(group.body.code).toBe('group_members_only');
    expect(group.body.message).toBe('Join this group to see its members.');
    expect(group.body.items).toBeUndefined();
    expect(await contactCount(n.userId), 'a refused list counts nobody').toBe(0);

    await contactJoinClub(n, w.clubId);
    await contactJoinGroup(n, w.groupId);
    expect((await api('GET', `/clubs/${w.clubId}/members`, { token: n.token })).status).toBe(200);
    expect((await api('GET', `/community-groups/${w.groupId}/members`, { token: n.token })).status).toBe(200);
    expect((await api('DELETE', `/clubs/${w.clubId}/join`, { token: n.token })).status).toBe(200);
    expect((await api('DELETE', `/community-groups/${w.groupId}/join`, { token: n.token })).status).toBe(200);
    expect((await api('GET', `/clubs/${w.clubId}/members`, { token: n.token })).status).toBe(403);
    expect((await api('GET', `/community-groups/${w.groupId}/members`, { token: n.token })).status).toBe(403);
    // A club that does not exist is a 404, not the members-only answer.
    expect((await api('GET', `/clubs/00000000-0000-4000-8000-000000000000/members`, { token: n.token })).status).toBe(404);
  });

  test('k11: signed out, the lists and profiles are refused', async () => {
    expect((await api('GET', `/clubs/${w.clubId}/members`)).status).toBe(401);
    expect((await api('GET', `/community-groups/${w.groupId}/members`)).status).toBe(401);
    expect((await api('GET', `/users/${w.minors[0].userId}/public-profile`)).status).toBe(401);
    // Signed-out people search never lists anyone under 18.
    const search = await api('GET', `/search?q=${TAG}&scope=users&limit=50`);
    expect(search.status).toBe(200);
    for (const m of [...w.minors, w.minorViewer]) expect(contactIds(search.body)).not.toContain(m.userId);
    expect(contactIds(search.body)).toContain(w.second.userId);
  });

  test('k12: the profile page shows "Guardian contact:" to an allowed viewer, and leaves the line out (profile still opens) for a refused one, at 1280 and 390', async ({ browser }) => {
    const v = await verifiedAccount('kui', 30);
    const [m1, m2] = w.minors;
    await contactAsk(v, m1, m2);
    for (const viewport of [DESKTOP, MOBILE]) {
      await contactClear(v.userId);
      const page = await signedInPage(browser, v, { viewport });
      await page.goto(`/users/${m1.userId}`);
      await expect(page.getByText(name('bb')).first()).toBeVisible();
      await expect(page.getByText('Guardian contact:')).toBeVisible();
      await expect(page.getByRole('link', { name: m1.guardianEmail! })).toHaveAttribute('href', `mailto:${m1.guardianEmail}`);
      await expectNoSidewaysScroll(page);

      await contactSetCount(v.userId, CONTACT_LIMIT_NEW);
      await page.goto(`/users/${m2.userId}`);
      await expect(page.getByText(name('bd')).first()).toBeVisible();
      await expect(page.getByText('Guardian contact:')).toHaveCount(0);
      await expect(page.getByText(/limit|too many|try again later/i)).toHaveCount(0);
      await expectNoSidewaysScroll(page);
      await page.context().close();
    }
  });

  test('k13: a minor’s own profile page shows "Guardian contact:" with their guardian’s address, at 1280 and 390', async ({ browser }) => {
    const m = w.minors[2];
    for (const viewport of [DESKTOP, MOBILE]) {
      const page = await signedInPage(browser, m, { viewport, path: '/profile' });
      await expect(page.getByText('Guardian contact:')).toBeVisible();
      await expect(page.getByRole('link', { name: m.guardianEmail! })).toHaveAttribute('href', `mailto:${m.guardianEmail}`);
      await expectNoSidewaysScroll(page);
      await page.context().close();
    }
  });

  test('k14: the club page and the group page say "Join … to see its members." to a non-member, show the list after Join, and the line again after Leave', async ({ browser }) => {
    const n = await verifiedAccount('knonui', 30);
    const page = await signedInPage(browser, n);
    await page.goto(`/clubs/${w.clubId}`);
    await expect(page.getByText('Join this club to see its members.')).toBeVisible();
    await expect(page.getByText(name('xd'))).toHaveCount(0);
    await page.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(page.getByText(name('xd')).first()).toBeVisible();
    await expect(page.getByText('Join this club to see its members.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Leave', exact: true }).click();
    await expect(page.getByText('Join this club to see its members.')).toBeVisible();
    await expect(page.getByText(name('xd'))).toHaveCount(0);

    await page.goto(`/groups/${w.groupId}`);
    await expect(page.getByText('Join this group to see its members.')).toBeVisible();
    await expect(page.getByText(name('xd'))).toHaveCount(0);
    await page.getByRole('button', { name: 'Join group' }).click();
    await expect(page.getByText(name('xd')).first()).toBeVisible();
    await expect(page.getByText('Join this group to see its members.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Leave group' }).click();
    await expect(page.getByText('Join this group to see its members.')).toBeVisible();
    await expect(page.getByText(name('xd'))).toHaveCount(0);
    await page.context().close();
  });

  test('k15: on a phone the members line fits (390), with no sideways scroll', async ({ browser }) => {
    const n = await verifiedAccount('knonmob', 30);
    const page = await signedInPage(browser, n, { viewport: MOBILE });
    await page.goto(`/clubs/${w.clubId}`);
    await expect(page.getByText('Join this club to see its members.')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.goto(`/groups/${w.groupId}`);
    await expect(page.getByText('Join this group to see its members.')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.context().close();
  });

  test('k16: the daily count leaves no trace in the word or the shape of any answer a person reads', async () => {
    const u = await fresh(w.viewer);
    await contactSetCount(u.userId, CONTACT_LIMIT_NEW);
    const dropped = await contactProfile(u, w.minors[1].userId);
    expect(JSON.stringify(dropped.body)).not.toMatch(/limit|ceiling|too many|daily/i);
    const roster = await api('GET', `/clubs/${w.clubId}/members?limit=50`, { token: u.token });
    expect(roster.status).toBe(200);
    expect(JSON.stringify(roster.body)).not.toMatch(/limit|ceiling|too many|daily/i);
    expect(Object.keys(roster.body).sort()).toEqual(['items', 'nextCursor']);
    await contactClear(u.userId);
    // Fresh account again for later specs: nothing left in Redis for these viewers.
    for (const who of [w.viewer, w.second, w.x]) await contactClear(who.userId);
  });
});
