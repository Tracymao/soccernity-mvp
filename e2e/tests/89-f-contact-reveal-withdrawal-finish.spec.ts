import { test, expect, type Browser, type Page } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import { adminPageAs, api, createQaAdmin, db, everythingScriptCanRead, type QaAdmin } from '../support/helpers';
import { ADMIN_CREDENTIALS, FAKE_MEDIA, URLS } from '../support/stack';
import {
  admin,
  approveEntry,
  approveProof,
  clearanceOf,
  consentEmail,
  createTournament,
  enterTeam,
  expectNoSidewaysScroll,
  guardianApproves,
  guardianApprove,
  guardianWithdraw,
  logCount,
  logRow,
  makeManager,
  makeTeam,
  matchAction,
  playerOnEntry,
  proofPng,
  qn,
  reviewer,
  scheduledMatch,
  selfConsent,
  setPlayerNames,
  smallestTapHeight,
  staff,
  superToken,
  teamInTournament,
  tournamentAction,
  tournamentRow,
  uploadAgeProof,
  webSignIn,
  type PlayerOnEntry,
  type StaffRole,
  type TeamEntry,
  type TournamentWorld,
} from '../support/q2-tournaments';

// Q2 journeys 6 and 7: the emergency-contact reveal (who may, what is shown, what is logged, who is refused, the Activity log)
// and what happens to a player's contact and age proof when a place is lost, when a tournament is cancelled and when it is
// finished. Founder decisions: Decision Log #798 (lines 17 to 19, the reveal), #809 (finish and the contact release), the
// README of services/api/src/modules/tournaments ("Emergency contact reveal", "Finishing a tournament"). Wording and layout come
// from the code. Every test makes its own data; the heavy worlds are built lazily, once per file.
//
// What the harness cannot show: the SUBJECT and BODY of an email (only the template, the recipient and the data fields are
// captured), so the guardian emails are checked by recipient, template and link only.

const REVEALED = 'tournament.match_contact_revealed';
const REFUSED = 'tournament.match_contact_refused';
const REFUSED_LABEL = 'Tournament player emergency contact not shown';
const NOT_ON_SHEET = 'That player isn’t on this match’s team sheet.';
const NOT_HELD = 'No emergency contact is held for this player.';
const TOURNAMENT_CLOSED = 'This tournament isn’t taking match changes right now.';
const FINISHED_MSG = 'This tournament is finished.';
const DESKTOP = { width: 1280, height: 900 };
const MOBILE = { width: 390, height: 844 };

function once<T>(fn: () => Promise<T>): () => Promise<T> {
  let p: Promise<T> | undefined;
  return () => (p ??= fn());
}

