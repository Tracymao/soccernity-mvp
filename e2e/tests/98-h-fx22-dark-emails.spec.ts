import * as fs from 'fs';
import * as path from 'path';
import { expect, test } from '@playwright/test';
import { heightFor, measureText, settle, WIDTHS } from '../support/dark';
import { webWorld } from '../support/dark-world';
import { createQaAdmin, uniqueEmail } from '../support/helpers';
import { inviteAs } from '../support/q4-account';
import { RUN_DIR } from '../support/stack';

// Pre-launch FX22: every kind of email the run has produced, opened with a device set to dark, with the text check of
// support/dark.ts. support/email-capture.js keeps the HTML of the latest email of each kind, as it would be sent, in
// .run/artifacts/email-kinds/. Kinds no journey of this run produced are covered by the layout's unit test,
// services/api/src/modules/auth/registration/email/email-layout.spec.ts (every kind shares that one layout).
//
// This opens the email in the browser; real mail apps treat dark mode in their own ways and are not covered.

const KINDS = path.join(RUN_DIR, 'artifacts', 'email-kinds');

/** Sent while the web world is built or by this file, so these are always there, even when it runs on its own. */
const ALWAYS = ['signup-confirm', 'guardian-consent', 'verify-email', 'guardian-roster-request', 'guardian-tournament-consent', 'password-reset', 'member-invitation'];

test('dark emails: every kind the run produced is readable, with no light surface left', async ({ browser }, testInfo) => {
  test.setTimeout(900_000);
  await webWorld();
  // The invitation email leaves through its own method, so send one here rather than depend on an earlier file.
  const staff = await createQaAdmin('moderator', 'Dana Inviter', { vetted: true });
  const invited = await inviteAs(staff.token, [uniqueEmail('dark-invite')]);
  expect(invited.status, JSON.stringify(invited.body)).toBeLessThan(300);
  await expect.poll(() => fs.existsSync(path.join(KINDS, 'member-invitation.html')), { timeout: 15_000 }).toBe(true);
  const files = fs.readdirSync(KINDS).filter((name) => name.endsWith('.html')).sort();
  const kinds = files.map((name) => name.replace(/\.html$/, ''));
  for (const kind of ALWAYS) expect(kinds, 'kept by the email capture').toContain(kind);
  await testInfo.attach('email kinds checked', { body: kinds.join('\n'), contentType: 'text/plain' });
  console.log(`[98-h] email kinds checked (${kinds.length}): ${kinds.join(', ')}`);

  const context = await browser.newContext({ colorScheme: 'dark', viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  for (const width of WIDTHS) {
    for (const file of files) {
      const kind = file.replace(/\.html$/, '');
      await page.setViewportSize({ width, height: heightFor(width) });
      await page.setContent(fs.readFileSync(path.join(KINDS, file), 'utf8'), { waitUntil: 'load' });
      await settle(page);
      const tall = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width, height: Math.max(heightFor(width), Math.min(tall, 6000)) });
      const shot = testInfo.outputPath('dark', `email-${kind}-${width}.jpg`);
      await page.screenshot({ path: shot, type: 'jpeg', quality: 60 });
      testInfo.attachments.push({ name: `dark email ${kind} ${width}`, path: shot, contentType: 'image/jpeg' });

      const result = await measureText(page);
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const at = `email ${kind} at ${width}px`;
      expect.soft(result.measured, `${at}: something was measured`).toBeGreaterThan(0);
      expect.soft(result.low.filter((f) => !f.allowed), `${at}: text under 4.5:1`).toEqual([]);
      expect.soft(result.patches, `${at}: large light surfaces`).toEqual([]);
      expect.soft(sideways, `${at}: scrolls sideways`).toBeLessThanOrEqual(1);
    }
  }
  await context.close();
});
