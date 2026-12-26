import { randomUUID } from 'crypto';
import { expect, test, type Page, type Route } from '@playwright/test';
import { api, adminPageAs, db, dobForAge, type QaAdmin } from '../support/helpers';
import { FAKE_MEDIA, URLS } from '../support/stack';
import {
  approveProof,
  clearanceOf,
  createTournament,
  expectNoSidewaysScroll,
  guardianApproves,
  logCount,
  logRow,
  playerOnEntry,
  proofPng,
  rejectProof,
  reviewer,
  smallestTapHeight,
  teamInTournament,
  uploadAgeProof,
  type PlayerOnEntry,
  type TeamEntry,
  type TournamentWorld,
} from '../support/q2-tournaments';

// Q2, writer D, part 2: the REVIEWER side of the age proof, in the admin console. /tournaments/age-proofs (the queue) and
// /tournaments/age-proofs/:playerId (Review): states, the document viewer, Approve with its confirmation, Reject with a
// reason, what the player sees afterwards, the audit rows, a legacy PDF, someone else deciding first.
// Founder decision (Decision Log #825): Approve stays off until the image has DISPLAYED; Reject and "Suspected illegal imagery"
// are never gated on it. The tests are written to that.

const LEGACY_PDF_MESSAGE = 'This is a PDF, which we no longer accept, so it can’t be approved. Reject it and ask for a photo.';
const NOT_SHOWN = 'We couldn’t show this document, so it can’t be approved. Try again, or reject it.';
const CONFIRM_LABEL = 'I have looked at the document. The name and date of birth on it match this player.';
const NOT_FOUND = 'Age proof not found';
const SENTENCE_NAME = 'The name on your document does not match your account. Please send a document that does.';
const SENTENCE_UNREADABLE = 'We could not read your document. Please send a clearer photo or scan.';

const longDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};
async function storedIn(key: string): Promise<string[]> {
  const out: string[] = [];
  for (const bucket of [FAKE_MEDIA.bucket, FAKE_MEDIA.privateBucket]) {
    const res = await fetch(`${FAKE_MEDIA.storage}/${bucket}/${key}`, { method: 'HEAD' });
    if (res.status === 200) out.push(bucket);
  }
  return out;
}
async function row(id: string) {
  return db().tournamentPlayer.findUnique({ where: { id } });
}
const cors = { 'access-control-allow-origin': URLS.admin, vary: 'Origin' };
const LIST = /\/admin\/tournaments\/age-proofs(\?.*)?$/;
const DETAIL = /\/admin\/tournaments\/age-proofs\/[0-9a-f-]{36}$/;
const FILE = /\/admin\/tournaments\/age-proofs\/[0-9a-f-]{36}\/file$/;

interface Fx {
  t: TournamentWorld;
  te: TeamEntry;
  p: PlayerOnEntry;
  key: string;
}
/** A fresh open tournament, an approved team and one player whose photo is waiting for review. */
async function submitted(age = 25, opts: { guardian?: boolean } = {}): Promise<Fx> {
  const t = await createTournament({ open: true });
  const te = await teamInTournament(t);
  const p = await playerOnEntry(te, { age });
  if (opts.guardian && p.account.guardianEmail) await guardianApproves(p);
  const up = await uploadAgeProof(p.account, p.id, proofPng());
  expect(up.status, JSON.stringify(up.body)).toBe(200);
  return { t, te, p, key: (await row(p.id)).ageProofKey };
}
async function addProof(fx: Fx, age = 22): Promise<PlayerOnEntry> {
  const p = await playerOnEntry(fx.te, { age });
  const up = await uploadAgeProof(p.account, p.id, proofPng());
  expect(up.status, JSON.stringify(up.body)).toBe(200);
  return p;
}
async function openReview(browser: import('@playwright/test').Browser, rev: QaAdmin, playerId: string): Promise<Page> {
  const page = await adminPageAs(browser, rev.token);
  await page.goto(`/tournaments/age-proofs/${playerId}`);
  return page;
}
const pageApprove = (page: Page) => page.locator('.tn-set-aside .ct-form-actions').getByRole('button', { name: /^Approv/ });
const pageReject = (page: Page) => page.locator('.tn-set-aside .ct-form-actions').getByRole('button', { name: 'Reject', exact: true });
const aside = (page: Page) => page.getByRole('button', { name: 'Suspected illegal imagery' });
const image = (page: Page, username: string) => page.getByRole('img', { name: `Age proof document from ${username}` });
/** The review page with the document on screen and every control ready. */
async function shown(page: Page, p: PlayerOnEntry) {
  await expect(image(page, p.account.username)).toBeVisible();
  await expect(pageApprove(page)).toBeEnabled();
}

