// `npm run email:preview [-- <outDir>]`: renders every email template with sample data to <outDir>/<template>.html
// (default /tmp/email-previews; 43 files: the 41 templates, the overturned appeal branch and the password reset). Writes files only: no network, no send, no database, no .env.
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

mkdirSync(outDir, { recursive: true });
for (const template of Object.keys(samples) as RegistrationEmailTemplate[]) {
  writeFileSync(join(outDir, `${template}.html`), renderEmailHtml({ template, ...samples[template] }, base));
}
// The second branch of the appeal-decision body, so every distinct body is rendered.
writeFileSync(
  join(outDir, 'appeal-decision-overturned.html'),
  renderEmailHtml({ template: 'appeal-decision', subject: samples['appeal-decision'].subject, data: { decision: 'overturned' } }, base),
);
writeFileSync(
  join(outDir, 'password-reset.html'),
  renderPasswordResetHtml('Reset your Soccernity password', `${base}/reset-password?token=sample`, base, DEFAULT_RESET_TOKEN_TTL_MINUTES),
);
console.log(`Wrote ${Object.keys(samples).length + 2} email previews to ${outDir}`);
