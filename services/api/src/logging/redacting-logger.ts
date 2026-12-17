import { ConsoleLogger } from '@nestjs/common';
import { scrubString } from './log-safety';

// W1-B. The safety net under every `new Logger(...)` call in the API (main.ts installs it as the application
// logger). Individual call sites are written not to log an address, a link or a token, but a library's error text
// (a mail provider, a database driver) can quote one. Anything that reaches the console passes through scrubString:
// email addresses become `[email]`, URL query strings and fragments are cut, and the token segment of a known
// token-bearing route is masked. It changes text only; it never drops a line and never throws.
function clean(message: unknown): unknown {
  if (typeof message === 'string') return scrubString(message);
  if (message instanceof Error) {
    const safe = new Error(scrubString(message.message));
    safe.name = message.name;
    safe.stack = message.stack ? scrubString(message.stack) : undefined;
    return safe;
  }
  return message;
}

export class RedactingLogger extends ConsoleLogger {
  log(message: unknown, ...optionalParams: unknown[]): void {
    super.log(clean(message), ...optionalParams.map(clean));
  }
  error(message: unknown, ...optionalParams: unknown[]): void {
    super.error(clean(message), ...optionalParams.map(clean));
  }
  warn(message: unknown, ...optionalParams: unknown[]): void {
    super.warn(clean(message), ...optionalParams.map(clean));
  }
  debug(message: unknown, ...optionalParams: unknown[]): void {
    super.debug(clean(message), ...optionalParams.map(clean));
  }
  verbose(message: unknown, ...optionalParams: unknown[]): void {
    super.verbose(clean(message), ...optionalParams.map(clean));
  }
  fatal(message: unknown, ...optionalParams: unknown[]): void {
    super.fatal(clean(message), ...optionalParams.map(clean));
  }
}
