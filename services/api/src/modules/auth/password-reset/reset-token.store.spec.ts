import { createHash } from 'crypto';
import { InMemoryResetRedisFake } from './test-support/in-memory-reset-redis.fake';
import { InvalidResetTokenError } from './reset-token.errors';
import { AdminResetTokenStore } from '../../admin-staff-roles/admin-reset-token.store';
import { MAX_LIVE_RESET_LINKS, ResetTokenStore } from './reset-token.store';

const SIXTY_MINUTES = 60;

describe('ResetTokenStore', () => {
  let redis: InMemoryResetRedisFake;
  let store: ResetTokenStore;

  beforeEach(() => {
    redis = new InMemoryResetRedisFake();
    store = new ResetTokenStore(redis);
  });

  it('issues an opaque token distinct from the stored secret hash', async () => {
    const issued = await store.issue('user-1', SIXTY_MINUTES);

    expect(issued.token).toMatch(/^[0-9a-f-]{36}\.[A-Za-z0-9_-]+$/);
    expect(issued.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  // The secret half is kept only as a salted scrypt hash.
  describe('how the secret is stored', () => {
    const storedHashes = () =>
      [...redis.data.entries()]
        .filter(([key]) => key.includes(':token:'))
        .map(([, value]) => (JSON.parse(value) as { secretHash: string }).secretHash);

    it('is a salted scrypt hash, never the secret, and differs for every link', async () => {
      const a = await store.issue('user-1', SIXTY_MINUTES);
      const b = await store.issue('user-1', SIXTY_MINUTES);
      const hashes = storedHashes();
      expect(hashes).toHaveLength(2);
      for (const h of hashes) expect(h).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
      expect(new Set(hashes).size).toBe(2);
      expect(JSON.stringify([...redis.data.values()])).not.toContain(a.token.split('.')[1]);
      expect(JSON.stringify([...redis.data.values()])).not.toContain(b.token.split('.')[1]);
    });

    it('refuses a record in the old format (a plain SHA-256 hex string) without consuming it', async () => {
      const issued = await store.issue('user-1', SIXTY_MINUTES);
      const [id, secret] = issued.token.split('.');
      const key = [...redis.data.keys()].find((k) => k.endsWith(`:token:${id}`))!;
      const legacy = createHash('sha256').update(secret).digest('hex');
      await redis.set(key, JSON.stringify({ userId: 'user-1', secretHash: legacy }), 'PX', 60_000);
      await expect(store.verifyAndConsume(issued.token)).rejects.toBeInstanceOf(InvalidResetTokenError);
      // A refusal on the secret check retires nothing.
      expect(await redis.get(key)).not.toBeNull();
    });

    it('refuses a malformed stored hash', async () => {
      const issued = await store.issue('user-1', SIXTY_MINUTES);
      const id = issued.token.split('.')[0];
      const key = [...redis.data.keys()].find((k) => k.endsWith(`:token:${id}`))!;
      for (const bad of ['scrypt$', 'scrypt$zz$', 'scrypt$00$11']) {
        await redis.set(key, JSON.stringify({ userId: 'user-1', secretHash: bad }), 'PX', 60_000);
        await expect(store.verifyAndConsume(issued.token)).rejects.toBeInstanceOf(InvalidResetTokenError);
      }
    });
  });

  it('verifies and consumes a freshly issued token, returning its owner', async () => {
    const issued = await store.issue('user-1', SIXTY_MINUTES);

    const consumed = await store.verifyAndConsume(issued.token);

    expect(consumed.userId).toBe('user-1');
  });

  it('rejects a token that was never issued', async () => {
    await expect(
      store.verifyAndConsume('not-a-real-id.not-a-real-secret'),
    ).rejects.toBeInstanceOf(InvalidResetTokenError);
  });

  it('rejects a malformed token string', async () => {
    await expect(store.verifyAndConsume('missing-a-separator')).rejects.toBeInstanceOf(
      InvalidResetTokenError,
    );
  });

  it('rejects a token whose secret does not match its id (tampered token)', async () => {
    const issued = await store.issue('user-1', SIXTY_MINUTES);
    const [id] = issued.token.split('.');

    await expect(store.verifyAndConsume(`${id}.wrong-secret-entirely`)).rejects.toBeInstanceOf(
      InvalidResetTokenError,
    );
  });

  it('is single-use — consuming the same token twice fails the second time', async () => {
    const issued = await store.issue('user-1', SIXTY_MINUTES);

    await store.verifyAndConsume(issued.token);

    await expect(store.verifyAndConsume(issued.token)).rejects.toBeInstanceOf(
      InvalidResetTokenError,
    );
  });

  // W1-D (M2): a new request no longer kills an earlier unused link.
  it('issuing a new token for the same user leaves the earlier unused link working (up to three live)', async () => {
    const first = await store.issue('user-1', SIXTY_MINUTES);
    const second = await store.issue('user-1', SIXTY_MINUTES);

    await expect(store.verifyAndConsume(first.token)).resolves.toMatchObject({ userId: 'user-1' });
    // Using one link withdraws the owner's other live links (the password was just set).
    await expect(store.verifyAndConsume(second.token)).rejects.toBeInstanceOf(InvalidResetTokenError);
  });

  it('allows three live links and a fourth drops the OLDEST', async () => {
    expect(MAX_LIVE_RESET_LINKS).toBe(3);
    const links = [];
    for (let i = 0; i < 4; i += 1) {
      links.push(await store.issue('user-1', SIXTY_MINUTES));
      // Distinct issue times, so "oldest" is well defined.
      await new Promise((r) => setTimeout(r, 2));
    }

    await expect(store.verifyAndConsume(links[0].token)).rejects.toBeInstanceOf(InvalidResetTokenError);
    await expect(store.verifyAndConsume(links[1].token)).resolves.toMatchObject({ userId: 'user-1' });
  });

  it('each of the three live links works on its own (the other two are single use too)', async () => {
    for (const keep of [0, 1, 2]) {
      const fresh = new ResetTokenStore(new InMemoryResetRedisFake());
      const links = [await fresh.issue('u', SIXTY_MINUTES), await fresh.issue('u', SIXTY_MINUTES), await fresh.issue('u', SIXTY_MINUTES)];
      await expect(fresh.verifyAndConsume(links[keep].token)).resolves.toMatchObject({ userId: 'u' });
      await expect(fresh.verifyAndConsume(links[keep].token)).rejects.toBeInstanceOf(InvalidResetTokenError);
    }
  });

  it('links of other users do not count against or get dropped by a user\'s fourth', async () => {
    const other = await store.issue('user-2', SIXTY_MINUTES);
    for (let i = 0; i < 5; i += 1) await store.issue('user-1', SIXTY_MINUTES);

    await expect(store.verifyAndConsume(other.token)).resolves.toMatchObject({ userId: 'user-2' });
  });

  it('a successful use withdraws the owner\'s other live links, but not another user\'s', async () => {
    const a1 = await store.issue('user-1', SIXTY_MINUTES);
    const a2 = await store.issue('user-1', SIXTY_MINUTES);
    const b = await store.issue('user-2', SIXTY_MINUTES);

    await store.verifyAndConsume(a1.token);

    await expect(store.verifyAndConsume(a2.token)).rejects.toBeInstanceOf(InvalidResetTokenError);
    await expect(store.verifyAndConsume(b.token)).resolves.toMatchObject({ userId: 'user-2' });
  });

  // W1-D: the retire is one atomic GETDEL.
  it('of two parallel uses of one link exactly one succeeds', async () => {
    const issued = await store.issue('user-1', SIXTY_MINUTES);

    const results = await Promise.allSettled([store.verifyAndConsume(issued.token), store.verifyAndConsume(issued.token)]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(rejected[0].reason).toBeInstanceOf(InvalidResetTokenError);
  });

  it('of many parallel uses of one link exactly one succeeds', async () => {
    const issued = await store.issue('user-1', SIXTY_MINUTES);

    const results = await Promise.allSettled(Array.from({ length: 8 }, () => store.verifyAndConsume(issued.token)));

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('a wrong secret retires nothing: the real link still works afterwards', async () => {
    const issued = await store.issue('user-1', SIXTY_MINUTES);
    const [id] = issued.token.split('.');

    await expect(store.verifyAndConsume(`${id}.wrong`)).rejects.toBeInstanceOf(InvalidResetTokenError);

    await expect(store.verifyAndConsume(issued.token)).resolves.toMatchObject({ userId: 'user-1' });
  });

  it('expired links do not take one of the three slots', async () => {
    // Two already-expired links, then three real ones: nothing live is dropped.
    await store.issue('user-1', -1);
    await store.issue('user-1', -1);
    const live = [await store.issue('user-1', SIXTY_MINUTES), await store.issue('user-1', SIXTY_MINUTES), await store.issue('user-1', SIXTY_MINUTES)];

    await expect(store.verifyAndConsume(live[0].token)).resolves.toMatchObject({ userId: 'user-1' });
  });

  // W1-D (M1): the lockout recovery link.
  describe('lockout recovery link', () => {
    it('is a normal single-use reset link that says it is a lockout link', async () => {
      const link = await store.issueLockoutLink('user-1', 'pair', 900);

      await expect(store.verifyAndConsume(link.token)).resolves.toEqual({ userId: 'user-1', lockout: true });
      await expect(store.verifyAndConsume(link.token)).rejects.toBeInstanceOf(InvalidResetTokenError);
    });

    it('an ordinary link is not marked as a lockout link', async () => {
      const link = await store.issue('user-1', SIXTY_MINUTES);

      await expect(store.verifyAndConsume(link.token)).resolves.toEqual({ userId: 'user-1', lockout: false });
    });

    it('is NOT replaced or pushed out by any number of forgot-password links', async () => {
      const lock = await store.issueLockoutLink('user-1', 'ceiling', 3600);
      for (let i = 0; i < 6; i += 1) await store.issue('user-1', SIXTY_MINUTES);

      await expect(store.verifyAndConsume(lock.token)).resolves.toMatchObject({ lockout: true });
    });

    it('does not take one of the three forgot-password slots', async () => {
      await store.issueLockoutLink('user-1', 'pair', 900);
      const links = [await store.issue('user-1', SIXTY_MINUTES), await store.issue('user-1', SIXTY_MINUTES), await store.issue('user-1', SIXTY_MINUTES)];

      await expect(store.verifyAndConsume(links[0].token)).resolves.toMatchObject({ userId: 'user-1' });
    });

    it('lives as long as it was asked to (the lock window), and not a moment longer', async () => {
      const link = await store.issueLockoutLink('user-1', 'pair', -1);

      await expect(store.verifyAndConsume(link.token)).rejects.toBeInstanceOf(InvalidResetTokenError);
      expect(link.expiresAt.getTime()).toBeLessThan(Date.now());
    });

    it('using an ordinary link withdraws the lockout link too (the password was just set)', async () => {
      const lock = await store.issueLockoutLink('user-1', 'pair', 900);
      const normal = await store.issue('user-1', SIXTY_MINUTES);

      await store.verifyAndConsume(normal.token);

      await expect(store.verifyAndConsume(lock.token)).rejects.toBeInstanceOf(InvalidResetTokenError);
    });

    it('issuing again for the same kind replaces that kind only; the two kinds are independent', async () => {
      const pair1 = await store.issueLockoutLink('user-1', 'pair', 900);
      const ceiling = await store.issueLockoutLink('user-1', 'ceiling', 3600);
      const pair2 = await store.issueLockoutLink('user-1', 'pair', 900);

      await expect(store.verifyAndConsume(pair1.token)).rejects.toBeInstanceOf(InvalidResetTokenError);
      await expect(store.verifyAndConsume(ceiling.token)).resolves.toMatchObject({ lockout: true });
      await expect(store.verifyAndConsume(pair2.token)).rejects.toBeInstanceOf(InvalidResetTokenError); // withdrawn by the use above
    });

    it('revokeLockoutLink withdraws it', async () => {
      const link = await store.issueLockoutLink('user-1', 'pair', 900);

      await store.revokeLockoutLink('user-1', 'pair');

      await expect(store.verifyAndConsume(link.token)).rejects.toBeInstanceOf(InvalidResetTokenError);
    });
  });

  // The staff reset (TRN-4O1) keeps ITS rule: one outstanding token, a new one replaces the old.
  describe('AdminResetTokenStore (staff reset)', () => {
    it('keeps one live link: a new one replaces the old', async () => {
      const admin = new AdminResetTokenStore(new InMemoryResetRedisFake());
      const first = await admin.issue('admin-1', SIXTY_MINUTES);
      const second = await admin.issue('admin-1', SIXTY_MINUTES);

      await expect(admin.verifyAndConsume(first.token)).rejects.toBeInstanceOf(InvalidResetTokenError);
      await expect(admin.verifyAndConsume(second.token)).resolves.toMatchObject({ userId: 'admin-1' });
    });

    it('revokeFor withdraws the outstanding link', async () => {
      const admin = new AdminResetTokenStore(new InMemoryResetRedisFake());
      const link = await admin.issue('admin-1', SIXTY_MINUTES);

      await admin.revokeFor('admin-1');

      await expect(admin.verifyAndConsume(link.token)).rejects.toBeInstanceOf(InvalidResetTokenError);
    });

    it('of two parallel uses of one staff link exactly one succeeds', async () => {
      const admin = new AdminResetTokenStore(new InMemoryResetRedisFake());
      const link = await admin.issue('admin-1', SIXTY_MINUTES);

      const results = await Promise.allSettled([admin.verifyAndConsume(link.token), admin.verifyAndConsume(link.token)]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    });

    it('is a separate namespace: a user link never opens a staff reset', async () => {
      const shared = new InMemoryResetRedisFake();
      const user = new ResetTokenStore(shared);
      const admin = new AdminResetTokenStore(shared);
      const link = await user.issue('id-1', SIXTY_MINUTES);

      await expect(admin.verifyAndConsume(link.token)).rejects.toBeInstanceOf(InvalidResetTokenError);
    });
  });

  it('rejects an expired token', async () => {
    // Negative TTL => already expired the instant it's issued.
    const issued = await store.issue('user-1', -1);

    await expect(store.verifyAndConsume(issued.token)).rejects.toBeInstanceOf(
      InvalidResetTokenError,
    );
  });

  it('tokens for different users do not collide', async () => {
    const a = await store.issue('user-1', SIXTY_MINUTES);
    const b = await store.issue('user-2', SIXTY_MINUTES);

    await expect(store.verifyAndConsume(a.token)).resolves.toMatchObject({ userId: 'user-1' });
    await expect(store.verifyAndConsume(b.token)).resolves.toMatchObject({ userId: 'user-2' });
  });
});
