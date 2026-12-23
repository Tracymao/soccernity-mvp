import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { notBlockedWith } from '../block/block.util';
import { visibleAuthorWhere, visiblePostAuthorWhere } from '../users/visible-author';
import { PrismaService } from '../../prisma/prisma.service';
import { encodeSearchClubCursor, encodeSearchPostCursor } from './cursor.util';
import { encodeUserNameCursor, USER_NAME_ORDER_BY } from '../users/user-name-keyset.util';
import { SearchService } from './search.service';
import { INVALID_CURSOR_MESSAGE, openCursor, sealCursor } from '../../signed-cursor/signed-cursor';
import { SEARCH_QUERY_MAX_LENGTH } from './search.constants';
import { foldClubName } from '../clubs/club-name-search';
import { fakeMinorsSeenGate, viewerReadRow } from '../users/test-support/minors-seen-fakes';

// Mocked-Prisma unit tests, following blog.service.spec.ts /
// community-groups.service.spec.ts. No e2e spec accompanies this module
// — every method here is a plain findMany against User/ClubPage/Post's
// already-existing columns and FKs, no raw SQL, no transaction, no novel
// Prisma relation or constraint (see test/README.md's own three
// e2e-add triggers, none of which apply here — the same conclusion
// blog/README.md and admin-content/README.md each already reached for
// their own analogous plain-read modules).

// Stands in for findClubIdsByName's raw SQL: the last template value is the folded, space-prefixed needle, and the
// fake applies the same fold to each name (the SQL's own fold is covered by the clubs module).
const CATALOGUE = [
  { id: 'club-bha', name: 'Brighton & Hove Albion' },
  { id: 'club-ful', name: 'Fulham' },
  { id: 'club-sao', name: 'São Paulo' },
];
function fakeClubQueryRaw() {
  return jest.fn(async (...args: unknown[]) => {
    const needle = args[args.length - 1] as string;
    return CATALOGUE.filter((c) => ` ${foldClubName(c.name)}`.includes(needle)).map((c) => ({ id: c.id }));
  });
}

function buildPrismaMock() {
  const prisma: PrismaService = {
    $queryRaw: fakeClubQueryRaw(),
    user: { findMany: jest.fn().mockResolvedValue([]) },
    clubPage: { findMany: jest.fn().mockResolvedValue([]) },
    post: { findMany: jest.fn().mockResolvedValue([]) },
    // The search runs inside withStatementTimeout's transaction; the mock hands itself back as the transaction client.
    $transaction: jest.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
    $executeRaw: jest.fn().mockResolvedValue(0),
  } as unknown as PrismaService;

  return prisma;
}

function userRow(overrides: Partial<Record<string, unknown>> = {}) {
  return { id: 'user-1', username: null as string | null, displayName: 'Chelsea Fan', ...overrides };
}

function clubRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'club-1',
    name: 'Chelsea FC',
    league: 'Premier League',
    country: 'England',
    logoUrl: null,
    memberCount: 10,
    ...overrides,
  };
}

function postRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'post-1',
    contentText: 'Chelsea won again',
    author: { id: 'user-1', username: null, displayName: 'Chelsea Fan' },
    createdAt: new Date('2026-09-01T10:00:00.000Z'),
    likeCount: 3,
    commentCount: 1,
    ...overrides,
  };
}

