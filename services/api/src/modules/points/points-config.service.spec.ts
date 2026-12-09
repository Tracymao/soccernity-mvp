import { ConfigService } from '@nestjs/config';
import {
  CAPS_CACHE_TTL_MS,
  DEFAULT_POINTS_CAPS,
  POINTS_CAP_GIVEN_KEY,
  POINTS_CAP_RECEIVED_KEY,
  PointsConfig,
} from './points-config.service';

function config(env: Record<string, string | undefined>): PointsConfig {
  return new PointsConfig(new ConfigService(env as never));
}

describe('PointsConfig: the daily caps are configuration, not constants (spec 9b)', () => {
  it('defaults to 40 points given and 20 received (in quarter units)', () => {
    expect(config({}).caps).toEqual({ givenQuarters: 160, receivedQuarters: 80 });
    expect(DEFAULT_POINTS_CAPS).toEqual({ givenQuarters: 160, receivedQuarters: 80 });
  });

  it('reads both caps from POINTS_DAILY_CAP_GIVEN / POINTS_DAILY_CAP_RECEIVED, in whole points', () => {
    expect(config({ POINTS_DAILY_CAP_GIVEN: '50', POINTS_DAILY_CAP_RECEIVED: '10' }).caps).toEqual({
      givenQuarters: 200,
      receivedQuarters: 40,
    });
  });

  it.each(['', '  ', 'abc', '0', '-5', '2.5', '1e3', 'NaN'])(
    'a bad value (%j) falls back to the default instead of switching the cap off',
    (bad) => {
      expect(config({ POINTS_DAILY_CAP_GIVEN: bad, POINTS_DAILY_CAP_RECEIVED: bad }).caps).toEqual(DEFAULT_POINTS_CAPS);
    },
  );

  it('one valid and one bad value are handled independently', () => {
    expect(config({ POINTS_DAILY_CAP_GIVEN: '60', POINTS_DAILY_CAP_RECEIVED: 'x' }).caps).toEqual({
      givenQuarters: 240,
      receivedQuarters: 80,
    });
  });
});

// CH-H53 (Decision Log #862): the caps are admin-editable; the environment value is the fallback.
describe('PointsConfig: admin-saved caps', () => {
  function withStore(env: Record<string, string | undefined>, rows: Array<{ key: string; intValue: number }>) {
    const store = { rows };
    const findMany = jest.fn(async () => store.rows);
    const prisma = { platformSetting: { findMany } };
    const cfg = new PointsConfig(new ConfigService(env as never), prisma as never);
    let clock = 1_000_000;
    cfg.now = () => clock;
    return { cfg, store, findMany, advance: (ms: number) => (clock += ms) };
  }

  it('a saved value wins over the environment value; an unsaved cap keeps the environment value', async () => {
    const { cfg } = withStore({ POINTS_DAILY_CAP_GIVEN: '50', POINTS_DAILY_CAP_RECEIVED: '10' }, [
      { key: POINTS_CAP_GIVEN_KEY, intValue: 30 },
    ]);
    await cfg.refresh();
    expect(cfg.capsInPoints).toEqual({ given: 30, received: 10 });
    expect(cfg.caps).toEqual({ givenQuarters: 120, receivedQuarters: 40 });
  });

  it('with nothing saved and nothing in the environment it uses the built-in default', async () => {
    const { cfg } = withStore({}, []);
    await cfg.refresh();
    expect(cfg.caps).toEqual(DEFAULT_POINTS_CAPS);
  });

  it.each([0, -3, 1001, 2.5])('an invalid stored value (%j) falls back to the environment value', async (bad) => {
    const { cfg } = withStore({ POINTS_DAILY_CAP_GIVEN: '45' }, [
      { key: POINTS_CAP_GIVEN_KEY, intValue: bad },
      { key: POINTS_CAP_RECEIVED_KEY, intValue: bad },
    ]);
    await cfg.refresh();
    expect(cfg.capsInPoints).toEqual({ given: 45, received: 20 });
  });

  it('picks up a change within the cache lifetime without a restart, and never sooner than the first read', async () => {
    const { cfg, store, findMany, advance } = withStore({}, [{ key: POINTS_CAP_GIVEN_KEY, intValue: 30 }]);
    await cfg.refresh();
    expect(cfg.caps.givenQuarters).toBe(120);

    store.rows = [{ key: POINTS_CAP_GIVEN_KEY, intValue: 60 }];
    advance(CAPS_CACHE_TTL_MS - 1);
    expect(cfg.caps.givenQuarters).toBe(120); // still inside the minute: no new read
    expect(findMany).toHaveBeenCalledTimes(1);

    advance(1);
    cfg.caps; // stale: starts a background refresh and answers with the old value
    await cfg.refresh();
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(cfg.caps.givenQuarters).toBe(240); // the next award sees the new cap
  });

  it('keeps the previous values when the database read fails', async () => {
    const { cfg, findMany } = withStore({}, [{ key: POINTS_CAP_GIVEN_KEY, intValue: 30 }]);
    await cfg.refresh();
    findMany.mockRejectedValueOnce(new Error('db down'));
    cfg.now = () => Date.now() + 10 * CAPS_CACHE_TTL_MS;
    await cfg.refresh();
    expect(cfg.capsInPoints.given).toBe(30);
  });
});
