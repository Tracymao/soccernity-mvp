import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { expect, type Page } from '@playwright/test';
import { SAFE_LETTERS, adminToken, api, createQaAdmin, db, verifiedAccount, type Verified } from './helpers';
import { ADMIN_CREDENTIALS } from './stack';

// CH-Q5: disabling and enabling clubs (CH-H57, Decision Log #937). Shared by specs 83 to 87.
// Every name is invented. `RUN` keeps the names of one spec run apart from any other run's.

export const RUN = Array.from({ length: 4 }, () => SAFE_LETTERS[Math.floor(Math.random() * SAFE_LETTERS.length)]).join('');

/** Screenshots are written outside the repository. */
export const SHOTS = process.env.QA_Q5_SHOTS ?? path.join(os.tmpdir(), 'soccernity-ch-q5');
export async function shot(page: Page, name: string, fullPage = false): Promise<void> {
  // Viewport only by default: a full-page capture can resize the window for a moment. (Before CH-H58 the admin shell also
  // rebuilt the screen when the width crossed its 1023px breakpoint, losing an open dialog and the filters; it no longer does.)
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
}

export interface Club {
  id: string;
  name: string;
  league: string;
  country: string;
  memberCount: number;
  disabledAt: string | null;
}

export const superToken = () => adminToken(ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password);

export async function addClub(name: string, league = 'Coastal League', country = 'Valoria'): Promise<Club> {
  const res = await api('POST', '/admin/clubs', { token: await superToken(), body: { name, league, country } });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as Club;
}

export async function setDisabled(id: string, disabled: boolean, token?: string) {
  return api('PATCH', `/admin/clubs/${id}/${disabled ? 'disable' : 'enable'}`, { token: token ?? (await superToken()) });
}
export async function disable(id: string): Promise<void> {
  const res = await setDisabled(id, true);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}
export async function enable(id: string): Promise<void> {
  const res = await setDisabled(id, false);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

export async function extraAdmin(role: 'editor' | 'moderator' | 'superadmin' | 'admin' | 'tournament_coordinator') {
  return createQaAdmin(role, `Sam ${role.replace('_', ' ')}`);
}

export function logRows(targetId: string): Promise<Array<{ action: string; adminId: string; notes: string | null }>> {
  return db().adminActionLog.findMany({
    where: { targetType: 'club', targetId },
    orderBy: { createdAt: 'asc' },
    select: { action: true, adminId: true, notes: true },
  });
}

/** Every id GET /clubs returns, walking all pages. This is what every fan picker reads. */
export async function listedIds(token: string, q?: string): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | null = null;
  do {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (cursor) params.set('cursor', cursor);
    params.set('limit', '50');
    const res = await api('GET', `/clubs?${params.toString()}`, { token });
    expect(res.status).toBe(200);
    ids.push(...(res.body.items as Array<{ id: string }>).map((c) => c.id));
    cursor = res.body.nextCursor as string | null;
  } while (cursor);
  return ids;
}

/** Whether each list a fan picks or browses shows the club. */
export async function shownIn(token: string, club: { id: string; name: string }) {
  const scoped = await api('GET', `/search?q=${encodeURIComponent(club.name)}&scope=clubs&limit=50`);
  const all = await api('GET', `/search?q=${encodeURIComponent(club.name)}`);
  expect(scoped.status).toBe(200);
  expect(all.status).toBe(200);
  return {
    clubsList: (await listedIds(token)).includes(club.id),
    clubsSearch: (await listedIds(token, club.name)).includes(club.id),
    searchScoped: (scoped.body.items as Array<{ id: string }>).some((c) => c.id === club.id),
    searchAll: (all.body.clubs.items as Array<{ id: string }>).some((c) => c.id === club.id),
  };
}
export const EVERYWHERE = { clubsList: true, clubsSearch: true, searchScoped: true, searchAll: true };
export const NOWHERE = { clubsList: false, clubsSearch: false, searchScoped: false, searchAll: false };

export async function join(who: Verified, clubId: string) {
  return api('POST', `/clubs/${clubId}/join`, { token: who.token });
}

export async function membershipCount(clubId: string): Promise<number> {
  return db().user.count({ where: { clubMemberships: { some: { id: clubId } } } });
}
export async function memberCount(clubId: string): Promise<number> {
  return (await db().clubPage.findUniqueOrThrow({ where: { id: clubId } })).memberCount;
}

export async function member(label: string, clubId: string, age = 30): Promise<Verified> {
  const who = await verifiedAccount(label, age);
  const res = await join(who, clubId);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return who;
}
