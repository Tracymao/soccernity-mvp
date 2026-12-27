import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { expect, type Page } from '@playwright/test';
import {
  SAFE_LETTERS,
  adminToken,
  api,
  createQaAdmin,
  db,
  linkToken,
  loginViaUi,
  verifiedAccount,
  waitForEmail,
  type QaAdmin,
  type Verified,
} from './helpers';
import { pngOfWidth } from './media-fixtures';
import { ADMIN_CREDENTIALS, URLS, USER_PASSWORD } from './stack';

// Q2 (pre-launch QA): tournaments, web and admin. Shared by specs 89-a to 89-g. Everything here is synthetic. Every name is
// made fresh, so a spec never depends on another spec's data. Nothing here edits an existing support file.
//
// What lives here: thin API wrappers that BUILD a situation quickly (a tournament, a team, an entry, a player on a roster,
// a consent, a proof) so a spec can spend its time on the screen it is about, plus the readers that check what happened
// (the database rows, the admin action log). The screens themselves are always driven in the spec, never from here.

// ---------------------------------------------------------------------------
// Names and dates
// ---------------------------------------------------------------------------
export const RUN = Array.from({ length: 4 }, () => SAFE_LETTERS[Math.floor(Math.random() * SAFE_LETTERS.length)]).join('');
let counter = 0;
/** A name that is unique to this run and this call: letters and spaces only ("Zeta Q2 abcd 7" would carry digits, so digits are spelled). */
export function qn(label: string): string {
  counter += 1;
  // The counter written in SAFE_LETTERS, so a suffix cannot spell a word the API screens names for (from all 26
  // letters, call 341 spelled one). Four letters give 10000 calls; a fifth is added after that, so none comes round.
  const suffix = String(counter)
    .padStart(4, '0')
    .split('')
    .map((d) => SAFE_LETTERS[Number(d)])
    .join('');
  return `${label} ${RUN} ${suffix}`;
}

/** YYYY-MM-DD, `days` from today (UTC). */
export function dayFromNow(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Screenshots are written outside the repository. */
export const SHOTS = process.env.QA_Q2_SHOTS ?? path.join(os.tmpdir(), 'soccernity-q2-tournaments');
export async function shot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}

export const EMERGENCY = { emergencyName: 'Ada Parent', emergencyRelationship: 'Mother', emergencyPhone: '+234 803 555 0101' };

// ---------------------------------------------------------------------------
// Admin accounts and calls
// ---------------------------------------------------------------------------
export const superToken = () => adminToken(ADMIN_CREDENTIALS.email, ADMIN_CREDENTIALS.password);

export type StaffRole = QaAdmin['role'];
/** A staff account with a REAL signed access token (see createQaAdmin). `vetted` = child-safety vetted. */
export async function staff(role: StaffRole, opts: { vetted?: boolean } = {}): Promise<QaAdmin> {
  return createQaAdmin(role, `Q2 ${role.replace('_', ' ')}`, opts);
}

/** An admin API call with a token. */
export function admin(token: string, method: string, route: string, body?: unknown) {
  return api(method, `/admin${route}`, { token, body });
}

/** The first admin action-log row of this action for this target, or null. Read from the database. */
export async function logRow(action: string, targetId: string): Promise<{ action: string; adminId: string; notes: string | null; targetType: string } | null> {
  return db().adminActionLog.findFirst({
    where: { action, targetId },
    orderBy: { createdAt: 'desc' },
    select: { action: true, adminId: true, notes: true, targetType: true },
  });
}
export async function logCount(action: string, targetId: string): Promise<number> {
  return db().adminActionLog.count({ where: { action, targetId } });
}

// ---------------------------------------------------------------------------
// The tournament
// ---------------------------------------------------------------------------
export interface StageInput {
  name: string;
  scope: 'per_area' | 'overall';
  format: 'knockout' | 'groups_knockout' | 'round_robin';
}
export interface TournamentWorld {
  id: string;
  name: string;
  areaIds: string[];
  areaNames: string[];
  stageIds: string[];
  detail: any;
}

/**
 * Creates a tournament through the admin API (a superadmin token unless one is given) with the areas and stages given as DATA.
 * Defaults: two areas, one per-area round-robin stage, age limit 30 (so a 15 year old and a 25 year old both qualify), a start
 * 30 days away in Africa/Lagos. `open: true` also opens it.
 */
