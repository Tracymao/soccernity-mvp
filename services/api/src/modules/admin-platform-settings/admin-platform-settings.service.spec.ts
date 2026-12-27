import { ConfigService } from '@nestjs/config';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import { POINTS_CAP_GIVEN_KEY, POINTS_CAP_RECEIVED_KEY, PointsConfig } from '../points/points-config.service';
import { AdminPlatformSettingsService } from './admin-platform-settings.service';

function setup(env: Record<string, string> = {}) {
  const rows: Array<{ key: string; intValue: number }> = [];
  const upsert = jest.fn((args: { where: { key: string }; create: { intValue: number } }) => {
    const existing = rows.find((r) => r.key === args.where.key);
    if (existing) existing.intValue = args.create.intValue;
    else rows.push({ key: args.where.key, intValue: args.create.intValue });
    return Promise.resolve();
  });
  const prisma: { platformSetting: unknown; $transaction: jest.Mock } = {
    platformSetting: { findMany: jest.fn(async () => rows.map((r) => ({ ...r }))), upsert },
    $transaction: jest.fn(),
  };
  // The change and its audit row run in one interactive transaction; the stand-in hands its own client to the callback.
  prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(prisma));
  const config = new PointsConfig(new ConfigService(env as never), prisma as never);
  const actionLog = { record: jest.fn(async () => ({})) };
  const service = new AdminPlatformSettingsService(prisma as never, config, actionLog as never);
  return { service, config, actionLog, upsert, rows, prisma };
}

describe('AdminPlatformSettingsService: daily point caps', () => {
  it('reports the built-in defaults when nothing is saved, with the allowed range', async () => {
    const { service } = setup();
    expect(await service.getPointsCaps()).toEqual({
      given: 40,
      received: 20,
      defaultGiven: 40,
      defaultReceived: 20,
      min: 1,
      max: 1000,
    });
  });

  it('reports the environment value as the default', async () => {
    const { service } = setup({ POINTS_DAILY_CAP_GIVEN: '55' });
    expect((await service.getPointsCaps()).defaultGiven).toBe(55);
  });

  it('saves both caps, writes one audit row with who, the old and the new values, and the engine sees the change at once', async () => {
    const { service, config, actionLog, upsert, rows, prisma } = setup();
    const view = await service.updatePointsCaps('admin-1', { given: 60, received: 25 });

    expect(upsert).toHaveBeenCalledTimes(2);
    expect(rows).toEqual([
      { key: POINTS_CAP_GIVEN_KEY, intValue: 60 },
      { key: POINTS_CAP_RECEIVED_KEY, intValue: 25 },
    ]);
    expect(view).toMatchObject({ given: 60, received: 25 });
    expect(config.caps).toEqual({ givenQuarters: 240, receivedQuarters: 100 });

    expect(actionLog.record).toHaveBeenCalledTimes(1);
    expect(actionLog.record).toHaveBeenCalledWith(
      'admin-1',
      ADMIN_ACTION_LOG_ACTIONS.PLATFORM_POINTS_CAPS_UPDATED,
      ADMIN_ACTION_LOG_TARGET_TYPES.PLATFORM_SETTING,
      'points_daily_caps',
      'given 40 -> 60; received 20 -> 25 (points per day)',
      prisma,
    );
  });

  it('a second save records the previously saved values as the old ones', async () => {
    const { service, actionLog } = setup();
    await service.updatePointsCaps('admin-1', { given: 60, received: 25 });
    await service.updatePointsCaps('admin-2', { given: 50, received: 25 });
    expect(actionLog.record).toHaveBeenLastCalledWith(
      'admin-2',
      expect.any(String),
      expect.any(String),
      'points_daily_caps',
      'given 60 -> 50; received 25 -> 25 (points per day)',
      expect.anything(),
    );
  });

  it('a failed audit write fails the save (rolled back with it, never committed without its row)', async () => {
    const { service, actionLog, prisma } = setup();
    actionLog.record.mockRejectedValueOnce(new Error('audit down'));
    await expect(service.updatePointsCaps('admin-1', { given: 60, received: 25 })).rejects.toThrow('audit down');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
});
