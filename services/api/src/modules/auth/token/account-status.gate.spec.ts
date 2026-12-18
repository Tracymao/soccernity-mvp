import { AccountStatusGate, ACCOUNT_STATUS_CACHE_SECONDS } from './account-status.gate';

// A tiny in-memory stand-in for the two Redis calls the gate makes, plus `del`, with reads and writes that can be made to fail.
class FlakyRedis {
  private readonly values = new Map<string, string>();
  down = false;
  async get(key: string): Promise<string | null> {
    if (this.down) throw new Error('redis down');
    return this.values.get(key) ?? null;
  }
  async set(key: string, value: string, _mode: 'EX', _seconds: number): Promise<'OK'> {
    if (this.down) throw new Error('redis down');
    this.values.set(key, value);
    return 'OK';
  }
  async del(key: string): Promise<void> {
    this.values.delete(key);
  }
}

function build(status: string | null = 'active') {
  const redis = new FlakyRedis();
  const row = { current: status === null ? null : { accountStatus: status } };
  const prisma = { user: { findUnique: jest.fn(async () => row.current) } };
  const gate = new AccountStatusGate(prisma as never, redis as never);
  return { gate, redis, prisma, row };
}

describe('AccountStatusGate', () => {
  it.each(['suspended', 'pending_deletion'])('refuses a %s account', async (status) => {
    const { gate } = build(status);
    await expect(gate.isBlocked('u1')).resolves.toBe(true);
  });

  it.each(['active', 'deactivated'])('does not refuse a %s account (only suspended and pending_deletion are named)', async (status) => {
    const { gate } = build(status);
    await expect(gate.isBlocked('u1')).resolves.toBe(false);
  });

  it('does not refuse an id with no account row (unchanged: services answer that case themselves)', async () => {
    const { gate } = build(null);
    await expect(gate.isBlocked('ghost')).resolves.toBe(false);
  });

  it('reads the database once, then reuses the cached status', async () => {
    const { gate, prisma } = build('active');
    await gate.isBlocked('u1');
    await gate.isBlocked('u1');
    await gate.isBlocked('u1');
    expect(prisma.user.findUnique).toHaveBeenCalledTimes(1);
  });

  it('caches for no more than 30 seconds', async () => {
    expect(ACCOUNT_STATUS_CACHE_SECONDS).toBeLessThanOrEqual(30);
    const { gate, redis } = build('active');
    const set = jest.spyOn(redis, 'set');
    await gate.isBlocked('u1');
    expect(set).toHaveBeenCalledWith('auth:account-status:u1', 'active', 'EX', ACCOUNT_STATUS_CACHE_SECONDS);
  });

  it('a status that changed is picked up once the cached value is gone', async () => {
    const { gate, redis, row } = build('active');
    await expect(gate.isBlocked('u1')).resolves.toBe(false);
    row.current = { accountStatus: 'suspended' };
    await expect(gate.isBlocked('u1')).resolves.toBe(false); // still inside the window
    await redis.del('auth:account-status:u1'); // the window ending
    await expect(gate.isBlocked('u1')).resolves.toBe(true);
  });

  it('forget() drops the cached status so the next read sees the database again, and never throws when Redis is down', async () => {
    const { gate, redis, row } = build('suspended');
    await expect(gate.isBlocked('u1')).resolves.toBe(true);
    row.current = { accountStatus: 'active' };
    await gate.forget('u1');
    await expect(gate.isBlocked('u1')).resolves.toBe(false);
    redis.down = true;
    jest.spyOn(redis, 'del').mockRejectedValue(new Error('redis down'));
    await expect(gate.forget('u1')).resolves.toBeUndefined();
  });

  it('with Redis down, falls back to the database on every request and never locks anyone out', async () => {
    const { gate, redis, prisma } = build('active');
    redis.down = true;
    await expect(gate.isBlocked('u1')).resolves.toBe(false);
    await expect(gate.isBlocked('u1')).resolves.toBe(false);
    expect(prisma.user.findUnique).toHaveBeenCalledTimes(2);
  });

  it('with Redis down, a suspended account is still refused (from the database)', async () => {
    const { gate, redis } = build('suspended');
    redis.down = true;
    await expect(gate.isBlocked('u1')).resolves.toBe(true);
  });
});
