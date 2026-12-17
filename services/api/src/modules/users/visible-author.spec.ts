import { PrismaService } from '../../prisma/prisma.service';
import { ClubsService } from '../clubs/clubs.service';
import { CommunityGroupsService } from '../community-groups/community-groups.service';
import { FeedService } from '../feed/feed.service';
import { LeaderboardService } from '../leaderboard/leaderboard.service';
import { SearchService } from '../search/search.service';
import { publicProfileUnavailable } from './profile-visibility.util';
import { UsersService } from './users.service';
import {
  VISIBLE_ACTIVE_ONLY,
  VISIBLE_ACTIVE_OR_DELETED,
  isVisibleAuthor,
  visibleAuthorWhere,
  visiblePostAuthorWhere,
} from './visible-author';

// One fixture -- an adult, a confirmed minor, a pending minor, a declined minor -- read through the shared helper
// (fragment and predicate) and then through every surface that lists people or their content. Each surface's
// query is captured from the real service with a recording Prisma stand-in, and its `where` is evaluated against
// the fixture, so a surface that stops using the shared rule fails here.

type Person = {
  id: string;
  accountStatus: string;
  isMinor: boolean;
  guardian: { consentStatus: string } | null;
};

const adult: Person = { id: 'adult', accountStatus: 'active', isMinor: false, guardian: null };
const confirmedMinor: Person = { id: 'confirmed', accountStatus: 'active', isMinor: true, guardian: { consentStatus: 'confirmed' } };
const pendingMinor: Person = { id: 'pending', accountStatus: 'active', isMinor: true, guardian: { consentStatus: 'pending' } };
const declinedMinor: Person = { id: 'declined', accountStatus: 'active', isMinor: true, guardian: { consentStatus: 'declined' } };
const withdrawnMinor: Person = { id: 'withdrawn', accountStatus: 'active', isMinor: true, guardian: { consentStatus: 'withdrawn' } };
const deactivatedAdult: Person = { ...adult, id: 'deactivated', accountStatus: 'deactivated' };
const anonymised: Person = { ...adult, id: 'anonymised', accountStatus: 'deleted' };
const anonymisedMinor: Person = { id: 'anonymised-minor', accountStatus: 'deleted', isMinor: true, guardian: null };

const FIXTURE = [adult, confirmedMinor, pendingMinor, declinedMinor, withdrawnMinor, deactivatedAdult, anonymised, anonymisedMinor];

// Keys about relations this evaluator does not model (they say nothing about visibility): treated as true.
const IGNORED_KEYS = new Set([
  'id', 'clubMemberships', 'communityGroupMemberships', 'followedBy', 'blockedBy', 'blocksMade',
  'representedClubId', 'displayName', 'username', 'publicName', 'profileCountry', 'derivedCountry',
]);

type Where = Record<string, unknown>;

function matches(person: Person, where: Where | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, value]) => {
    if (IGNORED_KEYS.has(key)) return true;
    switch (key) {
      case 'AND': return (value as Where[]).every((w) => matches(person, w));
      case 'OR': return (value as Where[]).some((w) => matches(person, w));
      case 'NOT': return !matches(person, value as Where);
      case 'accountStatus': return typeof value === 'string' ? person.accountStatus === value : (value as { in: string[] }).in.includes(person.accountStatus);
      case 'isMinor': return person.isMinor === value;
      case 'guardian': {
        const inner = ((value as Where).is ?? value) as { consentStatus?: string };
        return person.guardian !== null && (inner.consentStatus === undefined || person.guardian.consentStatus === inner.consentStatus);
      }
      default: throw new Error(`visible-author.spec cannot evaluate where key "${key}"`);
    }
  });
}

const visibleIds = (where: Where | undefined) => FIXTURE.filter((p) => matches(p, where)).map((p) => p.id).sort();

