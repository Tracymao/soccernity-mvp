import { randomUUID } from 'crypto';
import { expect, test, type Browser, type Page, type Route } from '@playwright/test';
import { adminPage } from '../support/admin-ui';
import { adminPageAs, api, db, emailsFor, type QaAdmin } from '../support/helpers';
import { FAKE_MEDIA, URLS } from '../support/stack';
import {
  approveProof,
  createTournament,
  guardianApproves,
  logCount,
  logRow,
  playerOnEntry,
  proofPng,
  rejectProof,
  reviewer,
  staff,
  teamInTournament,
  uploadAgeProof,
  webSignIn,
  type PlayerOnEntry,
  type TeamEntry,
  type TournamentWorld,
} from '../support/q2-tournaments';

// Q2, writer D, part 3: WHO may review an age proof, and "Suspected illegal imagery". The code's rule (see the service header):
// every age-proof route needs a moderator or superadmin role (the admin role passes every gate that names superadmin) AND a
// child-safety-vetted person, read fresh from the database for each call. Not vetted = a coded 403 and the one full-page
// message; wrong role = a plain 403 and the role card. The Action log hides every age-proof row from an unvetted reader.
// The set-aside work is SuspectedIllegalMediaService.setAsideTournamentAgeProof.

const NOT_VETTED_CODE = 'child_safety_vetting_required';
const NOT_VETTED_MESSAGE = 'This action requires a child-safety-vetted admin.';
const ROLE_MESSAGE = 'You do not have permission to access this resource';
const SENTENCE_OTHER = 'We could not accept your document. Please send it again, or contact us through the Contact Us page.';
const DIALOG_TITLE = 'Set this age proof aside as suspected illegal imagery?';
const ALREADY_DECIDED_LINE = 'This age proof was already decided. Nothing was changed. Close this and reload the page to see the decision.';
const NO_LONGER_WAITING_LINE = 'This age proof is no longer waiting for review. Nothing was changed. Close this and reload the page.';
const FALLBACK_LINE = 'Couldn’t set this aside. Nothing was changed. Please try again.';
const BANNER = 'Set aside. The file is kept and the proof is marked rejected.';

async function storedIn(key: string): Promise<string[]> {
  const out: string[] = [];
  for (const bucket of [FAKE_MEDIA.bucket, FAKE_MEDIA.privateBucket]) {
    const res = await fetch(`${FAKE_MEDIA.storage}/${bucket}/${key}`, { method: 'HEAD' });
    if (res.status === 200) out.push(bucket);
  }
  return out;
}
const row = (id: string) => db().tournamentPlayer.findUnique({ where: { id } });
const records = (userId: string) => db().suspectedIllegalMedia.findMany({ where: { uploaderId: userId } });

interface Fx {
  t: TournamentWorld;
  te: TeamEntry;
  p: PlayerOnEntry;
  key: string;
}
async function submitted(age = 25, opts: { guardian?: boolean } = {}): Promise<Fx> {
  const t = await createTournament({ open: true });
  const te = await teamInTournament(t);
  const p = await playerOnEntry(te, { age });
  if (opts.guardian && p.account.guardianEmail) await guardianApproves(p);
  const up = await uploadAgeProof(p.account, p.id, proofPng());
  expect(up.status, JSON.stringify(up.body)).toBe(200);
  return { t, te, p, key: (await row(p.id)).ageProofKey };
}
async function addProof(fx: Fx, age = 22): Promise<{ p: PlayerOnEntry; key: string }> {
  const p = await playerOnEntry(fx.te, { age });
  const up = await uploadAgeProof(p.account, p.id, proofPng());
  expect(up.status, JSON.stringify(up.body)).toBe(200);
  return { p, key: (await row(p.id)).ageProofKey };
}

const BASE = '/admin/tournaments/age-proofs';
/** Every route behind the age-proof screens, as a list of calls for one proof. */
const routes = (token: string, id: string) => [
  { name: 'list', run: () => api('GET', `${BASE}`, { token }) },
  { name: 'detail', run: () => api('GET', `${BASE}/${id}`, { token }) },
  { name: 'file', run: () => api('GET', `${BASE}/${id}/file`, { token }) },
  { name: 'approve', run: () => api('POST', `${BASE}/${id}/approve`, { token }) },
  { name: 'reject', run: () => api('POST', `${BASE}/${id}/reject`, { token, body: { reason: 'other' } }) },
  { name: 'suspected-illegal', run: () => api('POST', `${BASE}/${id}/suspected-illegal`, { token, body: { reason: 'looks wrong' } }) },
];
/** Nothing about this proof moved: status, file, audit rows, records. */
async function expectUntouched(fx: Fx | { p: PlayerOnEntry; key: string }) {
  const p = fx.p;
  const r = await row(p.id);
  expect(r.ageProofStatus).toBe('submitted');
  expect(r.ageProofKey).toBe(fx.key);
  expect((await storedIn(fx.key)).length).toBeGreaterThan(0);
  for (const action of [
    'tournament.age_proof_viewed',
    'tournament.age_proof_file_viewed',
    'tournament.age_proof_approved',
    'tournament.age_proof_rejected',
    'media.suspected_illegal_set_aside',
  ]) {
    expect(await logCount(action, p.id), action).toBe(0);
  }
  expect(await logCount('user.dob_viewed', p.account.userId)).toBe(0);
  expect(await records(p.account.userId)).toEqual([]);
}

