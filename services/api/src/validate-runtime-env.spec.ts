import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import {
  TEST_FIXTURE_DOB_KEYS,
  assertProductionEnv,
  findInvalidProductionOrigins,
  findInvalidProductionSecrets,
  isRepetitive,
  isTestFixtureDobKey,
  privateBucketProblem,
  productionTrustProxyHops,
  redisUrlProblem,
  signingSecretRuleBroken,
  startupSummaryLines,
} from './validate-runtime-env';

// Realistic, distinct, non-repetitive values (the W1-B checks refuse short, repeated and placeholder secrets).
const STRONG_JWT = 'Kq7vZp3Xn9Rt2LwY8mBd5CfHs1JgUa6EoNiTxVyQkMc4';
const STRONG_ADMIN_JWT = 'Wd2Hf8Zr5Ns1Pq9XbLmT3GvJyCa7KuEoQiR6VtYxBn0M';
const STRONG_OPT_OUT = 'Pm4Ue9Sx1Jb6Gq3Dz8Nh5Ft2Wy7Ka0Lc4Rv9Xo6TiEs';
const GOOD_SECRETS = { JWT_SECRET: STRONG_JWT, ADMIN_JWT_SECRET: STRONG_ADMIN_JWT };
// W1-B: the four settings that are required in production on staging as well.
const GOOD_SAFETY = {
  ADMIN_2FA_ENFORCED: 'true',
  EMAIL_PROVIDER_API_KEY: 'a1b2c3d4-e5f6-4789-a0b1-c2d3e4f5a6b7',
  TRUST_PROXY_HOPS: '1',
  INVITATION_OPT_OUT_SECRET: STRONG_OPT_OUT,
};
const GOOD_URLS = { WEB_APP_BASE_URL: 'https://soccernity.com', ADMIN_APP_BASE_URL: 'https://admin.soccernity.com' };
// A deterministic, NON-repetitive key of the given length (the W1-B check refuses a key that is one repeated byte).
const realKey = (seed: number, bytes = 32) => createHash('sha512').update(`spec-key-${seed}`).digest().subarray(0, bytes).toString('base64');
const GOOD_DOB_KEY = realKey(7);
const GOOD_REDIS = { REDIS_URL: 'redis://default:Xq9mT2vLr5@eu1-example-cache.upstash.io:6379' };
// Decision Log #945: media is served from a cached address, so a production environment that has one also has the purge settings.
const STRONG_PURGE_ZONE = '5d3f0a9c7b2e4816a0c9d7e1f4b8a263';
const STRONG_PURGE_TOKEN = 'Zt8Qw3Lk6Vn1Bx9Hs4Dc7Ym2Pf5Ra0Ug3Je6Ko8';
const GOOD_EDGE = {
  S3_PUBLIC_BASE_URL: 'https://media.soccernity.com',
  EDGE_PURGE_ZONE_ID: STRONG_PURGE_ZONE,
  EDGE_PURGE_API_TOKEN: STRONG_PURGE_TOKEN,
};
const GOOD = { ...GOOD_SECRETS, ...GOOD_URLS, ...GOOD_SAFETY, ...GOOD_REDIS, ...GOOD_EDGE, DOB_ENCRYPTION_KEY: GOOD_DOB_KEY };

describe('assertProductionEnv (B-018)', () => {
  it('refuses a search time limit that is set but outside 1000 to 60000 (SEARCH_STATEMENT_TIMEOUT_MS), and accepts it unset or in range', () => {
    const env = { NODE_ENV: 'production', ...GOOD };
    expect(() => assertProductionEnv(env)).not.toThrow();
    expect(() => assertProductionEnv({ ...env, SEARCH_STATEMENT_TIMEOUT_MS: '10000' })).not.toThrow();
    for (const bad of ['500', '60001', 'abc']) {
      expect(() => assertProductionEnv({ ...env, SEARCH_STATEMENT_TIMEOUT_MS: bad })).toThrow(/SEARCH_STATEMENT_TIMEOUT_MS/);
    }
  });

  it('does nothing outside production, whatever is missing', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'development' })).not.toThrow();
    expect(() => assertProductionEnv({ NODE_ENV: 'test', JWT_SECRET: 'replace-me' })).not.toThrow();
    expect(() => assertProductionEnv({})).not.toThrow();
  });

  it('passes in production with two distinct real secrets and real app URLs', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'production', ...GOOD })).not.toThrow();
  });

  it('does not check the app URLs outside production', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'development', WEB_APP_BASE_URL: 'http://localhost:5173' })).not.toThrow();
    expect(() => assertProductionEnv({ NODE_ENV: 'test', ...GOOD_SECRETS })).not.toThrow();
  });

  it('refuses to start in production when ADMIN_JWT_SECRET is unset (it used to boot and 500 on admin login)', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'production', ...GOOD_URLS, JWT_SECRET: GOOD.JWT_SECRET })).toThrow(/ADMIN_JWT_SECRET/);
  });

  it('refuses to start in production when JWT_SECRET is unset', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'production', ...GOOD_URLS, ADMIN_JWT_SECRET: GOOD.ADMIN_JWT_SECRET })).toThrow(/JWT_SECRET/);
  });

  it.each([['replace-me'], ['Replace-Me'], ['replace-me-please'], ['changeme'], ['  '], ['']])(
    'refuses a placeholder / blank secret (%p)',
    (value) => {
      expect(() => assertProductionEnv({ NODE_ENV: 'production', ...GOOD, JWT_SECRET: value })).toThrow(/JWT_SECRET/);
      expect(() => assertProductionEnv({ NODE_ENV: 'production', ...GOOD, ADMIN_JWT_SECRET: value })).toThrow(/ADMIN_JWT_SECRET/);
    },
  );

  it('refuses when both secrets are the same value (would defeat admin/user token isolation)', () => {
    expect(() =>
      assertProductionEnv({ NODE_ENV: 'production', ...GOOD_URLS, JWT_SECRET: STRONG_JWT, ADMIN_JWT_SECRET: STRONG_JWT }),
    ).toThrow(/must differ/);
  });

  it('names every offender and never prints a secret value', () => {
    let message = '';
    try {
      assertProductionEnv({ NODE_ENV: 'production', ...GOOD_URLS, JWT_SECRET: 'replace-me', ADMIN_JWT_SECRET: '' });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('JWT_SECRET');
    expect(message).toContain('ADMIN_JWT_SECRET');
    expect(message).not.toContain('replace-me');
  });

  it('findInvalidProductionSecrets lists nothing for good values', () => {
    expect(findInvalidProductionSecrets(GOOD)).toEqual([]);
  });
});