// ---------------------------------------------------------------------------
// Local helpers (the shared support file is not edited by this spec)
// ---------------------------------------------------------------------------
interface Raw {
  status: number;
  body: any;
  headers: Headers;
}
/** A JSON call that also returns the response headers (support api() drops them). */
async function raw(method: string, route: string, opts: { token?: string; body?: unknown } = {}): Promise<Raw> {
  const res = await fetch(`${URLS.api}${route}`, {
    method,
    headers: {
      ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let body: any = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  return { status: res.status, body, headers: res.headers };
}

interface Contact {
  emergencyName: string;
  emergencyRelationship: string;
  emergencyPhone: string;
}
let phoneN = 1000 + Math.floor(Math.random() * 7000);
/** A contact that is unique to this call, so a leak from one player to another can be told apart. */
function contactFor(label: string): Contact {
  phoneN += 2;
  return { emergencyName: qn(label), emergencyRelationship: 'Aunt', emergencyPhone: `+234 803 ${phoneN} ${phoneN + 1}` };
}

type Player = PlayerOnEntry & { contact: Contact; withdrawToken?: string };
let sharedReviewer: Promise<QaAdmin> | undefined;
const getReviewer = () => (sharedReviewer ??= reviewer());

/** On the roster and on the entry, consent given (the guardian by link for a minor, the adult for themself), a photo uploaded and NOT yet decided. */
async function submittedAs(te: TeamEntry, opts: { age?: number; label?: string; contact?: Contact } = {}): Promise<Player> {
  const p = await playerOnEntry(te, { age: opts.age, label: opts.label });
  const contact = opts.contact ?? contactFor('Kin');
  let withdrawToken: string | undefined;
  if (p.account.guardianEmail) withdrawToken = (await guardianApproves(p, contact)).withdrawToken;
  else {
    const c = await selfConsent(p.account, p.id, contact);
    expect(c.status, JSON.stringify(c.body)).toBe(200);
  }
  const up = await uploadAgeProof(p.account, p.id, proofPng());
  expect(up.status, JSON.stringify(up.body)).toBe(200);
  return { ...p, contact, withdrawToken };
}
/** The same, and the age proof approved by a vetted reviewer: the player is cleared. */
async function clearedAs(te: TeamEntry, opts: { age?: number; label?: string; contact?: Contact } = {}): Promise<Player> {
  const p = await submittedAs(te, opts);
  const ok = await approveProof(await getReviewer(), p.id);
  expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  return p;
}

const sheetOf = (token: string, tid: string, mid: string, entryId: string, playerIds: string[]) =>
  admin(token, 'PUT', `/tournaments/${tid}/matches/${mid}/team-sheet/${entryId}`, {
    players: playerIds.map((id, i) => ({ tournamentPlayerId: id, shirtNumber: i + 1 })),
  });
async function setSheet(token: string, tid: string, mid: string, entryId: string, playerIds: string[]) {
  const res = await sheetOf(token, tid, mid, entryId, playerIds);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}

const revealUrl = (tid: string, mid: string, pid: string) => `/admin/tournaments/${tid}/matches/${mid}/players/${pid}/emergency-contact`;
// An explicit `undefined` means "send no body at all" (a default parameter would turn it into the ordinary body).
const reveal = (token: string | undefined, tid: string, mid: string, pid: string, ...rest: [unknown?]) =>
  raw('POST', revealUrl(tid, mid, pid), { token, body: rest.length ? rest[0] : { reason: 'a player is hurt on the pitch' } });

const named = (role: StaffRole, name: string, vetted = false) => createQaAdmin(role, name, vetted ? { vetted: true } : {});
async function superAdminRow() {
  return db().adminUser.findUnique({ where: { email: ADMIN_CREDENTIALS.email } });
}

async function asStaff(browser: Browser, who: QaAdmin | 'super', size = DESKTOP): Promise<Page> {
  const page = who === 'super' ? await adminPage(browser) : await adminPageAs(browser, who.token);
  await page.setViewportSize(size);
  return page;
}

/** HEAD on the private bucket of the harness's object store: is the stored document still there? */
async function fileExists(key: string): Promise<boolean> {
  const res = await fetch(`${FAKE_MEDIA.storage}/${FAKE_MEDIA.privateBucket}/${key}`, { method: 'HEAD' });
  return res.status === 200;
}

const PLAYER_COLUMNS = {
  emergencyName: true,
  emergencyRelationship: true,
  emergencyPhone: true,
  guardianPhone: true,
  consentTokenHash: true,
  consentTokenExpiresAt: true,
  withdrawTokenHash: true,
  consentStatus: true,
  consentGivenAt: true,
  consentWithdrawnAt: true,
  consentGuardianKey: true,
  ageProofStatus: true,
  ageProofKey: true,
  ageProofSubmittedAt: true,
  ageProofDecidedAt: true,
  ageProofDecidedByAdminId: true,
  removedAt: true,
} as const;
const playerCols = (id: string): Promise<any> => db().tournamentPlayer.findUnique({ where: { id }, select: PLAYER_COLUMNS });

/** Everything a release must clear: the contact, the guardian phone and both consent links. */
function expectPersonalDataGone(r: any, label: string) {
  expect(r, label).toMatchObject({
    emergencyName: null,
    emergencyRelationship: null,
    emergencyPhone: null,
    guardianPhone: null,
    consentTokenHash: null,
    consentTokenExpiresAt: null,
    withdrawTokenHash: null,
  });
}
/** Before a release, the player really holds a contact (so the "gone" check proves something). */
function expectContactHeld(r: any, label: string) {
  expect(r.emergencyName, `${label}: a contact is held`).not.toBeNull();
  expect(r.emergencyPhone, `${label}: a phone is held`).not.toBeNull();
}

/** A full picture of one tournament's rows, to prove a second tournament was not touched. */
async function snapshotOf(tid: string): Promise<string> {
  const d = db();
  const [tournament, stages, entries, players, matches, logs] = await Promise.all([
    d.tournament.findUnique({ where: { id: tid } }),
    d.tournamentStage.findMany({ where: { tournamentId: tid }, orderBy: { id: 'asc' } }),
    d.tournamentEntry.findMany({ where: { tournamentId: tid }, orderBy: { id: 'asc' } }),
    d.tournamentPlayer.findMany({ where: { tournamentId: tid }, orderBy: { id: 'asc' } }),
    d.tournamentMatch.findMany({ where: { tournamentId: tid }, orderBy: { id: 'asc' } }),
    d.adminActionLog.count({ where: { targetId: tid } }),
  ]);
  return JSON.stringify({ tournament, stages, entries, players, matches, logs });
}
const matchRows = (tid: string): Promise<any[]> => db().tournamentMatch.findMany({ where: { tournamentId: tid }, orderBy: { id: 'asc' } });
const entryRows = (tid: string): Promise<any[]> => db().tournamentEntry.findMany({ where: { tournamentId: tid }, orderBy: { id: 'asc' } });
const forbidden = (res: Raw | { status: number; body: any }) => {
  expect(res.status, JSON.stringify(res.body)).toBe(403);
  expect(String(res.body?.message)).toMatch(/permission/i);
};

// ---------------------------------------------------------------------------
// World 1: a match with team sheets (journey 6)
//   Tournament T (open): teams A, B, C. Players: pA adult, pM minor (guardian), pW adult (withdraws after the sheet is saved),
//   pM2 minor (the guardian withdraws after the sheet is saved), pOff adult on A but NOT on any sheet, pB adult on B.
//   m1 A v B (published, sheets A [pA, pM, pW, pM2], B [pB]); m2 A v C (sheet A [pA], then cancelled); m3 B v C (no sheet).
// ---------------------------------------------------------------------------
const revealWorld = once(async () => {
  const t = await createTournament({ open: true });
  const A = await teamInTournament(t, { label: 'mgra' });
  const B = await teamInTournament(t, { label: 'mgrb' });
  const C = await teamInTournament(t, { label: 'mgrc' });
  const pA = await clearedAs(A, { label: 'plya' });
  const pM = await clearedAs(A, { age: 15, label: 'mina' });
  const pW = await clearedAs(A, { label: 'plyw' });
  const pM2 = await clearedAs(A, { age: 16, label: 'minb' });
  const pOff = await clearedAs(A, { label: 'plyo' });
  const pB = await clearedAs(B, { label: 'plyb' });
  const m1 = await scheduledMatch(t, A.entryId, B.entryId);
  const m2 = await scheduledMatch(t, A.entryId, C.entryId);
  const m3 = await scheduledMatch(t, B.entryId, C.entryId);
  const sup = await superToken();
  await setSheet(sup, t.id, m1.id, A.entryId, [pA.id, pM.id, pW.id, pM2.id]);
  await setSheet(sup, t.id, m1.id, B.entryId, [pB.id]);
  await setSheet(sup, t.id, m2.id, A.entryId, [pA.id]);
  const cancelled = await matchAction(sup, t.id, m2.id, 'cancel', {});
  expect(cancelled.status, JSON.stringify(cancelled.body)).toBe(200);
  // After the sheet is saved: pW withdraws (an adult, for themself); the guardian of pM2 uses the withdraw link.
  const wd = await api('POST', `/users/me/tournament-players/${pW.id}/withdraw-consent`, { token: pW.account.token });
  expect(wd.status, JSON.stringify(wd.body)).toBe(200);
  const gw = await guardianWithdraw(pM2.withdrawToken!);
  expect(gw.status, JSON.stringify(gw.body)).toBe(200);
  expect(await clearanceOf(A, pW.id)).toBe('consent_withdrawn');
  expect(await clearanceOf(A, pM2.id)).toBe('consent_withdrawn');

  const other = await createTournament({ open: true });
  const draft = await createTournament({});
  const superRow = await superAdminRow();
  return {
    t,
    A,
    B,
    C,
    pA,
    pM,
    pW,
    pM2,
    pOff,
    pB,
    m1,
    m2,
    m3,
    other,
    draft,
    sup: { id: superRow.id as string, token: sup },
    coord: await named('tournament_coordinator', qn('Reveal Coordinator')),
    adminU: await named('admin', qn('Reveal Admin')),
    editor: await named('editor', qn('Reveal Editor')),
    moderator: await named('moderator', qn('Reveal Moderator')),
    vetted: await named('moderator', qn('Reveal Vetted'), true),
  };
});
type RevealWorld = Awaited<ReturnType<typeof revealWorld>>;

const matchUrl = (w: RevealWorld) => `/tournaments/${w.t.id}/matches/${w.m1.id}`;
async function openMatch(page: Page, w: RevealWorld) {
  await page.goto(matchUrl(w));
  await expect(page.getByRole('heading', { name: 'Team sheets' })).toBeVisible();
}
const opener = (page: Page, username: string) => page.getByRole('button', { name: `Show emergency contact for ${username}`, exact: true });
const askForm = (page: Page, username: string) => page.getByRole('form', { name: `Ask for the emergency contact of ${username}` });
const contactRegion = (page: Page, username: string) => page.getByRole('region', { name: `Emergency contact for ${username}` });
const revealCount = (w: RevealWorld) => logCount(REVEALED, w.m1.id);

// ===========================================================================
// JOURNEY 6, the API: who may reveal, what comes back, what is logged, who is refused
// ===========================================================================
test.describe('F: emergency contact reveal, API', () => {
  test.describe.configure({ timeout: 300_000 });

  test('F1: a coordinator, an admin and a superadmin each get the contact (and nothing else), logged first, no-store', async () => {
    const w = await revealWorld();
    const callers: Array<[string, { id: string; token: string }]> = [
      ['coordinator', w.coord],
      ['admin', w.adminU],
      ['superadmin', w.sup],
    ];
    for (const [label, who] of callers) {
      const reason = `${qn('Knee injury')} on the pitch`;
      const before = await revealCount(w);
      const res = await reveal(who.token, w.t.id, w.m1.id, w.pA.id, { reason });
      expect(res.status, `${label}: ${JSON.stringify(res.body)}`).toBe(200);
      expect(res.headers.get('cache-control') ?? '', `${label}: never cached`).toContain('no-store');
      // Exactly the player's public name and the three contact fields: no guardian phone, date of birth, email or account name.
      expect(Object.keys(res.body).sort()).toEqual(['emergencyContact', 'player']);
      expect(Object.keys(res.body.emergencyContact).sort()).toEqual(['name', 'phone', 'relationship']);
      expect(res.body.player).toBe(w.pA.account.username);
      expect(res.body.emergencyContact).toEqual({
        name: w.pA.contact.emergencyName,
        relationship: w.pA.contact.emergencyRelationship,
        phone: w.pA.contact.emergencyPhone,
      });
      // Logged: one new row for this match, by this caller, target type tournament_match, notes in the decided shape.
      expect(await revealCount(w), `${label}: one row`).toBe(before + 1);
      const row = await db().adminActionLog.findFirst({
        where: { action: REVEALED, targetId: w.m1.id, adminId: who.id },
        orderBy: { createdAt: 'desc' },
      });
      expect(row.targetType).toBe('tournament_match');
      expect(row.notes).toBe(`player=${w.pA.id} reason=${reason}`);
      // The row never holds the contact detail or a name.
      for (const secret of [w.pA.contact.emergencyName, w.pA.contact.emergencyPhone, w.pA.account.username, w.pA.account.email]) {
        expect(row.notes).not.toContain(secret);
      }
    }
  });

  test('F2: a minor’s reveal shows the guardian-given contact and never the guardian phone, guardian address or account email', async () => {
    const w = await revealWorld();
    const res = await reveal(w.coord.token, w.t.id, w.m1.id, w.pM.id, { reason: 'minor hurt, ring the contact' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.player).toBe(w.pM.account.username);
    expect(res.body.emergencyContact).toEqual({
      name: w.pM.contact.emergencyName,
      relationship: w.pM.contact.emergencyRelationship,
      phone: w.pM.contact.emergencyPhone,
    });
    const text = JSON.stringify(res.body);
    for (const secret of ['+234 803 555 0199', w.pM.account.guardianEmail!, w.pM.account.email]) expect(text).not.toContain(secret);
    expect(text).not.toMatch(/dateOfBirth|guardianPhone|guardianEmail|displayName/);
  });

  test('F3: everyone else is refused: editor, moderator, vetted moderator 403, signed out 401, a player’s token 401; nothing logged, nothing shown', async () => {
    const w = await revealWorld();
    const before = await revealCount(w);
    const refused: Array<[string, string | undefined, number]> = [
      ['editor', w.editor.token, 403],
      ['moderator (not vetted)', w.moderator.token, 403],
      ['moderator (child-safety vetted)', w.vetted.token, 403],
      ['signed out', undefined, 401],
      ['a player’s (web) token', w.pA.account.token, 401],
      ['a garbage token', 'not.a.token', 401],
    ];
    for (const [label, token, status] of refused) {
      const res = await reveal(token, w.t.id, w.m1.id, w.pA.id);
      expect(res.status, `${label}: ${JSON.stringify(res.body)}`).toBe(status);
      if (status === 403) expect(String(res.body.message)).toMatch(/permission/i);
      const text = JSON.stringify(res.body);
      expect(text, `${label}: no contact in the refusal`).not.toContain(w.pA.contact.emergencyPhone);
      expect(text).not.toContain(w.pA.contact.emergencyName);
    }
    expect(await revealCount(w), 'a refused request writes no row').toBe(before);
  });

  test('F4: the reason is required, 5 to 300 characters after trimming; a refusal writes no row; 5 and 300 are accepted and stored trimmed', async () => {
    const w = await revealWorld();
    const bad: Array<[string, unknown]> = [
      ['no body', undefined],
      ['an empty object', {}],
      ['an empty reason', { reason: '' }],
      ['spaces only', { reason: '        ' }],
      ['4 characters', { reason: 'abcd' }],
      ['4 characters in spaces', { reason: '   abcd   ' }],
      ['a number', { reason: 12345 }],
      ['a list', { reason: ['a reason that is long enough'] }],
      ['null', { reason: null }],
      ['301 characters', { reason: 'x'.repeat(301) }],
      ['5000 characters', { reason: 'x'.repeat(5000) }],
      ['a field that is not part of the body', { reason: 'a real reason here', note: 'extra' }],
    ];
    const before = await revealCount(w);
    for (const [label, body] of bad) {
      const res = await reveal(w.coord.token, w.t.id, w.m1.id, w.pA.id, body);
      expect(res.status, `${label}: ${JSON.stringify(res.body)}`).toBe(400);
      expect(JSON.stringify(res.body)).not.toContain(w.pA.contact.emergencyPhone);
    }
    expect(await revealCount(w), 'no row for any refused reason').toBe(before);

    const good: Array<[string, string, string]> = [
      ['exactly 5 characters', 'abcde', 'abcde'],
      ['exactly 300 characters', 'y'.repeat(300), 'y'.repeat(300)],
      ['padded with spaces', '   padded reason here   ', 'padded reason here'],
      ['markup and an ampersand', '<b>knee</b> & ankle', '<b>knee</b> & ankle'],
    ];
    let n = before;
    for (const [label, reason, stored] of good) {
      const res = await reveal(w.coord.token, w.t.id, w.m1.id, w.pA.id, { reason });
      expect(res.status, `${label}: ${JSON.stringify(res.body)}`).toBe(200);
      n += 1;
      expect(await revealCount(w), label).toBe(n);
      const row = await db().adminActionLog.findFirst({
        where: { action: REVEALED, targetId: w.m1.id, adminId: w.coord.id },
        orderBy: { createdAt: 'desc' },
      });
      expect(row.notes, label).toBe(`player=${w.pA.id} reason=${stored}`);
    }
  });

  test('F5: no cap: six in a row, then more, all 200 and each logged; asked three times with one reason leaves three rows', async () => {
    const w = await revealWorld();
    const before = await revealCount(w);
    for (let i = 1; i <= 6; i += 1) {
      const res = await reveal(w.coord.token, w.t.id, w.m1.id, w.pB.id, { reason: `${qn('Repeat')} number ${i}` });
      expect(res.status, `request ${i}: ${JSON.stringify(res.body)}`).toBe(200);
      expect(res.body.emergencyContact.phone).toBe(w.pB.contact.emergencyPhone);
    }
    expect(await revealCount(w), 'six requests, six rows').toBe(before + 6);
    // The same person, the same reason, three times: three rows (no de-duplication, no throttle).
    const reason = `${qn('Same reason')} asked thrice`;
    for (let i = 0; i < 3; i += 1) {
      const res = await reveal(w.adminU.token, w.t.id, w.m1.id, w.pB.id, { reason });
      expect(res.status).toBe(200);
    }
    expect(await db().adminActionLog.count({ where: { action: REVEALED, targetId: w.m1.id, notes: `player=${w.pB.id} reason=${reason}` } })).toBe(3);
    expect(await revealCount(w)).toBe(before + 9);
  });

  test('F6: a player who is not named on THIS match’s team sheet, or not cleared now, is the same plain 404; nothing is logged', async () => {
    const w = await revealWorld();
    const before = await revealCount(w);
    const cases: Array<[string, string, string]> = [
      ['a cleared player of the same team who is not on any sheet', w.m1.id, w.pOff.id],
      ['a player named on another match’s sheet only (pB through m3)', w.m3.id, w.pB.id],
      ['a player whose team is not playing in that match (pA through m3, B v C)', w.m3.id, w.pA.id],
      ['an adult who withdrew their consent after the sheet was saved', w.m1.id, w.pW.id],
      ['a minor whose guardian withdrew after the sheet was saved', w.m1.id, w.pM2.id],
      ['an id that is no player at all', w.m1.id, '00000000-0000-4000-8000-000000000000'],
      ['an id that is not even an id', w.m1.id, 'not-an-id'],
    ];
    for (const [label, mid, pid] of cases) {
      const res = await reveal(w.coord.token, w.t.id, mid, pid);
      expect(res.status, `${label}: ${JSON.stringify(res.body)}`).toBe(404);
      expect(res.body.code, label).toBe('tournament_match_player_not_found');
      expect(res.body.message, label).toBe(NOT_ON_SHEET);
      const text = JSON.stringify(res.body);
      for (const c of [w.pA.contact, w.pW.contact, w.pM2.contact, w.pOff.contact, w.pB.contact]) {
        expect(text).not.toContain(c.emergencyPhone);
        expect(text).not.toContain(c.emergencyName);
      }
    }
    expect(await revealCount(w), 'a refused request writes no row').toBe(before);
    // The withdrawn players’ contacts really are gone from the database (the 404 is not hiding a held contact).
    for (const p of [w.pW, w.pM2]) {
      const r = await playerCols(p.id);
      expectPersonalDataGone(r, p.account.username);
    }
  });

  test('F7: a cancelled match, an unknown match, a match of another tournament and an unknown tournament are plain 404s', async () => {
    const w = await revealWorld();
    const before = await revealCount(w);
    const sheetIsSaved = await db().tournamentMatchPlayer.count({ where: { matchId: w.m2.id, tournamentPlayerId: w.pA.id } });
    expect(sheetIsSaved, 'the cancelled match still carries pA on its sheet (so only the cancel can explain the 404)').toBe(1);
    const cancelled = await reveal(w.coord.token, w.t.id, w.m2.id, w.pA.id);
    expect(cancelled.status).toBe(404);
    expect(cancelled.body).toMatchObject({ code: 'tournament_match_not_found', message: 'Match not found' });
    const unknown = await reveal(w.coord.token, w.t.id, '00000000-0000-4000-8000-000000000000', w.pA.id);
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('tournament_match_not_found');
    const elsewhere = await reveal(w.coord.token, w.other.id, w.m1.id, w.pA.id);
    expect(elsewhere.status).toBe(404);
    expect(elsewhere.body.code).toBe('tournament_match_not_found');
    const noTournament = await reveal(w.coord.token, '00000000-0000-4000-8000-000000000000', w.m1.id, w.pA.id);
    expect(noTournament.status).toBe(404);
    expect(noTournament.body.code).toBe('tournament_not_found');
    expect(await revealCount(w)).toBe(before);
    expect(await db().adminActionLog.count({ where: { action: REVEALED, targetId: w.m2.id } })).toBe(0);
  });

  test('F8: a draft tournament refuses with the tournament-closed 409 and writes no row', async () => {
    const w = await revealWorld();
    const mine = () => db().adminActionLog.count({ where: { action: REVEALED, adminId: w.coord.id } });
    const before = await mine();
    const res = await reveal(w.coord.token, w.draft.id, w.m1.id, w.pA.id);
    expect(res.status, JSON.stringify(res.body)).toBe(409);
    expect(res.body).toMatchObject({ code: 'tournament_matches_closed', message: TOURNAMENT_CLOSED, tournamentStatus: 'draft' });
    expect(JSON.stringify(res.body)).not.toContain(w.pA.contact.emergencyPhone);
    expect(await mine()).toBe(before);
  });

  test('F9: the match detail the coordinator reads never carries the reveal rows, a reason or a contact; a coordinator cannot read the action log', async () => {
    const w = await revealWorld();
    const reason = `${qn('Private reason')} possible fracture`;
    const res = await reveal(w.coord.token, w.t.id, w.m1.id, w.pA.id, { reason });
    expect(res.status).toBe(200);
    const detail = await admin(w.coord.token, 'GET', `/tournaments/${w.t.id}/matches/${w.m1.id}`);
    expect(detail.status, JSON.stringify(detail.body)).toBe(200);
    const text = JSON.stringify(detail.body);
    expect(text).not.toContain(reason);
    expect(text).not.toContain(w.pA.contact.emergencyPhone);
    expect(text).not.toContain(w.pA.contact.emergencyName);
    expect((detail.body.history as Array<{ action: string }>).map((h) => h.action)).not.toContain(REVEALED);
    const list = await admin(w.coord.token, 'GET', `/tournaments/${w.t.id}/matches`);
    expect(JSON.stringify(list.body)).not.toContain(reason);
    // The coordinator reveals but cannot read the log (only an admin or a superadmin reads the whole log).
    const log = await admin(w.coord.token, 'GET', '/action-log');
    forbidden(log);
  });

  test('F18: a refused reveal writes one row: who, which match and player, the reason, the refusal code, and never the contact', async () => {
    const w = await revealWorld();
    const cases: Array<[string, string, string, string, string]> = [
      ['a player not on the team sheet', w.t.id, w.m1.id, w.pOff.id, 'tournament_match_player_not_found'],
      ['a player on the sheet who withdrew consent', w.t.id, w.m1.id, w.pW.id, 'tournament_match_player_not_cleared'],
      ['a cancelled match', w.t.id, w.m2.id, w.pA.id, 'tournament_match_not_found'],
      ['a draft tournament', w.draft.id, w.m1.id, w.pA.id, 'tournament_matches_closed'],
    ];
    for (const [label, tid, mid, pid, code] of cases) {
      const reason = `${qn('Refused')} ${label}`;
      const before = await logCount(REFUSED, mid);
      const shownBefore = await logCount(REVEALED, mid);
      const res = await reveal(w.coord.token, tid, mid, pid, { reason });
      expect(res.status, `${label}: ${JSON.stringify(res.body)}`).not.toBe(200);
      expect(await logCount(REFUSED, mid), `${label}: one row`).toBe(before + 1);
      expect(await logCount(REVEALED, mid), `${label}: nothing logged as shown`).toBe(shownBefore);
      const row = await logRow(REFUSED, mid);
      expect(row, label).toMatchObject({ adminId: w.coord.id, targetType: 'tournament_match', notes: `player=${pid} refused=${code} reason=${reason}` });
      for (const c of [w.pA.contact, w.pW.contact, w.pOff.contact]) {
        expect(row!.notes, label).not.toContain(c.emergencyPhone);
        expect(row!.notes, label).not.toContain(c.emergencyName);
      }
    }
    // Match staff do not read the reason: the match history leaves the refused rows out too.
    const detail = await admin(w.coord.token, 'GET', `/tournaments/${w.t.id}/matches/${w.m1.id}`);
    expect(detail.status, JSON.stringify(detail.body)).toBe(200);
    expect((detail.body.history as Array<{ action: string }>).map((h) => h.action)).not.toContain(REFUSED);
    expect(JSON.stringify(detail.body)).not.toContain('a player on the sheet who withdrew consent');
  });
});

// ===========================================================================
// JOURNEY 6, the screen: the match page in the Admin Console
// ===========================================================================
test.describe('F: emergency contact reveal, Admin Console', () => {
  test.describe.configure({ timeout: 300_000 });

  test('F10: coordinator, desktop: the control, the reason box and its rules, Cancel, what is shown, Hide, no cap, nothing kept anywhere', async ({ browser }) => {
    const w = await revealWorld();
    const page = await asStaff(browser, w.coord);
    await openMatch(page, w);
    await expectNoSidewaysScroll(page);
    // One control for every cleared player named on a sheet (2 on A, 1 on B). The two withdrawn players still stand on A's sheet,
    // with no control.
    await expect(page.getByRole('button', { name: /^Show emergency contact for / })).toHaveCount(3);
    await expect(page.getByRole('button', { name: 'Emergency contact' })).toHaveCount(3);

    const user = w.pA.account.username;
    const urlBefore = page.url();
    await opener(page, user).click();
    const form = askForm(page, user);
    await expect(form).toBeVisible();
    await expect(form).toContainText('For a match-day injury only. Say why you need it; the reason is written to the action log before the contact is shown.');
    await expect(form.getByText('5 to 300 characters.')).toBeVisible();
    const box = form.getByLabel('Reason');
    const show = form.getByRole('button', { name: 'Show contact' });
    await expect(show).toBeDisabled();
    await box.fill('    ab  ');
    await expect(show).toBeDisabled();
    await box.fill('abcd');
    await expect(show).toBeDisabled();
    await box.fill('  abcde  ');
    await expect(show).toBeEnabled();
    // The box stops at 300 characters.
    await box.fill('');
    await box.pressSequentially('z'.repeat(310));
    expect(await box.inputValue()).toHaveLength(300);
    await expect(show).toBeEnabled();

    // Cancel: nothing is asked, nothing is logged, the control comes back.
    const before = await revealCount(w);
    await form.getByRole('button', { name: 'Cancel' }).click();
    await expect(form).toHaveCount(0);
    await expect(opener(page, user)).toBeVisible();
    expect(await revealCount(w)).toBe(before);

    // Ask for real.
    const reason = `${qn('Ankle')} twisted on the pitch`;
    await opener(page, user).click();
    await askForm(page, user).getByLabel('Reason').fill(reason);
    await askForm(page, user).getByRole('button', { name: 'Show contact' }).click();
    const region = contactRegion(page, user);
    await expect(region).toBeVisible();
    await expect(region.locator('dt')).toHaveText(['Name', 'Relationship', 'Phone']);
    await expect(region.locator('dd')).toHaveText([w.pA.contact.emergencyName, w.pA.contact.emergencyRelationship, w.pA.contact.emergencyPhone]);
    await expect(region.locator('.ct-note')).toHaveText(/^This is hidden again in \d+ seconds\. Your reason was recorded in the action log\.$/);
    await expect(region.getByRole('button', { name: 'Hide' })).toBeVisible();
    // Never a guardian phone, a date of birth, an address or the account name on the page.
    const bodyText = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    expect(bodyText).not.toContain('555 0199');
    expect(bodyText).not.toContain(w.pA.account.email);
    // Nothing in the URL, the title or any browser storage.
    expect(page.url()).toBe(urlBefore);
    expect(await page.title()).not.toContain(w.pA.contact.emergencyPhone);
    const readable = await everythingScriptCanRead(page);
    expect(readable).not.toContain(w.pA.contact.emergencyPhone);
    expect(readable).not.toContain(w.pA.contact.emergencyName);
    expect(readable).not.toContain(reason);
    // Logged, with this reason.
    expect(await revealCount(w)).toBe(before + 1);
    const row = await db().adminActionLog.findFirst({ where: { action: REVEALED, targetId: w.m1.id, adminId: w.coord.id }, orderBy: { createdAt: 'desc' } });
    expect(row.notes).toBe(`player=${w.pA.id} reason=${reason}`);
    await expectNoSidewaysScroll(page);

    // Hide: gone at once, the control is back, the phone is nowhere on the page.
    await region.getByRole('button', { name: 'Hide' }).click();
    await expect(region).toHaveCount(0);
    await expect(opener(page, user)).toBeVisible();
    expect((await page.locator('body').innerText()).replace(/\s+/g, ' ')).not.toContain(w.pA.contact.emergencyPhone);

    // No cap: ask again straight away, and again.
    for (let i = 0; i < 2; i += 1) {
      await opener(page, user).click();
      await askForm(page, user).getByLabel('Reason').fill(`${qn('Again')} number ${i}`);
      await askForm(page, user).getByRole('button', { name: 'Show contact' }).click();
      await expect(region).toBeVisible();
      await region.getByRole('button', { name: 'Hide' }).click();
      await expect(region).toHaveCount(0);
    }
    expect(await revealCount(w)).toBe(before + 3);

    // A route change clears it: show it, leave by the Matches tab, come back with Back: the control, not the contact.
    await opener(page, user).click();
    await askForm(page, user).getByLabel('Reason').fill(`${qn('Leave')} the page`);
    await askForm(page, user).getByRole('button', { name: 'Show contact' }).click();
    await expect(region).toBeVisible();
    await page.getByRole('navigation', { name: 'Tournament sections' }).getByRole('link', { name: 'Matches' }).click();
    await expect(page).toHaveURL(new RegExp(`/tournaments/${w.t.id}/matches$`));
    // Wait until the match page has really been replaced (the address changes a moment before the screen does).
    await expect(page.getByRole('heading', { name: 'Team sheets' })).toHaveCount(0);
    await expect(contactRegion(page, user)).toHaveCount(0);
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Team sheets' })).toBeVisible();
    await expect(contactRegion(page, user)).toHaveCount(0);
    await expect(opener(page, user)).toBeVisible();
    expect((await page.locator('body').innerText()).replace(/\s+/g, ' ')).not.toContain(w.pA.contact.emergencyPhone);
    // A reload shows nothing either.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Team sheets' })).toBeVisible();
    await expect(contactRegion(page, user)).toHaveCount(0);
    expect(await revealCount(w)).toBe(before + 4);
    await page.context().close();
  });

  test('F11: the contact clears itself after 60 seconds and counts down on the way', async ({ browser }) => {
    test.setTimeout(240_000);
    const w = await revealWorld();
    const page = await asStaff(browser, w.coord);
    await openMatch(page, w);
    const user = w.pB.account.username;
    await opener(page, user).click();
    await askForm(page, user).getByLabel('Reason').fill(`${qn('Countdown')} check`);
    await askForm(page, user).getByRole('button', { name: 'Show contact' }).click();
    const region = contactRegion(page, user);
    await expect(region).toBeVisible();
    await expect(region).toContainText(w.pB.contact.emergencyPhone);
    const note = region.locator('.ct-note');
    await expect(note).toContainText(/hidden again in (60|59|58|57) seconds/);
    await expect
      .poll(async () => Number(/in (\d+) seconds/.exec((await note.textContent()) ?? '')?.[1] ?? '99'), { timeout: 20_000 })
      .toBeLessThan(57);
    // The one place this spec waits on the clock: the front end's own rule is 60 seconds (REVEAL_SECONDS).
    await expect(region).toHaveCount(0, { timeout: 75_000 });
    await expect(opener(page, user)).toBeVisible();
    expect((await page.locator('body').innerText()).replace(/\s+/g, ' ')).not.toContain(w.pB.contact.emergencyPhone);
    await page.context().close();
  });

  test('F12: keyboard: the control opens with Enter, Escape and Cancel reveal nothing and log nothing, Show contact submits with Enter, Hide with Enter', async ({ browser }) => {
    const w = await revealWorld();
    const page = await asStaff(browser, w.coord);
    await openMatch(page, w);
    const user = w.pA.account.username;
    const before = await revealCount(w);
    await opener(page, user).focus();
    await page.keyboard.press('Enter');
    const form = askForm(page, user);
    await expect(form).toBeVisible();
    // The form is not a dialog: the control that opened it is replaced, so focus is not handed on. Recorded, not asserted.
    const where = await page.evaluate(() => document.activeElement?.tagName ?? 'none');
    test.info().annotations.push({ type: 'focus', description: `after Enter on the control, focus is on <${where}>` });
    const box = form.getByLabel('Reason');
    await box.focus();
    await page.keyboard.type('Escape must not ask for anything');
    await page.keyboard.press('Escape');
    await expect(contactRegion(page, user)).toHaveCount(0);
    expect(await revealCount(w), 'Escape reveals and logs nothing').toBe(before);
    // Tab from the box lands on Cancel, then on Show contact.
    await box.focus();
    await page.keyboard.press('Tab');
    await expect(form.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(form).toHaveCount(0);
    await expect(opener(page, user)).toBeVisible();
    expect(await revealCount(w), 'Cancel by keyboard logs nothing').toBe(before);

    // Again, and this time send it by keyboard.
    await opener(page, user).focus();
    await page.keyboard.press('Enter');
    await askForm(page, user).getByLabel('Reason').focus();
    const reason = `${qn('Keyboard')} request`;
    await page.keyboard.type(reason);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(askForm(page, user).getByRole('button', { name: 'Show contact' })).toBeFocused();
    await page.keyboard.press('Enter');
    const region = contactRegion(page, user);
    await expect(region).toBeVisible();
    expect(await revealCount(w)).toBe(before + 1);
    await region.getByRole('button', { name: 'Hide' }).focus();
    await page.keyboard.press('Enter');
    await expect(region).toHaveCount(0);
    await page.context().close();
  });

  test('F13: a refusal from the server is shown in the form with the API’s words; nothing is revealed; Cancel clears it', async ({ browser }) => {
    const w = await revealWorld();
    const page = await asStaff(browser, w.coord);
    await openMatch(page, w);
    // Both withdrawn players still stand on the sheet, named as withdrawn, with the clearance that explains it.
    const withdrawn = page.locator('.tm-player').filter({ hasText: 'Player withdrawn' });
    await expect(withdrawn).toHaveCount(2);
    await expect(withdrawn.first()).toContainText('(Consent withdrawn)');
    const user = w.pB.account.username;
    const before = await revealCount(w);
    const refusedBefore = await logCount(REFUSED, w.m1.id);
    await opener(page, user).click();
    const form = askForm(page, user);
    const reason = `${qn('Refused')} but asked`;
    await form.getByLabel('Reason').fill(reason);
    // The page is open with the control drawn; the player then leaves the team sheet, so the server refuses.
    await setSheet(w.sup.token, w.t.id, w.m1.id, w.B.entryId, []);
    try {
      await form.getByRole('button', { name: 'Show contact' }).click();
      await expect(form.getByRole('alert')).toContainText(NOT_ON_SHEET);
      await expect(contactRegion(page, user)).toHaveCount(0);
      await expect(form.getByLabel('Reason')).toHaveValue(reason);
      expect((await page.locator('body').innerText()).replace(/\s+/g, ' ')).not.toContain(w.pB.contact.emergencyPhone);
      expect(await revealCount(w), 'a refusal writes no "shown" row').toBe(before);
      expect(await logCount(REFUSED, w.m1.id), 'and one "refused" row').toBe(refusedBefore + 1);
      await form.getByRole('button', { name: 'Cancel' }).click();
      await expect(form).toHaveCount(0);
      await expect(page.getByRole('alert')).toHaveCount(0);
      await expect(opener(page, user)).toBeVisible();
    } finally {
      // The other tests of this file share the match, so the player goes back on the sheet.
      await setSheet(w.sup.token, w.t.id, w.m1.id, w.B.entryId, [w.pB.id]);
    }
    await page.context().close();
  });

  test('F14: an admin gets the same control and the reveal is logged under the admin', async ({ browser }) => {
    const w = await revealWorld();
    const page = await asStaff(browser, w.adminU);
    await openMatch(page, w);
    const user = w.pB.account.username;
    const reason = `${qn('Admin asks')} for the contact`;
    await opener(page, user).click();
    await askForm(page, user).getByLabel('Reason').fill(reason);
    await askForm(page, user).getByRole('button', { name: 'Show contact' }).click();
    const region = contactRegion(page, user);
    await expect(region.locator('dd')).toHaveText([w.pB.contact.emergencyName, w.pB.contact.emergencyRelationship, w.pB.contact.emergencyPhone]);
    const row = await db().adminActionLog.findFirst({ where: { action: REVEALED, targetId: w.m1.id, adminId: w.adminU.id }, orderBy: { createdAt: 'desc' } });
    expect(row.notes).toBe(`player=${w.pB.id} reason=${reason}`);
    await page.context().close();
  });

  test('F15: an editor, a moderator and a vetted moderator get no control and no contact: the page shows the API’s refusal; a coordinator cannot open the Activity log', async ({ browser }) => {
    const w = await revealWorld();
    for (const [label, who] of [
      ['editor', w.editor],
      ['moderator', w.moderator],
      ['vetted moderator', w.vetted],
    ] as const) {
      const page = await asStaff(browser, who);
      await page.goto(matchUrl(w));
      await expect(page.getByRole('alert'), `${label}: the refusal is shown`).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Team sheets' }), label).toHaveCount(0);
      await expect(page.getByRole('button', { name: /emergency contact/i }), label).toHaveCount(0);
      const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
      expect(text, label).not.toContain(w.pA.contact.emergencyPhone);
      // The Matches tab: a refusal and none of the work buttons.
      await page.goto(`/tournaments/${w.t.id}/matches`);
      await expect(page.getByRole('alert'), label).toBeVisible();
      for (const name of ['Finish tournament', 'Generate fixtures', 'Add a match', 'Schedule matches']) {
        await expect(page.getByRole('button', { name }), `${label}: ${name}`).toHaveCount(0);
        await expect(page.getByRole('link', { name }), `${label}: ${name}`).toHaveCount(0);
      }
      await page.context().close();
    }
    const coord = await asStaff(browser, w.coord);
    await coord.goto('/activity');
    await expect(coord.getByTestId('no-access')).toBeVisible();
    await expect(coord.getByText('You don’t have access to this page')).toBeVisible();
    await coord.context().close();
  });

  test('F16: mobile 390: the match page, the form and the shown contact fit, nothing scrolls sideways, the form buttons are 44px tall', async ({ browser }) => {
    const w = await revealWorld();
    const page = await asStaff(browser, w.coord, MOBILE);
    await openMatch(page, w);
    await expectNoSidewaysScroll(page);
    const user = w.pA.account.username;
    await opener(page, user).click();
    const form = askForm(page, user);
    await expect(form).toBeVisible();
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.tm-actions .ct-btn')).toBeGreaterThanOrEqual(44);
    await form.getByLabel('Reason').fill(`${qn('Mobile')} reveal`);
    await form.getByRole('button', { name: 'Show contact' }).click();
    const region = contactRegion(page, user);
    await expect(region).toBeVisible();
    const box = await region.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(MOBILE.width + 1);
    await expectNoSidewaysScroll(page);
    await region.getByRole('button', { name: 'Hide' }).click();
    await expect(region).toHaveCount(0);
    await page.context().close();
  });

  test('F17: the control is drawn only for a player the reveal would serve: none for a withdrawn player, none on a cancelled match', async ({ browser }) => {
    const w = await revealWorld();
    const page = await asStaff(browser, w.coord);
    await openMatch(page, w);
    for (const p of [w.pA, w.pM, w.pB]) await expect(opener(page, p.account.username)).toBeVisible();
    // The two withdrawn players still stand on the sheet, with no control.
    const withdrawn = page.locator('.tm-player').filter({ hasText: 'Player withdrawn' });
    await expect(withdrawn).toHaveCount(2);
    await expect(withdrawn.getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Show emergency contact for / })).toHaveCount(3);

    await page.goto(`/tournaments/${w.t.id}/matches/${w.m2.id}`);
    await expect(page.getByRole('heading', { name: 'Team sheets' })).toBeVisible();
    await expect(page.locator('.tm-player').filter({ hasText: w.pA.account.username })).toHaveCount(1);
    await expect(page.getByRole('button', { name: /emergency contact/i })).toHaveCount(0);
    await page.context().close();
  });
});

// ===========================================================================
// JOURNEY 6, the Activity log: the reveal entry, its label, who can read it
// ===========================================================================
const REVEAL_LABEL = 'Tournament player emergency contact shown';

/** Opens /activity, filters to one action kind, and finds the rows that carry `text`, loading more pages until they are found. */
async function findActivityRows(page: Page, title: 'Audit log' | 'My activity', text: string, expected: number, label = REVEAL_LABEL) {
  await page.goto('/activity');
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await page.getByLabel('Action kind').selectOption({ label });
  await page.getByRole('button', { name: 'Apply filter' }).click();
  const rows = page.getByRole('row').filter({ hasText: text });
  for (let i = 0; i < 12; i += 1) {
    if ((await rows.count()) >= expected) break;
    const more = page.getByRole('button', { name: 'Load more' });
    if (!(await more.isVisible())) break;
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/admin/action-log') && r.request().method() === 'GET'),
      more.click(),
    ]);
  }
  return rows;
}

test.describe('F: emergency contact reveal, the Activity log', () => {
  test.describe.configure({ timeout: 300_000 });

  test('F20: a superadmin sees each reveal in the Audit log: its label, the match, the actor, the notes, and never the contact', async ({ browser }) => {
    const w = await revealWorld();
    const reason = `${qn('Audit trail')} reason`;
    for (let i = 0; i < 3; i += 1) {
      const res = await reveal(w.coord.token, w.t.id, w.m1.id, w.pA.id, { reason });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
    }
    expect(await db().adminActionLog.count({ where: { action: REVEALED, notes: `player=${w.pA.id} reason=${reason}` } }), 'three requests, three rows').toBe(3);
    const page = await asStaff(browser, 'super');
    const rows = await findActivityRows(page, 'Audit log', reason, 3);
    await expect(rows).toHaveCount(3);
    const row = rows.first();
    await expect(row).toContainText(REVEAL_LABEL);
    await expect(row).toContainText('Tournament match');
    await expect(row).toContainText(`Tournament match #${w.m1.id.slice(0, 8)}`);
    await expect(row).toContainText(w.coord.fullName);
    // FX13: the Notes read in words, the way a refused row does; the stored note (checked above) is unchanged.
    await expect(row).toContainText(`Player: ${w.pA.id}. Reason given: ${reason}`);
    const text = (await row.innerText()).replace(/\s+/g, ' ');
    for (const secret of [w.pA.contact.emergencyName, w.pA.contact.emergencyPhone, w.pA.account.username, w.pA.account.email, w.pA.contact.emergencyRelationship]) {
      expect(text).not.toContain(secret);
    }
    // The whole screen holds no contact detail either.
    const all = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    expect(all).not.toContain(w.pA.contact.emergencyPhone);
    await expectNoSidewaysScroll(page);
    await page.context().close();
  });

  test('F21: an admin reads the whole log too (the reveals of others), with the same label', async ({ browser }) => {
    const w = await revealWorld();
    const reason = `${qn('Admin reads')} the audit log`;
    const res = await reveal(w.coord.token, w.t.id, w.m1.id, w.pB.id, { reason });
    expect(res.status).toBe(200);
    const reader = await named('admin', qn('Log Reader Admin'));
    const page = await asStaff(browser, reader);
    const rows = await findActivityRows(page, 'Audit log', reason, 1);
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(REVEAL_LABEL);
    await expect(rows.first()).toContainText(w.coord.fullName);
    await page.context().close();
  });

  test('F22: an editor and a moderator (vetted or not) read only their own entries: the coordinator’s reveal is not there', async ({ browser }) => {
    const w = await revealWorld();
    const reason = `${qn('Not for editors')} reveal`;
    expect((await reveal(w.coord.token, w.t.id, w.m1.id, w.pB.id, { reason })).status).toBe(200);
    for (const [label, who] of [
      ['editor', w.editor],
      ['moderator', w.moderator],
      ['vetted moderator', w.vetted],
    ] as const) {
      // The API: only their own rows, so the coordinator's row is never in the answer, with or without the filter.
      const log = await admin(who.token, 'GET', `/action-log?action=${REVEALED}&limit=50`);
      expect(log.status, `${label}: ${JSON.stringify(log.body)}`).toBe(200);
      expect(JSON.stringify(log.body), label).not.toContain(reason);
      expect((log.body.items as Array<{ actor: { id: string } }>).every((i) => i.actor.id === who.id), `${label}: only their own rows`).toBe(true);
    }
    // The screen: "My activity", no Actor column, and not the reveal.
    const page = await asStaff(browser, w.editor);
    await page.goto('/activity');
    await expect(page.getByRole('heading', { level: 1, name: 'My activity' })).toBeVisible();
    await expect(page.getByLabel('Actor')).toHaveCount(0);
    await expect(page.getByText('No activity yet')).toBeVisible();
    expect((await page.locator('body').innerText())).not.toContain(reason);
    await page.context().close();
  });

  test('F23: a coordinator is refused the action log by the API (403) and by the Console (no access page)', async ({ browser }) => {
    const w = await revealWorld();
    forbidden(await admin(w.coord.token, 'GET', `/action-log?action=${REVEALED}`));
    const page = await asStaff(browser, w.coord);
    await page.goto('/activity');
    await expect(page.getByTestId('no-access')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'No access' })).toBeVisible();
    await page.context().close();
  });

  test('F24: the reveal filter lists reveals only; a refused request leaves no entry (the coordinator’s count is unchanged by a refusal)', async () => {
    const w = await revealWorld();
    const mine = () => db().adminActionLog.count({ where: { action: REVEALED, adminId: w.coord.id } });
    const before = await mine();
    const refused = await reveal(w.coord.token, w.t.id, w.m1.id, w.pOff.id, { reason: 'a refused request leaves no row' });
    expect(refused.status).toBe(404);
    expect(await mine()).toBe(before);
    const log = await admin(w.sup.token, 'GET', `/action-log?action=${REVEALED}&limit=50`);
    expect(log.status).toBe(200);
    expect((log.body.items as Array<{ action: string }>).every((i) => i.action === REVEALED)).toBe(true);
    expect(JSON.stringify(log.body)).not.toContain('a refused request leaves no row');
  });

  test('F25: a superadmin sees a refused reveal in the Audit log in plain words, with the reason and never the contact', async ({ browser }) => {
    const w = await revealWorld();
    const reason = `${qn('Shown in the log')} refused`;
    const res = await reveal(w.coord.token, w.t.id, w.m1.id, w.pOff.id, { reason });
    expect(res.status, JSON.stringify(res.body)).toBe(404);
    const page = await asStaff(browser, 'super');
    const rows = await findActivityRows(page, 'Audit log', reason, 1, REFUSED_LABEL);
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Emergency contact not shown (player not on the team sheet)');
    await expect(rows.first()).toContainText('Tournament match');
    await expect(rows.first()).toContainText(w.coord.fullName);
    // FX9: the Notes say why in words; the stored code (checked in F18) is not printed.
    await expect(rows.first()).toContainText(`Player not on the team sheet. Player: ${w.pOff.id}. Reason given: ${reason}`);
    await expect(rows.first()).not.toContainText('tournament_match_player_not_found');
    const all = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    expect(all).not.toContain(w.pOff.contact.emergencyPhone);
    expect(all).not.toContain(w.pOff.contact.emergencyName);
    await expectNoSidewaysScroll(page);
    await page.context().close();
  });
});

