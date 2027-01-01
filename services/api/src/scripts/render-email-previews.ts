// `npm run email:preview [-- <outDir>]`: renders every email with sample data to <outDir>/<template>.html
// (default /tmp/email-previews: every template, the overturned appeal branch and the password reset), and the same
// emails with the dark rules switched on to <outDir>/dark/<template>.html, so dark can be viewed in any browser
// without changing the device setting. Writes files only: no network, no send, no database, no .env.
// WEB_APP_BASE_URL, if set in the shell, is where the previews load the logo from.
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { renderPasswordResetHtml } from '../modules/auth/password-reset/email/password-reset-email.service';
import { DEFAULT_RESET_TOKEN_TTL_MINUTES } from '../modules/auth/password-reset/reset-token.constants';
import { RegistrationEmailTemplate, renderEmailHtml } from '../modules/auth/registration/email/registration-email.service';
import { emailSamples } from './email-preview-samples';

const outDir = process.argv[2] ?? '/tmp/email-previews';
const base = process.env.WEB_APP_BASE_URL?.trim() || 'https://app.soccernity.com';
const samples = emailSamples(base);

mkdirSync(join(outDir, 'dark'), { recursive: true });
let written = 0;
function write(name: string, html: string): void {
  writeFileSync(join(outDir, `${name}.html`), html);
  writeFileSync(join(outDir, 'dark', `${name}.html`), html.replace('@media (prefers-color-scheme:dark)', '@media all'));
  written += 1;
}
for (const template of Object.keys(samples) as RegistrationEmailTemplate[]) {
  write(template, renderEmailHtml({ template, ...samples[template] }, base));
}
// The second branch of the appeal-decision body, so every distinct body is rendered.
write(
  'appeal-decision-overturned',
  renderEmailHtml({ template: 'appeal-decision', subject: samples['appeal-decision'].subject, data: { decision: 'overturned' } }, base),
);
write(
  'password-reset',
  renderPasswordResetHtml('Reset your Soccernity password', `${base}/reset-password#token=sample`, base, DEFAULT_RESET_TOKEN_TTL_MINUTES),
);
console.log(`Wrote ${written} email previews to ${outDir}, and their dark versions to ${join(outDir, 'dark')}`);
