import { NotFoundException } from '@nestjs/common';
import { visibleAuthorWhere } from '../users/visible-author';
import { PrismaService } from '../../prisma/prisma.service';
import { encodeClubCursor } from './cursor.util';
import { encodeUserNameCursor, USER_NAME_ORDER_BY } from '../users/user-name-keyset.util';
import { ClubsService } from './clubs.service';
import { fakeMinorsSeenGate, viewerReadRow } from '../users/test-support/minors-seen-fakes';
import { ForbiddenException } from '@nestjs/common';

function buildPrismaMock() {
  const prisma = {
    clubPage: {
      // findMany is called TWICE by listClubs as of Decision Log #154:
      // once for the club page, then once for the per-caller membership
      // subset. Tests that reach the second call use
      // .mockResolvedValueOnce(...) per call in sequence (same technique
      // feed.service.spec.ts uses for post.findUnique's multiple call
      // sites). findFirst is new — getClubById's single membership check.
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    // getClubMembers (sprint-2/club-fan-page-backend) reads the roster
    // via user.findMany, filtered to ClubPage.members minus
    // restricted-pending minors.
    user: {
      findMany: jest.fn().mockResolvedValue([]),
      // leaveClub clears User.representedClubId when the leaver represents
      // the club they just left (Decision Log #74).
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    // $executeRaw backs joinClub()'s raw "INSERT ... ON CONFLICT DO
    // NOTHING" against the implicit _ClubMembership join table — see
    // clubs.service.ts's own comment for why this, and not a P2002 catch
    // like FeedService.likePost, is the idempotency mechanism here.
    // Tests override the resolved value per-case (1 = genuine insert,
    // 0 = duplicate/no-op), matching $executeRaw's real return type
    // (affected row count).
    $executeRaw: jest.fn(),
    // getClubMembers (Decision Log #224) resolves isFollowing for the page
    // with one batched follow.findMany over the page's member ids.
    follow: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    // followRequested on a roster row: one batched followRequest.findMany over the page's member ids.
    followRequest: { findMany: jest.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;

  // Same interactive-transaction mock shape as feed.service.spec.ts:
  // invoke the callback with the same mock object standing in for `tx`,
  // so normal await/throw control flow behaves like a real transaction.
  (prisma as unknown as { $transaction: jest.Mock }).$transaction = jest.fn((fn: (tx: unknown) => unknown) =>
    fn(prisma),
  );

  return prisma;
}

function buildClubRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'club-1',
    name: 'Riverside FC',
    league: 'Sunday League',
    country: 'England',
    logoUrl: null,
    memberCount: 0,
    ...overrides,
  };
}

describe('ClubsService', () => {
  describe('listClubs', () => {
    it('orders alphabetically by name asc, id asc, and returns the lean select shape', async () => {
      const prisma = buildPrismaMock();
      const rows = [buildClubRow({ id: 'club-1', name: 'Alpha FC' })];
      (prisma.clubPage.findMany as jest.Mock)
        .mockResolvedValueOnce(rows) // the club page
        .mockResolvedValueOnce([]); // membership subset — caller is in none

      const service = new ClubsService(prisma);
      const result = await service.listClubs({}, 'user-1');

      expect((prisma.clubPage.findMany as jest.Mock).mock.calls[0][0]).toEqual(
        expect.objectContaining({
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          select: expect.objectContaining({ id: true, name: true, memberCount: true }),
        }),
      );
      expect(result).toEqual({
        items: rows.map((r) => ({ ...r, joined: false })),
        nextCursor: null,
      });
    });

    it('CH-H57: leaves disabled clubs out of GET /clubs (disabledAt: null on every list, with or without other filters)', async () => {
      const prisma = buildPrismaMock();
      const service = new ClubsService(prisma);
      await service.listClubs({}, 'user-1');
      expect((prisma.clubPage.findMany as jest.Mock).mock.calls[0][0].where).toEqual({ AND: [{ disabledAt: null }] });
    });

    it('CH-H57: club search (GET /clubs?q=) is ANDed with the same disabledAt: null filter, so a disabled club is never found by name', async () => {
      const prisma = buildPrismaMock();
      (prisma as unknown as { $queryRaw: jest.Mock }).$queryRaw = jest.fn().mockResolvedValue([{ id: 'club-1' }]);
      const service = new ClubsService(prisma);
      await service.listClubs({ q: 'river' }, 'user-1');
      expect((prisma.clubPage.findMany as jest.Mock).mock.calls[0][0].where).toEqual({
        AND: [{ disabledAt: null }, { id: { in: ['club-1'] } }],
      });
    });

    it('CH-H57: the joined flag still resolves for a page without reading disabledAt (the membership subset is not filtered)', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findMany as jest.Mock)
        .mockResolvedValueOnce([buildClubRow({ id: 'club-1' })])
        .mockResolvedValueOnce([{ id: 'club-1' }]);
      const result = await new ClubsService(prisma).listClubs({}, 'user-1');
      expect(result.items[0].joined).toBe(true);
      expect((prisma.clubPage.findMany as jest.Mock).mock.calls[1][0].where).toEqual({
        id: { in: ['club-1'] },
        members: { some: { id: 'user-1' } },
      });
    });

    it('never selects `members` on the list response (low-bandwidth discipline, Section 5.5)', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findMany as jest.Mock).mockResolvedValueOnce([]);

      const service = new ClubsService(prisma);
      await service.listClubs({}, 'user-1');

      const callArgs = (prisma.clubPage.findMany as jest.Mock).mock.calls[0][0];
      expect(callArgs.select).not.toHaveProperty('members');
      expect(callArgs.select).not.toHaveProperty('affiliatedPlayers');
      expect(callArgs.select).not.toHaveProperty('posts');
    });

    it('builds a nextCursor from the last kept row when more rows exist than the page size', async () => {
      const prisma = buildPrismaMock();
      const limit = 1;
      const rows = [
        buildClubRow({ id: 'club-1', name: 'Alpha FC' }),
        buildClubRow({ id: 'club-2', name: 'Beta FC' }), // lookahead row
      ];
      (prisma.clubPage.findMany as jest.Mock).mockResolvedValueOnce(rows).mockResolvedValueOnce([]);

      const service = new ClubsService(prisma);
      const result = await service.listClubs({ limit }, 'user-1');

      expect(result.items).toHaveLength(1);
      expect(result.nextCursor).toBe(encodeClubCursor({ name: 'Alpha FC', id: 'club-1' }));
    });

    it('applies the cursor as a strict "after this (name, id)" filter, ANDed with any league/country filters', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findMany as jest.Mock).mockResolvedValueOnce([]);
      const cursor = encodeClubCursor({ name: 'Alpha FC', id: 'club-1' });

      const service = new ClubsService(prisma);
      await service.listClubs({ cursor, league: 'Sunday League', country: 'England' }, 'user-1');

      const callArgs = (prisma.clubPage.findMany as jest.Mock).mock.calls[0][0];
      expect(callArgs.where).toEqual({
        AND: [
          { disabledAt: null },
          { league: 'Sunday League' },
          { country: 'England' },
          { OR: [{ name: { gt: 'Alpha FC' } }, { name: 'Alpha FC', id: { gt: 'club-1' } }] },
        ],
      });
    });

    it('rejects a malformed cursor with a 400', async () => {
      const prisma = buildPrismaMock();
      const service = new ClubsService(prisma);

      await expect(service.listClubs({ cursor: 'not-valid-base64json' }, 'user-1')).rejects.toThrow();
    });

    // --- Decision Log #154: per-caller `joined` on GET /clubs ---

    it('attaches `joined` per club from the caller\'s membership rows on a mixed page', async () => {
      const prisma = buildPrismaMock();
      const rows = [
        buildClubRow({ id: 'club-a', name: 'Alpha FC' }),
        buildClubRow({ id: 'club-b', name: 'Beta FC' }),
        buildClubRow({ id: 'club-c', name: 'Gamma FC' }),
      ];
      (prisma.clubPage.findMany as jest.Mock)
        .mockResolvedValueOnce(rows)
        .mockResolvedValueOnce([{ id: 'club-a' }, { id: 'club-c' }]); // caller is a member of a and c

      const service = new ClubsService(prisma);
      const result = await service.listClubs({}, 'user-1');

      const byId = Object.fromEntries(result.items.map((c) => [c.id, c.joined]));
      expect(byId).toEqual({ 'club-a': true, 'club-b': false, 'club-c': true });
    });

    it('resolves `joined` for the whole page in exactly ONE membership query, keyed on the page\'s ids (no N+1)', async () => {
      const prisma = buildPrismaMock();
      const rows = [
        buildClubRow({ id: 'club-a', name: 'Alpha FC' }),
        buildClubRow({ id: 'club-b', name: 'Beta FC' }),
        buildClubRow({ id: 'club-c', name: 'Gamma FC' }),
      ];
      (prisma.clubPage.findMany as jest.Mock).mockResolvedValueOnce(rows).mockResolvedValueOnce([]);

      const service = new ClubsService(prisma);
      await service.listClubs({}, 'user-1');

      // Call 0 = the club page, call 1 = the single batched membership subset.
      expect(prisma.clubPage.findMany).toHaveBeenCalledTimes(2);
      expect((prisma.clubPage.findMany as jest.Mock).mock.calls[1][0]).toEqual({
        where: { id: { in: ['club-a', 'club-b', 'club-c'] }, members: { some: { id: 'user-1' } } },
        select: { id: true },
      });
    });

    it('issues NO membership query when the page has zero clubs', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findMany as jest.Mock).mockResolvedValueOnce([]);

      const service = new ClubsService(prisma);
      const result = await service.listClubs({}, 'user-1');

      expect(result.items).toEqual([]);
      expect(prisma.clubPage.findMany).toHaveBeenCalledTimes(1);
    });
  });

  describe('listJoinedClubs (CH-H59)', () => {
    it('asks only for clubs the caller is a member of, ordered by name then id, and marks each joined', async () => {
      const prisma = buildPrismaMock();
      const mine = buildClubRow({ id: 'club-z', name: 'Zed Town FC' });
      (prisma.clubPage.findMany as jest.Mock).mockResolvedValue([{ ...mine, disabledAt: null }]);

      const result = await new ClubsService(prisma).listJoinedClubs('user-1');

      expect(result).toEqual({ items: [{ ...mine, joined: true, disabled: false }] });
      const args = (prisma.clubPage.findMany as jest.Mock).mock.calls[0][0];
      // Only the caller's own membership row decides what comes back: not someone else's, not a club they left.
      expect(args.where).toEqual({ members: { some: { id: 'user-1' } } });
      expect(args.orderBy).toEqual([{ name: 'asc' }, { id: 'asc' }]);
      expect(prisma.clubPage.findMany as jest.Mock).toHaveBeenCalledTimes(1);
    });

    it('includes a club staff have disabled, flagged disabled: true, and never sends the date', async () => {
      const prisma = buildPrismaMock();
      const off = buildClubRow({ id: 'club-d', name: 'Dormant FC' });
      (prisma.clubPage.findMany as jest.Mock).mockResolvedValue([
        { ...off, disabledAt: new Date('2026-12-01T00:00:00Z') },
      ]);

      const result = await new ClubsService(prisma).listJoinedClubs('user-1');

      expect(result.items).toEqual([{ ...off, joined: true, disabled: true }]);
      expect(result.items[0]).not.toHaveProperty('disabledAt');
      expect(JSON.stringify(result)).not.toContain('2026-12-01');
      // No disabledAt filter: members keep a disabled club (CH-H57).
      expect((prisma.clubPage.findMany as jest.Mock).mock.calls[0][0].where).not.toHaveProperty('disabledAt');
    });

    it('returns an empty list when the caller has joined nothing', async () => {
      const prisma = buildPrismaMock();
      await expect(new ClubsService(prisma).listJoinedClubs('user-1')).resolves.toEqual({ items: [] });
    });

    it('caps the result at 200 clubs', async () => {
      const prisma = buildPrismaMock();
      await new ClubsService(prisma).listJoinedClubs('user-1');
      expect((prisma.clubPage.findMany as jest.Mock).mock.calls[0][0].take).toBe(200);
    });
  });

  describe('getClubById', () => {
    it('returns the club (lean select shape) with joined: false when the caller is not a member', async () => {
      const prisma = buildPrismaMock();
      const row = buildClubRow();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue(row);
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue(null);

      const service = new ClubsService(prisma);
      const result = await service.getClubById('club-1', 'user-1');

      expect(result).toEqual({ ...row, joined: false, disabled: false });
    });

    it('returns joined: true when a membership row exists for the caller', async () => {
      const prisma = buildPrismaMock();
      const row = buildClubRow();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue(row);
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' });

      const service = new ClubsService(prisma);
      const result = await service.getClubById('club-1', 'user-1');

      expect(result.joined).toBe(true);
      expect((prisma.clubPage.findFirst as jest.Mock).mock.calls[0][0]).toEqual({
        where: { id: 'club-1', members: { some: { id: 'user-1' } } },
        select: { id: true },
      });
    });

    it('CH-H57: a DISABLED club is still returned by id (for its members and any direct link): the lookup has no disabledAt filter', async () => {
      const prisma = buildPrismaMock();
      const row = buildClubRow();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue(row);
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' });
      const result = await new ClubsService(prisma).getClubById('club-1', 'user-1');
      expect(result).toEqual({ ...row, joined: true, disabled: false });
      expect((prisma.clubPage.findUnique as jest.Mock).mock.calls[0][0]).toEqual({ where: { id: 'club-1' }, select: expect.any(Object) });
    });

    it('CH-H58: a disabled club carries disabled: true and never the date itself (member and non-member alike)', async () => {
      for (const membership of [null, { id: 'club-1' }]) {
        const prisma = buildPrismaMock();
        const row = buildClubRow();
        (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ ...row, disabledAt: new Date('2026-12-01T00:00:00Z') });
        (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue(membership);
        const result = await new ClubsService(prisma).getClubById('club-1', 'user-1');
        expect(result).toEqual({ ...row, joined: membership !== null, disabled: true });
        expect(result).not.toHaveProperty('disabledAt');
        expect(JSON.stringify(result)).not.toContain('2026-12-01');
      }
    });

    it('throws NotFoundException for a non-existent id, before any membership lookup', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue(null);

      const service = new ClubsService(prisma);
      await expect(service.getClubById('missing', 'user-1')).rejects.toThrow(NotFoundException);
      expect(prisma.clubPage.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('getClubMembers', () => {
    const memberRow = (id: string, displayName: string) => ({ id, username: null, displayName });
    // What the API returns for a row: publicName only, no raw displayName.
    // B-027: fixtures here carry no username, so every member shows as the placeholder
    // (the `name` argument is the fixture's displayName, which must NOT surface).
    const memberView = (id: string, _name: string) => ({ id, publicName: 'Soccernity member', picture: null });

    it('carries the approved picture the caller may see as { url } (one batched read), and null otherwise (Decision Log #934)', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined
      const findMany = (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany;
      const pic = (id: string, over: Record<string, unknown> = {}) => ({
        id,
        accountStatus: 'active',
        isMinor: false,
        isProfilePublic: true,
        guardian: null,
        avatarUrl: `https://media.example/profile-media/${id}/a.jpg`,
        avatarKey: `profile-media/${id}/a.jpg`,
        avatarStatus: 'approved',
        followedBy: [],
        blockedBy: [],
        blocksMade: [],
        ...over,
      });
      findMany
        .mockResolvedValueOnce([memberRow('u-1', 'A'), memberRow('u-2', 'B'), memberRow('u-3', 'C')])
        .mockResolvedValueOnce([pic('u-1'), pic('u-2', { isProfilePublic: false }), pic('u-3', { avatarStatus: 'rejected', avatarKey: 'private-profile/u-3/a.jpg' })]);

      const result = await new ClubsService(prisma).getClubMembers('club-1', 'caller-1', {});

      // u-2 has a private profile: its approved picture still shows (Decision Log #935); u-3's rejected one does not
      expect(result.items.map((m) => m.picture)).toEqual([
        { url: 'https://media.example/profile-media/u-1/a.jpg' },
        { url: 'https://media.example/profile-media/u-2/a.jpg' },
        null,
      ]);
      // the roster select stays as narrow as before; the pictures come from ONE more batched read
      expect(findMany).toHaveBeenCalledTimes(2);
      expect(findMany.mock.calls[1][0].where).toEqual({ id: { in: ['u-1', 'u-2', 'u-3'] } });
    });

    it('throws NotFoundException for a non-existent club, before querying users', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue(null);

      const service = new ClubsService(prisma);
      await expect(service.getClubMembers('missing', 'caller-1', {})).rejects.toThrow(NotFoundException);
      expect((prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany).not.toHaveBeenCalled();
    });

    it('queries ClubPage.members for this club, excludes restricted-pending minors and non-active accounts, and orders by username asc (no-username last), id asc (B-034)', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined
      (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mockResolvedValueOnce([
        memberRow('u-1', 'Ada Lovelace'),
      ]);

      const service = new ClubsService(prisma);
      const result = await service.getClubMembers('club-1', 'caller-1', {});

      const callArgs = (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mock.calls[0][0];
      // Decision Log #221: deactivated / pending_deletion members are
      // filtered out too (accountStatus: 'active'), alongside the
      // restricted-pending-minor OR clause.
      expect(callArgs.where.AND).toEqual([
        { clubMemberships: { some: { id: 'club-1' } } },
        visibleAuthorWhere(),
        // B-039: blocked in either direction with the caller -> hidden from the roster.
        { blockedBy: { none: { blockerId: 'caller-1' } }, blocksMade: { none: { blockedId: 'caller-1' } } },
      ]);
      expect(callArgs.orderBy).toEqual(USER_NAME_ORDER_BY);
      expect(JSON.stringify(callArgs.orderBy)).not.toContain('displayName');
      // isMinor is read only to apply the daily under-18 count; it is never returned (see the next test).
      expect(callArgs.select).toEqual({ id: true, username: true, displayName: true, isMinor: true });
      expect(result).toEqual({
        items: [{ ...memberView('u-1', 'Ada Lovelace'), isFollowing: false, followRequested: false }],
        nextCursor: null,
      });
    });

    it('never selects email / passwordHash, and never returns isMinor, on a roster entry', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined

      const service = new ClubsService(prisma);
      (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mockResolvedValueOnce([
        { id: 'u-1', username: 'ada_9', displayName: 'Ada Lovelace', isMinor: false },
      ]);
      const result = await service.getClubMembers('club-1', 'caller-1', {});

      const select = (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mock.calls[0][0].select;
      expect(select).not.toHaveProperty('email');
      expect(select).not.toHaveProperty('passwordHash');
      expect(result.items[0]).not.toHaveProperty('isMinor');
    });

    it('builds the nextCursor from the PUBLIC identifier (username, id) and never carries the real displayName (B-034)', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined
      (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mockResolvedValueOnce([
        { id: 'u-1', username: 'ada_9', displayName: 'Ada Lovelace' },
        memberRow('u-2', 'Bo Real Name'), // lookahead
      ]);

      const service = new ClubsService(prisma);
      const result = await service.getClubMembers('club-1', 'caller-1', { limit: 1 });

      expect(result.nextCursor).toBe(encodeUserNameCursor({ username: 'ada_9', id: 'u-1' }));
      const decoded = Buffer.from(result.nextCursor as string, 'base64url').toString('utf8');
      expect(decoded).not.toContain('Ada');
      expect(decoded).not.toContain('Lovelace');
    });

    it('a username-less last row yields a cursor with username null, still never the real name', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined
      (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mockResolvedValueOnce([
        memberRow('u-1', 'Ada Real Name'),
        memberRow('u-2', 'Bo'), // lookahead
      ]);
      const result = await new ClubsService(prisma).getClubMembers('club-1', 'caller-1', { limit: 1 });
      expect(result.nextCursor).toBe(encodeUserNameCursor({ username: null, id: 'u-1' }));
      expect(Buffer.from(result.nextCursor as string, 'base64url').toString('utf8')).not.toContain('Ada');
    });

    it('applies a username cursor as a strict "after this (username, id)" filter that also admits the no-username group', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined
      const cursor = encodeUserNameCursor({ username: 'ada_9', id: 'u-1' });

      await new ClubsService(prisma).getClubMembers('club-1', 'caller-1', { cursor });

      const where = (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mock.calls[0][0].where;
      expect(where.AND[2]).toEqual({
        OR: [{ username: { gt: 'ada_9' } }, { username: 'ada_9', id: { gt: 'u-1' } }, { username: null }],
      });
    });

    it('rejects a legacy displayName-keyed cursor with a 400 (cursors from before B-034 no longer decode)', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined
      const legacy = encodeClubCursor({ name: 'Ada', id: 'u-1' });
      await expect(new ClubsService(prisma).getClubMembers('club-1', 'caller-1', { cursor: legacy })).rejects.toThrow(
        'Invalid pagination cursor',
      );
    });

    it('rejects a malformed cursor with a 400', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined

      const service = new ClubsService(prisma);
      await expect(service.getClubMembers('club-1', 'caller-1', { cursor: 'not-valid' })).rejects.toThrow();
    });

    it('marks a member the caller follows isFollowing: true and others false, via one batched follow lookup', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined
      (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mockResolvedValueOnce([
        memberRow('u-1', 'Ada'),
        memberRow('u-2', 'Bo'),
      ]);
      const follow = (prisma as unknown as { follow: { findMany: jest.Mock } }).follow;
      follow.findMany.mockResolvedValue([{ followeeId: 'u-1' }]);

      const service = new ClubsService(prisma);
      const result = await service.getClubMembers('club-1', 'caller-1', {});

      expect(result.items).toEqual([
        { ...memberView('u-1', 'Ada'), isFollowing: true, followRequested: false },
        { ...memberView('u-2', 'Bo'), isFollowing: false, followRequested: false },
      ]);
      expect(follow.findMany).toHaveBeenCalledTimes(1);
      expect(follow.findMany).toHaveBeenCalledWith({
        where: { followerId: 'caller-1', followeeId: { in: ['u-1', 'u-2'] } },
        select: { followeeId: true },
      });
    });

    it('never looks up a follow row for the caller own roster entry, reporting it isFollowing: false', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined
      (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mockResolvedValueOnce([
        memberRow('caller-1', 'Me'),
      ]);
      const follow = (prisma as unknown as { follow: { findMany: jest.Mock } }).follow;

      const service = new ClubsService(prisma);
      const result = await service.getClubMembers('club-1', 'caller-1', {});

      expect(follow.findMany).not.toHaveBeenCalled();
      expect(result.items).toEqual([{ ...memberView('caller-1', 'Me'), isFollowing: false, followRequested: false }]);
    });

    it('marks followRequested: true for a member with a waiting request, via one batched lookup, never a status or date', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined
      (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mockResolvedValueOnce([
        memberRow('u-1', 'Ada'),
        memberRow('u-2', 'Bo'),
        memberRow('u-3', 'Cy'),
        memberRow('caller-1', 'Me'),
      ]);
      const followRequest = (prisma as unknown as { followRequest: { findMany: jest.Mock } }).followRequest;
      // u-1 waiting; u-2 declined 5 days ago (looks the same); u-3 declined 40 days ago (no longer counts).
      followRequest.findMany.mockResolvedValue([
        { targetId: 'u-1', status: 'pending', decidedAt: null },
        { targetId: 'u-2', status: 'declined', decidedAt: new Date(Date.now() - 5 * 86_400_000) },
        { targetId: 'u-3', status: 'declined', decidedAt: new Date(Date.now() - 40 * 86_400_000) },
      ]);

      const result = await new ClubsService(prisma).getClubMembers('club-1', 'caller-1', {});

      expect(result.items.map((i) => [i.id, i.isFollowing, i.followRequested])).toEqual([
        ['u-1', false, true],
        ['u-2', false, true],
        ['u-3', false, false],
        ['caller-1', false, false],
      ]);
      expect(JSON.stringify(result)).not.toMatch(/declined|decidedAt|pending/);
      expect(followRequest.findMany).toHaveBeenCalledTimes(1);
      expect(followRequest.findMany.mock.calls[0][0].where.targetId).toEqual({ in: ['u-1', 'u-2', 'u-3'] });
    });

    it('followRequested is false for a member the caller already follows, even with a stale request row', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined
      (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mockResolvedValueOnce([
        memberRow('u-1', 'Ada'),
      ]);
      (prisma as unknown as { follow: { findMany: jest.Mock } }).follow.findMany.mockResolvedValue([
        { followeeId: 'u-1' },
      ]);
      (prisma as unknown as { followRequest: { findMany: jest.Mock } }).followRequest.findMany.mockResolvedValue([
        { targetId: 'u-1', status: 'pending', decidedAt: null },
      ]);

      const result = await new ClubsService(prisma).getClubMembers('club-1', 'caller-1', {});

      expect(result.items[0]).toMatchObject({ isFollowing: true, followRequested: false });
    });

    it('issues no request lookup for the caller own row alone or an empty page', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined
      (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mockResolvedValueOnce([
        memberRow('caller-1', 'Me'),
      ]);
      const followRequest = (prisma as unknown as { followRequest: { findMany: jest.Mock } }).followRequest;

      await new ClubsService(prisma).getClubMembers('club-1', 'caller-1', {});

      expect(followRequest.findMany).not.toHaveBeenCalled();
    });

    it('issues no follow query for an empty roster page and returns an empty page', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // the caller has joined
      const follow = (prisma as unknown as { follow: { findMany: jest.Mock } }).follow;

      const service = new ClubsService(prisma);
      const result = await service.getClubMembers('club-1', 'caller-1', {});

      expect(follow.findMany).not.toHaveBeenCalled();
      expect(result).toEqual({ items: [], nextCursor: null });
    });
  });

  describe('getClubMembers: members only', () => {
    it('a caller who has not joined gets 403 club_members_only, and no member is read', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue(null);
      const userFindMany = (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany;

      const err = await new ClubsService(prisma).getClubMembers('club-1', 'caller-1', {}).catch((e) => e);

      expect(err).toBeInstanceOf(ForbiddenException);
      expect(err.getResponse()).toEqual({ message: 'Join this club to see its members.', code: 'club_members_only' });
      expect(prisma.clubPage.findFirst).toHaveBeenCalledWith({
        where: { id: 'club-1', members: { some: { id: 'caller-1' } } },
        select: { id: true },
      });
      expect(userFindMany).not.toHaveBeenCalled();
      expect((prisma as unknown as { follow: { findMany: jest.Mock } }).follow.findMany).not.toHaveBeenCalled();
    });

    it('a missing club is still a 404, before the membership check', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(new ClubsService(prisma).getClubMembers('missing', 'caller-1', {})).rejects.toThrow(NotFoundException);
      expect(prisma.clubPage.findFirst).not.toHaveBeenCalled();
    });

    it('a member gets the list as before', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma as unknown as { user: { findMany: jest.Mock } }).user.findMany.mockResolvedValueOnce([
        { id: 'u-1', username: 'ada_9', displayName: 'Ada', isMinor: false },
      ]);
      const result = await new ClubsService(prisma).getClubMembers('club-1', 'caller-1', {});
      expect(result).toEqual({
        items: [{ id: 'u-1', publicName: 'ada_9', isFollowing: false, followRequested: false, picture: null }],
        nextCursor: null,
      });
    });
  });

  describe('getClubMembers: daily limit on different under-18 members shown to an adult', () => {
    const row = (id: string, isMinor: boolean) => ({ id, username: id, displayName: id, isMinor });

    function setup(opts: { rows: unknown[]; allowed?: readonly string[] | 'all'; viewer?: { isMinor?: boolean } | null; followed?: string[] }) {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' });
      const db = prisma as unknown as { user: { findMany: jest.Mock; findUnique: jest.Mock }; follow: { findMany: jest.Mock } };
      db.user.findMany.mockResolvedValueOnce(opts.rows);
      db.user.findUnique = jest.fn().mockResolvedValue(opts.viewer === null ? null : viewerReadRow(opts.viewer ?? {}));
      db.follow.findMany.mockImplementation(async (args: { where: { followeeId: { in: string[] } } }) =>
        (opts.followed ?? []).filter((id) => args.where.followeeId.in.includes(id)).map((followeeId) => ({ followeeId })),
      );
      const { gate, allowedAmong } = fakeMinorsSeenGate(opts.allowed);
      return { service: new ClubsService(prisma, gate), allowedAmong, db };
    }

    it('an adult at the ceiling still gets every adult and only the allowed under-18 members, with the same nextCursor', async () => {
      const rows = [row('a-1', false), row('m-1', true), row('a-2', false), row('m-2', true), row('lookahead', false)];
      const { service, allowedAmong } = setup({ rows, allowed: ['m-1'] });
      const result = await service.getClubMembers('club-1', 'caller-1', { limit: 4 });
      expect(result.items.map((i) => i.id)).toEqual(['a-1', 'm-1', 'a-2']);
      expect(result.nextCursor).not.toBeNull(); // built from the last row read (m-2), as before
      expect(allowedAmong).toHaveBeenCalledTimes(1);
      expect(allowedAmong.mock.calls[0][1]).toEqual(['m-1', 'm-2']);
    });

    it('an adult below the ceiling gets everyone', async () => {
      const { service } = setup({ rows: [row('a-1', false), row('m-1', true)], allowed: 'all' });
      const result = await service.getClubMembers('club-1', 'caller-1', {});
      expect(result.items.map((i) => i.id)).toEqual(['a-1', 'm-1']);
    });

    it('a child viewer gets everyone, and the gate is not asked', async () => {
      const { service, allowedAmong } = setup({ rows: [row('a-1', false), row('m-1', true)], allowed: [], viewer: { isMinor: true } });
      const result = await service.getClubMembers('club-1', 'caller-1', {});
      expect(result.items.map((i) => i.id)).toEqual(['a-1', 'm-1']);
      expect(allowedAmong).not.toHaveBeenCalled();
    });

    it('an under-18 member the viewer follows is shown and is not counted', async () => {
      const { service, allowedAmong } = setup({ rows: [row('m-1', true), row('m-2', true)], allowed: [], followed: ['m-1'] });
      const result = await service.getClubMembers('club-1', 'caller-1', {});
      expect(result.items.map((i) => i.id)).toEqual(['m-1']);
      expect(allowedAmong.mock.calls[0][1]).toEqual(['m-2']);
    });

    it('a page with no under-18 row never asks the gate and never reads the viewer', async () => {
      const { service, allowedAmong, db } = setup({ rows: [row('a-1', false), row('a-2', false)], allowed: [] });
      const result = await service.getClubMembers('club-1', 'caller-1', {});
      expect(result.items).toHaveLength(2);
      expect(allowedAmong).not.toHaveBeenCalled();
      expect(db.user.findUnique).not.toHaveBeenCalled();
    });

    it('a viewer who cannot be read is treated as an adult with a new account', async () => {
      const { service, allowedAmong } = setup({ rows: [row('m-1', true)], allowed: [], viewer: null });
      const result = await service.getClubMembers('club-1', 'caller-1', {});
      expect(result.items).toEqual([]);
      expect(allowedAmong.mock.calls[0][0]).toMatchObject({ id: 'caller-1', isMinor: false });
    });

    it('never returns isMinor on an item', async () => {
      const { service } = setup({ rows: [row('m-1', true)], allowed: 'all' });
      const result = await service.getClubMembers('club-1', 'caller-1', {});
      expect(result.items[0]).not.toHaveProperty('isMinor');
    });
  });

  describe('joinClub', () => {
    it('CH-H57: a disabled club cannot be joined: 404 like a missing club, nothing inserted, memberCount untouched', async () => {
      const prisma = buildPrismaMock();
      // The joinable lookup is `findFirst({ id, disabledAt: null })`: a disabled club matches nothing.
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue(null);
      await expect(new ClubsService(prisma).joinClub('user-1', 'club-1')).rejects.toThrow(NotFoundException);
      expect((prisma.clubPage.findFirst as jest.Mock).mock.calls[0][0]).toEqual({ where: { id: 'club-1', disabledAt: null }, select: { id: true } });
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
      expect(prisma.clubPage.updateMany).not.toHaveBeenCalled();
    });

    it('CH-Q5: a club disabled between the check and the write is refused inside the transaction (404)', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // enabled when checked
      (prisma.$executeRaw as jest.Mock).mockResolvedValue(1);
      (prisma.clubPage.updateMany as jest.Mock).mockResolvedValue({ count: 0 }); // disabled by the time of the write
      await expect(new ClubsService(prisma).joinClub('user-1', 'club-1')).rejects.toThrow(NotFoundException);
    });

    it('CH-H57: assertClubExists (feed, roster, leave, direct link) still sees a disabled club, so existing members keep it', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue({ id: 'club-1' });
      await expect(new ClubsService(prisma).assertClubExists('club-1')).resolves.toBeUndefined();
      expect(prisma.clubPage.findFirst).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when :id does not reference a real ClubPage, before ever touching the join table', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue(null);

      const service = new ClubsService(prisma);
      await expect(service.joinClub('user-1', 'missing')).rejects.toThrow(NotFoundException);
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('on a genuine new join (raw insert affects 1 row), increments memberCount exactly once', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // assertClubJoinable (enabled)
      (prisma.clubPage.findUnique as jest.Mock)
        .mockResolvedValueOnce({ memberCount: 1 }); // currentMemberCount, post-join
      (prisma.$executeRaw as jest.Mock).mockResolvedValue(1);
      (prisma.clubPage.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      const service = new ClubsService(prisma);
      const result = await service.joinClub('user-1', 'club-1');

      expect(prisma.clubPage.updateMany).toHaveBeenCalledWith({
        where: { id: 'club-1', disabledAt: null },
        data: { memberCount: { increment: 1 } },
      });
      expect(result).toEqual({ clubId: 'club-1', joined: true, memberCount: 1 });
    });

    it('idempotent: on a duplicate join (raw insert affects 0 rows), does NOT increment memberCount a second time', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // assertClubJoinable (enabled)
      (prisma.clubPage.findUnique as jest.Mock)
        .mockResolvedValueOnce({ memberCount: 1 }); // currentMemberCount, unchanged
      (prisma.$executeRaw as jest.Mock).mockResolvedValue(0); // ON CONFLICT DO NOTHING — already a member

      const service = new ClubsService(prisma);
      const result = await service.joinClub('user-1', 'club-1');

      expect(prisma.clubPage.updateMany).not.toHaveBeenCalled();
      expect(result).toEqual({ clubId: 'club-1', joined: true, memberCount: 1 });
    });

    it('two sequential joinClub calls for the same (userId, clubId) leave memberCount exactly 1 higher than baseline, never 2', async () => {
      const prisma = buildPrismaMock();
      let memberCount = 0;
      (prisma.clubPage.findFirst as jest.Mock).mockResolvedValue({ id: 'club-1' }); // assertClubJoinable (enabled)
      (prisma.clubPage.findUnique as jest.Mock).mockImplementation(async (args: { select?: Record<string, boolean> }) => {
        if (args.select?.memberCount) return { memberCount };
        return { id: 'club-1' };
      });
      (prisma.clubPage.updateMany as jest.Mock).mockImplementation(async () => {
        memberCount += 1;
        return { count: 1 };
      });

      const service = new ClubsService(prisma);

      (prisma.$executeRaw as jest.Mock).mockResolvedValueOnce(1); // first join: genuine insert
      const first = await service.joinClub('user-1', 'club-1');
      expect(first.memberCount).toBe(1);

      (prisma.$executeRaw as jest.Mock).mockResolvedValueOnce(0); // second join: duplicate, ON CONFLICT DO NOTHING
      const second = await service.joinClub('user-1', 'club-1');
      expect(second.memberCount).toBe(1);

      expect(prisma.clubPage.updateMany).toHaveBeenCalledTimes(1);
    });
  });

  describe('leaveClub', () => {
    it('throws NotFoundException when :id does not reference a real ClubPage, before ever touching the join table', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma as unknown as { clubPage: { updateMany: jest.Mock } }).clubPage.updateMany = jest.fn();

      const service = new ClubsService(prisma);
      await expect(service.leaveClub('user-1', 'missing')).rejects.toThrow(NotFoundException);
      expect(prisma.$executeRaw).not.toHaveBeenCalled();
    });

    it('on a genuine leave, clears the leaver\'s representedClubId only when it points at this club', async () => {
      const prisma = buildPrismaMock();
      (prisma as unknown as { clubPage: { updateMany: jest.Mock } }).clubPage.updateMany = jest.fn().mockResolvedValue({ count: 1 });
      (prisma.clubPage.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'club-1' })
        .mockResolvedValueOnce({ memberCount: 0 });
      (prisma.$executeRaw as jest.Mock).mockResolvedValue(1);

      const service = new ClubsService(prisma);
      await service.leaveClub('user-1', 'club-1');

      expect((prisma as unknown as { user: { updateMany: jest.Mock } }).user.updateMany).toHaveBeenCalledWith({
        where: { id: 'user-1', representedClubId: 'club-1' },
        data: { representedClubId: null },
      });
    });

    it('a no-op leave (not a member) does not touch the leaver\'s representedClubId', async () => {
      const prisma = buildPrismaMock();
      (prisma.clubPage.findUnique as jest.Mock).mockResolvedValueOnce({ id: 'club-1' }).mockResolvedValueOnce({ memberCount: 3 });
      (prisma.$executeRaw as jest.Mock).mockResolvedValue(0);

      const service = new ClubsService(prisma);
      await service.leaveClub('user-1', 'club-1');

      expect((prisma as unknown as { user: { updateMany: jest.Mock } }).user.updateMany).not.toHaveBeenCalled();
    });

    it('on a genuine leave (raw delete affects 1 row), decrements memberCount exactly once', async () => {
      const prisma = buildPrismaMock();
      (prisma as unknown as { clubPage: { updateMany: jest.Mock } }).clubPage.updateMany = jest.fn().mockResolvedValue({ count: 1 });
      (prisma.clubPage.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'club-1' }) // assertClubExists
        .mockResolvedValueOnce({ memberCount: 0 }); // currentMemberCount, post-leave
      (prisma.$executeRaw as jest.Mock).mockResolvedValue(1);

      const service = new ClubsService(prisma);
      const result = await service.leaveClub('user-1', 'club-1');

      expect((prisma as unknown as { clubPage: { updateMany: jest.Mock } }).clubPage.updateMany).toHaveBeenCalledWith({
        where: { id: 'club-1', memberCount: { gt: 0 } },
        data: { memberCount: { decrement: 1 } },
      });
      expect(result).toEqual({ clubId: 'club-1', joined: false, memberCount: 0 });
    });

    it('idempotent: leaving a club you are not a member of (raw delete affects 0 rows) does NOT decrement memberCount, and is not a 404', async () => {
      const prisma = buildPrismaMock();
      const updateMany = jest.fn();
      (prisma as unknown as { clubPage: { updateMany: jest.Mock } }).clubPage.updateMany = updateMany;
      (prisma.clubPage.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 'club-1' }) // assertClubExists
        .mockResolvedValueOnce({ memberCount: 0 }); // currentMemberCount, unchanged
      (prisma.$executeRaw as jest.Mock).mockResolvedValue(0); // DELETE affected nothing — never a member

      const service = new ClubsService(prisma);
      const result = await service.leaveClub('user-1', 'club-1');

      expect(updateMany).not.toHaveBeenCalled();
      expect(result).toEqual({ clubId: 'club-1', joined: false, memberCount: 0 });
    });

    it('never lets memberCount go negative, even if leaveClub is called repeatedly on a club already at 0', async () => {
      const prisma = buildPrismaMock();
      let memberCount = 0;
      // Simulates the `memberCount: { gt: 0 }` guard actually enforced by
      // Postgres's real WHERE clause: updateMany is a no-op once
      // memberCount is already 0, exactly mirroring FeedService.unlikePost's
      // own likeCount floor-guard test precedent.
      const updateMany = jest.fn().mockImplementation(async () => {
        if (memberCount > 0) {
          memberCount -= 1;
          return { count: 1 };
        }
        return { count: 0 };
      });
      (prisma as unknown as { clubPage: { updateMany: jest.Mock } }).clubPage.updateMany = updateMany;
      (prisma.clubPage.findUnique as jest.Mock).mockImplementation(
        async (args: { select?: Record<string, boolean> }) => {
          if (args.select?.memberCount) return { memberCount };
          return { id: 'club-1' };
        },
      );
      // A stale membership row exists (raw DELETE affects 1 row) even
      // though memberCount is already 0 — the exact hypothetical drift
      // scenario the updateMany floor-guard exists to protect against.
      (prisma.$executeRaw as jest.Mock).mockResolvedValue(1);

      const service = new ClubsService(prisma);
      const first = await service.leaveClub('user-1', 'club-1');
      expect(first.memberCount).toBe(0);

      const second = await service.leaveClub('user-1', 'club-1');
      expect(second.memberCount).toBe(0);

      expect(memberCount).toBeGreaterThanOrEqual(0);
    });
  });
});