// ===========================================================================
// JOURNEY 7a: what a lost place releases (the contact, the guardian phone, both links, a waiting proof and its file)
//   Tournament R (open). Entry E1 (team 1): pcl cleared adult, psub adult with a proof waiting, pmg minor (guardian said yes, proof
//   waiting, withdraw link held), pmp minor (guardian not yet asked: a consent link is live), pheld adult whose proof was set aside
//   as suspected illegal imagery by a vetted moderator (the file is HELD). Entry E2 (team 2): pRem, pSelf, pGW (minor) with proofs
//   waiting, pKeep cleared and never touched. Entry E3 (team 3) is still pending.
// ===========================================================================
const releaseWorld = once(async () => {
  const t = await createTournament({ open: true });
  const T1 = await teamInTournament(t, { label: 'mgrr1' });
  const T2 = await teamInTournament(t, { label: 'mgrr2' });
  const T3 = await teamInTournament(t, { label: 'mgrr3', approve: false });
  const rev = await getReviewer();
  const pcl = await clearedAs(T1, { label: 'rcl' });
  const psub = await submittedAs(T1, { label: 'rsub' });
  const pmg = await submittedAs(T1, { age: 15, label: 'rmg' });
  const pmp = await playerOnEntry(T1, { age: 16, label: 'rmp' });
  const pmpToken = (await consentEmail(pmp.account.guardianEmail!)).token;
  const pheld = await submittedAs(T1, { label: 'rheld' });
  const setAside = await admin(rev.token, 'POST', `/tournaments/age-proofs/${pheld.id}/suspected-illegal`, { reason: 'synthetic reason for the test' });
  expect(setAside.status, JSON.stringify(setAside.body)).toBe(201);
  const record = await db().suspectedIllegalMedia.findFirst({ where: { mediaId: { startsWith: pheld.id } } });
  expect(record, 'a set-aside record exists').toBeTruthy();
  const pRem = await submittedAs(T2, { label: 'rrem' });
  const pSelf = await submittedAs(T2, { label: 'rself' });
  const pGW = await submittedAs(T2, { age: 15, label: 'rgw' });
  const pKeep = await clearedAs(T2, { label: 'rkeep' });
  return { t, T1, T2, T3, rev, pcl, psub, pmg, pmp, pmpToken, pheld, record, heldKey: record.objectKey as string, pRem, pSelf, pGW, pKeep };
});