test.describe('89-d-2 the reviewer: the queue and the review page', () => {
  test.setTimeout(180_000);

  test('E1: queue: loading, rows oldest first with only the allowed columns, tabs, Review link, nothing private', async ({ browser }) => {
    const rev = await reviewer();
    const fx = await submitted(25);
    const second = await addProof(fx, 22);
    const page = await adminPageAs(browser, rev.token);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await page.route(LIST, async (route: Route) => {
      if (route.request().method() !== 'GET') return route.continue();
      await gate;
      await route.continue();
    });
    await page.goto(`/tournaments/age-proofs?tournament=${fx.t.id}`);
    await expect(page.getByText('Loading age proofs…')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Age proofs', level: 1 })).toBeVisible();
    release();

    await expect(page.getByText('Oldest first')).toBeVisible();
    const nav = page.getByRole('navigation', { name: 'Tournaments sections' });
    await expect(nav.getByRole('link', { name: 'Tournaments' })).toHaveAttribute('href', '/tournaments');
    await expect(nav.getByRole('link', { name: 'Age proofs' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByText('2 waiting', { exact: true })).toBeVisible();
    const table = page.getByRole('table', { name: 'Age proofs waiting for review' });
    for (const h of ['Username', 'Tournament', 'Team', 'Submitted']) await expect(table.getByRole('columnheader', { name: h })).toBeVisible();
    const rows = table.locator('[role="row"]');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1)).toContainText(fx.p.account.username);
    await expect(rows.nth(1)).toContainText(fx.t.name);
    await expect(rows.nth(1)).toContainText(fx.te.team.name);
    await expect(rows.nth(1)).toContainText(/\d{1,2} \w{3} \d{4}, \d{2}:\d{2}/);
    await expect(rows.nth(2)).toContainText(second.account.username);
    // No date of birth, no age, no real name, no file name or storage key anywhere on the queue.
    const body = page.locator('body');
    await expect(body).not.toContainText(longDay(dobForAge(25).iso));
    await expect(body).not.toContainText(longDay(dobForAge(22).iso));
    await expect(body).not.toContainText('Quinn Player');
    await expect(body).not.toContainText('tournament-age-proof');
    await expect(body).not.toContainText('proof.png');

    // The Review link opens that player.
    const link = page.getByRole('link', { name: `Review the age proof from ${fx.p.account.username}` });
    await expect(link).toHaveAttribute('href', `/tournaments/age-proofs/${fx.p.id}`);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/tournaments/age-proofs/${fx.p.id}$`));
    await expect(page.getByRole('heading', { name: 'Review age proof', level: 1 })).toBeVisible();
    await page.context().close();

    // The same queue through the API: the allowed fields only.
    const res = await api('GET', `/admin/tournaments/age-proofs?tournamentId=${fx.t.id}`, { token: rev.token });
    expect(res.status).toBe(200);
    expect((res.body.items as any[]).map((i) => i.playerId)).toEqual([fx.p.id, second.id]);
    expect(Object.keys(res.body.items[0]).sort()).toEqual(
      ['decidedAt', 'playerId', 'publicName', 'rejectReason', 'removed', 'status', 'submittedAt', 'teamName', 'tournamentId', 'tournamentName', 'username'].sort(),
    );
    expect(res.body.items[0]).toMatchObject({ status: 'submitted', decidedAt: null, rejectReason: null, removed: false, username: fx.p.account.username });
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('dateOfBirth');
    expect(text).not.toContain('Quinn Player');
    expect(text).not.toContain('tournament-age-proof');
  });

  test('E2: queue: empty, error with Try again, tournament filter, paging (Load more)', async ({ browser }) => {
    const rev = await reviewer();
    const a = await submitted(25);
    const a2 = await addProof(a, 22);
    const b = await submitted(25);
    const empty = await createTournament({ open: true });
    const page = await adminPageAs(browser, rev.token);

    // Empty: a tournament with nothing waiting.
    await page.goto(`/tournaments/age-proofs?tournament=${empty.id}`);
    await expect(page.getByText('0 waiting', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No age proofs to review' })).toBeVisible();
    await expect(page.getByText('When a player uploads a document, it appears here.')).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);

    // Error, then Try again.
    let failing = true; // every GET fails until told otherwise: the dev server asks twice on first render
    await page.route(LIST, async (route: Route) => {
      if (route.request().method() === 'GET' && failing) {
        await route.abort('failed');
        return;
      }
      await route.continue();
    });
    await page.goto(`/tournaments/age-proofs?tournament=${a.t.id}`);
    await expect(page.getByRole('alert').filter({ hasText: 'We couldn’t load the age proofs.' })).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(page.getByText('No age proofs to review')).toHaveCount(0);
    failing = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('2 waiting', { exact: true })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'We couldn’t load the age proofs.' })).toHaveCount(0);
    await page.unroute(LIST);

    // The tournament filter: the dropdown lists tournaments, choosing one narrows the queue and puts it in the address.
    await page.goto('/tournaments/age-proofs');
    const select = page.getByRole('combobox', { name: 'Tournament', exact: true });
    await expect(select.locator('option').first()).toHaveText('All tournaments');
    await expect(select.locator('option', { hasText: b.t.name })).toHaveCount(1);
    const asked: string[] = [];
    page.on('request', (r) => {
      if (LIST.test(r.url()) && r.method() === 'GET') asked.push(new URL(r.url()).searchParams.get('tournamentId') ?? '');
    });
    await select.selectOption({ label: b.t.name });
    await expect(page).toHaveURL(new RegExp(`tournament=${b.t.id}`));
    await expect(page.getByText('1 waiting', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: `Review the age proof from ${b.p.account.username}` })).toBeVisible();
    await expect(page.getByRole('link', { name: `Review the age proof from ${a.p.account.username}` })).toHaveCount(0);
    expect(asked).toContain(b.t.id);
    await select.selectOption({ label: 'All tournaments' });
    await expect(page).not.toHaveURL(/tournament=/);
    // Polled: the address changes a moment before the list request is sent.
    await expect.poll(() => asked).toContain('');

    // Paging: ask the real API for one row at a time; the page says "so far" and Load more fetches the rest.
    await page.route(LIST, async (route: Route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const u = new URL(route.request().url());
      u.searchParams.set('limit', '1');
      await route.fulfill({ response: await route.fetch({ url: u.toString() }) });
    });
    await page.goto(`/tournaments/age-proofs?tournament=${a.t.id}`);
    await expect(page.getByText('1 waiting so far', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: `Review the age proof from ${a.p.account.username}` })).toBeVisible();
    await page.getByRole('button', { name: 'Load more' }).click();
    await expect(page.getByText('2 waiting', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: `Review the age proof from ${a2.account.username}` })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0);
    await page.context().close();
  });

  test('E3: the queue API: status filter (submitted, approved, rejected), tournament filter, refusals', async () => {
    const rev = await reviewer();
    const fx = await submitted(25);
    const toApprove = fx.p;
    const toReject = await addProof(fx, 22);
    const waiting = await addProof(fx, 21);
    expect((await approveProof(rev, toApprove.id)).status).toBe(200);
    expect((await rejectProof(rev, toReject.id, 'dob_mismatch')).status).toBe(200);
    const get = (q: string) => api('GET', `/admin/tournaments/age-proofs?tournamentId=${fx.t.id}${q}`, { token: rev.token });
    const ids = (r: { body: any }) => (r.body.items as any[]).map((i) => i.playerId);

    expect(ids(await get(''))).toEqual([waiting.id]);
    expect(ids(await get('&status=submitted'))).toEqual([waiting.id]);
    const approved = await get('&status=approved');
    expect(ids(approved)).toEqual([toApprove.id]);
    expect(approved.body.items[0].status).toBe('approved');
    expect(approved.body.items[0].decidedAt).not.toBeNull();
    expect(approved.body.items[0].rejectReason).toBeNull();
    const rejected = await get('&status=rejected');
    expect(ids(rejected)).toEqual([toReject.id]);
    expect(rejected.body.items[0].rejectReason).toBe('dob_mismatch');
    expect((await get('&status=bogus')).status).toBe(400);
    expect((await get('&limit=0')).status).toBe(400);
    expect((await api('GET', '/admin/tournaments/age-proofs?tournamentId=not-a-uuid', { token: rev.token })).status).toBe(400);
    const one = await get('&status=approved&limit=1');
    expect(one.status).toBe(200);
    expect(one.body.nextCursor).toBeNull();
    expect((await api('GET', '/admin/tournaments/age-proofs')).status).toBe(401);
  });

  test('E4: Review: the document, the checks against the account, the audit rows, nothing kept in the browser', async ({ browser }) => {
    const rev = await reviewer();
    const fx = await submitted(25);
    const { p } = fx;
    expect(await logCount('tournament.age_proof_viewed', p.id)).toBe(0);
    expect(await logCount('tournament.age_proof_file_viewed', p.id)).toBe(0);
    expect(await logCount('user.dob_viewed', p.account.userId)).toBe(0);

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
    const hosts = new Set<string>();
    const fileCalls: string[] = [];
    page.on('request', (r) => {
      hosts.add(new URL(r.url()).host);
      if (FILE.test(r.url()) && r.method() === 'GET') fileCalls.push(r.url());
    });
    await page.goto('/tournaments/age-proofs');
    await page.goto(`/tournaments/age-proofs/${p.id}`);

    await expect(page.getByRole('heading', { name: 'Review age proof', level: 1 })).toBeVisible();
    await expect(page.getByText(new RegExp(`^Submitted .+ by ${p.account.username}$`))).toBeVisible();
    await expect(page.getByRole('link', { name: '‹ Back to age proofs' })).toHaveAttribute('href', '/tournaments/age-proofs');
    await expect(page.getByText('Only moderators and superadmins can open this file.')).toBeVisible();
    await shown(page, p);
    expect(await image(page, p.account.username).evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(64);

    await expect(page.getByRole('heading', { name: 'Check the document against the account' })).toBeVisible();
    const checks = page.locator('dl.tn-check');
    await expect(checks.nth(0).locator('dt')).toHaveText(['Username', 'Tournament', 'Team']);
    await expect(checks.nth(0).locator('dd').nth(0)).toHaveText(p.account.username);
    await expect(checks.nth(0).locator('dd').nth(1)).toHaveText(fx.t.name);
    await expect(checks.nth(0).locator('dd').nth(2)).toHaveText(fx.te.team.name);
    await expect(checks.nth(1).locator('dt').nth(0)).toHaveText('Name on the account');
    await expect(checks.nth(1).locator('dd').nth(0)).toHaveText('Quinn Player');
    await expect(page.getByText('Check it matches the document.')).toBeVisible();
    await expect(checks.nth(1).locator('dt').nth(1)).toHaveText('Date of birth on the account');
    await expect(checks.nth(1).locator('dd').nth(2)).toHaveText(longDay(dobForAge(25).iso));
    await expect(checks.nth(1).locator('dd').nth(3)).toHaveText(longDay(String(fx.t.detail.startDate).slice(0, 10)));
    await expect(checks.nth(1).locator('dd').nth(4)).toHaveText('30');
    await expect(pageReject(page)).toBeEnabled();
    await expect(aside(page)).toBeEnabled();

    // Every open is logged, by this reviewer, before anything is shown; no note, no name, no date of birth in any note.
    for (const [action, target] of [
      ['tournament.age_proof_viewed', p.id],
      ['tournament.age_proof_file_viewed', p.id],
      ['user.dob_viewed', p.account.userId],
    ] as const) {
      const r = await logRow(action, target);
      expect(r, action).not.toBeNull();
      expect(r!.adminId).toBe(rev.id);
      expect(r!.notes).toBeNull();
    }
    expect((await logRow('tournament.age_proof_viewed', p.id))!.targetType).toBe('tournament_player');
    expect((await logRow('user.dob_viewed', p.account.userId))!.targetType).toBe('user');
    expect(fileCalls.length).toBeGreaterThan(0);

    // Leave the page: every object URL it made has been revoked, nothing was put in browser storage, and no request
    // went to the object store.
    await page.getByRole('link', { name: '‹ Back to age proofs' }).click();
    await expect(page.getByRole('heading', { name: 'Age proofs', level: 1 })).toBeVisible();
    const urls = await page.evaluate(() => {
      const w = window as unknown as { __made: string[]; __revoked: string[] };
      return { __made: w.__made, __revoked: w.__revoked };
    });
    expect(urls.__made.length).toBeGreaterThan(0);
    for (const u of urls.__made) expect(urls.__revoked).toContain(u);
    const stored = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage } }));
    expect(stored).not.toContain('blob:');
    expect(stored).not.toContain(p.account.username);
    expect(stored).not.toContain('Quinn Player');
    expect([...hosts].some((h) => h.includes(new URL(FAKE_MEDIA.storage).host)), 'the console never talks to the object store').toBe(false);
    await page.context().close();
  });

  test('E5: the document must display before Approve works; Reject and Suspected illegal imagery are never held back; every failure to show it', async ({ browser }) => {
    const rev = await reviewer();
    const fx = await submitted(25);
    const { p } = fx;
    const page = await adminPageAs(browser, rev.token);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    // Stateless on purpose: the console's dev build asks twice (React StrictMode), and both asks get the same answer.
    let mode: 'hold' | 'abort' | '500' | 'html' | 'garbage' | 'pass' = 'hold';
    await page.route(FILE, async (route: Route) => {
      if (route.request().method() !== 'GET') return route.continue();
      if (mode === 'hold') {
        await gate;
        return route.continue();
      }
      if (mode === 'abort') return route.abort('failed');
      if (mode === '500') return route.fulfill({ status: 500, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ message: 'boom' }) });
      if (mode === 'html') return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/html' }, body: '<p>not an image</p>' });
      if (mode === 'garbage') return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'image/png' }, body: 'this is not a picture' });
      return route.continue();
    });
    await page.goto(`/tournaments/age-proofs/${p.id}`);

    // While the file is on its way: the details are there, Approve is off, Reject and the set-aside button are on.
    await expect(page.getByText('Loading the document…')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Review age proof', level: 1 })).toBeVisible();
    await expect(pageApprove(page)).toBeDisabled();
    await expect(pageReject(page)).toBeEnabled();
    await expect(aside(page)).toBeEnabled();
    // The Reject panel opens before the document has shown (the founder's rule: only Approve waits), and can be cancelled.
    await pageReject(page).click();
    await expect(page.getByRole('heading', { name: 'Reject this age proof' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(pageReject(page)).toBeVisible();
    expect((await row(p.id)).ageProofStatus).toBe('submitted');
    release();
    await shown(page, p);
    await expect(page.getByText('Loading the document…')).toHaveCount(0);

    // Each way the document can fail to show: the one line, a Try again, Approve stays off, Reject stays on.
    for (const failMode of ['abort', '500', 'html', 'garbage'] as const) {
      mode = failMode;
      await page.reload();
      const failure = page.getByRole('alert').filter({ hasText: NOT_SHOWN });
      await expect(failure, failMode).toBeVisible();
      await expect(failure.getByRole('button', { name: 'Try again' })).toBeVisible();
      await expect(pageApprove(page), failMode).toBeDisabled();
      await expect(pageReject(page), failMode).toBeEnabled();
      await expect(aside(page), failMode).toBeEnabled();
      await expect(image(page, p.account.username)).toHaveCount(0);
      // Try again asks once more; this time it goes through.
      mode = 'pass';
      await failure.getByRole('button', { name: 'Try again' }).click();
      await shown(page, p);
      await expect(failure).toHaveCount(0);
    }
    expect((await row(p.id)).ageProofStatus, 'nothing was decided').toBe('submitted');
    expect(await logCount('tournament.age_proof_approved', p.id)).toBe(0);
    await page.context().close();
  });

  test('E6: Approve: the confirmation step, its tick box, keyboard, Escape and Cancel change nothing, then the decision and what the player sees', async ({ browser }) => {
    const rev = await reviewer();
    const fx = await submitted(25);
    const { p } = fx;
    const page = await openReview(browser, rev, p.id);
    await shown(page, p);
    const posted: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && /\/(approve|reject|suspected-illegal)$/.test(r.url())) posted.push(r.url());
    });

    const dialog = page.getByRole('dialog', { name: 'Approve this age proof?' });
    const confirm = dialog.getByRole('button', { name: 'Approve', exact: true });
    const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
    const box = dialog.getByRole('checkbox', { name: CONFIRM_LABEL });

    // Open: focus moves in (to the tick box), the confirm button is off, nothing is sent.
    await pageApprove(page).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(CONFIRM_LABEL)).toBeVisible();
    await expect(box).toBeFocused();
    await expect(box).not.toBeChecked();
    await expect(confirm).toBeDisabled();
    // Pressing Enter in the dialog while unticked sends nothing.
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    // Tab stays inside: tick box, Cancel, and back round (the disabled button is skipped); Shift+Tab goes the other way.
    await page.keyboard.press('Tab');
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(box).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(cancel).toBeFocused();
    // Ticking turns the button on, unticking turns it off.
    await box.check();
    await expect(confirm).toBeEnabled();
    await box.uncheck();
    await expect(confirm).toBeDisabled();
    await box.check();
    await page.keyboard.press('Tab');
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(confirm).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(box).toBeFocused();

    // Escape: closes, changes nothing, focus goes back to the page's Approve button.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(pageApprove(page)).toBeFocused();
    // Cancel: the same. The tick box starts empty again on the next opening.
    await pageApprove(page).click();
    await expect(box).not.toBeChecked();
    await box.check();
    await cancel.click();
    await expect(dialog).toHaveCount(0);
    await expect(pageApprove(page)).toBeFocused();
    expect(posted, 'Escape and Cancel send nothing').toEqual([]);
    const idle = await row(p.id);
    expect(idle.ageProofStatus).toBe('submitted');
    expect(idle.ageProofKey).toBe(fx.key);
    expect(await logCount('tournament.age_proof_approved', p.id)).toBe(0);
    expect((await storedIn(fx.key)).length).toBeGreaterThan(0);

    // Now approve for real: tick, confirm (the keyboard works too).
    await pageApprove(page).click();
    await expect(box).toBeFocused();
    await page.keyboard.press('Space');
    await expect(box).toBeChecked();
    await confirm.click();
    await expect(page).toHaveURL(/\/tournaments\/age-proofs$/);
    expect(posted.length).toBe(1);
    await page.goto(`/tournaments/age-proofs?tournament=${fx.t.id}`);
    await expect(page.getByText('0 waiting', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No age proofs to review' })).toBeVisible();

    const done = await row(p.id);
    expect(done.ageProofStatus).toBe('approved');
    expect(done.ageProofDecidedByAdminId).toBe(rev.id);
    expect(done.ageProofDecidedAt).not.toBeNull();
    expect(done.ageProofRejectReason).toBeNull();
    expect(done.ageProofKey, 'the document is deleted after the decision').toBeNull();
    expect(await storedIn(fx.key)).toEqual([]);
    const audit = await logRow('tournament.age_proof_approved', p.id);
    expect(audit).not.toBeNull();
    expect(audit!.adminId).toBe(rev.id);
    expect(audit!.targetType).toBe('tournament_player');
    expect(audit!.notes).toBeNull();
    // The player is told, in the app, and the clearance moves on (an adult now only needs to say yes).
    const notices = await db().notification.findMany({ where: { userId: p.account.userId, type: 'tournament_age_proof_approved' } });
    expect(notices.map((n: any) => n.payloadRefId)).toEqual([p.id]);
    const inbox = await api('GET', '/notifications', { token: p.account.token });
    expect(inbox.status).toBe(200);
    expect(JSON.stringify(inbox.body)).toContain('tournament_age_proof_approved');
    expect(await clearanceOf(fx.te, p.id)).toBe('awaiting_player_consent');
    // The decided proof has left the queue and now answers 404 for a second decision.
    const again = await approveProof(rev, p.id);
    expect(again.status).toBe(404);
    expect(again.body.code).toBe('age_proof_not_found');
    expect(again.body.message).toBe(NOT_FOUND);
    await page.context().close();
  });

  test('E7: Approve for an under-18 whose guardian has already said yes: the player is cleared', async ({ browser }) => {
    const rev = await reviewer('superadmin');
    const fx = await submitted(15, { guardian: true });
    expect(await clearanceOf(fx.te, fx.p.id)).toBe('awaiting_age_proof');
    const page = await openReview(browser, rev, fx.p.id);
    await shown(page, fx.p);
    await expect(page.locator('dl.tn-check').nth(1).locator('dd').nth(2)).toHaveText(longDay(dobForAge(15).iso));
    await pageApprove(page).click();
    const dialog = page.getByRole('dialog', { name: 'Approve this age proof?' });
    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page).toHaveURL(/\/tournaments\/age-proofs$/);
    expect((await row(fx.p.id)).ageProofStatus).toBe('approved');
    expect(await clearanceOf(fx.te, fx.p.id)).toBe('cleared');
    await page.context().close();
  });

  test('E8: Reject: the panel, the reason list, the staff note limit, Cancel, then the decision; the player reads the fixed sentence and never the note', async ({ browser }) => {
    const rev = await reviewer();
    const fx = await submitted(25);
    const { p } = fx;
    const page = await openReview(browser, rev, p.id);
    await shown(page, p);
    await pageReject(page).click();

    await expect(page.getByRole('heading', { name: 'Reject this age proof' })).toBeVisible();
    await expect(pageApprove(page)).toHaveCount(0);
    await expect(aside(page)).toHaveCount(0);
    const reason = page.getByLabel('Reason shown to the player and guardian');
    await expect(reason).toHaveValue('unreadable');
    await expect(reason.locator('option')).toHaveText([
      'Document is unreadable',
      'Name does not match',
      'Date of birth does not match',
      'Not a document that shows a date of birth',
      'Other',
    ]);
    const note = page.getByLabel('Staff note (optional)');
    await expect(note).toHaveAttribute('maxlength', '200');
    await expect(page.getByText('Only staff see this note. 0 / 200')).toBeVisible();
    await note.pressSequentially('x'.repeat(205));
    await expect(note).toHaveValue('x'.repeat(200));
    await expect(page.getByText('Only staff see this note. 200 / 200')).toBeVisible();

    // Cancel: back to the two buttons, nothing sent.
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(pageApprove(page)).toBeVisible();
    await expect(pageReject(page)).toBeVisible();
    expect((await row(p.id)).ageProofStatus).toBe('submitted');
    expect(await logCount('tournament.age_proof_rejected', p.id)).toBe(0);

    // Reject with a reason and a note.
    const staffNote = 'Surname on passport differs; checked twice';
    await pageReject(page).click();
    await reason.selectOption('name_mismatch');
    await note.fill(staffNote);
    await expect(page.getByText(`Only staff see this note. ${staffNote.length} / 200`)).toBeVisible();
    await page.getByRole('button', { name: 'Reject age proof' }).click();
    await expect(page).toHaveURL(/\/tournaments\/age-proofs$/);

    const done = await row(p.id);
    expect(done.ageProofStatus).toBe('rejected');
    expect(done.ageProofRejectReason).toBe('name_mismatch');
    expect(done.ageProofDecidedByAdminId).toBe(rev.id);
    expect(done.ageProofKey, 'the document is deleted after the decision').toBeNull();
    expect(await storedIn(fx.key)).toEqual([]);
    // The staff note lives in the audit row and nowhere else.
    const audit = await logRow('tournament.age_proof_rejected', p.id);
    expect(audit!.notes).toBe(`reason=name_mismatch; note=${staffNote}`);
    expect(audit!.adminId).toBe(rev.id);
    const notices = await db().notification.findMany({ where: { userId: p.account.userId, type: 'tournament_age_proof_rejected' } });
    expect(notices.map((n: any) => n.payloadRefId)).toEqual([`${p.id}:name_mismatch`]);
    const inbox = await api('GET', '/notifications', { token: p.account.token });
    const inboxText = JSON.stringify(inbox.body);
    expect(inboxText).toContain('tournament_age_proof_rejected');
    expect(inboxText).toContain(SENTENCE_NAME);
    expect(inboxText).not.toContain('Surname on passport');
    const mine = await api('GET', '/users/me/tournament-players', { token: p.account.token });
    const item = (mine.body.items as any[]).find((i) => i.id === p.id);
    expect(item.ageProofRejectSentence).toBe(SENTENCE_NAME);
    expect(JSON.stringify(mine.body)).not.toContain('Surname on passport');
    expect(await clearanceOf(fx.te, p.id)).toBe('awaiting_age_proof');
    await page.context().close();
  });

  test('E9: Reject with the default reason and a blank note: the note is left out of the audit row; the player can upload again', async ({ browser }) => {
    const rev = await reviewer();
    const fx = await submitted(25);
    const { p } = fx;
    const page = await openReview(browser, rev, p.id);
    await shown(page, p);
    await pageReject(page).click();
    await page.getByLabel('Staff note (optional)').fill('     ');
    await page.getByRole('button', { name: 'Reject age proof' }).click();
    await expect(page).toHaveURL(/\/tournaments\/age-proofs$/);
    const done = await row(p.id);
    expect(done.ageProofStatus).toBe('rejected');
    expect(done.ageProofRejectReason).toBe('unreadable');
    expect((await logRow('tournament.age_proof_rejected', p.id))!.notes).toBe('reason=unreadable');
    const mine = await api('GET', '/users/me/tournament-players', { token: p.account.token });
    expect((mine.body.items as any[]).find((i) => i.id === p.id).ageProofRejectSentence).toBe(SENTENCE_UNREADABLE);
    // The player uploads again and the proof is waiting again, with the rejection cleared.
    expect((await uploadAgeProof(p.account, p.id, proofPng())).status).toBe(200);
    const again = await row(p.id);
    expect(again.ageProofStatus).toBe('submitted');
    expect(again.ageProofRejectReason).toBeNull();
    expect(again.ageProofDecidedByAdminId).toBeNull();
    await page.context().close();
  });

  test('E10: a proof stored as a PDF before photos-only: no file is fetched, it cannot be approved, Reject still works', async ({ browser }) => {
    const rev = await reviewer();
    const fx = await submitted(25);
    const { p } = fx;
    const pdfKey = `tournament-age-proof/${p.id}/${randomUUID()}.pdf`;
    await db().tournamentPlayer.update({ where: { id: p.id }, data: { ageProofKey: pdfKey } });
    const detail = await api('GET', `/admin/tournaments/age-proofs/${p.id}`, { token: rev.token });
    expect(detail.status).toBe(200);
    expect(detail.body.fileType).toBe('application/pdf');
    const file = await fetch(`${URLS.api}/admin/tournaments/age-proofs/${p.id}/file`, { headers: { authorization: `Bearer ${rev.token}` } });
    expect(file.status).toBe(404);
    expect(((await file.json()) as any).code).toBe('age_proof_not_found');
    expect(await logCount('tournament.age_proof_file_viewed', p.id)).toBe(0);

    const page = await adminPageAs(browser, rev.token);
    const fileCalls: string[] = [];
    page.on('request', (r) => {
      if (FILE.test(r.url())) fileCalls.push(r.url());
    });
    await page.goto(`/tournaments/age-proofs/${p.id}`);
    await expect(page.getByRole('alert').filter({ hasText: LEGACY_PDF_MESSAGE })).toBeVisible();
    await expect(pageApprove(page)).toBeDisabled();
    await expect(pageReject(page)).toBeEnabled();
    await expect(image(page, p.account.username)).toHaveCount(0);
    await expect(page.locator('iframe, object, embed')).toHaveCount(0);
    expect(fileCalls, 'a PDF is never fetched').toEqual([]);
    await pageReject(page).click();
    await page.getByLabel('Reason shown to the player and guardian').selectOption('not_a_document');
    await page.getByRole('button', { name: 'Reject age proof' }).click();
    await expect(page).toHaveURL(/\/tournaments\/age-proofs$/);
    const done = await row(p.id);
    expect(done.ageProofStatus).toBe('rejected');
    expect(done.ageProofRejectReason).toBe('not_a_document');
    expect(done.ageProofKey).toBeNull();
    await page.context().close();
  });

  test('E11: Review of a proof that is not waiting, or does not exist: the API\'s words, no controls, no retry; a failed load has Try again', async ({ browser }) => {
    const rev = await reviewer();
    const fx = await submitted(25);
    expect((await approveProof(rev, fx.p.id)).status).toBe(200);
    const page = await adminPageAs(browser, rev.token);
    for (const id of [fx.p.id, randomUUID()]) {
      await page.goto(`/tournaments/age-proofs/${id}`);
      await expect(page.getByRole('alert').filter({ hasText: NOT_FOUND })).toBeVisible();
      await expect(page.getByRole('link', { name: '‹ Back to age proofs' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Approve|Reject/ })).toHaveCount(0);
      await expect(page.getByRole('img', { name: /^Age proof document from/ })).toHaveCount(0);
    }
    // The API: 404 with the code, for the detail and the file.
    for (const suffix of ['', '/file']) {
      const res = await api('GET', `/admin/tournaments/age-proofs/${fx.p.id}${suffix}`, { token: rev.token });
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('age_proof_not_found');
    }

    // A failed load (not a refusal) says so and offers Try again.
    const live = await submitted(25);
    let failing = true; // every GET fails until told otherwise: the dev server asks twice on first render
    await page.route(DETAIL, async (route: Route) => {
      if (route.request().method() === 'GET' && failing) {
        await route.abort('failed');
        return;
      }
      await route.continue();
    });
    await page.goto(`/tournaments/age-proofs/${live.p.id}`);
    await expect(page.getByRole('alert').filter({ hasText: 'We couldn’t load this age proof.' })).toBeVisible();
    await expect(page.getByRole('link', { name: '‹ Back to age proofs' })).toBeVisible();
    failing = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await shown(page, live.p);
    await page.context().close();
  });

  test('E12: another reviewer decided first: Approve and Reject say so in the API\'s words and switch off; nothing is overwritten', async ({ browser }) => {
    const rev = await reviewer();
    const other = await reviewer('superadmin');
    // (a) Approve after someone rejected.
    const a = await submitted(25);
    const pageA = await openReview(browser, rev, a.p.id);
    await shown(pageA, a.p);
    expect((await rejectProof(other, a.p.id, 'other')).status).toBe(200);
    await pageApprove(pageA).click();
    const dialog = pageA.getByRole('dialog', { name: 'Approve this age proof?' });
    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(pageA.getByRole('alert').filter({ hasText: NOT_FOUND })).toBeVisible();
    await expect(pageA.getByText('The document is no longer available.')).toBeVisible();
    await expect(pageApprove(pageA)).toBeDisabled();
    await expect(pageReject(pageA)).toBeDisabled();
    await expect(aside(pageA)).toHaveCount(0);
    await expect(pageA).toHaveURL(new RegExp(`/tournaments/age-proofs/${a.p.id}$`));
    const rowA = await row(a.p.id);
    expect(rowA.ageProofStatus).toBe('rejected');
    expect(rowA.ageProofDecidedByAdminId).toBe(other.id);
    expect(await logCount('tournament.age_proof_approved', a.p.id)).toBe(0);
    await pageA.context().close();

    // (b) Reject after someone approved.
    const b = await submitted(25);
    const pageB = await openReview(browser, rev, b.p.id);
    await shown(pageB, b.p);
    await pageReject(pageB).click();
    expect((await approveProof(other, b.p.id)).status).toBe(200);
    await pageB.getByRole('button', { name: 'Reject age proof' }).click();
    await expect(pageB.getByRole('alert').filter({ hasText: NOT_FOUND })).toBeVisible();
    await expect(pageB.getByRole('heading', { name: 'Reject this age proof' })).toHaveCount(0);
    await expect(pageApprove(pageB)).toBeDisabled();
    await expect(pageReject(pageB)).toBeDisabled();
    const rowB = await row(b.p.id);
    expect(rowB.ageProofStatus).toBe('approved');
    expect(await logCount('tournament.age_proof_rejected', b.p.id)).toBe(0);
    await pageB.context().close();
  });

  test('E13: vetting taken away while the page is open: the decision is refused with the full-page message and nothing changes', async ({ browser }) => {
    const rev = await reviewer();
    const fx = await submitted(25);
    const page = await openReview(browser, rev, fx.p.id);
    await shown(page, fx.p);
    await db().adminUser.update({ where: { id: rev.id }, data: { childSafetyVetted: false } });
    await pageApprove(page).click();
    const dialog = page.getByRole('dialog', { name: 'Approve this age proof?' });
    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByTestId('age-proofs-not-vetted')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Reviewing age proofs needs a child-safety-vetted admin.' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Approve|Reject|Suspected/ })).toHaveCount(0);
    await expect(page.getByRole('img', { name: /^Age proof document from/ })).toHaveCount(0);
    const after = await row(fx.p.id);
    expect(after.ageProofStatus).toBe('submitted');
    expect(after.ageProofKey).toBe(fx.key);
    expect(await logCount('tournament.age_proof_approved', fx.p.id)).toBe(0);
    await page.context().close();
  });

  test('E14: the review routes: the file is private, the decisions validate their input, nothing changes after a refusal', async () => {
    const rev = await reviewer();
    const fx = await submitted(25);
    const { p } = fx;
    const detail = await api('GET', `/admin/tournaments/age-proofs/${p.id}`, { token: rev.token });
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({
      playerId: p.id,
      username: p.account.username,
      accountName: 'Quinn Player',
      dateOfBirth: dobForAge(25).iso,
      teamName: fx.te.team.name,
      status: 'submitted',
      fileType: 'image/png',
      tournament: { id: fx.t.id, name: fx.t.name, maxAgeYears: 30 },
    });
    const file = await fetch(`${URLS.api}/admin/tournaments/age-proofs/${p.id}/file`, { headers: { authorization: `Bearer ${rev.token}` } });
    expect(file.status).toBe(200);
    expect(file.headers.get('content-type')).toBe('image/png');
    expect(file.headers.get('cache-control')).toBe('no-store');
    expect(file.headers.get('content-disposition')).toBe('inline');
    expect(file.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await file.arrayBuffer()).equals(proofPng())).toBe(true);
    // No token: refused, and no file.
    expect((await fetch(`${URLS.api}/admin/tournaments/age-proofs/${p.id}/file`)).status).toBe(401);

    // Validation: the reason must be one of the five, the note at most 200 characters.
    const bad = (body: unknown) => api('POST', `/admin/tournaments/age-proofs/${p.id}/reject`, { token: rev.token, body });
    expect((await bad({})).status).toBe(400);
    expect((await bad({ reason: 'because' })).status).toBe(400);
    expect((await bad({ reason: 'other', note: 'n'.repeat(201) })).status).toBe(400);
    const same = await row(p.id);
    expect(same.ageProofStatus).toBe('submitted');
    expect(same.ageProofKey).toBe(fx.key);
    expect(await logCount('tournament.age_proof_rejected', p.id)).toBe(0);
    expect((await storedIn(fx.key)).length).toBeGreaterThan(0);
    const long = await bad({ reason: 'other', note: 'n'.repeat(200) });
    expect(long.status, JSON.stringify(long.body)).toBe(200);
    expect(long.body).toEqual({ ageProofStatus: 'rejected' });
    // After the decision: the same call is a 404 with the code, and no second audit row.
    const twice = await bad({ reason: 'other' });
    expect(twice.status).toBe(404);
    expect(twice.body.code).toBe('age_proof_not_found');
    expect(await logCount('tournament.age_proof_rejected', p.id)).toBe(1);
  });

  test('E15: desktop 1280 and phone 390: the queue and Review fit the screen; the decision buttons are 44px tall on the phone', async ({ browser }) => {
    const rev = await reviewer();
    const fx = await submitted(25);
    await addProof(fx, 22);
    const page = await adminPageAs(browser, rev.token);
    for (const size of [
      { width: 1280, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await page.goto(`/tournaments/age-proofs?tournament=${fx.t.id}`);
      await expect(page.getByText('2 waiting', { exact: true })).toBeVisible();
      await expectNoSidewaysScroll(page);
      await page.goto(`/tournaments/age-proofs/${fx.p.id}`);
      await shown(page, fx.p);
      await expectNoSidewaysScroll(page);
      expect(await page.locator('.tn-set-aside .ct-btn').count()).toBe(3);
      if (size.width === 390) {
        expect(await smallestTapHeight(page, '.tn-set-aside .ct-btn')).toBeGreaterThanOrEqual(44);
        // The image and the checks are stacked, and the image fits the width.
        const box = await image(page, fx.p.account.username).boundingBox();
        expect(box!.x + box!.width).toBeLessThanOrEqual(size.width + 1);
      }
      // The dialog and the Reject panel fit as well.
      await pageApprove(page).click();
      const dialog = page.getByRole('dialog', { name: 'Approve this age proof?' });
      await expect(dialog).toBeVisible();
      const dbox = await dialog.boundingBox();
      expect(dbox!.x).toBeGreaterThanOrEqual(-1);
      expect(dbox!.x + dbox!.width).toBeLessThanOrEqual(size.width + 1);
      await expectNoSidewaysScroll(page);
      await page.keyboard.press('Escape');
      await pageReject(page).click();
      await expect(page.getByRole('heading', { name: 'Reject this age proof' })).toBeVisible();
      await expectNoSidewaysScroll(page);
      await page.getByRole('button', { name: 'Cancel' }).click();
    }
    await page.context().close();
  });
});
