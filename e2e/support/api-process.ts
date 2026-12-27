import { spawn, type ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as net from 'net';
import * as path from 'path';
import { API_LOG, EMAIL_LOG, FAKE_MEDIA, PORTS, REPO, RUN_DIR, URLS } from './stack';

// The real API process, started and (for the Contest phase scenes of spec 17) RESTARTED on a new
// test-clock instant. The API clock is environment-only (TEST_CLOCK_ISO, services/api/src/clock),
// so moving it means restarting the process; there is deliberately no HTTP endpoint that moves it.
//
// global-setup.ts starts the first API through spawnApi() and the pid is written to .run/api.pid so
// a Playwright worker (a different process) can stop it and start the next one. Teardown calls
// stopApi() and so also stops whichever API is running at the end.

export const API_PID_FILE = path.join(RUN_DIR, 'api.pid');

export interface ApiClock {
  /** An ISO-8601 instant with a zone, e.g. 2026-11-05T02:00:00Z. Omitted = the real clock. */
  iso?: string;
  /** Let the clock run on from `iso` instead of freezing it. */
  advance?: boolean;
  /** Start the API with NO object store configured (the S3_* placeholders), as a fresh deployment is. */
  noObjectStore?: boolean;
  /** MEDIA_UPLOADS_ENABLED (B-306). Default true; false starts the API with uploads switched off. */
  mediaUploads?: boolean;
}

// ffmpeg / ffprobe for the video half of the media pipeline: the static binaries from the harness's own
// devDependencies, if installed (a video upload FAILS CLOSED without them, so the video tests skip).
function videoTools(): { ffmpeg: string; ffprobe: string } {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ffmpeg = require('ffmpeg-static') as string | null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ffprobe = (require('ffprobe-static') as { path?: string }).path;
    return { ffmpeg: ffmpeg ?? '', ffprobe: ffprobe ?? '' };
  } catch {
    return { ffmpeg: '', ffprobe: '' };
  }
}