// Active surfaces: only the active adult and the active minor with confirmed consent.
const ACTIVE_ONLY_EXPECTED = ['adult', 'confirmed'];
// Content surfaces also keep an anonymised account's content (no attribution, no guardian row left).
const CONTENT_EXPECTED = ['adult', 'anonymised', 'anonymised-minor', 'confirmed'];

describe('visible-author rule', () => {
  it('the where fragment and the predicate agree for every fixture person, in both status sets', () => {
    for (const person of FIXTURE) {
      expect(matches(person, visibleAuthorWhere())).toBe(isVisibleAuthor(person));
      expect(matches(person, visibleAuthorWhere(VISIBLE_ACTIVE_OR_DELETED))).toBe(isVisibleAuthor(person, VISIBLE_ACTIVE_OR_DELETED));
    }
  });

  it('shows the adult and the confirmed minor, and hides pending, declined and withdrawn minors', () => {
    expect(visibleIds(visibleAuthorWhere())).toEqual(ACTIVE_ONLY_EXPECTED);
    expect(VISIBLE_ACTIVE_ONLY).toEqual(['active']);
  });

  it('content surfaces also keep anonymised accounts, never a deactivated one', () => {
    expect(visibleIds(visibleAuthorWhere(VISIBLE_ACTIVE_OR_DELETED))).toEqual(CONTENT_EXPECTED);
    expect(visibleIds((visiblePostAuthorWhere() as { author: Where }).author)).toEqual(CONTENT_EXPECTED);
  });

  it('the public-profile check uses the same rule', () => {
    for (const person of FIXTURE) {
      expect(publicProfileUnavailable({ ...person, guardian: person.guardian })).toBe(!isVisibleAuthor(person));
    }
  });
});

// ---- every surface, read through the real service -----------------------------------------------------------

type Call = { model: string; method: string; where: Where | undefined };

function recordingPrisma(overrides: Record<string, Record<string, unknown>> = {}) {
  const calls: Call[] = [];
  const models = new Map<string, unknown>();
  const prisma = new Proxy({} as Record<string, unknown>, {
    get(_t, model: string) {
      if (model === '$transaction') return async (fn: unknown) => (typeof fn === 'function' ? fn(prisma) : Promise.all(fn as unknown[]));
      if (model === '$queryRaw' || model === '$executeRaw') return async () => [];
      if (!models.has(model)) {
        models.set(
          model,
          new Proxy({}, {
            get(_m, method: string) {
              if (overrides[model]?.[method]) return overrides[model][method];
              return async (args?: { where?: Where }) => {
                calls.push({ model, method, where: args?.where });
                if (method === 'findMany') return [];
                if (method === 'count') return 0;
                if (method === 'findUnique' || method === 'findFirst') return model === 'clubPage' || model === 'communityGroup' ? { id: 'x', visibility: 'public' } : null;
                return null;
              };
            },
          }),
        );
      }
      return models.get(model);
    },
  });
  return { prisma: prisma as unknown as PrismaService, calls };
}

const lastWhere = (calls: Call[], model: string, method = 'findMany') =>
  [...calls].reverse().find((c) => c.model === model && c.method === method)?.where;

