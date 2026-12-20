import * as Sentry from '@sentry/nestjs';
import { GuardianContactGate, GuardianContactViewer } from './guardian-contact-gate.service';
import { MinorsSeenGate } from './minors-seen-gate.service';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn(), captureMessage: jest.fn() }));

const NOW = new Date('2026-12-17T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000);

function viewer(over: Partial<GuardianContactViewer> = {}): GuardianContactViewer {
  return { id: 'viewer-1', verificationStatus: 'verified', username: 'viewer_one', createdAt: daysAgo(400), isMinor: false, ...over };
}

// The counting itself is the shared gate's Lua script (users/minors-seen-gate.service.ts; real Redis in
// test/search-limits-and-guardian-contact.e2e-spec.ts). Here Redis is a stand-in that answers
// {ids it allows, size, firstRefusalToday} so the guardian contact's own rules can be pinned through the REAL shared
// gate. The default answer allows whatever id was asked about (the viewer is below the ceiling).
function setup(answer?: unknown) {
  const evalMock = (
    typeof answer === 'function'
      ? answer
      : jest.fn(async (...args: unknown[]) => (answer !== undefined ? answer : [[args[args.length - 1]], 1, 0]))
  ) as jest.Mock;
  const shared = new MinorsSeenGate({ eval: evalMock } as never);
  const warn = jest.spyOn(shared['logger'], 'warn').mockImplementation(() => undefined);
  jest.spyOn(shared['logger'], 'error').mockImplementation(() => undefined);
  return { gate: new GuardianContactGate(shared), shared, evalMock, warn };
}

describe('GuardianContactGate', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('(a) the viewer must be verified and have a complete profile', () => {
    it('shows nothing, and does not touch Redis, when the viewer email is not verified', async () => {
      const { gate, evalMock } = setup();
      expect(await gate.mayShow(viewer({ verificationStatus: 'unverified' }), 'minor-1', NOW)).toBe(false);
      expect(await gate.mayShow(viewer({ verificationStatus: null }), 'minor-1', NOW)).toBe(false);
      expect(evalMock).not.toHaveBeenCalled();
    });

    it('shows nothing, and does not touch Redis, when the viewer has no username yet', async () => {
      const { gate, evalMock } = setup();
      expect(await gate.mayShow(viewer({ username: null }), 'minor-1', NOW)).toBe(false);
      expect(await gate.mayShow(viewer({ username: '' }), 'minor-1', NOW)).toBe(false);
      expect(evalMock).not.toHaveBeenCalled();
    });

    it('shows the contact to a verified viewer with a complete profile', async () => {
      const { gate } = setup();
      expect(await gate.mayShow(viewer(), 'minor-1', NOW)).toBe(true);
    });
  });

  describe('(b) the daily ceiling is the shared one', () => {
    function args(evalMock: jest.Mock) {
      const [, numKeys, viewedKey, reportedKey, nowMs, windowMs, limit, windowSeconds, ...ids] = evalMock.mock.calls[0];
      return { numKeys, viewedKey, reportedKey, nowMs, windowMs, limit, windowSeconds, ids };
    }

    it('asks the shared gate about this one minor, with 50 different minors in 24 hours for an account under 28 days old', async () => {
      const { gate, evalMock } = setup();
      await gate.mayShow(viewer({ createdAt: daysAgo(27) }), 'minor-1', NOW);
      expect(evalMock).toHaveBeenCalledTimes(1);
      expect(args(evalMock)).toMatchObject({
        numKeys: 2,
        viewedKey: 'guardian-contact:viewed:viewer-1',
        nowMs: NOW.getTime(),
        windowMs: 86_400_000,
        limit: 50,
        windowSeconds: 86_400,
        ids: ['minor-1'],
      });
    });

    it('gives an older account a ceiling of 200', async () => {
      const { gate, evalMock } = setup();
      await gate.mayShow(viewer({ createdAt: daysAgo(28) }), 'minor-1', NOW);
      expect(args(evalMock).limit).toBe(200);
    });

    it('says no when the shared count is already at the ceiling (the shared gate did not allow the minor)', async () => {
      const { gate } = setup([[], 50, 0]);
      expect(await gate.mayShow(viewer({ createdAt: daysAgo(3) }), 'minor-51', NOW)).toBe(false);
    });

    it('says yes for a minor the shared gate allows even when others were refused', async () => {
      const { gate } = setup([['minor-3'], 50, 0]);
      expect(await gate.mayShow(viewer({ createdAt: daysAgo(3) }), 'minor-3', NOW)).toBe(true);
    });

    it('counts in the same Redis set the lists use (one shared count, not two)', async () => {
      const { gate, shared, evalMock } = setup();
      await gate.mayShow(viewer(), 'minor-1', NOW);
      await shared.allowedAmong({ id: 'viewer-1', createdAt: daysAgo(400), isMinor: false }, ['minor-2'], NOW);
      expect(evalMock.mock.calls[0][2]).toBe(evalMock.mock.calls[1][2]);
      expect(evalMock.mock.calls[0][3]).toBe(evalMock.mock.calls[1][3]);
    });

    it('a viewer who is under 18 is not counted', async () => {
      const { gate, evalMock } = setup();
      expect(await gate.mayShow(viewer({ isMinor: true }), 'minor-1', NOW)).toBe(true);
      expect(evalMock).not.toHaveBeenCalled();
    });
  });

  describe('reaching the ceiling', () => {
    it('the first refusal in a day is reported once by the shared gate, with the viewer id in the log line only', async () => {
      const { gate, warn } = setup([[], 50, 1]);
      expect(await gate.mayShow(viewer({ createdAt: daysAgo(3) }), 'minor-51', NOW)).toBe(false);

      expect(warn).toHaveBeenCalledTimes(1);
      expect(JSON.parse(warn.mock.calls[0][0] as string)).toEqual({
        event: 'minors_seen_ceiling_reached',
        viewerId: 'viewer-1',
        count: 50,
        limit: 50,
      });
      const [message, context] = (Sentry.captureMessage as jest.Mock).mock.calls[0];
      expect(JSON.stringify([message, context])).not.toContain('viewer-1');
      expect(context.extra).toEqual({ count: 50 });
    });

    it('later in the same day: no further log line and no further Sentry message', async () => {
      const { gate, warn } = setup([[], 50, 0]);
      await gate.mayShow(viewer({ createdAt: daysAgo(3) }), 'minor-52', NOW);
      await gate.mayShow(viewer({ createdAt: daysAgo(3) }), 'minor-53', NOW);
      expect(warn).not.toHaveBeenCalled();
      expect(Sentry.captureMessage).not.toHaveBeenCalled();
    });
  });

  describe('(d) Redis down', () => {
    it('shows nothing and reports to Sentry', async () => {
      const { gate } = setup(jest.fn().mockRejectedValue(new Error('ECONNREFUSED')));
      expect(await gate.mayShow(viewer(), 'minor-1', NOW)).toBe(false);
      expect(Sentry.captureException).toHaveBeenCalledTimes(1);
    });
  });
});