export async function createTournament(
  opts: {
    token?: string;
    name?: string;
    areas?: string[];
    stages?: StageInput[];
    maxAgeYears?: number;
    startInDays?: number | null;
    timezone?: string;
    country?: string;
    regionName?: string | null;
    areaLabel?: string;
    open?: boolean;
    start?: boolean;
  } = {},
): Promise<TournamentWorld> {
  const token = opts.token ?? (await superToken());
  const name = opts.name ?? qn('Q2 Cup');
  const areas = opts.areas ?? [qn('Alpha'), qn('Bravo')];
  const stages = opts.stages ?? [{ name: 'League', scope: 'per_area', format: 'round_robin' }];
  const body: Record<string, unknown> = {
    name,
    country: opts.country ?? 'NG',
    timezone: opts.timezone ?? 'Africa/Lagos',
    maxAgeYears: opts.maxAgeYears ?? 30,
    areas,
    stages,
  };
  if (opts.regionName !== null) body.regionName = opts.regionName ?? 'Lagos State';
  if (opts.areaLabel) body.areaLabel = opts.areaLabel;
  if (opts.startInDays !== null) body.startDate = dayFromNow(opts.startInDays ?? 30);
  const res = await admin(token, 'POST', '/tournaments', body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const detail = res.body;
  const world: TournamentWorld = {
    id: detail.id,
    name,
    areaIds: (detail.areas as Array<{ id: string; name: string }>).map((a) => a.id),
    areaNames: (detail.areas as Array<{ id: string; name: string }>).map((a) => a.name),
    stageIds: (detail.stages as Array<{ id: string }>).map((s) => s.id),
    detail,
  };
  if (opts.open || opts.start) await tournamentAction(world.id, 'open', token);
  if (opts.start) await tournamentAction(world.id, 'start', token);
  return world;
}

/** POST /admin/tournaments/:id/<action> and expect 200. `action`: open | start | close-registration | reopen-registration | cancel | finish. */
export async function tournamentAction(id: string, action: string, token?: string, body?: unknown) {
  const res = await admin(token ?? (await superToken()), 'POST', `/tournaments/${id}/${action}`, body);
  expect(res.status, `${action}: ${JSON.stringify(res.body)}`).toBe(200);
  return res.body;
}

export async function setPlayerNames(id: string, enabled: boolean, token?: string) {
  return admin(token ?? (await superToken()), 'POST', `/tournaments/${id}/player-names`, { enabled });
}

export async function tournamentRow(id: string): Promise<any> {
  return db().tournament.findUnique({ where: { id } });
}

// ---------------------------------------------------------------------------
// Teams, entries, roster, players
// ---------------------------------------------------------------------------
export async function makeManager(label = 'mgr'): Promise<Verified> {
  return verifiedAccount(label, 30);
}

export async function makeTeam(owner: Verified, name?: string): Promise<{ id: string; name: string }> {
  const teamName = name ?? qn('Q2 FC');
  const res = await api('POST', '/teams', { token: owner.token, body: { name: teamName, city: 'Lagos', leagueType: 'informal' } });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { id: res.body.id as string, name: teamName };
}

export async function enterTeam(owner: Verified, teamId: string, tournamentId: string, areaId: string) {
  return api('POST', `/teams/${teamId}/tournament-entries`, { token: owner.token, body: { tournamentId, areaId } });
}

export async function approveEntry(tournamentId: string, entryId: string, token?: string) {
  const res = await admin(token ?? (await superToken()), 'POST', `/tournaments/${tournamentId}/entries/${entryId}/approve`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body;
}

export interface TeamEntry {
  manager: Verified;
  team: { id: string; name: string };
  entryId: string;
}
/** A fresh manager with a team entered in `areaIndex` of the tournament, and (by default) approved. */
export async function teamInTournament(t: TournamentWorld, opts: { areaIndex?: number; approve?: boolean; label?: string; manager?: Verified } = {}): Promise<TeamEntry> {
  const manager = opts.manager ?? (await makeManager(opts.label ?? 'mgr'));
  const team = await makeTeam(manager);
  const res = await enterTeam(manager, team.id, t.id, t.areaIds[opts.areaIndex ?? 0]);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  if (opts.approve !== false) await approveEntry(t.id, res.body.id);
  return { manager, team, entryId: res.body.id as string };
}

/** A member of the team's roster: the player asks, the organiser says yes, and (a minor) the guardian approves by the emailed link. */
export async function rosterJoin(owner: Verified, teamId: string, player: Verified): Promise<void> {
  const ask = await api('POST', `/teams/${teamId}/join-requests`, { token: player.token });
  expect(ask.status, JSON.stringify(ask.body)).toBe(201);
  const ok = await api('POST', `/teams/${teamId}/members/${player.userId}/approve`, { token: owner.token });
  expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  if (player.guardianEmail) {
    const mail = await waitForEmail(player.guardianEmail, 'guardian-roster-request');
    const done = await api('POST', '/public/grassroots/membership-approval', {
      body: { token: linkToken(mail.data.link), decision: 'approve' },
    });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
  }
}

/** Adds a roster member to the entry as a tournament player. Returns the raw answer. */
export async function addPlayer(owner: Verified, teamId: string, entryId: string, userId: string, guardianPhone?: string) {
  return api('POST', `/teams/${teamId}/tournament-entries/${entryId}/players`, {
    token: owner.token,
    body: { userId, ...(guardianPhone ? { guardianPhone } : {}) },
  });
}

export interface PlayerOnEntry {
  account: Verified;
  /** The TournamentPlayer id (the registration). */
  id: string;
}
/** Makes a new player (adult 25 by default, or a minor) a member of the team's roster and adds them to the entry. */
export async function playerOnEntry(te: TeamEntry, opts: { age?: number; label?: string } = {}): Promise<PlayerOnEntry> {
  const account = await verifiedAccount(opts.label ?? 'ply', opts.age ?? 25);
  await rosterJoin(te.manager, te.team.id, account);
  const res = await addPlayer(te.manager, te.team.id, te.entryId, account.userId, account.guardianEmail ? '+234 803 555 0199' : undefined);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { account, id: res.body.id as string };
}

export async function playerRow(id: string): Promise<any> {
  return db().tournamentPlayer.findUnique({ where: { id } });
}

// ---------------------------------------------------------------------------
// Consent
// ---------------------------------------------------------------------------
/** The nth guardian consent email to this address, with its token. */
export async function consentEmail(guardianEmail: string, nth = 1) {
  const mail = await waitForEmail(guardianEmail, 'guardian-tournament-consent', nth);
  return { mail, link: mail.data.link as string, token: linkToken(mail.data.link) };
}
export async function withdrawEmail(guardianEmail: string, template: 'guardian-tournament-consent-given' | 'guardian-tournament-withdraw-link', nth = 1) {
  const mail = await waitForEmail(guardianEmail, template, nth);
  return { mail, link: mail.data.link as string, token: linkToken(mail.data.link) };
}
export const guardianApprove = (token: string, contact = EMERGENCY) =>
  api('POST', '/public/tournament-consent/approve', { body: { token, ...contact } });
export const guardianDecline = (token: string) => api('POST', '/public/tournament-consent/decline', { body: { token } });
export const guardianWithdraw = (token: string) => api('POST', '/public/tournament-consent/withdraw', { body: { token } });
export const selfConsent = (who: Verified, playerId: string, contact = EMERGENCY) =>
  api('POST', `/users/me/tournament-players/${playerId}/consent`, { token: who.token, body: contact });

/** A minor's guardian approves by the emailed link. Returns the withdraw token from the confirmation email. */
export async function guardianApproves(p: PlayerOnEntry, contact = EMERGENCY): Promise<{ consentToken: string; withdrawToken: string; withdrawLink: string }> {
  const { token } = await consentEmail(p.account.guardianEmail!);
  const res = await guardianApprove(token, contact);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  const w = await withdrawEmail(p.account.guardianEmail!, 'guardian-tournament-consent-given');
  return { consentToken: token, withdrawToken: w.token, withdrawLink: w.link };
}

// ---------------------------------------------------------------------------
// Age proof files and the upload
// ---------------------------------------------------------------------------
/** A real PNG the API can decode (see support/media-fixtures.ts). */
export const proofPng = (width = 64) => pngOfWidth(width);
/** A PDF by its first bytes (refused: photos only). */
export const proofPdf = () => Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1');
/** Plain text with a .png name (refused: the type is read from the bytes, not the name). */
export const proofText = () => Buffer.from('this is not an image, whatever it is called', 'utf8');
/** A PNG signature followed by padding that is not an image (a good signature, a file that cannot be decoded). */
export const proofDamaged = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 7)]);
/** More than 5 MB. A PNG signature first, so only the size can be the reason. */
export const proofOversize = () => Buffer.concat([pngOfWidth(64), Buffer.alloc(5 * 1024 * 1024 + 1024, 1)]);