test.describe('F: a lost place releases the contact and the proof', () => {
  test.describe.configure({ timeout: 360_000 });

  test('F30: the manager removes a player: contact, guardian phone, links and the waiting proof go; consent history stays; the other players are untouched', async () => {
    const w = await releaseWorld();
    const before = await playerCols(w.pRem.id);
    expectContactHeld(before, 'pRem');
    expect(before.ageProofStatus).toBe('submitted');
    expect(before.ageProofKey).toBeTruthy();
    expect(await fileExists(before.ageProofKey)).toBe(true);
    const keepBefore = JSON.stringify(await playerCols(w.pKeep.id));

    const res = await api('DELETE', `/teams/${w.T2.team.id}/tournament-entries/${w.T2.entryId}/players/${w.pRem.id}`, { token: w.T2.manager.token });
    expect(res.status, JSON.stringify(res.body)).toBe(204);

    const after = await playerCols(w.pRem.id);
    expect(after.removedAt).not.toBeNull();
    expectPersonalDataGone(after, 'pRem');
    expect(after.ageProofStatus, 'a waiting proof goes back to none').toBe('none');
    expect(after.ageProofSubmittedAt).toBeNull();
    expect(after.ageProofKey, 'the pointer is cleared once the file is gone').toBeNull();
    expect(await fileExists(before.ageProofKey), 'the file is deleted from storage').toBe(false);
    expect(after.consentStatus, 'the consent status is kept').toBe('given');
    expect(after.consentGivenAt).not.toBeNull();
    expect(JSON.stringify(await playerCols(w.pKeep.id)), 'another player of the same entry is untouched').toBe(keepBefore);
    expect(await clearanceOf(w.T2, w.pKeep.id)).toBe('cleared');
  });

  test('F31: an adult withdraws their own consent: released the same way, status withdrawn with its time; a second withdrawal and a minor’s attempt are refused and change nothing', async () => {
    const w = await releaseWorld();
    const before = await playerCols(w.pSelf.id);
    expectContactHeld(before, 'pSelf');
    expect(await fileExists(before.ageProofKey)).toBe(true);
    const res = await api('POST', `/users/me/tournament-players/${w.pSelf.id}/withdraw-consent`, { token: w.pSelf.account.token });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toEqual({ status: 'withdrawn' });
    const after = await playerCols(w.pSelf.id);
    expectPersonalDataGone(after, 'pSelf');
    expect(after).toMatchObject({ consentStatus: 'withdrawn', ageProofStatus: 'none', ageProofKey: null, removedAt: null });
    expect(after.consentWithdrawnAt).not.toBeNull();
    expect(after.consentGivenAt, 'when it was given is kept').not.toBeNull();
    expect(await fileExists(before.ageProofKey)).toBe(false);
    // Again: refused, nothing changes.
    const again = await api('POST', `/users/me/tournament-players/${w.pSelf.id}/withdraw-consent`, { token: w.pSelf.account.token });
    expect(again.status).toBe(403);
    expect(JSON.stringify(await playerCols(w.pSelf.id))).toBe(JSON.stringify(after));
    // A minor cannot use the adult's route: the guardian's link is the way. Nothing changes.
    const minorBefore = JSON.stringify(await playerCols(w.pmg.id));
    const minor = await api('POST', `/users/me/tournament-players/${w.pmg.id}/withdraw-consent`, { token: w.pmg.account.token });
    expect(minor.status).toBe(403);
    expect(JSON.stringify(await playerCols(w.pmg.id))).toBe(minorBefore);
    // Someone else's registration: a plain 404 (it is not theirs), and nothing changes.
    const stranger = await api('POST', `/users/me/tournament-players/${w.pKeep.id}/withdraw-consent`, { token: w.pSelf.account.token });
    expect(stranger.status).toBe(404);
    expect((await playerCols(w.pKeep.id)).emergencyPhone).toBe(w.pKeep.contact.emergencyPhone);
  });

  test('F32: a guardian withdraws by the emailed link: the minor’s contact, guardian phone and proof are released; the link works once and then is dead', async () => {
    const w = await releaseWorld();
    const before = await playerCols(w.pGW.id);
    expectContactHeld(before, 'pGW');
    expect(before.guardianPhone, 'the guardian phone the manager typed').toBe('+234 803 555 0199');
    expect(before.withdrawTokenHash, 'a withdraw link is held').not.toBeNull();
    expect(await fileExists(before.ageProofKey)).toBe(true);
    const res = await guardianWithdraw(w.pGW.withdrawToken!);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toEqual({ status: 'withdrawn' });
    const after = await playerCols(w.pGW.id);
    expectPersonalDataGone(after, 'pGW');
    expect(after).toMatchObject({ consentStatus: 'withdrawn', ageProofStatus: 'none', ageProofKey: null });
    expect(await fileExists(before.ageProofKey)).toBe(false);
    const dead = await guardianWithdraw(w.pGW.withdrawToken!);
    expect(dead.status, 'the link is used once').toBe(404);
  });

  test('F33: a pending entry releases nothing; rejecting it releases no other entry’s players; an approved entry cannot be rejected', async () => {
    const w = await releaseWorld();
    const keep = JSON.stringify(await playerCols(w.pKeep.id));
    const grid = async () => (await entryRows(w.t.id)).map((e) => `${e.id}:${e.status}`).sort();
    // Nothing happens to anybody while an entry only sits pending.
    expect((await entryRows(w.t.id)).find((e) => e.id === w.T3.entryId).status).toBe('submitted');
    expect(JSON.stringify(await playerCols(w.pKeep.id))).toBe(keep);
    // The admin rejects the pending entry: it is rejected, and nobody else is touched.
    const rej = await admin(await superToken(), 'POST', `/tournaments/${w.t.id}/entries/${w.T3.entryId}/reject`, { decisionNote: 'synthetic: not this time' });
    expect(rej.status, JSON.stringify(rej.body)).toBe(200);
    expect((await entryRows(w.t.id)).find((e) => e.id === w.T3.entryId).status).toBe('rejected');
    expect(await db().tournamentPlayer.count({ where: { entryId: w.T3.entryId } })).toBe(0);
    expect(JSON.stringify(await playerCols(w.pKeep.id))).toBe(keep);
    expect(await clearanceOf(w.T2, w.pKeep.id)).toBe('cleared');
    // An approved entry (which is the only kind that can hold players) cannot be rejected afterwards: 409, nothing released.
    const gridBefore = await grid();
    const again = await admin(await superToken(), 'POST', `/tournaments/${w.t.id}/entries/${w.T2.entryId}/reject`, {});
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('tournament_entry_already_decided');
    expect(await grid()).toEqual(gridBefore);
    expect(JSON.stringify(await playerCols(w.pKeep.id))).toBe(keep);
    // A rejected team cannot enter this tournament again.
    const reenter = await enterTeam(w.T3.manager, w.T3.team.id, w.t.id, w.t.areaIds[0]);
    expect(reenter.status, JSON.stringify(reenter.body)).toBe(409);
    // The audit row.
    const row = await logRow('tournament.entry_rejected', w.t.id);
    expect(row).toBeTruthy();
  });

  test('F34: the manager withdraws the entry: every player of it is released in one go, the files are deleted after, a held file is kept, decided outcomes and consent history stay', async () => {
    const w = await releaseWorld();
    const ids = { cl: w.pcl.id, sub: w.psub.id, mg: w.pmg.id, mp: w.pmp.id, held: w.pheld.id };
    const before: Record<string, any> = {};
    for (const [k, id] of Object.entries(ids)) before[k] = await playerCols(id);
    expect(before.cl.ageProofStatus).toBe('approved');
    expectContactHeld(before.cl, 'pcl');
    expectContactHeld(before.sub, 'psub');
    expectContactHeld(before.mg, 'pmg');
    expect(before.mg.withdrawTokenHash, 'pmg holds a withdraw link').not.toBeNull();
    expect(before.mg.guardianPhone).not.toBeNull();
    expect(before.mp.consentTokenHash, 'pmp holds a live consent link').not.toBeNull();
    expect(before.mp.consentStatus).toBe('pending');
    // The set-aside player: the proof is rejected, the key moved to the record, the file is held.
    expect(before.held).toMatchObject({ ageProofStatus: 'rejected', ageProofKey: null });
    expect(await fileExists(w.heldKey), 'the held file is in storage').toBe(true);
    const files = { sub: before.sub.ageProofKey as string, mg: before.mg.ageProofKey as string };
    expect(await fileExists(files.sub)).toBe(true);
    expect(await fileExists(files.mg)).toBe(true);
    const otherEntry = JSON.stringify(await playerCols(w.pKeep.id));

    const res = await api('DELETE', `/teams/${w.T1.team.id}/tournament-entries/${w.T1.entryId}`, { token: w.T1.manager.token });
    expect(res.status, JSON.stringify(res.body)).toBe(204);

    expect((await entryRows(w.t.id)).find((e) => e.id === w.T1.entryId).status).toBe('withdrawn');
    for (const [k, id] of Object.entries(ids)) {
      const r = await playerCols(id);
      expectPersonalDataGone(r, k);
      expect(r.removedAt, `${k}: the row stays, only the place is gone`).toBeNull();
      expect(r.consentStatus, `${k}: the consent status is kept`).toBe(before[k].consentStatus);
      expect(r.consentGivenAt?.toISOString() ?? null, `${k}: the time consent was given is kept`).toBe(before[k].consentGivenAt?.toISOString() ?? null);
    }
    // A decided proof keeps its outcome, who decided and when.
    const cl = await playerCols(w.pcl.id);
    expect(cl).toMatchObject({ ageProofStatus: 'approved', ageProofDecidedByAdminId: w.rev.id });
    expect(cl.ageProofDecidedAt).not.toBeNull();
    // A waiting proof goes back to none and its file is gone.
    for (const k of ['sub', 'mg'] as const) {
      const r = await playerCols(ids[k]);
      expect(r, k).toMatchObject({ ageProofStatus: 'none', ageProofSubmittedAt: null, ageProofKey: null });
      expect(await fileExists(files[k]), `${k}: the file is deleted`).toBe(false);
    }
    // The set-aside file is HELD: still in storage, the record unchanged.
    expect(await fileExists(w.heldKey), 'the set-aside file is kept').toBe(true);
    const record = await db().suspectedIllegalMedia.findUnique({ where: { id: w.record.id } });
    expect(record.status).toBe('set_aside');
    expect(record.objectKey).toBe(w.heldKey);
    expect(await playerCols(w.pheld.id)).toMatchObject({ ageProofStatus: 'rejected', ageProofKey: null });
    // A merely pending guardian request: the link was released, so it is dead now.
    const dead = await guardianApprove(w.pmpToken);
    expect(dead.status, 'the consent link of a released player is dead').toBe(404);
    // The guardian's withdraw link of pmg is dead too.
    const deadWithdraw = await guardianWithdraw(w.pmg.withdrawToken!);
    expect(deadWithdraw.status).toBe(404);
    // Nothing happened to the other entry.
    expect(JSON.stringify(await playerCols(w.pKeep.id))).toBe(otherEntry);
    // A player of a withdrawn entry is no longer cleared for anything.
    expect(await clearanceOf(w.T1, w.pcl.id)).toBe('removed');
  });

  test('F35: if the team enters again, nothing is restored and the player is asked again (the details can be given again)', async () => {
    const w = await releaseWorld();
    // F34 withdrew entry 1 (done here if it has not been). The same team enters again and the admin approves it.
    if ((await entryRows(w.t.id)).find((e) => e.id === w.T1.entryId).status === 'approved') {
      const gone = await api('DELETE', `/teams/${w.T1.team.id}/tournament-entries/${w.T1.entryId}`, { token: w.T1.manager.token });
      expect(gone.status, JSON.stringify(gone.body)).toBe(204);
    }
    const reenter = await enterTeam(w.T1.manager, w.T1.team.id, w.t.id, w.t.areaIds[0]);
    expect(reenter.status, JSON.stringify(reenter.body)).toBe(201);
    expect(reenter.body.id, 'a team enters a tournament once: the same row is used again').toBe(w.T1.entryId);
    await approveEntry(w.t.id, w.T1.entryId);
    const r = await playerCols(w.pcl.id);
    expectPersonalDataGone(r, 'pcl after the re-entry');
    // Not restored: the contact is not on file, so the player is not cleared.
    expect(await clearanceOf(w.T1, w.pcl.id)).toBe('awaiting_player_consent');
    // The player is asked again and can give the details again (the founder’s rule: "the guardian and the player give the details again").
    const consent = await selfConsent(w.pcl.account, w.pcl.id, contactFor('Again'));
    expect(consent.status, `an adult who is asked again can answer: ${JSON.stringify(consent.body)}`).toBe(200);
    expect(await clearanceOf(w.T1, w.pcl.id)).toBe('cleared');
  });

  test('F36: the player’s My tournaments page (web), desktop and 390: a player who withdrew their consent; nothing to upload, nothing to say yes to', async ({ page }) => {
    const w = await releaseWorld();
    // pSelf withdraws their own consent in F31 (done here if it has not been).
    if ((await playerCols(w.pSelf.id)).consentStatus === 'given') {
      const wd = await api('POST', `/users/me/tournament-players/${w.pSelf.id}/withdraw-consent`, { token: w.pSelf.account.token });
      expect(wd.status, JSON.stringify(wd.body)).toBe(200);
    }
    await webSignIn(page, w.pSelf.account);
    await page.goto('/grassroots/my-tournaments');
    await expect(page.getByRole('heading', { name: 'My tournaments' })).toBeVisible();
    const card = page.locator('li.tp-card').filter({ hasText: w.t.name });
    await expect(card).toHaveCount(1);
    await expect(card.locator('.tp-chip')).toHaveText('Consent withdrawn');
    await expect(card).toContainText('You withdrew your consent. Ask your team’s manager if you want to play again.');
    await expect(card.getByRole('link', { name: 'Upload your age proof' })).toHaveCount(0);
    await expect(card.getByRole('link', { name: 'Review and say yes' })).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    await page.setViewportSize(MOBILE);
    await expect(card).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});

// ===========================================================================
// JOURNEY 7b: cancelling a tournament (admin or superadmin only)
// ===========================================================================
const running = (opts: { name?: string } = {}) => createTournament({ start: true, name: opts.name });

test.describe('F: cancel a tournament', () => {
  test.describe.configure({ timeout: 360_000 });

  test('F40: only an admin or a superadmin may cancel: editor, moderator, vetted moderator and coordinator get 403, signed out and a player token 401; a refusal changes nothing', async () => {
    const t = await running();
    const staffRows = [
      ['editor', await staff('editor')],
      ['moderator', await staff('moderator')],
      ['vetted moderator', await staff('moderator', { vetted: true })],
      ['tournament coordinator', await staff('tournament_coordinator')],
    ] as const;
    const player = await teamInTournament(await createTournament({ open: true }));
    const snap = await snapshotOf(t.id);
    for (const [label, who] of staffRows) {
      const res = await admin(who.token, 'POST', `/tournaments/${t.id}/cancel`);
      expect(res.status, `${label}: ${JSON.stringify(res.body)}`).toBe(403);
      expect(String(res.body.message)).toMatch(/permission/i);
    }
    expect((await admin('', 'POST', `/tournaments/${t.id}/cancel`)).status).toBe(401);
    expect((await admin(player.manager.token, 'POST', `/tournaments/${t.id}/cancel`)).status).toBe(401);
    expect(await snapshotOf(t.id), 'nothing changed, nothing logged').toBe(snap);
    expect((await tournamentRow(t.id)).status).toBe('running');

    // An admin may, and a superadmin may (each on their own tournament).
    const adminU = await staff('admin');
    const res = await admin(adminU.token, 'POST', `/tournaments/${t.id}/cancel`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.status).toBe('cancelled');
    const t2 = await running();
    const sres = await admin(await superToken(), 'POST', `/tournaments/${t2.id}/cancel`);
    expect(sres.status, JSON.stringify(sres.body)).toBe(200);
    expect((await logRow('tournament.cancelled', t.id))?.adminId).toBe(adminU.id);
  });

  test('F41: cancelling an open tournament withdraws every live entry and releases every player in one go; the audit row counts, never names', async () => {
    const t = await createTournament({ open: true });
    const T1 = await teamInTournament(t, { label: 'cnl1' });
    const T2 = await teamInTournament(t, { label: 'cnl2', approve: false });
    const pc1 = await clearedAs(T1, { label: 'cpl' });
    const pc2 = await submittedAs(T1, { age: 15, label: 'cmn' });
    const pc3 = await submittedAs(T1, { label: 'csb' });
    const files = { pc2: (await playerCols(pc2.id)).ageProofKey as string, pc3: (await playerCols(pc3.id)).ageProofKey as string };
    expect(await fileExists(files.pc2)).toBe(true);
    expectContactHeld(await playerCols(pc1.id), 'pc1');
    const adminU = await staff('admin');
    const res = await admin(adminU.token, 'POST', `/tournaments/${t.id}/cancel`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const row = await tournamentRow(t.id);
    expect(row.status).toBe('cancelled');
    expect(row.cancelledAt).not.toBeNull();
    expect((await entryRows(t.id)).map((e) => e.status)).toEqual(['withdrawn', 'withdrawn']);
    for (const p of [pc1, pc2, pc3]) expectPersonalDataGone(await playerCols(p.id), p.account.username);
    expect(await playerCols(pc1.id)).toMatchObject({ ageProofStatus: 'approved', consentStatus: 'given', removedAt: null });
    expect(await playerCols(pc2.id)).toMatchObject({ ageProofStatus: 'none', ageProofKey: null, consentStatus: 'given' });
    expect(await playerCols(pc3.id)).toMatchObject({ ageProofStatus: 'none', ageProofKey: null });
    expect(await fileExists(files.pc2)).toBe(false);
    expect(await fileExists(files.pc3)).toBe(false);
    expect((await guardianWithdraw(pc2.withdrawToken!)).status, 'the guardian’s withdraw link is dead').toBe(404);
    expect(await clearanceOf(T1, pc1.id)).toBe('removed');
    // The audit row: from, count of entries withdrawn (the submitted entry counts too); no name, no email.
    const log = await logRow('tournament.cancelled', t.id);
    expect(log).toMatchObject({ adminId: adminU.id, targetType: 'tournament', notes: 'from=open entriesWithdrawn=2' });
    expect(await logCount('tournament.cancelled', t.id)).toBe(1);
    void T2;
  });

  test('F42: cancelling a RUNNING tournament (superadmin): entries withdrawn, players released, the matches are kept as they were', async () => {
    const t = await createTournament({ open: true });
    const A = await teamInTournament(t, { label: 'cr1' });
    const B = await teamInTournament(t, { label: 'cr2' });
    const p = await submittedAs(A, { label: 'crp' });
    const m = await scheduledMatch(t, A.entryId, B.entryId);
    await tournamentAction(t.id, 'start');
    const matchesBefore = JSON.stringify(await matchRows(t.id));
    const key = (await playerCols(p.id)).ageProofKey as string;
    const res = await admin(await superToken(), 'POST', `/tournaments/${t.id}/cancel`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect((await tournamentRow(t.id)).status).toBe('cancelled');
    expect((await entryRows(t.id)).map((e) => e.status)).toEqual(['withdrawn', 'withdrawn']);
    expectPersonalDataGone(await playerCols(p.id), 'the player');
    expect(await fileExists(key)).toBe(false);
    expect(JSON.stringify(await matchRows(t.id)), 'the matches are not touched').toBe(matchesBefore);
    expect((await logRow('tournament.cancelled', t.id))?.notes).toBe('from=running entriesWithdrawn=2');
    // The match no longer reads publicly, and the staff can no longer write to it.
    expect((await api('GET', `/public/tournaments/${t.id}/matches/${m.id}`)).status).toBe(404);
    const write = await matchAction(await superToken(), t.id, m.id, 'postpone');
    expect(write.status).toBe(409);
    expect(write.body).toMatchObject({ code: 'tournament_matches_closed', tournamentStatus: 'cancelled' });
  });

  test('F43: cancelling a draft works too; cancelling twice is a no-op with one audit row; a finished tournament cannot be cancelled', async () => {
    const draft = await createTournament({});
    const sup = await superToken();
    const first = await admin(sup, 'POST', `/tournaments/${draft.id}/cancel`);
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    expect((await logRow('tournament.cancelled', draft.id))?.notes).toBe('from=draft entriesWithdrawn=0');
    const cancelledAt = (await tournamentRow(draft.id)).cancelledAt;
    const second = await admin(sup, 'POST', `/tournaments/${draft.id}/cancel`);
    expect(second.status, 'a second cancel is "already done"').toBe(200);
    expect(second.body.status).toBe('cancelled');
    expect(await logCount('tournament.cancelled', draft.id), 'no second audit row').toBe(1);
    expect((await tournamentRow(draft.id)).cancelledAt.toISOString()).toBe(cancelledAt.toISOString());

    const fin = await running();
    const done = await admin(sup, 'POST', `/tournaments/${fin.id}/finish`);
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    const refused = await admin(sup, 'POST', `/tournaments/${fin.id}/cancel`);
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ code: 'tournament_finished', message: 'A finished tournament can’t be cancelled' });
    expect((await tournamentRow(fin.id)).status).toBe('finished');
    expect(await logCount('tournament.cancelled', fin.id)).toBe(0);
  });

  test('F44: a cancelled tournament vanishes from the public list and pages (404), and nothing about it can be changed any more (409)', async ({ page, browser }) => {
    const t = await createTournament({ open: true });
    const T1 = await teamInTournament(t, { label: 'vn1' });
    // Public before: the detail, the area page and the list (first page: it is the newest tournament).
    expect((await api('GET', `/public/tournaments/${t.id}`)).status).toBe(200);
    const listBefore = await api('GET', '/public/tournaments');
    expect(listBefore.status).toBe(200);
    expect(JSON.stringify(listBefore.body)).toContain(t.id);
    await page.goto(`/grassroots/tournaments/${t.id}`);
    await expect(page.getByRole('heading', { level: 1, name: t.name })).toBeVisible();

    const sup = await superToken();
    expect((await admin(sup, 'POST', `/tournaments/${t.id}/cancel`)).status).toBe(200);
    const detail = await api('GET', `/public/tournaments/${t.id}`);
    expect(detail.status).toBe(404);
    expect((await api('GET', `/public/tournaments/${t.id}/areas/${t.areaIds[0]}/teams`)).status).toBe(404);
    expect((await api('GET', `/public/tournaments/${t.id}/matches`)).status).toBe(404);
    expect((await api('GET', `/public/tournaments/${t.id}/stages/${t.stageIds[0]}/standings?areaId=${t.areaIds[0]}`)).status).toBe(404);
    const listAfter = await api('GET', '/public/tournaments');
    expect(listAfter.status).toBe(200);
    expect(JSON.stringify(listAfter.body), 'gone from the public list').not.toContain(t.id);

    // The web page: the same "not found" page as a tournament that never existed. A fresh browser: public reads are cached by the browser for
    // a few minutes, so the window that looked at the open tournament would still show it.
    test.info().annotations.push({ type: 'observation', description: 'A browser that already loaded the open tournament keeps showing it until its cached public read expires.' });
    const fresh = await (await browser.newContext({ baseURL: URLS.web })).newPage();
    await fresh.goto(`/grassroots/tournaments/${t.id}`);
    await expect(fresh.getByText('Tournament not found')).toBeVisible();
    await expect(fresh.getByText('This tournament may not be open to the public, or the link may be wrong.')).toBeVisible();
    await expect(fresh.getByRole('heading', { level: 1, name: t.name })).toHaveCount(0);
    await expectNoSidewaysScroll(fresh);
    await fresh.setViewportSize(MOBILE);
    await expectNoSidewaysScroll(fresh);
    await fresh.setViewportSize(DESKTOP);
    await fresh.goto(`/grassroots/tournaments/${t.id}/results`);
    await expect(fresh.getByText('Tournament not found')).toBeVisible();
    await fresh.context().close();

    // Final: every further change is a 409.
    const final: Array<[string, Promise<{ status: number; body: any }>, string | null]> = [
      ['edit', admin(sup, 'PATCH', `/tournaments/${t.id}`, { name: 'Renamed after the cancel' }), 'tournament_not_editable'],
      ['edit a stage', admin(sup, 'PATCH', `/tournaments/${t.id}/stages/${t.stageIds[0]}`, { name: 'Renamed stage' }), 'tournament_stages_locked'],
      ['open', admin(sup, 'POST', `/tournaments/${t.id}/open`), 'tournament_not_draft'],
      ['start', admin(sup, 'POST', `/tournaments/${t.id}/start`), 'tournament_not_open'],
      ['close registration', admin(sup, 'POST', `/tournaments/${t.id}/close-registration`), 'tournament_not_open'],
      ['reopen registration', admin(sup, 'POST', `/tournaments/${t.id}/reopen-registration`), 'tournament_not_open'],
      ['finish', admin(sup, 'POST', `/tournaments/${t.id}/finish`), 'tournament_not_running'],
      ['add an area', admin(sup, 'POST', `/tournaments/${t.id}/areas`, { names: ['Late Area'] }), 'tournament_areas_locked'],
      ['add a stage', admin(sup, 'POST', `/tournaments/${t.id}/stages`, { name: 'Late Stage', scope: 'overall', format: 'knockout' }), 'tournament_stages_locked'],
      ['approve an entry', admin(sup, 'POST', `/tournaments/${t.id}/entries/${T1.entryId}/approve`), 'tournament_entries_locked'],
      ['show player names', setPlayerNames(t.id, true), 'tournament_cancelled'],
      [
        'add a match',
        admin(sup, 'POST', `/tournaments/${t.id}/matches`, { stageId: t.stageIds[0], areaId: t.areaIds[0], homeEntryId: T1.entryId, awayEntryId: T1.entryId }),
        'tournament_matches_closed',
      ],
    ];
    for (const [label, call, code] of final) {
      const res = await call;
      expect(res.status, `${label}: ${JSON.stringify(res.body)}`).toBe(409);
      if (code) expect(res.body.code, label).toBe(code);
    }
    // A team cannot enter it either, and the entry stays withdrawn.
    const anotherManager = await makeManager('cnx');
    const anotherTeam = await makeTeam(anotherManager);
    const entered = await enterTeam(anotherManager, anotherTeam.id, t.id, t.areaIds[0]);
    expect(entered.status).toBeGreaterThanOrEqual(400);
    expect((await tournamentRow(t.id)).status).toBe('cancelled');
    expect(await db().tournamentEntry.count({ where: { tournamentId: t.id } })).toBe(1);
  });
});

// ===========================================================================
// JOURNEY 7c: finishing a tournament (admin or superadmin only, by hand only)
// ===========================================================================
const FINISH_NOT_RUNNING = 'Only a running tournament can be finished.';
const FUTURE = () => new Date(Date.now() + 41 * 86_400_000).toISOString();
const played = (home: number, away: number, goals?: unknown[]) => ({ resultType: 'played', homeScore: home, awayScore: away, ...(goals ? { goals } : {}) });

/** A running tournament with `n` approved teams (area 0), nothing else. */
async function runningWith(n: number, opts: { dispute?: number; names?: boolean } = {}): Promise<{ t: TournamentWorld; teams: TeamEntry[] }> {
  const t = await createTournament({ open: true });
  const teams: TeamEntry[] = [];
  for (let i = 0; i < n; i += 1) teams.push(await teamInTournament(t, { label: `fw${i}` }));
  if (opts.dispute) {
    const patch = await admin(await superToken(), 'PATCH', `/tournaments/${t.id}`, { disputeWindowHours: opts.dispute });
    expect(patch.status, JSON.stringify(patch.body)).toBe(200);
  }
  if (opts.names) expect((await setPlayerNames(t.id, true)).status).toBe(200);
  await tournamentAction(t.id, 'start');
  return { t, teams };
}
const resultOf = async (tid: string, mid: string, h: number, a: number, goals?: unknown[]) => {
  const res = await matchAction(await superToken(), tid, mid, 'result', played(h, a, goals));
  expect(res.status, JSON.stringify(res.body)).toBe(200);
};
const confirmed = async (tid: string, mid: string, h: number, a: number) => {
  await resultOf(tid, mid, h, a);
  const res = await matchAction(await superToken(), tid, mid, 'confirm');
  expect(res.status, JSON.stringify(res.body)).toBe(200);
};
const statusesOf = async (tid: string) => (await matchRows(tid)).map((m) => m.status as string).sort();
const finishCheck = (token: string, tid: string) => admin(token, 'GET', `/tournaments/${tid}/finish-check`);

// ---------------------------------------------------------------------------
// The world that is finished once and then looked at from every side (F54 to F58, F60s)
//   Tf (names on): teams A B C D in area 0. pA1 cleared (A), pA2 proof waiting (A), pB1 minor cleared (B).
//   mC A v B confirmed 2-1 with three scorers; mE C v D result entered 1-0; mS A v C scheduled and published, sheet A [pA1];
//   mX B v D scheduled, NOT published. Tx: another running tournament with a cleared and a waiting player and one match.
// ---------------------------------------------------------------------------
const finishedWorld = once(async () => {
  const sup = await superToken();
  const t = await createTournament({ open: true });
  const A = await teamInTournament(t, { label: 'fta' });
  const B = await teamInTournament(t, { label: 'ftb' });
  const C = await teamInTournament(t, { label: 'ftc' });
  const D = await teamInTournament(t, { label: 'ftd' });
  const pA1 = await clearedAs(A, { label: 'fpa' });
  const pA2 = await submittedAs(A, { label: 'fps' });
  const pB1 = await clearedAs(B, { age: 15, label: 'fpb' });
  expect((await setPlayerNames(t.id, true)).status).toBe(200);
  const mC = await scheduledMatch(t, A.entryId, B.entryId);
  await setSheet(sup, t.id, mC.id, A.entryId, [pA1.id]);
  await setSheet(sup, t.id, mC.id, B.entryId, [pB1.id]);
  await resultOf(t.id, mC.id, 2, 1, [
    { entryId: A.entryId, tournamentPlayerId: pA1.id, minute: 10 },
    { entryId: A.entryId, tournamentPlayerId: pA1.id, minute: 50 },
    { entryId: B.entryId, tournamentPlayerId: pB1.id, minute: 70 },
  ]);
  expect((await matchAction(sup, t.id, mC.id, 'confirm')).status).toBe(200);
  const mE = await scheduledMatch(t, C.entryId, D.entryId);
  await resultOf(t.id, mE.id, 1, 0);
  const mS = await scheduledMatch(t, A.entryId, C.entryId);
  await setSheet(sup, t.id, mS.id, A.entryId, [pA1.id]);
  const mX = await scheduledMatch(t, B.entryId, D.entryId, { publish: false });
  await tournamentAction(t.id, 'start');

  const x = await createTournament({ open: true });
  const X1 = await teamInTournament(x, { label: 'ftx1' });
  const X2 = await teamInTournament(x, { label: 'ftx2' });
  const pX1 = await clearedAs(X1, { label: 'fxp' });
  const pX2 = await submittedAs(X1, { label: 'fxs' });
  const mXX = await scheduledMatch(x, X1.entryId, X2.entryId);
  await setSheet(sup, x.id, mXX.id, X1.entryId, [pX1.id]);
  await tournamentAction(x.id, 'start');

  const before = {
    pA1: await playerCols(pA1.id),
    pA2: await playerCols(pA2.id),
    pB1: await playerCols(pB1.id),
    pX1: await playerCols(pX1.id),
    pX2: await playerCols(pX2.id),
    x: await snapshotOf(x.id),
    stageStatuses: (await db().tournamentStage.findMany({ where: { tournamentId: t.id } })).map((s: { status: string }) => s.status),
  };
  const fileA2Before = await fileExists(before.pA2.ageProofKey);
  const fileX2Before = await fileExists(before.pX2.ageProofKey);
  const finisher = await staff('admin');
  const finish = await admin(finisher.token, 'POST', `/tournaments/${t.id}/finish`, { acknowledgeOpenMatches: true });
  return { t, A, B, C, D, pA1, pA2, pB1, mC, mE, mS, mX, x, X1, X2, pX1, pX2, mXX, before, fileA2Before, fileX2Before, finisher, finish, sup };
});
type FinishedWorld = Awaited<ReturnType<typeof finishedWorld>>;

test.describe('F: finishing a tournament, API', () => {
  test.describe.configure({ timeout: 360_000 });

  test('F50: finish-check and finish are for an admin and a superadmin only; every other role is refused and nothing changes', async () => {
    const t1 = await createTournament({ start: true });
    const t2 = await createTournament({ start: true });
    const player = await makeManager('fin');
    const rows = [
      ['tournament coordinator', await staff('tournament_coordinator')],
      ['editor', await staff('editor')],
      ['moderator', await staff('moderator')],
      ['vetted moderator', await staff('moderator', { vetted: true })],
    ] as const;
    const snap = await snapshotOf(t1.id);
    for (const [label, who] of rows) {
      const check = await finishCheck(who.token, t1.id);
      expect(check.status, `${label} finish-check ${JSON.stringify(check.body)}`).toBe(403);
      expect(String(check.body.message)).toMatch(/permission/i);
      const fin = await admin(who.token, 'POST', `/tournaments/${t1.id}/finish`, {});
      expect(fin.status, `${label} finish ${JSON.stringify(fin.body)}`).toBe(403);
      expect(String(fin.body.message)).toMatch(/permission/i);
    }
    expect((await finishCheck('', t1.id)).status).toBe(401);
    expect((await admin('', 'POST', `/tournaments/${t1.id}/finish`, {})).status).toBe(401);
    expect((await finishCheck(player.token, t1.id)).status, 'a player token is not staff').toBe(401);
    expect((await admin(player.token, 'POST', `/tournaments/${t1.id}/finish`, {})).status).toBe(401);
    expect(await snapshotOf(t1.id), 'a refusal changes nothing and logs nothing').toBe(snap);
    expect((await tournamentRow(t1.id)).status).toBe('running');

    // The check as a superadmin: the shape of the answer for a tournament with no matches.
    const sup = await superToken();
    const check = await finishCheck(sup, t1.id);
    expect(check.status, JSON.stringify(check.body)).toBe(200);
    expect(check.body).toMatchObject({
      canFinish: true,
      status: 'running',
      counts: { scheduled: 0, postponed: 0, resultEntered: 0, disputed: 0, confirmed: 0, cancelled: 0 },
      blockers: [],
      openMatches: 0,
      needsAcknowledgement: false,
    });
    expect(await snapshotOf(t1.id), 'the check is read only').toBe(snap);

    // An admin finishes one, a superadmin the other.
    const adminU = await staff('admin');
    const a = await admin(adminU.token, 'POST', `/tournaments/${t1.id}/finish`, {});
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    expect(a.body.status).toBe('finished');
    expect((await tournamentRow(t1.id)).finishedByAdminId).toBe(adminU.id);
    expect(await logRow('tournament.finished', t1.id)).toMatchObject({ adminId: adminU.id, targetType: 'tournament' });
    const s = await admin(sup, 'POST', `/tournaments/${t2.id}/finish`);
    expect(s.status, JSON.stringify(s.body)).toBe(200);
    const superRow = await superAdminRow();
    expect((await tournamentRow(t2.id)).finishedByAdminId).toBe(superRow!.id);
    expect((await tournamentRow(t2.id)).finishedAt).not.toBeNull();
  });

  test('F51: only a running tournament can be finished: draft, open, cancelled and finished all answer 409 tournament_not_running; the check says so without changing anything', async () => {
    const sup = await superToken();
    const draft = await createTournament({});
    const open = await createTournament({ open: true });
    const cancelled = await createTournament({ open: true });
    await tournamentAction(cancelled.id, 'cancel');
    const done = await createTournament({ start: true });
    await tournamentAction(done.id, 'finish');
    for (const [label, tid, status] of [
      ['draft', draft.id, 'draft'],
      ['open', open.id, 'open'],
      ['cancelled', cancelled.id, 'cancelled'],
      ['finished', done.id, 'finished'],
    ] as const) {
      const before = await snapshotOf(tid);
      const fin = await admin(sup, 'POST', `/tournaments/${tid}/finish`, { acknowledgeOpenMatches: true });
      expect(fin.status, `${label}: ${JSON.stringify(fin.body)}`).toBe(409);
      expect(fin.body, label).toMatchObject({ code: 'tournament_not_running', message: FINISH_NOT_RUNNING });
      const check = await finishCheck(sup, tid);
      expect(check.status, label).toBe(200);
      expect(check.body, label).toMatchObject({ canFinish: false, status });
      expect(check.body.blockers.map((b: { code: string }) => b.code), label).toContain('tournament_not_running');
      expect(await snapshotOf(tid), `${label}: nothing changed`).toBe(before);
    }
    expect(await logCount('tournament.finished', done.id), 'the one finish is the only row').toBe(1);
    expect(await logCount('tournament.finished', draft.id)).toBe(0);
  });

  test('F52: matches that are not confirmed need an explicit yes; the refusal names the counts; saying yes leaves them exactly as they were', async () => {
    const { t, teams } = await runningWith(4);
    const [A, B, C, D] = teams;
    const sup = await superToken();
    const m1 = await scheduledMatch(t, A.entryId, B.entryId);
    const m2 = await scheduledMatch(t, C.entryId, D.entryId);
    const m3 = await scheduledMatch(t, A.entryId, C.entryId);
    const m4 = await scheduledMatch(t, B.entryId, D.entryId);
    await confirmed(t.id, m1.id, 1, 0);
    expect((await matchAction(sup, t.id, m3.id, 'postpone')).status).toBe(200);
    await resultOf(t.id, m4.id, 0, 0);
    // m2 stays scheduled: 1 confirmed, 1 scheduled, 1 postponed, 1 result entered.
    const check = await finishCheck(sup, t.id);
    expect(check.body).toMatchObject({
      canFinish: true,
      counts: { scheduled: 1, postponed: 1, resultEntered: 1, disputed: 0, confirmed: 1, cancelled: 0 },
      openMatches: 3,
      needsAcknowledgement: true,
      blockers: [],
    });
    const snap = await snapshotOf(t.id);
    const refused = await admin(sup, 'POST', `/tournaments/${t.id}/finish`, {});
    expect(refused.status, JSON.stringify(refused.body)).toBe(409);
    expect(refused.body).toMatchObject({
      code: 'tournament_open_matches',
      message: '3 matches have no confirmed result yet (1 scheduled, 1 postponed, 1 with a result not yet confirmed). Finishing leaves them as they are. Confirm that to finish anyway.',
      scheduled: 1,
      postponed: 1,
      resultEntered: 1,
      acknowledgeOpenMatches: false,
    });
    const falseAck = await admin(sup, 'POST', `/tournaments/${t.id}/finish`, { acknowledgeOpenMatches: false });
    expect(falseAck.status, 'an explicit "no" is a no').toBe(409);
    const junk = await admin(sup, 'POST', `/tournaments/${t.id}/finish`, { acknowledgeOpenMatches: 'yes' });
    expect(junk.status, 'a word is not a yes').toBe(400);
    const extra = await admin(sup, 'POST', `/tournaments/${t.id}/finish`, { acknowledgeOpenMatches: true, anything: 1 });
    expect(extra.status, 'an unknown field is refused').toBe(400);
    expect(await snapshotOf(t.id), 'nothing changed by any refusal').toBe(snap);
    expect((await tournamentRow(t.id)).status).toBe('running');

    const matchesBefore = JSON.stringify(await matchRows(t.id));
    const ok = await admin(sup, 'POST', `/tournaments/${t.id}/finish`, { acknowledgeOpenMatches: true });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(JSON.stringify(await matchRows(t.id)), 'the open matches are not cancelled and not confirmed').toBe(matchesBefore);
    expect(await statusesOf(t.id)).toEqual(['confirmed', 'postponed', 'result_entered', 'scheduled']);
    expect((await logRow('tournament.finished', t.id))?.notes).toBe(
      'from=running scheduled=1 postponed=1 resultEntered=1 disputed=0 confirmed=1 cancelled=0 acknowledgedOpenMatches=true playersReleased=0',
    );
    void m2;
  });

  test('F53: a disputed result blocks the finish whatever is acknowledged; a tournament whose every match is decided does not finish by itself', async () => {
    const { t, teams } = await runningWith(2, { dispute: 48 });
    const [A, B] = teams;
    const sup = await superToken();
    const m = await scheduledMatch(t, A.entryId, B.entryId);
    await resultOf(t.id, m.id, 3, 0);
    const dispute = await api('POST', `/teams/${B.team.id}/tournament-entries/${B.entryId}/matches/${m.id}/dispute`, {
      token: B.manager.token,
      body: { note: 'The score was 3 to 1.' },
    });
    expect(dispute.status, JSON.stringify(dispute.body)).toBe(200);
    expect((await matchRows(t.id))[0].status).toBe('disputed');

    const check = await finishCheck(sup, t.id);
    expect(check.body).toMatchObject({ canFinish: false, counts: { disputed: 1 }, openMatches: 0, needsAcknowledgement: false });
    expect(check.body.blockers).toEqual([
      { code: 'tournament_disputed_matches', message: '1 match is disputed. Resolve it before finishing the tournament.', count: 1 },
    ]);
    for (const body of [{}, { acknowledgeOpenMatches: true }]) {
      const res = await admin(sup, 'POST', `/tournaments/${t.id}/finish`, body);
      expect(res.status, JSON.stringify(res.body)).toBe(409);
      expect(res.body).toMatchObject({ code: 'tournament_disputed_matches', message: '1 match is disputed. Resolve it before finishing the tournament.', disputed: 1 });
    }
    expect((await tournamentRow(t.id)).status).toBe('running');
    expect(await logCount('tournament.finished', t.id)).toBe(0);

    // Resolve it: the original result stands. Now every match is decided.
    const resolved = await matchAction(sup, t.id, m.id, 'resolve-dispute', { resolutionNote: 'The scorer sheet says 3 to 0.' });
    expect(resolved.status, JSON.stringify(resolved.body)).toBe(200);
    expect(await statusesOf(t.id)).toEqual(['confirmed']);
    const ready = await finishCheck(sup, t.id);
    expect(ready.body).toMatchObject({ canFinish: true, openMatches: 0, needsAcknowledgement: false, blockers: [] });

    // Nothing finishes it: not the last result, not time passing, not reading it from anywhere.
    await new Promise((r) => setTimeout(r, 4_000));
    await api('GET', `/public/tournaments/${t.id}`);
    await finishCheck(sup, t.id);
    expect((await tournamentRow(t.id)).status, 'still running: a tournament finishes only when an admin chooses').toBe('running');
    expect((await tournamentRow(t.id)).finishedAt).toBeNull();
    expect(await logCount('tournament.finished', t.id)).toBe(0);
    expect((await db().tournamentStage.findMany({ where: { tournamentId: t.id } })).every((s: { status: string }) => s.status !== 'finished')).toBe(true);

    // And with nothing open, no acknowledgement is needed.
    const done = await admin(sup, 'POST', `/tournaments/${t.id}/finish`);
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    expect((await logRow('tournament.finished', t.id))?.notes).toBe(
      'from=running scheduled=0 postponed=0 resultEntered=0 disputed=0 confirmed=1 cancelled=0 acknowledgedOpenMatches=false playersReleased=0',
    );
  });

  test('F54: finishing releases every contact and proof file, keeps consent and decided proofs, leaves the entries approved, writes one row, and leaves another tournament untouched', async () => {
    const w = await finishedWorld();
    expect(w.finish.status, JSON.stringify(w.finish.body)).toBe(200);
    expect(w.finish.body.status).toBe('finished');
    // The "before" picture proves the checks below prove something.
    expectContactHeld(w.before.pA1, 'pA1');
    expectContactHeld(w.before.pB1, 'pB1');
    expectContactHeld(w.before.pA2, 'pA2');
    expect(w.fileA2Before, 'the waiting proof had a stored file').toBe(true);

    const row = await tournamentRow(w.t.id);
    expect(row.status).toBe('finished');
    expect(row.finishedAt).not.toBeNull();
    expect(row.finishedByAdminId).toBe(w.finisher.id);
    expect(row.cancelledAt).toBeNull();
    expect((await db().tournamentStage.findMany({ where: { tournamentId: w.t.id } })).map((s: { status: string }) => s.status), 'every stage is finished').toEqual(
      w.before.stageStatuses.map(() => 'finished'),
    );
    expect((await entryRows(w.t.id)).map((e) => e.status), 'a finish does not withdraw anyone').toEqual(['approved', 'approved', 'approved', 'approved']);

    for (const [label, p] of [['pA1', w.pA1], ['pA2', w.pA2], ['pB1', w.pB1]] as const) {
      expectPersonalDataGone(await playerCols(p.id), label);
    }
    // Consent stays (the record), a decided proof keeps its outcome, a waiting proof goes back to none and its file is deleted.
    const a1 = await playerCols(w.pA1.id);
    expect(a1).toMatchObject({ consentStatus: 'given', ageProofStatus: 'approved', removedAt: null });
    expect(a1.consentGivenAt).not.toBeNull();
    expect(a1.ageProofDecidedAt).not.toBeNull();
    expect(a1.ageProofDecidedByAdminId).toBe(w.before.pA1.ageProofDecidedByAdminId);
    expect(await playerCols(w.pB1.id)).toMatchObject({ consentStatus: 'given', ageProofStatus: 'approved' });
    const a2 = await playerCols(w.pA2.id);
    expect(a2).toMatchObject({ consentStatus: 'given', ageProofStatus: 'none', ageProofKey: null, ageProofSubmittedAt: null });
    expect(await fileExists(w.before.pA2.ageProofKey), 'the waiting proof file is gone').toBe(false);
    for (const [label, key] of [['pA1', w.before.pA1.ageProofKey], ['pB1', w.before.pB1.ageProofKey]] as const) {
      if (key) expect(await fileExists(key), `${label}: no document is kept`).toBe(false);
    }
    // The guardian's withdraw link no longer exists.
    expect((await guardianWithdraw(w.pB1.withdrawToken!)).status).toBe(404);
    // A cleared player stays cleared: a finished tournament asks for no contact.
    expect(await clearanceOf(w.A, w.pA1.id)).toBe('cleared');
    expect(await clearanceOf(w.B, w.pB1.id)).toBe('cleared');

    // One audit row with counts only.
    expect(await logCount('tournament.finished', w.t.id)).toBe(1);
    expect(await logRow('tournament.finished', w.t.id)).toEqual({
      action: 'tournament.finished',
      adminId: w.finisher.id,
      targetType: 'tournament',
      notes: 'from=running scheduled=2 postponed=0 resultEntered=1 disputed=0 confirmed=1 cancelled=0 acknowledgedOpenMatches=true playersReleased=3',
    });
    // The matches: nothing was confirmed, cancelled or changed by the finish.
    expect(await statusesOf(w.t.id)).toEqual(['confirmed', 'result_entered', 'scheduled', 'scheduled']);

    // The other tournament, running at the same time, holds every contact and file it held.
    expect(await snapshotOf(w.x.id), 'the other tournament is exactly as it was').toBe(w.before.x);
    expect((await tournamentRow(w.x.id)).status).toBe('running');
    expectContactHeld(await playerCols(w.pX1.id), 'pX1');
    expect(await playerCols(w.pX2.id)).toMatchObject({ ageProofStatus: 'submitted', ageProofKey: w.before.pX2.ageProofKey });
    expect(w.fileX2Before).toBe(true);
    expect(await fileExists(w.before.pX2.ageProofKey), 'its waiting proof file is still there').toBe(true);
    expect(await logCount('tournament.finished', w.x.id)).toBe(0);

    // A second finish, a cancel and an edit are all refused, with nothing logged.
    const sup = w.sup;
    const again = await admin(sup, 'POST', `/tournaments/${w.t.id}/finish`, { acknowledgeOpenMatches: true });
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ code: 'tournament_not_running' });
    const cancel = await admin(sup, 'POST', `/tournaments/${w.t.id}/cancel`);
    expect(cancel.status).toBe(409);
    expect(cancel.body).toMatchObject({ code: 'tournament_finished' });
    const edit = await admin(sup, 'PATCH', `/tournaments/${w.t.id}`, { name: 'Renamed after the finish' });
    expect(edit.status).toBe(409);
    expect(edit.body).toMatchObject({ code: 'tournament_not_editable' });
    expect(await logCount('tournament.finished', w.t.id)).toBe(1);
    expect(await logCount('tournament.cancelled', w.t.id)).toBe(0);
    expect((await tournamentRow(w.t.id)).name).toBe(w.t.name);
  });

  test('F55: after a finish every match write answers one plain 409 for a coordinator, an admin and a superadmin, and writes nothing', async () => {
    const w = await finishedWorld();
    expect(w.finish.status).toBe(200);
    const tid = w.t.id;
    const stage = w.t.stageIds[0];
    const area = w.t.areaIds[0];
    const calls: Array<[string, (token: string) => Promise<{ status: number; body: any }>]> = [
      ['create a match', (k) => admin(k, 'POST', `/tournaments/${tid}/matches`, { stageId: stage, areaId: area, homeEntryId: w.A.entryId, awayEntryId: w.D.entryId, scheduledAt: FUTURE(), venueName: 'Late' })],
      ['edit a match', (k) => admin(k, 'PATCH', `/tournaments/${tid}/matches/${w.mX.id}`, { venueName: 'Elsewhere' })],
      ['postpone', (k) => matchAction(k, tid, w.mS.id, 'postpone')],
      ['cancel a match', (k) => matchAction(k, tid, w.mS.id, 'cancel', {})],
      ['reschedule', (k) => matchAction(k, tid, w.mS.id, 'reschedule', { scheduledAt: FUTURE() })],
      ['enter a result', (k) => matchAction(k, tid, w.mS.id, 'result', played(1, 0))],
      ['correct a result', (k) => matchAction(k, tid, w.mE.id, 'result', played(4, 4))],
      ['confirm', (k) => matchAction(k, tid, w.mE.id, 'confirm')],
      ['resolve a dispute', (k) => matchAction(k, tid, w.mE.id, 'resolve-dispute', { resolutionNote: 'late' })],
      ['publish', (k) => matchAction(k, tid, w.mX.id, 'publish')],
      ['unpublish', (k) => matchAction(k, tid, w.mS.id, 'unpublish')],
      ['publish a stage', (k) => admin(k, 'POST', `/tournaments/${tid}/matches/publish`, { stageId: stage })],
      ['save a team sheet', (k) => admin(k, 'PUT', `/tournaments/${tid}/matches/${w.mS.id}/team-sheet/${w.A.entryId}`, { players: [{ tournamentPlayerId: w.pA1.id, shirtNumber: 9 }] })],
      ['generate fixtures', (k) => admin(k, 'POST', `/tournaments/${tid}/stages/${stage}/generate`, { areaId: area, replace: true })],
      ['preview fixtures', (k) => admin(k, 'POST', `/tournaments/${tid}/stages/${stage}/generate`, { areaId: area, preview: true })],
      ['generate every area', (k) => admin(k, 'POST', `/tournaments/${tid}/stages/${stage}/generate-all`, { preview: true })],
      ['schedule', (k) => admin(k, 'POST', `/tournaments/${tid}/matches/schedule`, { stageId: stage, areaId: area, startsAt: '2027-03-14T10:00', intervalMinutes: 60, venueName: 'Late' })],
      ['apply progression', (k) => admin(k, 'POST', `/tournaments/${tid}/stages/${stage}/progression`, { areaId: area, preview: true })],
      ['set the standings order', (k) => admin(k, 'PUT', `/tournaments/${tid}/stages/${stage}/standings-order`, { areaId: area, entryIds: [w.A.entryId, w.B.entryId] })],
    ];
    const roles = [
      ['tournament coordinator', (await staff('tournament_coordinator')).token],
      ['admin', (await staff('admin')).token],
      ['superadmin', await superToken()],
    ] as const;
    const before = await snapshotOf(tid);
    for (const [role, token] of roles) {
      for (const [label, call] of calls) {
        const res = await call(token);
        expect({ role, label, status: res.status, body: res.body }).toMatchObject({
          role,
          label,
          status: 409,
          body: { code: 'tournament_matches_closed', message: FINISHED_MSG, tournamentStatus: 'finished' },
        });
      }
    }
    expect(await snapshotOf(tid), 'not one row changed, not one audit row was added').toBe(before);

    // The manager's own routes, too.
    const sheet = await api('PUT', `/teams/${w.A.team.id}/tournament-entries/${w.A.entryId}/matches/${w.mS.id}/team-sheet`, { token: w.A.manager.token, body: { players: [] } });
    expect(sheet.status, JSON.stringify(sheet.body)).toBe(409);
    expect(sheet.body).toMatchObject({ code: 'tournament_matches_closed', message: FINISHED_MSG });
    const dispute = await api('POST', `/teams/${w.C.team.id}/tournament-entries/${w.C.entryId}/matches/${w.mE.id}/dispute`, { token: w.C.manager.token, body: { note: 'Too late.' } });
    expect(dispute.status, JSON.stringify(dispute.body)).toBe(409);
    expect(dispute.body).toMatchObject({ code: 'tournament_matches_closed', message: FINISHED_MSG });
    expect(await snapshotOf(tid)).toBe(before);
  });

  test('F56: reading still works after a finish: the staff screens, the check, the public pages and the table keep their results', async () => {
    const w = await finishedWorld();
    expect(w.finish.status).toBe(200);
    const sup = await superToken();
    const list = await admin(sup, 'GET', `/tournaments/${w.t.id}/matches`);
    expect(list.status, JSON.stringify(list.body)).toBe(200);
    const one = await admin(sup, 'GET', `/tournaments/${w.t.id}/matches/${w.mC.id}`);
    expect(one.status).toBe(200);
    expect(one.body).toMatchObject({ status: 'confirmed', result: { homeScore: 2, awayScore: 1 } });
    expect((await admin(sup, 'GET', `/tournaments/${w.t.id}/stages/${w.t.stageIds[0]}/standings?areaId=${w.t.areaIds[0]}`)).status).toBe(200);
    expect((await admin(sup, 'GET', `/tournaments/${w.t.id}`)).body).toMatchObject({ status: 'finished' });
    const check = await finishCheck(sup, w.t.id);
    expect(check.body).toMatchObject({ canFinish: false, status: 'finished', counts: { scheduled: 2, resultEntered: 1, confirmed: 1 } });

    const pub = await api('GET', `/public/tournaments/${w.t.id}`);
    expect(pub.status, JSON.stringify(pub.body)).toBe(200);
    expect(pub.body.status).toBe('finished');
    const pubMatches = await api('GET', `/public/tournaments/${w.t.id}/matches`);
    expect(pubMatches.status).toBe(200);
    const text = JSON.stringify(pubMatches.body);
    expect(text, 'the confirmed result is public').toContain(w.mC.id);
    expect(text, 'a match that was never published is not').not.toContain(w.mX.id);
    const table = await api('GET', `/public/tournaments/${w.t.id}/stages/${w.t.stageIds[0]}/standings?areaId=${w.t.areaIds[0]}`);
    expect(table.status, JSON.stringify(table.body)).toBe(200);
    expect(JSON.stringify(table.body)).toContain(w.A.team.name);
  });

  test('F57: the match reopen is the one write that still works on a finished tournament (admin and superadmin, audited); a coordinator may not, and the tournament stays finished', async () => {
    const { t, teams } = await runningWith(3);
    const [A, B, C] = teams;
    const m1 = await scheduledMatch(t, A.entryId, B.entryId);
    const m2 = await scheduledMatch(t, A.entryId, C.entryId);
    await confirmed(t.id, m1.id, 1, 0);
    await confirmed(t.id, m2.id, 2, 2);
    await tournamentAction(t.id, 'finish');
    const coord = await staff('tournament_coordinator');
    const adminU = await staff('admin');
    const sup = await superToken();
    const before = await snapshotOf(t.id);

    const denied = await matchAction(coord.token, t.id, m1.id, 'reopen');
    expect(denied.status, JSON.stringify(denied.body)).toBe(403);
    expect(await snapshotOf(t.id), 'the refusal changed nothing').toBe(before);

    const byAdmin = await matchAction(adminU.token, t.id, m1.id, 'reopen');
    expect(byAdmin.status, JSON.stringify(byAdmin.body)).toBe(200);
    expect(byAdmin.body).toMatchObject({ status: 'result_entered' });
    expect(await logRow('tournament.match_reopened', m1.id)).toMatchObject({ adminId: adminU.id });
    const bySuper = await matchAction(sup, t.id, m2.id, 'reopen');
    expect(bySuper.status, JSON.stringify(bySuper.body)).toBe(200);
    expect((await logRow('tournament.match_reopened', m2.id))?.adminId).toBe((await superAdminRow())!.id);
    expect((await tournamentRow(t.id)).status, 'the tournament is still finished').toBe('finished');
    expect(await statusesOf(t.id)).toEqual(['result_entered', 'result_entered']);
    // The correction itself is not allowed: the finished rule is back at once.
    const fix = await matchAction(sup, t.id, m1.id, 'result', played(5, 0));
    expect(fix.status).toBe(409);
    expect(fix.body).toMatchObject({ code: 'tournament_matches_closed', message: FINISHED_MSG });
    const confirmAgain = await matchAction(sup, t.id, m1.id, 'confirm');
    expect(confirmAgain.status).toBe(409);
  });

  test('F58: on a finished tournament the emergency contact is "none held" (404, no row) and nothing can be revealed even for a player on a sheet', async () => {
    const w = await finishedWorld();
    expect(w.finish.status).toBe(200);
    const coord = await staff('tournament_coordinator');
    const before = await logCount(REVEALED, w.mS.id);
    for (const [label, token] of [['coordinator', coord.token], ['admin', (await staff('admin')).token], ['superadmin', await superToken()]] as const) {
      const res = await reveal(token, w.t.id, w.mS.id, w.pA1.id, { reason: 'a player is hurt on the pitch' });
      expect(res.status, `${label}: ${JSON.stringify(res.body)}`).toBe(404);
      expect(res.body, label).toMatchObject({ code: 'tournament_match_contact_not_held', message: NOT_HELD });
      expect(JSON.stringify(res.body), label).not.toContain(w.pA1.contact.emergencyPhone);
    }
    expect(await logCount(REVEALED, w.mS.id), 'nothing was logged: nothing was shown').toBe(before);
    // Staff who may not reveal are still refused first.
    forbidden(await reveal((await staff('editor')).token, w.t.id, w.mS.id, w.pA1.id));
    // A match that does not exist is a plain "match not found".
    const none = await reveal(coord.token, w.t.id, 'no-such-match', w.pA1.id);
    expect(none.status).toBe(404);
    expect(none.body).toMatchObject({ code: 'tournament_match_not_found' });
  });
});

