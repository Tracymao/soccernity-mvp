import { buildTestDobEncryption } from '../../crypto/test-dob-encryption';
import { PrismaService } from '../../prisma/prisma.service';
import { policyStub } from './test-username-policy';
import { loadProfilePictures, visibleProfilePictureUrl } from './profile-picture-visibility.util';
import { UsersService } from './users.service';

// Decision Log #934 (founder decisions 2026-12-15), amended by #935 (a private profile keeps showing its approved
// picture): one rule for "may this viewer see this person's picture",
// shared by the profile page (GET /users/:id/public-profile) and every list that draws a picture next to a name.
// Mocked Prisma only; no database.

const PUBLIC_KEY = 'profile-media/t1/a.jpg';
const PRIVATE_KEY = 'private-profile/t1/a.jpg';
const URL = 'https://media.example/profile-media/t1/a.jpg';

type Author = {
  id: string;
  username: string;
  displayName: string;
  dateOfBirth: null;
  isMinor: boolean;
  accountStatus: string;
  isProfilePublic: boolean;
  guardian: { email: string; consentStatus: string } | null;
  bio: string | null;
  profileCountry: string | null;
  avatarUrl: string | null;
  avatarKey: string | null;
  avatarStatus: string | null;
  coverUrl: null;
  coverKey: null;
  coverStatus: null;
};

const author = (over: Partial<Author> = {}): Author => ({
  id: 't1',
  username: 'ada_9',
  displayName: 'Ada Obi',
  dateOfBirth: null,
  isMinor: false,
  accountStatus: 'active',
  isProfilePublic: true,
  guardian: null,
  bio: null,
  profileCountry: null,
  avatarUrl: URL,
  avatarKey: PUBLIC_KEY,
  avatarStatus: 'approved',
  coverUrl: null,
  coverKey: null,
  coverStatus: null,
  ...over,
});

type Relation = 'stranger' | 'follower' | 'self' | 'author_blocked_viewer' | 'viewer_blocked_author';
const RELATIONS: Relation[] = ['stranger', 'follower', 'self', 'author_blocked_viewer', 'viewer_blocked_author'];

const CASES: Array<[string, Author]> = [
  ['a public profile with an approved, published picture', author()],
  ['a private profile (adult) with an approved picture', author({ isProfilePublic: false })],
  [
    'an under-18 with the toggle off (always effectively public)',
    author({ isMinor: true, isProfilePublic: false, guardian: { email: 'g@example.com', consentStatus: 'confirmed' } }),
  ],
  ['a pending picture', author({ avatarStatus: 'pending', avatarKey: PRIVATE_KEY })],
  ['a rejected picture', author({ avatarStatus: 'rejected', avatarKey: PRIVATE_KEY })],
  ['a held picture', author({ avatarStatus: 'held', avatarKey: PRIVATE_KEY })],
  ['a set-aside picture', author({ avatarStatus: 'set_aside', avatarKey: PRIVATE_KEY })],
  ['an approved status whose file is not in the public prefix', author({ avatarKey: PRIVATE_KEY })],
  ['no picture at all', author({ avatarUrl: null, avatarKey: null, avatarStatus: null })],
  ['a deactivated account', author({ accountStatus: 'deactivated' })],
  ['an anonymised (deleted) account', author({ accountStatus: 'deleted', username: '', displayName: '[deleted user]' })],
  [
    'a restricted-pending minor',
    author({ isMinor: true, guardian: { email: 'g@example.com', consentStatus: 'pending' } }),
  ],
];

function viewerIdFor(relation: Relation): string {
  return relation === 'self' ? 't1' : 'viewer-1';
}

// What the profile endpoint's own reads return for this author / relation.
function profileServiceFor(row: Author, relation: Relation) {
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(row) },
    block: {
      findMany: jest
        .fn()
        .mockResolvedValue(
          relation === 'author_blocked_viewer'
            ? [{ blockerId: 't1', blockedId: 'viewer-1' }]
            : relation === 'viewer_blocked_author'
              ? [{ blockerId: 'viewer-1', blockedId: 't1' }]
              : [],
        ),
    },
    follow: { findUnique: jest.fn().mockResolvedValue(relation === 'follower' ? { id: 'f1' } : null) },
    mute: { findUnique: jest.fn().mockResolvedValue(null) },
    followRequest: { findUnique: jest.fn().mockResolvedValue(null) },
  } as unknown as PrismaService;
  return new UsersService(prisma, buildTestDobEncryption(), policyStub());
}

// What the list loader's single query returns: the user row with its three viewer-filtered relation reads.
function listDbFor(row: Author, relation: Relation) {
  const one = [{ id: 'x' }];
  return {
    user: {
      findMany: jest.fn().mockResolvedValue([
        {
          ...row,
          blockedBy: relation === 'viewer_blocked_author' ? one : [],
          blocksMade: relation === 'author_blocked_viewer' ? one : [],
        },
      ]),
    },
  };
}

