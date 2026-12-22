import { randomUUID } from 'crypto';
import { test, expect, type Page, type Request, type Route } from '@playwright/test';
import {
  api,
  db,
  emailsFor,
  everythingScriptCanRead,
  loginViaUi,
  registerViaApi,
  uniqueEmail,
  verifiedAccount,
  waitForEmail,
  type Verified,
} from '../support/helpers';
import { FAKE_MEDIA, URLS } from '../support/stack';
import {
  EMERGENCY,
  addPlayer,
  approveProof,
  clearanceOf,
  consentEmail,
  createTournament,
  expectNoSidewaysScroll,
  guardianApprove,
  guardianApproves,
  guardianDecline,
  guardianWithdraw,
  playerOnEntry,
  playerRow,
  proofPng,
  reviewer,
  rosterJoin,
  selfConsent,
  setPlayerNames,
  shot,
  smallestTapHeight,
  teamInTournament,
  tournamentAction,
  uploadAgeProof,
  webSignIn,
  withdrawEmail,
  type PlayerOnEntry,
  type TeamEntry,
  type TournamentWorld,
} from '../support/q2-tournaments';

// Q2 (pre-launch QA), journey 3: a guardian answers for each minor through the emailed link (approve, decline, withdraw later
// through the withdraw link), the dead-link pages, the 30-day "said no" rule, and an adult's own consent. Pages covered:
//   /guardian-consent/tournament            (GuardianTournamentConsentPage)
//   /guardian-consent/tournament/withdraw   (GuardianTournamentWithdrawPage + ResendWithdrawLink)
//   /grassroots/my-tournaments/:playerId/consent   (AdultConsentPage)
// Wording is copied from the code (the pages, tournament-player.constants.ts, guardian-consent-history.constants.ts).
//
// What the harness cannot show: it captures an email's template, recipient and data (the link and the three names), not its subject
// or body, so the wording of the emails is not checked here; recipient, template, data and the life of the link are.
//
// Rate limits respected: the public consent routes allow 20 per minute per IP PER ROUTE; every call and every page load here is paced
// through pace() (a page load is two GETs because React StrictMode runs the effect twice). The two routes limited to 5 per 15 minutes
// per IP are spent ONCE EACH in this file: POST /public/tournament-consent/withdraw-link (C8) and the manager's resend (C4). Everywhere
// else the "send me a new withdraw link" control is driven against an intercepted request (named in the test).

const A = '\u2019'; // the typographic apostrophe the code uses

// ---------------------------------------------------------------------------
// Wording, copied from the code.
// ---------------------------------------------------------------------------
const DEAD_HEADING = `This link can${A}t be used`;
const DEAD_TEXT = 'This link has expired or has already been used.';
const NOT_NOW = `This can${A}t be done right now.`;
const SAID_NO = `This guardian said no recently, so they can${A}t be asked again yet. Please try again in a few weeks.`;
const CANT_ADD = `You can${A}t add this player.`;
const CANT_ASK = `This player${A}s guardian can${A}t be asked yet.`;
const NOT_FOUND = 'Not found';
const RESEND_SENTENCE =
  'If we hold an email address for this registration, a new link is on its way. It can take a few minutes, and the earlier link no longer works.';

const GUARDIAN_STATEMENTS = [
  'Your child may play in this tournament for this team.',
  `If the tournament shows player names, your child${A}s public username, results and statistics may appear on this tournament${A}s pages inside Soccernity${A}s Grassroots area.`,
  'The emergency contact you give will be kept and used only for this tournament.',
  'No medical details are collected.',
  `You can withdraw at any time. Your child${A}s name comes down straight away, and results stay as \u201cplayer withdrawn\u201d.`,
];
const SELF_STATEMENTS = [
  'You may play in this tournament for this team.',
  `If the tournament shows player names, your public username, results and statistics may appear on this tournament${A}s pages inside Soccernity${A}s Grassroots area.`,
  'The emergency contact you give will be kept and used only for this tournament.',
  'No medical details are collected.',
  `You can withdraw at any time. Your name comes down straight away, and results stay as \u201cplayer withdrawn\u201d.`,
];
const ERR_NAME = 'Enter a name.';
const ERR_REL = 'Enter a relationship.';
const ERR_PHONE = 'Enter a phone number with digits, spaces and an optional + at the start.';
// The two API-layer sentences use a straight apostrophe (apps/web/src/api/tournamentPlayers.ts).
const UNREACHABLE = "Couldn't reach the Soccernity server.";
const SAVE_500 = "Couldn't save your answer (500).";
const LOAD_FAILED = `Couldn${A}t load the request. Please try the link again shortly.`;

const SIZES = [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
] as const;

// ---------------------------------------------------------------------------
// Pacing of the public consent routes (20 per minute per IP, per route).
// ---------------------------------------------------------------------------
type Bucket = 'view' | 'approve' | 'decline' | 'wview' | 'withdraw';
const hits: Record<string, number[]> = {};
async function pace(bucket: Bucket, n = 1, cap = 15): Promise<void> {
  for (;;) {
    const now = Date.now();
    const list = (hits[bucket] ??= []).filter((t) => now - t < 61_000);
    hits[bucket] = list;
    if (list.length + n <= cap) {
      for (let i = 0; i < n; i += 1) list.push(now);
      return;
    }
    await new Promise((r) => setTimeout(r, Math.max(250, 61_000 - (now - list[0]))));
  }
}

const viewApi = async (token: string) => {
  await pace('view');
  return api('GET', '/public/tournament-consent', { headers: { 'x-consent-token': token } });
};
const wviewApi = async (token: string) => {
  await pace('wview');
  return api('GET', '/public/tournament-consent/withdraw', { headers: { 'x-consent-token': token } });
};
const approveApi = async (token: string, contact = EMERGENCY) => {
  await pace('approve');
  return guardianApprove(token, contact);
};
const declineApi = async (token: string) => {
  await pace('decline');
  return guardianDecline(token);
};
const withdrawApi = async (token: string) => {
  await pace('withdraw');
  return guardianWithdraw(token);
};

/** Opens an emailed link in a clean page. A page load is two GETs (StrictMode), so it is paced as two. */
async function openLink(page: Page, kind: 'view' | 'wview', link: string): Promise<void> {
  await pace(kind, 2);
  await page.goto('about:blank'); // a second link that differs only by its #fragment would not reload the app
  await page.goto(link);
}
const consentLink = (token: string) => `${URLS.web}/guardian-consent/tournament#token=${token}`;
const withdrawLink = (token: string) => `${URLS.web}/guardian-consent/tournament/withdraw#token=${token}`;

// ---------------------------------------------------------------------------
// Small readers and builders (local to this file).
// ---------------------------------------------------------------------------
const handleOf = (p: PlayerOnEntry) => `@${p.account.username}`;
const secretOf = (token: string) => token.split('.')[1];

async function world(opts: { names?: boolean } = {}): Promise<{ t: TournamentWorld; te: TeamEntry }> {
  const t = await createTournament({ open: true });
  if (opts.names) {
    const r = await setPlayerNames(t.id, true);
    expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
  }
  const te = await teamInTournament(t);
  return { t, te };
}

async function eventNames(playerId: string): Promise<string[]> {
  const rows = await db().guardianConsentEvent.findMany({ where: { kind: 'tournament_player', subjectId: playerId } });
  return rows.map((r: { event: string }) => r.event).sort();
}

async function noticeUsers(playerId: string): Promise<string[]> {
  const rows = await db().notification.findMany({ where: { type: 'tournament_consent_withdrawn', payloadRefId: playerId } });
  return rows.map((r: { userId: string }) => r.userId).sort();
}

/** Whether the private store still holds this key (the harness's fake object store answers HEAD). */
async function stored(key: string): Promise<boolean> {
  const res = await fetch(`${FAKE_MEDIA.storage}/${FAKE_MEDIA.privateBucket}/${key}`, { method: 'HEAD' });
  return res.status === 200;
}

async function inbox(who: { token: string }): Promise<any[]> {
  const res = await api('GET', '/notifications', { token: who.token });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.items as any[];
}

async function squadNames(t: TournamentWorld, te: TeamEntry, viewer?: Verified): Promise<string[]> {
  const res = await api('GET', `/public/tournaments/${t.id}/teams/${te.team.id}/players`, viewer ? { token: viewer.token } : {});
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return (res.body.players as Array<{ publicName: string }>).map((p) => p.publicName);
}

async function removePlayer(te: TeamEntry, playerId: string) {
  return api('DELETE', `/teams/${te.team.id}/tournament-entries/${te.entryId}/players/${playerId}`, { token: te.manager.token });
}

/** An approved age proof (uploaded by the player, approved by a vetted reviewer). */
async function proofApproved(p: PlayerOnEntry) {
  const up = await uploadAgeProof(p.account, p.id, proofPng());
  expect(up.status, JSON.stringify(up.body)).toBe(200);
  const rev = await reviewer();
  const ok = await approveProof(rev, p.id);
  expect(ok.status, JSON.stringify(ok.body)).toBe(200);
}
/** An uploaded proof nobody has decided yet. Returns its storage key. */
async function proofSubmitted(p: PlayerOnEntry): Promise<string> {
  const up = await uploadAgeProof(p.account, p.id, proofPng());
  expect(up.status, JSON.stringify(up.body)).toBe(200);
  const key = (await playerRow(p.id)).ageProofKey as string;
  expect(key).toBeTruthy();
  expect(await stored(key)).toBe(true);
  return key;
}

function apiRequests(page: Page): Request[] {
  const seen: Request[] = [];
  page.on('request', (r) => {
    if (r.url().startsWith(URLS.api)) seen.push(r);
  });
  return seen;
}
const callsTo = (seen: Request[], method: string, suffix: string) =>
  seen.filter((r) => r.method() === method && new URL(r.url()).pathname.endsWith(suffix));

const CORS = {
  'access-control-allow-origin': URLS.web,
  'access-control-allow-headers': 'content-type, authorization, x-consent-token',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  vary: 'Origin',
};
async function fulfillJson(route: Route, status: number, body: unknown): Promise<void> {
  if (route.request().method() === 'OPTIONS') {
    await route.fulfill({ status: 204, headers: CORS });
    return;
  }
  await route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

async function expectDeadPage(page: Page, opts: { resendButton?: boolean } = {}) {
  await expect(page.getByRole('heading', { name: DEAD_HEADING })).toBeVisible();
  await expect(page.getByText(DEAD_TEXT)).toBeVisible();
  if (opts.resendButton === undefined) return;
  await expect(page.getByRole('button', { name: 'Send me a new withdraw link' })).toHaveCount(opts.resendButton ? 1 : 0);
}

function expectDeadApi(res: { status: number; body: any }) {
  expect(res.status, JSON.stringify(res.body)).toBe(404);
  expect(res.body.message).toBe(DEAD_TEXT);
}

/** Nothing sticks out of the screen and nothing clips its own text. */
async function cutOff(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const width = document.documentElement.clientWidth;
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('.consent-page *, .grassroots-form *'))) {
      const box = el.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1) continue;
      if (box.right > width + 1 || box.left < -1) out.push(`off screen ${el.tagName}.${el.className} ${Math.round(box.left)}..${Math.round(box.right)}`);
      const style = getComputedStyle(el);
      if ((style.overflowX === 'hidden' || style.overflowX === 'clip') && el.scrollWidth > el.clientWidth + 1) {
        out.push(`clipped ${el.tagName}.${el.className} ${el.scrollWidth} > ${el.clientWidth}`);
      }
    }
    return out;
  });
}

