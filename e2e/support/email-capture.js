// QA harness only. Preloaded into the API process (`node -r`, support/api-process.ts); never part of the product.
//
// Since "Logging, error reporting and start-up validation" (80f67974) the API writes no address, link or template
// data to its log, so the harness can no longer read a verification or guardian link from api.log. This wraps the one
// send method and writes what WOULD have been sent to .run/emails.log (git-ignored; every account and token in it
// belongs to the throwaway soccernity_qa database). The product's own logging is left exactly as it is.
// FX22: it also keeps the HTML of the latest email of each kind, as it would be sent, in
// .run/artifacts/email-kinds/<template>.html, for the dark mode check (spec 98-h) and for reading after a run.
const fs = require('fs');
const path = require('path');

const target = process.env.QA_EMAIL_LOG;
if (target) {
  const email_ = (file) => path.join(process.cwd(), 'dist', 'modules', 'auth', ...file.split('/'));
  const service = require(email_('registration/email/registration-email.service.js'));
  const proto = service.RegistrationEmailService.prototype;
  const dispatch = proto.dispatch;
  if (typeof dispatch !== 'function') throw new Error('email-capture: RegistrationEmailService.dispatch is gone');
  const kinds = path.join(path.dirname(target), 'artifacts', 'email-kinds');
  const keep = (template, render) => {
    try {
      fs.mkdirSync(kinds, { recursive: true });
      fs.writeFileSync(path.join(kinds, `${template}.html`), render());
    } catch (err) {
      // The picture of an email must never change what the API does.
      console.error(`email-capture: could not keep the HTML of ${template}: ${err.message}`);
    }
  };
  proto.dispatch = function capture(email) {
    fs.appendFileSync(target, `Would send "${email.template}" to ${email.to} with data=${JSON.stringify(email.data)}\n`);
    keep(email.template, () => service.renderEmailHtml(email, process.env.WEB_APP_BASE_URL));
    return dispatch.call(this, email);
  };

  // Invitations leave as one batch through their own method. Only their HTML is kept; emails.log is as before.
  const batch = proto.sendInvitationBatch;
  if (typeof batch !== 'function') throw new Error('email-capture: RegistrationEmailService.sendInvitationBatch is gone');
  proto.sendInvitationBatch = function capture(items) {
    if (items.length) {
      const data = { link: items[0].link, optOutLink: items[0].optOutLink };
      keep('member-invitation', () =>
        service.renderEmailHtml(
          { subject: service.INVITATION_SUBJECT, template: 'member-invitation', data },
          process.env.WEB_APP_BASE_URL,
        ),
      );
    }
    return batch.call(this, items);
  };

  // The password reset email has its own sender. Only its HTML is kept; emails.log is as before.
  const reset = require(email_('password-reset/email/password-reset-email.service.js'));
  const resetProto = reset.PasswordResetEmailService.prototype;
  const send = resetProto.sendPasswordResetEmail;
  if (typeof send !== 'function') throw new Error('email-capture: sendPasswordResetEmail is gone');
  resetProto.sendPasswordResetEmail = function capture(to, token, minutes) {
    const base = process.env.WEB_APP_BASE_URL;
    keep('password-reset', () =>
      reset.renderPasswordResetHtml('Reset your Soccernity password', `${base}/reset-password#token=${token}`, base, minutes),
    );
    return send.call(this, to, token, minutes);
  };
}
