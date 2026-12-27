import { createHmac, randomBytes } from 'node:crypto';

// W1-B. One place for the rules about what may be written to a log line.
//
// Nothing that works as a credential (a token, a link that carries one, a password, a secret) and nothing that
// identifies a person (an email address, a name, a date of birth) goes into a log line or into the error service.
// Callers log an opaque reference (a user id, or the short salted hash from `addressRef`) and the SHAPE of what
// happened, never the content. `redactEmails` is the safety net for text this code does not control: a provider's
// or a database driver's error message routinely quotes the address it choked on.

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;

export const EMAIL_PLACEHOLDER = '[email]';

/** Replaces every email address in `text` with `[email]`. */
export function redactEmails(text: string): string {
  return text.replace(EMAIL_PATTERN, EMAIL_PLACEHOLDER);
}

export const TOKEN_SEGMENT = '[token]';

// Route templates whose path carries a credential. The matching segment is replaced; the rest of the path is kept.
// A new route that puts a token in its path belongs here (and should not exist: see two-factor-recovery.controller.ts).
const TOKEN_PATH_PREFIXES: readonly string[] = ['/auth/two-factor/recovery/link/'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Masks credential-carrying path segments anywhere in a string (a URL, a path, or "GET /path"). */
function maskTokenSegments(text: string): string {
  let out = text;
  for (const prefix of TOKEN_PATH_PREFIXES) {
    const re = new RegExp(`${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^/?#\\s"']+`, 'g');
    out = out.replace(re, `${prefix}${TOKEN_SEGMENT}`);
  }
  return out.replace(/(?<=\/)[A-Za-z0-9_-]{32,}(?=[/?#\s"']|$)/g, (seg) =>
    !UUID.test(seg) && /\d/.test(seg) && /[A-Za-z]/.test(seg) ? TOKEN_SEGMENT : seg,
  );
}

/** Cuts the query string and fragment off a URL or path, and masks credential-carrying path segments. */
export function scrubUrl(url: string): string {
  const cut = url.search(/[?#]/);
  return maskTokenSegments(cut === -1 ? url : url.slice(0, cut));
}

const URL_IN_TEXT = /(?:https?:\/\/[^\s"'<>]+|\/[A-Za-z0-9._~%/-]*[?#][^\s"'<>]*)/g;

/** A free-text string: addresses become `[email]`, every URL inside it loses its query and fragment, token segments are masked. */
export function scrubString(text: string): string {
  return maskTokenSegments(redactEmails(redactConnectionStrings(text)).replace(URL_IN_TEXT, (m) => scrubUrl(m)));
}

// A database or cache error can quote the whole connection string (user, password, host). Any non-http URL with credentials-style
// schemes is replaced outright.
const CONNECTION_STRING = /\b(?:postgres(?:ql)?|mysql|mariadb|redis|rediss|mongodb(?:\+srv)?|amqps?|sqlserver):\/\/[^\s'"`<>]+/gi;
export const CONNECTION_STRING_PLACEHOLDER = '[connection-string]';
export function redactConnectionStrings(text: string): string {
  return text.replace(CONNECTION_STRING, CONNECTION_STRING_PLACEHOLDER);
}

// A per-process fallback so the helper still works (and still never logs the address) when no secret is configured,
// for instance in a unit test. References then differ between restarts, which is acceptable: they exist so one
// address can be told apart from another within a run of log lines, not as an identifier.
const FALLBACK_SALT = randomBytes(32);

function saltKey(env: Record<string, string | undefined>): Buffer {
  const secret = env.LOG_REF_SALT?.trim() || env.JWT_SECRET?.trim();
  if (!secret) return FALLBACK_SALT;
  // Domain-separated so the log salt is never the signing secret itself.
  return createHmac('sha256', secret).update('soccernity:log-ref:v1').digest();
}

/**
 * A short, salted, one-way reference for an address (or any other personal string): `ref:1a2b3c4d`. The salt is
 * derived from a server secret, so the reference cannot be reversed by hashing a list of known addresses. It is
 * lower-cased and trimmed first, so the same mailbox always gets the same reference.
 */
export function addressRef(value: string | null | undefined, env: Record<string, string | undefined> = process.env): string {
  if (!value) return 'ref:none';
  const digest = createHmac('sha256', saltKey(env)).update(value.trim().toLowerCase()).digest('hex');
  return `ref:${digest.slice(0, 8)}`;
}

/**
 * The text of an error that is safe to log: addresses removed, and any URL's query string and fragment cut off (a
 * provider error can quote the link it was asked to send). Never the stack, never the error's own fields.
 */
export function safeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return err instanceof Error ? err.name : 'unknown error';
  return scrubString(raw).slice(0, 300);
}
