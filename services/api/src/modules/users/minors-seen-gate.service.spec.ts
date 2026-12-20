import * as Sentry from '@sentry/nestjs';
import { MinorsSeenGate, MinorsSeenViewer } from './minors-seen-gate.service';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn(), captureMessage: jest.fn() }));

const NOW = new Date('2026-12-20T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000);
const ids = (n: number, prefix = 'm') => Array.from({ length: n }, (_, i) => `${prefix}-${i}`);

function viewer(over: Partial<MinorsSeenViewer> = {}): MinorsSeenViewer {
  return { id: 'viewer-1', createdAt: daysAgo(400), isMinor: false, ...over };
}

// The counting is a Lua script (run against a real Redis in test/search-limits-and-guardian-contact.e2e-spec.ts). Here
// Redis is a small in-memory stand-in that follows the same rules as the script: drop entries older than the window,
// an id already in the set is allowed and not counted twice, a new id is added only while the set is below the ceiling,
// ids are handled in the order given, and the first refusal of a UTC day is flagged once.
function inMemoryRedis() {
  const sets = new Map<string, Map<string, number>>();
  const markers = new Set<string>();
  const ttl = new Map<string, number>();
  const evalFn = jest.fn(async (_script: string, _numKeys: number, ...args: Array<string | number>) => {
    const [setKey, markerKey, nowMs, windowMs, limit, windowSeconds, ...batch] = args as [string, string, number, number, number, number, ...string[]];
    const set = sets.get(setKey) ?? new Map<string, number>();
    sets.set(setKey, set);
    for (const [id, score] of set) if (score < nowMs - windowMs) set.delete(id);
    const allowed: string[] = [];
    let added = false;
    let refused = false;
    for (const id of batch) {
      if (set.has(id)) allowed.push(id);
      else if (set.size < limit) {
        set.set(id, nowMs);
        added = true;
        allowed.push(id);
      } else refused = true;
    }
    if (added) ttl.set(setKey, windowSeconds);
    let first = 0;
    if (refused && !markers.has(markerKey)) {
      markers.add(markerKey);
      first = 1;
    }
    return [allowed, set.size, first];
  });
  return { evalFn, sets, ttl, markers };
}

function setup(evalFn: jest.Mock = inMemoryRedis().evalFn) {
  const gate = new MinorsSeenGate({ eval: evalFn } as never);
  const warn = jest.spyOn(gate['logger'], 'warn').mockImplementation(() => undefined);
  const error = jest.spyOn(gate['logger'], 'error').mockImplementation(() => undefined);
  return { gate, warn, error };
}

describe('MinorsSeenGate', () => {
  beforeEach(() => jest.clearAllMocks());

  it('a viewer under 18 gets every id, with no counting and no Redis call', async () => {
    const mem = inMemoryRedis();
    const { gate } = setup(mem.evalFn);
    const result = await gate.allowedAmong(viewer({ isMinor: true }), ids(300), NOW);
    expect(result.size).toBe(300);
    expect(mem.evalFn).not.toHaveBeenCalled();
  });

  it('an empty list gets an empty set with no Redis call', async () => {
    const mem = inMemoryRedis();
    const { gate } = setup(mem.evalFn);
    expect((await gate.allowedAmong(viewer(), [], NOW)).size).toBe(0);
    expect(mem.evalFn).not.toHaveBeenCalled();
  });

  it('asks Redis once for the whole batch, with the shared keys, window, ceiling and the ids in order', async () => {
    const mem = inMemoryRedis();
    const { gate } = setup(mem.evalFn);
    await gate.allowedAmong(viewer({ createdAt: daysAgo(3) }), ['b', 'a', 'c'], NOW);
    expect(mem.evalFn).toHaveBeenCalledTimes(1);
    const [, numKeys, setKey, markerKey, nowMs, windowMs, limit, windowSeconds, ...batch] = mem.evalFn.mock.calls[0];
    expect({ numKeys, setKey, markerKey, nowMs, windowMs, limit, windowSeconds, batch }).toEqual({
      numKeys: 2,
      setKey: 'guardian-contact:viewed:viewer-1',
      markerKey: 'guardian-contact:ceiling-reported:viewer-1:2026-12-20',
      nowMs: NOW.getTime(),
      windowMs: 86_400_000,
      limit: 50,
      windowSeconds: 86_400,
      batch: ['b', 'a', 'c'],
    });
    expect(mem.ttl.get('guardian-contact:viewed:viewer-1')).toBe(86_400);
  });

  it('a new account (under 28 days) gets 50 different ids; the 51st onward are refused', async () => {
    const { gate } = setup();
    const result = await gate.allowedAmong(viewer({ createdAt: daysAgo(27) }), ids(60), NOW);
    expect(result.size).toBe(50);
    expect(result.has('m-49')).toBe(true);
    expect(result.has('m-50')).toBe(false);
  });

  it('an established account (28 days or more) gets 200', async () => {
    const { gate } = setup();
    const result = await gate.allowedAmong(viewer({ createdAt: daysAgo(28) }), ids(250), NOW);
    expect(result.size).toBe(200);
    expect(result.has('m-199')).toBe(true);
    expect(result.has('m-200')).toBe(false);
  });

  it('the same id twice counts once, in one batch or across calls, and a repeat is still allowed at the ceiling', async () => {
    const mem = inMemoryRedis();
    const { gate } = setup(mem.evalFn);
    const v = viewer({ createdAt: daysAgo(3) });
    expect((await gate.allowedAmong(v, ['x', 'x', 'y'], NOW)).size).toBe(2);
    expect(mem.sets.get('guardian-contact:viewed:viewer-1')?.size).toBe(2);
    await gate.allowedAmong(v, ids(48), NOW); // fills to 50
    const again = await gate.allowedAmong(v, ['x', 'brand-new'], NOW);
    expect([...again]).toEqual(['x']);
  });

  it('processes ids in the order given: the earlier ones win the last places', async () => {
    const { gate } = setup();
    const v = viewer({ createdAt: daysAgo(3) });
    await gate.allowedAmong(v, ids(48), NOW);
    const result = await gate.allowedAmong(v, ['late-1', 'late-2', 'late-3'], NOW);
    expect([...result]).toEqual(['late-1', 'late-2']);
  });

  it('an entry shown more than 24 hours ago no longer counts', async () => {
    const { gate } = setup();
    const v = viewer({ createdAt: daysAgo(3) });
    await gate.allowedAmong(v, ids(50), NOW);
    expect((await gate.allowedAmong(v, ['fresh'], NOW)).size).toBe(0);
    const later = new Date(NOW.getTime() + 25 * 60 * 60 * 1000);
    expect([...(await gate.allowedAmong(v, ['fresh'], later))]).toEqual(['fresh']);
  });

  describe('reporting', () => {
    it('the first refusal of a UTC day writes one log line with the account id, count and limit, and one Sentry message with the count only', async () => {
      const { gate, warn } = setup();
      const v = viewer({ createdAt: daysAgo(3) });
      await gate.allowedAmong(v, ids(51), NOW);

      expect(warn).toHaveBeenCalledTimes(1);
      expect(JSON.parse(warn.mock.calls[0][0] as string)).toEqual({
        event: 'minors_seen_ceiling_reached',
        viewerId: 'viewer-1',
        count: 50,
        limit: 50,
      });
      expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
      const [message, context] = (Sentry.captureMessage as jest.Mock).mock.calls[0];
      expect(JSON.stringify([message, context])).not.toContain('viewer-1');
      expect(context.extra).toEqual({ count: 50 });
    });

    it('later refusals the same day add nothing; a new UTC day reports again', async () => {
      const { gate, warn } = setup();
      const v = viewer({ createdAt: daysAgo(3) });
      await gate.allowedAmong(v, ids(51), NOW);
      await gate.allowedAmong(v, ['more-1', 'more-2'], NOW);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);

      const nextDay = new Date('2026-12-21T01:00:00Z'); // 13h later: the old entries are still inside the window
      await gate.allowedAmong(v, ['more-3'], nextDay);
      expect(warn).toHaveBeenCalledTimes(2);
    });

    it('nothing is reported when nobody is refused', async () => {
      const { gate, warn } = setup();
      await gate.allowedAmong(viewer(), ids(10), NOW);
      expect(warn).not.toHaveBeenCalled();
      expect(Sentry.captureMessage).not.toHaveBeenCalled();
    });
  });

  describe('Redis down', () => {
    it('returns an empty set (nobody under 18 is shown), reports to Sentry with a tag and logs an error', async () => {
      const failing = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'));
      const { gate, error } = setup(failing);
      const result = await gate.allowedAmong(viewer(), ids(3), NOW);
      expect(result.size).toBe(0);
      expect(Sentry.captureException).toHaveBeenCalledTimes(1);
      expect((Sentry.captureException as jest.Mock).mock.calls[0][1]).toEqual({ tags: { minors_seen_gate: 'redis' } });
      expect(error).toHaveBeenCalledTimes(1);
    });

    it('a viewer under 18 is not affected by Redis being down', async () => {
      const failing = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'));
      const { gate } = setup(failing);
      expect((await gate.allowedAmong(viewer({ isMinor: true }), ids(3), NOW)).size).toBe(3);
      expect(failing).not.toHaveBeenCalled();
    });
  });
});
