import { searchStatementTimeoutProblem } from './db/statement-timeout';
import { testClockVarsSet } from './clock/clock';
import { originFromBaseUrl } from './cors-options';
import { DOB_KEY_BYTES, parseDobKey, parseDobKeyRing } from './crypto/dob-crypto';
import { ADMIN_LOGIN_RATE_LIMIT_ENV } from './modules/admin/admin-login-rate-limit';
import { edgePurgeProblem, edgePurgeSettings } from './storage/edge-purge.config';

// B-018. Refuse to start a PRODUCTION process with signing secrets that are
// missing or still the .env.example placeholder.
//
// Before this, an unset ADMIN_JWT_SECRET let the API boot normally and only
// failed later: every admin login returned a 500 after the password had
// already been verified (admin-auth-foundation.module.ts passes the value to
// JwtModule unchecked). And JWT_SECRET/ADMIN_JWT_SECRET left at the
// `replace-me` placeholder were accepted outright, so a deployment could sign
// real session tokens with a publicly known string. Failing at boot is the
// fail-safe: a misconfigured deploy never goes healthy.
//
// Production only (NODE_ENV=production, which Render sets at runtime): local
// development, CI and the e2e suite keep their existing behaviour. Variables
// named here are only the ones whose absence is a security failure; other
// missing values (Postmark, Stripe, R2, GeoLite2) degrade gracefully by design
// and are deliberately not checked here.
export const REQUIRED_PRODUCTION_SECRETS = ['JWT_SECRET', 'ADMIN_JWT_SECRET'] as const;

// B-163 (Decision Log #408 item 1, settling #407 item 1): the two app origins
// feed the CORS allowlist (cors-options.ts) and, for WEB_APP_BASE_URL, every
// emailed link. In production an unset, non-URL, placeholder-host, non-https
// (or localhost) value now refuses to boot, instead of only logging at boot
// and leaving the apps unable to call the API.
export const REQUIRED_PRODUCTION_ORIGINS = ['WEB_APP_BASE_URL', 'ADMIN_APP_BASE_URL'] as const;

const PLACEHOLDER = /^(replace[-_ ]?me.*|changeme|change-me|secret|example)$/i;

// W1-B. What a signing secret may NOT be, beyond blank and the `replace-me` placeholder. Each rule is named in the error
// (the variable and the rule), and a value is never printed.
export const MIN_SIGNING_SECRET_LENGTH = 32;

// The fixture and placeholder secrets that exist in this repository (.env.test.example, the CI and e2e workflows,
// .env.example) and the usual copy-paste suspects. `ci-test-only*` and `e2e-test-only*` are matched by prefix because the
// committed fixtures differ in their tail ("-jwt-secret-...", "-admin-jwt-secret-...").
const KNOWN_PLACEHOLDER_PREFIX = /^(ci-test-only|e2e-test-only|test-only|dev-invitation-opt-out-secret|your[-_ ]|insert[-_ ]|put[-_ ]|replace[-_ ]?me|change[-_ ]?me)/i;
const KNOWN_PLACEHOLDER_EXACT = new Set(['secret', 'password', 'jwtsecret', 'jwt-secret', 'jwt_secret', 'mysecret', 'supersecret', 'example', 'default', 'test', 'testing', 'development', 'dev', 'undefined', 'null']);

function hasShortPeriod(items: readonly string[]): boolean {
  for (let period = 1; period <= items.length / 2; period++) {
    if (items.every((item, i) => item === items[i % period])) return true;
  }
  return false;
}

/** True for one character repeated (`aaaa...`), one word repeated (`secretsecret...`) or a short phrase repeated (`correct-horse-correct-horse...`). */
export function isRepetitive(value: string): boolean {
  if (value.length < 2) return true;
  if (hasShortPeriod([...value])) return true;
  const words = value.split(/[^A-Za-z0-9]+/).filter(Boolean);
  return words.length >= 2 && hasShortPeriod(words);
}

