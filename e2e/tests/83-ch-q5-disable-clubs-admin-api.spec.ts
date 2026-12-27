import { test, expect } from '@playwright/test';
import { api, db } from '../support/helpers';
import { RUN, addClub, disable, extraAdmin, logRows, setDisabled, superToken, type Club } from '../support/clubs-q5';

// CH-Q5 task 1: disabling and enabling clubs through the admin API (CH-H57, Decision Log #937). Real API, real DB.

const ALLOWED = ['editor', 'admin', 'superadmin'] as const;
const REFUSED = ['moderator', 'tournament_coordinator'] as const;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

test.describe('CH-Q5 admin API: who may disable and enable', () => {
  for (const role of ALLOWED) {
    test(`${role} may disable and enable`, async () => {
      const club = await addClub(`Role Allowed ${role.replace('_', ' ')} ${RUN}`);
      const { id: adminId, token } = await extraAdmin(role);
      const off = await setDisabled(club.id, true, token);
      expect(off.status, JSON.stringify(off.body)).toBe(200);
      expect(off.body.disabledAt).toEqual(expect.any(String));
      const on = await setDisabled(club.id, false, token);
      expect(on.status, JSON.stringify(on.body)).toBe(200);
      expect(on.body.disabledAt).toBeNull();
      expect((await logRows(club.id)).filter((r) => r.action !== 'club.created')).toEqual([
        { action: 'club.disabled', adminId, notes: `name "${club.name}"` },
        { action: 'club.enabled', adminId, notes: `name "${club.name}"` },
      ]);
    });
  }

  for (const role of REFUSED) {
    test(`${role} is refused with 403, nothing changes, and can still read the list`, async () => {
      const club = await addClub(`Role Refused ${role.replace('_', ' ')} ${RUN}`);
      const { token } = await extraAdmin(role);
      expect((await setDisabled(club.id, true, token)).status).toBe(403);
      expect((await db().clubPage.findUniqueOrThrow({ where: { id: club.id } })).disabledAt).toBeNull();
      await disable(club.id);
      expect((await setDisabled(club.id, false, token)).status).toBe(403);
      expect((await db().clubPage.findUniqueOrThrow({ where: { id: club.id } })).disabledAt).not.toBeNull();
      expect((await logRows(club.id)).map((r) => r.action)).toEqual(['club.created', 'club.disabled']);
      const list = await api('GET', '/admin/clubs?status=disabled&limit=50', { token });
      expect(list.status).toBe(200);
      expect((list.body.items as Club[]).map((c) => c.id)).toContain(club.id);
    });
  }

  test('an unknown id is 404 for disable and enable; no token is 401', async () => {
    expect((await setDisabled(UNKNOWN_ID, true)).status).toBe(404);
    expect((await setDisabled(UNKNOWN_ID, false)).status).toBe(404);
    expect((await setDisabled('not-a-real-id', true)).status).toBe(404);
    expect((await api('PATCH', `/admin/clubs/${UNKNOWN_ID}/disable`)).status).toBe(401);
    expect((await api('PATCH', `/admin/clubs/${UNKNOWN_ID}/enable`)).status).toBe(401);
    expect(await logRows(UNKNOWN_ID)).toEqual([]);
  });
});