describe('visible-author rule on every surface', () => {
  const surfaces: Array<{ name: string; expected: string[]; read: () => Promise<Where | undefined> }> = [
    {
      name: 'GET /users/:id/followers entries',
      expected: ACTIVE_ONLY_EXPECTED,
      read: async () => {
        const { prisma, calls } = recordingPrisma({ user: { findUnique: async () => ({ id: 'u', accountStatus: 'active', isMinor: false, guardian: null, isProfilePublic: true }) } });
        const service = new UsersService(prisma, {} as never, {} as never);
        await service.getFollowers('u', {}, 'viewer').catch(() => undefined);
        return (lastWhere(calls, 'follow') as { follower: { is: Where } }).follower.is;
      },
    },
    {
      name: 'GET /users/:id/following entries',
      expected: ACTIVE_ONLY_EXPECTED,
      read: async () => {
        const { prisma, calls } = recordingPrisma({ user: { findUnique: async () => ({ id: 'u', accountStatus: 'active', isMinor: false, guardian: null, isProfilePublic: true }) } });
        const service = new UsersService(prisma, {} as never, {} as never);
        await service.getFollowing('u', {}, 'viewer').catch(() => undefined);
        return (lastWhere(calls, 'follow') as { followee: { is: Where } }).followee.is;
      },
    },
    {
      name: 'suggested people',
      expected: ACTIVE_ONLY_EXPECTED,
      read: async () => {
        const { prisma, calls } = recordingPrisma();
        await new UsersService(prisma, {} as never, {} as never).getSuggestedUsers('me', 5);
        return lastWhere(calls, 'user');
      },
    },
    {
      name: 'search people',
      expected: ACTIVE_ONLY_EXPECTED,
      read: async () => {
        const { prisma, calls } = recordingPrisma();
        await new SearchService(prisma).searchUsers('ab', undefined, 5, 'viewer');
        return lastWhere(calls, 'user');
      },
    },
    {
      name: 'search posts (author)',
      expected: CONTENT_EXPECTED,
      read: async () => {
        const { prisma, calls } = recordingPrisma();
        await new SearchService(prisma).searchPosts('ab', undefined, 5, 'viewer');
        const where = lastWhere(calls, 'post') as { AND: Array<{ author?: { is?: Where } | Where }> };
        // Reduce to the author conditions only: the post-level keys are not part of this rule.
        return { AND: where.AND.filter((w) => 'author' in w && !('is' in (w.author as object))).map((w) => (w as { author: Where }).author) };
      },
    },
    {
      name: 'club members',
      expected: ACTIVE_ONLY_EXPECTED,
      read: async () => {
        const { prisma, calls } = recordingPrisma();
        await new ClubsService(prisma).getClubMembers('c', 'viewer', {} as never);
        return lastWhere(calls, 'user');
      },
    },
    {
      name: 'community group members',
      expected: ACTIVE_ONLY_EXPECTED,
      read: async () => {
        const { prisma, calls } = recordingPrisma();
        await new CommunityGroupsService(prisma).getGroupMembers('g', {} as never, 'viewer');
        return lastWhere(calls, 'user');
      },
    },
    {
      name: 'leaderboard rows',
      expected: ACTIVE_ONLY_EXPECTED,
      read: async () => {
        const { prisma, calls } = recordingPrisma();
        await new LeaderboardService(prisma).getLeaderboard({ period: 'all-time' } as never);
        return (lastWhere(calls, 'leaderboardEntry') as { user: Where }).user;
      },
    },
    {
      name: 'comments on a post (author)',
      expected: CONTENT_EXPECTED,
      read: async () => {
        const { prisma, calls } = recordingPrisma({
          post: { findFirst: async () => ({ id: 'p', authorId: 'someone' }), findUnique: async () => ({ id: 'p', authorId: 'someone' }) },
        });
        const service = new FeedService(prisma);
        await service.getComments('p', {}, 'viewer').catch(() => undefined);
        const where = lastWhere(calls, 'comment') as { AND: Array<{ author?: { is: Where } }> };
        return { AND: where.AND.filter((w) => w.author?.is && 'accountStatus' in w.author.is).map((w) => w.author!.is) };
      },
    },
    {
      name: 'saved posts (post author)',
      expected: CONTENT_EXPECTED,
      read: async () => {
        const { prisma, calls } = recordingPrisma();
        const service = new FeedService(prisma);
        await service.getSavedPosts('me', {}).catch(() => undefined);
        const where = lastWhere(calls, 'savedPost') as { post: { is: { AND: Array<{ author?: Where }> } } };
        return { AND: where.post.is.AND.filter((w) => w.author && 'accountStatus' in w.author).map((w) => w.author as Where) };
      },
    },
  ];

  it.each(surfaces.map((s) => [s.name, s] as const))('%s', async (_name, surface) => {
    const where = await surface.read();
    expect(where).toBeDefined();
    expect(visibleIds(where)).toEqual(surface.expected);
  });
});