/** At 1280 and at 390: no sideways scroll, nothing cut off, and every tap target the CSS sets is at least 44px tall. */
async function checkLayout(page: Page, name: string): Promise<void> {
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await expectNoSidewaysScroll(page);
    expect(await cutOff(page), `${name} at ${size.width}`).toEqual([]);
    const smallest = await smallestTapHeight(page, '.tp-btn, .tp-field__control, .tn-back');
    expect(smallest, `${name} at ${size.width}: smallest tap target`).toBeGreaterThanOrEqual(43.5);
    await shot(page, `c-${name}-${size.width}`);
  }
}

/** Fills the three emergency-contact fields of either form. */
async function fillContact(page: Page, relationshipLabel: string, c: { name: string; rel: string; phone: string }) {
  await page.getByLabel('Emergency contact name').fill(c.name);
  await page.getByLabel(relationshipLabel).fill(c.rel);
  await page.getByLabel('Phone number').fill(c.phone);
}

test.describe('guardian consent through the emailed link, and an adult player\u2019s own consent', () => {
  test.setTimeout(180_000);

  // =========================================================================
  // The ask page: what it shows, what it does NOT do, its validation, the token.
  // =========================================================================
  test('C1: the ask page shows the request and the exact statements, keeps the token out of the address bar, storage and request URLs, changes nothing on open, and validates the emergency contact', async ({ page }) => {
    const { t, te } = await world();
    const p = await playerOnEntry(te, { age: 15 });
    const before = await playerRow(p.id);

    // The row as the manager's add left it: a pending request, a link that lives 14 days, one 'requested' history row.
    expect(before.consentBy).toBe('guardian');
    expect(before.consentStatus).toBe('pending');
    expect(before.consentTokenHash).toBeTruthy();
    expect(before.guardianPhone).toBe('+234 803 555 0199');
    const days = (before.consentTokenExpiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(13.9);
    expect(days).toBeLessThan(14.1);
    expect(await eventNames(p.id)).toEqual(['requested']);
    expect(await clearanceOf(te, p.id)).toBe('awaiting_age_proof');

    // The email: right recipient, template, names, a fragment link (the token is not in the query string).
    const { mail, link, token } = await consentEmail(p.account.guardianEmail!);
    expect(mail.data.childName).toBe(handleOf(p));
    expect(mail.data.tournamentName).toBe(t.name);
    expect(mail.data.teamName).toBe(te.team.name);
    const url = new URL(link);
    expect(url.pathname).toBe('/guardian-consent/tournament');
    expect(url.search).toBe('');
    expect(url.hash).toBe(`#token=${token}`);
    expect(token.startsWith(`${p.id}.`)).toBe(true);
    const secret = secretOf(token);

    const seen = apiRequests(page);
    await openLink(page, 'view', link);
    const player = handleOf(p);

    // What the guardian reads.
    await expect(page.getByRole('heading', { level: 1, name: `Can ${player} play in ${t.name}?` })).toBeVisible();
    await expect(
      page.getByText(`${player} has been put forward by ${te.team.name} to play in ${t.name}, a grassroots tournament on Soccernity. It is up to you to say yes.`),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'If you approve' })).toBeVisible();
    await expect(page.locator('.tp-bullets li')).toHaveText(GUARDIAN_STATEMENTS);
    await expect(page.getByRole('heading', { name: 'Emergency contact' })).toBeVisible();
    await expect(page.getByText(`Who should we call in an emergency while ${player} is playing in this tournament?`)).toBeVisible();
    await expect(page.getByLabel('Emergency contact name')).toHaveAttribute('placeholder', 'Full name');
    await expect(page.getByLabel('Relationship to your child')).toHaveAttribute('placeholder', 'For example, parent or carer');
    await expect(page.getByLabel('Phone number')).toHaveAttribute('placeholder', 'Phone number');
    await expect(page.getByText('Nothing changes unless you approve. You can withdraw at any time.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Decline', exact: true })).toBeEnabled();
    // The limits the page and the API share (EmergencyContactDto).
    await expect(page.getByLabel('Emergency contact name')).toHaveAttribute('maxlength', '100');
    await expect(page.getByLabel('Relationship to your child')).toHaveAttribute('maxlength', '60');
    await expect(page.getByLabel('Phone number')).toHaveAttribute('maxlength', '30');
    // No real name, no age, no date of birth, no email address on a page anyone with the link can read.
    const body = page.locator('body');
    await expect(body).not.toContainText('Quinn');
    await expect(body).not.toContainText(p.account.email);
    await expect(body).not.toContainText(p.account.guardianEmail!);

    // The token: gone from the address bar, never in storage, the title or a request URL; sent in the header, no Authorization.
    await expect(page).not.toHaveURL(/token/);
    const here = new URL(page.url());
    expect(here.pathname).toBe('/guardian-consent/tournament');
    expect(here.search + here.hash).toBe('');
    expect(await everythingScriptCanRead(page)).not.toContain(secret);
    expect(await page.title()).not.toContain(secret);
    await expect(body).not.toContainText(secret);
    const gets = callsTo(seen, 'GET', '/public/tournament-consent');
    expect(gets.length).toBeGreaterThan(0);
    for (const g of gets) {
      expect(g.headers()['x-consent-token']).toBe(token);
      expect(g.headers()['authorization']).toBeUndefined();
    }
    expect(seen.some((r) => r.url().includes(secret))).toBe(false);

    // Opening the link changed nothing.
    const afterOpen = await playerRow(p.id);
    expect(afterOpen.consentStatus).toBe('pending');
    expect(afterOpen.consentTokenHash).toBe(before.consentTokenHash);
    expect(afterOpen.emergencyName).toBeNull();
    expect(await eventNames(p.id)).toEqual(['requested']);

    // Validation: all three empty.
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByText(ERR_NAME)).toBeVisible();
    await expect(page.getByText(ERR_REL)).toBeVisible();
    await expect(page.getByText(ERR_PHONE)).toBeVisible();
    await expect(page.getByLabel('Emergency contact name')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Phone number')).toHaveAttribute('aria-invalid', 'true');
    // Whitespace only is the same as empty.
    await fillContact(page, 'Relationship to your child', { name: '   ', rel: '   ', phone: '+234 803 555 0101' });
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByText(ERR_NAME)).toBeVisible();
    await expect(page.getByText(ERR_REL)).toBeVisible();
    await expect(page.getByText(ERR_PHONE)).toHaveCount(0);
    // Phone shapes: too short, letters, a bare +, a bad character and a doubled + are refused.
    for (const bad of ['12345', 'abc123', '+', '0803 555 01x1', '++234 803 555 0101']) {
      await fillContact(page, 'Relationship to your child', { name: 'Ada Parent', rel: 'Mother', phone: bad });
      await page.getByRole('button', { name: 'Approve', exact: true }).click();
      await expect(page.getByText(ERR_PHONE), `phone "${bad}"`).toBeVisible();
      await expect(page.getByText(ERR_NAME)).toHaveCount(0);
    }
    // Nothing was sent, and nothing changed.
    expect(callsTo(seen, 'POST', '/approve')).toHaveLength(0);
    expect(callsTo(seen, 'POST', '/decline')).toHaveLength(0);
    const still = await playerRow(p.id);
    expect(still.consentStatus).toBe('pending');
    expect(still.emergencyName).toBeNull();
    expect(await eventNames(p.id)).toEqual(['requested']);
    // And the link is still alive for the guardian (the GET did not use it).
    const again = await viewApi(token);
    expect(again.status, JSON.stringify(again.body)).toBe(200);
    expect(again.body.statements).toEqual(GUARDIAN_STATEMENTS);
    expect(again.body.playerName).toBe(player);
    expect(again.body.tournamentName).toBe(t.name);
    expect(again.body.teamName).toBe(te.team.name);
    expect(Object.keys(again.body).sort()).toEqual(['playerName', 'statements', 'teamName', 'tournamentName']);
  });

  // =========================================================================
  // Approve, through the keyboard.
  // =========================================================================
  test('C2: approve by keyboard: the contact is stored, the withdraw email is sent, the player becomes cleared, the public squad names them, and the used link is dead', async ({ page }) => {
    const { t, te } = await world({ names: true });
    const p = await playerOnEntry(te, { age: 15 });
    const player = handleOf(p);
    // A decided proof first: with it a guardian's missing yes shows as "awaiting_guardian".
    await proofApproved(p);
    expect(await clearanceOf(te, p.id)).toBe('awaiting_guardian');
    expect(await squadNames(t, te, te.manager)).not.toContain(p.account.username);

    const { link, token } = await consentEmail(p.account.guardianEmail!);
    const seen = apiRequests(page);
    await openLink(page, 'view', link);
    await expect(page.getByRole('heading', { level: 1, name: `Can ${player} play in ${t.name}?` })).toBeVisible();

    // Keyboard: type in each field, Tab order name > relationship > phone > Approve > Decline, Shift+Tab back, Enter on Approve.
    await page.getByLabel('Emergency contact name').focus();
    await page.keyboard.type('  Ada Parent  ');
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Relationship to your child')).toBeFocused();
    await page.keyboard.type(' Mother ');
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Phone number')).toBeFocused();
    await page.keyboard.type(' +234 803 555 0101 ');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Decline', exact: true })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');

    // The success view.
    await expect(page.getByRole('heading', { name: 'Thank you. You approved this' })).toBeVisible();
    await expect(
      page.getByText(`${player} can play for ${te.team.name} in ${t.name}. We${A}ve emailed you a link in case you want to withdraw your consent later.`),
    ).toBeVisible();
    await expect(page.locator('.tp-bullets')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
    // The page sent the contact trimmed, once, in the body, and the token never in a URL.
    const posts = callsTo(seen, 'POST', '/public/tournament-consent/approve');
    expect(posts).toHaveLength(1);
    expect(JSON.parse(posts[0].postData() ?? '{}')).toEqual({
      token,
      emergencyName: 'Ada Parent',
      emergencyRelationship: 'Mother',
      emergencyPhone: '+234 803 555 0101',
    });
    expect(seen.some((r) => r.url().includes(secretOf(token)))).toBe(false);
    expect(await everythingScriptCanRead(page)).not.toContain(secretOf(token));

    // The data: given, by the guardian, the contact stored, the link used up, the withdraw link set, the phone kept.
    const row = await playerRow(p.id);
    expect(row.consentBy).toBe('guardian');
    expect(row.consentStatus).toBe('given');
    expect(row.consentGivenAt).toBeTruthy();
    expect(row.consentWithdrawnAt).toBeNull();
    expect(row.consentGuardianKey).toBeTruthy();
    expect(row.consentTokenHash).toBeNull();
    expect(row.consentTokenExpiresAt).toBeNull();
    expect(row.withdrawTokenHash).toBeTruthy();
    expect(row.emergencyName).toBe('Ada Parent');
    expect(row.emergencyRelationship).toBe('Mother');
    expect(row.emergencyPhone).toBe('+234 803 555 0101');
    expect(row.guardianPhone).toBe('+234 803 555 0199');
    expect(await eventNames(p.id)).toEqual(['given', 'requested']);
    const events = await db().guardianConsentEvent.findMany({ where: { kind: 'tournament_player', subjectId: p.id } });
    for (const e of events) {
      expect(e.wordingVersion).toBe('tournament-v1');
      expect(e.tokenHash).toBeTruthy();
      expect(e.tokenHash).not.toContain(secretOf(token));
    }

    // The email that carries the withdraw link (no expiry on the row: the link lives while the consent stands).
    const given = await withdrawEmail(p.account.guardianEmail!, 'guardian-tournament-consent-given');
    expect(given.mail.data.childName).toBe(player);
    expect(given.mail.data.tournamentName).toBe(t.name);
    expect(given.mail.data.teamName).toBe(te.team.name);
    expect(new URL(given.link).pathname).toBe('/guardian-consent/tournament/withdraw');
    expect(given.token.startsWith(`${p.id}.`)).toBe(true);
    expect(given.token).not.toBe(token);
    expect(emailsFor(p.account.guardianEmail!, 'guardian-tournament-consent-given')).toHaveLength(1);
    expect(emailsFor(p.account.guardianEmail!, 'guardian-tournament-consent-withdrawn')).toHaveLength(0);

    // Cleared now (a decided proof AND the guardian's yes AND a contact), and named on the public squad (names ON, signed in).
    expect(await clearanceOf(te, p.id)).toBe('cleared');
    expect(await squadNames(t, te, te.manager)).toContain(p.account.username);
    expect(await squadNames(t, te)).toEqual([]); // a signed-out visitor never gets names
    const mine = await api('GET', '/users/me/tournament-players', { token: p.account.token });
    expect(mine.status).toBe(200);
    expect(mine.body.items[0].clearance).toBe('cleared');
    expect(mine.body.items[0].consentNeeded).toBe(false);

    // The link works once: the API and a reload both say it is dead, and a second answer changes nothing.
    expectDeadApi(await viewApi(token));
    expectDeadApi(await approveApi(token, { emergencyName: 'Someone Else', emergencyRelationship: 'Uncle', emergencyPhone: '+234 803 555 0000' }));
    expectDeadApi(await declineApi(token));
    const after = await playerRow(p.id);
    expect(after.emergencyName).toBe('Ada Parent');
    expect(after.consentStatus).toBe('given');
    expect(after.consentGivenAt.getTime()).toBe(row.consentGivenAt.getTime());
    expect(await eventNames(p.id)).toEqual(['given', 'requested']);
    await pace('view', 2);
    await page.reload(); // the token is no longer in the address, so the reload has no token at all
    await expectDeadPage(page, { resendButton: false });
  });

  // =========================================================================
  // Decline, from an older ?token= link.
  // =========================================================================
  test('C3: decline from a ?token= link: the answer is saved, the waiting proof is released, no contact is kept, the manager sees consent withdrawn, and the used link is dead', async ({ page }) => {
    const { t, te } = await world({ names: true });
    const p = await playerOnEntry(te, { age: 15 });
    const player = handleOf(p);
    const key = await proofSubmitted(p);
    expect((await playerRow(p.id)).ageProofStatus).toBe('submitted');

    const { token } = await consentEmail(p.account.guardianEmail!);
    const seen = apiRequests(page);
    // Links already sent carry ?token=; they still work, and the token is still taken out of the address bar.
    await openLink(page, 'view', `${URLS.web}/guardian-consent/tournament?token=${token}`);
    await expect(page.getByRole('heading', { level: 1, name: `Can ${player} play in ${t.name}?` })).toBeVisible();
    await expect(page).not.toHaveURL(/token/);
    expect(new URL(page.url()).search).toBe('');
    expect(await everythingScriptCanRead(page)).not.toContain(secretOf(token));

    await page.getByRole('button', { name: 'Decline', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'You did not approve this' })).toBeVisible();
    await expect(page.getByText(`${player} will not play in this tournament for this team. Nothing else changes on their account.`)).toBeVisible();
    await expect(page.getByLabel('Emergency contact name')).toHaveCount(0);
    expect(callsTo(seen, 'POST', '/public/tournament-consent/decline')).toHaveLength(1);
    expect(callsTo(seen, 'POST', '/approve')).toHaveLength(0);

    const row = await playerRow(p.id);
    expect(row.consentStatus).toBe('declined');
    expect(row.consentBy).toBe('guardian');
    expect(row.consentTokenHash).toBeNull();
    expect(row.consentTokenExpiresAt).toBeNull();
    expect(row.withdrawTokenHash).toBeNull();
    expect(row.consentGivenAt).toBeNull();
    expect(row.emergencyName).toBeNull();
    expect(row.emergencyRelationship).toBeNull();
    expect(row.emergencyPhone).toBeNull();
    // The proof that was waiting is released: the status goes back to "none", the pointer is cleared and the file is gone.
    expect(row.ageProofStatus).toBe('none');
    expect(row.ageProofSubmittedAt).toBeNull();
    expect(row.ageProofKey).toBeNull();
    expect(await stored(key)).toBe(false);
    expect(await eventNames(p.id)).toEqual(['declined', 'requested']);

    // Nothing was emailed about an approval; nothing was announced in the app for a decline.
    expect(emailsFor(p.account.guardianEmail!, 'guardian-tournament-consent-given')).toHaveLength(0);
    expect(emailsFor(p.account.guardianEmail!, 'guardian-tournament-consent-withdrawn')).toHaveLength(0);
    expect(await noticeUsers(p.id)).toEqual([]);

    // The manager's list and the player's own list both say consent was withdrawn; the player is not asked again from here.
    expect(await clearanceOf(te, p.id)).toBe('consent_withdrawn');
    const mine = await api('GET', '/users/me/tournament-players', { token: p.account.token });
    expect(mine.body.items[0].clearance).toBe('consent_withdrawn');
    expect(mine.body.items[0].consentNeeded).toBe(false);
    expect(mine.body.items[0].consentFrom).toBe('guardian');
    expect(await squadNames(t, te, te.manager)).not.toContain(p.account.username);

    // The used link is dead everywhere.
    expectDeadApi(await viewApi(token));
    expectDeadApi(await approveApi(token));
    expectDeadApi(await declineApi(token));
    expect((await playerRow(p.id)).consentStatus).toBe('declined');
    await openLink(page, 'view', consentLink(token));
    await expectDeadPage(page, { resendButton: true }); // the id is in the token, so the control is drawn (not pressed here)
  });

  // =========================================================================
  // The 30-day rule.
  // =========================================================================
  test('C4: after a decline the guardian is not asked again for 30 days: adding again sends no email and says why, the manager\u2019s resend refuses (409) in the same words, and a decided proof keeps its outcome', async () => {
    const { te } = await world();
    const p = await playerOnEntry(te, { age: 15 });
    const mail = await consentEmail(p.account.guardianEmail!);
    const d = await declineApi(mail.token);
    expect(d.status, JSON.stringify(d.body)).toBe(200);
    expect(d.body).toEqual({ status: 'declined' });
    expect(emailsFor(p.account.guardianEmail!, 'guardian-tournament-consent')).toHaveLength(1);

    // Still registered, so adding again is the plain refusal.
    const dup = await addPlayer(te.manager, te.team.id, te.entryId, p.account.userId);
    expect(dup.status).toBe(403);
    expect(dup.body.message).toBe(CANT_ADD);

    // Removed, then added again: the add works, no link is made, no email goes out, the manager is told why.
    const gone = await removePlayer(te, p.id);
    expect(gone.status).toBe(204);
    const again = await addPlayer(te.manager, te.team.id, te.entryId, p.account.userId, '+234 803 555 0199');
    expect(again.status, JSON.stringify(again.body)).toBe(201);
    expect(again.body.id).toBe(p.id); // the same registration row is reused
    expect(again.body.notice).toBe(SAID_NO);
    expect(emailsFor(p.account.guardianEmail!, 'guardian-tournament-consent')).toHaveLength(1);
    const row = await playerRow(p.id);
    expect(row.removedAt).toBeNull();
    expect(row.consentStatus).toBe('none');
    expect(row.consentTokenHash).toBeNull();
    expect(await eventNames(p.id)).toEqual(['declined', 'requested']); // no new "requested"
    // The old link stays dead.
    expectDeadApi(await viewApi(mail.token));

    // The manager's resend: 409 with the same words (this is the one resend call this file spends of the 5 per 15 minutes).
    const resend = await api('POST', `/teams/${te.team.id}/tournament-entries/${te.entryId}/players/${p.id}/resend-consent`, { token: te.manager.token });
    expect(resend.status, JSON.stringify(resend.body)).toBe(409);
    expect(resend.body.message).toBe(SAID_NO);
    expect(emailsFor(p.account.guardianEmail!, 'guardian-tournament-consent')).toHaveLength(1);
    expect((await playerRow(p.id)).consentTokenHash).toBeNull();
    expect(await eventNames(p.id)).toEqual(['declined', 'requested']);

    // A second minor whose proof was already decided: a decline keeps the outcome, and only the pointer is cleared.
    const q = await playerOnEntry(te, { age: 16 });
    await proofApproved(q);
    const before = await playerRow(q.id);
    expect(before.ageProofStatus).toBe('approved');
    const qm = await consentEmail(q.account.guardianEmail!);
    expect((await declineApi(qm.token)).status).toBe(200);
    const after = await playerRow(q.id);
    expect(after.consentStatus).toBe('declined');
    expect(after.ageProofStatus).toBe('approved');
    expect(after.ageProofDecidedAt).toBeTruthy();
    expect(after.ageProofDecidedByAdminId).toBe(before.ageProofDecidedByAdminId);
    expect(after.ageProofKey).toBeNull();
    expect(await clearanceOf(te, q.id)).toBe('consent_withdrawn');
  });

  // =========================================================================
  // Errors while saving or loading, and the loading state.
  // =========================================================================
  test('C5: the ask page when the server is slow, cannot be reached or fails: the loading line, the load error, and the saving errors keep the form and change nothing', async ({ page }) => {
    const { t, te } = await world();
    const p = await playerOnEntry(te, { age: 15 });
    const player = handleOf(p);
    const { link } = await consentEmail(p.account.guardianEmail!);
    const readUrl = /\/public\/tournament-consent$/;

    // 1. Loading: the read is held back, the page says so, then the request shows.
    let hold = true;
    await page.route(readUrl, async (route) => {
      if (route.request().method() === 'GET' && hold) await new Promise((r) => setTimeout(r, 2500));
      await route.continue();
    });
    await pace('view', 2);
    await page.goto(link);
    await expect(page.getByRole('status').filter({ hasText: 'Loading the request…' })).toBeAttached();
    await expect(page.getByRole('heading', { level: 1, name: `Can ${player} play in ${t.name}?` })).toBeVisible();
    hold = false;
    await page.unroute(readUrl);

    // 2. Loading fails: unreachable, then a server error. Both are the one "try the link again" alert, not the dead-link page.
    for (const how of ['abort', '500'] as const) {
      await page.route(readUrl, async (route) => {
        if (route.request().method() !== 'GET') return route.continue();
        return how === 'abort' ? route.abort('failed') : fulfillJson(route, 500, { message: 'Something went wrong.' });
      });
      await openLink(page, 'view', link);
      await expect(page.locator('.consent-status-message--error')).toHaveText(LOAD_FAILED);
      await expect(page.getByRole('heading', { name: DEAD_HEADING })).toHaveCount(0);
      await expect(page.getByLabel('Emergency contact name')).toHaveCount(0);
      await page.unroute(readUrl);
    }
    expect((await playerRow(p.id)).consentStatus).toBe('pending');

    // 3. Saving fails in three ways; the form stays (and keeps what was typed), nothing is saved; then it goes through.
    let mode: 'abort' | '500' | '500empty' | 'pass' = 'abort';
    await page.route(/\/public\/tournament-consent\/approve$/, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      if (mode === 'abort') return route.abort('failed');
      if (mode === '500') return fulfillJson(route, 500, { message: 'Please try again in a moment.' });
      if (mode === '500empty') return fulfillJson(route, 500, {});
      return route.continue();
    });
    await page.route(/\/public\/tournament-consent\/decline$/, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      return route.abort('failed');
    });
    await openLink(page, 'view', link);
    await expect(page.getByRole('heading', { level: 1, name: `Can ${player} play in ${t.name}?` })).toBeVisible();
    // Decline fails first: the same sentence, the page stays on the question.
    await page.getByRole('button', { name: 'Decline', exact: true }).click();
    await expect(page.locator('.tn-error')).toHaveText(UNREACHABLE);
    await expect(page.getByRole('heading', { level: 1, name: `Can ${player} play in ${t.name}?` })).toBeVisible();
    expect((await playerRow(p.id)).consentStatus).toBe('pending');
    // Approve fails: unreachable, a server message, a bare 500.
    await fillContact(page, 'Relationship to your child', { name: 'Ada Parent', rel: 'Mother', phone: '+234 803 555 0101' });
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.locator('.tn-error')).toHaveText(UNREACHABLE);
    await expect(page.getByLabel('Emergency contact name')).toHaveValue('Ada Parent');
    mode = '500';
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.locator('.tn-error')).toHaveText('Please try again in a moment.');
    mode = '500empty';
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.locator('.tn-error')).toHaveText(SAVE_500);
    let row = await playerRow(p.id);
    expect(row.consentStatus).toBe('pending');
    expect(row.emergencyName).toBeNull();
    expect(await eventNames(p.id)).toEqual(['requested']);
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeEnabled();
    // Now it goes through.
    mode = 'pass';
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Thank you. You approved this' })).toBeVisible();
    row = await playerRow(p.id);
    expect(row.consentStatus).toBe('given');
    expect(row.emergencyPhone).toBe('+234 803 555 0101');
  });


  // =========================================================================
  // Withdraw later: the whole journey through the page.
  // =========================================================================
  test('C6: withdraw later through the withdraw link: opening changes nothing, the button withdraws, the contact and phone are deleted, the notices and the email go out, the name comes down, and every link is dead afterwards', async ({ page }) => {
    const { t, te } = await world({ names: true });
    const p = await playerOnEntry(te, { age: 15 });
    const player = handleOf(p);
    const approved = await guardianApproves(p);
    await proofApproved(p);
    expect(await clearanceOf(te, p.id)).toBe('cleared');
    expect(await squadNames(t, te, te.manager)).toContain(p.account.username);
    const given = await playerRow(p.id);
    expect(given.withdrawTokenHash).toBeTruthy();
    const secret = secretOf(approved.withdrawToken);

    const seen = apiRequests(page);
    await openLink(page, 'wview', approved.withdrawLink);
    await expect(page.getByRole('heading', { level: 1, name: 'Withdraw your approval?' })).toBeVisible();
    await expect(page.getByText('You gave your approval for this player to take part in the tournament below.')).toBeVisible();
    await expect(page.locator('.tp-facts dt')).toHaveText(['Tournament', 'Team', 'Player']);
    await expect(page.locator('.tp-facts dd')).toHaveText([t.name, te.team.name, player]);
    await expect(
      page.getByText(
        `If you withdraw, ${player}${A}s name comes down from the tournament pages straight away and the emergency contact you gave is deleted. Results stay as \u201cplayer withdrawn\u201d.`,
      ),
    ).toBeVisible();
    await expect(page.getByText('Opening this page changes nothing. Your approval is withdrawn only when you press the button.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Withdraw approval' })).toBeEnabled();
    // The token is gone from the address bar and never in storage or a URL; the read carried it in the header.
    await expect(page).not.toHaveURL(/token/);
    expect(new URL(page.url()).pathname).toBe('/guardian-consent/tournament/withdraw');
    expect(await everythingScriptCanRead(page)).not.toContain(secret);
    const reads = callsTo(seen, 'GET', '/public/tournament-consent/withdraw');
    expect(reads.length).toBeGreaterThan(0);
    for (const r of reads) {
      expect(r.headers()['x-consent-token']).toBe(approved.withdrawToken);
      expect(r.headers()['authorization']).toBeUndefined();
    }
    expect(seen.some((r) => r.url().includes(secret))).toBe(false);
    // Opening it withdrew nothing.
    const opened = await playerRow(p.id);
    expect(opened.consentStatus).toBe('given');
    expect(opened.emergencyName).toBe(EMERGENCY.emergencyName);
    expect(opened.withdrawTokenHash).toBe(given.withdrawTokenHash);

    await page.getByRole('button', { name: 'Withdraw approval' }).click();
    await expect(page.getByRole('heading', { name: `${player} has been withdrawn` })).toBeVisible();
    await expect(page.getByText(`Their name has come down from the tournament pages. We${A}ve emailed you to confirm.`)).toBeVisible();
    expect(callsTo(seen, 'POST', '/public/tournament-consent/withdraw')).toHaveLength(1);

    // The data: withdrawn, the contact, phone and both link hashes gone; the timestamps and the decided proof's outcome kept.
    const row = await playerRow(p.id);
    expect(row.consentStatus).toBe('withdrawn');
    expect(row.consentWithdrawnAt).toBeTruthy();
    expect(row.consentGivenAt.getTime()).toBe(given.consentGivenAt.getTime());
    expect(row.emergencyName).toBeNull();
    expect(row.emergencyRelationship).toBeNull();
    expect(row.emergencyPhone).toBeNull();
    expect(row.guardianPhone).toBeNull();
    expect(row.consentTokenHash).toBeNull();
    expect(row.withdrawTokenHash).toBeNull();
    expect(row.ageProofStatus).toBe('approved');
    expect(row.removedAt).toBeNull();
    expect(await eventNames(p.id)).toEqual(['given', 'requested', 'withdrawn']);

    // The email to the guardian, and the two in-app notices (the team's manager and the player), without any contact detail.
    const sent = await waitForEmail(p.account.guardianEmail!, 'guardian-tournament-consent-withdrawn');
    expect(sent.data.childName).toBe(player);
    expect(sent.data.tournamentName).toBe(t.name);
    expect(sent.data.teamName).toBe(te.team.name);
    expect(sent.data.link).toBeUndefined();
    expect(await noticeUsers(p.id)).toEqual([te.manager.userId, p.account.userId].sort());
    for (const who of [te.manager, p.account]) {
      const item = (await inbox(who)).find((i) => i.type === 'tournament_consent_withdrawn' && i.payloadRefId === p.id);
      expect(item, `notice for ${who.userId}`).toBeTruthy();
      expect(item.data.tournamentPlayer.tournamentName).toBe(t.name);
      expect(item.data.tournamentPlayer.teamName).toBe(te.team.name);
      expect(item.data.tournamentPlayer.publicName).toBe(p.account.username);
      expect(JSON.stringify(item)).not.toContain(EMERGENCY.emergencyName);
      expect(JSON.stringify(item)).not.toContain(EMERGENCY.emergencyPhone);
    }

    // The name comes down at once; the manager's list says consent withdrawn.
    expect(await clearanceOf(te, p.id)).toBe('consent_withdrawn');
    expect(await squadNames(t, te, te.manager)).not.toContain(p.account.username);

    // Every link is dead: the withdraw link (the README says the page cannot say "already withdrawn" on open) and the used consent link.
    expectDeadApi(await wviewApi(approved.withdrawToken));
    expectDeadApi(await withdrawApi(approved.withdrawToken));
    expectDeadApi(await viewApi(approved.consentToken));
    expect((await playerRow(p.id)).consentStatus).toBe('withdrawn');
    expect(emailsFor(p.account.guardianEmail!, 'guardian-tournament-consent-withdrawn')).toHaveLength(1);

    // Opening the old withdraw link again: the dead-link page, with the "send me a new withdraw link" control. The control is driven here
    // against an INTERCEPTED request (no call reaches the real API, so the 5-per-15-minutes budget is not spent): it sends the
    // registration id in the body, answers with one fixed sentence, and the answer is the same when the request fails.
    const resendUrl = /\/public\/tournament-consent\/withdraw-link$/;
    const asked: string[] = [];
    await page.route(resendUrl, async (route) => {
      if (route.request().method() === 'POST') asked.push(route.request().postData() ?? '');
      return fulfillJson(route, 200, { status: 'requested' });
    });
    await openLink(page, 'wview', approved.withdrawLink);
    await expectDeadPage(page, { resendButton: true });
    await page.getByRole('button', { name: 'Send me a new withdraw link' }).click();
    await expect(page.getByText(RESEND_SENTENCE)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send me a new withdraw link' })).toHaveCount(0);
    expect(asked).toHaveLength(1);
    expect(JSON.parse(asked[0])).toEqual({ registrationId: p.id });
    expect(asked[0]).not.toContain(secret);
    await page.unroute(resendUrl);
    await page.route(resendUrl, (route) => fulfillJson(route, 500, { message: 'no' }));
    await openLink(page, 'wview', approved.withdrawLink);
    await page.getByRole('button', { name: 'Send me a new withdraw link' }).click();
    await expect(page.getByText(RESEND_SENTENCE)).toBeVisible();
    // Reloading has no token left (it was taken out of the address bar): the dead page without the control.
    await pace('wview', 2);
    await page.reload();
    await expectDeadPage(page, { resendButton: false });

    // The 30-day rule also follows a withdrawal: removed and added again sends no email.
    expect((await removePlayer(te, p.id)).status).toBe(204);
    const again = await addPlayer(te.manager, te.team.id, te.entryId, p.account.userId);
    expect(again.status, JSON.stringify(again.body)).toBe(201);
    expect(again.body.notice).toBe(SAID_NO);
    expect(emailsFor(p.account.guardianEmail!, 'guardian-tournament-consent')).toHaveLength(1);
    expect((await playerRow(p.id)).consentStatus).toBe('none');
  });

  test('C7: the withdraw page when loading is slow or fails, when saving fails, and when the link is used between opening and pressing', async ({ page }) => {
    const { te } = await world();
    const p = await playerOnEntry(te, { age: 15 });
    const player = handleOf(p);
    const approved = await guardianApproves(p);
    const readUrl = /\/public\/tournament-consent\/withdraw$/;

    // Loading, then a failed read (unreachable and a server error): one alert, not the dead-link page.
    let hold = true;
    await page.route(readUrl, async (route) => {
      if (route.request().method() === 'GET' && hold) await new Promise((r) => setTimeout(r, 2500));
      await route.continue();
    });
    await pace('wview', 2);
    await page.goto(approved.withdrawLink);
    await expect(page.getByRole('status').filter({ hasText: 'Loading the request…' })).toBeAttached();
    await expect(page.getByRole('heading', { level: 1, name: 'Withdraw your approval?' })).toBeVisible();
    hold = false;
    await page.unroute(readUrl);
    for (const how of ['abort', '500'] as const) {
      await page.route(readUrl, async (route) => {
        if (route.request().method() !== 'GET') return route.continue();
        return how === 'abort' ? route.abort('failed') : fulfillJson(route, 500, { message: 'Something went wrong.' });
      });
      await openLink(page, 'wview', approved.withdrawLink);
      await expect(page.locator('.consent-status-message--error')).toHaveText(LOAD_FAILED);
      await expect(page.getByRole('heading', { name: DEAD_HEADING })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Withdraw approval' })).toHaveCount(0);
      await page.unroute(readUrl);
    }
    expect((await playerRow(p.id)).consentStatus).toBe('given');

    // Saving fails: the message shows, the button is back, nothing changed; then it works.
    let mode: 'abort' | '500empty' | 'pass' = 'abort';
    await page.route(readUrl, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      if (mode === 'abort') return route.abort('failed');
      if (mode === '500empty') return fulfillJson(route, 500, {});
      return route.continue();
    });
    await openLink(page, 'wview', approved.withdrawLink);
    await page.getByRole('button', { name: 'Withdraw approval' }).click();
    await expect(page.locator('.tn-error')).toHaveText(UNREACHABLE);
    await expect(page.getByRole('button', { name: 'Withdraw approval' })).toBeEnabled();
    mode = '500empty';
    await page.getByRole('button', { name: 'Withdraw approval' }).click();
    await expect(page.locator('.tn-error')).toHaveText(SAVE_500);
    let row = await playerRow(p.id);
    expect(row.consentStatus).toBe('given');
    expect(row.emergencyName).toBe(EMERGENCY.emergencyName);
    expect(emailsFor(p.account.guardianEmail!, 'guardian-tournament-consent-withdrawn')).toHaveLength(0);
    mode = 'pass';
    await page.getByRole('button', { name: 'Withdraw approval' }).click();
    await expect(page.getByRole('heading', { name: `${player} has been withdrawn` })).toBeVisible();
    row = await playerRow(p.id);
    expect(row.consentStatus).toBe('withdrawn');

    // A second minor: the page is open and ready, the link is used elsewhere, then the button is pressed: "already withdrawn".
    const q = await playerOnEntry(te, { age: 16 });
    const qa = await guardianApproves(q);
    await openLink(page, 'wview', qa.withdrawLink);
    await expect(page.getByRole('heading', { level: 1, name: 'Withdraw your approval?' })).toBeVisible();
    const elsewhere = await withdrawApi(qa.withdrawToken);
    expect(elsewhere.status, JSON.stringify(elsewhere.body)).toBe(200);
    expect(elsewhere.body).toEqual({ status: 'withdrawn' });
    await page.getByRole('button', { name: 'Withdraw approval' }).click();
    await expect(page.getByRole('heading', { name: 'Consent was already withdrawn.' })).toBeVisible();
    await expect(page.getByText('There is nothing more to do here.')).toBeVisible();
    expect((await playerRow(q.id)).consentStatus).toBe('withdrawn');
    expect(await eventNames(q.id)).toEqual(['given', 'requested', 'withdrawn']); // one withdrawal, not two
    expect(emailsFor(q.account.guardianEmail!, 'guardian-tournament-consent-withdrawn')).toHaveLength(1);
    expect(await noticeUsers(q.id)).toEqual([te.manager.userId, q.account.userId].sort());
  });

  test('C7b: withdrawing releases a proof that was still waiting for a decision (status back to none, pointer cleared, file deleted)', async () => {
    const { te } = await world();
    const p = await playerOnEntry(te, { age: 15 });
    const approved = await guardianApproves(p);
    const key = await proofSubmitted(p);
    expect((await playerRow(p.id)).ageProofStatus).toBe('submitted');
    const done = await withdrawApi(approved.withdrawToken);
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    const row = await playerRow(p.id);
    expect(row.consentStatus).toBe('withdrawn');
    expect(row.ageProofStatus).toBe('none');
    expect(row.ageProofSubmittedAt).toBeNull();
    expect(row.ageProofKey).toBeNull();
    expect(await stored(key)).toBe(false);
    expect(row.emergencyName).toBeNull();
    expect(row.guardianPhone).toBeNull();
    // After a withdrawal the player cannot upload another proof (consent is withdrawn).
    const up = await uploadAgeProof(p.account, p.id, proofPng());
    expect(up.status).toBe(403);
    expect(up.body.message).toBe(NOT_NOW);
    expect((await playerRow(p.id)).ageProofKey).toBeNull();
  });

  // =========================================================================
  // Sending a new withdraw link (the one real call to this route in this file).
  // =========================================================================
  test('C8: "Send me a new withdraw link" on a used consent link: the email carries a new link, the earlier withdraw link stops working at once, the new one works and withdraws', async ({ page }) => {
    const { t, te } = await world();
    const p = await playerOnEntry(te, { age: 15 });
    const player = handleOf(p);
    const approved = await guardianApproves(p);
    const hashBefore = (await playerRow(p.id)).withdrawTokenHash;
    expect((await wviewApi(approved.withdrawToken)).status).toBe(200);

    await openLink(page, 'view', consentLink(approved.consentToken));
    await expectDeadPage(page, { resendButton: true });
    const seen = apiRequests(page);
    await page.getByRole('button', { name: 'Send me a new withdraw link' }).click();
    await expect(page.getByText(RESEND_SENTENCE)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send me a new withdraw link' })).toHaveCount(0);
    const posts = callsTo(seen, 'POST', '/public/tournament-consent/withdraw-link');
    expect(posts).toHaveLength(1);
    expect(JSON.parse(posts[0].postData() ?? '{}')).toEqual({ registrationId: p.id });

    // The email (sent after the answer, in the background).
    const fresh = await withdrawEmail(p.account.guardianEmail!, 'guardian-tournament-withdraw-link');
    expect(fresh.mail.data.childName).toBe(player);
    expect(fresh.mail.data.tournamentName).toBe(t.name);
    expect(fresh.mail.data.teamName).toBe(te.team.name);
    expect(new URL(fresh.link).pathname).toBe('/guardian-consent/tournament/withdraw');
    expect(fresh.token.startsWith(`${p.id}.`)).toBe(true);
    expect(fresh.token).not.toBe(approved.withdrawToken);
    expect((await playerRow(p.id)).withdrawTokenHash).not.toBe(hashBefore);
    // Nothing about the consent changed, and no history row was written for the new link.
    const row = await playerRow(p.id);
    expect(row.consentStatus).toBe('given');
    expect(row.emergencyName).toBe(EMERGENCY.emergencyName);
    expect(await eventNames(p.id)).toEqual(['given', 'requested']);

    // The earlier withdraw link is dead (API and page); the new one reads and works.
    expectDeadApi(await wviewApi(approved.withdrawToken));
    await openLink(page, 'wview', approved.withdrawLink);
    await expectDeadPage(page);
    const read = await wviewApi(fresh.token);
    expect(read.status, JSON.stringify(read.body)).toBe(200);
    expect(read.body).toEqual({ tournamentName: t.name, teamName: te.team.name, playerName: player, consent: 'given' });
    await openLink(page, 'wview', fresh.link);
    await expect(page.getByRole('heading', { level: 1, name: 'Withdraw your approval?' })).toBeVisible();
    await page.getByRole('button', { name: 'Withdraw approval' }).click();
    await expect(page.getByRole('heading', { name: `${player} has been withdrawn` })).toBeVisible();
    expect((await playerRow(p.id)).consentStatus).toBe('withdrawn');
    expect(emailsFor(p.account.guardianEmail!, 'guardian-tournament-withdraw-link')).toHaveLength(1);
  });

  // =========================================================================
  // Dead links.
  // =========================================================================
  test('C9: unknown, malformed and missing tokens: the API answers one 404 with the code\u2019s words (never cached), and both pages show the dead-link page; the control is drawn only when the token carries a registration id', async ({ page }) => {
    const unknownId = `${randomUUID()}.${'x'.repeat(43)}`;
    for (const token of ['', 'abc', 'abc.def.ghi', unknownId, `${randomUUID()}.`]) {
      expectDeadApi(await viewApi(token));
      expectDeadApi(await wviewApi(token));
    }
    // The query-string form (links already sent) is read too, and is the same 404.
    await pace('view');
    expectDeadApi(await api('GET', `/public/tournament-consent?token=${encodeURIComponent(unknownId)}`));
    // The two reads are never cached, a 404 included.
    await pace('view');
    const res = await fetch(`${URLS.api}/public/tournament-consent`, { headers: { 'x-consent-token': 'abc' } });
    expect(res.status).toBe(404);
    expect(res.headers.get('cache-control')).toContain('no-store');
    await pace('wview');
    const res2 = await fetch(`${URLS.api}/public/tournament-consent/withdraw`, { headers: { 'x-consent-token': 'abc' } });
    expect(res2.status).toBe(404);
    expect(res2.headers.get('cache-control')).toContain('no-store');
    // The three writes say the same.
    expectDeadApi(await approveApi(unknownId));
    expectDeadApi(await declineApi(unknownId));
    expectDeadApi(await withdrawApi(unknownId));

    // The pages.
    await openLink(page, 'view', `${URLS.web}/guardian-consent/tournament`);
    await expectDeadPage(page, { resendButton: false });
    await openLink(page, 'view', consentLink('abc'));
    await expectDeadPage(page, { resendButton: false });
    await openLink(page, 'view', consentLink(unknownId));
    await expectDeadPage(page, { resendButton: true });
    await expect(page).not.toHaveURL(/token/);
    await openLink(page, 'wview', `${URLS.web}/guardian-consent/tournament/withdraw`);
    await expectDeadPage(page, { resendButton: false });
    await openLink(page, 'wview', withdrawLink(unknownId));
    await expectDeadPage(page, { resendButton: true });
    await expect(page).not.toHaveURL(/token/);
  });

  test('C10a: an expired link, the link of a removed player, and a link replaced by adding the player again are all dead; the new link works', async ({ page }) => {
    const { te } = await world();

    // Expired: time passing is a past expiry date on the row (the link lives 14 days).
    const e = await playerOnEntry(te, { age: 15 });
    const eLink = await consentEmail(e.account.guardianEmail!);
    expect((await viewApi(eLink.token)).status).toBe(200);
    await db().tournamentPlayer.update({ where: { id: e.id }, data: { consentTokenExpiresAt: new Date(Date.now() - 60_000) } });
    expectDeadApi(await viewApi(eLink.token));
    expectDeadApi(await approveApi(eLink.token));
    await openLink(page, 'view', eLink.link);
    await expectDeadPage(page, { resendButton: true });
    expect((await playerRow(e.id)).consentStatus).toBe('pending');
    expect((await playerRow(e.id)).emergencyName).toBeNull();

    // Removed, then added again: the first link is dead as soon as the player is removed, and stays dead after the new request.
    const r = await playerOnEntry(te, { age: 16 });
    const first = await consentEmail(r.account.guardianEmail!);
    expect((await viewApi(first.token)).status).toBe(200);
    expect((await removePlayer(te, r.id)).status).toBe(204);
    expect(await eventNames(r.id)).toEqual(['cancelled', 'requested']);
    expectDeadApi(await viewApi(first.token));
    expectDeadApi(await approveApi(first.token));
    const re = await addPlayer(te.manager, te.team.id, te.entryId, r.account.userId, '+234 803 555 0199');
    expect(re.status, JSON.stringify(re.body)).toBe(201);
    expect(re.body.notice).toBeUndefined();
    const second = await consentEmail(r.account.guardianEmail!, 2);
    expect(second.token).not.toBe(first.token);
    expect(second.token.startsWith(`${r.id}.`)).toBe(true);
    expectDeadApi(await viewApi(first.token));
    await openLink(page, 'view', first.link);
    await expectDeadPage(page);
    // The replacement works and answers.
    await openLink(page, 'view', second.link);
    await expect(page.getByLabel('Emergency contact name')).toBeVisible();
    const ok = await approveApi(second.token);
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect((await playerRow(r.id)).consentStatus).toBe('given');
  });

  test('C10b: when the guardian address is replaced, the consent link and the withdraw link of the old guardian stop working', async () => {
    const { te } = await world();
    const pending = await playerOnEntry(te, { age: 15 });
    const pendingLink = await consentEmail(pending.account.guardianEmail!);
    const given = await playerOnEntry(te, { age: 16 });
    const givenLinks = await guardianApproves(given);
    expect((await viewApi(pendingLink.token)).status).toBe(200);
    expect((await wviewApi(givenLinks.withdrawToken)).status).toBe(200);

    // The guardian flow that replaces an address is covered elsewhere; here the Guardian row's address is replaced directly, which
    // is the one fact both link hashes are bound to.
    for (const who of [pending, given]) {
      await db().guardian.update({ where: { minorUserId: who.account.userId }, data: { email: uniqueEmail('g-new') } });
    }
    expectDeadApi(await viewApi(pendingLink.token));
    expectDeadApi(await approveApi(pendingLink.token));
    expectDeadApi(await wviewApi(givenLinks.withdrawToken));
    expectDeadApi(await withdrawApi(givenLinks.withdrawToken));
    expect((await playerRow(pending.id)).consentStatus).toBe('pending');
    expect((await playerRow(given.id)).consentStatus).toBe('given');
    expect((await playerRow(given.id)).emergencyName).toBe(EMERGENCY.emergencyName);
    // The consent a guardian gave is bound to that guardian: the player is no longer cleared on it.
    await proofApproved(given);
    expect(await clearanceOf(te, given.id)).toBe('awaiting_guardian');
  });

  test('C10c: when the tournament is cancelled, the consent link and the withdraw link are dead and the contact details are released', async ({ page }) => {
    const { t, te } = await world();
    const pending = await playerOnEntry(te, { age: 15 });
    const pendingLink = await consentEmail(pending.account.guardianEmail!);
    const given = await playerOnEntry(te, { age: 16 });
    const givenLinks = await guardianApproves(given);
    expect((await viewApi(pendingLink.token)).status).toBe(200);
    expect((await wviewApi(givenLinks.withdrawToken)).status).toBe(200);

    await tournamentAction(t.id, 'cancel');

    expectDeadApi(await viewApi(pendingLink.token));
    expectDeadApi(await approveApi(pendingLink.token));
    expectDeadApi(await wviewApi(givenLinks.withdrawToken));
    expectDeadApi(await withdrawApi(givenLinks.withdrawToken));
    const a = await playerRow(pending.id);
    const b = await playerRow(given.id);
    expect(a.consentTokenHash).toBeNull();
    expect(a.guardianPhone).toBeNull();
    expect(b.withdrawTokenHash).toBeNull();
    expect(b.emergencyName).toBeNull();
    expect(b.emergencyPhone).toBeNull();
    expect(b.guardianPhone).toBeNull();
    await openLink(page, 'view', pendingLink.link);
    await expectDeadPage(page);
    await openLink(page, 'wview', givenLinks.withdrawLink);
    await expectDeadPage(page);
  });

  // =========================================================================
  // Who may answer.
  // =========================================================================
  test('C11: a minor can never answer for themselves: the signed-in routes refuse a confirmed minor with the plain sentence and change nothing; the web page sends them back; a restricted-pending minor cannot reach any of it', async ({ page, browser }) => {
    const { te } = await world();
    const p = await playerOnEntry(te, { age: 15 });
    const mine = await api('GET', '/users/me/tournament-players', { token: p.account.token });
    expect(mine.status).toBe(200);
    const item = mine.body.items[0];
    expect(item.consentFrom).toBe('guardian');
    expect(item.consentNeeded).toBe(true);
    expect(item.consentStatements).toBeUndefined();

    // Pending: consent and withdraw by the minor are refused with the plain sentence; the guardian's question is untouched.
    const c1 = await selfConsent(p.account, p.id);
    expect(c1.status, JSON.stringify(c1.body)).toBe(403);
    expect(c1.body.message).toBe(NOT_NOW);
    const w1 = await api('POST', `/users/me/tournament-players/${p.id}/withdraw-consent`, { token: p.account.token });
    expect(w1.status).toBe(403);
    expect(w1.body.message).toBe(NOT_NOW);
    let row = await playerRow(p.id);
    expect(row.consentStatus).toBe('pending');
    expect(row.emergencyName).toBeNull();
    expect(row.consentTokenHash).toBeTruthy();

    // After the guardian approved: the minor still cannot withdraw (or "consent" again).
    const { token } = await consentEmail(p.account.guardianEmail!);
    expect((await approveApi(token)).status).toBe(200);
    const w2 = await api('POST', `/users/me/tournament-players/${p.id}/withdraw-consent`, { token: p.account.token });
    expect(w2.status).toBe(403);
    expect(w2.body.message).toBe(NOT_NOW);
    const c2 = await selfConsent(p.account, p.id, { emergencyName: 'Own Name', emergencyRelationship: 'Self', emergencyPhone: '+234 803 555 0777' });
    expect(c2.status).toBe(403);
    expect(c2.body.message).toBe(NOT_NOW);
    row = await playerRow(p.id);
    expect(row.consentStatus).toBe('given');
    expect(row.consentBy).toBe('guardian');
    expect(row.emergencyName).toBe(EMERGENCY.emergencyName);
    expect(row.withdrawTokenHash).toBeTruthy();
    // Someone else's registration is a plain 404.
    const other = await playerOnEntry(te, { age: 25 });
    const c3 = await selfConsent(p.account, other.id);
    expect(c3.status).toBe(404);
    expect(c3.body.message).toBe(NOT_FOUND);

    // The web page sends a minor back to My tournaments: it has no consent form for them.
    await webSignIn(page, p.account);
    await page.goto(`/grassroots/my-tournaments/${p.id}/consent`);
    await expect(page).toHaveURL(/\/grassroots\/my-tournaments$/);
    await expect(page.getByRole('heading', { name: 'My tournaments' })).toBeVisible();
    await expect(page.getByLabel('Emergency contact name')).toHaveCount(0);

    // A restricted-pending minor (the guardian has NOT confirmed the account): cannot join a roster, so there is nothing to add; every
    // tournament write is refused with the "awaiting guardian consent" code; the page shows no form.
    const restricted = await registerViaApi({ age: 15, label: 'restricted' });
    const rt = restricted.accessToken;
    const join = await api('POST', `/teams/${te.team.id}/join-requests`, { token: rt });
    expect(join.status).toBe(403);
    expect(join.body.code).toBe('guardian_consent_pending');
    const rc = await api('POST', `/users/me/tournament-players/${p.id}/consent`, { token: rt, body: EMERGENCY });
    expect(rc.status).toBe(403);
    expect(rc.body.code).toBe('guardian_consent_pending');
    const rw = await api('POST', `/users/me/tournament-players/${p.id}/withdraw-consent`, { token: rt });
    expect(rw.status).toBe(403);
    expect(rw.body.code).toBe('guardian_consent_pending');
    const rl = await api('GET', '/users/me/tournament-players', { token: rt });
    expect(rl.status).toBe(200);
    expect(rl.body.items).toEqual([]);
    expect((await playerRow(p.id)).emergencyName).toBe(EMERGENCY.emergencyName);
    const ctx = await browser.newContext();
    const rp = await ctx.newPage();
    await loginViaUi(rp, restricted.email);
    await expect(rp).toHaveURL(/\/guardian-consent$/);
    await rp.goto(`/grassroots/my-tournaments/${p.id}/consent`);
    await expect(rp).toHaveURL(/\/grassroots\/my-tournaments$/);
    await expect(rp.getByRole('heading', { name: 'My tournaments' })).toBeVisible();
    await expect(rp.getByLabel('Emergency contact name')).toHaveCount(0);
    await ctx.close();
  });

  test('C12: a minor whose guardian cannot be asked is still added, with the plain notice and no email; they cannot answer for themselves; when the guardian can be asked again, adding again sends the request', async () => {
    const { te } = await world();
    const account = await verifiedAccount('minor', 15);
    await rosterJoin(te.manager, te.team.id, account);
    // The guardian's confirmation is lost (the same state a restricted-pending account is in): the row the guard and the clearance read.
    await db().guardian.update({ where: { minorUserId: account.userId }, data: { consentStatus: 'pending' } });
    const added = await addPlayer(te.manager, te.team.id, te.entryId, account.userId, '+234 803 555 0199');
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    expect(added.body.notice).toBe(CANT_ASK);
    expect(emailsFor(account.guardianEmail!, 'guardian-tournament-consent')).toHaveLength(0);
    let row = await playerRow(added.body.id);
    expect(row.consentStatus).toBe('none');
    expect(row.consentTokenHash).toBeNull();
    expect(await eventNames(added.body.id)).toEqual([]);
    // The minor cannot answer for themselves (the account is restricted, so the guard answers first).
    const c = await selfConsent(account, added.body.id);
    expect(c.status).toBe(403);
    expect(c.body.code).toBe('guardian_consent_pending');
    expect((await playerRow(added.body.id)).consentStatus).toBe('none');
    // The guardian confirms again: remove and add asks, and an email goes out.
    await db().guardian.update({ where: { minorUserId: account.userId }, data: { consentStatus: 'confirmed' } });
    expect((await removePlayer(te, added.body.id)).status).toBe(204);
    const asked = await addPlayer(te.manager, te.team.id, te.entryId, account.userId, '+234 803 555 0199');
    expect(asked.status, JSON.stringify(asked.body)).toBe(201);
    expect(asked.body.notice).toBeUndefined();
    const mail = await consentEmail(account.guardianEmail!);
    expect(mail.token.startsWith(`${added.body.id}.`)).toBe(true);
    row = await playerRow(added.body.id);
    expect(row.consentStatus).toBe('pending');
    expect(await eventNames(added.body.id)).toEqual(['requested']);
  });

  // =========================================================================
  // The adult's own consent page.
  // =========================================================================
  test('C13: an adult says yes on their own page: the statements, the form without a Decline button, the validation, the saved contact, the "You said yes" state, and the refusals', async ({ page }) => {
    const { t, te } = await world();
    const adult = await playerOnEntry(te, { age: 25 });
    const other = await playerOnEntry(te, { age: 26 });
    const row0 = await playerRow(adult.id);
    expect(row0.consentBy).toBe('self');
    expect(row0.consentStatus).toBe('none');
    expect(await eventNames(adult.id)).toEqual([]); // an adult's own consent is not a guardian event

    const list = await api('GET', '/users/me/tournament-players', { token: adult.account.token });
    expect(list.body.items[0].consentFrom).toBe('self');
    expect(list.body.items[0].consentNeeded).toBe(true);
    expect(list.body.items[0].consentStatements).toEqual(SELF_STATEMENTS);

    await webSignIn(page, adult.account);
    await page.goto(`/grassroots/my-tournaments/${adult.id}/consent`);
    await expect(page.getByRole('heading', { level: 1, name: `Say yes to playing in ${t.name}` })).toBeVisible();
    await expect(
      page.getByText(`${te.team.name} has put you forward to play in ${t.name}, a grassroots tournament on Soccernity. It is up to you to say yes.`),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: '← My tournaments' })).toHaveAttribute('href', '/grassroots/my-tournaments');
    await expect(page.getByRole('heading', { name: 'If you say yes' })).toBeVisible();
    await expect(page.locator('.tp-bullets li')).toHaveText(SELF_STATEMENTS);
    await expect(page.getByText('Who should we call in an emergency while you are playing in this tournament?')).toBeVisible();
    await expect(page.getByLabel('Relationship to you')).toHaveAttribute('maxlength', '60');
    await expect(page.getByLabel('Emergency contact name')).toHaveAttribute('maxlength', '100');
    await expect(page.getByLabel('Phone number')).toHaveAttribute('maxlength', '30');
    await expect(page.getByText('Nothing changes unless you approve. You can withdraw at any time.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
    // The frames draw a Decline button; the API has no route for an adult to decline, so the page has none.
    await expect(page.getByRole('button', { name: 'Decline' })).toHaveCount(0);

    // Validation.
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByText(ERR_NAME)).toBeVisible();
    await expect(page.getByText(ERR_REL)).toBeVisible();
    await expect(page.getByText(ERR_PHONE)).toBeVisible();
    await fillContact(page, 'Relationship to you', { name: 'Ada Parent', rel: 'Mother', phone: '12ab' });
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByText(ERR_PHONE)).toBeVisible();
    await expect(page.getByText(ERR_NAME)).toHaveCount(0);
    let row = await playerRow(adult.id);
    expect(row.consentStatus).toBe('none');
    expect(row.emergencyName).toBeNull();

    // Approve.
    await fillContact(page, 'Relationship to you', { name: '  Ada Parent  ', rel: ' Mother ', phone: ' +234 803 555 0101 ' });
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: `You said yes to playing in ${t.name}` })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Withdraw my consent' })).toBeVisible();
    await expect(page.getByText('You can withdraw at any time. Your name comes down straight away, and results stay as \u201cplayer withdrawn\u201d.')).toBeVisible();
    await expect(page.getByLabel('Emergency contact name')).toHaveCount(0);
    row = await playerRow(adult.id);
    expect(row.consentStatus).toBe('given');
    expect(row.consentBy).toBe('self');
    expect(row.consentGivenAt).toBeTruthy();
    expect(row.consentGuardianKey).toBeNull();
    expect(row.consentTokenHash).toBeNull();
    expect(row.withdrawTokenHash).toBeNull();
    expect(row.emergencyName).toBe('Ada Parent');
    expect(row.emergencyRelationship).toBe('Mother');
    expect(row.emergencyPhone).toBe('+234 803 555 0101');
    expect(await eventNames(adult.id)).toEqual([]);
    expect(await clearanceOf(te, adult.id)).toBe('awaiting_age_proof');
    await proofApproved(adult);
    expect(await clearanceOf(te, adult.id)).toBe('cleared');
    // Opening the page again shows the "said yes" state, not the form.
    await page.goto(`/grassroots/my-tournaments/${adult.id}/consent`);
    await expect(page.getByRole('heading', { level: 1, name: `You said yes to playing in ${t.name}` })).toBeVisible();

    // API refusals: a second yes, someone else's registration, and malformed contacts (nothing is saved).
    const again = await selfConsent(adult.account, adult.id, { emergencyName: 'Changed', emergencyRelationship: 'Other', emergencyPhone: '+234 803 555 0000' });
    expect(again.status).toBe(403);
    expect(again.body.message).toBe(NOT_NOW);
    expect((await playerRow(adult.id)).emergencyName).toBe('Ada Parent');
    const theirs = await selfConsent(adult.account, other.id);
    expect(theirs.status).toBe(404);
    expect(theirs.body.message).toBe(NOT_FOUND);
    expect((await playerRow(other.id)).consentStatus).toBe('none');
    for (const bad of [
      { emergencyName: '', emergencyRelationship: 'Mother', emergencyPhone: '+234 803 555 0101' },
      { emergencyName: 'x'.repeat(101), emergencyRelationship: 'Mother', emergencyPhone: '+234 803 555 0101' },
      { emergencyName: 'Ada', emergencyRelationship: 'y'.repeat(61), emergencyPhone: '+234 803 555 0101' },
      { emergencyName: 'Ada', emergencyRelationship: 'Mother', emergencyPhone: 'abc' },
      { emergencyName: 'Ada', emergencyRelationship: 'Mother', emergencyPhone: '1'.repeat(31) },
      { emergencyName: 'Ada', emergencyRelationship: 'Mother' },
    ]) {
      const res = await api('POST', `/users/me/tournament-players/${other.id}/consent`, { token: other.account.token, body: bad });
      expect(res.status, JSON.stringify(bad)).toBe(400);
    }
    const none = await playerRow(other.id);
    expect(none.consentStatus).toBe('none');
    expect(none.emergencyName).toBeNull();
    // The longest values the limits allow are accepted, trimmed.
    const edge = await selfConsent(other.account, other.id, {
      emergencyName: ` ${'n'.repeat(100)} `,
      emergencyRelationship: 'r'.repeat(60),
      emergencyPhone: `+${'1'.repeat(29)}`,
    });
    expect(edge.status, JSON.stringify(edge.body)).toBe(200);
    expect((await playerRow(other.id)).emergencyName).toBe('n'.repeat(100));
  });

  test('C14: an adult withdraws by keyboard: the confirm step, Escape and Keep change nothing, the contact is deleted, both notices are made, the withdrawn state shows, and a reopened page still says so', async ({ page }) => {
    const { t, te } = await world();
    const adult = await playerOnEntry(te, { age: 25 });
    const consent = await selfConsent(adult.account, adult.id);
    expect(consent.status, JSON.stringify(consent.body)).toBe(200);
    const key = await proofSubmitted(adult);

    await webSignIn(page, adult.account);
    await page.goto(`/grassroots/my-tournaments/${adult.id}/consent`);
    await expect(page.getByRole('heading', { level: 1, name: `You said yes to playing in ${t.name}` })).toBeVisible();
    await expect(page.getByText('You can withdraw at any time. Your name comes down straight away, and results stay as \u201cplayer withdrawn\u201d.')).toBeVisible();

    // Keyboard: focus the button, Enter opens the confirm step.
    const open = page.getByRole('button', { name: 'Withdraw my consent' });
    await open.focus();
    await expect(open).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Withdraw your consent?' })).toBeVisible();
    await expect(
      page.getByText(
        `Your username comes down from this tournament${A}s pages straight away, and the emergency contact you gave is deleted. Results stay as \u201cplayer withdrawn\u201d.`,
      ),
    ).toBeVisible();
    const yes = page.getByRole('button', { name: 'Yes, withdraw my consent' });
    const keep = page.getByRole('button', { name: 'Keep' });
    await expect(yes).toBeVisible();
    await expect(keep).toBeVisible();
    // Where focus is after the step opens (the button that was pressed is gone) is recorded, not asserted: the code sets no focus here.
    const focusAfterOpen = await page.evaluate(() => document.activeElement?.tagName.toLowerCase() ?? 'none');
    test.info().annotations.push({ type: 'observation', description: `after the confirm step opens, document.activeElement is <${focusAfterOpen}>` });
    // Escape: this is an inline step, not a dialog; it does nothing and changes nothing.
    await page.keyboard.press('Escape');
    await expect(yes).toBeVisible();
    expect((await playerRow(adult.id)).consentStatus).toBe('given');
    // Keep (by keyboard): back to the first state, nothing changed.
    await keep.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Withdraw my consent' })).toBeVisible();
    await expect(yes).toHaveCount(0);
    let row = await playerRow(adult.id);
    expect(row.consentStatus).toBe('given');
    expect(row.emergencyName).toBe(EMERGENCY.emergencyName);
    expect(row.ageProofKey).toBe(key);
    expect(await noticeUsers(adult.id)).toEqual([]);

    // Withdraw for real.
    await page.getByRole('button', { name: 'Withdraw my consent' }).click();
    await yes.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: `You${A}ve withdrawn your consent` })).toBeVisible();
    await expect(page.getByText(`Your username has come down from this tournament${A}s pages. Ask your team${A}s manager if you want to play again.`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Withdraw my consent' })).toHaveCount(0);
    await expect(page.getByLabel('Emergency contact name')).toHaveCount(0);

    row = await playerRow(adult.id);
    expect(row.consentStatus).toBe('withdrawn');
    expect(row.consentWithdrawnAt).toBeTruthy();
    expect(row.consentGivenAt).toBeTruthy();
    expect(row.emergencyName).toBeNull();
    expect(row.emergencyRelationship).toBeNull();
    expect(row.emergencyPhone).toBeNull();
    expect(row.guardianPhone).toBeNull();
    expect(row.withdrawTokenHash).toBeNull();
    // The waiting proof is released too.
    expect(row.ageProofStatus).toBe('none');
    expect(row.ageProofKey).toBeNull();
    expect(await stored(key)).toBe(false);
    expect(await noticeUsers(adult.id)).toEqual([te.manager.userId, adult.account.userId].sort());
    for (const who of [te.manager, adult.account]) {
      const item = (await inbox(who)).find((i) => i.type === 'tournament_consent_withdrawn' && i.payloadRefId === adult.id);
      expect(item, `notice for ${who.userId}`).toBeTruthy();
      expect(item.data.tournamentPlayer.publicName).toBe(adult.account.username);
    }
    expect(await clearanceOf(te, adult.id)).toBe('consent_withdrawn');
    // An adult's own consent and withdrawal are not guardian events.
    expect(await eventNames(adult.id)).toEqual([]);
    // A second withdrawal is refused and makes no more notices.
    const second = await api('POST', `/users/me/tournament-players/${adult.id}/withdraw-consent`, { token: adult.account.token });
    expect(second.status).toBe(403);
    expect(second.body.message).toBe(NOT_NOW);
    expect(await noticeUsers(adult.id)).toHaveLength(2);

    // Reopening the page shows the withdrawn state (the clearance says so), with no form and no withdraw button.
    await page.goto(`/grassroots/my-tournaments/${adult.id}/consent`);
    await expect(page.getByRole('heading', { level: 1, name: `You${A}ve withdrawn your consent` })).toBeVisible();
    await expect(page.getByRole('link', { name: '← My tournaments' })).toBeVisible();
  });

  test('C15: the adult consent page for a signed-out visitor, an unknown or someone else\u2019s registration, a removed one, and while loading or when the list cannot be loaded', async ({ page, browser }) => {
    const { te } = await world();
    const a = await playerOnEntry(te, { age: 25 });
    const b = await playerOnEntry(te, { age: 27 });

    // Signed out: the sign-in prompt, a back link, no form.
    await page.goto(`/grassroots/my-tournaments/${a.id}/consent`);
    await expect(page.getByRole('heading', { name: 'Sign in to say yes' })).toBeVisible();
    await expect(page.getByText('Only you can say yes to playing. Sign in to carry on.')).toBeVisible();
    await expect(page.locator('.tn-panel').getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    await expect(page.getByRole('link', { name: '← My tournaments' })).toBeVisible();
    await expect(page.getByLabel('Emergency contact name')).toHaveCount(0);
    await page.goto(`/grassroots/my-tournaments/${randomUUID()}/consent`);
    await expect(page.getByRole('heading', { name: 'Sign in to say yes' })).toBeVisible();
    expect((await playerRow(a.id)).consentStatus).toBe('none');

    // Signed in as b: someone else's registration and an id that does not exist go back to My tournaments.
    const ctx = await browser.newContext();
    const bp = await ctx.newPage();
    await webSignIn(bp, b.account);
    await bp.goto(`/grassroots/my-tournaments/${a.id}/consent`);
    await expect(bp).toHaveURL(/\/grassroots\/my-tournaments$/);
    await expect(bp.getByRole('heading', { name: 'My tournaments' })).toBeVisible();
    await bp.goto(`/grassroots/my-tournaments/${randomUUID()}/consent`);
    await expect(bp).toHaveURL(/\/grassroots\/my-tournaments$/);
    expect((await playerRow(a.id)).consentStatus).toBe('none');

    // Loading, then an unreachable list and a server error, each with "Try again".
    const listUrl = /\/users\/me\/tournament-players$/;
    let hold = true;
    await bp.route(listUrl, async (route) => {
      if (hold) await new Promise((r) => setTimeout(r, 2500));
      await route.continue();
    });
    await bp.goto(`/grassroots/my-tournaments/${b.id}/consent`);
    await expect(bp.getByRole('status').filter({ hasText: 'Loading…' })).toBeAttached();
    await expect(bp.getByRole('heading', { level: 1, name: /^Say yes to playing in / })).toBeVisible();
    hold = false;
    await bp.unroute(listUrl);
    for (const how of ['abort', '500'] as const) {
      let failing = true;
      await bp.route(listUrl, async (route) => {
        if (!failing) return route.continue();
        return how === 'abort' ? route.abort('failed') : fulfillJson(route, 500, { message: 'no' });
      });
      await bp.goto(`/grassroots/my-tournaments/${b.id}/consent`);
      await expect(bp.locator('.grassroots-status--error')).toHaveText(`Couldn${A}t load this page. Please try again shortly.`);
      await expect(bp.getByRole('link', { name: '← My tournaments' })).toBeVisible();
      failing = false;
      await bp.getByRole('button', { name: 'Try again' }).click();
      await expect(bp.getByRole('heading', { level: 1, name: /^Say yes to playing in / })).toBeVisible();
      await bp.unroute(listUrl);
    }

    // Saving fails: the message shows, the form stays, nothing is saved; then it goes through.
    let mode: 'abort' | 'pass' = 'abort';
    await bp.route(/\/users\/me\/tournament-players\/[^/]+\/consent$/, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      return mode === 'abort' ? route.abort('failed') : route.continue();
    });
    await bp.goto(`/grassroots/my-tournaments/${b.id}/consent`);
    await fillContact(bp, 'Relationship to you', { name: 'Ada Parent', rel: 'Mother', phone: '+234 803 555 0101' });
    await bp.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(bp.locator('.tn-error')).toHaveText(UNREACHABLE);
    await expect(bp.getByLabel('Emergency contact name')).toHaveValue('Ada Parent');
    expect((await playerRow(b.id)).consentStatus).toBe('none');
    mode = 'pass';
    await bp.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(bp.getByRole('heading', { level: 1, name: /^You said yes to playing in / })).toBeVisible();
    expect((await playerRow(b.id)).consentStatus).toBe('given');

    // A removed registration is no longer in the person's list: the page sends them back, and removal released the contact.
    expect((await removePlayer(te, b.id)).status).toBe(204);
    await bp.goto(`/grassroots/my-tournaments/${b.id}/consent`);
    await expect(bp).toHaveURL(/\/grassroots\/my-tournaments$/);
    const gone = await playerRow(b.id);
    expect(gone.removedAt).toBeTruthy();
    expect(gone.emergencyName).toBeNull();
    await ctx.close();
  });

  // =========================================================================
  // Layout: 1280 and 390, every state of the three pages.
  // =========================================================================
  test('C16: the three pages at 1280px and 390px: nothing cut off, no sideways scroll, tap targets of at least 44px', async ({ page, browser }) => {
    test.setTimeout(240_000);
    const { t, te } = await world();

    // A guardian: the ask page, then the same page with the three validation errors, then the declined view.
    const m1 = await playerOnEntry(te, { age: 15 });
    const l1 = await consentEmail(m1.account.guardianEmail!);
    await openLink(page, 'view', l1.link);
    await expect(page.getByRole('heading', { level: 1, name: `Can ${handleOf(m1)} play in ${t.name}?` })).toBeVisible();
    await checkLayout(page, 'ask');
    await page.setViewportSize(SIZES[1]);
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByText(ERR_PHONE)).toBeVisible();
    await checkLayout(page, 'ask-errors');
    await page.setViewportSize(SIZES[1]);
    await page.getByRole('button', { name: 'Decline', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'You did not approve this' })).toBeVisible();
    await checkLayout(page, 'declined');
    // The used link: the dead-link page with the new-link control.
    await openLink(page, 'view', l1.link);
    await expectDeadPage(page, { resendButton: true });
    await checkLayout(page, 'dead');

    // Approved view, then the withdraw page ready, done and dead.
    const m2 = await playerOnEntry(te, { age: 16 });
    const l2 = await consentEmail(m2.account.guardianEmail!);
    await openLink(page, 'view', l2.link);
    await page.setViewportSize(SIZES[1]);
    await fillContact(page, 'Relationship to your child', { name: 'Ada Parent', rel: 'Mother', phone: '+234 803 555 0101' });
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Thank you. You approved this' })).toBeVisible();
    await checkLayout(page, 'approved');
    const w2 = await withdrawEmail(m2.account.guardianEmail!, 'guardian-tournament-consent-given');
    await openLink(page, 'wview', w2.link);
    await expect(page.getByRole('heading', { level: 1, name: 'Withdraw your approval?' })).toBeVisible();
    await checkLayout(page, 'withdraw-ready');
    await page.setViewportSize(SIZES[1]);
    await page.getByRole('button', { name: 'Withdraw approval' }).click();
    await expect(page.getByRole('heading', { name: `${handleOf(m2)} has been withdrawn` })).toBeVisible();
    await checkLayout(page, 'withdraw-done');
    await openLink(page, 'wview', w2.link);
    await expectDeadPage(page);
    await checkLayout(page, 'withdraw-dead');

    // The adult's own page: ask, errors, said yes, confirm step, withdrawn.
    const adult = await playerOnEntry(te, { age: 25 });
    const ctx = await browser.newContext({ viewport: SIZES[0] });
    const ap = await ctx.newPage();
    await webSignIn(ap, adult.account);
    await ap.goto(`/grassroots/my-tournaments/${adult.id}/consent`);
    await expect(ap.getByRole('heading', { level: 1, name: `Say yes to playing in ${t.name}` })).toBeVisible();
    await checkLayout(ap, 'adult-ask');
    await ap.setViewportSize(SIZES[1]);
    await ap.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(ap.getByText(ERR_PHONE)).toBeVisible();
    await checkLayout(ap, 'adult-errors');
    await ap.setViewportSize(SIZES[1]);
    await fillContact(ap, 'Relationship to you', { name: 'Ada Parent', rel: 'Mother', phone: '+234 803 555 0101' });
    await ap.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(ap.getByRole('heading', { level: 1, name: `You said yes to playing in ${t.name}` })).toBeVisible();
    await checkLayout(ap, 'adult-given');
    await ap.setViewportSize(SIZES[1]);
    await ap.getByRole('button', { name: 'Withdraw my consent' }).click();
    await expect(ap.getByRole('heading', { name: 'Withdraw your consent?' })).toBeVisible();
    await checkLayout(ap, 'adult-confirm');
    await ap.setViewportSize(SIZES[1]);
    await ap.getByRole('button', { name: 'Yes, withdraw my consent' }).click();
    await expect(ap.getByRole('heading', { level: 1, name: `You${A}ve withdrawn your consent` })).toBeVisible();
    await checkLayout(ap, 'adult-withdrawn');
    // The signed-out prompt on the same page.
    const out = await browser.newContext({ viewport: SIZES[1] });
    const op = await out.newPage();
    await op.goto(`/grassroots/my-tournaments/${adult.id}/consent`);
    await expect(op.getByRole('heading', { name: 'Sign in to say yes' })).toBeVisible();
    await checkLayout(op, 'adult-signed-out');
    await out.close();
    await ctx.close();
  });
});
