import * as path from 'path';
import { createRequire } from 'module';
import { randomUUID } from 'crypto';
import { expect, test, type Page, type Route } from '@playwright/test';
import { api, db, dobForAge, verifiedAccount } from '../support/helpers';
import { FAKE_MEDIA, REPO, URLS } from '../support/stack';
import {
  approveProof,
  clearanceOf,
  createTournament,
  expectNoSidewaysScroll,
  guardianApproves,
  guardianWithdraw,
  playerOnEntry,
  proofDamaged,
  proofOversize,
  proofPdf,
  proofPng,
  proofText,
  rejectProof,
  reviewer,
  selfConsent,
  smallestTapHeight,
  teamInTournament,
  tempFile,
  uploadAgeProof,
  webSignIn,
  type PlayerOnEntry,
  type TeamEntry,
  type TournamentWorld,
} from '../support/q2-tournaments';

// Q2, writer D, part 1: the PLAYER side of the age proof. /grassroots/my-tournaments and
// /grassroots/my-tournaments/:playerId/age-proof, and the route behind them
// (POST /users/me/tournament-players/:id/age-proof). Photos only: JPEG, PNG, WebP, up to 5 MB.
// The wording is copied from apps/web/src/pages/grassroots/tournaments and
// services/api/src/modules/tournaments/tournament-player.constants.ts.

const requireFromApi = createRequire(path.join(REPO, 'services', 'api', 'package.json'));

const FILE_RULE = 'Please send a photo of the document (JPG, PNG or WEBP, up to 5 MB). If it is a PDF, take a screenshot or a photo of it.';
const FILE_DAMAGED = 'We could not read that photo. Please take it again or choose another one (JPG, PNG or WEBP, up to 5 MB).';
const NOT_NOW = 'This can’t be done right now.';
const ACCEPTED = 'Your document has already been accepted.';
const PENDING_CODE = 'guardian_consent_pending';

const SENTENCES: Record<string, string> = {
  unreadable: 'We could not read your document. Please send a clearer photo or scan.',
  name_mismatch: 'The name on your document does not match your account. Please send a document that does.',
  dob_mismatch:
    'The date of birth on your document does not match your account. If your account’s date of birth is wrong, please contact us through the Contact Us page.',
  not_a_document:
    'The file you sent is not a legal document that shows your name and date of birth. Please send one that does, such as a passport, a birth certificate, a school ID or any other legal document.',
  other: 'We could not accept your document. Please send it again, or contact us through the Contact Us page.',
};

/** A real JPEG, WebP or PNG made by the API's own image library (the same one the upload route decodes with). */
async function image(kind: 'jpeg' | 'webp' | 'png'): Promise<Buffer> {
  const sharp = requireFromApi('sharp');
  const img = sharp({ create: { width: 48, height: 32, channels: 3, background: { r: 30, g: 90, b: 160 } } });
  return kind === 'jpeg' ? img.jpeg().toBuffer() : kind === 'webp' ? img.webp().toBuffer() : img.png().toBuffer();
}

/** Which of the two buckets of the harness's fake object store hold this key. */
async function storedIn(key: string): Promise<string[]> {
  const out: string[] = [];
  for (const bucket of [FAKE_MEDIA.bucket, FAKE_MEDIA.privateBucket]) {
    const res = await fetch(`${FAKE_MEDIA.storage}/${bucket}/${key}`, { method: 'HEAD' });
    if (res.status === 200) out.push(bucket);
  }
  return out;
}

const longDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};
/** The founder's rule for the eligibility date: the day after the latest birthday that is too old on the start date. */
function bornOnOrAfter(startIso: string, maxAge: number): string {
  const [y, m, d] = startIso.split('-').map(Number);
  let latest = new Date(Date.UTC(y - (maxAge + 1), m - 1, d));
  if (latest.getUTCMonth() !== m - 1) latest = new Date(Date.UTC(y - (maxAge + 1), m, 0));
  const next = new Date(latest.getTime() + 86_400_000);
  return longDay(next.toISOString().slice(0, 10));
}

interface Fx {
  t: TournamentWorld;
  te: TeamEntry;
  p: PlayerOnEntry;
}
/** A fresh open tournament, an approved team, and one player (adult 25 unless `age` says otherwise) with no proof yet. */
async function fixture(age = 25): Promise<Fx> {
  const t = await createTournament({ open: true });
  const te = await teamInTournament(t);
  const p = await playerOnEntry(te, { age });
  return { t, te, p };
}
async function row(id: string) {
  return db().tournamentPlayer.findUnique({ where: { id } });
}
const ageProofUrl = (id: string) => `/grassroots/my-tournaments/${id}/age-proof`;
const MINE = /\/users\/me\/tournament-players$/;

const cors = { 'access-control-allow-origin': URLS.web, 'access-control-allow-credentials': 'true', vary: 'Origin' };

/** Picks a file through the page's real "Choose a file" button and the browser file chooser. */
async function choose(page: Page, file: string) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose a file' }).click()]);
  await chooser.setFiles(file);
}
/** Counts the upload requests the page sends. */
function watchUploads(page: Page): string[] {
  const posts: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/age-proof')) posts.push(r.url());
  });
  return posts;
}
const problemLine = (page: Page) => page.locator('p.tn-error[role="alert"]');

