import { addressRef, redactEmails, safeErrorMessage, scrubString } from './log-safety';
import { RedactingLogger } from './redacting-logger';

describe('log-safety', () => {
  it('redactEmails replaces every address', () => {
    expect(redactEmails('a@b.co, "c.d+e@f.org"')).toBe('[email], "[email]"');
  });

  describe('addressRef', () => {
    const env = { JWT_SECRET: 'x'.repeat(40) };
    it('is a short, stable, case-insensitive reference that does not contain the address', () => {
      const ref = addressRef('Jane.Doe@Example.com', env);
      expect(ref).toMatch(/^ref:[0-9a-f]{8}$/);
      expect(ref).toBe(addressRef(' jane.doe@example.com ', env));
      expect(ref).not.toContain('jane');
    });
    it('differs per address and per secret (salted)', () => {
      expect(addressRef('a@b.co', env)).not.toBe(addressRef('c@d.co', env));
      expect(addressRef('a@b.co', env)).not.toBe(addressRef('a@b.co', { JWT_SECRET: 'y'.repeat(40) }));
    });
    it('still works with no secret configured, and handles an empty value', () => {
      expect(addressRef('a@b.co', {})).toMatch(/^ref:[0-9a-f]{8}$/);
      expect(addressRef(undefined, env)).toBe('ref:none');
    });
  });

  describe('safeErrorMessage', () => {
    it('removes addresses and URL query strings from an error', () => {
      const msg = safeErrorMessage(new Error("Invalid 'To': 'a@b.co' at https://x.test/reset?token=abc#f"));
      expect(msg).toBe("Invalid 'To': '[email]' at https://x.test/reset");
    });
    it('masks the token segment of the old recovery link route', () => {
      expect(safeErrorMessage('GET /auth/two-factor/recovery/link/abc123tok failed')).toBe('GET /auth/two-factor/recovery/link/[token] failed');
    });
    it('falls back to the error name, and caps the length', () => {
      expect(safeErrorMessage(new TypeError(''))).toBe('TypeError');
      expect(safeErrorMessage('x'.repeat(1000))).toHaveLength(300);
    });
  });

  it('scrubString removes a database or cache connection string, wherever the driver quotes it', () => {
    const msg = 'Can\'t reach database server at "postgresql://app:hunter2@db.internal:5432/soccernity?schema=public" (redis://:pw@cache:6379/0)';
    const out = scrubString(msg);
    expect(out).not.toMatch(/hunter2|db\.internal|pw@|5432/);
    expect(out).toContain('[connection-string]');
  });

  it('scrubString leaves ordinary text alone', () => {
    expect(scrubString('Contest lifecycle sweep: {"closed":2}')).toBe('Contest lifecycle sweep: {"closed":2}');
  });
});

describe('RedactingLogger', () => {
  it.each(['log', 'warn', 'error', 'debug', 'verbose', 'fatal'] as const)('%s() scrubs addresses and link queries before writing', (level) => {
    const logger = new RedactingLogger('T', { logLevels: ['log', 'warn', 'error', 'debug', 'verbose', 'fatal'] });
    const stdout = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const stderr = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    logger[level]('send to a@b.co via https://x.test/r?token=abc');
    const out = [...stdout.mock.calls, ...stderr.mock.calls].map((c) => String(c[0])).join('');
    stdout.mockRestore();
    stderr.mockRestore();
    expect(out).toContain('send to [email] via https://x.test/r');
    expect(out).not.toMatch(/a@b\.co|token=abc/);
  });

  it('scrubs an Error given as the message, and the stack string Nest passes as a second argument', () => {
    const logger = new RedactingLogger('T');
    const stdout = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const stderr = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    logger.error(new Error('boom for a@b.co'), 'Error: boom for a@b.co\n    at x (/app/y.js:1:1)');
    const out = [...stdout.mock.calls, ...stderr.mock.calls].map((c) => String(c[0])).join('');
    stdout.mockRestore();
    stderr.mockRestore();
    expect(out).toContain('boom');
    expect(out).not.toContain('a@b.co');
  });
});
