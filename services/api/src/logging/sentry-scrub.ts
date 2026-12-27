import { EMAIL_PLACEHOLDER, scrubString, scrubUrl, TOKEN_SEGMENT } from './log-safety';

// W1-B. The ONE function every event and transaction passes through before it leaves the process for the error
// service (instrument.ts wires it into `beforeSend`, `beforeSendTransaction` and `beforeBreadcrumb`).
//
// What leaves is deliberately thin: where it happened, what kind of error, and an internal id. What is removed:
//   (a) query strings (and fragments) from every URL
//   (b) request bodies, cookies, and authorization / cookie headers (every header outside a short allowlist)
//   (c) path segments that carry a credential: known routes, plus any long opaque segment
//   (d) email addresses in messages, breadcrumbs and extra data, replaced with `[email]`
//   (e) any field named like dob, dateOfBirth, guardian*, token, password, code, secret, authorization
//
// The front-end apps (apps/web, apps/admin, apps/mobile) do not initialise Sentry today, so there is no second
// copy of this. If one ever does, move this file to packages/shared rather than copying it.

export const FILTERED = '[Filtered]';
const MAX_DEPTH = 8;

// A field whose NAME says it holds something that must not leave. `code` is matched as a whole word or as the tail
// of a credential-ish name (verification code, backup code), not `statusCode` or `errorCode`, which are harmless and
// useful when reading an error.
const SENSITIVE_KEY =
  /^(dob|dateofbirth|date_of_birth|birthdate|birth_date|authorization|proxy-authorization|cookie|set-cookie|cookies|code|passwd|pwd)$|guardian|token|password|secret|(?:otp|totp|mfa|backup|recovery|verification|consent|reset|auth|invite|invitation|access)[_-]?code$|api[_-]?key|private[_-]?key|credential/i;

const SAFE_HEADERS = new Set(['user-agent', 'content-type', 'content-length', 'accept', 'accept-language', 'host', 'origin']);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Recursively scrubs any value: sensitive-named fields are filtered, strings are scrubbed. Does not mutate its input. */
export function scrubValue(value: unknown, depth = 0, seen: WeakSet<object> = new WeakSet()): unknown {
  if (typeof value === 'string') return scrubString(value);
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return FILTERED;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  if (Array.isArray(value)) return value.map((v) => scrubValue(v, depth + 1, seen));
  if (!isPlainObject(value)) return typeof (value as { toString?: unknown }).toString === 'function' ? scrubString(String(value)) : FILTERED;
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    out[key] = SENSITIVE_KEY.test(key) ? FILTERED : scrubValue(v, depth + 1, seen);
  }
  return out;
}

// Keys on an event/transaction that hold URLs or names derived from them.
const URL_KEYS = new Set(['url', 'http.url', 'url.full', 'http.target', 'url.path', 'http.route', 'transaction', 'description', 'name']);
const QUERY_KEYS = new Set(['http.query', 'url.query', 'query_string', 'http.fragment', 'url.fragment']);

function scrubSpanData(data: unknown): unknown {
  if (!isPlainObject(data)) return scrubValue(data);
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(data)) {
    if (QUERY_KEYS.has(key)) continue;
    if (SENSITIVE_KEY.test(key)) out[key] = FILTERED;
    else if (URL_KEYS.has(key) && typeof v === 'string') out[key] = key === 'description' || key === 'name' ? scrubString(v) : scrubUrl(scrubString(v));
    else out[key] = scrubValue(v);
  }
  return out;
}

function scrubRequest(request: unknown): unknown {
  if (!isPlainObject(request)) return undefined;
  const out: Record<string, unknown> = {};
  if (typeof request.url === 'string') out.url = scrubUrl(request.url);
  if (typeof request.method === 'string') out.method = request.method;
  if (isPlainObject(request.headers)) {
    const headers: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(request.headers)) {
      if (SAFE_HEADERS.has(k.toLowerCase()) && typeof v === 'string') headers[k] = scrubString(v);
    }
    out.headers = headers;
  }
  // Deliberately dropped: data (the body), cookies, query_string, env (carries the client address).
  return out;
}