/** The rule a signing secret breaks, or null. The value is never put in the answer. */
export function signingSecretRuleBroken(raw: string | undefined): string | null {
  const v = raw?.trim();
  if (!v) return 'is unset or blank';
  if (PLACEHOLDER.test(v) || KNOWN_PLACEHOLDER_EXACT.has(v.toLowerCase()) || KNOWN_PLACEHOLDER_PREFIX.test(v)) return 'is a placeholder or a test value';
  if (v.length < MIN_SIGNING_SECRET_LENGTH) return `is shorter than ${MIN_SIGNING_SECRET_LENGTH} characters`;
  if (isRepetitive(v)) return 'is one repeated character or word';
  return null;
}

export function findInvalidProductionSecrets(env: Record<string, string | undefined>): string[] {
  const bad: string[] = [];
  for (const name of REQUIRED_PRODUCTION_SECRETS) {
    const rule = signingSecretRuleBroken(env[name]);
    if (rule) bad.push(`${name} (${rule})`);
  }
  // Two secrets sharing a value would defeat the admin/user token isolation
  // (Decision Log #54): a user token could then verify as an admin token.
  const jwt = env.JWT_SECRET?.trim();
  if (jwt && jwt === env.ADMIN_JWT_SECRET?.trim()) {
    bad.push('ADMIN_JWT_SECRET (must differ from JWT_SECRET)');
  }
  return bad;
}

export function findInvalidProductionOrigins(env: Record<string, string | undefined>): string[] {
  // originFromBaseUrl(..., production=true) returns null for: unset/blank, not a
  // URL, not http(s), a placeholder host, not https, or localhost.
  return REQUIRED_PRODUCTION_ORIGINS.filter((name) => originFromBaseUrl(env[name], true) === null);
}

// B-252 (Decision Log #425). DobEncryptionService parses DOB_ENCRYPTION_KEY lazily, on the first date of
// birth it touches, so a bad key used to boot fine and then fail the first sign-up or login. The 32-byte
// rule lives in parseDobKey and is reused here, not copied. Returns false for unset, blank, the
// `replace-me` placeholder, or anything that does not base64-decode to exactly 32 bytes. The key value is
// never read into a message.
export function isValidDobEncryptionKey(env: Record<string, string | undefined>): boolean {
  try {
    parseDobKey(env.DOB_ENCRYPTION_KEY);
    return true;
  } catch {
    return false;
  }
}

// Key rotation (docs/dob-encryption-rollback.md). The three variables are checked as the SET the app will actually
// build its key ring from (the same parseDobKeyRing the app and both scripts use): a malformed
// DOB_ENCRYPTION_KEY_VERSION, a malformed DOB_ENCRYPTION_KEY_PREVIOUS, a previous key equal to the current one, or a
// previous key set while the version is still 1. Returns the problem as a message, or null. The message never
// contains a key value (parseDobKey reports lengths only). What is NOT checkable at boot, so not attempted: whether
// the database still holds values from a version this process has no key for.
export function dobKeyRingProblem(env: Record<string, string | undefined>): string | null {
  try {
    parseDobKeyRing({
      DOB_ENCRYPTION_KEY: env.DOB_ENCRYPTION_KEY,
      DOB_ENCRYPTION_KEY_VERSION: env.DOB_ENCRYPTION_KEY_VERSION,
      DOB_ENCRYPTION_KEY_PREVIOUS: env.DOB_ENCRYPTION_KEY_PREVIOUS,
    });
    return null;
  } catch (err) {
    return (err as Error).message;
  }
}

/**
 * B-265: with object storage configured, production needs a SEPARATE private bucket. Returns the problem as a
 * sentence (no values in it), or null when fine or when storage is not configured at all (S3_BUCKET unset,
 * blank or the placeholder: the app stays "wired but inactive" and every upload answers 503).
 */