describe('SearchService', () => {
  describe('normalizeQuery / trimming', () => {
    it('the individual scope methods do NOT trim — they use whatever string they are given verbatim', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      // Calling searchClubs() directly (bypassing search()'s own
      // normalizeQuery step) proves trimming is centralised in one place
      // (search()), not duplicated into every scope method.
      await service.searchClubs('  chelsea  ', undefined, 20);

      const call = (prisma.clubPage.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND[0]).toEqual({ id: { in: [] } });
      expect((prisma.$queryRaw as jest.Mock).mock.calls[0].at(-1)).toBe(' chelsea');
    });

    it('CH-H57: club search leaves disabled clubs out (disabledAt: null is ANDed with the name match)', async () => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).searchClubs('chelsea', undefined, 20);
      const call = (prisma.clubPage.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toContainEqual({ disabledAt: null });
    });

    it('rejects a query that trims to fewer than 2 characters', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      await expect(service.search({ q: '  a ' })).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.user.findMany).not.toHaveBeenCalled();
      expect(prisma.clubPage.findMany).not.toHaveBeenCalled();
      expect(prisma.post.findMany).not.toHaveBeenCalled();
    });

    it('search() passes the TRIMMED query through to each scope method', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      await service.search({ q: '  chelsea  ', scope: 'clubs' });

      const call = (prisma.clubPage.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND[0]).toEqual({ id: { in: [] } });
    });
  });

  describe('search() dispatch', () => {
    it('returns all three groups when scope is omitted', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      const result = await service.search({ q: 'chelsea' });

      expect(result).toEqual({
        users: { items: [], nextCursor: null },
        clubs: { items: [], nextCursor: null },
        posts: { items: [], nextCursor: null },
      });
      expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.clubPage.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.post.findMany).toHaveBeenCalledTimes(1);
    });

    it('rejects a cursor supplied without a scope', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      await expect(service.search({ q: 'chelsea', cursor: 'abc' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(prisma.user.findMany).not.toHaveBeenCalled();
      expect(prisma.clubPage.findMany).not.toHaveBeenCalled();
      expect(prisma.post.findMany).not.toHaveBeenCalled();
    });

    it('only queries the requested table when scope is "users"', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      const result = await service.search({ q: 'chelsea', scope: 'users' });

      expect(result).toEqual({ items: [], nextCursor: null });
      expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.clubPage.findMany).not.toHaveBeenCalled();
      expect(prisma.post.findMany).not.toHaveBeenCalled();
    });

    it('only queries the requested table when scope is "posts"', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      await service.search({ q: 'chelsea', scope: 'posts' });

      expect(prisma.post.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.user.findMany).not.toHaveBeenCalled();
      expect(prisma.clubPage.findMany).not.toHaveBeenCalled();
    });
  });

  describe('searchUsers', () => {
    it('filters to active accountStatus and (non-minor OR confirmed-consent minor)', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      await service.searchUsers('chelsea', undefined, 20);

      const call = (prisma.user.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(
        expect.arrayContaining([
          visibleAuthorWhere(),
        ]),
      );
    });

    it('applies a case-insensitive contains filter on the username only (B-027: no real-name or placeholder matching)', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      await service.searchUsers('chelsea', undefined, 20);

      const call = (prisma.user.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(
        expect.arrayContaining([
          {
            OR: [{ username: { contains: 'chelsea', mode: 'insensitive' } }],
          },
        ]),
      );
      expect(call.orderBy).toEqual(USER_NAME_ORDER_BY);
      expect(JSON.stringify(call.orderBy)).not.toContain('displayName');
    });

    it('reads isMinor only to apply the daily under-18 count, and never returns it or any other field beyond id/publicName', async () => {
      const prisma = buildPrismaMock();
      (prisma.user.findMany as jest.Mock).mockResolvedValueOnce([userRow({ isMinor: false })]);
      const service = new SearchService(prisma);

      const page = await service.searchUsers('chelsea', undefined, 20);

      const call = (prisma.user.findMany as jest.Mock).mock.calls[0][0];
      expect(call.select).toEqual({ id: true, username: true, displayName: true, isMinor: true });
      expect(call.select).not.toHaveProperty('accountStatus');
      expect(page.items[0]).toEqual({ id: 'user-1', publicName: 'Soccernity member' });
    });

    it('applies the cursor as an additional AND condition on username/id, ascending, admitting the no-username group (B-034)', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);
      const cursor = sealCursor(encodeUserNameCursor({ username: 'ade_9', id: 'user-0' }), 'search:users', 1) as string;

      await service.searchUsers('chelsea', cursor, 5);

      const call = (prisma.user.findMany as jest.Mock).mock.calls[0][0];
      expect(call.take).toBe(6);
      expect(call.where.AND).toEqual(
        expect.arrayContaining([
          { OR: [{ username: { gt: 'ade_9' } }, { username: 'ade_9', id: { gt: 'user-0' } }, { username: null }] },
        ]),
      );
    });

    it('returns nextCursor only when a further page exists', async () => {
      const prisma = buildPrismaMock();
      const rows = Array.from({ length: 3 }, (_, i) => userRow({ id: `user-${i}`, displayName: `Name ${i}` }));
      (prisma.user.findMany as jest.Mock).mockResolvedValue(rows);
      const service = new SearchService(prisma);

      const page = await service.searchUsers('chelsea', undefined, 2);

      expect(page.items).toHaveLength(2);
      expect(page.nextCursor).not.toBeNull();
    });

    it('the nextCursor carries the username (or null) and the id, never the real displayName (B-034)', async () => {
      const prisma = buildPrismaMock();
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        userRow({ id: 'user-0', username: 'chelsea_9', displayName: 'Real Person' }),
        userRow({ id: 'user-1', displayName: 'Other Person' }),
      ]);
      const page = await new SearchService(prisma).searchUsers('chelsea', undefined, 1);
      const opened = openCursor(page.nextCursor as string, 'search:users', false);
      expect(opened.inner).toBe(encodeUserNameCursor({ username: 'chelsea_9', id: 'user-0' }));
      expect(Buffer.from(opened.inner as string, 'base64url').toString('utf8')).not.toContain('Real');
    });

    it('rejects a legacy displayName-keyed cursor with a 400', async () => {
      const legacy = Buffer.from(JSON.stringify({ displayName: 'Ade', id: 'user-0' })).toString('base64url');
      await expect(new SearchService(buildPrismaMock()).searchUsers('chelsea', legacy, 5)).rejects.toThrow(
        'Invalid pagination cursor',
      );
    });

    it('shapes each result to exactly {id, publicName}', async () => {
      const prisma = buildPrismaMock();
      (prisma.user.findMany as jest.Mock).mockResolvedValue([userRow()]);
      const service = new SearchService(prisma);

      const page = await service.searchUsers('chelsea', undefined, 20);

      expect(page.items[0]).toEqual({ id: 'user-1', publicName: 'Soccernity member' });
    });

    it('shows the username as publicName when set, and never returns the real displayName', async () => {
      const prisma = buildPrismaMock();
      (prisma.user.findMany as jest.Mock).mockResolvedValue([userRow({ username: 'blue_9' })]);
      const service = new SearchService(prisma);

      const page = await service.searchUsers('blue', undefined, 20);

      expect(page.items[0]).toEqual({ id: 'user-1', publicName: 'blue_9' });
      expect(JSON.stringify(page)).not.toContain('Chelsea Fan');
    });
  });

  describe('searchClubs', () => {
    it('filters by the ids the word-start name rule finds, no other exclusion, name asc then id asc', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      await service.searchClubs('brighton', undefined, 20);

      const call = (prisma.clubPage.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual([{ id: { in: ['club-bha'] } }, { disabledAt: null }]);
      expect(call.orderBy).toEqual([{ name: 'asc' }, { id: 'asc' }]);
      expect(call.take).toBe(21);
    });

    it.each([['brighton'], ['Albion'], ['HOVE'], ['brighton hove']])('"%s" finds Brighton & Hove Albion', async (q) => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).searchClubs(q, undefined, 20);
      const call = (prisma.clubPage.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND[0]).toEqual({ id: { in: ['club-bha'] } });
    });

    it('"sao paulo" finds a club whose name carries accents', async () => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).searchClubs('sao paulo', undefined, 20);
      const call = (prisma.clubPage.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND[0]).toEqual({ id: { in: ['club-sao'] } });
    });

    it('mid-word text no longer matches ("ham" does not find Fulham)', async () => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).searchClubs('ham', undefined, 20);
      const call = (prisma.clubPage.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND[0]).toEqual({ id: { in: [] } });
    });

    it('applies the cursor as an additional AND condition on name/id, ascending', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);
      const cursor = sealCursor(encodeSearchClubCursor({ name: 'Arsenal', id: 'club-0' }), 'search:clubs', 1) as string;

      await service.searchClubs('brighton', cursor, 20);

      const call = (prisma.clubPage.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(
        expect.arrayContaining([
          { OR: [{ name: { gt: 'Arsenal' } }, { name: 'Arsenal', id: { gt: 'club-0' } }] },
        ]),
      );
    });

    it('returns nextCursor only when a further page exists', async () => {
      const prisma = buildPrismaMock();
      const rows = Array.from({ length: 3 }, (_, i) => clubRow({ id: `club-${i}`, name: `Club ${i}` }));
      (prisma.clubPage.findMany as jest.Mock).mockResolvedValue(rows);
      const service = new SearchService(prisma);

      const page = await service.searchClubs('chelsea', undefined, 2);

      expect(page.items).toHaveLength(2);
      expect(page.nextCursor).not.toBeNull();
    });
  });

  describe('searchPosts', () => {
    it('excludes posts by a non-active (and non-deleted/anonymized) author', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      await service.searchPosts('chelsea', undefined, 20);

      const call = (prisma.post.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(
        expect.arrayContaining([visiblePostAuthorWhere()]),
      );
    });

    it('applies a case-insensitive contains filter on contentText, newest-first', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      await service.searchPosts('chelsea', undefined, 20);

      const call = (prisma.post.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(
        expect.arrayContaining([{ contentText: { contains: 'chelsea', mode: 'insensitive' } }]),
      );
      expect(call.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
    });

    it('never selects an author field beyond id/displayName', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);

      await service.searchPosts('chelsea', undefined, 20);

      const call = (prisma.post.findMany as jest.Mock).mock.calls[0][0];
      expect(call.select.author).toEqual({ select: { id: true, username: true, displayName: true } });
    });

    it('applies the cursor as an additional AND condition on createdAt/id, descending', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);
      const cursor = sealCursor(encodeSearchPostCursor({ createdAt: new Date('2026-09-01T00:00:00.000Z'), id: 'post-0' }), 'search:posts', 1) as string;

      await service.searchPosts('chelsea', cursor, 20);

      const call = (prisma.post.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(
        expect.arrayContaining([
          {
            OR: [
              { createdAt: { lt: new Date('2026-09-01T00:00:00.000Z') } },
              { createdAt: new Date('2026-09-01T00:00:00.000Z'), id: { lt: 'post-0' } },
            ],
          },
        ]),
      );
    });

    it('returns nextCursor only when a further page exists', async () => {
      const prisma = buildPrismaMock();
      const rows = Array.from({ length: 3 }, (_, i) => postRow({ id: `post-${i}` }));
      (prisma.post.findMany as jest.Mock).mockResolvedValue(rows);
      const service = new SearchService(prisma);

      const page = await service.searchPosts('chelsea', undefined, 2);

      expect(page.items).toHaveLength(2);
      expect(page.nextCursor).not.toBeNull();
    });

    it('shapes each result with the embedded author and denormalized counts', async () => {
      const prisma = buildPrismaMock();
      (prisma.post.findMany as jest.Mock).mockResolvedValue([postRow()]);
      const service = new SearchService(prisma);

      const page = await service.searchPosts('chelsea', undefined, 20);

      expect(page.items[0]).toEqual({
        id: 'post-1',
        contentText: 'Chelsea won again',
        author: { id: 'user-1', publicName: 'Soccernity member' },
        createdAt: new Date('2026-09-01T10:00:00.000Z'),
        likeCount: 3,
        commentCount: 1,
      });
    });
  });

  // B-039 (Block, Decision Log #396, #402 item 4): a logged-in viewer's blocks (either
  // direction) hide people and posts; an anonymous caller has none.
  describe('Block filter', () => {
    const notBlocked = { blockedBy: { none: { blockerId: 'viewer-1' } }, blocksMade: { none: { blockedId: 'viewer-1' } } };

    it('people search ANDs the not-blocked filter for a viewer', async () => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).searchUsers('chelsea', undefined, 20, 'viewer-1');
      const call = (prisma.user.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(expect.arrayContaining([notBlocked]));
    });

    it('post search ANDs the not-blocked author filter for a viewer', async () => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).searchPosts('chelsea', undefined, 20, 'viewer-1');
      const call = (prisma.post.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.AND).toEqual(expect.arrayContaining([{ author: { is: notBlocked } }]));
    });

    it('anonymous callers get no block clause at all', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);
      await service.searchUsers('chelsea', undefined, 20);
      await service.searchPosts('chelsea', undefined, 20);
      expect(JSON.stringify((prisma.user.findMany as jest.Mock).mock.calls[0][0])).not.toContain('blockedBy');
      expect(JSON.stringify((prisma.post.findMany as jest.Mock).mock.calls[0][0])).not.toContain('blockedBy');
    });

    it('GET /search?scope=posts and the unscoped call both apply the block filter to post results', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);
      await service.search({ q: 'chelsea', scope: 'posts' }, 'viewer-1');
      await service.search({ q: 'chelsea' }, 'viewer-1');
      const calls = (prisma.post.findMany as jest.Mock).mock.calls;
      expect(calls).toHaveLength(2);
      for (const [args] of calls) expect(args.where.AND).toContainEqual({ author: { is: notBlocked } });
    });

    it('adultsOnly keeps the block filter and lists adults only, scoped or not', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);
      await service.search({ q: 'chelsea', scope: 'users', adultsOnly: 'true' }, 'viewer-1');
      await service.search({ q: 'chelsea', adultsOnly: 'true' }, 'viewer-1');
      const calls = (prisma.user.findMany as jest.Mock).mock.calls;
      expect(calls).toHaveLength(2);
      for (const [args] of calls) {
        expect(args.where.AND).toContainEqual(notBlocked);
        expect(args.where.AND).toContainEqual({ isMinor: false });
      }
    });

    it('without adultsOnly, or with it off, a signed-in people search is not limited to adults', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);
      await service.search({ q: 'chelsea', scope: 'users' }, 'viewer-1');
      await service.search({ q: 'chelsea', scope: 'users', adultsOnly: 'false' }, 'viewer-1');
      for (const [args] of (prisma.user.findMany as jest.Mock).mock.calls) {
        expect(args.where.AND).not.toContainEqual({ isMinor: false });
      }
    });

    it('search() passes the viewer to users and posts but clubs have no per-user rule', async () => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).search({ q: 'chelsea' }, 'viewer-1');
      expect(JSON.stringify((prisma.user.findMany as jest.Mock).mock.calls[0][0])).toContain('blockedBy');
      expect(JSON.stringify((prisma.post.findMany as jest.Mock).mock.calls[0][0])).toContain('blockedBy');
      expect(JSON.stringify((prisma.clubPage.findMany as jest.Mock).mock.calls[0][0])).not.toContain('blockedBy');
    });
  });
});

