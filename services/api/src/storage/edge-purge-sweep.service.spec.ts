import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Clock } from '../clock/clock';
import { PrismaService } from '../prisma/prisma.service';
import {
  EDGE_PURGE_BACKOFF_MAX_MS,
  EDGE_PURGE_BATCH_SIZE,
  EDGE_PURGE_CLAIM_LEASE_MS,
  EDGE_PURGE_MAX_BATCHES_PER_RUN,
  EDGE_PURGE_TIMEOUT_MS,
  EdgePurgeSweepService,
  edgePurgeBackoffMs,
} from './edge-purge-sweep.service';

// Decision Log #945. The worker that sends the queue to Cloudflare. A fake `fetch` and an in-memory table: no network, no database.
const ZONE = '5d3f0a9c7b2e4816a0c9d7e1f4b8a263';
const TOKEN = 'Zt8Qw3Lk6Vn1Bx9Hs4Dc7Ym2Pf5Ra0Ug3Je6Ko8';
const NOW = new Date('2026-12-19T10:00:00.000Z');
const MIN = 60_000;
const HOUR = 60 * MIN;
const ENDPOINT = `https://api.cloudflare.com/client/v4/zones/${ZONE}/purge_cache`;
type FetchInit = NonNullable<Parameters<typeof fetch>[1]>;
const addr = (n: number) => `https://media.soccernity.com/post-media/account-${n}/file-${n}.jpg`;

interface Row {
  id: string;
  url: string;
  attempts: number;
  nextAttemptAt: Date;
  createdAt: Date;
}

/** Just enough of the Prisma delegate for the worker, with the same guard semantics (compare and set on nextAttemptAt). */
function fakeDb(initial: Partial<Row>[] = []) {
  let seq = 0;
  const rows: Row[] = initial.map((r) => ({ id: `id-${++seq}`, url: addr(seq), attempts: 0, nextAttemptAt: NOW, createdAt: NOW, ...r }));
  const matches = (r: Row, where: Record<string, any>): boolean => {
    if (where.id !== undefined) {
      if (typeof where.id === 'string' ? r.id !== where.id : !where.id.in.includes(r.id)) return false;
    }
    if (where.nextAttemptAt instanceof Date && r.nextAttemptAt.getTime() !== where.nextAttemptAt.getTime()) return false;
    if (where.nextAttemptAt?.lte && !(r.nextAttemptAt.getTime() <= where.nextAttemptAt.lte.getTime())) return false;
    if (where.createdAt?.lt && !(r.createdAt.getTime() < where.createdAt.lt.getTime())) return false;
    return true;
  };
  const edgePurgeRequest = {
    findMany: jest.fn(async ({ where, take }: { where: Record<string, any>; take: number }) =>
      rows
        .filter((r) => matches(r, where))
        .sort((a, b) => a.nextAttemptAt.getTime() - b.nextAttemptAt.getTime() || a.createdAt.getTime() - b.createdAt.getTime())
        .slice(0, take)
        .map((r) => ({ ...r })),
    ),
    updateMany: jest.fn(async ({ where, data }: { where: Record<string, any>; data: Partial<Row> }) => {
      const hit = rows.filter((r) => matches(r, where));
      for (const r of hit) Object.assign(r, data);
      return { count: hit.length };
    }),
    update: jest.fn(async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => {
      const r = rows.find((x) => x.id === where.id)!;
      Object.assign(r, data);
      return { ...r };
    }),
    deleteMany: jest.fn(async ({ where }: { where: Record<string, any> }) => {
      const hit = rows.filter((r) => matches(r, where));
      for (const r of hit) rows.splice(rows.indexOf(r), 1);
      return { count: hit.length };
    }),
  };
  return { rows, prisma: { edgePurgeRequest } as unknown as PrismaService };
}