describe('assertProductionEnv: app origins (B-163)', () => {
  const prod = (over: Record<string, string | undefined>) => ({ NODE_ENV: 'production', ...GOOD, ...over });

  it.each(['WEB_APP_BASE_URL', 'ADMIN_APP_BASE_URL'])('refuses to start when %s is unset', (name) => {
    expect(() => assertProductionEnv(prod({ [name]: undefined }))).toThrow(new RegExp(name));
  });

  it.each(['WEB_APP_BASE_URL', 'ADMIN_APP_BASE_URL'])('refuses to start when %s is blank', (name) => {
    expect(() => assertProductionEnv(prod({ [name]: '   ' }))).toThrow(new RegExp(name));
  });

  it.each([
    ['not a URL', 'soccernity dot com'],
    ['no scheme', 'soccernity.com'],
    ['a non-http scheme', 'ftp://soccernity.com'],
    ['a .example placeholder host', 'https://web.example'],
    ['the bare placeholder host', 'https://example'],
    ['a replace-me host', 'https://replace-me.onrender.com'],
    ['plain http', 'http://soccernity.com'],
    ['localhost over https', 'https://localhost:5173'],
    ['localhost over http', 'http://localhost:5173'],
    ['127.0.0.1', 'https://127.0.0.1'],
  ])('refuses %s (%s)', (_label, value) => {
    for (const name of ['WEB_APP_BASE_URL', 'ADMIN_APP_BASE_URL']) {
      expect(() => assertProductionEnv(prod({ [name]: value }))).toThrow(new RegExp(name));
    }
  });

  it('names every offending URL and no secret', () => {
    let message = '';
    try {
      assertProductionEnv(prod({ WEB_APP_BASE_URL: undefined, ADMIN_APP_BASE_URL: 'http://localhost:5174' }));
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('WEB_APP_BASE_URL');
    expect(message).toContain('ADMIN_APP_BASE_URL');
    expect(message).not.toContain(GOOD.JWT_SECRET);
  });

  it('accepts https origins with a port or a path', () => {
    expect(() =>
      assertProductionEnv(prod({ WEB_APP_BASE_URL: 'https://app.soccernity.com:8443/', ADMIN_APP_BASE_URL: 'https://admin.soccernity.com/x' })),
    ).not.toThrow();
  });

  it('findInvalidProductionOrigins lists nothing for good values', () => {
    expect(findInvalidProductionOrigins(GOOD)).toEqual([]);
  });
});

describe('assertProductionEnv: the QA test clock (backend/test-clock-qa)', () => {
  const PROD = { NODE_ENV: 'production', ...GOOD };

  it('passes in production when no test-clock variable is set (or they are blank)', () => {
    expect(() => assertProductionEnv(PROD)).not.toThrow();
    expect(() => assertProductionEnv({ ...PROD, TEST_CLOCK_ISO: '', E2E_TEST_CLOCK: '  ' })).not.toThrow();
  });

  it.each([
    [{ TEST_CLOCK_ISO: '2026-11-05T10:00:00Z' }, 'TEST_CLOCK_ISO'],
    [{ E2E_TEST_CLOCK: '1' }, 'E2E_TEST_CLOCK'],
    [{ TEST_CLOCK_ADVANCE: '1' }, 'TEST_CLOCK_ADVANCE'],
    [{ TEST_CLOCK_ISO: '2026-11-05T10:00:00Z', E2E_TEST_CLOCK: '1' }, 'TEST_CLOCK_ISO, E2E_TEST_CLOCK'],
  ])('REFUSES TO START in production when %j is set', (vars, named) => {
    expect(() => assertProductionEnv({ ...PROD, ...vars })).toThrow(/Refusing to start: the QA test clock/);
    expect(() => assertProductionEnv({ ...PROD, ...vars })).toThrow(named);
  });

  it('refuses even when every other production check would pass', () => {
    expect(() => assertProductionEnv({ ...PROD, TEST_CLOCK_ISO: '2026-11-05T10:00:00Z' })).toThrow();
    expect(() => assertProductionEnv(PROD)).not.toThrow();
  });

  it('does not touch non-production processes', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'test', TEST_CLOCK_ISO: '2026-11-05T10:00:00Z' })).not.toThrow();
    expect(() => assertProductionEnv({ NODE_ENV: 'development', E2E_TEST_CLOCK: '1' })).not.toThrow();
  });
});

