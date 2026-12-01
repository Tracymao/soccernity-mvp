import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { DobEncryptionService } from '../../crypto/dob-encryption.service';
import { PrismaService } from '../../prisma/prisma.service';
import { COMPETITION_POST_RELEASED } from '../competition/competition-visibility.filters';
import { calculateAge } from '../auth/registration/age.util';
import { POST_MEDIA_ALL_APPROVED } from '../post-media/post-media-visibility.util';

// SAFEGUARDING. Who may appear on a page anyone on the internet can read. Every rule
// is an allow-rule and anything unclear is excluded (Decision Log #649). It runs when
// a clip is suggested, added, published AND on every public read:
//   a. author 13 or over, from a stored date of birth that can be read
//   b. under 16 only with the guardian's recorded approval for this clip, a confirmed
//      guardian, and guardian notices not withheld. An approval counts only while
//      that same guardian address is the one on the account
//   c. the author's "Feature on Home" opt-in for this clip, not withdrawn
//   d. public profile (an under-18 account is always effectively public)
//   e. every file on the post approved and not held; clip published; no open media
//      report; author has not marked their media sensitive
//   f. post not removed or hidden, no open report, open appeal or escalation
//   g. author active, not suspended or pending deletion, no account hold, no open
//      report, no media set aside as suspected illegal
//   h. video 10 to 60 seconds
//   i. not an entry of a contest that is still running (it would favour it in the vote)
// Never return age, date of birth, club, location or real name.

export const FEATURE_MIN_AGE = 13;
export const GUARDIAN_APPROVAL_UNDER_AGE = 16;
export const CLIP_MIN_SECONDS = 10;
export const CLIP_MAX_SECONDS = 60;

export function publishedVideoWhere(): Prisma.PostMediaWhereInput {
  return {
    kind: 'video',
    uploadState: 'ready',
    status: 'approved',
    hiddenPendingReview: false,
    publishedAt: { not: null },
    publicUrl: { not: null },
    deletedByModerationAt: null,
    durationSeconds: { gte: CLIP_MIN_SECONDS, lte: CLIP_MAX_SECONDS },
  };
}

export function featurePostWhere(now: Date): Prisma.PostWhereInput {
  return {
    AND: [
      { removedByModerationAt: null },
      { OR: [{ visibleFrom: null }, { visibleFrom: { lte: now } }] },
      { OR: [{ contestEntry: { is: null } }, { contestEntry: { is: { cycle: { is: { status: 'completed' } } } } }] },
      // R116: likewise a competition entry, until its results are published or it is cancelled.
      COMPETITION_POST_RELEASED,
      { OR: [{ banterRoomId: null }, { banterRoom: { is: { status: 'active' } } }] },
      POST_MEDIA_ALL_APPROVED,
      { media: { none: { reportCount: { gt: 0 } } } },
      { media: { some: publishedVideoWhere() } },
      { featureConsent: { is: { withdrawnAt: null } } },
      {
        author: {
          is: {
            accountStatus: 'active',
            anonymizedAt: null,
            pendingDeletionAt: null,
            suspendedByReportId: null,
            mediaSensitive: false,
            username: { not: null },
            dateOfBirth: { not: null },
            OR: [{ isMinor: true }, { isProfilePublic: true }],
            accountHolds: { none: { liftedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } },
          },
        },
      },
    ],
  };
}

export const FEATURE_SELECT = {
  id: true,
  authorId: true,
  createdAt: true,
  author: {
    select: {
      username: true,
      dateOfBirth: true,
      isUnder16: true,
      createdAt: true,
      // Used only for the two-per-club cap. Never returned.
      representedClubId: true,
      clubAffiliationId: true,
      // The guardian's address is only compared with the approval. Never returned.
      guardian: { select: { consentStatus: true, email: true } },
      guardianNoticeWithhold: { select: { id: true } },
    },
  },
  featureConsent: { select: { withdrawnAt: true, guardianStatus: true, guardianEmailHash: true } },
  media: {
    where: publishedVideoWhere(),
    orderBy: { sequence: 'asc' },
    take: 1,
    select: { publicUrl: true, durationSeconds: true },
  },
  contestEntry: {
    select: {
      cycleId: true,
      // Stage 2 placement (weekly top 3) and votes, for ranking a contest week.
      winner: { select: { position: true } },
      _count: { select: { votes: true } },
      cycle: { select: { title: true } },
    },
  },
} satisfies Prisma.PostSelect;

