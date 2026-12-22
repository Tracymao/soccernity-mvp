import { randomUUID } from 'node:crypto';
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { db, emailsFor, waitForEmail } from '../support/helpers';
import { URLS } from '../support/stack';
import {
  DESKTOP,
  MOBILE,
  acceptInvitationApi,
  adult,
  approveApi,
  confirmedMinor,
  consentEvents,
  declineInvitationApi,
  expectNoSideScroll,
  expectTapTargets,
  guardianDecideApi,
  guardianLink,
  guardianViewApi,
  inviteApi,
  joinApi,
  memberCount,
  memberRow,
  minorAwaitingGuardian,
  newTeam,
  notices,
  pendingApi,
  pendingMinor,
  rosterApi,
  signIn,
} from '../support/q3-grassroots';

// Q3 (pre-launch QA), section D: under-18 players join a grassroots team only after their confirmed guardian approves
// the single-use emailed link (Decision Log #672 lines 4 and 9; CH-H35, CH-H37).
//
// What this file checks that the code decides (not the founder): the organiser's approve message never mentions a
// guardian ("Request approved." for everyone, Decision Log CH-H37); the guardian page and API give ONE answer for an
// expired, used, replaced or unknown link; opening the link changes nothing.
//
// Rate limits that shape this file:
//  - The public guardian GET and POST are limited to 20 per minute per client IP (GUARDIAN_ROSTER_RATE_LIMIT). The dev
//    server runs React StrictMode, so one page load of the guardian page sends the GET twice. `budget()` below keeps
//    this file under 14 calls in any 60 seconds, by waiting when it must.
//  - The resend route ("Send the email again") is limited to 5 per 15 minutes per IP across the whole run, and the daily
//    limits (3 resends per request, 5 new requests per guardian address) are not reachable cheaply. The resend is used
//    ONCE in this file (D9) and the limits themselves are NOT tested here.
//  - Not tested: guardian-notice withhold (B-280, no cheap route to set it), the 20 per minute link limit itself.
//  - The emailed SUBJECT line cannot be read: the harness email capture records the template, the address and the data
//    only. The data holds the inputs the subject and body are built from.

test.describe.configure({ timeout: 150_000 });

const opened: BrowserContext[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((c) => c.close().catch(() => undefined)));
});

const stamps: number[] = [];
/** Waits until `n` more calls to the public guardian routes keep this file under 14 in the last 60 seconds. */
async function budget(n: number): Promise<void> {
  for (;;) {
    const now = Date.now();
    while (stamps.length && now - stamps[0] > 60_000) stamps.shift();
    if (stamps.length + n <= 14) {
      for (let i = 0; i < n; i += 1) stamps.push(now);
      return;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}
const viewLink = async (token: string) => {
  await budget(1);
  return guardianViewApi(token);
};
const decideLink = async (token: string, decision: 'approve' | 'cancel') => {
  await budget(1);
  return guardianDecideApi(token, decision);
};

async function openAs(browser: Browser, who: { email: string }, viewport: { width: number; height: number } = DESKTOP): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: URLS.web, viewport });
  opened.push(ctx);
  const page = await ctx.newPage();
  await signIn(page, who);
  return page;
}

/** The guardian's browser: a fresh context, no session. Opening costs two GETs (StrictMode). */
async function guardianPage(browser: Browser, path: string, viewport: { width: number; height: number } = DESKTOP): Promise<Page> {
  await budget(2);
  const ctx = await browser.newContext({ baseURL: URLS.web, viewport });
  opened.push(ctx);
  const page = await ctx.newPage();
  await page.goto(`${URLS.web}${path}`);
  return page;
}

const askHeading = (page: Page, minor: { username: string }, teamName: string) =>
  page.getByRole('heading', { name: `Can @${minor.username} join ${teamName}?` });
const deadHeading = (page: Page) => page.getByRole('heading', { name: 'This link no longer works' });
const DEAD_TEXT =
  'It has expired or has already been used. If a request is still open, your child can send you a new email from the team page.';
const DEAD_API_MESSAGE = 'This link has expired or has already been used.';

async function teamPage(page: Page, teamId: string): Promise<void> {
  await page.goto(`/grassroots/${teamId}`);
  await expect(page.getByRole('heading', { name: 'Players', exact: true })).toBeVisible();
}