const pageApprove = (page: Page) => page.locator('.tn-set-aside .ct-form-actions').getByRole('button', { name: /^Approv/ });
const pageReject = (page: Page) => page.locator('.tn-set-aside .ct-form-actions').getByRole('button', { name: 'Reject', exact: true });
const aside = (page: Page) => page.getByRole('button', { name: 'Suspected illegal imagery' });
const image = (page: Page, username: string) => page.getByRole('img', { name: `Age proof document from ${username}` });
const dialogOf = (page: Page) => page.getByRole('dialog', { name: DIALOG_TITLE });
async function shown(page: Page, p: PlayerOnEntry) {
  await expect(image(page, p.account.username)).toBeVisible();
  await expect(pageApprove(page)).toBeEnabled();
}
async function review(browser: Browser, who: QaAdmin, id: string): Promise<Page> {
  const page = await adminPageAs(browser, who.token);
  await page.goto(`/tournaments/age-proofs/${id}`);
  return page;
}
const adminRequests = (page: Page) => {
  const seen: string[] = [];
  page.on('request', (r) => {
    if (r.url().startsWith(URLS.api) && r.url().includes('/age-proofs')) seen.push(`${r.method()} ${new URL(r.url()).pathname}`);
  });
  return seen;
};

test.describe('89-d-3 who may review, and suspected illegal imagery', () => {
  test.setTimeout(180_000);

  test('F1: not vetted: a moderator, a superadmin and an admin are each refused on every age-proof route with the coded 403, and nothing happens', async () => {
    const fx = await submitted(25);
    for (const role of ['moderator', 'superadmin', 'admin'] as const) {
      const who = await staff(role);
      for (const call of routes(who.token, fx.p.id)) {
        const res = await call.run();
        expect(res.status, `${role} ${call.name}`).toBe(403);
        expect(res.body.code, `${role} ${call.name}`).toBe(NOT_VETTED_CODE);
        expect(res.body.message).toBe(NOT_VETTED_MESSAGE);
      }
    }
    await expectUntouched(fx);
    // The per-person flag, not the role, decides: the same proof opens for a vetted person at once.
    const rev = await reviewer();
    expect((await api('GET', `${BASE}/${fx.p.id}`, { token: rev.token })).status).toBe(200);
  });

  test('F2: the wrong role: an editor and a tournament coordinator, vetted or not, get the plain role 403 (no vetting code), on every route', async () => {
    const fx = await submitted(25);
    for (const role of ['editor', 'tournament_coordinator'] as const) {
      for (const vetted of [false, true]) {
        const who = await staff(role, { vetted });
        for (const call of routes(who.token, fx.p.id)) {
          const res = await call.run();
          expect(res.status, `${role} vetted=${vetted} ${call.name}`).toBe(403);
          expect(res.body.message).toBe(ROLE_MESSAGE);
          expect(res.body.code, `${role} vetted=${vetted} ${call.name}`).toBeUndefined();
        }
      }
    }
    // No token at all.
    for (const call of routes('', fx.p.id)) {
      expect((await call.run()).status, call.name).toBe(401);
    }
    await expectUntouched(fx);
  });

  test('F3: a vetted moderator, admin and superadmin can each open and decide; each decision is logged against that person', async () => {
    const fx = await submitted(25);
    const second = await addProof(fx, 22);
    const third = await addProof(fx, 21);
    const mod = await reviewer('moderator');
    const adm = await reviewer('admin');
    const sup = await reviewer('superadmin');
    for (const who of [mod, adm, sup]) {
      expect((await api('GET', `${BASE}?tournamentId=${fx.t.id}`, { token: who.token })).status, who.role).toBe(200);
      expect((await api('GET', `${BASE}/${fx.p.id}`, { token: who.token })).status, who.role).toBe(200);
      const file = await fetch(`${URLS.api}${BASE}/${fx.p.id}/file`, { headers: { authorization: `Bearer ${who.token}` } });
      expect(file.status, who.role).toBe(200);
    }
    expect((await approveProof(adm, fx.p.id)).status).toBe(200);
    expect((await rejectProof(sup, second.p.id, 'unreadable')).status).toBe(200);
    const set = await api('POST', `${BASE}/${third.p.id}/suspected-illegal`, { token: mod.token, body: { reason: 'checked by the moderator' } });
    expect(set.status, JSON.stringify(set.body)).toBe(201);
    expect((await logRow('tournament.age_proof_approved', fx.p.id))!.adminId).toBe(adm.id);
    expect((await logRow('tournament.age_proof_rejected', second.p.id))!.adminId).toBe(sup.id);
    expect((await logRow('media.suspected_illegal_set_aside', third.p.id))!.adminId).toBe(mod.id);
    expect((await row(fx.p.id)).ageProofDecidedByAdminId).toBe(adm.id);
    expect((await row(second.p.id)).ageProofDecidedByAdminId).toBe(sup.id);
    expect((await row(third.p.id)).ageProofDecidedByAdminId).toBe(mod.id);
  });

  test('F4: not vetted, in the console: the one full-page message on the queue and on Review, no rows, no filter, no retry, no document request', async ({ browser }) => {
    const fx = await submitted(25);
    const unvettedModerator = await staff('moderator');
    const unvettedAdmin = await staff('admin');
    const pages: Array<[string, Page]> = [
      ['moderator', await adminPageAs(browser, unvettedModerator.token)],
      ['admin', await adminPageAs(browser, unvettedAdmin.token)],
      ['QA superadmin', await adminPage(browser)],
    ];
    for (const [label, page] of pages) {
      const seen = adminRequests(page);
      await page.goto(`/tournaments/age-proofs?tournament=${fx.t.id}`);
      const notice = page.getByTestId('age-proofs-not-vetted');
      await expect(notice, label).toBeVisible();
      await expect(notice.getByRole('heading', { name: 'Reviewing age proofs needs a child-safety-vetted admin.' })).toBeVisible();
      await expect(notice).toContainText(
        'This action requires a child-safety-vetted admin (Settings › Roles). The server rejected it. Nothing was changed. You don’t currently have that clearance; ask a superadmin to review your vetting status if you believe this is wrong.',
      );
      await expect(page.getByRole('heading', { name: 'Age proofs', level: 1 })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Tournaments sections' })).toBeVisible();
      await expect(page.getByLabel('Tournament', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('table')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
      await expect(page.getByText('No age proofs to review')).toHaveCount(0);
      await expect(page.getByText(fx.p.account.username)).toHaveCount(0);

      await page.goto(`/tournaments/age-proofs/${fx.p.id}`);
      await expect(page.getByTestId('age-proofs-not-vetted'), label).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Review age proof', level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: '‹ Back to age proofs' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Approve|Reject|Suspected|Try again/ })).toHaveCount(0);
      await expect(page.getByRole('img', { name: /^Age proof document from/ })).toHaveCount(0);
      await expect(page.locator('body')).not.toContainText('Quinn Player');
      expect(seen.some((s) => s.endsWith('/file')), `${label}: the document is never requested`).toBe(false);
      await page.context().close();
    }
    await expectUntouched(fx);
  });

  test('F5: the wrong role, in the console: an editor gets the role card and sends no request; a coordinator gets the no-access page', async ({ browser }) => {
    const fx = await submitted(25);
    const editor = await staff('editor', { vetted: true });
    const coordinator = await staff('tournament_coordinator');
    const mod = await reviewer('moderator');

    const e = await adminPageAs(browser, editor.token);
    const eSeen = adminRequests(e);
    for (const path of ['/tournaments/age-proofs', `/tournaments/age-proofs/${fx.p.id}`]) {
      await e.goto(path);
      await expect(e.getByRole('heading', { name: 'Age proofs', level: 2 })).toBeVisible();
      await expect(e.getByText('You aren’t allowed to review age proofs. Only moderators and superadmins can.')).toBeVisible();
      await expect(e.getByRole('table')).toHaveCount(0);
      await expect(e.getByRole('button', { name: /Approve|Reject|Suspected/ })).toHaveCount(0);
      await expect(e.getByTestId('age-proofs-not-vetted')).toHaveCount(0);
    }
    expect(eSeen, 'an editor sends no age-proof request').toEqual([]);
    // The Tournaments list has no "Age proofs" tab for an editor, and has one for a reviewer.
    await e.goto('/tournaments');
    await expect(e.getByRole('heading', { name: 'Tournaments', level: 1, exact: true })).toBeVisible();
    await expect(e.getByRole('navigation', { name: 'Tournaments sections' })).toHaveCount(0);
    await e.context().close();

    const c = await adminPageAs(browser, coordinator.token);
    const cSeen = adminRequests(c);
    for (const path of ['/tournaments/age-proofs', `/tournaments/age-proofs/${fx.p.id}`]) {
      await c.goto(path);
      const none = c.getByTestId('no-access');
      await expect(none).toBeVisible();
      await expect(none.getByRole('heading', { name: 'You don’t have access to this page' })).toBeVisible();
      await expect(c.getByText('Your role can’t open it. If you think that’s wrong, ask a super admin to check your role.')).toBeVisible();
      await expect(c.getByRole('link', { name: 'Go to Tournaments' })).toHaveAttribute('href', '/tournaments');
      await expect(c.getByRole('table')).toHaveCount(0);
    }
    expect(cSeen, 'a coordinator sends no age-proof request').toEqual([]);
    await c.context().close();

    const m = await adminPageAs(browser, mod.token);
    await m.goto('/tournaments');
    const nav = m.getByRole('navigation', { name: 'Tournaments sections' });
    await expect(nav.getByRole('link', { name: 'Age proofs' })).toHaveAttribute('href', '/tournaments/age-proofs');
    await nav.getByRole('link', { name: 'Age proofs' }).click();
    await expect(m).toHaveURL(/\/tournaments\/age-proofs$/);
    await m.context().close();
    await expectUntouched(fx);
  });

  test('F6: set aside, in the console: the dialog (words, limits, keyboard), then the record, the file kept, the player told only the generic rejection', async ({ browser }) => {
    const rev = await reviewer('moderator');
    const fx = await submitted(15, { guardian: true });
    const { p } = fx;
    const guardianMailBefore = emailsFor(p.account.guardianEmail!).length;
    const page = await adminPageAs(browser, rev.token);
    await page.addInitScript(() => {
      const w = window as unknown as { __made: string[]; __revoked: string[] };
      w.__made = [];
      w.__revoked = [];
      const make = URL.createObjectURL.bind(URL);
      const revoke = URL.revokeObjectURL.bind(URL);
      URL.createObjectURL = (b: Blob | MediaSource) => {
        const u = make(b);
        w.__made.push(u);
        return u;
      };
      URL.revokeObjectURL = (u: string) => {
        w.__revoked.push(u);
        revoke(u);
      };
    });
    const posted: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/suspected-illegal')) posted.push(r.url());
    });
    await page.goto(`/tournaments/age-proofs/${p.id}`);
    await shown(page, p);

    // Open: focus moves into the reason field; the dialog says what will happen and what the reason is for.
    await aside(page).click();
    const dialog = dialogOf(page);
    await expect(dialog).toBeVisible();
    const reason = dialog.getByLabel('Reason (required)');
    await expect(reason).toBeFocused();
    await expect(dialog.getByText('This is what will happen when you confirm:')).toBeVisible();
    await expect(dialog.locator('li')).toHaveText([
      'The file leaves normal review and the proof is marked rejected. The player and guardian see the standard rejection message.',
      'The file is kept safely. Only child-safety-vetted staff can open it.',
      'Nothing is reported to anyone. A report to a receiving body is made outside Soccernity, and you record it afterwards.',
    ]);
    await expect(dialog.getByText('1 to 500 characters. The reason is saved with the record and is never shown to the player or guardian.')).toBeVisible();
    await expect(dialog.getByText('0 / 500', { exact: true })).toBeVisible();
    await expect(reason).toHaveAttribute('maxlength', '500');
    await expect(reason).toHaveAttribute('placeholder', 'Say why this is being set aside.');

    // The reason is required: empty and blank-only are refused on the spot, nothing is sent.
    await dialog.getByRole('button', { name: 'Confirm' }).click();
    await expect(dialog.getByText('Enter a reason to continue.')).toBeVisible();
    await reason.fill('     ');
    await dialog.getByRole('button', { name: 'Confirm' }).click();
    await expect(dialog.getByText('Enter a reason to continue.')).toBeVisible();
    expect(posted).toEqual([]);
    // The limit: typing stops at 500.
    await reason.fill('');
    await reason.pressSequentially('y'.repeat(505));
    await expect(reason).toHaveValue('y'.repeat(500));
    await expect(dialog.getByText('500 / 500', { exact: true })).toBeVisible();
    await reason.fill('');

    // Tab stays inside: field, Cancel, Confirm, the close mark, and round again; Shift+Tab goes back the other way.
    await reason.focus();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(reason).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name: 'Confirm' })).toBeFocused();

    // Escape, Cancel and the close mark each change nothing and give focus back to the page's button.
    await reason.fill('typed but never sent');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(aside(page)).toBeFocused();
    await aside(page).click();
    await expect(reason).toHaveValue('');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(aside(page)).toBeFocused();
    await aside(page).click();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(aside(page)).toBeFocused();
    expect(posted, 'nothing sent by Escape, Cancel or the close mark').toEqual([]);
    const idle = await row(p.id);
    expect(idle.ageProofStatus).toBe('submitted');
    expect(idle.ageProofKey).toBe(fx.key);
    expect(await records(p.account.userId)).toEqual([]);
    expect(await logCount('media.suspected_illegal_set_aside', p.id)).toBe(0);

    // Confirm with a reason.
    const why = 'The picture is not a document and shows something that must be looked at by the safeguarding lead.';
    await aside(page).click();
    await reason.fill(why);
    await expect(dialog.getByText(`${why.length} / 500`, { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Confirm' }).click();
    await expect(dialog).toHaveCount(0);
    expect(posted.length).toBe(1);

    // The page: a banner with the link to the record, no decision buttons, no document.
    const banner = page.getByRole('status').filter({ hasText: BANNER });
    await expect(banner).toBeVisible();
    await expect(page.getByText('The document is no longer available.')).toBeVisible();
    await expect(pageApprove(page)).toHaveCount(0);
    await expect(pageReject(page)).toHaveCount(0);
    await expect(aside(page)).toHaveCount(0);
    await expect(image(page, p.account.username)).toHaveCount(0);
    const made = await page.evaluate(() => {
      const w = window as unknown as { __made: string[]; __revoked: string[] };
      return { __made: w.__made, __revoked: w.__revoked };
    });
    for (const u of made.__made) expect(made.__revoked, 'the page let go of its copy of the document').toContain(u);

    // The data: the proof, the record, the audit row, the notice, the kept file.
    const after = await row(p.id);
    expect(after.ageProofStatus).toBe('rejected');
    expect(after.ageProofRejectReason).toBe('other');
    expect(after.ageProofDecidedByAdminId).toBe(rev.id);
    expect(after.ageProofKey, 'the registration no longer points at the file').toBeNull();
    const recs = await records(p.account.userId);
    expect(recs.length).toBe(1);
    const rec = recs[0];
    expect(rec.kind).toBe('tournament_age_proof');
    expect(rec.status).toBe('set_aside');
    expect(rec.postId).toBeNull();
    expect(rec.reportId).toBeNull();
    expect(rec.objectKey).toBe(fx.key);
    const fileId = fx.key.split('/')[2].replace(/\.[a-z]+$/, '');
    expect(rec.mediaId).toBe(`${p.id}:${fileId}`);
    expect(rec.reason).toBe(why);
    expect(rec.uploaderIsMinor).toBe(true);
    expect(rec.setAsideByAdminId).toBe(rev.id);
    expect(new Date(rec.preserveUntil).getTime()).toBeGreaterThan(Date.now());
    expect((await storedIn(fx.key)).length, 'the file is kept').toBeGreaterThan(0);
    const audit = await logRow('media.suspected_illegal_set_aside', p.id);
    expect(audit).not.toBeNull();
    expect(audit!.targetType).toBe('tournament_player');
    expect(audit!.adminId).toBe(rev.id);
    expect(audit!.notes).toBe(`record=${rec.id}; kind=tournament_age_proof`);
    expect(audit!.notes).not.toContain('safeguarding');
    expect(await logCount('media.suspected_illegal_set_aside', p.id)).toBe(1);
    expect(await logCount('tournament.age_proof_rejected', p.id), 'the set-aside is its own row, not a second rejection').toBe(0);

    // The link opens the record.
    await expect(banner.getByRole('link', { name: 'Open the record' })).toHaveAttribute('href', `/moderation/suspected-illegal/${rec.id}`);
    await banner.getByRole('link', { name: 'Open the record' }).click();
    await expect(page).toHaveURL(new RegExp(`/moderation/suspected-illegal/${rec.id}$`));
    await expect(page.getByText('Tournament age proof', { exact: true }).first()).toBeVisible();
    await page.context().close();

    // What the player (and the guardian) are told: the generic rejection and nothing else; the reason never leaves the staff.
    const notices = await db().notification.findMany({ where: { userId: p.account.userId, type: 'tournament_age_proof_rejected' } });
    expect(notices.map((n: any) => n.payloadRefId)).toEqual([`${p.id}:other`]);
    const everything = await db().notification.findMany({ where: { userId: p.account.userId } });
    expect(JSON.stringify(everything)).not.toContain('safeguarding');
    const mine = await api('GET', '/users/me/tournament-players', { token: p.account.token });
    expect(mine.status).toBe(200);
    const item = (mine.body.items as any[]).find((i) => i.id === p.id);
    expect(item.ageProofStatus).toBe('rejected');
    expect(item.ageProofRejectReason).toBe('other');
    expect(item.ageProofRejectSentence).toBe(SENTENCE_OTHER);
    expect(JSON.stringify(mine.body)).not.toContain('safeguarding');
    expect(emailsFor(p.account.guardianEmail!).length, 'the guardian is sent nothing').toBe(guardianMailBefore);
    const user = await db().user.findUnique({ where: { id: p.account.userId } });
    expect(user.accountStatus).toBe('active');
    const inbox = await api('GET', '/notifications', { token: p.account.token });
    expect(inbox.status).toBe(200);
    expect(JSON.stringify(inbox.body)).toContain(SENTENCE_OTHER);

    // The player sees the same on the web.
    const ctx = await browser.newContext({ baseURL: URLS.web });
    const web = await ctx.newPage();
    await webSignIn(web, p.account);
    await web.goto(`/grassroots/my-tournaments/${p.id}/age-proof`);
    const box = web.getByRole('alert').filter({ hasText: 'We couldn’t accept your document' });
    await expect(box.locator('.tn-error')).toHaveText(SENTENCE_OTHER);
    await expect(web.locator('body')).not.toContainText('safeguarding');
    await ctx.close();

    // The decided proof is gone from the queue and from the review routes, and cannot be set aside twice.
    expect((await api('GET', `${BASE}/${p.id}`, { token: rev.token })).status).toBe(404);
    expect((await api('GET', `${BASE}/${p.id}/file`, { token: rev.token })).status).toBe(404);
    const again = await api('POST', `${BASE}/${p.id}/suspected-illegal`, { token: rev.token, body: { reason: 'again' } });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('age_proof_already_decided');
    expect((await approveProof(rev, p.id)).status).toBe(404);
    expect(await records(p.account.userId)).toHaveLength(1);

    // The evidence is kept even if the player sends a new photo: it is the record's file now.
    expect((await uploadAgeProof(p.account, p.id, proofPng(70))).status).toBe(200);
    expect((await storedIn(fx.key)).length, 'the kept file survives a new upload').toBeGreaterThan(0);
  });

  test('F7: the set-aside dialog: someone decided first, no longer waiting, vetting taken away, a server failure; each says so and changes nothing it should not', async ({ browser }) => {
    const rev = await reviewer('moderator');
    const other = await reviewer('superadmin');
    const typeReason = async (page: Page, text = 'a reason that is long enough') => {
      await aside(page).click();
      await dialogOf(page).getByLabel('Reason (required)').fill(text);
    };

    // (a) someone decided first: 409. Confirm switches off, the line says so, Cancel closes.
    const a = await submitted(25);
    const pa = await review(browser, rev, a.p.id);
    await shown(pa, a.p);
    await typeReason(pa);
    expect((await rejectProof(other, a.p.id, 'unreadable')).status).toBe(200);
    await dialogOf(pa).getByRole('button', { name: 'Confirm' }).click();
    await expect(dialogOf(pa).getByRole('alert').filter({ hasText: ALREADY_DECIDED_LINE })).toBeVisible();
    await expect(dialogOf(pa).getByRole('button', { name: 'Confirm' })).toBeDisabled();
    await dialogOf(pa).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialogOf(pa)).toHaveCount(0);
    const rowA = await row(a.p.id);
    expect(rowA.ageProofStatus).toBe('rejected');
    expect(rowA.ageProofRejectReason).toBe('unreadable');
    expect(rowA.ageProofDecidedByAdminId).toBe(other.id);
    expect(await records(a.p.account.userId)).toEqual([]);
    expect(await logCount('media.suspected_illegal_set_aside', a.p.id)).toBe(0);
    await pa.context().close();

    // (b) the registration is gone (404): its own line, Confirm off.
    const b = await submitted(25);
    const pb = await review(browser, rev, b.p.id);
    await shown(pb, b.p);
    await typeReason(pb);
    await db().tournamentPlayer.update({ where: { id: b.p.id }, data: { removedAt: new Date() } });
    await dialogOf(pb).getByRole('button', { name: 'Confirm' }).click();
    await expect(dialogOf(pb).getByRole('alert').filter({ hasText: NO_LONGER_WAITING_LINE })).toBeVisible();
    await expect(dialogOf(pb).getByRole('button', { name: 'Confirm' })).toBeDisabled();
    expect(await records(b.p.account.userId)).toEqual([]);
    expect((await row(b.p.id)).ageProofStatus).toBe('submitted');
    await pb.context().close();

    // (c) vetting taken away while the dialog is open: the dialog closes and the full-page message shows.
    const c = await submitted(25);
    const vetted = await reviewer('moderator');
    const pc = await review(browser, vetted, c.p.id);
    await shown(pc, c.p);
    await typeReason(pc);
    await db().adminUser.update({ where: { id: vetted.id }, data: { childSafetyVetted: false } });
    await dialogOf(pc).getByRole('button', { name: 'Confirm' }).click();
    await expect(dialogOf(pc)).toHaveCount(0);
    await expect(pc.getByTestId('age-proofs-not-vetted')).toBeVisible();
    await expect(pc.getByRole('button', { name: /Approve|Reject|Suspected/ })).toHaveCount(0);
    expect(await records(c.p.account.userId)).toEqual([]);
    expect((await row(c.p.id)).ageProofStatus).toBe('submitted');
    await pc.context().close();

    // (d) a server failure: the fallback line, the typed reason kept, Confirm still on; the retry then works.
    const d = await submitted(25);
    const pd = await review(browser, rev, d.p.id);
    await shown(pd, d.p);
    let fail = true;
    await pd.route(/\/suspected-illegal$/, async (route: Route) => {
      if (route.request().method() !== 'POST') return route.continue();
      if (fail) {
        return route.fulfill({
          status: 500,
          headers: { 'access-control-allow-origin': URLS.admin, 'content-type': 'application/json' },
          body: JSON.stringify({ message: 'Internal server error' }),
        });
      }
      return route.continue();
    });
    await typeReason(pd, 'kept after the failure');
    await dialogOf(pd).getByRole('button', { name: 'Confirm' }).click();
    await expect(dialogOf(pd).getByRole('alert').filter({ hasText: FALLBACK_LINE })).toBeVisible();
    await expect(dialogOf(pd).getByLabel('Reason (required)')).toHaveValue('kept after the failure');
    await expect(dialogOf(pd).getByRole('button', { name: 'Confirm' })).toBeEnabled();
    expect((await row(d.p.id)).ageProofStatus).toBe('submitted');
    expect(await records(d.p.account.userId)).toEqual([]);
    fail = false;
    await dialogOf(pd).getByRole('button', { name: 'Confirm' }).click();
    await expect(pd.getByRole('status').filter({ hasText: BANNER })).toBeVisible();
    expect((await records(d.p.account.userId)).length).toBe(1);
    await pd.context().close();
  });

  test('F8: set aside, the route: needs a reason of 1 to 500 characters, only from "waiting", one record per file; the reason never reaches an audit note', async () => {
    const fx = await submitted(25);
    const two = await addProof(fx, 22);
    const three = await addProof(fx, 21);
    const rev = await reviewer('superadmin');
    const call = (id: string, body: unknown, token = rev.token) => api('POST', `${BASE}/${id}/suspected-illegal`, { token, body });

    for (const bad of [{}, { reason: '' }, { reason: '    ' }, { reason: 'z'.repeat(501) }, { reason: 7 }]) {
      const res = await call(fx.p.id, bad);
      expect(res.status, JSON.stringify(bad).slice(0, 40)).toBe(400);
    }
    await expectUntouched(fx);

    // The longest allowed reason, and a one-character reason, both work.
    const long = 'L'.repeat(500);
    const ok = await call(fx.p.id, { reason: long });
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    const one = await call(two.p.id, { reason: 'x' });
    expect(one.status, JSON.stringify(one.body)).toBe(201);
    const rec = (await records(fx.p.account.userId))[0];
    expect(rec.reason).toBe(long);
    expect(rec.kind).toBe('tournament_age_proof');
    expect(rec.uploaderIsMinor).toBe(false);
    expect(rec.setAsideByAdminId).toBe(rev.id);
    expect((await logRow('media.suspected_illegal_set_aside', fx.p.id))!.notes).toBe(`record=${rec.id}; kind=tournament_age_proof`);
    const recTwo = (await records(two.p.account.userId))[0];
    expect((await logRow('media.suspected_illegal_set_aside', two.p.id))!.notes).toBe(`record=${recTwo.id}; kind=tournament_age_proof`);
    expect(recTwo.reason).toBe('x');
    for (const who of [fx, two]) {
      const r = await row(who.p.id);
      expect(r.ageProofStatus).toBe('rejected');
      expect(r.ageProofRejectReason).toBe('other');
      expect(r.ageProofKey).toBeNull();
      expect((await storedIn(who.key)).length).toBeGreaterThan(0);
    }

    // Not waiting any more: 409 with the code; an unknown registration: 404 with the code.
    const second = await call(fx.p.id, { reason: 'again' });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('age_proof_already_decided');
    expect(second.body.message).toBe('This age proof is no longer waiting for a decision.');
    expect((await approveProof(rev, two.p.id)).status).toBe(404);
    expect((await rejectProof(rev, two.p.id)).status).toBe(404);
    const unknown = await call(randomUUID(), { reason: 'who' });
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('age_proof_not_found');

    // A proof that was approved cannot be set aside afterwards (its file is already deleted).
    expect((await approveProof(rev, three.p.id)).status).toBe(200);
    const late = await call(three.p.id, { reason: 'too late' });
    expect(late.status).toBe(409);
    expect(late.body.code).toBe('age_proof_already_decided');
    expect(await records(three.p.account.userId)).toEqual([]);
    expect((await row(three.p.id)).ageProofStatus).toBe('approved');
  });

  test('F9: the Action log: every age-proof row is hidden from a reader who is not vetted and shown to one who is; the console offers the kinds only to the vetted', async ({ browser }) => {
    const rev = await reviewer('moderator');
    const fx = await submitted(25);
    const second = await addProof(fx, 22);
    // Open (writes the viewed rows), approve one, reject one, set one aside: every action the age-proof screens write.
    expect((await api('GET', `${BASE}/${fx.p.id}`, { token: rev.token })).status).toBe(200);
    expect((await fetch(`${URLS.api}${BASE}/${fx.p.id}/file`, { headers: { authorization: `Bearer ${rev.token}` } })).status).toBe(200);
    expect((await approveProof(rev, fx.p.id)).status).toBe(200);
    expect((await rejectProof(rev, second.p.id, 'name_mismatch', 'a staff note')).status).toBe(200);
    const third = await addProof(fx, 21);
    expect((await api('POST', `${BASE}/${third.p.id}/suspected-illegal`, { token: rev.token, body: { reason: 'checked' } })).status).toBe(201);

    const vettedReader = await staff('superadmin', { vetted: true });
    const unvettedReader = await staff('superadmin');
    const wanted: Array<[string, string]> = [
      ['tournament.age_proof_viewed', fx.p.id],
      ['tournament.age_proof_file_viewed', fx.p.id],
      ['user.dob_viewed', fx.p.account.userId],
      ['tournament.age_proof_approved', fx.p.id],
      ['tournament.age_proof_rejected', second.p.id],
      ['media.suspected_illegal_set_aside', third.p.id],
    ];
    for (const [action, target] of wanted) {
      const asVetted = await api('GET', `/admin/action-log?action=${action}&limit=50`, { token: vettedReader.token });
      expect(asVetted.status, action).toBe(200);
      expect((asVetted.body.items as any[]).some((i) => i.targetId === target), `${action}: a vetted reader sees it`).toBe(true);
      const asUnvetted = await api('GET', `/admin/action-log?action=${action}&limit=50`, { token: unvettedReader.token });
      expect(asUnvetted.status, action).toBe(200);
      expect(asUnvetted.body.items, `${action}: an unvetted reader sees no row of this kind at all`).toEqual([]);
    }
    // The rows carry no note text beyond the code's own.
    const rejected = await api('GET', '/admin/action-log?action=tournament.age_proof_rejected&limit=50', { token: vettedReader.token });
    const mine = (rejected.body.items as any[]).find((i) => i.targetId === second.p.id);
    expect(mine.notes).toBe('reason=name_mismatch; note=a staff note');
    expect(mine.actor.displayName).toBe(rev.fullName);
    expect(mine.targetType).toBe('tournament_player');
    // The unfiltered log for the unvetted superadmin never holds one of these rows either.
    const everything = await api('GET', '/admin/action-log?limit=50', { token: unvettedReader.token });
    const ids = new Set(wanted.map(([, t]) => t));
    expect((everything.body.items as any[]).filter((i) => /age_proof|suspected_illegal|dob_viewed/.test(i.action) && ids.has(i.targetId))).toEqual([]);

    // In the console: the vetted superadmin is offered the kinds and sees the rows; the unvetted one is not offered them.
    const vp = await adminPageAs(browser, vettedReader.token);
    await vp.goto('/activity');
    await expect(vp.getByRole('heading', { name: 'Audit log', level: 1 })).toBeVisible();
    const kind = vp.getByLabel('Action kind');
    for (const value of ['tournament.age_proof_viewed', 'tournament.age_proof_file_viewed', 'tournament.age_proof_approved', 'tournament.age_proof_rejected', 'user.dob_viewed', 'media.suspected_illegal_set_aside']) {
      await expect(kind.locator(`option[value="${value}"]`), value).toHaveCount(1);
    }
    await kind.selectOption('tournament.age_proof_approved');
    await vp.getByRole('button', { name: 'Apply filter' }).click();
    const table = vp.getByRole('table', { name: 'Audit log' });
    await expect(table.getByText('Tournament age proof approved').first()).toBeVisible();
    await expect(table.getByText(rev.fullName).first()).toBeVisible();
    await vp.context().close();

    const up = await adminPageAs(browser, unvettedReader.token);
    await up.goto('/activity');
    await expect(up.getByRole('heading', { name: 'Audit log', level: 1 })).toBeVisible();
    const ukind = up.getByLabel('Action kind');
    await expect(ukind.locator('option', { hasText: 'Tournament match created' })).toHaveCount(1);
    for (const value of ['tournament.age_proof_viewed', 'tournament.age_proof_file_viewed', 'tournament.age_proof_approved', 'tournament.age_proof_rejected', 'user.dob_viewed', 'media.suspected_illegal_set_aside']) {
      await expect(ukind.locator(`option[value="${value}"]`), value).toHaveCount(0);
    }
    await expect(up.getByText('Tournament age proof approved')).toHaveCount(0);
    await up.context().close();

    // The reviewer's own "My activity" shows their own decisions (they are vetted).
    const mp = await adminPageAs(browser, rev.token);
    await mp.goto('/activity');
    await expect(mp.getByRole('heading', { name: 'My activity', level: 1 })).toBeVisible();
    await mp.getByLabel('Action kind').selectOption('tournament.age_proof_rejected');
    await mp.getByRole('button', { name: 'Apply filter' }).click();
    await expect(mp.getByRole('table', { name: 'My activity' }).getByText('Tournament age proof rejected').first()).toBeVisible();
    await mp.context().close();
  });
});