/** Writes a buffer to a temp file (for a browser file chooser) and returns the path. */
export function tempFile(name: string, bytes: Buffer): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-q2-'));
  const file = path.join(dir, name);
  fs.writeFileSync(file, bytes);
  return file;
}

/** POST /users/me/tournament-players/:id/age-proof as multipart, the way the page sends it. */
export async function uploadAgeProof(who: { token: string }, playerId: string, bytes: Buffer, filename = 'proof.png', contentType = 'image/png') {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(bytes)], { type: contentType }), filename);
  const res = await fetch(`${URLS.api}/users/me/tournament-players/${playerId}/age-proof`, {
    method: 'POST',
    headers: { authorization: `Bearer ${who.token}` },
    body: form,
  });
  const text = await res.text();
  let body: any = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  return { status: res.status, body };
}

/** The reviewer: a moderator (default) or any role, child-safety vetted. */
export const reviewer = (role: StaffRole = 'moderator') => staff(role, { vetted: true });

export const approveProof = (rev: QaAdmin, playerId: string) => admin(rev.token, 'POST', `/tournaments/age-proofs/${playerId}/approve`);
export const rejectProof = (rev: QaAdmin, playerId: string, reason = 'unreadable', note?: string) =>
  admin(rev.token, 'POST', `/tournaments/age-proofs/${playerId}/reject`, { reason, ...(note ? { note } : {}) });

