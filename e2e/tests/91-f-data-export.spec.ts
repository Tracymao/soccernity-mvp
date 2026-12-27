import { test, expect, type Page } from '@playwright/test';
import { allEmails, api, db, dobForAge, emailsFor, loginViaUi, verifiedAccount, type Verified } from '../support/helpers';
import { USER_PASSWORD, URLS } from '../support/stack';
import { MOBILE, expectInsideViewport, expectNoSidewaysScroll } from '../support/q4-account';
import {
  authenticatorCode,
  exportFile,
  exportReady,
  expireExportFile,
  latestExportRow,
  setExportStatus,
  turnOnAuthenticator,
  waitingMinorAccount,
} from '../support/q4-account';

// Q4: "Download my data" end to end (B-060, Decision Log #472 (g); the data-export module README; the December rows: pending
// follow requests are in the file, a declined or approved request is not, a message deleted for everyone is not).
// Spec 40 drives the page once with stubbed answers for the busy and failed states. This spec drives the same states against
// the real server where the server can be put in them (a request row moved by the database, a finished file moved past its
// 7 days) and says so where it uses a stand-in.
//
// Time and database WORKAROUNDS are labelled where used: the 7 days of a ready file (expiresAt), a build that failed or
// never finished (status), and the two-minute wait of the page's own check (Playwright's clock).

const PAGE = '/settings/privacy/download-data';
const password = (page: Page) => page.getByLabel('Password', { exact: true });

async function signIn(page: Page, email: string): Promise<void> {
  await loginViaUi(page, email);
  await expect(page).not.toHaveURL(/\/login/);
}
async function openPage(page: Page, who: { email: string }): Promise<void> {
  await signIn(page, who.email);
  await page.goto(PAGE);
}
async function fillAndPrepare(page: Page, pw = USER_PASSWORD): Promise<void> {
  await password(page).fill(pw);
  await page.getByRole('button', { name: 'Prepare my file' }).click();
}
/** Presses Download file and returns the saved file, parsed. */
async function downloadFromPage(page: Page): Promise<{ name: string; file: any; text: string }> {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download file' }).click()]);
  const fs = await import('fs');
  const text = fs.readFileSync((await download.path()) as string, 'utf8');
  return { name: download.suggestedFilename(), file: JSON.parse(text), text };
}
async function exportRows(userId: string): Promise<number> {
  return db().dataExportRequest.count({ where: { userId } });
}

