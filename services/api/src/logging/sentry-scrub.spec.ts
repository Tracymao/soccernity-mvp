import { FILTERED, scrubBreadcrumb, scrubEvent, scrubString, scrubTransaction, scrubUrl } from './sentry-scrub';

const TOKEN = 'dGhpcy1pcy1hLXNpbmdsZS11c2UtcmVjb3ZlcnktdG9rZW4tMTIzNDU2Nzg5MA';

describe('sentry-scrub', () => {
  describe('(a) query strings and fragments', () => {
    it('cuts the query string and the fragment from a full URL', () => {
      expect(scrubUrl('https://api.soccernity.test/auth/verify?token=abc&email=a@b.co#frag')).toBe('https://api.soccernity.test/auth/verify');
    });

    it('cuts them from event.request.url and from a URL quoted inside a message', () => {
      const out = scrubEvent({
        request: { url: 'https://api.x.test/a/b?token=secret1', method: 'GET' },
        message: 'GET https://api.x.test/a/b?token=secret1 failed',
      });
      expect(out.request?.url).toBe('https://api.x.test/a/b');
      expect(out.message).toBe('GET https://api.x.test/a/b failed');
    });

    it('drops request.query_string outright', () => {
      const out = scrubEvent({ request: { url: 'https://x.test/a', query_string: 'token=abc' } }) as { request: Record<string, unknown> };
      expect(out.request).not.toHaveProperty('query_string');
    });
  });

  describe('(b) bodies, cookies, authorization headers', () => {
    const event = {
      request: {
        url: 'https://x.test/auth/login',
        method: 'POST',
        data: { email: 'a@b.co', password: 'hunter2' },
        cookies: { session: 'abc' },
        headers: {
          Authorization: 'Bearer abc.def.ghi',
          Cookie: 'session=abc',
          'X-Forwarded-For': '203.0.113.9',
          'User-Agent': 'jest',
          'Content-Type': 'application/json',
        },
      },
    };

    it('removes the body and the cookies', () => {
      const out = scrubEvent(event) as { request: Record<string, unknown> };
      expect(out.request).not.toHaveProperty('data');
      expect(out.request).not.toHaveProperty('cookies');
    });

    it('keeps only allowlisted headers (no authorization, cookie or client address)', () => {
      const out = scrubEvent(event) as { request: { headers: Record<string, string> } };
      expect(out.request.headers).toEqual({ 'User-Agent': 'jest', 'Content-Type': 'application/json' });
    });

    it('removes the raw request copy the SDK keeps in sdkProcessingMetadata', () => {
      const out = scrubEvent({ sdkProcessingMetadata: { normalizedRequest: { data: 'x' }, request: { data: 'y' }, other: 1 } }) as {
        sdkProcessingMetadata: Record<string, unknown>;
      };
      expect(out.sdkProcessingMetadata).toEqual({ other: 1 });
    });

    it('does not mutate its input', () => {
      const copy = JSON.parse(JSON.stringify(event));
      scrubEvent(event);
      expect(event).toEqual(copy);
    });
  });

  describe('(c) credential path segments', () => {
    it('masks the token on the old two-factor recovery link route', () => {
      expect(scrubUrl(`https://api.x.test/auth/two-factor/recovery/link/${TOKEN}`)).toBe(
        'https://api.x.test/auth/two-factor/recovery/link/[token]',
      );
    });

    it('masks it in the transaction name, request url and span descriptions of a transaction', () => {
      const path = `/auth/two-factor/recovery/link/${TOKEN}`;
      const out = scrubTransaction({
        transaction: `GET ${path}`,
        request: { url: `https://api.x.test${path}?x=1` },
        spans: [{ description: `GET ${path}`, data: { 'http.url': `https://api.x.test${path}?x=1`, 'http.query': '?x=1', 'url.full': `https://api.x.test${path}` } }],
      }) as {
        transaction: string;
        request: { url: string };
        spans: Array<{ description: string; data: Record<string, unknown> }>;
      };
      const serialised = JSON.stringify(out);
      expect(serialised).not.toContain(TOKEN);
      expect(out.transaction).toBe('GET /auth/two-factor/recovery/link/[token]');
      expect(out.request.url).toBe('https://api.x.test/auth/two-factor/recovery/link/[token]');
      expect(out.spans[0].data).not.toHaveProperty('http.query');
    });

    it('masks any other long opaque segment but keeps ids and ordinary words', () => {
      expect(scrubUrl(`/somewhere/${TOKEN}/confirm`)).toBe('/somewhere/[token]/confirm');
      expect(scrubUrl('/users/3f2b8a52-6c1d-4e4f-9a5e-0b7a1c2d3e4f/posts')).toBe('/users/3f2b8a52-6c1d-4e4f-9a5e-0b7a1c2d3e4f/posts');
      expect(scrubUrl('/auth/two-factor/recovery/confirm')).toBe('/auth/two-factor/recovery/confirm');
    });
  });

  describe('(d) email addresses', () => {
    it('replaces them with [email] in messages, exception values, breadcrumbs and extra data', () => {
      const out = scrubEvent({
        message: 'Failed to send to jane.doe+x@example.co.uk',
        exception: { values: [{ type: 'Error', value: "Invalid 'To' address: 'kid@school.org'" }] },
        breadcrumbs: [
          { category: 'console', message: 'password-reset email to someone@x.io' },
          { category: 'http', data: { url: 'https://x.test/a?e=b@c.de', note: 'cc a@b.cc' } },
        ],
        extra: { nested: { list: ['one@two.com'] }, free: 'contact me at q@r.st' },
      });
      expect(JSON.stringify(out)).not.toMatch(/@/);
      expect(out.message).toBe('Failed to send to [email]');
      expect(JSON.stringify(out.extra)).toContain('[email]');
    });

    it('scrubString and scrubBreadcrumb behave the same way', () => {
      expect(scrubString('hello a@b.co and c@d.eu')).toBe('hello [email] and [email]');
      expect(scrubBreadcrumb({ message: 'sent to x@y.zz' })).toEqual({ message: 'sent to [email]' });
    });
  });

  describe('(e) sensitive field names', () => {
    it('filters dob, dateOfBirth, guardian*, token, password, code, secret, authorization wherever they sit', () => {
      const out = scrubEvent({
        extra: {
          dob: '2012-01-01',
          dateOfBirth: '2012-01-01',
          guardianEmail: 'g@x.co',
          guardianId: 'g1',
          token: 'abc',
          resetToken: 'abc',
          password: 'p',
          currentPassword: 'p',
          code: '123456',
          verificationCode: '123456',
          secret: 's',
          clientSecret: 's',
          Authorization: 'Bearer x',
          deep: { list: [{ token: 'abc', keep: 'yes' }] },
          statusCode: 500,
          userId: 'u-1',
        },
      }) as { extra: Record<string, unknown> };
      for (const k of ['dob', 'dateOfBirth', 'guardianEmail', 'guardianId', 'token', 'resetToken', 'password', 'currentPassword', 'code', 'verificationCode', 'secret', 'clientSecret', 'Authorization']) {
        expect(out.extra[k]).toBe(FILTERED);
      }
      expect(out.extra.deep).toEqual({ list: [{ token: FILTERED, keep: 'yes' }] });
      expect(out.extra.statusCode).toBe(500);
      expect(out.extra.userId).toBe('u-1');
    });

    it('filters them in breadcrumb data, contexts and span data', () => {
      const out = scrubTransaction({
        breadcrumbs: [{ data: { token: 'abc', status: 200 } }],
        contexts: { custom: { password: 'p', ok: 1 }, trace: { data: { token: 'abc', 'http.status_code': 200 } } },
        spans: [{ data: { secret: 's', n: 1 } }],
      }) as {
        breadcrumbs: Array<{ data: Record<string, unknown> }>;
        contexts: { custom: Record<string, unknown>; trace: { data: Record<string, unknown> } };
        spans: Array<{ data: Record<string, unknown> }>;
      };
      expect(out.breadcrumbs[0].data).toEqual({ token: FILTERED, status: 200 });
      expect(out.contexts.custom).toEqual({ password: FILTERED, ok: 1 });
      expect(out.contexts.trace.data).toEqual({ token: FILTERED, 'http.status_code': 200 });
      expect(out.spans[0].data).toEqual({ secret: FILTERED, n: 1 });
    });
  });

  describe('user and robustness', () => {
    it('keeps only the internal user id', () => {
      const out = scrubEvent({ user: { id: 'u-1', email: 'a@b.co', username: 'jane', ip_address: '203.0.113.9' } }) as { user: unknown };
      expect(out.user).toEqual({ id: 'u-1' });
    });

    it('drops a user with no id', () => {
      expect(scrubEvent({ user: { email: 'a@b.co' } })).not.toHaveProperty('user');
    });

    it('survives circular structures and very deep ones', () => {
      const loop: Record<string, unknown> = { a: 1 };
      loop.self = loop;
      let deep: Record<string, unknown> = { leaf: 'a@b.co' };
      for (let i = 0; i < 30; i++) deep = { next: deep };
      expect(() => scrubEvent({ extra: { loop, deep } })).not.toThrow();
      expect(JSON.stringify(scrubEvent({ extra: { loop, deep } }))).not.toContain('a@b.co');
    });

    it('passes non-objects through untouched', () => {
      expect(scrubEvent(null)).toBeNull();
    });
  });
});
