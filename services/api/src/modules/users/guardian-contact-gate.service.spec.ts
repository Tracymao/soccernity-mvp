import * as Sentry from '@sentry/nestjs';
import { GuardianContactGate, GuardianContactViewer } from './guardian-contact-gate.service';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn(), captureMessage: jest.fn() }));

const NOW = new Date('2026-12-17T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000);

function viewer(over: Partial<GuardianContactViewer> = {}): GuardianContactViewer {
  return { id: 'viewer-1', verificationStatus: 'verified', username: 'viewer_one', createdAt: daysAgo(400), ...over };
}

// The counting itself is a Lua script and is exercised against a real Redis in test/guardian-contact-gate.e2e-spec.ts.
// Here Redis is a stand-in that answers {allowed, size, firstRefusalToday} so the rules around it can be pinned.
function setup(answer: unknown = [1, 1, 0]) {
  const evalMock = typeof answer === 'function' ? (answer as jest.Mock) : jest.fn().mockResolvedValue(answer);
  const gate = new GuardianContactGate({ eval: evalMock } as never);
  const warn = jest.spyOn(gate['logger'], 'warn').mockImplementation(() => undefined);
  jest.spyOn(gate['logger'], 'error').mockImplementation(() => undefined);
  return { gate, evalMock, warn };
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
      const { gate } = setup([1, 1, 0]);
      expect(await gate.mayShow(viewer(), 'minor-1', NOW)).toBe(true);
    });
  });

  describe('(b) the daily ceiling', () => {
    function args(evalMock: jest.Mock) {
      const [, numKeys, viewedKey, reportedKey, nowMs, windowMs, limit, minorId, windowSeconds] = evalMock.mock.calls[0];
      return { numKeys, viewedKey, reportedKey, nowMs, windowMs, limit, minorId, windowSeconds };
    }

    it('gives an account under 28 days old a ceiling of 50 different minors in 24 hours', async () => {
      const { gate, evalMock } = setup();
      await gate.mayShow(viewer({ createdAt: daysAgo(27) }), 'minor-1', NOW);
      expect(args(evalMock)).toMatchObject({
        numKeys: 2,
        viewedKey: 'guardian-contact:viewed:viewer-1',
        nowMs: NOW.getTime(),
        windowMs: 86_400_000,
        limit: 50,
        minorId: 'minor-1',
        windowSeconds: 86_400,
      });
    });

    it('gives an older account a ceiling of 200', async () => {
      const { gate, evalMock } = setup();
      await gate.mayShow(viewer({ createdAt: daysAgo(28) }), 'minor-1', NOW);
      expect(args(evalMock).limit).toBe(200);
    });

    it('says no when the set is already at the ceiling', async () => {
      const { gate } = setup([0, 50, 0]);
      expect(await gate.mayShow(viewer({ createdAt: daysAgo(3) }), 'minor-51', NOW)).toBe(false);
    });

    it('keeps one marker per viewer per UTC day for the one-time report', async () => {
      const { gate, evalMock } = setup();
      await gate.mayShow(viewer(), 'minor-1', NOW);
      expect(args(evalMock).reportedKey).toBe('guardian-contact:ceiling-reported:viewer-1:2026-12-17');
    });
  });

  describe('reaching the ceiling', () => {
    it('the first time in a day: one structured log line with the account id, and one Sentry message with the count only', async () => {
      const { gate, warn } = setup([0, 50, 1]);
      expect(await gate.mayShow(viewer({ createdAt: daysAgo(3) }), 'minor-51', NOW)).toBe(false);

      expect(warn).toHaveBeenCalledTimes(1);
      expect(JSON.parse(warn.mock.calls[0][0] as string)).toEqual({
        event: 'guardian_contact_ceiling_reached',
        viewerId: 'viewer-1',
        count: 50,
        limit: 50,
      });
      expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
      const [message, context] = (Sentry.captureMessage as jest.Mock).mock.calls[0];
      expect(JSON.stringify([message, context])).not.toContain('viewer-1');
      expect(context.extra).toEqual({ count: 50 });
    });

    it('later in the same day: no further log line and no further Sentry message', async () => {
      const { gate, warn } = setup([0, 50, 0]);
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