async function profilePictureOnProfilePage(row: Author, relation: Relation): Promise<string | null> {
  try {
    const profile = await profileServiceFor(row, relation).getPublicProfile('t1', viewerIdFor(relation));
    return profile.avatarUrl;
  } catch {
    return null; // the 404 the profile gives for an unavailable or blocking account: no picture either
  }
}

async function profilePictureInLists(row: Author, relation: Relation): Promise<string | null> {
  const pictures = await loadProfilePictures(listDbFor(row, relation), viewerIdFor(relation), ['t1']);
  return pictures.get('t1')?.url ?? null;
}

describe('the profile picture rule (Decision Log #934 / #935)', () => {
  describe('the profile page and the lists can never disagree', () => {
    for (const [name, row] of CASES) {
      for (const relation of RELATIONS) {
        it(`${name}, viewer is ${relation.replace(/_/g, ' ')}: same answer on the profile page and in the lists`, async () => {
          const onPage = await profilePictureOnProfilePage(row, relation);
          const inLists = await profilePictureInLists(row, relation);
          expect(inLists).toBe(onPage);
        });
      }
    }
  });

  describe('what the rule answers', () => {
    const stranger = { blockRelation: 'none' as const };

    it('shows an approved, published picture of a public profile as the public media URL', () => {
      expect(visibleProfilePictureUrl(author(), stranger)).toBe(URL);
    });

    it('shows a private profile its approved picture to a stranger (Decision Log #935, founder reversal)', () => {
      expect(visibleProfilePictureUrl(author({ isProfilePublic: false }), stranger)).toBe(URL);
    });

    it('does not let the Public profile setting hide the picture of an under-18 either', () => {
      const minor = author({
        isMinor: true,
        isProfilePublic: false,
        guardian: { email: 'g@example.com', consentStatus: 'confirmed' },
      });
      expect(visibleProfilePictureUrl(minor, stranger)).toBe(URL);
    });

    it('still shows nothing for a private profile whose picture is not approved and published', () => {
      const priv = { isProfilePublic: false };
      expect(visibleProfilePictureUrl(author({ ...priv, avatarStatus: 'pending', avatarKey: PRIVATE_KEY }), stranger)).toBeNull();
      expect(visibleProfilePictureUrl(author({ ...priv, avatarStatus: 'held' }), stranger)).toBeNull();
    });

    it.each(['pending', 'rejected', 'held', 'set_aside', 'in_review', null])(
      'never shows a picture whose status is %s',
      (status) => {
        expect(visibleProfilePictureUrl(author({ avatarStatus: status, avatarKey: PRIVATE_KEY }), stranger)).toBeNull();
        // even if the (stale) key were public, only 'approved' counts
        expect(visibleProfilePictureUrl(author({ avatarStatus: status }), stranger)).toBeNull();
      },
    );

    it('shows nothing for a deactivated, deleted or restricted-pending author, or one who blocked the viewer', () => {
      expect(visibleProfilePictureUrl(author({ accountStatus: 'deactivated' }), stranger)).toBeNull();
      expect(visibleProfilePictureUrl(author({ accountStatus: 'deleted' }), stranger)).toBeNull();
      expect(
        visibleProfilePictureUrl(author({ isMinor: true, guardian: { email: 'g@x.com', consentStatus: 'pending' } }), stranger),
      ).toBeNull();
      expect(visibleProfilePictureUrl(author(), { ...stranger, blockRelation: 'other_blocked_viewer' })).toBeNull();
    });
  });

  describe('loadProfilePictures', () => {
    it('reads every author on the page in ONE query, and carries the URL and nothing else', async () => {
      const db = {
        user: {
          findMany: jest.fn().mockResolvedValue([
            { ...author({ id: 'a' }), blockedBy: [], blocksMade: [] },
            { ...author({ id: 'b', avatarStatus: 'pending', avatarKey: PRIVATE_KEY }), blockedBy: [], blocksMade: [] },
            { ...author({ id: 'c' }), blockedBy: [], blocksMade: [] },
          ]),
        },
      };
      const pictures = await loadProfilePictures(db, 'viewer-1', ['a', 'b', 'c', 'a', 'c']);
      expect(db.user.findMany).toHaveBeenCalledTimes(1);
      expect(db.user.findMany.mock.calls[0][0].where).toEqual({ id: { in: ['a', 'b', 'c'] } });
      expect([...pictures.keys()]).toEqual(['a', 'c']);
      expect(pictures.get('a')).toEqual({ url: URL });
      expect(Object.keys(pictures.get('a') ?? {})).toEqual(['url']);
    });

    it('issues no query for an empty page or a signed-out read', async () => {
      const db = { user: { findMany: jest.fn() } };
      expect((await loadProfilePictures(db, 'viewer-1', [])).size).toBe(0);
      expect((await loadProfilePictures(db, undefined, ['a'])).size).toBe(0);
      expect(db.user.findMany).not.toHaveBeenCalled();
    });
  });
});