export function privateBucketProblem(env: Record<string, string | undefined>): string | null {
  const bucket = env.S3_BUCKET?.trim() ?? '';
  if (bucket === '' || bucket === 'replace-me') return null;
  const priv = env.S3_PRIVATE_BUCKET?.trim() ?? '';
  if (priv === '' || priv === 'replace-me') return 'S3_PRIVATE_BUCKET is missing, blank or still the placeholder.';
  if (priv === bucket) return 'S3_PRIVATE_BUCKET is the same as S3_BUCKET; the private bucket must be a different bucket.';
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// W1-B. Render sets NODE_ENV=production on STAGING too, so every check below runs on both services.
// Each message names the variable and the rule that was broken; none ever prints a value.
// ---------------------------------------------------------------------------------------------------------------------

/** ADMIN_2FA_ENFORCED must be the exact string `true` (two-factor.service.ts reads it the same way: `=== 'true'`). */
export function admin2faProblem(env: Record<string, string | undefined>): string | null {
  return env.ADMIN_2FA_ENFORCED === 'true' ? null : 'ADMIN_2FA_ENFORCED must be exactly "true" (unset, blank or any other value lets admins sign in with a password alone).';
}

// A mail-provider key that is blank or still a placeholder means no email is ever sent: no verification, no password reset, no
// guardian consent. In production that is a broken product, not a graceful degrade.
const EMAIL_KEY_PLACEHOLDER = /^(replace[-_ ]?me.*|change[-_ ]?me|your[-_ ].*|x+|test.*|example|none|null|undefined|todo|tbd)$/i;
export function emailProviderKeyProblem(env: Record<string, string | undefined>): string | null {
  const v = env.EMAIL_PROVIDER_API_KEY?.trim() ?? '';
  if (!v || PLACEHOLDER.test(v) || EMAIL_KEY_PLACEHOLDER.test(v)) {
    return 'EMAIL_PROVIDER_API_KEY is unset, blank or a placeholder (no email would ever be sent).';
  }
  return null;
}

export const TRUST_PROXY_HOPS_MIN = 1;
export const TRUST_PROXY_HOPS_MAX = 3;
/** The hop count when TRUST_PROXY_HOPS is an integer from 1 to 3, else null. */
export function productionTrustProxyHops(env: Record<string, string | undefined>): number | null {
  const v = env.TRUST_PROXY_HOPS?.trim();
  if (!v || !/^\d+$/.test(v)) return null;
  const n = Number(v);
  return n >= TRUST_PROXY_HOPS_MIN && n <= TRUST_PROXY_HOPS_MAX ? n : null;
}
export function trustProxyHopsProblem(env: Record<string, string | undefined>): string | null {
  return productionTrustProxyHops(env) === null
    ? `TRUST_PROXY_HOPS must be an integer from ${TRUST_PROXY_HOPS_MIN} to ${TRUST_PROXY_HOPS_MAX} (unset, not a number or out of range: req.ip would be a proxy's address, or a client could forge its own).`
    : null;
}

// The date-of-birth key values that are committed to this repository as TEST fixtures. A production key equal to one of them
// is a key anyone with read access to the repo has. `.env.test.example` and both CI workflows carry this value; a spec
// (validate-runtime-env.spec.ts) re-reads those files and fails if a fixture appears there that is not listed here.
export const TEST_FIXTURE_DOB_KEYS: readonly string[] = ['ZTJlLXRlc3Qtb25seS1kb2Ita2V5LTMyLWJ5dGVzISE='];

/** True when the key is a known fixture, or decodes to bytes that are obviously not random (one repeated byte, or readable "test" text). */
export function isTestFixtureDobKey(raw: string | undefined): boolean {
  const v = raw?.trim();
  if (!v) return false;
  if (TEST_FIXTURE_DOB_KEYS.includes(v)) return true;
  let bytes: Buffer;
  try {
    bytes = Buffer.from(v, 'base64');
  } catch {
    return false;
  }
  if (bytes.length > 0 && bytes.every((b) => b === bytes[0])) return true;
  return /test|e2e|fixture|example|placeholder|do-not-use/i.test(bytes.toString('latin1'));
}
export function dobKeyFixtureProblem(env: Record<string, string | undefined>): string | null {
  if (isTestFixtureDobKey(env.DOB_ENCRYPTION_KEY)) {
    return 'DOB_ENCRYPTION_KEY is a test fixture value (the one committed in .env.test.example and the CI workflows, or a repeated-byte or readable-text key). Anyone who can read the repository has it.';
  }
  if (isTestFixtureDobKey(env.DOB_ENCRYPTION_KEY_PREVIOUS)) {
    return 'DOB_ENCRYPTION_KEY_PREVIOUS is a test fixture value.';
  }
  return null;
}

/** INVITATION_OPT_OUT_SECRET must be its own secret: set, not a placeholder, and different from both signing secrets. */
export function invitationOptOutSecretProblem(env: Record<string, string | undefined>): string | null {
  const v = env.INVITATION_OPT_OUT_SECRET?.trim() ?? '';
  if (!v || PLACEHOLDER.test(v)) return 'INVITATION_OPT_OUT_SECRET is unset, blank or a placeholder (it used to fall back to JWT_SECRET; in production it must be its own secret).';
  if (v === env.JWT_SECRET?.trim()) return 'INVITATION_OPT_OUT_SECRET must differ from JWT_SECRET.';
  if (v === env.ADMIN_JWT_SECRET?.trim()) return 'INVITATION_OPT_OUT_SECRET must differ from ADMIN_JWT_SECRET.';
  return null;
}

const LOCAL_REDIS_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);

