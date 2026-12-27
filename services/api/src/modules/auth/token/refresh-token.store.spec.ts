import { InMemoryRedisFake } from './test-support/in-memory-redis.fake';
import { RefreshTokenStore } from './refresh-token.store';
import { InvalidRefreshTokenError, RefreshTokenReuseDetectedError } from './token.errors';

const ONE_DAY_SECONDS = 24 * 60 * 60;

describe('RefreshTokenStore', () => {
  let redis: InMemoryRedisFake;
  let store: RefreshTokenStore;

  beforeEach(() => {
    redis = new InMemoryRedisFake();
    store = new RefreshTokenStore(redis);
  });

  it('issues an opaque token distinct from the stored secret hash', async () => {
    const issued = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);

    expect(issued.token).toMatch(/^[0-9a-f-]{36}\.[A-Za-z0-9_-]+$/);
    expect(issued.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('verifies and consumes a freshly issued token, returning its owner', async () => {
    const issued = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);

    const consumed = await store.verifyAndConsume(issued.token);

    expect(consumed.userId).toBe('user-1');
    expect(consumed.role).toBe('fan');
    expect(consumed.familyId).toBe(issued.familyId);
  });

  it('rejects a token that was never issued', async () => {
    await expect(store.verifyAndConsume('not-a-real-id.not-a-real-secret')).rejects.toBeInstanceOf(
      InvalidRefreshTokenError,
    );
  });

  it('rejects a malformed token string', async () => {
    await expect(store.verifyAndConsume('missing-a-separator')).rejects.toBeInstanceOf(
      InvalidRefreshTokenError,
    );
  });

  it('rejects a token whose secret does not match its id (tampered token)', async () => {
    const issued = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);
    const [id] = issued.token.split('.');
    const tampered = `${id}.wrong-secret-entirely`;

    await expect(store.verifyAndConsume(tampered)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
  });

  it('is single-use — consuming the same token twice fails the second time', async () => {
    const issued = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);

    await store.verifyAndConsume(issued.token);

    await expect(store.verifyAndConsume(issued.token)).rejects.toThrow();
  });

  it('treats reuse of an already-consumed token as theft and revokes its whole family', async () => {
    const first = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);
    await store.verifyAndConsume(first.token);
    // Legitimate rotation: issue the replacement in the same family.
    const second = await store.issue('user-1', 'fan', ONE_DAY_SECONDS, first.familyId);

    // An attacker (or a retried request) replays the already-consumed
    // first token.
    await expect(store.verifyAndConsume(first.token)).rejects.toBeInstanceOf(
      RefreshTokenReuseDetectedError,
    );

    // The legitimate rotated token is now also dead, because the whole
    // family was revoked.
    await expect(store.verifyAndConsume(second.token)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
  });

  it('revokeToken invalidates a single session without touching others', async () => {
    const a = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);
    const b = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);

    await store.revokeToken(a.token);

    await expect(store.verifyAndConsume(a.token)).rejects.toThrow();
    await expect(store.verifyAndConsume(b.token)).resolves.toMatchObject({ userId: 'user-1' });
  });

  it('revokeAllForUser invalidates every active session for that user', async () => {
    const a = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);
    const b = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);
    const other = await store.issue('user-2', 'fan', ONE_DAY_SECONDS);

    await store.revokeAllForUser('user-1');

    await expect(store.verifyAndConsume(a.token)).rejects.toThrow();
    await expect(store.verifyAndConsume(b.token)).rejects.toThrow();
    await expect(store.verifyAndConsume(other.token)).resolves.toMatchObject({ userId: 'user-2' });
  });

  // W1-D: the retire is ONE atomic GETDEL, so parallel uses of one token cannot both pass.
  describe('parallel use of one token (W1-D)', () => {
    it('exactly one of two parallel consumes succeeds, and the loser is treated as reuse (family revoked)', async () => {
      const issued = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);

      const results = await Promise.allSettled([store.verifyAndConsume(issued.token), store.verifyAndConsume(issued.token)]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
      expect(rejected).toHaveLength(1);
      expect(rejected[0].reason).toBeInstanceOf(RefreshTokenReuseDetectedError);
    });

    it('exactly one of many parallel consumes succeeds', async () => {
      const issued = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);

      const results = await Promise.allSettled(Array.from({ length: 8 }, () => store.verifyAndConsume(issued.token)));

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    });

    it('the loser revokes the family: a token issued in the same family stops working', async () => {
      const first = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);
      const sibling = await store.issue('user-1', 'fan', ONE_DAY_SECONDS, first.familyId);

      await Promise.allSettled([store.verifyAndConsume(first.token), store.verifyAndConsume(first.token)]);

      await expect(store.verifyAndConsume(sibling.token)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    });
  });

  // W1-D: the secret is checked BEFORE anything is revoked. The id alone is not a credential.
  describe('secret checked first (W1-D)', () => {
    it('an already-consumed id with a WRONG secret is just invalid: the family is not revoked', async () => {
      const first = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);
      const [id] = first.token.split('.');
      await store.verifyAndConsume(first.token);
      const sibling = await store.issue('user-1', 'fan', ONE_DAY_SECONDS, first.familyId);

      await expect(store.verifyAndConsume(`${id}.not-the-secret`)).rejects.toBeInstanceOf(InvalidRefreshTokenError);

      // The family survived: the legitimate rotated token still works.
      await expect(store.verifyAndConsume(sibling.token)).resolves.toMatchObject({ userId: 'user-1' });
    });

    it('a live id with a wrong secret consumes nothing', async () => {
      const issued = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);
      const [id] = issued.token.split('.');

      await expect(store.verifyAndConsume(`${id}.wrong`)).rejects.toBeInstanceOf(InvalidRefreshTokenError);

      await expect(store.verifyAndConsume(issued.token)).resolves.toMatchObject({ userId: 'user-1' });
    });
  });
});

describe('RefreshTokenStore: single-session sign-out', () => {
  let store: RefreshTokenStore;

  beforeEach(() => {
    store = new RefreshTokenStore(new InMemoryRedisFake());
  });

  // One sign-in that has been rotated once: `first` is used up, `second` is the live token.
  async function rotatedSignIn() {
    const first = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);
    await store.verifyAndConsume(first.token);
    const second = await store.issue('user-1', 'fan', ONE_DAY_SECONDS, first.familyId);
    return { first, second };
  }

  it('ends the rotated token too when the sign-out carries an earlier one', async () => {
    const { first, second } = await rotatedSignIn();
    const elsewhere = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);

    await store.revokeToken(first.token);

    await expect(store.verifyAndConsume(second.token)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    await expect(store.verifyAndConsume(elsewhere.token)).resolves.toMatchObject({ userId: 'user-1' });
  });

  it('gives a dead token to a rotation that overlaps the sign-out', async () => {
    const first = await store.issue('user-1', 'fan', ONE_DAY_SECONDS);
    await store.verifyAndConsume(first.token);

    await store.revokeToken(first.token);
    const late = await store.issue('user-1', 'fan', ONE_DAY_SECONDS, first.familyId);

    await expect(store.verifyAndConsume(late.token)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
  });

  it('does nothing for a right id with a wrong secret', async () => {
    const { first, second } = await rotatedSignIn();

    await store.revokeToken(`${first.token.split('.')[0]}.wrong-secret`);
    await store.revokeToken(`${second.token.split('.')[0]}.wrong-secret`);

    await expect(store.verifyAndConsume(second.token)).resolves.toMatchObject({ userId: 'user-1' });
  });
});