describe('assertProductionEnv: the QA admin login limit (ADMIN_LOGIN_RATE_LIMIT_MAX)', () => {
  const PROD = { NODE_ENV: 'production', ...GOOD };

  it('passes in production when the variable is unset or blank', () => {
    expect(() => assertProductionEnv(PROD)).not.toThrow();
    expect(() => assertProductionEnv({ ...PROD, ADMIN_LOGIN_RATE_LIMIT_MAX: '' })).not.toThrow();
    expect(() => assertProductionEnv({ ...PROD, ADMIN_LOGIN_RATE_LIMIT_MAX: '   ' })).not.toThrow();
  });

  it.each(['1000000', '5', '3', '0', 'abc'])('REFUSES TO START in production when it is set to %j', (value) => {
    const env = { ...PROD, ADMIN_LOGIN_RATE_LIMIT_MAX: value };
    expect(() => assertProductionEnv(env)).toThrow(/Refusing to start: the QA admin login limit/);
    expect(() => assertProductionEnv(env)).toThrow('ADMIN_LOGIN_RATE_LIMIT_MAX');
  });

  it('does not touch non-production processes', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'test', ADMIN_LOGIN_RATE_LIMIT_MAX: '1000000' })).not.toThrow();
    expect(() => assertProductionEnv({ NODE_ENV: 'development', ADMIN_LOGIN_RATE_LIMIT_MAX: '1000000' })).not.toThrow();
  });
});


describe('assertProductionEnv: DOB_ENCRYPTION_KEY (B-252, Decision Log #425)', () => {
  const production = (key: string | undefined) => {
    const env: Record<string, string | undefined> = { NODE_ENV: 'production', ...GOOD };
    if (key === undefined) delete env.DOB_ENCRYPTION_KEY;
    else env.DOB_ENCRYPTION_KEY = key;
    return env;
  };
  const b64 = (bytes: number) => realKey(9, bytes);

  it('passes with one valid 32-byte base64 key', () => {
    expect(() => assertProductionEnv(production(b64(32)))).not.toThrow();
  });

  it.each([
    ['unset', undefined],
    ['blank', ''],
    ['whitespace', '   '],
    ['the placeholder', 'replace-me'],
    ['31 bytes', b64(31)],
    ['33 bytes', b64(33)],
    ['non-base64 text', 'this is not a key!!'],
  ])('refuses to start in production when the key is %s', (_label, value) => {
    expect(() => assertProductionEnv(production(value))).toThrow(/DOB_ENCRYPTION_KEY.*32 bytes/);
  });

  it('points to docs/deployment.md', () => {
    expect(() => assertProductionEnv(production(undefined))).toThrow(/docs\/deployment\.md/);
  });

  it('ignores a bad key outside production', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'development', DOB_ENCRYPTION_KEY: 'replace-me' })).not.toThrow();
    expect(() => assertProductionEnv({ NODE_ENV: 'test', DOB_ENCRYPTION_KEY: b64(31) })).not.toThrow();
    expect(() => assertProductionEnv({})).not.toThrow();
  });

  it('never puts the key value in the error', () => {
    for (const bad of [b64(31), b64(33), 'this is not a key!!', 'replace-me']) {
      let message = '';
      try {
        assertProductionEnv(production(bad));
      } catch (e) {
        message = (e as Error).message;
      }
      expect(message).toContain('DOB_ENCRYPTION_KEY');
      expect(message).not.toContain(bad);
    }
  });
});

