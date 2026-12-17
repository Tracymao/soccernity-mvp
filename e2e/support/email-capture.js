// QA harness only. Preloaded into the API process (`node -r`, support/api-process.ts); never part of the product.
//
// Since "Logging, error reporting and start-up validation" (80f67974) the API writes no address, link or template
// data to its log, so the harness can no longer read a verification or guardian link from api.log. This wraps the one
// send method and writes what WOULD have been sent to .run/emails.log (git-ignored; every account and token in it
// belongs to the throwaway soccernity_qa database). The product's own logging is left exactly as it is.
const fs = require('fs');
const path = require('path');

const target = process.env.QA_EMAIL_LOG;
if (target) {
  const service = require(path.join(process.cwd(), 'dist', 'modules', 'auth', 'registration', 'email', 'registration-email.service.js'));
  const proto = service.RegistrationEmailService.prototype;
  const dispatch = proto.dispatch;
  if (typeof dispatch !== 'function') throw new Error('email-capture: RegistrationEmailService.dispatch is gone');
  proto.dispatch = function capture(email) {
    fs.appendFileSync(target, `Would send "${email.template}" to ${email.to} with data=${JSON.stringify(email.data)}\n`);
    return dispatch.call(this, email);
  };
}