function ok(): Response {
  return { ok: true, status: 200, json: async () => ({ success: true, errors: [], result: { id: 'x' } }) } as unknown as Response;
}
function status(code: number, body: unknown = { success: false, errors: [{ code: 1, message: 'nope' }] }): Response {
  return { ok: code >= 200 && code < 300, status: code, json: async () => body, text: async () => JSON.stringify(body) } as unknown as Response;
}

const clock = (d: Date): Clock => ({ now: () => d }) as Clock;
function service(db: ReturnType<typeof fakeDb>, fetchFn: jest.Mock, env: Record<string, string | undefined> = { EDGE_PURGE_ZONE_ID: ZONE, EDGE_PURGE_API_TOKEN: TOKEN }) {
  return new EdgePurgeSweepService(db.prisma, new ConfigService(env), clock(NOW), fetchFn as unknown as typeof fetch);
}
const manyRows = (n: number): Partial<Row>[] => Array.from({ length: n }, (_, i) => ({ url: addr(i + 1) }));

describe('EdgePurgeSweepService (Decision Log #945)', () => {
  let logs: { log: jest.SpyInstance; warn: jest.SpyInstance; error: jest.SpyInstance; debug: jest.SpyInstance; verbose: jest.SpyInstance };
  const everyLoggedLine = () =>
    [logs.log, logs.warn, logs.error, logs.debug, logs.verbose].flatMap((s) => s.mock.calls.map((c) => c.map(String).join(' '))).join('\n');

  beforeEach(() => {
    logs = {
      log: jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined),
      warn: jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined),
      error: jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined),
      debug: jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined),
      verbose: jest.spyOn(Logger.prototype, 'verbose').mockImplementation(() => undefined),
    };
  });
  afterEach(() => jest.restoreAllMocks());

  describe('what is sent', () => {
    it('posts the addresses to the zone with the bearer header, a JSON { files } body and a 10 second abort signal', async () => {
      const db = fakeDb(manyRows(3));
      const fetchFn = jest.fn(async () => ok());
      await service(db, fetchFn).run(NOW);
      expect(fetchFn).toHaveBeenCalledTimes(1);
      const [url, init] = fetchFn.mock.calls[0] as unknown as [string, FetchInit];
      expect(url).toBe(ENDPOINT);
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual({ Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' });
      expect(Object.keys(JSON.parse(init.body as string))).toEqual(['files']);
      expect(JSON.parse(init.body as string).files.sort()).toEqual([addr(1), addr(2), addr(3)]);
      expect(init.signal).toBeInstanceOf(AbortSignal);
      expect(EDGE_PURGE_TIMEOUT_MS).toBe(10_000);
    });

    it('sends at most 30 addresses per call', async () => {
      const db = fakeDb(manyRows(65));
      const fetchFn = jest.fn(async () => ok());
      const result = await service(db, fetchFn).run(NOW);
      const sizes = fetchFn.mock.calls.map((c) => JSON.parse((c as unknown as [string, FetchInit])[1].body as string).files.length);
      expect(sizes).toEqual([30, 30, 5]);
      expect(EDGE_PURGE_BATCH_SIZE).toBe(30);
      expect(result).toEqual({ sent: 65, purged: 65, failed: 0, gaveUp: 0 });
      expect(db.rows).toHaveLength(0);
    });

    it('sends each address once, and leaves what a run has no room for to the next minute', async () => {
      const db = fakeDb(manyRows(EDGE_PURGE_MAX_BATCHES_PER_RUN * EDGE_PURGE_BATCH_SIZE + 40));
      const fetchFn = jest.fn(async () => ok());
      await service(db, fetchFn).run(NOW);
      expect(fetchFn).toHaveBeenCalledTimes(EDGE_PURGE_MAX_BATCHES_PER_RUN);
      const all = fetchFn.mock.calls.flatMap((c) => JSON.parse((c as unknown as [string, FetchInit])[1].body as string).files as string[]);
      expect(new Set(all).size).toBe(all.length);
      expect(db.rows).toHaveLength(40);
      await service(db, fetchFn).run(NOW);
      expect(db.rows).toHaveLength(0);
    });

    it('sends only rows that are due', async () => {
      const db = fakeDb([{ url: addr(1) }, { url: addr(2), nextAttemptAt: new Date(NOW.getTime() + MIN) }]);
      const fetchFn = jest.fn(async () => ok());
      await service(db, fetchFn).run(NOW);
      expect(JSON.parse((fetchFn.mock.calls[0] as unknown as [string, FetchInit])[1].body as string).files).toEqual([addr(1)]);
      expect(db.rows.map((r) => r.url)).toEqual([addr(2)]);
    });

    it('does nothing, and does not call out, when there is nothing due', async () => {
      const db = fakeDb([]);
      const fetchFn = jest.fn(async () => ok());
      expect(await service(db, fetchFn).run(NOW)).toEqual({ sent: 0, purged: 0, failed: 0, gaveUp: 0 });
      expect(fetchFn).not.toHaveBeenCalled();
      expect(everyLoggedLine()).toBe('');
    });
  });

  describe('success', () => {
    it('HTTP 2xx and "success": true deletes the rows and logs one line of counts', async () => {
      const db = fakeDb(manyRows(4));
      const result = await service(db, jest.fn(async () => ok())).run(NOW);
      expect(db.rows).toHaveLength(0);
      expect(result).toEqual({ sent: 4, purged: 4, failed: 0, gaveUp: 0 });
      expect(logs.log).toHaveBeenCalledTimes(1);
      expect(String(logs.log.mock.calls[0][0])).toBe('Edge purge: 4 sent, 4 purged, 0 failed (kept for a retry).');
      expect(logs.warn).not.toHaveBeenCalled();
      expect(logs.error).not.toHaveBeenCalled();
    });
  });

  describe('failure: the rows are kept, attempts goes up and the next try is pushed out', () => {
    const timeout = () => Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
    const network = () => new TypeError(`fetch failed: ${ENDPOINT} Bearer ${TOKEN}`);
    it.each([
      ['a network error', () => Promise.reject(network())],
      ['a timeout', () => Promise.reject(timeout())],
      ['HTTP 429', async () => status(429)],
      ['HTTP 500', async () => status(500)],
      ['HTTP 503', async () => status(503)],
      ['HTTP 200 with success false', async () => status(200, { success: false, errors: [] })],
      ['HTTP 200 with a body that is not JSON', async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad'); } }) as unknown as Response],
      ['HTTP 403', async () => status(403)],
      ['HTTP 400', async () => status(400)],
    ])('%s', async (_label, respond) => {
      const db = fakeDb(manyRows(3));
      const result = await service(db, jest.fn(respond)).run(NOW);
      expect(result).toEqual({ sent: 3, purged: 0, failed: 3, gaveUp: 0 });
      expect(db.rows).toHaveLength(3);
      for (const r of db.rows) {
        expect(r.attempts).toBe(1);
        expect(r.nextAttemptAt.getTime()).toBe(NOW.getTime() + MIN);
      }
      expect(logs.warn).toHaveBeenCalledTimes(1);
      expect(String(logs.warn.mock.calls[0][0])).toBe('Edge purge: 3 sent, 0 purged, 3 failed (kept for a retry).');
    });

    it('backs off 1 minute, then doubling, capped at 1 hour', () => {
      expect([1, 2, 3, 4, 5, 6, 7, 8, 50].map((n) => edgePurgeBackoffMs(n) / MIN)).toEqual([1, 2, 4, 8, 16, 32, 60, 60, 60]);
      expect(edgePurgeBackoffMs(0)).toBe(MIN);
      expect(EDGE_PURGE_BACKOFF_MAX_MS).toBe(HOUR);
    });

    it('a row that keeps failing waits longer each time, and is not sent again before it is due', async () => {
      const db = fakeDb([{ url: addr(1) }]);
      const fetchFn = jest.fn(async () => status(503));
      let t = NOW.getTime();
      const waits: number[] = [];
      for (let i = 0; i < 8; i++) {
        await service(db, fetchFn).run(new Date(t));
        waits.push((db.rows[0].nextAttemptAt.getTime() - t) / MIN);
        t = db.rows[0].nextAttemptAt.getTime();
      }
      expect(waits).toEqual([1, 2, 4, 8, 16, 32, 60, 60]);
      expect(db.rows[0].attempts).toBe(8);
      // One minute after a failure that set a 60-minute wait, nothing is sent.
      const calls = fetchFn.mock.calls.length;
      await service(db, fetchFn).run(new Date(t - 59 * MIN));
      expect(fetchFn.mock.calls.length).toBe(calls);
    });

    it('stops the run at the first failed batch; the rows not tried stay due for the next run', async () => {
      const db = fakeDb(manyRows(70));
      const fetchFn = jest.fn(async () => status(429));
      const result = await service(db, fetchFn).run(NOW);
      expect(fetchFn).toHaveBeenCalledTimes(1);
      expect(result.failed).toBe(30);
      expect(db.rows.filter((r) => r.attempts === 0 && r.nextAttemptAt.getTime() === NOW.getTime())).toHaveLength(40);
    });

    it('a request that succeeds after a failure removes the rows that had failed', async () => {
      const db = fakeDb(manyRows(2));
      const fetchFn = jest.fn().mockResolvedValueOnce(status(500)).mockResolvedValue(ok());
      await service(db, fetchFn).run(NOW);
      expect(db.rows).toHaveLength(2);
      await service(db, fetchFn).run(new Date(NOW.getTime() + MIN));
      expect(db.rows).toHaveLength(0);
    });
  });

  describe('a refused request (a wrong token or zone)', () => {
    it.each([400, 401, 403, 404])('HTTP %i is logged once at error level with the status code only, and the rows are kept', async (code) => {
      const db = fakeDb(manyRows(70));
      await service(db, jest.fn(async () => status(code))).run(NOW);
      expect(logs.error).toHaveBeenCalledTimes(1);
      const line = String(logs.error.mock.calls[0][0]);
      expect(line).toContain(`HTTP ${code}`);
      for (const secret of [TOKEN, ZONE, 'media.soccernity.com', 'account-', 'nope']) expect(line).not.toContain(secret);
      expect(db.rows).toHaveLength(70);
    });

    it.each([429, 500, 502, 503])('HTTP %i is not an error line (it is a retry)', async (code) => {
      await service(fakeDb(manyRows(2)), jest.fn(async () => status(code))).run(NOW);
      expect(logs.error).not.toHaveBeenCalled();
    });

    it('is logged once per run, not once per row or per batch', async () => {
      const db = fakeDb(manyRows(5));
      const s = service(db, jest.fn(async () => status(403)));
      await s.run(NOW);
      expect(logs.error).toHaveBeenCalledTimes(1);
      await s.run(new Date(NOW.getTime() + 2 * MIN));
      expect(logs.error).toHaveBeenCalledTimes(2);
    });
  });

  describe('giving up after 24 hours', () => {
    it('deletes a row older than 24 hours unsent, with one error line that gives the count and no address', async () => {
      const db = fakeDb([
        { url: addr(1), createdAt: new Date(NOW.getTime() - 24 * HOUR - MIN), nextAttemptAt: new Date(NOW.getTime() + HOUR), attempts: 9 },
        { url: addr(2), createdAt: new Date(NOW.getTime() - 25 * HOUR), nextAttemptAt: new Date(NOW.getTime() + HOUR), attempts: 9 },
        { url: addr(3), createdAt: new Date(NOW.getTime() - 23 * HOUR), nextAttemptAt: new Date(NOW.getTime() + HOUR), attempts: 9 },
      ]);
      const fetchFn = jest.fn(async () => ok());
      const result = await service(db, fetchFn).run(NOW);
      expect(result.gaveUp).toBe(2);
      expect(db.rows.map((r) => r.url)).toEqual([addr(3)]);
      expect(fetchFn).not.toHaveBeenCalled();
      expect(logs.error).toHaveBeenCalledTimes(1);
      const line = String(logs.error.mock.calls[0][0]);
      expect(line).toContain('2 request(s)');
      expect(line).not.toContain('media.soccernity.com');
      expect(line).not.toMatch(/account-\d/);
    });

    it('keeps a row that is exactly 24 hours old', async () => {
      const db = fakeDb([{ createdAt: new Date(NOW.getTime() - 24 * HOUR), nextAttemptAt: new Date(NOW.getTime() + HOUR) }]);
      await service(db, jest.fn(async () => ok())).run(NOW);
      expect(db.rows).toHaveLength(1);
      expect(logs.error).not.toHaveBeenCalled();
    });

    it('a row that has failed all day is gone at its 24 hours, and a failing run logs the give-up as its own line', async () => {
      const db = fakeDb([{ url: addr(1), createdAt: new Date(NOW.getTime() - 24 * HOUR - MIN) }]);
      const result = await service(db, jest.fn(async () => status(503))).run(NOW);
      expect(result.gaveUp).toBe(1);
      expect(db.rows).toHaveLength(0);
      expect(logs.error.mock.calls.map((c) => String(c[0])).filter((l) => l.includes('gave up'))).toHaveLength(1);
    });

    it('also applies when purge is no longer configured (nothing is sent, the old rows still go)', async () => {
      const db = fakeDb([
        { url: addr(1), createdAt: new Date(NOW.getTime() - 30 * HOUR) },
        { url: addr(2) },
      ]);
      const fetchFn = jest.fn(async () => ok());
      const result = await service(db, fetchFn, {}).run(NOW);
      expect(fetchFn).not.toHaveBeenCalled();
      expect(result).toEqual({ sent: 0, purged: 0, failed: 0, gaveUp: 1 });
      expect(db.rows.map((r) => r.url)).toEqual([addr(2)]);
    });
  });

  describe('not configured', () => {
    it.each([
      ['both unset', {}],
      ['the zone unset', { EDGE_PURGE_API_TOKEN: TOKEN }],
      ['the token unset', { EDGE_PURGE_ZONE_ID: ZONE }],
      ['a placeholder token', { EDGE_PURGE_ZONE_ID: ZONE, EDGE_PURGE_API_TOKEN: 'replace-me' }],
    ])('%s: nothing is sent and the rows are left alone', async (_label, env) => {
      const db = fakeDb(manyRows(2));
      const fetchFn = jest.fn(async () => ok());
      await service(db, fetchFn, env).run(NOW);
      expect(fetchFn).not.toHaveBeenCalled();
      expect(db.rows).toHaveLength(2);
      expect(everyLoggedLine()).toBe('');
    });
  });

  describe('two instances', () => {
    it('never send the same row twice (a claim is a guarded update on nextAttemptAt)', async () => {
      const db = fakeDb(manyRows(45));
      const fetchFn = jest.fn(async () => ok());
      await Promise.all([service(db, fetchFn).run(NOW), service(db, fetchFn).run(NOW)]);
      const all = fetchFn.mock.calls.flatMap((c) => JSON.parse((c as unknown as [string, FetchInit])[1].body as string).files as string[]);
      expect(all).toHaveLength(45);
      expect(new Set(all).size).toBe(45);
      expect(db.rows).toHaveLength(0);
    });

    it('a claimed row is held back for the lease while its batch is out', async () => {
      const db = fakeDb(manyRows(1));
      let seenDuringSend: Date | null = null;
      const fetchFn = jest.fn(async () => {
        seenDuringSend = db.rows[0].nextAttemptAt;
        throw new Error('process died');
      });
      await service(db, fetchFn).run(NOW);
      expect(seenDuringSend!.getTime()).toBe(NOW.getTime() + EDGE_PURGE_CLAIM_LEASE_MS);
    });

    it('a row another run took in between is not sent by this one', async () => {
      const db = fakeDb(manyRows(2));
      const real = db.prisma.edgePurgeRequest.findMany;
      // After this run has READ the rows, another instance claims the first one.
      (db.prisma.edgePurgeRequest as any).findMany = jest.fn(async (args: unknown) => {
        const read = await (real as any)(args);
        db.rows[0].nextAttemptAt = new Date(NOW.getTime() + EDGE_PURGE_CLAIM_LEASE_MS);
        return read;
      });
      const fetchFn = jest.fn(async () => ok());
      await service(db, fetchFn).run(NOW);
      expect(JSON.parse((fetchFn.mock.calls[0] as unknown as [string, FetchInit])[1].body as string).files).toEqual([addr(2)]);
    });
  });

  describe('what never reaches a log or an error', () => {
    it('shows neither the token, the zone id nor an address, whatever the failure and whatever the error says', async () => {
      const leaky = (name: string) => Object.assign(new Error(`${name} ${ENDPOINT} Bearer ${TOKEN} ${addr(1)}`), { name });
      const attempts: Array<() => Promise<Response>> = [
        () => Promise.reject(leaky('TypeError')),
        () => Promise.reject(leaky('TimeoutError')),
        () => Promise.reject(leaky('AbortError')),
        async () => status(429, { success: false, errors: [{ message: `${TOKEN} ${ZONE} ${addr(1)}` }] }),
        async () => status(500),
        async () => status(403, { success: false, errors: [{ message: `Bearer ${TOKEN}` }] }),
        async () => status(200, { success: false, errors: [{ message: ZONE }] }),
      ];
      let sawThrow: unknown = null;
      for (const respond of attempts) {
        const db = fakeDb([...manyRows(2), { url: addr(9), createdAt: new Date(NOW.getTime() - 48 * HOUR) }]);
        try {
          await service(db, jest.fn(respond)).run(NOW);
        } catch (err) {
          sawThrow = err;
        }
      }
      expect(sawThrow).toBeNull(); // a run never throws
      const text = everyLoggedLine();
      expect(text.length).toBeGreaterThan(0);
      for (const secret of [TOKEN, ZONE, 'media.soccernity.com', 'post-media', 'account-', 'file-', 'Bearer', 'api.cloudflare.com']) expect(text).not.toContain(secret);
    });

    it('a database failure in a run is logged by the error name only and never thrown', async () => {
      const db = fakeDb(manyRows(1));
      (db.prisma.edgePurgeRequest as any).findMany = jest.fn(async () => {
        throw Object.assign(new Error(`could not reach db with ${TOKEN} ${addr(1)}`), { name: 'PrismaClientInitializationError' });
      });
      await expect(service(db, jest.fn(async () => ok())).run(NOW)).resolves.toBeDefined();
      expect(logs.error).toHaveBeenCalledTimes(1);
      const line = String(logs.error.mock.calls[0][0]);
      expect(line).toContain('PrismaClientInitializationError');
      for (const secret of [TOKEN, 'media.soccernity.com']) expect(line).not.toContain(secret);
    });
  });

  it('does not start a second run while one is going', async () => {
    const db = fakeDb(manyRows(1));
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetchFn = jest.fn(async () => {
      await gate;
      return ok();
    });
    const s = service(db, fetchFn);
    const first = s.run(NOW);
    await new Promise((r) => setImmediate(r));
    expect(await s.run(NOW)).toEqual({ sent: 0, purged: 0, failed: 0, gaveUp: 0 });
    release();
    expect((await first).purged).toBe(1);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