describe('assertProductionEnv: key rotation settings (DOB_ENCRYPTION_KEY_VERSION / _PREVIOUS)', () => {
  const b64 = (fill: number, bytes = 32) => realKey(fill, bytes);
  const production = (over: Record<string, string | undefined>) => ({ NODE_ENV: 'production', ...GOOD, ...over });

  it('unset version and previous (every deployment before a rotation) boots exactly as before', () => {
    expect(() => assertProductionEnv(production({}))).not.toThrow();
  });

  it('a valid rotation (version 2 + a different previous key) boots', () => {
    expect(() =>
      assertProductionEnv(production({ DOB_ENCRYPTION_KEY: b64(9), DOB_ENCRYPTION_KEY_VERSION: '2', DOB_ENCRYPTION_KEY_PREVIOUS: b64(7) })),
    ).not.toThrow();
  });

  it('after the rotation (version 2, previous removed) boots', () => {
    expect(() => assertProductionEnv(production({ DOB_ENCRYPTION_KEY_VERSION: '2' }))).not.toThrow();
  });

  it('a blank previous key (how Render stores an emptied value) boots', () => {
    expect(() => assertProductionEnv(production({ DOB_ENCRYPTION_KEY_VERSION: '2', DOB_ENCRYPTION_KEY_PREVIOUS: '' }))).not.toThrow();
  });

  it.each(['0', '-2', '1.5', 'two', '1e1', '02'])('refuses to start with the version %j', (version) => {
    expect(() => assertProductionEnv(production({ DOB_ENCRYPTION_KEY_VERSION: version }))).toThrow(/DOB_ENCRYPTION_KEY_VERSION/);
  });

  it.each([
    ['31 bytes', b64(3, 31)],
    ['33 bytes', b64(3, 33)],
    ['non-base64 text', 'this is not a key!!'],
    ['the placeholder', 'replace-me'],
  ])('refuses to start when the previous key is %s', (_label, previous) => {
    expect(() =>
      assertProductionEnv(production({ DOB_ENCRYPTION_KEY: b64(9), DOB_ENCRYPTION_KEY_VERSION: '2', DOB_ENCRYPTION_KEY_PREVIOUS: previous })),
    ).toThrow(/DOB_ENCRYPTION_KEY_PREVIOUS/);
  });

  it('refuses to start when the previous key equals the current one', () => {
    expect(() => assertProductionEnv(production({ DOB_ENCRYPTION_KEY_VERSION: '2', DOB_ENCRYPTION_KEY_PREVIOUS: GOOD_DOB_KEY }))).toThrow(
      /must differ/,
    );
  });

  it('refuses to start when a previous key is set but the version was left at 1 or unset (the forgotten-bump mistake)', () => {
    const previous = b64(5);
    expect(() => assertProductionEnv(production({ DOB_ENCRYPTION_KEY: b64(9), DOB_ENCRYPTION_KEY_PREVIOUS: previous }))).toThrow(/VERSION is 1/);
    expect(() =>
      assertProductionEnv(production({ DOB_ENCRYPTION_KEY: b64(9), DOB_ENCRYPTION_KEY_VERSION: '1', DOB_ENCRYPTION_KEY_PREVIOUS: previous })),
    ).toThrow(/VERSION is 1/);
  });

  it('ignores bad rotation settings outside production', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'development', DOB_ENCRYPTION_KEY_VERSION: 'nope' })).not.toThrow();
  });

  it('never puts a key value in the error', () => {
    const current = b64(9);
    for (const previous of [b64(3, 31), current, 'this is not a key!!', b64(5)]) {
      let message = '';
      try {
        assertProductionEnv(production({ DOB_ENCRYPTION_KEY: current, DOB_ENCRYPTION_KEY_PREVIOUS: previous }));
      } catch (e) {
        message = (e as Error).message;
      }
      expect(message).not.toBe('');
      expect(message).not.toContain(current);
      expect(message).not.toContain(previous);
    }
  });
});