/**
 * A fully cleared player: on the roster, on the entry, consent given (guardian by link for a minor, self for an adult), a photo
 * uploaded and approved by a vetted reviewer. Returns the player and the reviewer used.
 */
export async function clearedPlayer(te: TeamEntry, opts: { age?: number; label?: string; reviewer?: QaAdmin } = {}): Promise<PlayerOnEntry & { reviewer: QaAdmin }> {
  const p = await playerOnEntry(te, { age: opts.age, label: opts.label });
  if (p.account.guardianEmail) await guardianApproves(p);
  else {
    const c = await selfConsent(p.account, p.id);
    expect(c.status, JSON.stringify(c.body)).toBe(200);
  }
  const up = await uploadAgeProof(p.account, p.id, proofPng());
  expect(up.status, JSON.stringify(up.body)).toBe(200);
  const rev = opts.reviewer ?? (await reviewer());
  const ok = await approveProof(rev, p.id);
  expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  return { ...p, reviewer: rev };
}

export async function clearanceOf(te: TeamEntry, playerId: string): Promise<string | undefined> {
  const res = await api('GET', `/teams/${te.team.id}/tournament-entries/${te.entryId}/players`, { token: te.manager.token });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return (res.body.items as Array<{ id: string; clearance: string }>).find((i) => i.id === playerId)?.clearance;
}

// ---------------------------------------------------------------------------
// Matches
// ---------------------------------------------------------------------------
export const createMatch = (token: string, tournamentId: string, body: Record<string, unknown>) =>
  admin(token, 'POST', `/tournaments/${tournamentId}/matches`, body);
export const matchAction = (token: string, tournamentId: string, matchId: string, action: string, body?: unknown) =>
  admin(token, 'POST', `/tournaments/${tournamentId}/matches/${matchId}/${action}`, body);

/** A scheduled, published match between two approved entries of one per-area stage. Returns the match record. */
export async function scheduledMatch(
  t: TournamentWorld,
  home: string,
  away: string,
  opts: { token?: string; stageIndex?: number; areaIndex?: number; publish?: boolean; mustHaveWinner?: boolean; scheduledAt?: string } = {},
) {
  const token = opts.token ?? (await superToken());
  const res = await createMatch(token, t.id, {
    stageId: t.stageIds[opts.stageIndex ?? 0],
    areaId: t.areaIds[opts.areaIndex ?? 0],
    homeEntryId: home,
    awayEntryId: away,
    scheduledAt: opts.scheduledAt ?? new Date(Date.now() + 40 * 86_400_000).toISOString(),
    venueName: 'Q2 Ground',
    ...(opts.mustHaveWinner ? { mustHaveWinner: true } : {}),
  });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  if (opts.publish !== false) {
    const pub = await matchAction(token, t.id, res.body.id, 'publish');
    expect(pub.status, JSON.stringify(pub.body)).toBe(200);
  }
  return res.body;
}

// ---------------------------------------------------------------------------
// Browser
// ---------------------------------------------------------------------------
/** Signs a web account in through the real login page and waits for the app to leave /login. */
export async function webSignIn(page: Page, who: { email: string }): Promise<void> {
  await loginViaUi(page, who.email, USER_PASSWORD);
  await expect(page).not.toHaveURL(/\/login/);
}

/** Fails the test if the page scrolls sideways at its current width. */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, 'the page scrolls sideways').toBeLessThanOrEqual(1);
}

/** The smallest tap target among the visible buttons and links matching `selector`, in px (height). */
export async function smallestTapHeight(page: Page, selector: string): Promise<number> {
  return page.evaluate((sel) => {
    const heights = Array.from(document.querySelectorAll<HTMLElement>(sel))
      .filter((el) => el.offsetParent !== null)
      .map((el) => Math.round(el.getBoundingClientRect().height * 100) / 100); // 44px lays out as 43.99999 in the browser
    return heights.length ? Math.min(...heights) : Number.POSITIVE_INFINITY;
  }, selector);
}