/** Everything the API process needs. The three test-clock variables are always written (blank when unused). */
export function apiEnvironment(dbUrl: string, redisUrl: string, clock: ApiClock = {}): NodeJS.ProcessEnv {
  const iso = clock.iso?.trim() ?? '';
  return {
    ...process.env,
    NO_COLOR: '1',
    PORT: String(PORTS.api),
    DATABASE_URL: dbUrl,
    DIRECT_URL: dbUrl,
    REDIS_URL: redisUrl,
    // Email links must point at the QA web server; the email provider stays
    // un-configured on purpose so every would-be email (with its link/token)
    // is written to the API log, which the tests read.
    WEB_APP_BASE_URL: URLS.web,
    // CORS allowlist (QA D-01 fix): the API answers cross-origin browser calls
    // only from these two origins (plus localhost outside production).
    ADMIN_APP_BASE_URL: URLS.admin,
    EMAIL_PROVIDER_API_KEY: 'replace-me',
    // Never let a QA run reach Stripe (the root .env may hold a real test key).
    STRIPE_SECRET_KEY: 'replace-me',
    STRIPE_PUBLISHABLE_KEY: 'replace-me',
    // The default 5/60s auth throttle is far below what a full onboarding
    // suite needs; the throttle itself is covered by services/api's own e2e.
    AUTH_RATE_LIMIT_MAX: '1000',
    // Global API rate limit: a full QA run is hundreds of requests from one IP in minutes, so force the
    // production limits (120 / 600 / 30 / 10) out of the way. The limiter has its own unit and HTTP specs.
    GLOBAL_RATE_LIMIT_USER_MAX: '1000000',
    GLOBAL_RATE_LIMIT_USER_WINDOW_MS: '60000',
    GLOBAL_RATE_LIMIT_ANON_MAX: '1000000',
    GLOBAL_RATE_LIMIT_ANON_WINDOW_MS: '60000',
    GLOBAL_RATE_LIMIT_WRITE_MAX: '1000000',
    GLOBAL_RATE_LIMIT_WRITE_WINDOW_MS: '60000',
    GLOBAL_RATE_LIMIT_UPLOAD_MAX: '1000000',
    GLOBAL_RATE_LIMIT_UPLOAD_WINDOW_MS: '60000',
    GLOBAL_RATE_LIMIT_REFRESH_IP_MAX: '1000000',
    GLOBAL_RATE_LIMIT_REFRESH_IP_WINDOW_MS: '60000',
    GLOBAL_RATE_LIMIT_REFRESH_TOKEN_MAX: '1000000',
    GLOBAL_RATE_LIMIT_REFRESH_TOKEN_WINDOW_MS: '60000',
    // Auth limits for shared networks (B-256): a full QA run signs up, logs in and resets far more than 30 / 60 / 5 per
    // 10-15 minutes from one IP and one set of emails, and the Redis counters outlive a restart of the API. Forced out of
    // the way; the real numbers are proven by services/api's auth-limits specs (unit, HTTP and real-Redis e2e).
    AUTH_SIGNUP_RATE_LIMIT_MAX: '1000000',
    AUTH_SIGNUP_RATE_LIMIT_WINDOW_MS: '600000',
    AUTH_LOGIN_FAILED_ATTEMPTS_MAX: '1000000',
    AUTH_LOGIN_FAILED_ATTEMPTS_WINDOW_MS: '900000',
    AUTH_LOGIN_ACCOUNT_CEILING_MAX: '1000000',
    AUTH_LOGIN_ACCOUNT_CEILING_WINDOW_MS: '86400000',
    AUTH_IP_CEILING_MAX: '1000000',
    AUTH_IP_CEILING_WINDOW_MS: '600000',
    AUTH_FORGOT_PASSWORD_EMAIL_MAX: '1000000',
    AUTH_FORGOT_PASSWORD_EMAIL_WINDOW_MS: '3600000',
    // Admin sign-in (Decision Log #190): 5 attempts per 15 minutes per IP in production, on its own counter. One whole run
    // signs in as many admins from one IP, so the QA stack raises the number of attempts. QA ONLY: the API refuses to
    // start in production with this variable set (validate-runtime-env.ts). adminToken() still caches one real login.
    ADMIN_LOGIN_RATE_LIMIT_MAX: '1000000',
    TRUST_PROXY_HOPS: '',
    // FC10 (B-240): the post media pipeline talks to the local stand-ins in support/fake-media-services.ts
    // (an S3-compatible store and Amazon Rekognition). The real code runs unchanged; only the vendors'
    // answers are fixed. The sweeps run every minute, so the media specs wait up to ~70 s for a decision.
    S3_ENDPOINT: FAKE_MEDIA.storage,
    S3_BUCKET: clock.noObjectStore ? 'replace-me' : FAKE_MEDIA.bucket,
    // B-265: the private bucket. Production refuses to start with a store and no private bucket, so the QA stack runs
    // the same two-bucket layout (and, like S3_BUCKET, goes inactive together with the store for spec 19).
    S3_PRIVATE_BUCKET: clock.noObjectStore ? 'replace-me' : FAKE_MEDIA.privateBucket,
    S3_ACCESS_KEY: clock.noObjectStore ? 'replace-me' : 'qa-access-key',
    S3_SECRET_KEY: clock.noObjectStore ? 'replace-me' : 'qa-secret-key',
    S3_REGION: 'us-east-1',
    S3_PUBLIC_BASE_URL: '',
    REKOGNITION_ACCESS_KEY_ID: 'qa-rekognition-key',
    REKOGNITION_SECRET_ACCESS_KEY: 'qa-rekognition-secret',
    REKOGNITION_REGION: 'eu-west-1',
    AWS_ENDPOINT_URL_REKOGNITION: FAKE_MEDIA.rekognition,
    // B-306 (Decision Log #501): the upload switch. ON explicitly, so a launcher that sets NODE_ENV=production cannot
    // switch the media specs off; spec 59 restarts the API with it false.
    MEDIA_UPLOADS_ENABLED: clock.mediaUploads === false ? 'false' : 'true',
    FFMPEG_PATH: videoTools().ffmpeg,
    FFPROBE_PATH: videoTools().ffprobe,
    // B-062 / B-285 web push: a TEST-ONLY VAPID key pair (generated for this harness, protects nothing) so GET
    // /notification-settings/push answers available: true. Spec 44 subscribes with a fake browser endpoint, so no
    // real push is ever sent.
    VAPID_PUBLIC_KEY: 'BJNYZ1kduSV34apmZdOVsDZFns9UG4cpl2Rzp769pzgepWRnoZJKyKoav3X9V2Hsyacf6w60H8JbGciisLcZ0Lw',
    VAPID_PRIVATE_KEY: 'L1WQb-I1iwcBEebuknCCuxqaCGcRLWrr5OUY-QAsdGA',
    VAPID_SUBJECT: 'mailto:support@soccernity.com',
    TEST_CLOCK_ISO: iso,
    E2E_TEST_CLOCK: iso ? '1' : '',
    TEST_CLOCK_ADVANCE: iso && clock.advance ? '1' : '',
  };
}