// B-018: the check only protects anything if the process runs it BEFORE it starts serving. The unit tests above
// prove assertProductionEnv refuses an unset ADMIN_JWT_SECRET; this pins that main.ts really calls it, first.
describe('assertProductionEnv: the private bucket (B-265)', () => {
  const prod = { NODE_ENV: 'production', ...GOOD };
  const withStore = { ...prod, S3_BUCKET: 'soccernity-media', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's' };

  it('passes in production with two different real bucket names', () => {
    expect(() => assertProductionEnv({ ...withStore, S3_PRIVATE_BUCKET: 'soccernity-private' })).not.toThrow();
  });

  it.each([[undefined], [''], ['   '], ['replace-me']])('refuses to start when the store is configured and S3_PRIVATE_BUCKET is %p', (value) => {
    expect(() => assertProductionEnv({ ...withStore, S3_PRIVATE_BUCKET: value })).toThrow(/S3_PRIVATE_BUCKET/);
  });

  it('refuses when S3_PRIVATE_BUCKET is the same bucket as S3_BUCKET (a single bucket under two names is still public)', () => {
    expect(() => assertProductionEnv({ ...withStore, S3_PRIVATE_BUCKET: 'soccernity-media' })).toThrow(/same as S3_BUCKET/);
    expect(() => assertProductionEnv({ ...withStore, S3_PRIVATE_BUCKET: ' soccernity-media ' })).toThrow(/same as S3_BUCKET/);
  });

  it('the message says private files need a bucket with no public address and never prints a bucket name', () => {
    let message = '';
    try {
      assertProductionEnv({ ...withStore, S3_PRIVATE_BUCKET: 'soccernity-media' });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/no public address/);
    expect(message).not.toContain('soccernity-media');
  });

  it.each([[undefined], [''], ['replace-me']])('does not refuse when no store is configured at all (S3_BUCKET=%p): uploads answer 503 instead', (bucket) => {
    expect(() => assertProductionEnv({ ...prod, S3_BUCKET: bucket })).not.toThrow();
    expect(() => assertProductionEnv({ ...prod, S3_BUCKET: bucket, S3_PRIVATE_BUCKET: 'replace-me' })).not.toThrow();
  });

  it('does not check anything outside production (local development and tests run single-bucket)', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'development', S3_BUCKET: 'soccernity-media' })).not.toThrow();
    expect(() => assertProductionEnv({ NODE_ENV: 'test', S3_BUCKET: 'soccernity-media', S3_PRIVATE_BUCKET: 'soccernity-media' })).not.toThrow();
  });

  it('privateBucketProblem is null for a good pair and names the problem otherwise', () => {
    expect(privateBucketProblem({ S3_BUCKET: 'a', S3_PRIVATE_BUCKET: 'b' })).toBeNull();
    expect(privateBucketProblem({ S3_BUCKET: 'a' })).toMatch(/missing/);
    expect(privateBucketProblem({ S3_BUCKET: 'a', S3_PRIVATE_BUCKET: 'a' })).toMatch(/same as S3_BUCKET/);
    expect(privateBucketProblem({})).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// W1-B. Production (and staging, which Render also runs with NODE_ENV=production) refuses to start in an unsafe configuration.
// ---------------------------------------------------------------------------------------------------------------------
describe('assertProductionEnv: W1-B start-up checks', () => {
  const prod = (over: Record<string, string | undefined>) => ({ NODE_ENV: 'production', ...GOOD, ...over });
  const message = (env: Record<string, string | undefined>) => {
    try {
      assertProductionEnv(env);
    } catch (e) {
      return (e as Error).message;
    }
    return '';
  };

  it('the fully configured environment boots', () => {
    expect(() => assertProductionEnv(prod({}))).not.toThrow();
  });

  it('none of it applies outside production', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'development' })).not.toThrow();
    expect(() => assertProductionEnv({ NODE_ENV: 'test', JWT_SECRET: 'x', TRUST_PROXY_HOPS: '9', ADMIN_2FA_ENFORCED: 'false' })).not.toThrow();
  });

  describe('ADMIN_2FA_ENFORCED', () => {
    it.each([undefined, '', 'false', 'TRUE', 'True', '1', 'yes', ' true', 'true '])('refuses %j (only the exact string "true")', (value) => {
      expect(() => assertProductionEnv(prod({ ADMIN_2FA_ENFORCED: value }))).toThrow(/ADMIN_2FA_ENFORCED must be exactly "true"/);
    });
  });

  describe('EMAIL_PROVIDER_API_KEY', () => {
    it.each([undefined, '', '   ', 'replace-me', 'Replace-Me', 'changeme', 'your-api-key', 'xxxx', 'test-key', 'example'])('refuses %j', (value) => {
      expect(() => assertProductionEnv(prod({ EMAIL_PROVIDER_API_KEY: value }))).toThrow(/EMAIL_PROVIDER_API_KEY/);
    });
  });

  describe('TRUST_PROXY_HOPS', () => {
    it.each([undefined, '', ' ', '0', '4', '10', '-1', '1.5', 'one', '1e1', '01x', '2 hops'])('refuses %j', (value) => {
      expect(() => assertProductionEnv(prod({ TRUST_PROXY_HOPS: value }))).toThrow(/TRUST_PROXY_HOPS must be an integer from 1 to 3/);
    });
    it.each(['1', '2', '3', ' 2 '])('accepts %j', (value) => {
      expect(() => assertProductionEnv(prod({ TRUST_PROXY_HOPS: value }))).not.toThrow();
    });
    it('productionTrustProxyHops returns the number, or null', () => {
      expect(productionTrustProxyHops({ TRUST_PROXY_HOPS: '2' })).toBe(2);
      expect(productionTrustProxyHops({ TRUST_PROXY_HOPS: '4' })).toBeNull();
      expect(productionTrustProxyHops({})).toBeNull();
    });
  });

  describe('JWT_SECRET and ADMIN_JWT_SECRET strength', () => {
    const weak: Array<[string, string]> = [
      ['31 characters', 'Kq7vZp3Xn9Rt2LwY8mBd5CfHs1JgUa6'],
      ['a ci-test-only value', 'ci-test-only-jwt-secret-do-not-use-in-any-real-environment'],
      ['an e2e-test-only value', 'e2e-test-only-jwt-secret-do-not-use-in-any-real-environment'],
      ['the admin ci-test-only value', 'ci-test-only-admin-jwt-secret-do-not-use-in-any-real-environment'],
      ['one repeated character', 'a'.repeat(44)],
      ['one repeated word', 'secret'.repeat(8)],
      ['one repeated word with separators', 'correct-horse-'.repeat(1) + 'correct-horse-correct-horse-correct-horse'],
      ['a repeated digit', '1'.repeat(40)],
      ['a placeholder prefix', 'replace-me-with-a-real-value-please-1234567890'],
      ['your-secret-here', 'your-secret-here-your-secret-here-0123'],
    ];
    it.each(weak)('refuses JWT_SECRET that is %s', (_label, value) => {
      expect(message(prod({ JWT_SECRET: value }))).toMatch(/JWT_SECRET \(/);
    });
    it.each(weak)('refuses ADMIN_JWT_SECRET that is %s', (_label, value) => {
      expect(message(prod({ ADMIN_JWT_SECRET: value }))).toMatch(/ADMIN_JWT_SECRET \(/);
    });
    it('accepts a 32-character mixed secret and a long base64 one', () => {
      expect(() => assertProductionEnv(prod({ JWT_SECRET: 'Kq7vZp3Xn9Rt2LwY8mBd5CfHs1JgUa6E' }))).not.toThrow();
      expect(() => assertProductionEnv(prod({ JWT_SECRET: Buffer.from(createHash('sha512').update('x').digest()).toString('base64') }))).not.toThrow();
    });
    it('names the variable and the rule, and never prints the value', () => {
      const m = message(prod({ JWT_SECRET: 'a'.repeat(44), ADMIN_JWT_SECRET: 'tiny-value' }));
      expect(m).toContain('JWT_SECRET (is one repeated character or word)');
      expect(m).toContain('ADMIN_JWT_SECRET (is shorter than 32 characters)');
      expect(m).not.toContain('a'.repeat(10));
      expect(m).not.toContain('tiny-value');
    });
    it('signingSecretRuleBroken and isRepetitive', () => {
      expect(signingSecretRuleBroken(STRONG_JWT)).toBeNull();
      expect(signingSecretRuleBroken(undefined)).toMatch(/unset or blank/);
      expect(isRepetitive('abcabcabcabc')).toBe(true);
      expect(isRepetitive('abcabcabcabd')).toBe(false);
      expect(isRepetitive('abcabcabca')).toBe(true);
      expect(isRepetitive('x')).toBe(true);
    });
  });

  describe('DOB_ENCRYPTION_KEY must not be a test fixture', () => {
    it('refuses the key committed in .env.test.example and the CI workflows', () => {
      const fixture = TEST_FIXTURE_DOB_KEYS[0];
      expect(Buffer.from(fixture, 'base64')).toHaveLength(32); // it IS a structurally valid key, which is why the check exists
      expect(() => assertProductionEnv(prod({ DOB_ENCRYPTION_KEY: fixture }))).toThrow(/DOB_ENCRYPTION_KEY is a test fixture value/);
    });
    it('refuses a previous key that is a fixture', () => {
      expect(() =>
        assertProductionEnv(prod({ DOB_ENCRYPTION_KEY: realKey(5), DOB_ENCRYPTION_KEY_VERSION: '2', DOB_ENCRYPTION_KEY_PREVIOUS: TEST_FIXTURE_DOB_KEYS[0] })),
      ).toThrow(/DOB_ENCRYPTION_KEY_PREVIOUS is a test fixture value/);
    });
    it.each([0, 7, 255])('refuses a key that is one repeated byte (%i)', (byte) => {
      expect(isTestFixtureDobKey(Buffer.alloc(32, byte).toString('base64'))).toBe(true);
    });
    it('refuses a key that decodes to readable test text, and accepts a random one', () => {
      expect(isTestFixtureDobKey(Buffer.from('my-test-key-for-the-dob-encryption').subarray(0, 32).toString('base64'))).toBe(true);
      expect(isTestFixtureDobKey(realKey(1))).toBe(false);
      expect(isTestFixtureDobKey(undefined)).toBe(false);
    });
    it('never prints the key', () => {
      expect(message(prod({ DOB_ENCRYPTION_KEY: TEST_FIXTURE_DOB_KEYS[0] }))).not.toContain(TEST_FIXTURE_DOB_KEYS[0]);
    });

    // Drift guard: every DOB key committed as a fixture anywhere in the repository must be in TEST_FIXTURE_DOB_KEYS.
    it('lists every DOB_ENCRYPTION_KEY value committed in .env.test.example and the workflow files', () => {
      const root = path.resolve(__dirname, '..', '..', '..');
      const files = ['.env.test.example', '.github/workflows/ci.yml', '.github/workflows/e2e-playwright.yml'];
      const found: string[] = [];
      for (const f of files) {
        const text = fs.readFileSync(path.join(root, f), 'utf8');
        for (const m of text.matchAll(/^\s*DOB_ENCRYPTION_KEY(?:_PREVIOUS)?\s*[:=]\s*["']?([A-Za-z0-9+/=]{20,})["']?\s*$/gm)) found.push(m[1]);
      }
      expect(found.length).toBeGreaterThanOrEqual(3);
      for (const key of found) expect(TEST_FIXTURE_DOB_KEYS).toContain(key);
    });
  });

  describe('INVITATION_OPT_OUT_SECRET', () => {
    it.each([undefined, '', '  ', 'replace-me'])('refuses %j (there is no fallback to JWT_SECRET in production)', (value) => {
      expect(() => assertProductionEnv(prod({ INVITATION_OPT_OUT_SECRET: value }))).toThrow(/INVITATION_OPT_OUT_SECRET is unset, blank or a placeholder/);
    });
    it('refuses a value equal to JWT_SECRET, or to ADMIN_JWT_SECRET', () => {
      expect(() => assertProductionEnv(prod({ INVITATION_OPT_OUT_SECRET: STRONG_JWT }))).toThrow(/INVITATION_OPT_OUT_SECRET must differ from JWT_SECRET/);
      expect(() => assertProductionEnv(prod({ INVITATION_OPT_OUT_SECRET: STRONG_ADMIN_JWT }))).toThrow(/INVITATION_OPT_OUT_SECRET must differ from ADMIN_JWT_SECRET/);
    });
  });

  describe('REDIS_URL', () => {
    it.each([undefined, '', '   ', 'replace-me', 'Replace-Me', 'changeme', 'your-redis-url', 'example', 'secret'])('refuses %j (unset, blank or a placeholder)', (value) => {
      expect(() => assertProductionEnv(prod({ REDIS_URL: value }))).toThrow(/REDIS_URL/);
    });
    it.each(['not a url', 'redis', '://nohost', 'redis://exa mple.com:6379'])('refuses %j (not a parseable URL)', (value) => {
      expect(() => assertProductionEnv(prod({ REDIS_URL: value }))).toThrow(/REDIS_URL is not a valid URL/);
    });
    it.each(['http://cache.example.net:6379', 'https://cache.example.net', 'tcp://cache.example.net:6379', 'rediss+x://cache.example.net', 'postgres://cache.example.net'])(
      'refuses %j (a scheme other than redis: or rediss:)',
      (value) => {
        expect(() => assertProductionEnv(prod({ REDIS_URL: value }))).toThrow(/REDIS_URL must start with redis:\/\/ or rediss:\/\//);
      },
    );
    it.each([
      'redis://localhost:6379',
      'redis://LOCALHOST:6379',
      'rediss://localhost',
      'redis://127.0.0.1:6379',
      'redis://user:pw@127.0.0.1:6379/2',
      'redis://[::1]:6379',
      'redis://0.0.0.0:6379',
    ])('refuses %j (a host on this machine)', (value) => {
      expect(() => assertProductionEnv(prod({ REDIS_URL: value }))).toThrow(/REDIS_URL points at this machine/);
    });
    it('refuses a URL with no host', () => {
      expect(redisUrlProblem({ REDIS_URL: 'redis://' })).toMatch(/REDIS_URL/);
    });
    it.each([
      'redis://cache.internal.example.net:6379',
      'rediss://default:Xq9mT2vLr5@eu1-example-cache.upstash.io:6379',
      'redis://red-abc123:6379',
      'redis://10.0.3.7:6379/0',
      ' redis://cache.example.net:6379 ',
    ])('accepts %j (rediss:// is not required)', (value) => {
      expect(redisUrlProblem({ REDIS_URL: value })).toBeNull();
      expect(() => assertProductionEnv(prod({ REDIS_URL: value }))).not.toThrow();
    });
    it('never puts the value in the message', () => {
      for (const value of ['redis://default:Sup3rSecretPw@localhost:6379', 'http://default:Sup3rSecretPw@cache.example.net', 'not a url Sup3rSecretPw', 'replace-me']) {
        const m = message(prod({ REDIS_URL: value }));
        expect(m).toContain('REDIS_URL');
        expect(m).not.toContain('Sup3rSecretPw');
        expect(m).not.toContain(value);
      }
    });
    it('is reported in the single message together with the other unsafe settings', () => {
      const m = message(prod({ ADMIN_2FA_ENFORCED: 'false', REDIS_URL: 'redis://localhost:6379' }));
      expect(m).toContain('ADMIN_2FA_ENFORCED');
      expect(m).toContain('REDIS_URL');
      expect(m.match(/Refusing to start/g)).toHaveLength(1);
    });
    it('is not checked outside production (RedisModule keeps its localhost fallback for development and tests)', () => {
      expect(() => assertProductionEnv({ NODE_ENV: 'development' })).not.toThrow();
      expect(() => assertProductionEnv({ NODE_ENV: 'test', REDIS_URL: 'redis://localhost:6379' })).not.toThrow();
      expect(() => assertProductionEnv({ NODE_ENV: 'development', REDIS_URL: '' })).not.toThrow();
    });
  });

  it('reports every unsafe setting in one message, with no value in it', () => {
    const m = message(
      prod({ ADMIN_2FA_ENFORCED: 'false', EMAIL_PROVIDER_API_KEY: 'replace-me', TRUST_PROXY_HOPS: '9', INVITATION_OPT_OUT_SECRET: STRONG_JWT }),
    );
    for (const name of ['ADMIN_2FA_ENFORCED', 'EMAIL_PROVIDER_API_KEY', 'TRUST_PROXY_HOPS', 'INVITATION_OPT_OUT_SECRET']) expect(m).toContain(name);
    expect(m).not.toContain(STRONG_JWT);
    expect(m).not.toContain('replace-me');
  });

  describe('startupSummaryLines', () => {
    it('prints the proxy hop count and yes/no flags, and nothing secret', () => {
      const lines = startupSummaryLines(prod({ TRUST_PROXY_HOPS: '2' }));
      expect(lines[0]).toBe('[startup] TRUST_PROXY_HOPS=2');
      const text = lines.join('\n');
      expect(text).toContain('ADMIN_2FA_ENFORCED=true');
      expect(text).toContain('email provider key configured=yes');
      expect(text).toContain('REDIS_URL configured and not local=yes');
      expect(text).toContain('EDGE_PURGE configured=yes');
      for (const secret of [STRONG_JWT, STRONG_ADMIN_JWT, STRONG_OPT_OUT, GOOD_SAFETY.EMAIL_PROVIDER_API_KEY, GOOD_DOB_KEY, GOOD_REDIS.REDIS_URL, 'Xq9mT2vLr5', STRONG_PURGE_ZONE, STRONG_PURGE_TOKEN]) expect(text).not.toContain(secret);
    });
    it('says so when a setting is missing', () => {
      const text = startupSummaryLines({ NODE_ENV: 'development' }).join('\n');
      expect(text).toContain('TRUST_PROXY_HOPS=unset');
      expect(text).toContain('ADMIN_2FA_ENFORCED=not true');
      expect(text).toContain('email provider key configured=no');
      expect(text).toContain('REDIS_URL configured and not local=no');
      expect(text).toContain('EDGE_PURGE configured=no');
      expect(startupSummaryLines({ NODE_ENV: 'production', REDIS_URL: 'redis://localhost:6379' }).join('\n')).toContain('REDIS_URL configured and not local=no');
    });
    it('says EDGE_PURGE configured=no when only one of the two settings is real, and never prints either value', () => {
      for (const over of [{ EDGE_PURGE_ZONE_ID: undefined }, { EDGE_PURGE_API_TOKEN: undefined }, { EDGE_PURGE_ZONE_ID: 'replace-me' }, { EDGE_PURGE_API_TOKEN: '  ' }]) {
        const text = startupSummaryLines(prod(over)).join('\n');
        expect(text).toContain('EDGE_PURGE configured=no');
        expect(text).not.toContain(STRONG_PURGE_ZONE);
        expect(text).not.toContain(STRONG_PURGE_TOKEN);
      }
    });
  });

  // Decision Log #945. Published media is served from a cached address (S3_PUBLIC_BASE_URL), so a deleted file stays visible there
  // until it is purged. In production (and so on staging) a real media address needs both purge settings; no media address, no rule.
  describe('EDGE_PURGE_ZONE_ID and EDGE_PURGE_API_TOKEN', () => {
    it('boots with a real media address and both settings', () => {
      expect(() => assertProductionEnv(prod({}))).not.toThrow();
    });

    it.each([undefined, '', '   ', 'replace-me', 'Replace-Me', 'changeme', 'your-zone-id'])('refuses a real media address with EDGE_PURGE_ZONE_ID %j', (value) => {
      expect(() => assertProductionEnv(prod({ EDGE_PURGE_ZONE_ID: value }))).toThrow(/EDGE_PURGE_ZONE_ID and EDGE_PURGE_API_TOKEN must be set/);
    });

    it.each([undefined, '', '   ', 'replace-me', 'Replace-Me', 'changeme', 'your-api-token'])('refuses a real media address with EDGE_PURGE_API_TOKEN %j', (value) => {
      expect(() => assertProductionEnv(prod({ EDGE_PURGE_API_TOKEN: value }))).toThrow(/EDGE_PURGE_ZONE_ID and EDGE_PURGE_API_TOKEN must be set/);
    });

    it('refuses a real media address with both settings missing', () => {
      expect(() => assertProductionEnv(prod({ EDGE_PURGE_ZONE_ID: undefined, EDGE_PURGE_API_TOKEN: undefined }))).toThrow(/Media is served from a cached address/);
    });

    it.each([undefined, '', '   ', 'replace-me'])('does not refuse when S3_PUBLIC_BASE_URL is %j (production has no media address yet), whatever the purge settings', (value) => {
      for (const purge of [{}, { EDGE_PURGE_ZONE_ID: undefined, EDGE_PURGE_API_TOKEN: undefined }, { EDGE_PURGE_ZONE_ID: 'replace-me', EDGE_PURGE_API_TOKEN: '' }]) {
        expect(() => assertProductionEnv(prod({ S3_PUBLIC_BASE_URL: value, ...purge }))).not.toThrow();
      }
    });

    it('is not checked outside production', () => {
      expect(() => assertProductionEnv({ NODE_ENV: 'development', S3_PUBLIC_BASE_URL: 'https://media.soccernity.com' })).not.toThrow();
      expect(() => assertProductionEnv({ NODE_ENV: 'test', S3_PUBLIC_BASE_URL: 'https://media.soccernity.com', EDGE_PURGE_ZONE_ID: '' })).not.toThrow();
    });

    it('is reported in the single message with the other unsafe settings, and never with a value in it', () => {
      const m = message(prod({ ADMIN_2FA_ENFORCED: 'false', EDGE_PURGE_API_TOKEN: undefined }));
      expect(m).toContain('ADMIN_2FA_ENFORCED');
      expect(m).toContain('EDGE_PURGE_ZONE_ID and EDGE_PURGE_API_TOKEN must be set');
      expect(m.match(/Refusing to start/g)).toHaveLength(1);
      expect(m).not.toContain(STRONG_PURGE_ZONE);
      expect(m).not.toContain(STRONG_PURGE_TOKEN);
      expect(m).not.toContain('https://media.soccernity.com');
      expect(message(prod({ EDGE_PURGE_ZONE_ID: 'replace-me' }))).not.toContain('replace-me');
    });
  });
});

describe('main.ts boot wiring (B-018)', () => {
  const main = fs.readFileSync(path.join(__dirname, 'main.ts'), 'utf8');

  it('calls assertProductionEnv() before NestFactory.create, so a bad deploy never goes healthy', () => {
    const check = main.indexOf('assertProductionEnv()');
    const create = main.indexOf('NestFactory.create(');
    expect(check).toBeGreaterThan(-1);
    expect(create).toBeGreaterThan(-1);
    expect(check).toBeLessThan(create);
  });

  it('installs the redacting logger and prints the start-up summary (W1-B)', () => {
    expect(main).toMatch(/NestFactory\.create\(AppModule, \{ logger: new RedactingLogger\(\) \}\)/);
    expect(main).toContain('startupSummaryLines(process.env)');
  });

  it('turns a refused boot into a printed message and a non-zero exit, not a silent hang', () => {
    expect(main).toMatch(/bootstrap\(\)\.catch\(/);
    expect(main).toMatch(/process\.exit\(1\)/);
  });
});