test.describe('Download my data (Q4)', () => {
  test('f1: signed out the page asks to log in, and the three routes refuse a caller with no sign-in', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.getByText('Log in to manage your privacy settings.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Log in', exact: true }).last()).toHaveAttribute('href', '/login');
    await expect(page.getByRole('heading', { name: 'Download my data' })).toHaveCount(0);
    expect((await api('POST', '/users/me/data-export', { body: { password: USER_PASSWORD } })).status).toBe(401);
    expect((await api('GET', '/users/me/data-export/latest')).status).toBe(401);
    expect((await api('GET', '/users/me/data-export/00000000-0000-4000-8000-000000000000/download')).status).toBe(401);
  });

  test('f2: the empty state: the form, its wording, the disabled button, keyboard order, and a wrong password changes nothing', async ({ page }) => {
    const who = await verifiedAccount('f2', 30);
    await openPage(page, who);
    await expect(page.getByRole('heading', { name: 'Download my data' })).toBeVisible();
    await expect(
      page.getByText(
        'Get a copy of your own Soccernity data: your profile, posts, comments, follows and the messages you sent. It also includes your competition entries, predictions and results.',
      ),
    ).toBeVisible();
    await expect(page.getByText('Enter your password to continue.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Prepare my file' })).toBeDisabled();
    await expect(page.getByRole('link', { name: 'Back to Privacy' })).toHaveAttribute('href', '/settings/privacy');
    await expect(page.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/settings/privacy');
    expect((await api('GET', '/users/me/data-export/latest', { token: who.token })).body).toEqual({ status: 'none' });

    // Keyboard: the password box, then the button once there is a password, then Cancel.
    await password(page).focus();
    await page.keyboard.type('wrong-password-123');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Prepare my file' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Cancel' })).toBeFocused();

    // Wrong password (Enter in the box): the message, the box keeps its text, takes focus back and is marked invalid.
    await password(page).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('That password isn’t right. Check it and try again.')).toBeVisible();
    await expect(password(page)).toHaveValue('wrong-password-123');
    await expect(password(page)).toBeFocused();
    await expect(password(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Enter your password to continue.')).toHaveCount(0);
    // Nothing was started, on the screen or in the data.
    await expect(page.getByRole('heading', { name: 'Preparing your file' })).toHaveCount(0);
    expect(await exportRows(who.userId)).toBe(0);
    const direct = await api('POST', '/users/me/data-export', { token: who.token, body: { password: 'wrong-password-123' } });
    expect(direct.status).toBe(403);
    expect(direct.body.code).toBe('wrong_password');
    expect(await exportRows(who.userId)).toBe(0);
    // Typing again clears the message.
    await password(page).fill('x');
    await expect(page.getByText('That password isn’t right. Check it and try again.')).toHaveCount(0);
    await expect(page.getByText('Enter your password to continue.')).toBeVisible();
    // Cancel leaves for Privacy and starts nothing.
    await page.getByRole('link', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(/\/settings\/privacy$/);
    expect(await exportRows(who.userId)).toBe(0);
  });

  test('f3: loading and load-error states: "Checking your data export…", then "Try again" (the check is held back or fails in the browser)', async ({ page }) => {
    const who = await verifiedAccount('f3', 30);
    await signIn(page, who.email);
    // Held back (the real answer, late): the loading line shows first.
    await page.route('**/users/me/data-export/latest', async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
    await page.goto(PAGE);
    await expect(page.getByRole('status').filter({ hasText: 'Checking your data export…' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Download my data' })).toBeVisible();
    await page.unroute('**/users/me/data-export/latest');
    // Failing (stub): the message with Try again and Back to Privacy.
    await page.route('**/users/me/data-export/latest', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ statusCode: 500, message: 'x' }) }),
    );
    await page.goto(PAGE);
    await expect(page.getByRole('alert')).toHaveText('Couldn’t check your data export. Please try again shortly.');
    await expect(page.getByRole('link', { name: 'Back to Privacy' })).toHaveAttribute('href', '/settings/privacy');
    await page.unroute('**/users/me/data-export/latest');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Download my data' })).toBeVisible();
  });

  test('f4: a real export of an account with posts, comments, follows, requests and messages: the file holds the person\'s own data and nothing else', async ({ page }) => {
    test.setTimeout(150_000);
    const me = await verifiedAccount('f4', 30);
    const other = await verifiedAccount('f4x', 30);
    const kidWaiting = await verifiedAccount('f4k', 15);
    const kidApproved = await verifiedAccount('f4k', 15);
    const kidDeclined = await verifiedAccount('f4k', 15);
    const MY_POST_1 = `QA f4 first post ${Date.now().toString(36)}`;
    const MY_POST_2 = `QA f4 second post ${Date.now().toString(36)}`;
    const THEIR_POST = `QA f4 other person's post ${Date.now().toString(36)}`;
    const MY_COMMENT = `QA f4 my comment ${Date.now().toString(36)}`;
    const SENT_KEPT = `QA f4 message kept ${Date.now().toString(36)}`;
    const SENT_DELETED = `QA f4 message deleted for everyone ${Date.now().toString(36)}`;
    const THEIR_REPLY = `QA f4 reply from the other person ${Date.now().toString(36)}`;

    for (const text of [MY_POST_1, MY_POST_2]) expect((await api('POST', '/posts', { token: me.token, body: { contentText: text } })).status).toBeLessThan(300);
    const theirPost = await api('POST', '/posts', { token: other.token, body: { contentText: THEIR_POST } });
    expect(theirPost.status).toBeLessThan(300);
    expect((await api('POST', `/posts/${theirPost.body.id}/comments`, { token: me.token, body: { contentText: MY_COMMENT } })).status).toBeLessThan(300);

    // Follows: one adult (a follow), three accounts under 18 (a request each): one waits, one is approved, one is declined.
    expect((await api('POST', `/users/${other.userId}/follow`, { token: me.token })).body).toMatchObject({ following: true });
    for (const kid of [kidWaiting, kidApproved, kidDeclined]) {
      const asked = await api('POST', `/users/${kid.userId}/follow`, { token: me.token });
      expect(asked.status).toBe(200);
      expect(asked.body).toMatchObject({ following: false, requested: true });
    }
    for (const [kid, answer] of [[kidApproved, 'approve'], [kidDeclined, 'decline']] as const) {
      const list = await api('GET', '/users/me/follow-requests', { token: kid.token });
      expect(list.body.items).toHaveLength(1);
      expect((await api('POST', `/users/me/follow-requests/${list.body.items[0].id}/${answer}`, { token: kid.token })).status).toBeLessThan(300);
    }

    // Messages: two sent (one then deleted for everyone), one received.
    const convo = await api('POST', '/conversations', { token: me.token, body: { recipientId: other.userId } });
    expect(convo.status).toBeLessThan(300);
    const kept = await api('POST', `/conversations/${convo.body.id}/messages`, { token: me.token, body: { contentText: SENT_KEPT } });
    const deleted = await api('POST', `/conversations/${convo.body.id}/messages`, { token: me.token, body: { contentText: SENT_DELETED } });
    expect(kept.status).toBeLessThan(300);
    expect((await api('POST', `/conversations/${convo.body.id}/messages`, { token: other.token, body: { contentText: THEIR_REPLY } })).status).toBeLessThan(300);
    expect((await api('DELETE', `/conversations/${convo.body.id}/messages/${deleted.body.id}?scope=everyone`, { token: me.token })).status).toBeLessThan(300);

    // The person asks on the page.
    const emailsBefore = emailsFor(me.email).length;
    await openPage(page, me);
    await fillAndPrepare(page);
    await expect(page.getByRole('heading', { name: 'Preparing your file' })).toBeVisible();
    await expect(page.getByText('This can take a few minutes.')).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Preparing your file' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/settings/privacy');
    await expect(page.getByRole('heading', { name: 'Your file is ready' })).toBeVisible({ timeout: 40_000 });
    await expect(page.getByText('Your data is ready to download as a JSON file.')).toBeVisible();
    await expect(page.getByText('The file contains your personal data. Keep it somewhere safe and don’t share it.')).toBeVisible();
    await expect(page.getByText(/^The download only works for a limited time\. Available until /)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to Privacy' })).toHaveAttribute('href', '/settings/privacy');

    // The row and its dates.
    const row = await latestExportRow(me.userId);
    expect(row.status).toBe('ready');
    expect(row.fileKey).toBe(`data-export/${me.userId}/${row.id}.json`);
    const days = (new Date(row.expiresAt).getTime() - new Date(row.readyAt).getTime()) / 86_400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThan(7.01);

    const { name, file, text } = await downloadFromPage(page);
    expect(name).toBe('soccernity-data-export.json');
    expect(Object.keys(file).sort()).toEqual(
      ['comments', 'competitionEntries', 'format', 'formatVersion', 'following', 'generatedAt', 'pendingFollowRequests', 'posts', 'profile', 'sentMessages', 'tournaments'].sort(),
    );
    expect(file.format).toBe('soccernity-data-export');
    expect(file.formatVersion).toBe(1);
    expect(Number.isNaN(Date.parse(file.generatedAt))).toBe(false);
    // Profile: the person's own, with the date of birth as the owner gave it.
    expect(file.profile.id).toBe(me.userId);
    expect(file.profile.email).toBe(me.email.toLowerCase());
    expect(String(file.profile.username).toLowerCase()).toBe(me.username.toLowerCase());
    expect(String(file.profile.dateOfBirth)).toContain(dobForAge(30).year);
    expect(file.profile.isMinor).toBe(false);
    // Posts, comments.
    expect(file.posts.map((p: any) => p.contentText).sort()).toEqual([MY_POST_1, MY_POST_2].sort());
    expect(file.comments.map((c: any) => c.contentText)).toEqual([MY_COMMENT]);
    expect(text).not.toContain(THEIR_POST);
    // Follows: the adult and the approved child; the waiting request alone is in pendingFollowRequests; the declined one is nowhere.
    expect(file.following.map((f: any) => f.id).sort()).toEqual([other.userId, kidApproved.userId].sort());
    expect(file.pendingFollowRequests.map((f: any) => f.id)).toEqual([kidWaiting.userId]);
    for (const f of [...file.following, ...file.pendingFollowRequests]) {
      expect(Object.keys(f).sort()).toEqual(['id', 'publicName']);
      expect(String(f.publicName).length).toBeGreaterThan(0);
    }
    expect(text).not.toContain(kidDeclined.userId);
    // Messages: the one kept; not the one deleted for everyone; not the other person's reply.
    expect(file.sentMessages.map((m: any) => m.contentText)).toEqual([SENT_KEPT]);
    expect(text).not.toContain(SENT_DELETED);
    expect(text).not.toContain(THEIR_REPLY);
    // Nothing secret and nothing of anyone else's.
    expect(text).not.toMatch(/passwordHash|argon2|backupCode|twoFactorSecret|refreshToken/i);
    for (const x of [other, kidWaiting, kidApproved, kidDeclined]) expect(text).not.toContain(x.email.toLowerCase());
    expect(text).not.toContain(kidWaiting.guardianEmail!.toLowerCase());
    // No email goes out about it.
    await new Promise((r) => setTimeout(r, 1000));
    expect(emailsFor(me.email).length).toBe(emailsBefore);
    // Coming back later lands on Ready, not on the form.
    await page.goto(PAGE);
    await expect(page.getByRole('heading', { name: 'Your file is ready' })).toBeVisible();
  });

  test('f5: one request per 24 hours: the API and the page say so; a finished file past its 7 days reads as none and a new request is still refused', async ({ page }) => {
    const who = await verifiedAccount('f5', 30);
    const id = await exportReady(who.token, who.userId);
    expect(await exportRows(who.userId)).toBe(1);

    // The API: coded 429, no number in the words, no second row.
    const again = await api('POST', '/users/me/data-export', { token: who.token, body: { password: USER_PASSWORD } });
    expect(again.status).toBe(429);
    expect(again.body.code).toBe('too_many_requests');
    expect(again.body.message).not.toMatch(/\d/);
    expect(await exportRows(who.userId)).toBe(1);

    // TIME WORKAROUND: the file's 7 days are over. The request is still inside its 24 hours.
    await expireExportFile(id);
    expect((await api('GET', '/users/me/data-export/latest', { token: who.token })).body).toEqual({ status: 'none' });
    const gone = await exportFile(who.token, id);
    expect(gone.status).toBe(410);
    expect(gone.body.code).toBe('data_export_expired');

    // The page offers the form again; asking gets the real refusal and its screen.
    await openPage(page, who);
    await expect(page.getByRole('heading', { name: 'Download my data' })).toBeVisible();
    await fillAndPrepare(page);
    await expect(page.getByRole('heading', { name: 'You’ve asked too many times' })).toBeVisible();
    await expect(page.getByText('You can ask for a copy of your data again later.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Preparing your file' })).toHaveCount(0);
    expect(await exportRows(who.userId)).toBe(1);
    await page.getByRole('link', { name: 'Back to Privacy' }).click();
    await expect(page).toHaveURL(/\/settings\/privacy$/);
  });

  test('f6: a file that runs out while the page is open: Download says so, "Prepare my file" goes back to the form', async ({ page }) => {
    const who = await verifiedAccount('f6', 30);
    const id = await exportReady(who.token, who.userId);
    await openPage(page, who);
    await expect(page.getByRole('heading', { name: 'Your file is ready' })).toBeVisible();
    await expireExportFile(id); // TIME WORKAROUND, after the page has loaded the ready screen
    await page.getByRole('button', { name: 'Download file' }).click();
    await expect(page.getByRole('heading', { name: 'This file isn’t available any more' })).toBeVisible();
    await expect(page.getByText('Ask for a new copy of your data.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to Privacy' })).toHaveAttribute('href', '/settings/privacy');
    await page.getByRole('button', { name: 'Prepare my file' }).click();
    await expect(page.getByRole('heading', { name: 'Download my data' })).toBeVisible();
    await expect(password(page)).toHaveValue('');
  });

  test('f7: a build that failed: its screen, "Try again" goes to the form, and a failed request does not use up the day', async ({ page }) => {
    test.setTimeout(120_000);
    const who = await verifiedAccount('f7', 30);
    const id = await exportReady(who.token, who.userId);
    await setExportStatus(id, 'failed'); // DATABASE WORKAROUND: the server only gets here when building the file breaks
    const latest = await api('GET', '/users/me/data-export/latest', { token: who.token });
    expect(latest.body.status).toBe('failed');
    expect(latest.body.id).toBe(id);
    expect((await exportFile(who.token, id)).status).toBe(409);

    await openPage(page, who);
    await expect(page.getByRole('heading', { name: 'We couldn’t prepare your file' })).toBeVisible();
    await expect(page.getByText('Something went wrong. Try again.')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Download my data' })).toBeVisible();
    await fillAndPrepare(page);
    await expect(page.getByRole('heading', { name: 'Preparing your file' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your file is ready' })).toBeVisible({ timeout: 40_000 });
    expect(await exportRows(who.userId)).toBe(2);
  });

  test('f8: a build that has not finished: the preparing screen, Cancel keeps the file coming, and after two minutes the page says it is still preparing', async ({ page }) => {
    test.setTimeout(120_000);
    const who = await verifiedAccount('f8', 30);
    const id = await exportReady(who.token, who.userId);
    await setExportStatus(id, 'preparing'); // DATABASE WORKAROUND: a build that never finishes
    await signIn(page, who.email);
    await page.clock.install(); // the page's own two-minute wait is moved on by Playwright's clock
    // While the clock is moved on, the page's own 5-second checks would find the (real) answer and put the screen back to
    // "preparing" a moment after "still preparing" shows; they are refused here, and let through again for "Check again".
    let holdChecks = false;
    await page.route('**/users/me/data-export/latest', (route) => (holdChecks ? route.abort() : route.continue()));
    await page.goto(PAGE);
    await expect(page.getByRole('heading', { name: 'Preparing your file' })).toBeVisible();
    await expect(page.getByText('This can take a few minutes.')).toBeVisible();
    await expect(page.getByText('Preparing…')).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Preparing your file' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to Privacy' })).toHaveAttribute('href', '/settings/privacy');
    await expect(page.getByRole('button', { name: 'Check again' })).toHaveCount(0);

    holdChecks = true;
    await page.clock.fastForward(125_000);
    await expect(page.getByText('Your file is still being prepared. It can take a few minutes. You can check again, or come back later.')).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    // Check again while it is still preparing: back to the preparing screen.
    holdChecks = false;
    await page.getByRole('button', { name: 'Check again' }).click();
    await expect(page.getByRole('progressbar', { name: 'Preparing your file' })).toBeVisible();
    // It fails meanwhile: the next check shows the failed screen.
    await setExportStatus(id, 'failed');
    holdChecks = true;
    await page.clock.fastForward(125_000);
    await expect(page.getByRole('button', { name: 'Check again' })).toBeVisible();
    holdChecks = false;
    await page.getByRole('button', { name: 'Check again' }).click();
    await expect(page.getByRole('heading', { name: 'We couldn’t prepare your file' })).toBeVisible();
  });

  test('f9: Cancel on the preparing screen leaves for Privacy; the file is still made and is waiting on the page later', async ({ page }) => {
    test.setTimeout(120_000);
    const who = await verifiedAccount('f9', 30);
    await openPage(page, who);
    await fillAndPrepare(page);
    await expect(page.getByRole('heading', { name: 'Preparing your file' })).toBeVisible();
    await page.getByRole('link', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(/\/settings\/privacy$/);
    await expect.poll(async () => (await latestExportRow(who.userId))?.status, { timeout: 40_000 }).toBe('ready');
    await page.goto(PAGE);
    await expect(page.getByRole('heading', { name: 'Your file is ready' })).toBeVisible();
    expect(await exportRows(who.userId)).toBe(1);
  });

  test('f10: the download route: owner only (another person\'s id and an unknown id are the same 404), not ready 409, not an id 400, no caching', async () => {
    const owner = await verifiedAccount('f10', 30);
    const stranger = await verifiedAccount('f10x', 30);
    const id = await exportReady(owner.token, owner.userId);

    const own = await fetch(`${URLS.api}/users/me/data-export/${id}/download`, { headers: { authorization: `Bearer ${owner.token}` } });
    expect(own.status).toBe(200);
    expect(own.headers.get('content-disposition')).toContain('soccernity-data-export.json');
    expect(own.headers.get('cache-control')).toContain('no-store');
    expect(own.headers.get('content-type')).toContain('application/json');

    const theirs = await exportFile(stranger.token, id);
    const unknown = await exportFile(stranger.token, '00000000-0000-4000-8000-000000000000');
    expect(theirs.status).toBe(404);
    expect(theirs.body).toEqual(unknown.body);
    expect(theirs.body.code).toBe('data_export_not_found');
    expect((await exportFile(owner.token, 'not-an-id')).status).toBe(400);
    // The stranger's own latest is untouched.
    expect((await api('GET', '/users/me/data-export/latest', { token: stranger.token })).body).toEqual({ status: 'none' });

    await setExportStatus(id, 'preparing'); // DATABASE WORKAROUND
    const early = await exportFile(owner.token, id);
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('data_export_not_ready');
  });

  test('f11: an account with two-factor on: the API wants the code (missing and wrong are refused, nothing is started); the page asks for it', async ({ page }) => {
    const who = await verifiedAccount('f11', 30);
    // Sign in on the page first (an account with two-factor on is asked for a code at the sign-in screen), then turn it on.
    await signIn(page, who.email);
    const { secret } = await turnOnAuthenticator(who.token);

    const missing = await api('POST', '/users/me/data-export', { token: who.token, body: { password: USER_PASSWORD } });
    expect(missing.status).toBe(403);
    expect(missing.body.code).toBe('two_factor_required');
    const wrong = await api('POST', '/users/me/data-export', { token: who.token, body: { password: USER_PASSWORD, twoFactorCode: '000000' } });
    expect(wrong.status).toBe(403);
    expect(wrong.body.code).toBe('two_factor_invalid');
    // The password is checked first: a wrong password answers as for any account.
    const badPassword = await api('POST', '/users/me/data-export', { token: who.token, body: { password: 'nope-nope-nope', twoFactorCode: authenticatorCode(secret, 1) } });
    expect(badPassword.body.code).toBe('wrong_password');
    expect(await exportRows(who.userId)).toBe(0);

    // The page: after the password, a person with two-factor on has to be able to give the code. The page has to ask for it,
    // because the file is only made when the API gets it.
    await page.goto(PAGE);
    await fillAndPrepare(page);
    const codeBox = page.getByLabel(/code/i);
    await expect(codeBox, 'the page offers no way to type the two-factor code').toBeVisible({ timeout: 5_000 });
    await codeBox.fill(authenticatorCode(secret, 1));
    await page.getByRole('button', { name: /prepare my file|continue|submit/i }).click();
    await expect(page.getByRole('heading', { name: 'Preparing your file' })).toBeVisible();
    expect(await exportRows(who.userId)).toBe(1);
  });

  test('f12: the API accepts the right code for an account with two-factor on, and the file is made', async () => {
    const who = await verifiedAccount('f12', 30);
    const { secret } = await turnOnAuthenticator(who.token);
    const id = await exportReady(who.token, who.userId, { twoFactorCode: authenticatorCode(secret, 1) });
    const file = await exportFile(who.token, id);
    expect(file.status).toBe(200);
    expect(JSON.stringify(file.body)).not.toMatch(/twoFactorSecret|backupCode|otpauth/i);
    expect(file.body.profile.email).toBe(who.email.toLowerCase());
  });

  test('f13: an under-18 can ask for their file; the guardian is not emailed; the file carries no guardian details; a restricted-pending child can too', async ({ page }) => {
    test.setTimeout(120_000);
    const kid = await verifiedAccount('f13', 15);
    const guardianBefore = allEmails().filter((e) => e.to.toLowerCase() === kid.guardianEmail!.toLowerCase()).length;
    await openPage(page, kid);
    await fillAndPrepare(page);
    await expect(page.getByRole('heading', { name: 'Your file is ready' })).toBeVisible({ timeout: 40_000 });
    const { file, text } = await downloadFromPage(page);
    expect(file.profile.isMinor).toBe(true);
    expect(file.profile.email).toBe(kid.email.toLowerCase());
    expect(text).not.toContain(kid.guardianEmail!.toLowerCase());
    expect(text).not.toMatch(/guardian/i);
    await new Promise((r) => setTimeout(r, 1000));
    expect(allEmails().filter((e) => e.to.toLowerCase() === kid.guardianEmail!.toLowerCase()).length).toBe(guardianBefore);

    // Still waiting for the guardian: the same route is open (it is the person's own data).
    const waiting = await waitingMinorAccount('f13w', 15);
    const id = await exportReady(waiting.token, waiting.userId);
    const mine = await exportFile(waiting.token, id);
    expect(mine.status).toBe(200);
    expect(mine.body.profile.email).toBe(waiting.email.toLowerCase());
  });

  test('f14: 390px: every state fits without sideways scroll (form, ready, failed, preparing, too many, expired)', async ({ page }) => {
    test.setTimeout(150_000);
    const who: Verified = await verifiedAccount('f14', 30);
    await page.setViewportSize(MOBILE);
    await openPage(page, who);
    const fits = async () => {
      await expectNoSidewaysScroll(page);
      await expectInsideViewport(page, page.locator('.data-export button, .data-export a, .data-export input, .data-export h2, .data-export p'));
    };
    await expect(page.getByRole('heading', { name: 'Download my data' })).toBeVisible();
    await fits();
    await fillAndPrepare(page);
    await expect(page.getByRole('heading', { name: 'Preparing your file' })).toBeVisible();
    await fits();
    await expect(page.getByRole('heading', { name: 'Your file is ready' })).toBeVisible({ timeout: 40_000 });
    await fits();
    const id = (await latestExportRow(who.userId)).id as string;

    await setExportStatus(id, 'failed'); // DATABASE WORKAROUND
    await page.reload();
    await expect(page.getByRole('heading', { name: 'We couldn’t prepare your file' })).toBeVisible();
    await fits();
    await setExportStatus(id, 'preparing');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Preparing your file' })).toBeVisible();
    await fits();

    // Ready file past its 7 days, request still inside its 24 hours: the form, then the real refusal.
    await db().dataExportRequest.update({ where: { id }, data: { status: 'ready', expiresAt: new Date(Date.now() - 60_000) } });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Download my data' })).toBeVisible();
    await fillAndPrepare(page);
    await expect(page.getByRole('heading', { name: 'You’ve asked too many times' })).toBeVisible();
    await fits();

    // A ready file that runs out while open.
    await db().dataExportRequest.update({ where: { id }, data: { expiresAt: new Date(Date.now() + 3_600_000) } });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Your file is ready' })).toBeVisible();
    await expireExportFile(id);
    await page.getByRole('button', { name: 'Download file' }).click();
    await expect(page.getByRole('heading', { name: 'This file isn’t available any more' })).toBeVisible();
    await fits();
  });
});