/**
 * Starts `node dist/main.js` (already built) and records its pid. `truncateLog` is true only for the first start.
 *
 * The API runs DETACHED (its own process group; no console window on Windows) with its stdout and stderr going
 * to the log file the tests read, and the child is unref'd so it never keeps the launching Playwright process
 * alive. Without this, on Windows a Playwright worker that restarts the API (spec 17, 19) can have the old API
 * take its console with it when the worker exits, and an API started by global setup can outlive a crashed run.
 * It is still stopped the same way as before: stopApi() kills the pid in .run/api.pid, and global teardown also
 * calls child.kill(), both of which work on a detached process.
 */
export function spawnApi(env: NodeJS.ProcessEnv, truncateLog: boolean): ChildProcess {
  fs.mkdirSync(RUN_DIR, { recursive: true });
  const log = fs.openSync(API_LOG, truncateLog ? 'w' : 'a');
  if (truncateLog) fs.writeFileSync(EMAIL_LOG, '');
  const child = spawn('node', ['-r', path.join(__dirname, 'email-capture.js'), 'dist/main.js'], {
    cwd: path.join(REPO, 'services', 'api'),
    env: { ...env, QA_EMAIL_LOG: EMAIL_LOG },
    stdio: ['ignore', log, log],
    detached: true,
    windowsHide: true,
  });
  child.unref();
  if (child.pid) fs.writeFileSync(API_PID_FILE, String(child.pid));
  return child;
}

/** Env variables whose values must never be echoed from the log. */
const SECRET_ENV_NAME = /SECRET|TOKEN|PASSWORD|KEY|DSN|DATABASE|REDIS|DIRECT_URL/i;

/** Takes tokens, passwords, keys, connection strings and addresses out of a log excerpt. */
export function redactLog(text: string, env: NodeJS.ProcessEnv = process.env): string {
  let out = text;
  for (const [name, value] of Object.entries(env)) {
    if (value && value.length >= 8 && SECRET_ENV_NAME.test(name)) out = out.split(value).join('[redacted]');
  }
  return out
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@"']+@/gi, '$1[redacted]@')
    .replace(/\bBearer\s+[^\s"',]+/gi, 'Bearer [redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, '[redacted-jwt]')
    .replace(/((?:token|secret|password|passwd|authorization|cookie|dsn|api[_-]?key)[A-Za-z]*["']?\s*[:=]\s*["']?)[^\s"'&,}]+/gi, '$1[redacted]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[redacted]');
}

/** The last `lines` lines of the API log, redacted, for a start-up failure message. */
function apiLogTail(lines = 40): string {
  try {
    const all = fs.readFileSync(API_LOG, 'utf8').split(/\r?\n/).filter((l) => l.trim() !== '');
    return redactLog(all.slice(-lines).join('\n'));
  } catch {
    return '(the API log could not be read)';
  }
}

export async function waitForApiHealth(timeoutMs = 240_000): Promise<void> {
  const start = Date.now();
  for (;;) {
    try {
      const res = await fetch(`${URLS.api}/health`);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    if (Date.now() - start > timeoutMs) {
      throw new Error(
        `API /health never became healthy after ${Math.round(timeoutMs / 1000)} s. Last lines of the API log (redacted):
${apiLogTail()}`,
      );
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

function portOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1');
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

/** Stops the API recorded in .run/api.pid (if any) and waits for its port to close. */
export async function stopApi(): Promise<void> {
  if (fs.existsSync(API_PID_FILE)) {
    const pid = Number(fs.readFileSync(API_PID_FILE, 'utf8').trim());
    if (pid) {
      try {
        process.kill(pid);
      } catch {
        /* already gone */
      }
    }
    fs.rmSync(API_PID_FILE, { force: true });
  }
  const start = Date.now();
  while (await portOpen(PORTS.api)) {
    if (Date.now() - start > 30_000) throw new Error(`The API on port ${PORTS.api} did not stop`);
    await new Promise((r) => setTimeout(r, 300));
  }
}

/**
 * Stops the running API and starts a new one on the given test-clock instant (or on the real clock
 * when `clock.iso` is omitted). Database and Redis are the QA ones global-setup created.
 */
export async function restartApi(clock: ApiClock = {}): Promise<void> {
  const dbUrl = process.env.QA_DATABASE_URL;
  const redisUrl = process.env.QA_REDIS_URL;
  if (!dbUrl || !redisUrl) throw new Error('QA_DATABASE_URL / QA_REDIS_URL are not set: global-setup has not run.');
  await stopApi();
  const child = spawnApi(apiEnvironment(dbUrl, redisUrl, clock), false);
  child.unref();
  await waitForApiHealth();
}