export type FeaturePost = Prisma.PostGetPayload<{ select: typeof FEATURE_SELECT }>;

/** Identifies the guardian who answered, without storing the address twice. */
export function guardianEmailKey(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

/** The author's age, or null when it is missing or cannot be read. */
export function readableAge(storedDob: string | null, dob: DobEncryptionService, now: Date): number | null {
  if (!storedDob) return null;
  try {
    const age = calculateAge(dob.decrypt(storedDob), now);
    return Number.isFinite(age) ? age : null;
  } catch {
    // Nothing is logged: the value and the author are personal data.
    return null;
  }
}

export function passesAgeAndConsent(post: FeaturePost, dob: DobEncryptionService, now: Date): boolean {
  const consent = post.featureConsent;
  if (!consent || consent.withdrawnAt) return false;
  const age = readableAge(post.author.dateOfBirth, dob, now);
  if (age === null || age < FEATURE_MIN_AGE) return false;
  if (age >= GUARDIAN_APPROVAL_UNDER_AGE && !post.author.isUnder16) return true;
  const guardian = post.author.guardian;
  return (
    consent.guardianStatus === 'approved' &&
    guardian?.consentStatus === 'confirmed' &&
    consent.guardianEmailHash === guardianEmailKey(guardian.email) &&
    !post.author.guardianNoticeWithhold
  );
}

export function needsGuardianBadge(post: FeaturePost, dob: DobEncryptionService, now: Date): boolean {
  const age = readableAge(post.author.dateOfBirth, dob, now);
  return post.author.isUnder16 || (age !== null && age < GUARDIAN_APPROVAL_UNDER_AGE);
}

/** The posts (of those matching `where`) that pass every safety rule right now. */
export async function findEligiblePosts(
  prisma: PrismaService,
  dob: DobEncryptionService,
  now: Date,
  where: Prisma.PostWhereInput,
  take?: number,
): Promise<FeaturePost[]> {
  const posts = await prisma.post.findMany({
    where: { AND: [where, featurePostWhere(now)] },
    orderBy: [{ createdAt: 'desc' }, { sequence: 'desc' }],
    ...(take ? { take } : {}),
    select: FEATURE_SELECT,
  });
  if (posts.length === 0) return [];

  const postIds = posts.map((p) => p.id);
  const authorIds = [...new Set(posts.map((p) => p.authorId))];
  const [reports, setAside] = await Promise.all([
    prisma.report.findMany({
      where: {
        AND: [
          {
            OR: [
              { targetType: 'post', targetId: { in: postIds } },
              { targetType: 'user', targetId: { in: authorIds } },
            ],
          },
          { OR: [{ status: 'open' }, { appealStatus: 'pending' }, { escalatedToAuthority: true }] },
        ],
      },
      select: { targetType: true, targetId: true },
    }),
    prisma.suspectedIllegalMedia.findMany({
      where: { uploaderId: { in: authorIds } },
      select: { uploaderId: true },
    }),
  ]);
  const reportedPosts = new Set(reports.filter((r) => r.targetType === 'post').map((r) => r.targetId));
  const excludedAuthors = new Set([
    ...reports.filter((r) => r.targetType === 'user').map((r) => r.targetId),
    ...setAside.map((s) => s.uploaderId),
  ]);

  return posts.filter(
    (post) =>
      !!post.media[0]?.publicUrl &&
      !!post.author.username &&
      !reportedPosts.has(post.id) &&
      !excludedAuthors.has(post.authorId) &&
      passesAgeAndConsent(post, dob, now),
  );
}
