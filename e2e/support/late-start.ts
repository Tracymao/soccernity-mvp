import { expect, type Page } from '@playwright/test';
import { randomUUID } from 'crypto';
import { londonInputToMs } from '../../apps/admin/src/pages/competitions/londonTime';
import { restartApi } from './api-process';
import { waitFor, type ContestMember } from './contest-clock';
import { freshToken } from './contest-journey';
import { api, db, getAdminToken, loginViaUi } from './helpers';

// CH-Q4 (QA). Helpers for the late start (docs/contest-spec.md section 5a). The contest is made by the REAL
// POST /admin/contest/cycles on a test-clock instant; entries, votes and final entries go through the real API too.

const MINUTE = 60_000;
const SWEEP = 5 * MINUTE;

/** A Europe/London wall time ("2027-05-09T10:00") as an instant; BST and GMT are right. */
export function london(wall: string): Date {
  const ms = londonInputToMs(wall.slice(0, 16));
  if (ms === null) throw new Error(`bad London time ${wall}`);
  const seconds = wall.length > 16 ? Number(wall.slice(17, 19)) : 0;
  return new Date(ms + seconds * 1000);
}

export async function at(instant: Date): Promise<void> {
  await restartApi({ iso: instant.toISOString() });
}

/** The notification sweep ticks every five minutes by the REAL clock. */
export async function afterSweep(): Promise<void> {
  const next = Math.ceil((Date.now() + 1000) / SWEEP) * SWEEP;
  await new Promise((r) => setTimeout(r, next - Date.now() + 15_000));
}

/** Waits out one full lifecycle tick. */
export const oneMoreTick = () => new Promise((r) => setTimeout(r, 70_000));

export const weekBody = (n: number) => ({ weekNumber: n, task: `Week ${n}: show us your best skill`, viewWatchLimitSeconds: 10 });

export async function postCycle(month: string, weeks: number[], extra: Record<string, unknown> = {}) {
  return api('POST', '/admin/contest/cycles', {
    token: await getAdminToken(),
    body: { month, title: `QA Late ${month}`, minimumTally: 3, finalTask: 'The final: your best goal', weeks: weeks.map(weekBody), ...extra },
  });
}

export interface LateCycle {
  id: string;
  roundId: (week: number) => string;
}

export async function cycleFor(month: string): Promise<LateCycle> {
  const c = await db().contestCycle.findUniqueOrThrow({
    where: { monthKey: month },
    select: { id: true, rounds: { select: { id: true, weekNumber: true } } },
  });
  return { id: c.id, roundId: (week: number) => c.rounds.find((r: any) => r.weekNumber === week)!.id };
}

export async function roundRows(month: string) {
  return db().contestRound.findMany({
    where: { cycle: { monthKey: month } },
    orderBy: { weekNumber: 'asc' },
    select: { weekNumber: true, status: true, task: true, viewWatchLimitSeconds: true, forfeited: true, opensAt: true },
  });
}

export async function memberGet(member: ContestMember, route: string): Promise<any> {
  const res = await api('GET', route, { token: await freshToken(member) });
  expect(res.status, `GET ${route}: ${JSON.stringify(res.body)}`).toBe(200);
  return res.body;
}

export async function enter(member: ContestMember, postId: string) {
  return api('POST', '/contest/entries', { token: await freshToken(member), body: { postId } });
}

export async function vote(member: ContestMember, entryId: string) {
  return api('PUT', `/contest/entries/${entryId}/vote`, { token: await freshToken(member) });
}

/** An approved, unattached video of the member's own, as the upload pipeline would leave it. */
export async function seedReadyVideo(member: ContestMember): Promise<string> {
  const id = randomUUID();
  await db().postMedia.create({
    data: {
      id,
      uploaderId: member.userId,
      kind: 'video',
      declaredContentType: 'video/mp4',
      declaredSize: 1000,
      byteSize: 1000,
      contentType: 'video/mp4',
      durationSeconds: 20,
      uploadState: 'ready',
      status: 'approved',
      decisionSource: 'auto',
      publicUrl: `https://videos.example.org/qa/${id}.mp4`,
      publishedAt: new Date(),
      decidedAt: new Date(),
    },
  });
  return id;
}

export async function enterFinal(member: ContestMember) {
  return api('POST', '/contest/final-entry', {
    token: await freshToken(member),
    body: { contentText: `Final entry by ${member.username}`, mediaId: await seedReadyVideo(member) },
  });
}

/** "type:week" of every Contest notification the member holds (contest_win and final result carry no week). */
export async function noticesOf(member: ContestMember): Promise<string[]> {
  const rows = await db().notification.findMany({
    where: { userId: member.userId, type: { startsWith: 'contest_' } },
    select: { type: true, payloadRefId: true },
  });
  return rows
    .map((r: any) => {
      const week = r.payloadRefId.split(':')[1];
      return week ? `${r.type}:${week}` : r.type;
    })
    .sort();
}

export const arrives = (member: ContestMember, notice: string) =>
  waitFor(`send ${notice}`, async () => (await noticesOf(member)).includes(notice), 420_000);

export async function winnerEntryIds(roundId: string): Promise<string[]> {
  const rows = await db().contestRoundWinner.findMany({ where: { roundId }, orderBy: { position: 'asc' }, select: { entryId: true } });
  return rows.map((w: any) => w.entryId);
}

/** Live (not revoked) points of one source for a ref, per member, plus the number of live rows. */
export async function awards(source: string, refId: string, members: ContestMember[]) {
  const rows = await db().pointsLedgerEntry.findMany({
    where: { source, refId, revokedAt: null },
    select: { userId: true, quarterPoints: true },
  });
  return {
    rows: rows.length,
    points: members.map((m) => rows.filter((r: any) => r.userId === m.userId).reduce((s: number, r: any) => s + r.quarterPoints, 0) / 4),
  };
}

/** A signed-in web page for the member. */
export async function signIn(page: Page, member: ContestMember): Promise<void> {
  await loginViaUi(page, member.email, member.password);
  await page.waitForURL((url) => !/\/login$/.test(url.pathname));
}

/** The Contest page and the Voting page show no forfeit pop-up. */
export async function expectNoForfeitPopup(page: Page): Promise<void> {
  for (const route of ['/contest', '/contest/voting']) {
    const loaded = page.waitForResponse((r) => r.url().includes('/contest/current'));
    await page.goto(route);
    await loaded;
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('forfeit-popup')).toHaveCount(0);
  }
}

export async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `.run/artifacts/ch-q4-${name}.png`, fullPage: true });
}