/**
 * REDIS_URL must point at a real Redis in production. Returns the problem as a sentence (the value is never in it), or
 * null. `rediss://` is NOT required (only `redis:` or `rediss:` is accepted). RedisModule keeps its `redis://localhost:6379`
 * fallback for development and tests; this check only runs when NODE_ENV=production.
 */
export function redisUrlProblem(env: Record<string, string | undefined>): string | null {
  const v = env.REDIS_URL?.trim() ?? '';
  if (!v) return 'REDIS_URL is unset or blank (production needs the address of a real Redis).';
  if (PLACEHOLDER.test(v) || KNOWN_PLACEHOLDER_EXACT.has(v.toLowerCase()) || KNOWN_PLACEHOLDER_PREFIX.test(v)) {
    return 'REDIS_URL is a placeholder or a test value.';
  }
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    return 'REDIS_URL is not a valid URL.';
  }
  if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') return 'REDIS_URL must start with redis:// or rediss://.';
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!host) return 'REDIS_URL has no host.';
  if (LOCAL_REDIS_HOSTS.has(host)) return 'REDIS_URL points at this machine (localhost, 127.0.0.1, ::1 or 0.0.0.0); production needs a hosted Redis.';
  return null;
}

/**
 * The start-up lines the API prints once the checks have passed: the proxy hop count, and yes/no for the safety switches, the Redis address and the edge purge settings.
 * Nothing secret: a number, and booleans.
 */
export function startupSummaryLines(env: Record<string, string | undefined>): string[] {
  const hops = env.TRUST_PROXY_HOPS?.trim();
  return [
    `[startup] TRUST_PROXY_HOPS=${hops ? hops : 'unset (no proxy trusted)'}`,
    `[startup] ADMIN_2FA_ENFORCED=${env.ADMIN_2FA_ENFORCED === 'true' ? 'true' : 'not true'}`,
    `[startup] email provider key configured=${emailProviderKeyProblem(env) === null ? 'yes' : 'no'}`,
    `[startup] INVITATION_OPT_OUT_SECRET configured and separate from the signing secrets=${invitationOptOutSecretProblem(env) === null ? 'yes' : 'no'}`,
    `[startup] REDIS_URL configured and not local=${redisUrlProblem(env) === null ? 'yes' : 'no'}`,
    `[startup] EDGE_PURGE configured=${edgePurgeSettings(env) === null ? 'no' : 'yes'}`,
  ];
}