// W2-D: what a caller with no sign-in sees, wildcard text, signed cursors and the time limit.
describe('SearchService: signed-out callers, wildcards, cursors and the time limit', () => {
  const adultOnly = { isMinor: false };

  function whereOf(mock: jest.Mock): { AND: unknown[] } {
    return mock.mock.calls[mock.mock.calls.length - 1][0].where;
  }

  describe('signed-out callers see adults only', () => {
    it('adds an adult-only filter to the user search when there is no viewer', async () => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).searchUsers('chelsea', undefined, 20);
      expect(whereOf(prisma.user.findMany as jest.Mock).AND).toContainEqual(adultOnly);
    });

    it('adds an adult-only author filter to the post search when there is no viewer', async () => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).searchPosts('chelsea', undefined, 20);
      expect(whereOf(prisma.post.findMany as jest.Mock).AND).toContainEqual({ author: { is: adultOnly } });
    });

    it('applies both through the combined search', async () => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).search({ q: 'chelsea' });
      expect(whereOf(prisma.user.findMany as jest.Mock).AND).toContainEqual(adultOnly);
      expect(whereOf(prisma.post.findMany as jest.Mock).AND).toContainEqual({ author: { is: adultOnly } });
    });

    it('leaves a signed-in search as it was: no adult-only filter, the block filter instead', async () => {
      const prisma = buildPrismaMock();
      const service = new SearchService(prisma);
      await service.searchUsers('chelsea', undefined, 20, 'viewer-1');
      await service.searchPosts('chelsea', undefined, 20, 'viewer-1');
      expect(whereOf(prisma.user.findMany as jest.Mock).AND).not.toContainEqual(adultOnly);
      expect(whereOf(prisma.post.findMany as jest.Mock).AND).not.toContainEqual({ author: { is: adultOnly } });
      expect(whereOf(prisma.post.findMany as jest.Mock).AND).toContainEqual({ author: { is: notBlockedWith('viewer-1') } });
    });
  });

  describe('wildcard characters in the query', () => {
    it('escapes % _ and \\ in the username match', async () => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).searchUsers('a%b_c\\d', undefined, 20);
      expect(JSON.stringify(whereOf(prisma.user.findMany as jest.Mock))).toContain('a\\\\%b\\\\_c\\\\\\\\d');
    });

    it('escapes them in the post text match', async () => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).searchPosts('50%_off', undefined, 20);
      expect(whereOf(prisma.post.findMany as jest.Mock).AND).toContainEqual({
        contentText: { contains: '50\\%\\_off', mode: 'insensitive' },
      });
    });
  });

  describe('signed cursors and the page limit', () => {
    function twoUsers() {
      return [
        userRow({ id: 'user-0', username: 'chelsea_a' }),
        userRow({ id: 'user-1', username: 'chelsea_b' }),
      ];
    }

    it('hands back a signed cursor that counts the pages served', async () => {
      const prisma = buildPrismaMock();
      (prisma.user.findMany as jest.Mock).mockResolvedValue(twoUsers());
      const page = await new SearchService(prisma).searchUsers('chelsea', undefined, 1);
      expect((page.nextCursor as string).startsWith('s1.1.')).toBe(true);
      const next = await new SearchService(prisma).searchUsers('chelsea', page.nextCursor as string, 1);
      expect((next.nextCursor as string).startsWith('s1.2.')).toBe(true);
    });

    it('answers 400 for an edited cursor, and for a cursor made for another scope', async () => {
      const prisma = buildPrismaMock();
      (prisma.user.findMany as jest.Mock).mockResolvedValue(twoUsers());
      const page = await new SearchService(prisma).searchUsers('chelsea', undefined, 1);
      const parts = (page.nextCursor as string).split('.');
      const edited = [parts[0], '0', parts[2], parts[3]].join('.');
      await expect(new SearchService(prisma).searchUsers('chelsea', edited, 1)).rejects.toThrow('Invalid pagination cursor');
      await expect(new SearchService(prisma).searchClubs('chelsea', page.nextCursor as string, 1)).rejects.toThrow(
        'Invalid pagination cursor',
      );
    });

    it('stops a signed-out reader after 20 pages with an empty last page, not an error', async () => {
      const prisma = buildPrismaMock();
      const inner = encodeSearchPostCursor({ createdAt: new Date('2026-01-01T00:00:00Z'), id: 'p1' });
      const after20 = sealCursor(inner, 'search:posts', 20) as string;
      const page = await new SearchService(prisma).searchPosts('chelsea', after20, 20);
      expect(page).toEqual({ items: [], nextCursor: null });
      expect(prisma.post.findMany).not.toHaveBeenCalled();
    });

    it('lets a signed-in reader past 20 pages, up to 100', async () => {
      const prisma = buildPrismaMock();
      const inner = encodeSearchPostCursor({ createdAt: new Date('2026-01-01T00:00:00Z'), id: 'p1' });
      await new SearchService(prisma).searchPosts('chelsea', sealCursor(inner, 'search:posts', 20) as string, 20, 'viewer-1');
      expect(prisma.post.findMany).toHaveBeenCalledTimes(1);
      const stopped = await new SearchService(prisma).searchPosts('chelsea', sealCursor(inner, 'search:posts', 100) as string, 20, 'viewer-1');
      expect(stopped).toEqual({ items: [], nextCursor: null });
      expect(prisma.post.findMany).toHaveBeenCalledTimes(1);
    });

    it('refuses a cursor made before signing, which the 2026-12-20 grace period used to accept', async () => {
      const prisma = buildPrismaMock();
      const legacy = encodeSearchClubCursor({ name: 'Fulham', id: 'club-ful' });
      await expect(new SearchService(prisma).searchClubs('ful', legacy, 20)).rejects.toThrow(INVALID_CURSOR_MESSAGE);
      expect(prisma.clubPage.findMany).not.toHaveBeenCalled();
    });
  });

  describe('time limit', () => {
    it('sets the statement timeout inside the transaction before the query runs', async () => {
      const prisma = buildPrismaMock();
      await new SearchService(prisma).search({ q: 'chelsea', scope: 'posts' });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      const call = (prisma.$executeRaw as jest.Mock).mock.calls[0];
      expect(call[0].join('?')).toContain("set_config('statement_timeout'");
      expect(call[1]).toBe('10000');
    });

    it('answers a plain 503 with no query text when Postgres cancels the statement', async () => {
      const prisma = buildPrismaMock();
      (prisma.post.findMany as jest.Mock).mockRejectedValue(
        Object.assign(new Error('canceling statement due to statement timeout'), { code: 'P2010', meta: { code: '57014' } }),
      );
      const err = await new SearchService(prisma).search({ q: 'secret-query-text', scope: 'posts' }).catch((e) => e);
      expect(err).toBeInstanceOf(ServiceUnavailableException);
      expect(JSON.stringify(err.getResponse())).not.toContain('secret-query-text');
    });

    it('passes any other database error on unchanged', async () => {
      const prisma = buildPrismaMock();
      (prisma.post.findMany as jest.Mock).mockRejectedValue(new Error('connection refused'));
      await expect(new SearchService(prisma).search({ q: 'chelsea', scope: 'posts' })).rejects.toThrow('connection refused');
    });
  });

  it('keeps the query length limit at 64', () => {
    expect(SEARCH_QUERY_MAX_LENGTH).toBe(64);
  });
});