// ===========================================================================
// JOURNEY 7b (screens): the Cancel button and its dialog, and what a player of a cancelled tournament sees
// ===========================================================================
const cancelOpener = (page: Page) => page.locator('.ct-form-actions').getByRole('button', { name: 'Cancel tournament' });
const cancelDialog = (page: Page) => page.getByRole('dialog', { name: 'Cancel this tournament?' });

test.describe('F: cancel a tournament, screens', () => {
  test.describe.configure({ timeout: 300_000 });

  test('F45: a player of a cancelled tournament sees the place as Removed, with nothing to upload or sign; the files and contact are gone', async ({ page }) => {
    const t = await createTournament({ open: true });
    const T = await teamInTournament(t, { label: 'cwb' });
    const p = await clearedAs(T, { label: 'cwp' });
    const waiting = await submittedAs(T, { label: 'cww' });
    await tournamentAction(t.id, 'cancel');
    expectPersonalDataGone(await playerCols(p.id), 'cleared player');
    expectPersonalDataGone(await playerCols(waiting.id), 'waiting player');
    await webSignIn(page, p.account);
    await page.goto('/grassroots/my-tournaments');
    await expect(page.getByRole('heading', { level: 1, name: 'My tournaments' })).toBeVisible();
    const card = page.locator('li.tp-card').filter({ hasText: t.name });
    await expect(card).toHaveCount(1);
    await expect(card.locator('.tp-chip')).toHaveText('Removed');
    await expect(card.getByRole('link', { name: 'Upload your age proof' })).toHaveCount(0);
    await expect(card.getByRole('link', { name: 'Review and say yes' })).toHaveCount(0);
    await expect(card.getByText('You’re cleared to play in this tournament.')).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    await page.setViewportSize(MOBILE);
    await expectNoSidewaysScroll(page);
    await expect(card.locator('.tp-chip')).toBeVisible();
  });

  test('F46: the Cancel dialog (admin): focus goes in, Tab stays inside, Escape and Keep change nothing and return focus, Cancel does it, once, with one audit row', async ({ browser }) => {
    const t = await createTournament({});
    const adminU = await staff('admin');
    const page = await asStaff(browser, adminU);
    await page.goto(`/tournaments/${t.id}`);
    await expect(page.getByRole('heading', { level: 2, name: t.name })).toBeVisible();
    const opener = cancelOpener(page);
    await expect(opener).toBeVisible();

    // Escape: nothing changes, focus returns to the button that opened it.
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = cancelDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(`${t.name} will be marked as cancelled and registration will close. Entries still in play are withdrawn. This cannot be undone.`);
    const keep = dialog.getByRole('button', { name: 'Keep tournament' });
    const doIt = dialog.getByRole('button', { name: 'Cancel tournament' });
    await expect(keep, 'focus moves into the dialog, onto the safe button').toBeFocused();
    await page.keyboard.press('Tab');
    await expect(doIt).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(keep, 'Tab wraps inside the dialog').toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(doIt, 'Shift+Tab wraps back').toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener, 'focus returns to the opener').toBeFocused();
    expect((await tournamentRow(t.id)).status).toBe('draft');
    expect(await logCount('tournament.cancelled', t.id)).toBe(0);

    // "Keep tournament": the same.
    await opener.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Keep tournament' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect((await tournamentRow(t.id)).status).toBe('draft');
    expect(await logCount('tournament.cancelled', t.id)).toBe(0);

    // Do it, by keyboard.
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(keep).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(doIt).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText('This tournament is cancelled. It cannot be reopened.')).toBeVisible();
    await expect(page.locator('.tn-head .ct-pill')).toHaveText(/Cancelled/);
    await expect(dialog).toHaveCount(0);
    await expect(cancelOpener(page)).toHaveCount(0);
    expect((await tournamentRow(t.id)).status).toBe('cancelled');
    expect(await logCount('tournament.cancelled', t.id)).toBe(1);
    expect(await logRow('tournament.cancelled', t.id)).toMatchObject({ adminId: adminU.id, notes: 'from=draft entriesWithdrawn=0' });
    await page.context().close();
  });

  test('F47: only an admin and a superadmin are offered Cancel: an editor, a moderator and a coordinator must not see it (an editor who presses it gets a refusal)', async ({ browser }) => {
    const t = await createTournament({});
    for (const [label, who] of [
      ['editor', await staff('editor')],
      ['moderator', await staff('moderator')],
      ['tournament coordinator', await staff('tournament_coordinator')],
    ] as const) {
      const page = await asStaff(browser, who);
      await page.goto(`/tournaments/${t.id}`);
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('button', { name: 'Cancel tournament' }), `${label} is not offered Cancel`).toHaveCount(0);
      await page.context().close();
    }
    expect((await tournamentRow(t.id)).status).toBe('draft');
  });

  test('F48: a running tournament can be cancelled by an admin (the API allows it from any state but finished), so the Cancel control is offered there too', async ({ browser }) => {
    const t = await createTournament({ start: true });
    const page = await asStaff(browser, await staff('admin'));
    await page.goto(`/tournaments/${t.id}`);
    await expect(page.getByRole('heading', { level: 2, name: t.name })).toBeVisible();
    await expect(cancelOpener(page), 'the Cancel control on a running tournament').toBeVisible();
    await page.context().close();
  });

  test('F49: mobile 390: the detail page and the Cancel dialog fit; nothing scrolls sideways', async ({ browser }) => {
    const t = await createTournament({});
    const page = await asStaff(browser, await staff('admin'), MOBILE);
    await page.goto(`/tournaments/${t.id}`);
    await expect(page.getByRole('heading', { level: 2, name: t.name })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await cancelOpener(page).click();
    const dialog = cancelDialog(page);
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(MOBILE.width + 1);
    for (const name of ['Keep tournament', 'Cancel tournament']) {
      const b = await dialog.getByRole('button', { name }).boundingBox();
      expect(b!.x).toBeGreaterThanOrEqual(0);
      expect(b!.x + b!.width, `${name} is inside the screen`).toBeLessThanOrEqual(MOBILE.width + 1);
      expect(b!.height, `${name} is at least 40px tall (the dialog buttons are 40px by design)`).toBeGreaterThanOrEqual(40);
    }
    await expectNoSidewaysScroll(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect((await tournamentRow(t.id)).status).toBe('draft');
    await page.context().close();
  });
});