export function assertProductionEnv(env: Record<string, string | undefined> = process.env): void {
  if (env.NODE_ENV !== 'production') return;
  const bad = findInvalidProductionSecrets(env);
  if (bad.length > 0) {
    throw new Error(
      `Refusing to start: these secrets are missing, placeholders, or too weak: ${bad.join(', ')}. ` +
        `A signing secret must be at least ${MIN_SIGNING_SECRET_LENGTH} characters, not a placeholder or test value, and not one repeated character or word. ` +
        'Generate one with `openssl rand -base64 48` and set it in the Render dashboard (see docs/deployment.md).',
    );
  }
  // backend/test-clock-qa: the QA test clock must never reach a real deployment. A frozen or shifted
  // clock would let Contest phases, vote locks and points run on the wrong day for real users.
  const testClock = testClockVarsSet(env);
  if (testClock.length > 0) {
    throw new Error(
      `Refusing to start: the QA test clock is configured in production (${testClock.join(', ')}). ` +
        'Remove these variables; they are only for QA runs (see docs/deployment.md).',
    );
  }
  // The QA admin login limit (admin-login-rate-limit.ts) must never reach a real deployment: any non-blank value
  // would loosen the 5-per-15-minutes limit on the Admin Console sign-in (Decision Log #190).
  if ((env[ADMIN_LOGIN_RATE_LIMIT_ENV]?.trim() ?? '') !== '') {
    throw new Error(
      `Refusing to start: the QA admin login limit is configured in production (${ADMIN_LOGIN_RATE_LIMIT_ENV}). ` +
        'Remove this variable; it is only for QA runs (see docs/deployment.md).',
    );
  }
  // The search time limit is optional, but a value that is set must be in range (db/statement-timeout.ts).
  const searchTimeoutProblem = searchStatementTimeoutProblem(env);
  if (searchTimeoutProblem) throw new Error(`Refusing to start: ${searchTimeoutProblem}`);
  const badOrigins = findInvalidProductionOrigins(env);
  if (badOrigins.length > 0) {
    throw new Error(
      `Refusing to start: these app URLs are missing or not a real https URL (unset, not a URL, a placeholder host, http, or localhost): ${badOrigins.join(', ')}. ` +
        'Set the deployed https origins in the Render dashboard (see docs/deployment.md).',
    );
  }
  // B-252: the same key also protects the two-factor secrets once B-086 is built.
  if (!isValidDobEncryptionKey(env)) {
    throw new Error(
      `Refusing to start: DOB_ENCRYPTION_KEY is missing, blank, still the placeholder, or not valid base64 for exactly ${DOB_KEY_BYTES} bytes. ` +
        'Generate one with `openssl rand -base64 32` and set it in the Render dashboard (see docs/deployment.md).',
    );
  }
  const bucketProblem = privateBucketProblem(env);
  if (bucketProblem) {
    throw new Error(
      `Refusing to start: ${bucketProblem} Private files (pending and rejected media, uploads in quarantine, data exports) ` +
        'must live in a bucket with no public address (see docs/deployment.md).',
    );
  }
  const keyRingProblem = dobKeyRingProblem(env);
  if (keyRingProblem) {
    throw new Error(
      `Refusing to start: the date-of-birth key settings are invalid. ${keyRingProblem} ` +
        'See the rotation procedure in docs/dob-encryption-rollback.md.',
    );
  }  // W1-B. The five settings below were each "graceful" before (a warning, a fallback, or a silent default). On a real
  // deployment each one is a safety control, so a missing or unsafe value refuses the boot, on staging as well.
  const fixtureProblem = dobKeyFixtureProblem(env);
  if (fixtureProblem) {
    throw new Error(`Refusing to start: ${fixtureProblem} Generate a fresh key with \`openssl rand -base64 32\` (see docs/deployment.md).`);
  }
  const unsafe = [
    admin2faProblem(env),
    emailProviderKeyProblem(env),
    trustProxyHopsProblem(env),
    invitationOptOutSecretProblem(env),
    redisUrlProblem(env),
    // Decision Log #945: published media is served from a cached address; without the purge settings a deleted file would stay visible there.
    edgePurgeProblem(env),
  ].filter((p): p is string => p !== null);
  if (unsafe.length > 0) {
    throw new Error(`Refusing to start: ${unsafe.join(' ')} Set them in the Render dashboard on this service (see docs/deployment.md, "Start-up checks").`);
  }
}