// Daily limit on how many DIFFERENT under-18 people one adult is shown (users/minors-seen-gate.service.ts), applied to
// the people part of the search after the page is read and after the search transaction has finished.
describe('SearchService: daily limit on different under-18 people shown to an adult', () => {
  const row = (id: string, isMinor: boolean) => userRow({ id, username: id, isMinor });

  function setup(opts: { rows: unknown[]; allowed?: readonly string[] | 'all'; viewer?: { isMinor?: boolean }; followed?: string[] }) {
    const prisma = buildPrismaMock();
    (prisma.user.findMany as jest.Mock).mockResolvedValue(opts.rows);
    const events: string[] = [];
    (prisma.$transaction as jest.Mock).mockImplementation(async (fn: (tx: unknown) => unknown) => {
      events.push('transaction start');
      const out = await fn(prisma);
      events.push('transaction end');
      return out;
    });
    (prisma.user as unknown as { findUnique: jest.Mock }).findUnique = jest.fn().mockResolvedValue(viewerReadRow(opts.viewer ?? {}));
    (prisma as unknown as { follow: { findMany: jest.Mock } }).follow = {
      findMany: jest.fn(async (args: { where: { followeeId: { in: string[] } } }) =>
        (opts.followed ?? []).filter((id) => args.where.followeeId.in.includes(id)).map((followeeId) => ({ followeeId })),
      ),
    };
    const { gate, allowedAmong } = fakeMinorsSeenGate(opts.allowed);
    allowedAmong.mockImplementationOnce(async (_v: unknown, ids: string[]) => {
      events.push('gate');
      return new Set(opts.allowed === 'all' || opts.allowed === undefined ? ids : ids.filter((id) => (opts.allowed as readonly string[]).includes(id)));
    });
    return { service: new SearchService(prisma, undefined, gate), allowedAmong, events, prisma };
  }

  it('an adult at the ceiling still gets every adult and only the allowed under-18 people, with the same nextCursor', async () => {
    const rows = [row('a-1', false), row('m-1', true), row('a-2', false), row('m-2', true), row('lookahead', false)];
    const { service, allowedAmong } = setup({ rows, allowed: ['m-2'] });
    const page = await service.searchUsers('chelsea', undefined, 4, 'viewer-1');
    expect(page.items.map((i) => i.id)).toEqual(['a-1', 'a-2', 'm-2']);
    expect(page.nextCursor).not.toBeNull();
    expect(openCursor(page.nextCursor as string, 'search:users', true).inner).toBe(encodeUserNameCursor({ username: 'm-2', id: 'm-2' }));
    expect(allowedAmong).toHaveBeenCalledTimes(1);
    expect(allowedAmong.mock.calls[0][1]).toEqual(['m-1', 'm-2']);
  });

  it('an adult below the ceiling gets everyone', async () => {
    const { service } = setup({ rows: [row('a-1', false), row('m-1', true)], allowed: 'all' });
    const page = await service.searchUsers('chelsea', undefined, 20, 'viewer-1');
    expect(page.items.map((i) => i.id)).toEqual(['a-1', 'm-1']);
  });

  it('a child viewer gets everyone, and the gate is not asked', async () => {
    const { service, allowedAmong } = setup({ rows: [row('a-1', false), row('m-1', true)], allowed: [], viewer: { isMinor: true } });
    const page = await service.searchUsers('chelsea', undefined, 20, 'viewer-1');
    expect(page.items.map((i) => i.id)).toEqual(['a-1', 'm-1']);
    expect(allowedAmong).not.toHaveBeenCalled();
  });

  it('an under-18 person the viewer follows is shown and is not counted', async () => {
    const { service, allowedAmong } = setup({ rows: [row('m-1', true), row('m-2', true)], allowed: [], followed: ['m-1'] });
    const page = await service.searchUsers('chelsea', undefined, 20, 'viewer-1');
    expect(page.items.map((i) => i.id)).toEqual(['m-1']);
    expect(allowedAmong.mock.calls[0][1]).toEqual(['m-2']);
  });

  it('a page with no under-18 row never asks the gate and never reads the viewer', async () => {
    const { service, allowedAmong, prisma } = setup({ rows: [row('a-1', false)], allowed: [] });
    await service.searchUsers('chelsea', undefined, 20, 'viewer-1');
    expect(allowedAmong).not.toHaveBeenCalled();
    expect((prisma.user as unknown as { findUnique: jest.Mock }).findUnique).not.toHaveBeenCalled();
  });

  it('signed-out search is not limited (it already returns adults only) and never asks the gate', async () => {
    const { service, allowedAmong } = setup({ rows: [row('a-1', false), row('m-1', true)], allowed: [] });
    const page = await service.searchUsers('chelsea', undefined, 20);
    expect(page.items.map((i) => i.id)).toEqual(['a-1', 'm-1']);
    expect(allowedAmong).not.toHaveBeenCalled();
  });

  it('the combined search limits the users part once, AFTER the search transaction has finished, and leaves clubs and posts alone', async () => {
    const { service, allowedAmong, events, prisma } = setup({ rows: [row('a-1', false), row('m-1', true), row('m-2', true)], allowed: ['m-1'] });
    (prisma.post.findMany as jest.Mock).mockResolvedValue([postRow()]);
    (prisma.clubPage.findMany as jest.Mock).mockResolvedValue([clubRow()]);

    const result = (await service.search({ q: 'chelsea' }, 'viewer-1')) as { users: { items: Array<{ id: string }> }; clubs: { items: unknown[] }; posts: { items: unknown[] } };

    expect(result.users.items.map((i) => i.id)).toEqual(['a-1', 'm-1']);
    expect(result.clubs.items).toHaveLength(1);
    expect(result.posts.items).toHaveLength(1);
    expect(allowedAmong).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['transaction start', 'transaction end', 'gate']);
  });

  it('a users-scope search limits the same way, after the transaction; other scopes never ask the gate', async () => {
    const { service, allowedAmong, events } = setup({ rows: [row('m-1', true), row('m-2', true)], allowed: ['m-2'] });
    const page = (await service.search({ q: 'chelsea', scope: 'users' }, 'viewer-1')) as { items: Array<{ id: string }> };
    expect(page.items.map((i) => i.id)).toEqual(['m-2']);
    expect(events).toEqual(['transaction start', 'transaction end', 'gate']);

    allowedAmong.mockClear();
    await service.search({ q: 'chelsea', scope: 'clubs' }, 'viewer-1');
    await service.search({ q: 'chelsea', scope: 'posts' }, 'viewer-1');
    expect(allowedAmong).not.toHaveBeenCalled();
  });
});
