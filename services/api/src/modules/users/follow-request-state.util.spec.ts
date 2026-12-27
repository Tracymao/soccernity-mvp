import { followRequestStillCounts, followRequestedAmong, followedAmong } from './follow-request-state.util';
import { followRequestStillCounts as reExported } from './users.service';

const NOW = new Date('2026-12-19T12:00:00.000Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

function fakeDb(rows: { targetId: string; status: string; decidedAt: Date | null }[] = []) {
  const findMany = jest.fn().mockResolvedValue(rows);
  return { db: { followRequest: { findMany } }, findMany };
}

describe('followRequestStillCounts', () => {
  it('is still the one rule: waiting counts, a decline counts for under 30 days, everything else does not', () => {
    expect(followRequestStillCounts(null, NOW)).toBe(false);
    expect(followRequestStillCounts({ status: 'pending', decidedAt: null }, NOW)).toBe(true);
    expect(followRequestStillCounts({ status: 'declined', decidedAt: daysAgo(29) }, NOW)).toBe(true);
    expect(followRequestStillCounts({ status: 'declined', decidedAt: daysAgo(30) }, NOW)).toBe(false);
    expect(followRequestStillCounts({ status: 'declined', decidedAt: null }, NOW)).toBe(false);
    expect(followRequestStillCounts({ status: 'approved', decidedAt: daysAgo(1) }, NOW)).toBe(false);
  });

  it('is re-exported from users.service so existing imports keep working', () => {
    expect(reExported).toBe(followRequestStillCounts);
  });
});

describe('followRequestedAmong', () => {
  it('counts a pending request', async () => {
    const { db } = fakeDb([{ targetId: 'm1', status: 'pending', decidedAt: null }]);
    expect(await followRequestedAmong(db, 'viewer', ['m1'], NOW)).toEqual(new Set(['m1']));
  });

  it('counts a request declined 5 days ago (a decline looks the same as a wait)', async () => {
    const { db } = fakeDb([{ targetId: 'm1', status: 'declined', decidedAt: daysAgo(5) }]);
    expect(await followRequestedAmong(db, 'viewer', ['m1'], NOW)).toEqual(new Set(['m1']));
  });

  it('does not count a request declined 31 days ago', async () => {
    const { db } = fakeDb([{ targetId: 'm1', status: 'declined', decidedAt: daysAgo(31) }]);
    expect(await followRequestedAmong(db, 'viewer', ['m1'], NOW)).toEqual(new Set());
  });

  it('does not count an approved request', async () => {
    const { db } = fakeDb([{ targetId: 'm1', status: 'approved', decidedAt: daysAgo(1) }]);
    expect(await followRequestedAmong(db, 'viewer', ['m1'], NOW)).toEqual(new Set());
  });

  it('asks the database only about people under 18, so an adult target never counts', async () => {
    const { db, findMany } = fakeDb([]);
    expect(await followRequestedAmong(db, 'viewer', ['adult'], NOW)).toEqual(new Set());
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0]).toEqual({
      where: {
        requesterId: 'viewer',
        targetId: { in: ['adult'] },
        target: { is: { isMinor: true } },
        status: { in: ['pending', 'declined'] },
      },
      select: { targetId: true, status: true, decidedAt: true },
    });
  });

  it('ignores the viewer in the list and de-duplicates ids, in ONE query', async () => {
    const { db, findMany } = fakeDb([]);
    await followRequestedAmong(db, 'viewer', ['viewer', 'a', 'b', 'a'], NOW);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0].where.targetId).toEqual({ in: ['a', 'b'] });
  });

  it('makes no query for an empty list, or when the viewer is the only candidate', async () => {
    const { db, findMany } = fakeDb([]);
    expect(await followRequestedAmong(db, 'viewer', [], NOW)).toEqual(new Set());
    expect(await followRequestedAmong(db, 'viewer', ['viewer'], NOW)).toEqual(new Set());
    expect(findMany).not.toHaveBeenCalled();
  });

  it('makes no query when there is no viewer', async () => {
    const { db, findMany } = fakeDb([]);
    expect(await followRequestedAmong(db, undefined, ['a'], NOW)).toEqual(new Set());
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe('followedAmong', () => {
  function fakeFollowDb(rows: { followeeId: string }[] = []) {
    const findMany = jest.fn().mockResolvedValue(rows);
    return { db: { follow: { findMany } }, findMany };
  }

  it('returns only the people the viewer follows, from ONE query scoped to the viewer', async () => {
    const { db, findMany } = fakeFollowDb([{ followeeId: 'a' }]);
    expect(await followedAmong(db, 'viewer', ['a', 'b'])).toEqual(new Set(['a']));
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0]).toEqual({
      where: { followerId: 'viewer', followeeId: { in: ['a', 'b'] } },
      select: { followeeId: true },
    });
  });

  it('ignores the viewer in the list and de-duplicates ids', async () => {
    const { db, findMany } = fakeFollowDb([]);
    await followedAmong(db, 'viewer', ['viewer', 'a', 'a']);
    expect(findMany.mock.calls[0][0].where.followeeId).toEqual({ in: ['a'] });
  });

  it('makes no query for an empty list, a missing viewer, or the viewer alone', async () => {
    const { db, findMany } = fakeFollowDb([]);
    expect(await followedAmong(db, 'viewer', [])).toEqual(new Set());
    expect(await followedAmong(db, undefined, ['a'])).toEqual(new Set());
    expect(await followedAmong(db, 'viewer', ['viewer'])).toEqual(new Set());
    expect(findMany).not.toHaveBeenCalled();
  });
});