test.describe('CH-Q5 admin API: idempotence, the status filter, edit and duplicates', () => {
  test('disabling twice and enabling twice writes one Activity entry each way', async () => {
    const club = await addClub(`Twice Athletic ${RUN}`);
    const first = await setDisabled(club.id, true);
    const second = await setDisabled(club.id, true);
    expect([first.status, second.status]).toEqual([200, 200]);
    expect(second.body.disabledAt).toBe(first.body.disabledAt);
    const on1 = await setDisabled(club.id, false);
    const on2 = await setDisabled(club.id, false);
    expect([on1.status, on2.status]).toEqual([200, 200]);
    expect([on1.body.disabledAt, on2.body.disabledAt]).toEqual([null, null]);
    expect((await logRows(club.id)).map((r) => [r.action, r.notes])).toEqual([
      ['club.created', expect.any(String)],
      ['club.disabled', `name "${club.name}"`],
      ['club.enabled', `name "${club.name}"`],
    ]);

    // The Activity log read the Console uses finds both, by action.
    for (const action of ['club.disabled', 'club.enabled']) {
      const res = await api('GET', `/admin/action-log?action=${action}&limit=50`, { token: await superToken() });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      const mine = (res.body.items as Array<{ targetId: string; notes: string }>).filter((r) => r.targetId === club.id);
      expect(mine).toHaveLength(1);
      expect(mine[0].notes).toContain(club.name);
    }
  });

  test('eight disable requests at once still make one entry', async () => {
    const club = await addClub(`Burst Athletic ${RUN}`);
    const results = await Promise.all(Array.from({ length: 8 }, () => setDisabled(club.id, true)));
    expect(results.map((r) => r.status)).toEqual(Array(8).fill(200));
    expect((await logRows(club.id)).filter((r) => r.action === 'club.disabled')).toHaveLength(1);
  });

  test('status all, active and disabled return the right rows with disabledAt; editing and the duplicate rule', async () => {
    const country = `Marenia ${RUN}`;
    const league = 'Coastal League';
    const activeA = await addClub(`Alder Town ${RUN}`, league, country);
    const offB = await addClub(`Beacon Town ${RUN}`, league, country);
    const activeC = await addClub(`Cedar Town ${RUN}`, league, country);
    const offD = await addClub(`Dún Town ${RUN}`, league, country);
    await disable(offB.id);
    await disable(offD.id);

    const token = await superToken();
    const read = async (status: string) => {
      const res = await api('GET', `/admin/clubs?country=${encodeURIComponent(country)}&limit=50${status}`, { token });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      return res.body.items as Club[];
    };
    const ids = (rows: Club[]) => rows.map((c) => c.id);
    const everything = [activeA.id, offB.id, activeC.id, offD.id];
    expect(ids(await read(''))).toEqual(everything);
    expect(ids(await read('&status=all'))).toEqual(everything);
    expect(ids(await read('&status=active'))).toEqual([activeA.id, activeC.id]);
    expect(ids(await read('&status=disabled'))).toEqual([offB.id, offD.id]);
    const rows = await read('&status=all');
    expect(rows.map((r) => r.disabledAt !== null)).toEqual([false, true, false, true]);
    for (const row of rows) expect(row).toHaveProperty('disabledAt');
    expect((await api('GET', '/admin/clubs?status=gone', { token })).status).toBe(400);

    // Editing a disabled club works and leaves it disabled.
    const before = (await read('&status=disabled'))[0];
    const edited = await api('PATCH', `/admin/clubs/${offB.id}`, { token, body: { name: `Beacon Harbour ${RUN}` } });
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);
    expect(edited.body.name).toBe(`Beacon Harbour ${RUN}`);
    expect(edited.body.disabledAt).toBe(before.disabledAt);

    // A disabled club still counts as a duplicate: exact, case and accent variants, on create and on edit.
    for (const name of [offD.name, offD.name.toUpperCase(), `Dun Town ${RUN}`]) {
      const dup = await api('POST', '/admin/clubs', { token, body: { name, league, country } });
      expect(dup.status, `${name}: ${JSON.stringify(dup.body)}`).toBe(409);
    }
    const rename = await api('PATCH', `/admin/clubs/${activeA.id}`, { token, body: { name: offD.name } });
    expect(rename.status).toBe(409);
    const otherLeague = await api('POST', '/admin/clubs', { token, body: { name: offD.name, league: 'Inland League', country } });
    expect(otherLeague.status, JSON.stringify(otherLeague.body)).toBe(201);
    expect(otherLeague.body.disabledAt).toBeNull();
  });
});