// ===========================================================================
// JOURNEY 7c (screens): the Finish panel, the finished state of every admin screen, and the public pages
// ===========================================================================
const finishButton = (page: Page) => page.getByTestId('finish-tournament');
const finishDialog = (page: Page, name: string) => page.getByRole('dialog', { name: `Finish ${name}?` });
const FINISH_EFFECT_LINES = [
  'Results can no longer be entered or changed.',
  'Every stage is marked finished.',
  'The emergency contacts and guardian phone numbers held for the players are deleted.',
  'The consent and withdraw links and the age-proof files are deleted too. Consent records stay.',
];
const countOf = (d: ReturnType<Page['getByRole']>, key: string) => d.getByTestId(`finish-count-${key}`);

test.describe('F: finishing a tournament, Admin Console', () => {
  test.describe.configure({ timeout: 360_000 });

  test('F60: the Finish panel (admin): the counts and words come from the matches; Finish waits for the tick; Escape and Cancel change nothing; ticking and finishing leaves the open matches alone', async ({ browser }) => {
    const { t, teams } = await runningWith(3);
    const [A, B, C] = teams;
    const m1 = await scheduledMatch(t, A.entryId, B.entryId);
    const m2 = await scheduledMatch(t, B.entryId, C.entryId);
    const m3 = await scheduledMatch(t, A.entryId, C.entryId);
    await resultOf(t.id, m2.id, 1, 0);
    const adminU = await staff('admin');
    const page = await asStaff(browser, adminU);
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(page.getByRole('heading', { level: 1, name: 'Matches' })).toBeVisible();
    const opener = finishButton(page);
    await expect(opener).toBeVisible();
    await expect(opener).toHaveText('Finish tournament');

    // Open it by keyboard: focus goes in, the page behind is unchanged.
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = finishDialog(page, t.name);
    await expect(dialog).toBeVisible();
    await expect(countOf(dialog, 'scheduled')).toHaveText('2');
    await expect(countOf(dialog, 'postponed')).toHaveText('0');
    await expect(countOf(dialog, 'resultEntered')).toHaveText('1');
    await expect(countOf(dialog, 'disputed')).toHaveText('0');
    await expect(countOf(dialog, 'confirmed')).toHaveText('0');
    await expect(countOf(dialog, 'cancelled')).toHaveText('0');
    await expect(dialog.getByTestId('finish-summary')).toHaveText('3 matches are not finished yet.');
    await expect(dialog.getByText('Some matches are still open')).toBeVisible();
    await expect(dialog.getByText('They stay as they are. Nobody can enter or change a result for them after you finish.')).toBeVisible();
    for (const line of FINISH_EFFECT_LINES) await expect(dialog.getByText(line, { exact: true })).toBeVisible();
    await expect(dialog.getByText('This cannot be undone. A tournament only finishes when an admin chooses to. It never finishes by itself.')).toBeVisible();
    const tick = dialog.getByRole('checkbox', { name: 'I understand some matches are not finished' });
    const go = dialog.getByRole('button', { name: 'Finish tournament' });
    await expect(tick).not.toBeChecked();
    await expect(go, 'Finish waits for the tick').toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeEnabled();

    // Keyboard: Tab never leaves the dialog; Escape closes it and gives the focus back; nothing changed.
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((el) => el.contains(document.activeElement)), `Tab ${i + 1} stays inside`).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect((await tournamentRow(t.id)).status).toBe('running');
    expect(await logCount('tournament.finished', t.id)).toBe(0);
    await opener.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect((await tournamentRow(t.id)).status).toBe('running');

    // Tick it and finish.
    const matchesBefore = JSON.stringify(await matchRows(t.id));
    await opener.click();
    await dialog.getByRole('checkbox', { name: 'I understand some matches are not finished' }).check();
    await expect(go).toBeEnabled();
    await go.click();
    await expect(page.getByTestId('tournament-finished-notice')).toBeVisible();
    await expect(page.getByTestId('tournament-finished-notice')).toContainText('This tournament is finished');
    await expect(dialog).toHaveCount(0);
    await expect(finishButton(page), 'no Finish control on a finished tournament').toHaveCount(0);
    for (const name of ['Add a match', 'Schedule matches', 'Generate fixtures']) {
      await expect(page.getByRole('button', { name }), `${name} is a disabled button`).toBeDisabled();
      await expect(page.getByRole('link', { name })).toHaveCount(0);
    }
    expect((await tournamentRow(t.id)).status).toBe('finished');
    expect(JSON.stringify(await matchRows(t.id)), 'the open matches were left exactly as they were').toBe(matchesBefore);
    expect(await logRow('tournament.finished', t.id)).toMatchObject({
      adminId: adminU.id,
      notes: 'from=running scheduled=2 postponed=0 resultEntered=1 disputed=0 confirmed=0 cancelled=0 acknowledgedOpenMatches=true playersReleased=0',
    });
    void m1;
    void m3;
    await page.context().close();
  });

  test('F61: a dispute raised while the panel is open: Finish is refused with the API’s words, the counts are read again, the blocked message and the link appear; once settled, the tournament finishes with no tick', async ({ browser }) => {
    const { t, teams } = await runningWith(3, { dispute: 48 });
    const [A, B, C] = teams;
    const sup = await superToken();
    const m1 = await scheduledMatch(t, A.entryId, B.entryId);
    const m2 = await scheduledMatch(t, B.entryId, C.entryId);
    const m3 = await scheduledMatch(t, A.entryId, C.entryId);
    await resultOf(t.id, m2.id, 2, 0);
    const page = await asStaff(browser, 'super');
    await page.goto(`/tournaments/${t.id}/matches`);
    await finishButton(page).click();
    const dialog = finishDialog(page, t.name);
    await expect(countOf(dialog, 'resultEntered')).toHaveText('1');
    await dialog.getByRole('checkbox', { name: 'I understand some matches are not finished' }).check();
    const go = dialog.getByRole('button', { name: 'Finish tournament' });
    await expect(go).toBeEnabled();

    // While the panel is open, the loser's manager disputes the result.
    const dispute = await api('POST', `/teams/${C.team.id}/tournament-entries/${C.entryId}/matches/${m2.id}/dispute`, { token: C.manager.token, body: { note: 'We scored once.' } });
    expect(dispute.status, JSON.stringify(dispute.body)).toBe(200);
    await go.click();
    const refusal = dialog.getByTestId('finish-refusal');
    await expect(refusal).toBeVisible();
    await expect(refusal).toContainText('We couldn’t finish the tournament');
    await expect(refusal).toContainText('1 match is disputed. Resolve it before finishing the tournament.');
    await expect(countOf(dialog, 'disputed')).toHaveText('1');
    await expect(countOf(dialog, 'resultEntered')).toHaveText('0');
    await expect(dialog.getByTestId('finish-blocked')).toContainText('Settle the disputed matches first');
    await expect(dialog.getByTestId('finish-blocked')).toContainText('A tournament cannot be finished while a result is disputed. Correct or keep each result, then come back.');
    await expect(dialog.getByTestId('finish-summary')).toHaveText('1 match is disputed.');
    await expect(dialog.getByRole('checkbox'), 'no tick box can unblock a dispute').toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Try again' })).toBeDisabled();
    expect((await tournamentRow(t.id)).status).toBe('running');
    expect(await logCount('tournament.finished', t.id)).toBe(0);
    const link = dialog.getByRole('link', { name: 'See the disputed match' });
    await expect(link).toHaveAttribute('href', `/tournaments/${t.id}/matches?status=disputed`);
    await link.click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/tournaments/${t.id}/matches\\?status=disputed`));

    // Settle everything: keep the result, cancel the two matches that never happened. Nothing is open any more.
    expect((await matchAction(sup, t.id, m2.id, 'resolve-dispute', { resolutionNote: 'The sheet says 2 to 0.' })).status).toBe(200);
    expect((await matchAction(sup, t.id, m1.id, 'cancel', {})).status).toBe(200);
    expect((await matchAction(sup, t.id, m3.id, 'cancel', {})).status).toBe(200);
    await page.goto(`/tournaments/${t.id}/matches`);
    await finishButton(page).click();
    await expect(countOf(dialog, 'confirmed')).toHaveText('1');
    await expect(countOf(dialog, 'cancelled')).toHaveText('2');
    await expect(countOf(dialog, 'disputed')).toHaveText('0');
    await expect(dialog.getByTestId('finish-summary')).toHaveText('Every match is decided.');
    await expect(dialog.getByRole('checkbox'), 'nothing is open, so no tick is asked for').toHaveCount(0);
    await expect(dialog.getByText('Some matches are still open')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Finish tournament' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Finish tournament' }).click();
    await expect(page.getByTestId('tournament-finished-notice')).toBeVisible();
    expect((await tournamentRow(t.id)).status).toBe('finished');
    expect((await logRow('tournament.finished', t.id))?.notes).toBe(
      'from=running scheduled=0 postponed=0 resultEntered=0 disputed=0 confirmed=1 cancelled=2 acknowledgedOpenMatches=false playersReleased=0',
    );
    await page.context().close();
  });

  test('F62: only an admin and a superadmin are offered Finish, and only while the tournament runs: not a coordinator, an editor, a moderator, nor on an open or a finished tournament', async ({ browser }) => {
    const running = await createTournament({ start: true });
    const open = await createTournament({ open: true });
    const w = await finishedWorld();
    expect(w.finish.status).toBe(200);
    for (const [label, who] of [['admin', await staff('admin')], ['superadmin', 'super' as const]] as const) {
      const page = await asStaff(browser, who);
      await page.goto(`/tournaments/${running.id}/matches`);
      await expect(page.getByRole('heading', { level: 1, name: 'Matches' })).toBeVisible();
      await expect(finishButton(page), `${label} on a running tournament`).toBeVisible();
      await page.goto(`/tournaments/${open.id}/matches`);
      await page.waitForLoadState('networkidle');
      await expect(finishButton(page), `${label} on an open tournament`).toHaveCount(0);
      await page.goto(`/tournaments/${w.t.id}/matches`);
      await expect(page.getByTestId('tournament-finished-notice')).toBeVisible();
      await expect(finishButton(page), `${label} on a finished tournament`).toHaveCount(0);
      await page.context().close();
    }
    for (const [label, who] of [
      ['tournament coordinator', await staff('tournament_coordinator')],
      ['editor', await staff('editor')],
      ['moderator', await staff('moderator')],
      ['vetted moderator', await staff('moderator', { vetted: true })],
    ] as const) {
      const page = await asStaff(browser, who);
      await page.goto(`/tournaments/${running.id}/matches`);
      await page.waitForLoadState('networkidle');
      await expect(finishButton(page), `${label} is not offered Finish`).toHaveCount(0);
      await page.context().close();
    }
    expect((await tournamentRow(running.id)).status).toBe('running');
  });

  test('F63: mobile 390: the Finish panel fits, nothing scrolls sideways, the tick box and the buttons are 44px tall where the code sets it', async ({ browser }) => {
    const { t, teams } = await runningWith(2);
    await scheduledMatch(t, teams[0].entryId, teams[1].entryId);
    const page = await asStaff(browser, 'super', MOBILE);
    await page.goto(`/tournaments/${t.id}/matches`);
    await expect(page.getByRole('heading', { level: 1, name: 'Matches' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.tm-actions .ct-btn'), 'the page buttons (Finish, Add, Schedule, Generate)').toBeGreaterThanOrEqual(44);
    await finishButton(page).click();
    const dialog = finishDialog(page, t.name);
    await expect(dialog).toBeVisible();
    await expect(countOf(dialog, 'scheduled')).toHaveText('1');
    await expectNoSidewaysScroll(page);
    const box = await dialog.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(MOBILE.width + 1);
    expect(await smallestTapHeight(page, '.tm-check'), 'the tick box row').toBeGreaterThanOrEqual(44);
    for (const name of ['Cancel', 'Finish tournament']) {
      const b = await dialog.getByRole('button', { name }).boundingBox();
      expect(b!.x + b!.width, `${name} is inside the screen`).toBeLessThanOrEqual(MOBILE.width + 1);
      expect(b!.height, `${name} is at least 40px tall (the dialog buttons are 40px by design)`).toBeGreaterThanOrEqual(40);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect((await tournamentRow(t.id)).status).toBe('running');
    await page.context().close();
  });

  test('F64: on a finished tournament every match write screen says so and is disabled, nothing offers an emergency contact, and only Reopen stays (admin, not coordinator)', async ({ browser }) => {
    const w = await finishedWorld();
    expect(w.finish.status).toBe(200);
    const tid = w.t.id;
    const page = await asStaff(browser, 'super');

    await page.goto(`/tournaments/${tid}/matches`);
    await expect(page.getByTestId('tournament-finished-notice')).toBeVisible();
    for (const name of ['Add a match', 'Schedule matches', 'Generate fixtures']) await expect(page.getByRole('button', { name })).toBeDisabled();
    await expect(finishButton(page)).toHaveCount(0);

    // A scheduled match: every write button is disabled; its team sheet shows a player but offers no contact.
    await page.goto(`/tournaments/${tid}/matches/${w.mS.id}`);
    await expect(page.getByRole('heading', { name: 'Team sheets' })).toBeVisible();
    await expect(page.getByTestId('tournament-finished-notice')).toBeVisible();
    for (const name of ['Enter result', 'Postpone', 'Cancel match', 'Edit', 'Publish', 'Unpublish']) {
      const button = page.getByRole('button', { name, exact: true });
      if ((await button.count()) > 0) await expect(button, `${name} is disabled`).toBeDisabled();
    }
    await expect(page.getByRole('button', { name: /Emergency contact/ }), 'no reveal on a finished tournament').toHaveCount(0);
    await expect(page.getByRole('button', { name: /Show emergency contact for/ })).toHaveCount(0);

    // The result-entered match: Correct and Confirm are disabled too.
    await page.goto(`/tournaments/${tid}/matches/${w.mE.id}`);
    await expect(page.getByTestId('tournament-finished-notice')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Correct result' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Confirm result' })).toBeDisabled();

    // The write forms: the notice, and a disabled fieldset around the fields.
    for (const route of [
      `/tournaments/${tid}/matches/new`,
      `/tournaments/${tid}/matches/${w.mX.id}/edit`,
      `/tournaments/${tid}/generate`,
      `/tournaments/${tid}/schedule`,
      `/tournaments/${tid}/progression`,
    ]) {
      await page.goto(route);
      await expect(page.getByTestId('tournament-finished-notice'), route).toBeVisible();
      await expect(page.locator('fieldset.tm-closed[disabled]'), route).toHaveCount(1);
    }

    // The tables: still readable, but no Progression link and no Set order.
    await page.goto(`/tournaments/${tid}/standings`);
    await expect(page.getByRole('link', { name: 'Progression' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Set order/ })).toHaveCount(0);

    // Reopen: the one control that stays, on a confirmed match, for a superadmin (and an admin), never for a coordinator.
    await page.goto(`/tournaments/${tid}/matches/${w.mC.id}`);
    await expect(page.getByRole('button', { name: 'Reopen' })).toBeVisible();
    await page.context().close();
    const adminPage = await asStaff(browser, await staff('admin'));
    await adminPage.goto(`/tournaments/${tid}/matches/${w.mC.id}`);
    await expect(adminPage.getByRole('button', { name: 'Reopen' })).toBeVisible();
    await adminPage.context().close();
    const coordPage = await asStaff(browser, await staff('tournament_coordinator'));
    await coordPage.goto(`/tournaments/${tid}/matches/${w.mC.id}`);
    await expect(coordPage.getByRole('heading', { name: 'Team sheets' })).toBeVisible();
    await expect(coordPage.getByRole('button', { name: 'Reopen' })).toHaveCount(0);
    await expect(coordPage.getByRole('button', { name: /Show emergency contact for/ })).toHaveCount(0);
    await coordPage.context().close();
    expect((await tournamentRow(tid)).status).toBe('finished');
  });

  test('F65: the finished state at 390: the matches page, a match page and a write form fit and do not scroll sideways', async ({ browser }) => {
    const w = await finishedWorld();
    expect(w.finish.status).toBe(200);
    const page = await asStaff(browser, 'super', MOBILE);
    for (const route of [`/tournaments/${w.t.id}/matches`, `/tournaments/${w.t.id}/matches/${w.mS.id}`, `/tournaments/${w.t.id}/matches/new`, `/tournaments/${w.t.id}/standings`]) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      await expectNoSidewaysScroll(page);
    }
    await page.goto(`/tournaments/${w.t.id}/matches`);
    await expect(page.getByTestId('tournament-finished-notice')).toBeVisible();
    expect(await smallestTapHeight(page, '.tm-actions .ct-btn'), 'the disabled write buttons are still 44px').toBeGreaterThanOrEqual(44);
    await page.context().close();
  });
});

// ===========================================================================
// JOURNEY 7c (public): what a visitor and a player see after a finish
// ===========================================================================
test.describe('F: a finished tournament, public pages', () => {
  test.describe.configure({ timeout: 240_000 });

  test('F66: the public overview says it has finished, the fixtures page marks a match nobody played, the results page shows the confirmed result; desktop and 390', async ({ page }) => {
    const w = await finishedWorld();
    expect(w.finish.status).toBe(200);
    await page.goto(`/grassroots/tournaments/${w.t.id}`);
    await expect(page.getByRole('heading', { level: 1, name: w.t.name })).toBeVisible();
    await expect(page.getByText('This tournament has finished.')).toBeVisible();
    await expect(page.getByText('Finished', { exact: true }).first()).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.setViewportSize(MOBILE);
    await expectNoSidewaysScroll(page);
    await page.setViewportSize(DESKTOP);

    await page.goto(`/grassroots/tournaments/${w.t.id}/fixtures`);
    await expect(page.locator('.tm-chip', { hasText: 'Not played' }).first(), 'a published match nobody played').toBeVisible();
    await expectNoSidewaysScroll(page);

    await page.goto(`/grassroots/tournaments/${w.t.id}/results`);
    await expect(page.getByText(w.A.team.name).first()).toBeVisible();
    await expect(page.getByText(w.B.team.name).first()).toBeVisible();
    await page.setViewportSize(MOBILE);
    await expectNoSidewaysScroll(page);
  });
});