function scrubUser(user: unknown): unknown {
  // The internal user id is how a report is matched to a row; nothing else about the person goes.
  if (!isPlainObject(user)) return undefined;
  return typeof user.id === 'string' || typeof user.id === 'number' ? { id: user.id } : undefined;
}

function scrubExceptions(exception: unknown): unknown {
  if (!isPlainObject(exception) || !Array.isArray(exception.values)) return exception;
  return {
    ...exception,
    values: exception.values.map((ex: unknown) => {
      if (!isPlainObject(ex)) return ex;
      return { ...ex, ...(typeof ex.value === 'string' ? { value: scrubString(ex.value) } : {}) };
    }),
  };
}

function scrubCommon(event: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...event };

  if ('request' in out) {
    const request = scrubRequest(out.request);
    if (request === undefined) delete out.request;
    else out.request = request;
  }
  if ('user' in out) {
    const user = scrubUser(out.user);
    if (user === undefined) delete out.user;
    else out.user = user;
  }
  if (typeof out.message === 'string') out.message = scrubString(out.message);
  if (isPlainObject(out.logentry)) out.logentry = scrubValue(out.logentry);
  if (typeof out.transaction === 'string') out.transaction = scrubString(out.transaction);
  if ('exception' in out) out.exception = scrubExceptions(out.exception);
  if ('extra' in out) out.extra = scrubValue(out.extra);
  if ('tags' in out) out.tags = scrubValue(out.tags);
  if (isPlainObject(out.contexts)) {
    const contexts: Record<string, unknown> = {};
    for (const [name, ctx] of Object.entries(out.contexts)) {
      contexts[name] = name === 'trace' && isPlainObject(ctx) ? { ...ctx, ...('data' in ctx ? { data: scrubSpanData(ctx.data) } : {}) } : scrubValue(ctx);
    }
    out.contexts = contexts;
  }
  if (Array.isArray(out.breadcrumbs)) out.breadcrumbs = out.breadcrumbs.map((b) => scrubBreadcrumb(b));
  if (isPlainObject(out.sdkProcessingMetadata)) {
    // Carries a second copy of the raw request (headers, cookies, body) until the SDK strips it on send.
    const { normalizedRequest: _n, request: _r, ...rest } = out.sdkProcessingMetadata;
    void _n;
    void _r;
    out.sdkProcessingMetadata = rest;
  }
  return out;
}

/** Scrubs one breadcrumb (also wired into `beforeBreadcrumb`, since console breadcrumbs copy log lines verbatim). */
export function scrubBreadcrumb<T>(crumb: T): T {
  if (!isPlainObject(crumb)) return crumb;
  const out: Record<string, unknown> = { ...crumb };
  if (typeof out.message === 'string') out.message = scrubString(out.message);
  if ('data' in out) {
    const data = out.data;
    if (isPlainObject(data)) {
      const d: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(data)) {
        if (QUERY_KEYS.has(k)) continue;
        if (SENSITIVE_KEY.test(k)) d[k] = FILTERED;
        else if (typeof v === 'string' && (k === 'url' || k === 'to' || k === 'from')) d[k] = scrubUrl(scrubString(v));
        else d[k] = scrubValue(v);
      }
      out.data = d;
    } else {
      out.data = scrubValue(data);
    }
  }
  return out as T;
}

/** For `beforeSend`. */
export function scrubEvent<T>(event: T): T {
  if (!isPlainObject(event)) return event;
  return scrubCommon(event) as T;
}

/** For `beforeSendTransaction`: the event scrub plus every span's description and data. */
export function scrubTransaction<T>(event: T): T {
  if (!isPlainObject(event)) return event;
  const out = scrubCommon(event);
  if (Array.isArray(out.spans)) {
    out.spans = out.spans.map((span: unknown) => {
      if (!isPlainObject(span)) return span;
      const s: Record<string, unknown> = { ...span };
      if (typeof s.description === 'string') s.description = scrubString(s.description);
      if ('data' in s) s.data = scrubSpanData(s.data);
      return s;
    });
  }
  return out as T;
}

export { EMAIL_PLACEHOLDER, TOKEN_SEGMENT, scrubString, scrubUrl };