test.describe('89-d-1 the player: My tournaments and the age proof page', () => {
  test.setTimeout(180_000);

  test('D1: signed out, both pages ask for sign-in and fetch nothing private', async ({ page }) => {
    const calls: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/users/me/tournament-players')) calls.push(r.url());
    });
    await page.goto('/grassroots/my-tournaments');
    await expect(page.getByRole('heading', { name: 'Sign in to see your tournaments' })).toBeVisible();
    await expect(page.getByText('Your tournaments show here once you sign in.')).toBeVisible();
    const signIn = page.getByRole('link', { name: 'Sign in', exact: true });
    await expect(signIn).toHaveAttribute('href', '/login');
    await expect(page.getByRole('link', { name: '← Tournaments' })).toHaveAttribute('href', '/grassroots/tournaments');
    await expect(page.getByRole('heading', { name: 'My tournaments' })).toHaveCount(0);

    await page.goto(ageProofUrl(randomUUID()));
    await expect(page.getByRole('heading', { name: 'Sign in to upload your age proof' })).toBeVisible();
    await expect(page.getByText('Your age proof is private to you. Sign in to carry on.')).toBeVisible();
    await expect(page.getByRole('link', { name: '← My tournaments' })).toHaveAttribute('href', '/grassroots/my-tournaments');
    await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', '/login');
    await expect(page.getByRole('button', { name: 'Choose a file' })).toHaveCount(0);
    expect(calls, 'a signed-out visitor must not call the player routes').toEqual([]);

    // The API itself: no token, no answer.
    expect((await api('GET', '/users/me/tournament-players')).status).toBe(401);
    expect((await uploadAgeProof({ token: '' }, randomUUID(), proofPng())).status).toBe(401);
  });

  test('D2: My tournaments: loading, error with Try again, empty', async ({ page }) => {
    const lone = await verifiedAccount('lone', 25);
    await webSignIn(page, lone);

    // Loading: hold the list until released.
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await page.route(MINE, async (route: Route) => {
      if (route.request().method() !== 'GET') return route.continue();
      await gate;
      await route.continue();
    });
    await page.goto('/grassroots/my-tournaments');
    await expect(page.getByText('Loading your tournaments…')).toBeAttached();
    await expect(page.getByRole('link', { name: '← Tournaments' })).toBeVisible();
    release();
    // Empty: an account with no registration.
    await expect(page.getByRole('heading', { name: 'My tournaments' })).toBeVisible();
    await expect(page.getByText('The tournaments your team’s manager has put you forward for.')).toBeVisible();
    await expect(page.getByText('No tournaments yet')).toBeVisible();
    await expect(page.getByText('When your team’s manager puts you forward for a tournament, it shows here.')).toBeVisible();
    await page.unroute(MINE);

    // Error, then Try again.
    let failing = true; // every GET fails until told otherwise: the dev server asks twice on first render
    await page.route(MINE, async (route: Route) => {
      if (route.request().method() === 'GET' && failing) {
        await route.abort('failed');
        return;
      }
      await route.continue();
    });
    await page.goto('/grassroots/my-tournaments');
    await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load your tournaments. Please try again shortly.' })).toBeVisible();
    await expect(page.getByRole('link', { name: '← Tournaments' })).toBeVisible();
    failing = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('No tournaments yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  });

  test('D3: an adult: every clearance wording on the card, with the born-on-or-after line', async ({ page }) => {
    const { t, te, p } = await fixture(25);
    await webSignIn(page, p.account);
    const startIso = String(t.detail.startDate).slice(0, 10);
    const expectedLine = `You can play in this tournament if you were born on or after ${bornOnOrAfter(startIso, 30)}`;
    const card = () => page.locator('li.tp-card').filter({ hasText: t.name });

    // 1. awaiting an age proof: the chip, the sentence, and both next steps (an adult also says yes for themselves).
    await page.goto('/grassroots/my-tournaments');
    await expect(card()).toBeVisible();
    await expect(card()).toContainText(te.team.name);
    await expect(card().locator('.tp-chip')).toHaveText('Awaiting age proof');
    await expect(card().locator('.tp-born')).toHaveText(expectedLine);
    await expect(card().getByText('We need to check your age proof before you can play.')).toBeVisible();
    await expect(card().getByRole('link', { name: 'Upload your age proof' })).toHaveAttribute('href', ageProofUrl(p.id));
    await expect(card().getByRole('link', { name: 'Review and say yes' })).toHaveAttribute('href', `/grassroots/my-tournaments/${p.id}/consent`);
    // The page never shows a date of birth or an age.
    const dob = dobForAge(25);
    await expect(page.locator('body')).not.toContainText(longDay(dob.iso));

    // 2. proof accepted: now waiting for the player's own yes.
    expect((await uploadAgeProof(p.account, p.id, proofPng())).status).toBe(200);
    const rev = await reviewer();
    expect((await approveProof(rev, p.id)).status).toBe(200);
    await page.reload();
    await expect(card().locator('.tp-chip')).toHaveText('Awaiting player');
    await expect(card().getByText('You need to say yes to playing in this tournament.')).toBeVisible();
    await expect(card().getByRole('link', { name: 'Upload your age proof' })).toHaveCount(0);
    await expect(card().getByRole('link', { name: 'Review and say yes' })).toBeVisible();
    await expect(card().locator('.tp-born')).toHaveText(expectedLine);

    // 3. said yes: cleared, no next step.
    expect((await selfConsent(p.account, p.id)).status).toBe(200);
    await page.reload();
    await expect(card().locator('.tp-chip')).toHaveText('Cleared');
    await expect(card().getByText('You’re cleared to play in this tournament.')).toBeVisible();
    await expect(card().getByRole('link')).toHaveCount(0);
    expect(await clearanceOf(te, p.id)).toBe('cleared');

    // 4. withdrew: the adult's own sentence, and no way to say yes again from here.
    const out = await api('POST', `/users/me/tournament-players/${p.id}/withdraw-consent`, { token: p.account.token });
    expect(out.status, JSON.stringify(out.body)).toBe(200);
    await page.reload();
    await expect(card().locator('.tp-chip')).toHaveText('Consent withdrawn');
    await expect(card().getByText('You withdrew your consent. Ask your team’s manager if you want to play again.')).toBeVisible();
    await expect(card().getByRole('link')).toHaveCount(0);

    // 5. too old for the tournament now: a sentence for the chip, still the date line, no next step.
    await db().tournament.update({ where: { id: t.id }, data: { maxAgeYears: 5 } });
    await page.reload();
    await expect(card().locator('.tp-chip')).toHaveText('Can’t play in this tournament');
    await expect(card().locator('.tp-born')).toHaveText(`You can play in this tournament if you were born on or after ${bornOnOrAfter(startIso, 5)}`);
    await expect(card().getByRole('link')).toHaveCount(0);
  });

  test('D4: an under-18: every clearance wording, and no "say yes" link (the guardian says yes)', async ({ page }) => {
    const { t, te, p } = await fixture(15);
    await webSignIn(page, p.account);
    const card = () => page.locator('li.tp-card').filter({ hasText: t.name });

    await page.goto('/grassroots/my-tournaments');
    await expect(card().locator('.tp-chip')).toHaveText('Awaiting age proof');
    await expect(card().getByRole('link', { name: 'Upload your age proof' })).toBeVisible();
    await expect(card().getByRole('link', { name: 'Review and say yes' })).toHaveCount(0);
    await expect(card().locator('.tp-born')).toContainText('You can play in this tournament if you were born on or after');

    // Proof accepted, guardian not yet asked: waiting for the guardian.
    expect((await uploadAgeProof(p.account, p.id, proofPng())).status).toBe(200);
    const rev = await reviewer();
    expect((await approveProof(rev, p.id)).status).toBe(200);
    await page.reload();
    await expect(card().locator('.tp-chip')).toHaveText('Awaiting guardian');
    await expect(card().getByText('We’ve emailed your guardian. You can play once they say yes.')).toBeVisible();
    await expect(card().getByRole('link')).toHaveCount(0);

    // The guardian says yes by the emailed link: cleared.
    const g = await guardianApproves(p);
    await page.reload();
    await expect(card().locator('.tp-chip')).toHaveText('Cleared');
    await expect(card().getByText('You’re cleared to play in this tournament.')).toBeVisible();
    expect(await clearanceOf(te, p.id)).toBe('cleared');

    // The guardian withdraws later: only the chip, no sentence of its own for a guardian's withdrawal.
    const w = await guardianWithdraw(g.withdrawToken);
    expect(w.status, JSON.stringify(w.body)).toBe(200);
    await page.reload();
    await expect(card().locator('.tp-chip')).toHaveText('Consent withdrawn');
    await expect(card().locator('.tn-meta')).toHaveCount(1); // only the team name line
    await expect(card().getByRole('link')).toHaveCount(0);
  });

  test('D5: the age proof page: the chooser, a photo goes up, the page says it is with staff, replacing deletes the old file', async ({ page }) => {
    const { p } = await fixture(25);
    await webSignIn(page, p.account);
    await page.goto(ageProofUrl(p.id));

    await expect(page.getByRole('heading', { name: 'Upload your age proof', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: '← My tournaments' })).toHaveAttribute('href', '/grassroots/my-tournaments');
    await expect(page.getByRole('heading', { name: 'What we accept' })).toBeVisible();
    await expect(page.getByText('A photo of any legal document that shows your name and date of birth, for example a passport, a birth certificate or a school ID.')).toBeVisible();
    await expect(page.getByText('JPG, PNG or WEBP, up to 5 MB. If your document is a PDF, take a screenshot or a photo of it.')).toBeVisible();
    await expect(page.getByText('Only Soccernity staff see it, and it is deleted once it has been checked.')).toBeVisible();
    await expect(page.getByText('Choose a photo of your document, or drop it here.')).toBeVisible();
    await expect(page.locator('#tp-file')).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp');
    const posts = watchUploads(page);

    // Choose, then remove: nothing was sent, nothing stored.
    const png = proofPng(80);
    const file = tempFile('my-passport.png', png);
    await choose(page, file);
    await expect(page.locator('.tp-file__name')).toHaveText('my-passport.png');
    await expect(page.locator('.tp-file__type')).toHaveText('PNG');
    await expect(page.locator('.tp-file .tn-meta')).toHaveText(`${Math.max(1, Math.round(png.length / 1024))} KB`);
    await page.getByRole('button', { name: 'Remove my-passport.png' }).click();
    await expect(page.getByText('Choose a photo of your document, or drop it here.')).toBeVisible();
    expect(posts).toEqual([]);
    expect((await row(p.id)).ageProofKey).toBeNull();

    // Choose again (the same file can be chosen twice) and send it, with the progress state shown while it is held.
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await page.route(/\/age-proof$/, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      await gate;
      await route.continue();
    });
    await choose(page, file);
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Uploading…' })).toBeDisabled();
    await expect(page.getByRole('status').filter({ hasText: /Uploading… \d+%/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove my-passport.png' })).toHaveCount(0);
    release();
    await expect(page.getByRole('heading', { name: 'We’ve got your document' })).toBeVisible();
    await expect(page.getByText('A member of staff will check it. We’ll tell you the result here.')).toBeVisible();
    await page.unroute(/\/age-proof$/);

    const first = await row(p.id);
    expect(first.ageProofStatus).toBe('submitted');
    expect(first.ageProofKey).toMatch(/^tournament-age-proof\/[^/]+\/[^/]+\.png$/);
    expect(first.ageProofKey).toContain(p.id);
    expect(first.ageProofKey).not.toContain('my-passport');
    expect((await storedIn(first.ageProofKey)).length).toBeGreaterThan(0);

    // Replace it: the old file is deleted once the new one is in place.
    await page.getByRole('button', { name: 'Upload a different file' }).click();
    await expect(page.getByText('Choose a photo of your document, or drop it here.')).toBeVisible();
    await choose(page, tempFile('second.png', proofPng(96)));
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'We’ve got your document' })).toBeVisible();
    await expect.poll(async () => (await row(p.id)).ageProofKey).not.toBe(first.ageProofKey);
    const second = await row(p.id);
    expect(second.ageProofStatus).toBe('submitted');
    expect((await storedIn(second.ageProofKey)).length).toBeGreaterThan(0);
    expect(await storedIn(first.ageProofKey)).toEqual([]);
    expect(posts.length).toBe(2);
  });

  test('D6: a JPEG, a WebP and a PNG are all accepted through the page', async ({ page }) => {
    const { p } = await fixture(25);
    await webSignIn(page, p.account);
    await page.goto(ageProofUrl(p.id));
    const seen: string[] = [];
    for (const [kind, ext, label] of [
      ['jpeg', 'jpg', 'JPG'],
      ['webp', 'webp', 'WEBP'],
      ['png', 'png', 'PNG'],
    ] as const) {
      const bytes = await image(kind);
      if (seen.length > 0) {
        await page.getByRole('button', { name: 'Upload a different file' }).click();
      }
      await choose(page, tempFile(`doc.${ext}`, bytes));
      await expect(page.locator('.tp-file__type')).toHaveText(label);
      await page.getByRole('button', { name: 'Upload', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'We’ve got your document' })).toBeVisible();
      await expect.poll(async () => (await row(p.id)).ageProofKey ?? '').toMatch(new RegExp(`\\.${ext}$`));
      seen.push(ext);
    }
    expect(seen).toEqual(['jpg', 'webp', 'png']);
  });

  test('D7: the page refuses a PDF, a too-large file and a non-photo before sending anything', async ({ page }) => {
    const { p } = await fixture(25);
    await webSignIn(page, p.account);
    await page.goto(ageProofUrl(p.id));
    const posts = watchUploads(page);

    // A PDF by its name and type: refused on the page, with the rule.
    await page.locator('#tp-file').setInputFiles(tempFile('scan.pdf', proofPdf()));
    await expect(problemLine(page)).toHaveText(`This file type can’t be used. ${FILE_RULE}`);
    await expect(page.getByText('Choose a photo of your document, or drop it here.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload', exact: true })).toHaveCount(0);

    // A text file with a plain name: the same.
    await page.locator('#tp-file').setInputFiles(tempFile('notes.txt', proofText()));
    await expect(problemLine(page)).toHaveText(`This file type can’t be used. ${FILE_RULE}`);

    // Over 5 MB: its own first words, the same rule.
    await page.locator('#tp-file').setInputFiles(tempFile('big.png', proofOversize()));
    await expect(problemLine(page)).toHaveText(`This file is too large. ${FILE_RULE}`);
    await expect(page.locator('.tp-file__name')).toHaveCount(0);

    // Choosing a good photo clears the line.
    await page.locator('#tp-file').setInputFiles(tempFile('ok.png', proofPng()));
    await expect(problemLine(page)).toHaveCount(0);
    await expect(page.locator('.tp-file__name')).toHaveText('ok.png');

    expect(posts, 'nothing is sent for a file the page can already see is wrong').toEqual([]);
    const after = await row(p.id);
    expect(after.ageProofKey).toBeNull();
    expect(after.ageProofStatus).toBe('none');
  });

  test('D8: the server refuses a text file named .png and a damaged PNG, in its own words, and stores nothing', async ({ page }) => {
    const { p } = await fixture(25);
    await webSignIn(page, p.account);
    await page.goto(ageProofUrl(p.id));
    const posts = watchUploads(page);

    // A text file that is called .png passes the page's own check (it goes by the name) and the server reads the bytes.
    await page.locator('#tp-file').setInputFiles(tempFile('fake.png', proofText()));
    await expect(page.locator('.tp-file__name')).toHaveText('fake.png');
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(problemLine(page)).toHaveText(`This file type can’t be used. ${FILE_RULE}`);
    expect(posts.length).toBe(1);
    // The button now reads "Try again", and sends the same file again.
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(problemLine(page)).toHaveText(`This file type can’t be used. ${FILE_RULE}`);
    expect(posts.length).toBe(2);

    // Remove, and send a PNG signature with nothing real behind it.
    await page.getByRole('button', { name: 'Remove fake.png' }).click();
    await page.locator('#tp-file').setInputFiles(tempFile('damaged.png', proofDamaged()));
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(problemLine(page)).toHaveText(`This file type can’t be used. ${FILE_DAMAGED}`);
    expect(posts.length).toBe(3);

    const after = await row(p.id);
    expect(after.ageProofKey, 'nothing was stored').toBeNull();
    expect(after.ageProofStatus).toBe('none');
    expect(after.ageProofSubmittedAt).toBeNull();

    // And a good photo after the refusals works.
    await page.getByRole('button', { name: 'Remove damaged.png' }).click();
    await choose(page, tempFile('real.png', proofPng()));
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'We’ve got your document' })).toBeVisible();
    expect((await row(p.id)).ageProofStatus).toBe('submitted');
  });

  test('D9: a dropped file is read the same way; a 413, a 500 and a lost connection each say their own line', async ({ page }) => {
    const { p } = await fixture(25);
    await webSignIn(page, p.account);
    await page.goto(ageProofUrl(p.id));
    const posts = watchUploads(page);

    // Drop a PDF on the drop zone.
    const dt = await page.evaluateHandle(() => {
      const d = new DataTransfer();
      d.items.add(new File(['%PDF-1.4'], 'dropped.pdf', { type: 'application/pdf' }));
      return d;
    });
    await page.locator('.tp-drop').dispatchEvent('drop', { dataTransfer: dt });
    await expect(problemLine(page)).toHaveText(`This file type can’t be used. ${FILE_RULE}`);

    // Drop a good photo: it is chosen like any other.
    const dt2 = await page.evaluateHandle(() => {
      const d = new DataTransfer();
      d.items.add(new File([new Uint8Array([1, 2, 3])], 'dropped.png', { type: 'image/png' }));
      return d;
    });
    await page.locator('.tp-drop').dispatchEvent('drop', { dataTransfer: dt2 });
    await expect(page.locator('.tp-file__name')).toHaveText('dropped.png');
    await page.getByRole('button', { name: 'Remove dropped.png' }).click();

    // The server's own 413 (a file that got past the page's check) reads as "too large".
    await choose(page, tempFile('ok.png', proofPng()));
    let mode: '413' | '500' | 'abort' | 'pass' = '413';
    await page.route(/\/age-proof$/, async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      if (mode === '413') return route.fulfill({ status: 413, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify({ message: 'File too large' }) });
      if (mode === '500') return route.fulfill({ status: 500, headers: cors, body: '' });
      if (mode === 'abort') return route.abort('failed');
      return route.continue();
    });
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(problemLine(page)).toHaveText(`This file is too large. ${FILE_RULE}`);
    mode = '500';
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(problemLine(page)).toHaveText('Couldn\'t upload your document (500).');
    mode = 'abort';
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(problemLine(page)).toHaveText('Couldn\'t reach the Soccernity server.');
    expect((await row(p.id)).ageProofKey).toBeNull();
    // The same file goes through once the server is back.
    mode = 'pass';
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'We’ve got your document' })).toBeVisible();
    expect((await row(p.id)).ageProofStatus).toBe('submitted');
    expect(posts.length).toBe(4);
  });

  test('D10: a rejected proof shows the fixed sentence for each reason code, never the reviewer note, and can be replaced', async ({ page }) => {
    const { t, te, p } = await fixture(25);
    const rev = await reviewer();
    await webSignIn(page, p.account);
    const note = 'staff only note about the passport';
    let n = 0;
    for (const [code, sentence] of Object.entries(SENTENCES)) {
      n += 1;
      expect((await uploadAgeProof(p.account, p.id, proofPng(60 + n))).status).toBe(200);
      const res = await rejectProof(rev, p.id, code, `${note} ${code}`);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      const mine = await api('GET', '/users/me/tournament-players', { token: p.account.token });
      const item = (mine.body.items as any[]).find((i) => i.id === p.id);
      expect(item.ageProofStatus).toBe('rejected');
      expect(item.ageProofRejectReason).toBe(code);
      expect(item.ageProofRejectSentence).toBe(sentence);
      expect(JSON.stringify(mine.body)).not.toContain('staff only note');

      await page.goto(ageProofUrl(p.id));
      const box = page.getByRole('alert').filter({ hasText: 'We couldn’t accept your document' });
      await expect(box).toBeVisible();
      await expect(box.locator('.tn-error')).toHaveText(sentence);
      await expect(page.locator('body')).not.toContainText('staff only note');
      await expect(page.getByRole('heading', { name: 'We’ve got your document' })).toHaveCount(0);
      expect((await row(p.id)).ageProofKey, 'the file is deleted after the decision').toBeNull();

      // On My tournaments the card still asks for a proof, and carries no reviewer words.
      await page.goto('/grassroots/my-tournaments');
      const card = page.locator('li.tp-card').filter({ hasText: t.name });
      await expect(card.locator('.tp-chip')).toHaveText('Awaiting age proof');
      await expect(card).not.toContainText('staff only note');
    }
    // "Upload a new one" opens the chooser; the new file replaces the rejection.
    await page.goto(ageProofUrl(p.id));
    await page.getByRole('button', { name: 'Upload a new one' }).click();
    await choose(page, tempFile('again.png', proofPng()));
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'We’ve got your document' })).toBeVisible();
    const again = await row(p.id);
    expect(again.ageProofStatus).toBe('submitted');
    expect(again.ageProofRejectReason).toBeNull();
    expect(await clearanceOf(te, p.id)).toBe('awaiting_age_proof');
  });

  test('D11: an accepted proof: the page says so and offers no uploader; the API answers 409 with the code wording', async ({ page }) => {
    const { p } = await fixture(25);
    const rev = await reviewer();
    expect((await uploadAgeProof(p.account, p.id, proofPng())).status).toBe(200);
    const before = await row(p.id);
    expect((await approveProof(rev, p.id)).status).toBe(200);
    const done = await row(p.id);
    expect(done.ageProofStatus).toBe('approved');
    expect(done.ageProofKey, 'the document is deleted once it has been checked').toBeNull();
    expect(await storedIn(before.ageProofKey)).toEqual([]);

    await webSignIn(page, p.account);
    await page.goto(ageProofUrl(p.id));
    await expect(page.getByRole('heading', { name: 'Your age proof is approved' })).toBeVisible();
    await expect(page.getByText('We’ve deleted your document. You don’t need to do anything else for this step.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Choose a file' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Upload a different file' })).toHaveCount(0);

    const again = await uploadAgeProof(p.account, p.id, proofPng());
    expect(again.status).toBe(409);
    expect(again.body.message).toBe(ACCEPTED);
    expect((await row(p.id)).ageProofStatus).toBe('approved');
    expect((await row(p.id)).ageProofKey).toBeNull();
  });

  test('D12: a page left open while the proof was accepted, or consent withdrawn, shows the server words and stores nothing', async ({ page }) => {
    const rev = await reviewer();
    // (a) accepted behind the page's back
    const a = await fixture(25);
    await webSignIn(page, a.p.account);
    await page.goto(ageProofUrl(a.p.id));
    await choose(page, tempFile('late.png', proofPng()));
    expect((await uploadAgeProof(a.p.account, a.p.id, proofPng())).status).toBe(200);
    expect((await approveProof(rev, a.p.id)).status).toBe(200);
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(problemLine(page)).toHaveText(ACCEPTED);
    expect((await row(a.p.id)).ageProofStatus).toBe('approved');
    expect((await row(a.p.id)).ageProofKey).toBeNull();

    // (b) consent withdrawn behind the page's back (an adult withdraws): the route is closed.
    const b = await fixture(25);
    expect((await selfConsent(b.p.account, b.p.id)).status).toBe(200);
    await page.context().clearCookies();
    await webSignIn(page, b.p.account);
    await page.goto(ageProofUrl(b.p.id));
    await choose(page, tempFile('late2.png', proofPng()));
    const out = await api('POST', `/users/me/tournament-players/${b.p.id}/withdraw-consent`, { token: b.p.account.token });
    expect(out.status).toBe(200);
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(problemLine(page)).toHaveText(NOT_NOW);
    expect((await row(b.p.id)).ageProofKey).toBeNull();
    expect((await row(b.p.id)).ageProofStatus).toBe('none');
    // Opened fresh now, the page has nothing to do and goes back to the list.
    await page.goto(ageProofUrl(b.p.id));
    await expect(page).toHaveURL(/\/grassroots\/my-tournaments$/);
    await expect(page.getByRole('heading', { name: 'My tournaments' })).toBeVisible();
  });

  test('D13: another person\'s registration, or one that does not exist: the page goes back to the list; the API says Not found', async ({ page }) => {
    const a = await fixture(25);
    const stranger = await fixture(25);
    await webSignIn(page, stranger.p.account);
    for (const id of [a.p.id, randomUUID(), 'not-a-uuid']) {
      await page.goto(ageProofUrl(id));
      await expect(page).toHaveURL(/\/grassroots\/my-tournaments$/);
      await expect(page.getByRole('heading', { name: 'My tournaments' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Upload your age proof' })).toHaveCount(0);
    }
    // The API: the same answer for someone else's id and for an unknown one, and nothing was stored for the owner.
    const other = await uploadAgeProof(stranger.p.account, a.p.id, proofPng());
    expect(other.status).toBe(404);
    expect(other.body.message).toBe('Not found');
    const unknown = await uploadAgeProof(stranger.p.account, randomUUID(), proofPng());
    expect(unknown.status).toBe(404);
    expect((await row(a.p.id)).ageProofKey).toBeNull();
    expect((await row(a.p.id)).ageProofStatus).toBe('none');
    // The stranger's own list holds only their own registration.
    const mine = await api('GET', '/users/me/tournament-players', { token: stranger.p.account.token });
    expect((mine.body.items as any[]).map((i) => i.id)).toEqual([stranger.p.id]);
  });

  test('D14: the upload route: every refusal status and word, nothing stored, an earlier file kept', async () => {
    const { p } = await fixture(25);
    const none = async () => {
      const r = await row(p.id);
      expect(r.ageProofKey).toBeNull();
      expect(r.ageProofStatus).toBe('none');
    };
    const pdf = await uploadAgeProof(p.account, p.id, proofPdf(), 'scan.pdf', 'application/pdf');
    expect(pdf.status).toBe(400);
    expect(pdf.body.message).toBe(FILE_RULE);
    await none();
    // The declared type and name are not trusted: a PDF that says it is a PNG, and text that says it is a JPEG.
    const lie = await uploadAgeProof(p.account, p.id, proofPdf(), 'scan.png', 'image/png');
    expect(lie.status).toBe(400);
    expect(lie.body.message).toBe(FILE_RULE);
    const text = await uploadAgeProof(p.account, p.id, proofText(), 'a.jpg', 'image/jpeg');
    expect(text.status).toBe(400);
    expect(text.body.message).toBe(FILE_RULE);
    const empty = await uploadAgeProof(p.account, p.id, Buffer.alloc(0), 'empty.png', 'image/png');
    expect(empty.status).toBe(400);
    expect(empty.body.message).toBe(FILE_RULE);
    const damaged = await uploadAgeProof(p.account, p.id, proofDamaged(), 'x.png', 'image/png');
    expect(damaged.status).toBe(400);
    expect(damaged.body.message).toBe(FILE_DAMAGED);
    await none();
    const big = await uploadAgeProof(p.account, p.id, proofOversize(), 'big.png', 'image/png');
    expect(big.status).toBe(413);
    await none();

    // A part with the wrong field name, and an extra text field: the route takes one file part and nothing else.
    const wrongName = new FormData();
    wrongName.append('document', new Blob([new Uint8Array(proofPng())], { type: 'image/png' }), 'x.png');
    const w = await fetch(`${URLS.api}/users/me/tournament-players/${p.id}/age-proof`, { method: 'POST', headers: { authorization: `Bearer ${p.account.token}` }, body: wrongName });
    expect(w.status).toBe(400);
    const extra = new FormData();
    extra.append('note', 'hello');
    extra.append('file', new Blob([new Uint8Array(proofPng())], { type: 'image/png' }), 'x.png');
    const e = await fetch(`${URLS.api}/users/me/tournament-players/${p.id}/age-proof`, { method: 'POST', headers: { authorization: `Bearer ${p.account.token}` }, body: extra });
    expect(e.status).toBe(400);
    await none();

    // A good file works (status code and body), then a refusal leaves that file exactly as it was.
    const ok = await uploadAgeProof(p.account, p.id, proofPng());
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ ageProofStatus: 'submitted' });
    const kept = await row(p.id);
    expect(kept.ageProofStatus).toBe('submitted');
    const refused = await uploadAgeProof(p.account, p.id, proofPdf(), 'scan.pdf', 'application/pdf');
    expect(refused.status).toBe(400);
    const same = await row(p.id);
    expect(same.ageProofKey).toBe(kept.ageProofKey);
    expect((await storedIn(kept.ageProofKey)).length).toBeGreaterThan(0);
    const bigAgain = await uploadAgeProof(p.account, p.id, proofOversize(), 'big.png', 'image/png');
    expect(bigAgain.status).toBe(413);
    expect((await row(p.id)).ageProofKey).toBe(kept.ageProofKey);

    // JPEG and WebP, real ones.
    for (const [kind, ext, type] of [
      ['jpeg', 'jpg', 'image/jpeg'],
      ['webp', 'webp', 'image/webp'],
    ] as const) {
      const res = await uploadAgeProof(p.account, p.id, await image(kind), `d.${ext}`, type);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect((await row(p.id)).ageProofKey).toMatch(new RegExp(`\\.${ext}$`));
    }
    // Replacing deleted the PNG.
    expect(await storedIn(kept.ageProofKey)).toEqual([]);
  });

  test('D15: the route closes when it should: consent withdrawn 403 with the code words, a minor whose guardian is not confirmed 403 with its code', async () => {
    // Withdrawn consent: the player is no longer waiting for a proof.
    const a = await fixture(25);
    expect((await selfConsent(a.p.account, a.p.id)).status).toBe(200);
    const out = await api('POST', `/users/me/tournament-players/${a.p.id}/withdraw-consent`, { token: a.p.account.token });
    expect(out.status).toBe(200);
    const closed = await uploadAgeProof(a.p.account, a.p.id, proofPng());
    expect(closed.status).toBe(403);
    expect(closed.body.message).toBe(NOT_NOW);
    expect((await row(a.p.id)).ageProofKey).toBeNull();

    // A minor whose guardian has not confirmed (a restricted-pending account).
    const m = await fixture(15);
    await db().guardian.update({ where: { minorUserId: m.p.account.userId }, data: { consentStatus: 'pending' } });
    const restricted = await uploadAgeProof(m.p.account, m.p.id, proofPng());
    expect(restricted.status).toBe(403);
    expect(restricted.body.code).toBe(PENDING_CODE);
    const after = await row(m.p.id);
    expect(after.ageProofKey).toBeNull();
    expect(after.ageProofStatus).toBe('none');
    // Once the guardian has confirmed, the same account can upload.
    await db().guardian.update({ where: { minorUserId: m.p.account.userId }, data: { consentStatus: 'confirmed' } });
    expect((await uploadAgeProof(m.p.account, m.p.id, proofPng())).status).toBe(200);
  });

  test('D16: a minor signs in on their own device and uploads; a restricted-pending minor is refused with the server words', async ({ page }) => {
    const { p } = await fixture(15);
    await webSignIn(page, p.account);
    await page.goto(ageProofUrl(p.id));
    await expect(page.getByRole('heading', { name: 'Upload your age proof', level: 1 })).toBeVisible();
    await choose(page, tempFile('school-id.png', proofPng()));
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'We’ve got your document' })).toBeVisible();
    const done = await row(p.id);
    expect(done.ageProofStatus).toBe('submitted');
    expect(done.userId).toBe(p.account.userId);

    // A second minor signed in; the guardian's confirmation is taken away while the page is open.
    const q = await fixture(15);
    await page.context().clearCookies();
    await webSignIn(page, q.p.account);
    await page.goto(ageProofUrl(q.p.id));
    await choose(page, tempFile('school-id2.png', proofPng()));
    await db().guardian.update({ where: { minorUserId: q.p.account.userId }, data: { consentStatus: 'pending' } });
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(problemLine(page)).toHaveText('This account is awaiting guardian consent and cannot access this feature yet.');
    const stopped = await row(q.p.id);
    expect(stopped.ageProofKey).toBeNull();
    expect(stopped.ageProofStatus).toBe('none');
    await expect(page.getByRole('heading', { name: 'We’ve got your document' })).toHaveCount(0);
  });

  test('D17: at 390px both pages fit the screen, with 44px tap targets', async ({ page }) => {
    const { t, p } = await fixture(25);
    await page.setViewportSize({ width: 390, height: 844 });
    await webSignIn(page, p.account);

    await page.goto('/grassroots/my-tournaments');
    await expect(page.locator('li.tp-card').filter({ hasText: t.name })).toBeVisible();
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.grassroots-btn, .roster-button')).toBeGreaterThanOrEqual(44);

    await page.goto(ageProofUrl(p.id));
    await expect(page.getByRole('button', { name: 'Choose a file' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.grassroots-btn, .roster-button')).toBeGreaterThanOrEqual(44);

    // The file card, with a long name, and a refusal line.
    await page.locator('#tp-file').setInputFiles(tempFile('a-very-long-document-file-name-that-could-push-the-card-wider-than-the-phone-screen.png', proofText()));
    await expect(page.locator('.tp-file__name')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(problemLine(page)).toBeVisible();
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.grassroots-btn, .roster-button')).toBeGreaterThanOrEqual(44);

    // Submitted, rejected and accepted states too.
    await page.getByRole('button', { name: 'Remove a-very-long-document-file-name-that-could-push-the-card-wider-than-the-phone-screen.png' }).click();
    await choose(page, tempFile('ok.png', proofPng()));
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'We’ve got your document' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    const rev = await reviewer();
    expect((await rejectProof(rev, p.id, 'dob_mismatch')).status).toBe(200);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Upload a new one' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    expect(await smallestTapHeight(page, '.grassroots-btn, .roster-button')).toBeGreaterThanOrEqual(44);
  });

  test('D18: the document is never kept in the browser: no storage entry, no object URL, no request to the object store', async ({ page }) => {
    const { p } = await fixture(25);
    await webSignIn(page, p.account);
    const hosts = new Set<string>();
    page.on('request', (r) => hosts.add(new URL(r.url()).host));
    await page.addInitScript(() => {
      const w = window as unknown as { __made: string[] };
      w.__made = [];
      const make = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (b: Blob | MediaSource) => {
        const u = make(b);
        w.__made.push(u);
        return u;
      };
    });
    await page.goto(ageProofUrl(p.id));
    await choose(page, tempFile('kept.png', proofPng()));
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'We’ve got your document' })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __made: string[] }).__made)).toEqual([]);
    const stored = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage } }));
    expect(stored).not.toContain('kept.png');
    expect(stored).not.toContain('blob:');
    expect(await page.evaluate(async () => (await indexedDB.databases?.())?.map((d) => d.name) ?? [])).not.toContain('age-proof');
    expect([...hosts].some((h) => h.includes(new URL(FAKE_MEDIA.storage).host)), 'the page never talks to the object store').toBe(false);
  });
});