test.describe('Q3-D under-18 players and the guardian link', () => {
  test('D1 a confirmed under-18 sees the guardian hint, asks to join, and the organiser sees only "Asked to join."', async ({ browser }) => {
    const org = await adult('d1org');
    const team = await newTeam(org);
    const minor = await confirmedMinor('d1minor');

    const page = await openAs(browser, minor);
    await teamPage(page, team.id);
    await expect(
      page.getByText('If the organiser says yes, we will ask your parent or guardian before you appear on the team.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Join this team' }).click();
    await expect(page.getByText('Your request has been sent.', { exact: true })).toBeVisible();
    await expect(page.getByText('Your request is waiting for the organiser.')).toBeVisible();

    const row = await memberRow(team.id, minor.userId);
    expect(row?.status).toBe('requested');
    expect(row?.guardianTokenHash).toBeNull();
    // Asking sends no email: the guardian is only asked once the organiser says yes.
    expect(emailsFor(minor.guardianEmail!, 'guardian-roster-request')).toHaveLength(0);

    const orgPage = await openAs(browser, org);
    await teamPage(orgPage, team.id);
    const waiting = orgPage.locator('li.roster-row', { hasText: minor.username });
    await expect(waiting).toBeVisible();
    await expect(waiting.getByText('Asked to join.', { exact: true })).toBeVisible();
    // The organiser is told nothing about age or a guardian in the row itself.
    expect(await waiting.innerText()).not.toMatch(/under|18|minor|guardian|parent|age\b/i);
    const pending = await pendingApi(org, team.id);
    expect(pending.status).toBe(200);
    expect(pending.body.items).toHaveLength(1);
    expect(pending.body.items[0].status).toBe('requested');
    expect(Object.keys(pending.body.items[0]).sort()).toEqual(
      ['avatarUrl', 'createdAt', 'membershipId', 'publicName', 'status', 'userId', 'username'],
    );
  });

  test('D2 the organiser\'s approve says only "Request approved.", never a guardian; the guardian is emailed once', async ({ browser }) => {
    const org = await adult('d2org');
    const team = await newTeam(org);
    const minor = await confirmedMinor('d2minor');
    expect((await joinApi(minor, team.id)).status).toBe(201);

    const page = await openAs(browser, org);
    await teamPage(page, team.id);
    const answered = page.waitForResponse(
      (r) => r.request().method() === 'POST' && /\/members\/[^/]+\/approve$/.test(new URL(r.url()).pathname),
    );
    await page.getByRole('button', { name: `Approve ${minor.username}` }).click();
    const response = await answered;
    expect(response.status()).toBe(200);
    // The API answers awaiting_confirmation, with nothing about a guardian.
    expect(await response.json()).toEqual({ status: 'awaiting_confirmation' });

    const message = page.locator('.roster-panel__text[role="status"]');
    await expect(message).toHaveText('Request approved.');
    await expect(
      page.locator('li.roster-row', { hasText: minor.username }).getByText('You approved this. Waiting for final confirmation.', { exact: true }),
    ).toBeVisible();
    const flagged = [
      await page.locator('section[aria-labelledby="roster-title"]').innerText(),
      ...(await page.locator('[role="status"], [role="alert"]').allInnerTexts()),
    ].join('\n');
    expect(flagged).not.toMatch(/guardian|parent/i);

    const pending = await pendingApi(org, team.id);
    expect(pending.body.items).toHaveLength(1);
    expect(pending.body.items[0].status).toBe('awaiting_confirmation');
    expect(Object.keys(pending.body.items[0]).sort()).toEqual(
      ['avatarUrl', 'createdAt', 'membershipId', 'publicName', 'status', 'userId', 'username'],
    );

    const row = await memberRow(team.id, minor.userId);
    expect(row?.status).toBe('awaiting_guardian');
    expect(row?.guardianTokenHash).toBeTruthy();
    const hoursLeft = (row!.guardianTokenExpiresAt.getTime() - Date.now()) / 3_600_000;
    expect(hoursLeft).toBeGreaterThan(71);
    expect(hoursLeft).toBeLessThan(73);
    expect(row?.guardianApprovedAt).toBeNull();
    // Not on the roster yet.
    const roster = await rosterApi(org, team.id);
    expect(roster.body.count).toBe(0);
    expect(roster.body.items).toEqual([]);

    // The email: to the guardian on record, once. (The subject line is not captured by the harness.)
    const link = await guardianLink(minor);
    expect(link.mail.template).toBe('guardian-roster-request');
    expect(link.mail.to.toLowerCase()).toBe(minor.guardianEmail!.toLowerCase());
    expect(link.mail.data.minorDisplayName).toBe(`@${minor.username}`);
    expect(link.mail.data.teamName).toBe(team.name);
    expect(link.mail.data.teamCity).toBe(team.city);
    expect(link.mail.data.organiserName).toBe(`@${org.username}`);
    expect(link.mail.data.link).toMatch(/\/guardian-consent\/team#token=[^&\s]+/);
    expect(link.mail.data.link).not.toContain('?token=');
    expect(link.path.startsWith('/guardian-consent/team#token=')).toBe(true);
    expect(emailsFor(minor.guardianEmail!, 'guardian-roster-request')).toHaveLength(1);
    // The person's own sign-in address is never mailed about this.
    expect(emailsFor(minor.email, 'guardian-roster-request')).toHaveLength(0);
  });

  test('D3 the under-18\'s own view after approval: emailed, resend and withdraw offered, My teams row', async ({ browser }) => {
    const org = await adult('d3org');
    const team = await newTeam(org);
    const { minor } = await minorAwaitingGuardian(org, team, 'd3minor');

    const page = await openAs(browser, minor);
    await teamPage(page, team.id);
    await expect(
      page.getByText(
        'We have emailed your parent or guardian. You will appear on the team once they approve. The link works for 72 hours.',
        { exact: true },
      ),
    ).toBeVisible();
    // Visible only: the resend route is limited per IP across the whole run and is clicked once, in D9.
    await expect(page.getByRole('button', { name: 'Send the email again' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Withdraw request' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Join this team' })).toHaveCount(0);

    await page.goto('/grassroots');
    const section = page.locator('section[aria-labelledby="my-teams-title"]');
    await expect(section.getByRole('heading', { name: 'My teams and invitations' })).toBeVisible();
    const row = section.locator('li.roster-row', { hasText: team.name });
    await expect(row.getByText('Waiting for your parent or guardian')).toBeVisible();
    await expect(row.getByRole('link', { name: team.name })).toHaveAttribute('href', `/grassroots/${team.id}`);
  });

  test('D4 the guardian opens the link (no account): nothing changes until Approve, then the player is listed', async ({ browser }) => {
    const org = await adult('d4org');
    const team = await newTeam(org);
    const { minor, link } = await minorAwaitingGuardian(org, team, 'd4minor');

    // The GET answer must not be stored by a browser, proxy or CDN (W1-C).
    await budget(1);
    const raw = await fetch(`${URLS.api}/public/grassroots/membership-approval`, { headers: { 'X-Consent-Token': link.token } });
    expect(raw.status).toBe(200);
    expect(raw.headers.get('cache-control') ?? '').toMatch(/no-store/);
    expect(await raw.json()).toEqual({
      childName: `@${minor.username}`,
      teamName: team.name,
      teamCity: team.city,
      organiserName: `@${org.username}`,
    });

    const page = await guardianPage(browser, link.path);
    await expect(askHeading(page, minor, team.name)).toBeVisible();
    await expect(
      page.getByText(`has asked to play for ${team.name} (${team.city}), a grassroots team run by @${org.username}. The organiser has said yes.`),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What the player list shows' })).toBeVisible();
    await expect(
      page.getByText('Their username, profile picture and playing position if they add one.'),
    ).toBeVisible();
    await expect(page.getByText('It never shows their age, real name, email address or your details.')).toBeVisible();
    await expect(page.getByText('Nothing changes unless you approve. They can leave the team at any time.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'I didn’t expect this' })).toBeVisible();
    // The token is taken out of the address bar once the page has read it.
    await expect.poll(() => page.url()).not.toContain('token');
    expect(page.url()).not.toContain(link.token);

    // Opening the link changed nothing.
    expect((await memberRow(team.id, minor.userId))?.status).toBe('awaiting_guardian');
    expect((await consentEvents(team.id, minor.userId)).map((e: { event: string }) => e.event)).toEqual(['requested']);

    await budget(1);
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Thank you. You approved this' })).toBeVisible();
    await expect(page.getByText('They are now on the team’s player list.', { exact: true })).toBeVisible();

    const row = await memberRow(team.id, minor.userId);
    expect(row?.status).toBe('active');
    expect(row?.guardianApprovedAt).not.toBeNull();
    expect(row?.joinedAt).not.toBeNull();
    expect(row?.guardianTokenHash).toBeNull();
    expect(row?.guardianTokenExpiresAt).toBeNull();
    expect((await consentEvents(team.id, minor.userId)).map((e: { event: string }) => e.event)).toEqual(['requested', 'given']);

    const roster = await rosterApi(org, team.id);
    expect(roster.body.count).toBe(1);
    expect(roster.body.items).toHaveLength(1);
    expect(roster.body.items[0].publicName).toBe(minor.username);
    expect(roster.body.items[0].userId).toBe(minor.userId);
    // Nothing about age, a real name, an email or a guardian comes with the entry.
    expect(Object.keys(roster.body.items[0]).sort()).toEqual(['avatarUrl', 'position', 'publicName', 'userId', 'username']);
    // The notice goes to the player; the organiser gets none of this type.
    expect(await notices(minor.userId, 'roster_request_approved')).toHaveLength(1);
    expect(await notices(org.userId, 'roster_request_approved')).toHaveLength(0);
  });

  test('D5 a used link gives the "no longer works" page and the API\'s 404; nothing changes', async ({ browser }) => {
    const org = await adult('d5org');
    const team = await newTeam(org);
    const { minor, link } = await minorAwaitingGuardian(org, team, 'd5minor');
    const done = await decideLink(link.token, 'approve');
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    expect(done.body).toEqual({ status: 'approved' });

    const page = await guardianPage(browser, link.path);
    await expect(deadHeading(page)).toBeVisible();
    await expect(page.getByText(DEAD_TEXT, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);

    const view = await viewLink(link.token);
    expect(view.status).toBe(404);
    expect(view.body.message).toBe(DEAD_API_MESSAGE);
    const again = await decideLink(link.token, 'approve');
    expect(again.status).toBe(404);
    expect(again.body.message).toBe(DEAD_API_MESSAGE);
    const cancel = await decideLink(link.token, 'cancel');
    expect(cancel.status).toBe(404);

    expect((await memberRow(team.id, minor.userId))?.status).toBe('active');
    expect((await consentEvents(team.id, minor.userId)).map((e: { event: string }) => e.event)).toEqual(['requested', 'given']);
    expect(await memberCount(team.id)).toBe(1);
  });

  test('D6 the guardian cancels with the keyboard; the link dies and the organiser cannot approve again for 30 days', async ({ browser }) => {
    const org = await adult('d6org');
    const team = await newTeam(org);
    const { minor, link } = await minorAwaitingGuardian(org, team, 'd6minor');

    const page = await guardianPage(browser, link.path);
    await expect(askHeading(page, minor, team.name)).toBeVisible();
    // Tab to "I didn’t expect this" and press Enter; Approve is never activated.
    await budget(1);
    let reached = false;
    for (let i = 0; i < 30 && !reached; i += 1) {
      await page.keyboard.press('Tab');
      reached = await page.evaluate(() => (document.activeElement?.textContent ?? '').includes('I didn’t expect this'));
    }
    expect(reached, 'Tab reached the "I didn’t expect this" button').toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'The request has been cancelled' })).toBeVisible();
    await expect(
      page.getByText('They have not been added to the team. Nothing else changes on the account.', { exact: true }),
    ).toBeVisible();

    expect(await memberRow(team.id, minor.userId)).toBeNull();
    expect((await consentEvents(team.id, minor.userId)).map((e: { event: string }) => e.event)).toEqual(['requested', 'declined']);
    expect(await notices(minor.userId, 'roster_request_declined')).toHaveLength(1);
    expect((await viewLink(link.token)).status).toBe(404);

    // The player may ask again, but the organiser cannot approve for 30 days, and no new email goes out.
    const mails = emailsFor(minor.guardianEmail!, 'guardian-roster-request').length;
    expect(mails).toBe(1);
    expect((await joinApi(minor, team.id)).status).toBe(201);
    const refused = await approveApi(org, team.id, minor.userId);
    expect(refused.status).toBe(409);
    expect(refused.body.message).toBe(
      'This guardian said no recently, so they can’t be asked again yet. Please try again in a few weeks.',
    );
    expect((await memberRow(team.id, minor.userId))?.status).toBe('requested');
    expect(emailsFor(minor.guardianEmail!, 'guardian-roster-request')).toHaveLength(mails);
  });

  test('D7 an expired link (72 hours) shows the dead page, and the lapsed request no longer blocks a new one', async ({ browser }) => {
    const org = await adult('d7org');
    const team = await newTeam(org);
    const { minor, link } = await minorAwaitingGuardian(org, team, 'd7minor');
    const before = await memberRow(team.id, minor.userId);
    // WORKAROUND (labelled): the link lasts 72 hours, so the test writes the expiry time into the past instead of waiting.
    await db().grassrootsTeamMember.update({
      where: { teamId_userId: { teamId: team.id, userId: minor.userId } },
      data: { guardianTokenExpiresAt: new Date(Date.now() - 60_000) },
    });

    const guardian = await guardianPage(browser, link.path);
    await expect(deadHeading(guardian)).toBeVisible();
    await expect(guardian.getByText(DEAD_TEXT, { exact: true })).toBeVisible();
    const view = await viewLink(link.token);
    expect(view.status).toBe(404);
    expect(view.body.message).toBe(DEAD_API_MESSAGE);
    expect((await decideLink(link.token, 'approve')).status).toBe(404);

    // Reads ignore the lapsed request: not on the roster, not in the organiser's waiting list.
    expect((await rosterApi(org, team.id)).body.count).toBe(0);
    expect((await pendingApi(org, team.id)).body.items).toEqual([]);
    // The row is still there until the next roster write clears it.
    expect(await memberRow(team.id, minor.userId)).not.toBeNull();

    const page = await openAs(browser, minor);
    await teamPage(page, team.id);
    await expect(page.getByRole('button', { name: 'Join this team' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send the email again' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Join this team' }).click();
    await expect(page.getByText('Your request has been sent.', { exact: true })).toBeVisible();
    const after = await memberRow(team.id, minor.userId);
    expect(after?.status).toBe('requested');
    expect(after?.id).not.toBe(before?.id);
    expect(after?.guardianTokenHash).toBeNull();
  });

  test('D8 no token, a wrong secret and a token with extra dots all give the same dead page; an old ?token= link still works', async ({ browser }) => {
    const org = await adult('d8org');
    const team = await newTeam(org);
    const { minor, link } = await minorAwaitingGuardian(org, team, 'd8minor');
    const before = await memberRow(team.id, minor.userId);
    const id = link.token.split('.')[0];

    // The API: one answer for each.
    for (const bad of ['', 'not-a-real-token', `${id}.wrongsecret`, `${link.token}.extra`]) {
      const res = await viewLink(bad);
      expect(res.status, `GET with token "${bad.slice(0, 20)}"`).toBe(404);
      expect(res.body.message).toBe(DEAD_API_MESSAGE);
    }

    // The page: the same state.
    for (const path of ['/guardian-consent/team', `/guardian-consent/team#token=${id}.wrongsecret`, `/guardian-consent/team#token=${link.token}.extra`]) {
      const page = await guardianPage(browser, path);
      await expect(deadHeading(page)).toBeVisible();
      await expect(page.getByText(DEAD_TEXT, { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);
    }

    // Nothing changed, and the real link was not used up by the bad ones.
    const after = await memberRow(team.id, minor.userId);
    expect(after?.status).toBe('awaiting_guardian');
    expect(after?.guardianTokenHash).toBe(before?.guardianTokenHash);
    expect((await consentEvents(team.id, minor.userId)).map((e: { event: string }) => e.event)).toEqual(['requested']);

    // A link sent before the move to "#" carried the token as ?token= and still works.
    const old = await guardianPage(browser, `/guardian-consent/team?token=${encodeURIComponent(link.token)}`);
    await expect(askHeading(old, minor, team.name)).toBeVisible();
    await expect.poll(() => old.url()).not.toContain('token');
  });

  test('D9 "Send the email again" sends a second email; the old link dies and the new one works', async ({ browser }) => {
    const org = await adult('d9org');
    const team = await newTeam(org);
    const { minor, link } = await minorAwaitingGuardian(org, team, 'd9minor');

    const page = await openAs(browser, minor);
    await teamPage(page, team.id);
    // The only click of the resend route in this file (limited to 5 per 15 minutes per IP across the run).
    await page.getByRole('button', { name: 'Send the email again' }).click();
    await expect(page.getByText('We have sent the email again.', { exact: true })).toBeVisible();

    const second = await waitForEmail(minor.guardianEmail!, 'guardian-roster-request', 2);
    expect(second.data.teamName).toBe(team.name);
    const fresh = await guardianLink(minor, 2);
    expect(fresh.token).not.toBe(link.token);
    expect(fresh.mail.data.link).toMatch(/\/guardian-consent\/team#token=/);

    const old = await viewLink(link.token);
    expect(old.status).toBe(404);
    expect(old.body.message).toBe(DEAD_API_MESSAGE);
    const current = await viewLink(fresh.token);
    expect(current.status, JSON.stringify(current.body)).toBe(200);
    expect(current.body.teamName).toBe(team.name);

    expect((await memberRow(team.id, minor.userId))?.status).toBe('awaiting_guardian');
    expect((await consentEvents(team.id, minor.userId)).map((e: { event: string }) => e.event)).toEqual(['requested', 'requested']);
    expect(emailsFor(minor.guardianEmail!, 'guardian-roster-request')).toHaveLength(2);
  });

  test('D10 the under-18 withdraws while waiting for the guardian: the row goes, the link dies, no more email', async ({ browser }) => {
    const org = await adult('d10org');
    const team = await newTeam(org);
    const { minor, link } = await minorAwaitingGuardian(org, team, 'd10minor');

    const page = await openAs(browser, minor);
    await teamPage(page, team.id);
    await page.getByRole('button', { name: 'Withdraw request' }).click();
    await expect(page.getByText('Your request has been withdrawn.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Join this team' })).toBeVisible();

    expect(await memberRow(team.id, minor.userId)).toBeNull();
    expect((await viewLink(link.token)).status).toBe(404);
    expect((await consentEvents(team.id, minor.userId)).map((e: { event: string }) => e.event)).toEqual(['requested', 'cancelled']);
    expect(emailsFor(minor.guardianEmail!, 'guardian-roster-request')).toHaveLength(1);
    expect((await pendingApi(org, team.id)).body.items).toEqual([]);
  });

  test('D11 the organiser declines a request that is waiting for the guardian: "Request declined.", link dead', async ({ browser }) => {
    const org = await adult('d11org');
    const team = await newTeam(org);
    const { minor, link } = await minorAwaitingGuardian(org, team, 'd11minor');

    const page = await openAs(browser, org);
    await teamPage(page, team.id);
    const row = page.locator('li.roster-row', { hasText: minor.username });
    await expect(row.getByText('You approved this. Waiting for final confirmation.', { exact: true })).toBeVisible();
    // A waiting-for-guardian row offers Decline but not Approve.
    await expect(row.getByRole('button', { name: `Approve ${minor.username}` })).toHaveCount(0);
    await page.getByRole('button', { name: `Decline ${minor.username}` }).click();
    await expect(page.getByText('Request declined.', { exact: true })).toBeVisible();

    expect(await memberRow(team.id, minor.userId)).toBeNull();
    expect((await viewLink(link.token)).status).toBe(404);
    expect((await consentEvents(team.id, minor.userId)).map((e: { event: string }) => e.event)).toEqual(['requested', 'cancelled']);
    expect(await notices(minor.userId, 'roster_request_declined')).toHaveLength(1);
  });

  test('D12a an under-18 is never invited, and a missing invitation cannot be accepted or declined', async () => {
    const org = await adult('d12aorg');
    const team = await newTeam(org);
    const minor = await confirmedMinor('d12aminor');

    const invited = await inviteApi(org, team.id, minor.username);
    expect(invited.status).toBe(404);
    expect(invited.body.message).toBe('You can’t invite this account.');
    // The same words as for a name that does not exist, so the answer never says which.
    const unknown = await inviteApi(org, team.id, 'nobodybygone');
    expect(unknown.status).toBe(404);
    expect(unknown.body.message).toBe(invited.body.message);
    expect(await memberRow(team.id, minor.userId)).toBeNull();
    expect(await notices(minor.userId, 'roster_invited')).toHaveLength(0);

    const accept = await acceptInvitationApi(minor, team.id, randomUUID());
    expect(accept.status).toBe(404);
    expect(accept.body.message).toBe('Not found');
    const decline = await declineInvitationApi(minor, team.id, randomUUID());
    expect(decline.status).toBe(404);
    expect(await memberCount(team.id)).toBe(0);
  });

  test('D12b a restricted-pending under-18 (guardian has not confirmed) cannot ask to join', async () => {
    const org = await adult('d12borg');
    const team = await newTeam(org);
    const waiting = await pendingMinor('d12bpending');

    const res = await joinApi(waiting, team.id);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('guardian_consent_pending');
    expect(res.body.message).toBe('This account is awaiting guardian consent and cannot access this feature yet.');
    expect(await memberCount(team.id)).toBe(0);
    expect((await pendingApi(org, team.id)).body.items).toEqual([]);
  });

  test('D12c a player whose guardian consent stops being confirmed is hidden from the roster, and shown again when it is', async () => {
    const org = await adult('d12corg');
    const team = await newTeam(org);
    const { minor, link } = await minorAwaitingGuardian(org, team, 'd12cminor');
    const done = await decideLink(link.token, 'approve');
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    expect((await rosterApi(org, team.id)).body.count).toBe(1);

    // WORKAROUND (labelled): the guardian's confirmation lapsing is not something a test can do in a click, so the
    // test writes the column the guardian-consent code writes.
    await db().guardian.update({ where: { minorUserId: minor.userId }, data: { consentStatus: 'pending' } });
    try {
      const hidden = await rosterApi(org, team.id);
      expect(hidden.body.count).toBe(0);
      expect(hidden.body.items.map((p: { userId: string }) => p.userId)).not.toContain(minor.userId);
    } finally {
      await db().guardian.update({ where: { minorUserId: minor.userId }, data: { consentStatus: 'confirmed' } });
    }
    const shown = await rosterApi(org, team.id);
    expect(shown.body.count).toBe(1);
    expect(shown.body.items.map((p: { userId: string }) => p.userId)).toEqual([minor.userId]);
  });

  test('D12d an under-18 with no confirmed guardian is refused by the guard, and nothing is stored', async () => {
    const org = await adult('d12dorg');
    const team = await newTeam(org);
    const minor = await confirmedMinor('d12dminor');
    // WORKAROUND (labelled): the same column as D12c.
    await db().guardian.update({ where: { minorUserId: minor.userId }, data: { consentStatus: 'pending' } });
    const res = await joinApi(minor, team.id);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('guardian_consent_pending');
    expect(await memberRow(team.id, minor.userId)).toBeNull();
    expect(await notices(org.userId, 'roster_request_received')).toHaveLength(0);
  });

  test.describe('D13 phone layout (390px)', () => {
    test('D13a the guardian page, ask and dead states: no sideways scroll, heading and both buttons fully in view', async ({ browser }) => {
      const org = await adult('d13aorg');
      const team = await newTeam(org);
      const { minor, link } = await minorAwaitingGuardian(org, team, 'd13aminor');

      const page = await guardianPage(browser, link.path, MOBILE);
      await expect(askHeading(page, minor, team.name)).toBeVisible();
      await expectNoSideScroll(page);
      for (const locator of [
        askHeading(page, minor, team.name),
        page.getByRole('button', { name: 'Approve', exact: true }),
        page.getByRole('button', { name: 'I didn’t expect this' }),
      ]) {
        await expect(locator).toBeVisible();
        const box = await locator.boundingBox();
        expect(box, 'element has a box').not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(MOBILE.width + 1);
      }

      const dead = await guardianPage(browser, `/guardian-consent/team#token=${link.token}.extra`, MOBILE);
      await expect(deadHeading(dead)).toBeVisible();
      await expectNoSideScroll(dead);
      const box = await deadHeading(dead).boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(MOBILE.width + 1);
    });

    test('D13b the under-18\'s team page while waiting for the guardian: no sideways scroll, tap targets at least 44px', async ({ browser }) => {
      const org = await adult('d13borg');
      const team = await newTeam(org);
      const { minor } = await minorAwaitingGuardian(org, team, 'd13bminor');

      const page = await openAs(browser, minor, MOBILE);
      await teamPage(page, team.id);
      await expect(page.getByRole('button', { name: 'Send the email again' })).toBeVisible();
      await expectNoSideScroll(page);
      await expectTapTargets(page, '.roster-button');
    });
  });
});
