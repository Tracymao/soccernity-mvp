import { GuardianContactGate } from './guardian-contact-gate.service';
import { MinorsSeenGate } from './minors-seen-gate.service';
import { under18IdsToHide } from './minors-seen-filter.util';
import { openCursor, sealCursor } from '../../signed-cursor/signed-cursor';
import { DobEncryptionService } from '../../crypto/dob-encryption.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { notifiedWithinChurnWindow, shouldCreateNotification } from '../notifications/notification-policy.util';
import {
  blockedPairWhere,
  hasBlockBetween,
  notBlockedWith,
  relationFromRows,
  YOU_BLOCKED_THIS_USER_CODE,
  YOU_BLOCKED_THIS_USER_MESSAGE,
} from '../block/block.util';
import { screenSensitiveContent } from '../sensitive-content/sensitive-content.util';
import { normaliseProfileCountry, PREFERRED_CLUB_UNKNOWN_CODE, SENSITIVE_PROFILE_REPHRASE_CODE } from './profile-country.constants';
import { decodeFeedSequenceCursor, encodeFeedSequenceCursor } from '../feed/cursor.util';
import { FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE, FeedQueryDto } from '../feed/dto/feed-query.dto';
import { calculateAge } from '../auth/registration/age.util';
import { deriveOnboardingState, GuardianConsentState, OnboardingNextStep } from '../auth/onboarding-state.util';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateUserSettingsDto } from './dto/update-user-settings.dto';
import { DmPermission, effectiveReadReceipts, UserSettings } from './user-settings.constants';
import { PUBLIC_NAME_SELECT, resolvePublicName, toPublicUser } from './public-name.util';
import { followRequestStillCounts } from './follow-request-state.util';
import { FollowPacingService, FollowPacingTicket } from './follow-pacing.service';
import { isPublicProfileKey } from './profile-image.util';
import {
  effectiveProfilePublic,
  publicProfileUnavailable,
  PROFILE_VISIBILITY_NOT_AVAILABLE_CODE,
} from './profile-visibility.util';
import { ProfileImageViewService } from './profile-image-view.service';
import { visibleProfilePictureUrl } from './profile-picture-visibility.util';
import { UsernamePolicyService } from './username-policy.service';
import { visibleAuthorWhere } from './visible-author';
import { assertUserVisibleOrNotFound, assertVisibleOrNotFound, visibleUserWhere } from './visible-or-not-found';
import { USERNAME_REQUIRED_CODE } from './username-rules.constants';

// Fields returned for the authenticated user's OWN profile. Notably:
//
// - passwordHash is never in this list, so there is no code path where it
//   is even pulled out of Postgres by this service, let alone serialized
//   into a response — this is a Prisma `select`, not a post-hoc `delete
//   result.passwordHash`, which would be one refactor away from a leak.
// - isMinor / verificationStatus ARE included, because this is a fresh
//   `findUnique`/`update` against Postgres on every single call — never
//   assembled from the JWT (which per token.types.ts carries only
//   { sub, role } and structurally cannot supply these fields anyway).
//   This satisfies the non-negotiable in CLAUDE.md and Build Plan
//   Section 5.7: safety-sensitive fields must come from a fresh DB read,
//   not a cached/trusted claim.
const OWN_PROFILE_SELECT = {
  id: true,
  email: true,
  phone: true,
  displayName: true,
  // The owner's own username + the resolved name others see for them.
  username: true,
  dateOfBirth: true,
  isMinor: true,
  isUnder16: true,
  role: true,
  verificationStatus: true,
  createdAt: true,
  clubAffiliationId: true,
  // backend/team-organiser-flag — genuine addition beyond Section 3's
  // literal User field list, flagged as a Decision Log candidate (see
  // schema.prisma's own comment on this field and grassroots/README.md).
  // Set once, inside GrassrootsService.createTeam's transaction, the
  // moment POST /teams succeeds; never settable any other way. Exposed
  // here (not a new endpoint) so apps/web can read it off the same
  // GET /users/:id call it already makes for its own profile.
  isTeamOrganiser: true,
  // safeguarding/guardian-contact-public-visibility: only ever forwarded
  // (as guardianContact) for a current minor -- see guardianContactFor.
  guardian: { select: { email: true, consentStatus: true } },
  // Decision Log #74 -- the one club this user represents (Leaderboard
  // By-club scope). Read-only here; written only by setRepresentedClub.
  representedClub: { select: { id: true, name: true } },
  // backend/w5-profile-block (B-038, B-035): the owner's own profile content.
  // avatarKey is selected only so the owner mapping can drop it; it is an
  // internal storage detail and never leaves this service.
  bio: true,
  preferredClub: true,
  // Decision Log #904: the catalogue club picked as Preferred Club. Owner only; the id and the
  // club row are read together and the id itself is dropped in toOwnProfile.
  preferredClubId: true,
  preferredClubPage: { select: { id: true, name: true, logoUrl: true } },
  profileCountry: true,
  avatarUrl: true,
  avatarKey: true,
  avatarStatus: true,
  // B-214: the moderator's reason, owner-only -- this select is the OWNER's own profile
  // read; the other-user read (getPublicProfile) never selects it.
  avatarRejectionReason: true,
  // B-196: the cover photo, same rules as the avatar (coverKey is internal).
  coverUrl: true,
  coverKey: true,
  coverStatus: true,
  coverRejectionReason: true,
} as const;

export type GuardianContact = { label: 'Guardian contact'; email: string };

// What a viewer's own avatar looks like to the OWNER: the stored status is
// shown so the owner knows why nobody else can see it yet.
// rejectionReason (B-214, Decision Log #412 item 2): the moderator's reason, present only
// when status is 'rejected', null otherwise. Owner-only: it exists on this type and on no
// type returned for another user.
export type OwnAvatar = {
  // The owner's URL for the picture: the public URL once approved; while pending, rejected or in review a
  // short-lived signed link to the PRIVATE file (never the public address); null if no link could be made.
  url: string | null;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason: string | null;
};

export type PublicProfile = {
  id: string;
  // username if set, else displayName -- the real displayName is not sent.
  publicName: string;
  guardianContact: GuardianContact | null;
  // backend/w5-profile-block (B-082; Decision Log #371, #403 item 17).
  // bio: free text the user wrote, visible to every viewer including for a minor
  // (#371). null when not filled in.
  bio: string | null;
  // The optional PROFILE country (ISO alpha-2), present ONLY if the user filled
  // it in -- never the declared or derived safeguarding country, so a minor's
  // country is visible only if the minor entered it. null otherwise (the client
  // shows no country line at all).
  country: string | null;
  // Only an 'approved' avatar is ever served to another user, and only once its file is in the public prefix
  // (profile-image.util.ts). The automatic image check (B-036) is what approves and publishes it; until then this
  // is null for every viewer, the owner included (the owner's own profile read carries a signed link instead).
  // Decision Log #934: also null on the minimal private card (a private profile shows the default silhouette);
  // decided by visibleProfilePictureUrl, the rule the picture on posts, comments, rosters and winners shares.
  avatarUrl: string | null;
  // B-196: same rule for the cover photo -- only an 'approved' cover is served
  // to another viewer, so today this is null for everyone but the owner's view.
  coverUrl: string | null;
  // Per-viewer state the page needs on first paint (the #153 / #224 precedent):
  // does the viewer already follow this user, and has the viewer blocked them.
  // viewerHasBlocked is safe to return: a user who is blocked by the target
  // never gets this far (they receive the not-found response instead).
  isFollowing: boolean;
  // The viewer (an adult) has asked to follow this person (under 18) and the answer has not been a follow: the
  // request is waiting, or was declined less than 30 days ago (a decline looks the same as a wait). Always false
  // when isFollowing is true and for the viewer's own profile.
  followRequested: boolean;
  viewerHasBlocked: boolean;
  // sprint-6/muted-accounts-list: has the viewer muted this person (notifications only; not a block).
  viewerHasMuted: boolean;
  // backend/b060-public-profile-toggle (B-060). isPrivate is true ONLY when the viewer is NOT allowed to see the
  // owner's content: the owner turned the Public profile toggle off and the viewer is neither the owner nor a
  // follower. In that case this is a MINIMAL CARD: id, publicName, isPrivate, viewerFollows (and the
  // other per-viewer flags) are real; bio, country, coverUrl and guardianContact are null; avatarUrl is the approved picture (Decision Log #935, as before #934) (and no post, list or
  // count is reachable through any route). viewerFollows is the same value as isFollowing, named for the card
  // (kept alongside it so existing readers do not break). A viewer who follows the owner, the owner themself and
  // everyone looking at a public (or under-18) profile get isPrivate: false and the full card.
  isPrivate: boolean;
  viewerFollows: boolean;
};

// The follow-request rule (waiting, or declined less than 30 days ago) lives in follow-request-state.util.ts so the
// feed and clubs services can use it without importing this service. Re-exported so every existing import keeps working.
export { followRequestStillCounts };

// safeguarding/guardian-contact-public-visibility (legal-copy Part C row
// 32): a minor's guardian's email is shown on their profile to people who follow them or have asked to (Decision Log #1063),
// because a minor cannot send/receive ordinary DMs and this is the only
// route for anyone to reach them. Applies to every current minor (<18),
// not only under-16s. It stops showing at 18: `isMinor` is the stored flag
// (flipped by the daily age-reclassification sweep), and the DOB is also
// checked here so the contact disappears on the birthday itself rather
// than up to ~24h later. Guardian rows are kept after 18 (consent history)
// so the row's existence alone must never drive visibility.
function guardianContactFor(
  isMinor: boolean,
  guardian: { email: string } | null,
  dateOfBirth: Date | null,
): GuardianContact | null {
  if (!isMinor || !guardian) return null;
  if (dateOfBirth && calculateAge(dateOfBirth) >= 18) return null;
  return { label: 'Guardian contact', email: guardian.email };
}

export type OwnProfile = {
  id: string;
  email: string;
  phone: string | null;
  displayName: string;
  username: string | null;
  // What OTHER users see for this account (username, else displayName).
  publicName: string;
  dateOfBirth: Date | null;
  isMinor: boolean;
  role: string;
  verificationStatus: string;
  createdAt: Date;
  clubAffiliationId: string | null;
  isTeamOrganiser: boolean;
  isUnder16: boolean;
  // Present ONLY for a current minor (isMinor, under 18 by DOB), `null`
  // otherwise -- see guardianContactFor. `email` is the GUARDIAN's
  // address, never the minor's own; `label` makes that unambiguous. The
  // same shape is shown via getPublicProfile to a follower or someone who has asked to follow.
  guardianContact: GuardianContact | null;
  representedClub: { id: string; name: string } | null;
  // backend/w5-profile-block: the owner's own profile content. The preferred club is
  // held for the owner only (not exposed on the other-user profile).
  bio: string | null;
  // LEGACY free text (Decision Log #904). Returned only while no catalogue club is chosen.
  preferredClub: string | null;
  // The catalogue club chosen as Preferred Club (#904): id, name and badge, or null.
  preferredClubPage: { id: string; name: string; logoUrl: string | null } | null;
  profileCountry: string | null;
  avatar: OwnAvatar | null;
  // B-196: the owner's cover photo with its review status (same shape as avatar).
  cover: OwnAvatar | null;
  // B-027 / B-030: same onboarding state the login response carries (see
  // AuthUserSummary), so a page load with an existing session routes the same
  // way a fresh login does -- including a restricted-pending minor, who must
  // land on the Restricted Pending page on EVERY visit, not only on login.
  profileComplete: boolean;
  guardianConsentStatus: GuardianConsentState;
  nextStep: OnboardingNextStep;
  // The two numbers on the Bants profile card (additive; only GET /users/:id fills them). They count the same
  // people GET /users/:id/followers and /following list for the owner (active accounts, no blocks either way).
  // Absent on a PATCH response, which does not recount.
  followerCount?: number;
  followingCount?: number;
};

type OwnProfileRow = Omit<
  OwnProfile,
  'guardianContact' | 'dateOfBirth' | 'publicName' | 'profileComplete' | 'guardianConsentStatus' | 'nextStep' | 'avatar' | 'cover' | 'followerCount' | 'followingCount'
> & {
  dateOfBirth: string | null; // ciphertext
  guardian: { email: string; consentStatus: string } | null;
  preferredClubId: string | null;
  avatarUrl: string | null;
  avatarKey: string | null;
  avatarStatus: string | null;
  avatarRejectionReason: string | null;
  coverUrl: string | null;
  coverKey: string | null;
  coverStatus: string | null;
  coverRejectionReason: string | null;
};

export interface RepresentedClubResult {
  representedClub: { id: string; name: string } | null;
}

// The reason is surfaced only for a 'rejected' image (the CHECK constraint guarantees it is
// null otherwise; this keeps the API honest even if a row were ever written around it).
function toOwnImage(url: string | null, status: string | null, reason: string | null, hasImage: boolean): OwnAvatar | null {
  // hasImage: the row has a stored picture. `url` is what the OWNER may use to see it (the public URL once
  // approved, otherwise a short-lived signed link; ProfileImageViewService), or null if no link could be made.
  if (!hasImage || !status) return null;
  return {
    url,
    status: status as OwnAvatar['status'],
    rejectionReason: status === 'rejected' ? reason : null,
  };
}

function toOwnProfile(
  {
    guardian,
    dateOfBirth,
    preferredClubId: _preferredClubId,
    avatarUrl,
    avatarKey: _avatarKey,
    avatarStatus,
    avatarRejectionReason,
    coverUrl,
    coverKey: _coverKey,
    coverStatus,
    coverRejectionReason,
    ...rest
  }: OwnProfileRow,
  dob: DobEncryptionService,
  ownerUrls: { avatar: string | null; cover: string | null },
): OwnProfile {
  void _preferredClubId; // the club travels as preferredClubPage, never as a bare id
  void _avatarKey; // internal storage key, never returned
  void _coverKey; // internal storage key, never returned
  const plainDob = dob.decryptNullable(dateOfBirth);
  return {
    ...rest,
    // Legacy text only while no catalogue club is chosen (#904): once one is, the text is not shown.
    preferredClub: rest.preferredClubPage ? null : rest.preferredClub,
    avatar: toOwnImage(ownerUrls.avatar, avatarStatus, avatarRejectionReason, Boolean(avatarUrl)),
    cover: toOwnImage(ownerUrls.cover, coverStatus, coverRejectionReason, Boolean(coverUrl)),
    ...deriveOnboardingState({
      isMinor: rest.isMinor,
      guardianConsentStatus: guardian?.consentStatus,
      verificationStatus: rest.verificationStatus,
      username: rest.username,
    }),
    publicName: resolvePublicName(rest),
    dateOfBirth: plainDob,
    guardianContact: guardianContactFor(rest.isMinor, guardian, plainDob),
  };
}

// The ONLY place request-body fields become a Prisma `data` object for
// this update. An explicit allowlist, not `{ ...dto }` — even if
// UpdateUserDto or the global ValidationPipe were ever loosened upstream,
// this function structurally cannot forward isMinor, role,
// verificationStatus, or any other field to Prisma, because it never
// reads them off `dto` in the first place.
function toUpdateData(dto: UpdateUserDto): {
  displayName?: string;
  phone?: string;
  bio?: string | null;
  preferredClub?: string | null;
  preferredClubId?: string | null;
  profileCountry?: string | null;
} {
  const data: {
    displayName?: string;
    phone?: string;
    bio?: string | null;
    preferredClub?: string | null;
    preferredClubId?: string | null;
    profileCountry?: string | null;
  } = {};
  if (dto.displayName !== undefined) data.displayName = dto.displayName;
  if (dto.phone !== undefined) data.phone = dto.phone;
  // backend/w5-profile-block (B-038): free-text profile content. Trimmed; null or
  // whitespace-only CLEARS the field (unlike the username, these may be removed).
  // The sensitive-content screen runs in updateOwnProfile BEFORE this is used.
  if (dto.bio !== undefined) data.bio = dto.bio === null || dto.bio.trim() === '' ? null : dto.bio.trim();
  // The LEGACY free text is read-only: no client can write it (Decision Log #910; the DTO has no
  // such property). Decision Log #904: the Preferred Club is a catalogue pick. Picking a club or
  // removing it (null or blank) also clears the LEGACY free text, the one moment it is allowed to go.
  // The id's existence in the catalogue is checked in updateOwnProfile before this is used.
  if (dto.preferredClubId !== undefined) {
    const id = dto.preferredClubId === null ? '' : dto.preferredClubId.trim();
    data.preferredClubId = id === '' ? null : id;
    data.preferredClub = null;
  }
  // The optional profile country (#403 item 17): validated against the ISO list,
  // stored upper-case, null/blank clears. NEVER touches declaredCountry /
  // derivedCountry (the safeguarding country).
  if (dto.profileCountry !== undefined) data.profileCountry = normaliseProfileCountry(dto.profileCountry);
  // `username` is deliberately NOT forwarded from here: it needs the rules,
  // revoked-handle and cooldown checks and an optimistic lock, so
  // UsersService.updateOwnProfile handles it explicitly (B-031/B-032).
  return data;
}

// Minimal shape for a follower/followee entry on GET /users/:id/followers
// and GET /users/:id/following. Same {id, displayName}-only discipline
// FeedService's POST_AUTHOR_SELECT already established for "what any
// other user sees about someone else" -- deliberately re-declared here
// rather than imported, per this PR's own brief: POST_AUTHOR_SELECT is a
// private, unexported const in feed.service.ts, not reasonably
// importable across modules, so it's duplicated field-for-field instead
// of reaching for a broader User select. No isMinor, email, phone,
// dateOfBirth, verificationStatus, or passwordHash ever leaves Postgres
// via this select.
const FOLLOW_USER_SELECT = {
  id: true,
  ...PUBLIC_NAME_SELECT,
} as const;

// The follower/following lists also read isMinor, so the daily count of different under-18 people shown to an adult can
// be applied (minors-seen-filter.util.ts). It is never returned: toPublicUser keeps only id and publicName.
const FOLLOW_LIST_USER_SELECT = {
  ...FOLLOW_USER_SELECT,
  isMinor: true,
} as const;

// What a client receives: { id, publicName } (see public-name.util.ts).
export type FollowUser = { id: string; publicName: string };

// followUser's answer. A request to an account under 18 is { following: false, requested: true }.
export type FollowResult = { following: true } | { following: false; requested: true };

export interface FollowPage {
  items: FollowUser[];
  nextCursor: string | null;
}

// getFollowers/getFollowing, the follower and following counts and the suggested-people list all use the one rule
// in visible-author.ts for who may appear: an active account that is not a minor without confirmed guardian consent.
// A list and its count read the same filter, so they agree. Reactivation or confirmed consent brings an entry back
// with no backfill.
const VISIBLE_FOLLOW_ENTRY_FILTER: Prisma.UserWhereInput = visibleAuthorWhere();

function visibleFollowEntry(viewerId?: string): Prisma.UserWhereInput {
  return viewerId ? { AND: [VISIBLE_FOLLOW_ENTRY_FILTER, notBlockedWith(viewerId)] } : VISIBLE_FOLLOW_ENTRY_FILTER;
}

export interface SuggestedUsersResult {
  items: FollowUser[];
}

// The columns behind GET/PATCH /users/me/settings. isMinor is read only to turn a NULL readReceipts into its age
// default (effectiveReadReceipts); it is never returned.
const OWN_SETTINGS_SELECT = {
  dmPermission: true,
  mediaSensitive: true,
  readReceipts: true,
  isProfilePublic: true,
  isMinor: true,
} as const;

function toUserSettings(row: {
  dmPermission: string;
  mediaSensitive: boolean;
  readReceipts: boolean | null;
  isProfilePublic: boolean;
  isMinor: boolean;
}): UserSettings {
  return {
    dmPermission: row.dmPermission as DmPermission,
    mediaSensitive: row.mediaSensitive,
    readReceipts: effectiveReadReceipts(row.readReceipts, row.isMinor),
    isProfilePublic: effectiveProfilePublic(row.isProfilePublic, row.isMinor),
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dobEncryption: DobEncryptionService,
    private readonly usernamePolicy: UsernamePolicyService,
    // B-036: turns a stored picture into the URL its OWNER may use (the public URL once approved, otherwise a signed
    // link to the private file). Optional so a spec that builds this service without it keeps its shape; the module
    // always provides it. Without it a picture that is not approved has url null.
    @Optional() private readonly images?: ProfileImageViewService,
    // Follow pacing (follow-pacing.service.ts). Optional only so the specs that build this service without it keep
    // their shape; the module always provides it, and without it a follow is not paced.
    @Optional() private readonly followPacing?: FollowPacingService,
    // W2-D: the two brakes on showing another person's guardian contact (guardian-contact-gate.service.ts). Optional so a
    // spec that builds this service without it keeps its shape; the module always provides it. Without it no guardian
    // contact is ever shown to another viewer (fail closed).
    @Optional() private readonly guardianContactGate?: GuardianContactGate,
    // The daily count of different under-18 people one adult is shown through other people's follower and following
    // lists (minors-seen-gate.service.ts). Optional so a spec that builds this service without it keeps its shape; the
    // module always provides it. Without it no under-18 person is listed to an adult in those lists (fail closed).
    @Optional() private readonly minorsSeenGate?: MinorsSeenGate,
  ) {}

  // The owner's picture URLs for a profile row. See ProfileImageViewService.
  private async ownerUrls(row: OwnProfileRow): Promise<{ avatar: string | null; cover: string | null }> {
    const resolve = async (url: string | null, key: string | null, status: string | null): Promise<string | null> => {
      if (this.images) return this.images.ownerUrl({ url, key, status });
      // No view service: only an approved picture has a URL we can stand behind.
      return status === 'approved' ? url : null;
    };
    const [avatar, cover] = await Promise.all([
      resolve(row.avatarUrl, row.avatarKey, row.avatarStatus),
      resolve(row.coverUrl, row.coverKey, row.coverStatus),
    ]);
    return { avatar, cover };
  }

  async getOwnProfile(userId: string): Promise<OwnProfile> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: OWN_PROFILE_SELECT,
    });
    if (!user) {
      // A valid 15-minute access token for a since-deleted account is a
      // real (if rare) case, not a hypothetical — the token itself
      // can't know the account is gone.
      throw new NotFoundException('User not found');
    }
    const [urls, followerCount, followingCount] = await Promise.all([
      this.ownerUrls(user),
      // Two COUNTs with the same filters as the list endpoints, so the number and the list agree.
      this.prisma.follow.count({
        where: { followeeId: userId, follower: { is: visibleFollowEntry(userId) } },
      }),
      this.prisma.follow.count({
        where: { followerId: userId, followee: { is: visibleFollowEntry(userId) } },
      }),
    ]);
    return { ...toOwnProfile(user, this.dobEncryption, urls), followerCount, followingCount };
  }

  // GET /users/:id/public-profile -- the profile card any authenticated
  // viewer may read. Deliberately tiny: id, displayName and (for a current
  // minor) the labelled guardian contact; nothing else about the user.
  // Visibility mirrors assertFollowGraphVisible: a non-active account and
  // a restricted-pending minor (consent not confirmed) are a 404, never a
  // 200/403 that confirms they exist. Fresh Postgres read every call.
  //
  // backend/w5-profile-block (B-082 backend leg, B-039; #371, #396, #403 item
  // 17, #404 item 8, #406 item 12). Adds bio, the OPTIONAL profile country, the
  // avatar (approved only) and the viewer's own follow/block state.
  //   - Block: if the TARGET has blocked the VIEWER, the answer is the SAME 404
  //     'User not found' a non-existent profile gets -- same class, same body,
  //     same status -- so nothing reveals the block. The block read runs for
  //     every call (in parallel with the user read), so the not-found paths do
  //     the same work. The viewer's OWN block of the target does not hide the
  //     profile (they must be able to reach it to unblock); it is reported as
  //     viewerHasBlocked.
  //   - Block applies on top of the age rules: the restricted-pending / non-active
  //     404s below are decided first, exactly as before (#404 item 11).
  //   - Country: profileCountry only. The safeguarding country is never selected.
  //   - Preferred club is NOT exposed (not in the #371 list; OPEN).
  async getPublicProfile(userId: string, viewerId: string): Promise<PublicProfile> {
    const isSelf = userId === viewerId;
    const [user, blockRows, followRow, muteRow, requestRow] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          ...PUBLIC_NAME_SELECT,
          dateOfBirth: true,
          isMinor: true,
          accountStatus: true,
          isProfilePublic: true,
          guardian: { select: { email: true, consentStatus: true } },
          bio: true,
          profileCountry: true,
          avatarUrl: true,
          avatarKey: true,
          avatarStatus: true,
          coverUrl: true,
          coverKey: true,
          coverStatus: true,
        },
      }),
      isSelf
        ? Promise.resolve([] as Array<{ blockerId: string; blockedId: string }>)
        : this.prisma.block.findMany({
            where: blockedPairWhere(viewerId, userId),
            select: { blockerId: true, blockedId: true },
          }),
      isSelf
        ? Promise.resolve(null)
        : this.prisma.follow.findUnique({
            where: { followerId_followeeId: { followerId: viewerId, followeeId: userId } },
            select: { id: true },
          }),
      isSelf
        ? Promise.resolve(null)
        : this.prisma.mute.findUnique({
            where: { muterId_mutedId: { muterId: viewerId, mutedId: userId } },
            select: { id: true },
          }),
      isSelf
        ? Promise.resolve(null)
        : this.prisma.followRequest.findUnique({
            where: { requesterId_targetId: { requesterId: viewerId, targetId: userId } },
            select: { status: true, decidedAt: true },
          }),
    ]);
    if (!user || publicProfileUnavailable(user)) {
      throw new NotFoundException('User not found');
    }
    const relation = relationFromRows(blockRows, viewerId, userId);
    if (relation === 'other_blocked_viewer') {
      throw new NotFoundException('User not found');
    }
    const viewerFollows = followRow !== null;
    const followRequested = !viewerFollows && user.isMinor && followRequestStillCounts(requestRow, new Date());
    // B-060: a profile is private to this viewer when the owner turned the toggle off (an under-18 owner is
    // always effectively public) and the viewer is neither the owner nor a follower. Decided here from the
    // same fresh read as everything else; the shared rule is profile-visibility.util.ts.
    const isPrivate = !effectiveProfilePublic(user.isProfilePublic, user.isMinor) && !isSelf && !viewerFollows;
    // Decision Log #934 / #935: the picture follows the ONE rule every list that draws a picture uses
    // (profile-picture-visibility.util.ts): approved AND published. A private profile keeps showing it on the
    // minimal private card (founder reversal 2026-12-15); only the other card fields are hidden. The same
    // function decides the picture on posts, comments, rosters and contest winners, so this page and those
    // lists cannot disagree.
    const avatarUrl = visibleProfilePictureUrl(user, { blockRelation: relation });
    const coverUrl =
      user.coverStatus === 'approved' && user.coverKey && isPublicProfileKey(user.coverKey) ? user.coverUrl : null;
    // Founder decision 2027-01-01 (Decision Log #1063): another person sees a minor's guardian contact only once they follow the
    // minor or have asked to. followRequested also stays true for a while after a decline, on purpose, so the line
    // disappearing can never tell the person that they were declined.
    const mayAskForContact = isSelf || viewerFollows || followRequested;
    const guardianContact = isPrivate || !mayAskForContact
      ? null
      : guardianContactFor(user.isMinor, user.guardian, this.dobEncryption.decryptNullable(user.dateOfBirth));
    return {
      ...toPublicUser(user),
      // Someone else's guardian contact goes through the two brakes; the owner's own profile does not.
      guardianContact: guardianContact && !isSelf ? await this.guardianContactIfAllowed(viewerId, userId, guardianContact) : guardianContact,
      bio: isPrivate ? null : user.bio,
      country: isPrivate ? null : user.profileCountry,
      avatarUrl,
      coverUrl: isPrivate ? null : coverUrl,
      isFollowing: viewerFollows,
      followRequested,
      viewerHasBlocked: relation === 'viewer_blocked_other',
      viewerHasMuted: muteRow !== null,
      isPrivate,
      viewerFollows,
    };
  }

  // See guardian-contact-gate.service.ts. Reads the viewer fresh from Postgres (verification, username, age of the
  // account), so a change takes effect on the next request. Anything missing means nothing is shown.
  private async guardianContactIfAllowed(
    viewerId: string,
    minorId: string,
    contact: GuardianContact,
  ): Promise<GuardianContact | null> {
    if (!this.guardianContactGate) return null;
    const viewer = await this.prisma.user.findUnique({
      where: { id: viewerId },
      select: { id: true, verificationStatus: true, username: true, createdAt: true, isMinor: true },
    });
    if (!viewer) return null;
    return (await this.guardianContactGate.mayShow(viewer, minorId)) ? contact : null;
  }

  // backend/b061-dm-permission-media-sensitive (B-061; Decision Log #472 (d) and (i)).
  // GET /users/me/settings and PATCH /users/me/settings: the caller's own two privacy
  // settings, always read fresh from Postgres. The id is the token subject (never a path
  // or body value). PATCH is partial; an empty body is a harmless no-op that returns the
  // current values (DEFAULT, founder-veto-able). Both settings only ever TIGHTEN or
  // soften presentation (DM start rule, a blur flag), so no consent or email guard is
  // placed on the route (see write-route-guards.spec.ts).
  async getOwnSettings(userId: string): Promise<UserSettings> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: OWN_SETTINGS_SELECT,
    });
    if (!row) {
      throw new NotFoundException('User not found');
    }
    return toUserSettings(row);
  }

  async updateOwnSettings(userId: string, dto: UpdateUserSettingsDto): Promise<UserSettings> {
    const data: Prisma.UserUpdateInput = {};
    if (dto.dmPermission !== undefined) data.dmPermission = dto.dmPermission;
    if (dto.mediaSensitive !== undefined) data.mediaSensitive = dto.mediaSensitive;
    if (dto.readReceipts !== undefined) data.readReceipts = dto.readReceipts;
    if (dto.isProfilePublic !== undefined) {
      // B-060: an under-18 account cannot change the Public profile toggle (the safeguarding rules decide what
      // is visible about a minor, unchanged). A FRESH read of isMinor, never a token claim. The whole request is
      // refused, so nothing else in the same PATCH is written either.
      const owner = await this.prisma.user.findUnique({ where: { id: userId }, select: { isMinor: true } });
      if (!owner) {
        throw new NotFoundException('User not found');
      }
      if (owner.isMinor) {
        throw new ForbiddenException({
          message: 'This setting is not available for your account.',
          code: PROFILE_VISIBILITY_NOT_AVAILABLE_CODE,
        });
      }
      data.isProfilePublic = dto.isProfilePublic;
    }
    if (Object.keys(data).length === 0) {
      return this.getOwnSettings(userId);
    }
    try {
      const row = await this.prisma.user.update({
        where: { id: userId },
        data,
        select: OWN_SETTINGS_SELECT,
      });
      return toUserSettings(row);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new NotFoundException('User not found');
      }
      throw err;
    }
  }

  // PATCH /users/:id. displayName and phone are plain writes. A USERNAME change
  // goes through the username rules (B-031/B-032, Decision Log #369):
  //   - it can never be cleared by the user (`null` -> 400 username_required): no
  //     account exists without one once it has chosen, and the only way back to
  //     "no username" is an admin revoke (B-033);
  //   - sending the handle the account already has is a no-op, so it never
  //     starts the change cooldown;
  //   - otherwise UsernamePolicyService must allow it (format-level rules, club
  //     names, the revoked-handle bar and 30-day hold, the change cooldown).
  // The write is an optimistic lock on the username + its change timestamp read
  // for the checks, so two concurrent changes cannot both pass the cooldown.
  async updateOwnProfile(userId: string, dto: UpdateUserDto): Promise<OwnProfile> {
    if (dto.username === null) {
      throw new BadRequestException({
        message: "A username can't be removed. You can change it to another one.",
        code: USERNAME_REQUIRED_CODE,
      });
    }

    // B-038 (Decision Log #394 A3, #366): the pre-publication sensitive-content
    // screen runs over the free text being SAVED (the bio). A flagged
    // value is refused with a 422 and NOTHING is written (including the other
    // fields of the same request); the client shows an inline 'please rephrase'
    // state on the named field. Only the field NAMES and categories are returned,
    // never the text. Unlike Grassroots there is no 'share anyway' confirmation
    // and no auto-logged Report: the decision wording is 'please rephrase', and
    // whether an override or a moderation report exists is OPEN
    // (docs/backend-w5-report.md).
    // A catalogue pick (preferredClubId) is not free text and is not screened (#904); the legacy
    // preferredClub text can no longer be sent (#910), so only the bio is screened here.
    const flags = screenSensitiveContent({ bio: dto.bio });
    if (flags.length > 0) {
      throw new UnprocessableEntityException({
        statusCode: 422,
        error: 'Unprocessable Entity',
        code: SENSITIVE_PROFILE_REPHRASE_CODE,
        message: 'Please rephrase this. It looks like it may mention something sensitive about someone.',
        flaggedFields: flags,
      });
    }

    const data: Prisma.UserUncheckedUpdateManyInput = toUpdateData(dto);
    // Decision Log #904: an id that is not a catalogue club is refused, and nothing is saved.
    // CH-H57: a DISABLED club is not in the catalogue for a new pick, so it is refused the same way. Sending back the
    // club the profile already has (a person who picked it before it was disabled) is not a new pick and still saves.
    if (typeof data.preferredClubId === 'string') {
      const club = await this.prisma.clubPage.findFirst({
        where: {
          id: data.preferredClubId,
          OR: [{ disabledAt: null }, { preferredBy: { some: { id: userId } } }],
        },
        select: { id: true },
      });
      if (!club) {
        throw new BadRequestException({
          message: "That club isn't in the list. Choose one from the list.",
          code: PREFERRED_CLUB_UNKNOWN_CODE,
        });
      }
    }
    let lock: { username: string | null; usernameChangedAt: Date | null } | null = null;

    if (dto.username !== undefined) {
      const current = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { username: true, usernameChangedAt: true, displayName: true, email: true, dateOfBirth: true },
      });
      if (!current) {
        throw new NotFoundException('User not found');
      }
      const candidate = dto.username.toLowerCase();
      if (candidate !== current.username) {
        await this.usernamePolicy.assertAssignable({
          userId,
          candidate,
          current: current.username,
          usernameChangedAt: current.usernameChangedAt,
          owner: {
            displayName: current.displayName,
            email: current.email,
            dateOfBirth: this.dobEncryption.decryptNullable(current.dateOfBirth),
          },
        });
        data.username = candidate;
        // Only a change FROM a value starts the cooldown (see schema comment).
        if (current.username !== null) data.usernameChangedAt = new Date();
        lock = { username: current.username, usernameChangedAt: current.usernameChangedAt };
      }
    }

    try {
      if (lock) {
        const result = await this.prisma.user.updateMany({ where: { id: userId, ...lock }, data });
        if (result.count === 0) {
          throw new ConflictException('Your profile changed while this was being saved. Please try again.');
        }
        return await this.getOwnProfile(userId);
      }
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data,
        select: OWN_PROFILE_SELECT,
      });
      return toOwnProfile(updated, this.dobEncryption, await this.ownerUrls(updated));
    } catch (err) {
      // The only unique column this update can write is username. Racing
      // claims on the same name lose here with a clean 409, never a 500.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('That username is already taken');
      }
      throw err;
    }
  }

  // Shared existence check for the four follow endpoints below, mirroring
  // FeedService.assertPostExists's exact shape/intent: "does :id
  // reference a real User" is the first move for follow/unfollow/
  // followers/following, and a well-formed but non-existent id must 404,
  // never a raw FK violation surfaced as 400/500.
  private async assertUserExists(userId: string, viewerId?: string): Promise<void> {
    // The same single visibility read follow uses: a person the caller cannot see (missing, not active, a minor
    // without confirmed consent, or someone who has blocked the caller) is the same 404. Unfollowing stays open to
    // someone the caller blocked (the caller can see them).
    await assertUserVisibleOrNotFound(this.prisma, userId, 'User not found', {
      viewerId,
      block: 'other_blocked_viewer',
    });
  }

  // B-039 (Decision Log #396, #404 item 11): follow = a social action, so a block
  // in either direction stops it, and a block never reveals itself.
  //   - the followee has blocked the follower -> the SAME 404 'User not found' a
  //     non-existent user gets (the existence read and the block read run
  //     together for every call, so the two paths do the same work);
  //   - the follower has blocked the followee -> 403 with a code only the blocker
  //     can ever receive ("Unblock them to do that").
  private async assertUserExistsAndNotBlocked(callerId: string, otherId: string): Promise<{ isMinor: boolean }> {
    const [user, blockRows] = await Promise.all([
      this.prisma.user.findUnique({
        where: visibleUserWhere(otherId, { viewerId: callerId, block: 'other_blocked_viewer' }),
        select: { id: true, isMinor: true },
      }),
      this.prisma.block.findMany({
        where: blockedPairWhere(callerId, otherId),
        select: { blockerId: true, blockedId: true },
      }),
    ]);
    assertVisibleOrNotFound(user, 'User not found');
    const relation = relationFromRows(blockRows, callerId, otherId);
    // The read above already leaves out someone who blocked the caller; the rows are checked too, so the answer does
    // not depend on which of the two reads saw the block first.
    if (relation === 'other_blocked_viewer') throw new NotFoundException('User not found');
    if (relation === 'viewer_blocked_other') {
      throw new ForbiddenException({ message: YOU_BLOCKED_THIS_USER_MESSAGE, code: YOU_BLOCKED_THIS_USER_CODE });
    }
    return { isMinor: user.isMinor };
  }

  // Existence + safeguarding visibility check for getFollowers/getFollowing
  // ONLY -- revisits Decision Log #31 (users/README.md point 2, "followers/
  // following public-scope reasoning"), does not override it. #31 reasoned
  // entirely from product parity with mainstream social apps and checked
  // only whether Section 8.3 step 5's *enumerated* restricted-pending list
  // named followers/following specifically (it doesn't) -- it never
  // cross-checked against Section 8.3's broader principle that a minor's
  // profile shouldn't be visible outside the guardian relationship before
  // consent is recorded. This closes that gap: a restricted-pending
  // minor's social graph (:id as the TARGET, not the caller) is hidden
  // entirely, regardless of who's asking -- see users/README.md's
  // "followers/following restricted-pending gap" section for the full
  // options considered and why this is the conservative default.
  //
  // Deliberately NOT GuardianConsentGuard -- that guard reads
  // request.user (the CALLER) to decide what the caller may do; this
  // check is the opposite direction, reading whether the :id in the URL
  // (the TARGET, who may not be the caller at all) is a restricted-
  // pending minor whose social graph shouldn't be exposed. Mirrors
  // GuardianConsentGuard's own isMinor -> Guardian.consentStatus read
  // pattern and Section 5.7's fresh-read-from-Postgres discipline, but a
  // guard can't express "check the route param's owner," only "check the
  // authenticated caller," so this is a service-level check instead.
  //
  // A restricted-pending target is treated identically to a non-existent
  // one (NotFoundException, not a distinct 403) -- the target's social
  // graph edges don't exist from the caller's point of view, matching
  // this codebase's established "hide via 404, never a silent 200/403
  // that confirms a restricted account exists" convention (e.g.
  // GuardianConsentController's own "no Guardian row" 404).
  //
  // B-039: when a `viewerId` is given and the TARGET has blocked the viewer, the
  // target's graph is the same 404 as a non-existent user (their profile is "not
  // found" to the viewer, #404 item 8). The viewer's own block of the target does
  // not hide it (they can still reach the profile to unblock).
  private async assertFollowGraphVisible(userId: string, viewerId?: string): Promise<void> {
    const [user, blockedViewer] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, isMinor: true, accountStatus: true, isProfilePublic: true },
      }),
      viewerId && viewerId !== userId
        ? this.prisma.block.findFirst({
            where: { blockerId: userId, blockedId: viewerId },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (blockedViewer) {
      throw new NotFoundException('User not found');
    }
    // B-060 (founder decision 2026-11-08): the follower and following LISTS of a private (followers-only)
    // profile are hidden from anyone who is not the owner or a follower -- the same 404 a missing user gets,
    // this method's established "hide via 404" convention. An under-18 target is always effectively public.
    // The viewer being the target themself is the owner's own view.
    // The follow lookup runs only for a private target (a public one needs no follow check).
    if (!effectiveProfilePublic(user.isProfilePublic, user.isMinor) && viewerId !== userId) {
      const viewerFollows = viewerId
        ? await this.prisma.follow.findUnique({
            where: { followerId_followeeId: { followerId: viewerId, followeeId: userId } },
            select: { id: true },
          })
        : null;
      if (viewerFollows === null) {
        throw new NotFoundException('User not found');
      }
    }
    // sprint-2/account-deactivation-backend (Decision Log #221): a
    // deactivated (or pending_deletion) TARGET's social graph is hidden
    // entirely, same 404-not-403 treatment as a restricted-pending minor
    // below and a non-existent user above — a deactivated account's
    // profile is not browsable while it's in that state. Checked before
    // the minor branch because it applies regardless of age.
    if (user.accountStatus !== 'active') {
      throw new NotFoundException('User not found');
    }
    if (!user.isMinor) {
      return;
    }

    // Guardian.minorUserId is @unique (prisma/schema.prisma) -- at most
    // one Guardian row per minor.
    const guardian = await this.prisma.guardian.findUnique({
      where: { minorUserId: userId },
      select: { consentStatus: true },
    });
    if (guardian?.consentStatus === 'confirmed') {
      return;
    }

    throw new NotFoundException('User not found');
  }

  // PATCH /users/:id/represented-club (Decision Log #74). A non-null clubId
  // must be one of the caller's own club memberships (ClubPage.members) —
  // checked here, not in the DTO, because it needs a database read. Any
  // other club id (not joined, or non-existent) is a 400, not a 404: the
  // caller named a club as an input they can't use. null is valid and
  // unrepresents the club. Same shape as BanterService.updateRoomStatus:
  // validate, write, return the resulting view.
  async setRepresentedClub(userId: string, clubId: string | null): Promise<RepresentedClubResult> {
    if (clubId !== null) {
      const membership = await this.prisma.clubPage.findFirst({
        where: { id: clubId, members: { some: { id: userId } } },
        select: { id: true },
      });
      if (!membership) {
        throw new BadRequestException('You can only represent a club you have joined');
      }
      // CH-H57: a disabled club cannot be newly chosen as the represented club. Someone already representing it keeps
      // it, and re-sending the same id stays a no-op.
      const chosen = await this.prisma.clubPage.findFirst({
        where: { id: clubId, OR: [{ disabledAt: null }, { representedBy: { some: { id: userId } } }] },
        select: { id: true },
      });
      if (!chosen) {
        throw new NotFoundException('Club not found');
      }
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { representedClubId: clubId },
      select: { representedClub: { select: { id: true, name: true } } },
    });
    return { representedClub: updated.representedClub };
  }

  // POST /users/:id/follow. followerId is the caller (from the verified
  // JWT), followeeId is :id. Self-follow is a business rule, not an auth
  // check -- rejected with 400 here, the same "cross-field/business
  // rules belong in the service layer" precedent FeedService.createPost
  // established for its clubPageId/banterRoomId mutual-exclusivity check.
  //
  // Idempotency mirrors FeedService.likePost exactly: Follow.@@unique
  // ([followerId, followeeId]) backs a P2002-on-duplicate-create being
  // caught and treated as success, not a 500. The Follow row's creation
  // and the recipient's Notification row are written inside the same
  // interactive transaction (see users/README.md's payloadRefId
  // convention) -- if the Follow create throws P2002, the Notification
  // create never runs, so a repeat follow can never produce a duplicate
  // Notification. type: 'follow' (matching Notification.type's
  // documented enum in schema.prisma exactly), payloadRefId: the
  // follower's own userId, so the recipient's client can resolve "who
  // followed me" from the notification alone.
  //
  // Order of work (W2-B):
  //   1. Self-follow: 400.
  //   2. The caller's own account row (age of the account, whether it is a minor).
  //   3. Pacing: read the caller's two counters and, at or over either limit, a 429 with the same words whoever the
  //      target is. This runs BEFORE the target is looked at, and every kind of follow counts the same, so the answer
  //      says nothing about the target.
  //   4. The one visibility read for the target (missing, blocked either way, closed or restricted: the same 404).
  //   5. An adult following a CURRENT minor becomes a follow request the minor approves; everything else is a follow
  //      as before. Someone who already follows keeps following (existing followers stay approved).
  // A follow or a request that is actually created takes a slot from the pacing counters (atomically, inside the
  // transaction, after the row exists); pressing Follow on someone already followed or already requested creates
  // nothing and counts nothing.
  async followUser(followerId: string, followeeId: string): Promise<FollowResult> {
    if (followerId === followeeId) {
      throw new BadRequestException('You cannot follow yourself');
    }
    const follower = await this.prisma.user.findUnique({
      where: { id: followerId },
      select: { createdAt: true, isMinor: true, role: true },
    });
    if (!follower) {
      throw new NotFoundException('User not found');
    }
    // Staff accounts are not paced.
    const paced = this.followPacing && follower.role !== 'admin' ? this.followPacing : null;
    if (paced) await paced.assertUnderLimits(followerId, follower.createdAt);

    const target = await this.assertUserExistsAndNotBlocked(followerId, followeeId);

    if (!follower.isMinor && target.isMinor) {
      return this.requestToFollow(followerId, followeeId, follower.createdAt, paced);
    }

    let ticket = null as FollowPacingTicket | null;
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.follow.create({ data: { followerId, followeeId } });
        // The Follow row exists, so this is a new follow: take a pacing slot. Over the limit now (another request took
        // the last slot first): the same 429, and the transaction rolls back.
        if (paced) ticket = await paced.reserve(followerId, follower.createdAt);
        // B-197: no new Notification where the pair has a Block (the follow itself is
        // refused earlier for a blocked pair; this keeps the rule in one place).
        // B-062: then the recipient's notification preferences (the Block rule above stays first).
        if (
          !(await hasBlockBetween(tx, followerId, followeeId)) &&
          (await shouldCreateNotification(tx, followeeId, followerId, 'follow')) &&
          // Follow, unfollow, follow again: one notification per (follower, person) in 24 hours.
          !(await notifiedWithinChurnWindow(tx, followeeId, 'follow', followerId, null))
        ) {
          await tx.notification.create({
            data: { userId: followeeId, type: 'follow', payloadRefId: followerId },
          });
        }
        // B-094 (Decision Log #382): a follow earns no points.
      });
    } catch (err) {
      // The follow did not complete: give a taken slot back.
      if (ticket && paced) await paced.release(ticket);
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
        throw err;
      }
      // Already following -- idempotent success, no duplicate Follow row
      // and (because the create never got this far) no duplicate
      // Notification either, and (because the slot is taken only after the create) nothing counted.
    }

    return { following: true };
  }

  // An adult asking to follow an account under 18. Answers { following: false, requested: true } for a new request,
  // for one already waiting, and for one declined less than 30 days ago (the three look the same). Someone who
  // already follows stays following.
  private async requestToFollow(
    requesterId: string,
    targetId: string,
    requesterCreatedAt: Date,
    paced: FollowPacingService | null,
  ): Promise<FollowResult> {
    const [existingFollow, existingRequest] = await Promise.all([
      this.prisma.follow.findUnique({
        where: { followerId_followeeId: { followerId: requesterId, followeeId: targetId } },
        select: { id: true },
      }),
      this.prisma.followRequest.findUnique({
        where: { requesterId_targetId: { requesterId, targetId } },
        select: { id: true, status: true, decidedAt: true },
      }),
    ]);
    // Existing followers stay approved: no re-approval.
    if (existingFollow) return { following: true };
    if (existingRequest && followRequestStillCounts(existingRequest, new Date())) {
      return { following: false, requested: true };
    }

    let ticket = null as FollowPacingTicket | null;
    try {
      await this.prisma.$transaction(async (tx) => {
        if (existingRequest) {
          // Declined 30 or more days ago, or approved earlier and since unfollowed: asking again starts a new request.
          await tx.followRequest.update({
            where: { id: existingRequest.id },
            data: { status: 'pending', decidedAt: null, createdAt: new Date() },
          });
        } else {
          await tx.followRequest.create({ data: { requesterId, targetId } });
        }
        if (paced) ticket = await paced.reserve(requesterId, requesterCreatedAt);
        // One notification for the minor, at most one per requester per 24 hours, and their notification options apply.
        if (
          !(await hasBlockBetween(tx, requesterId, targetId)) &&
          (await shouldCreateNotification(tx, targetId, requesterId, 'follow_request')) &&
          !(await notifiedWithinChurnWindow(tx, targetId, 'follow_request', requesterId, null))
        ) {
          await tx.notification.create({
            data: { userId: targetId, type: 'follow_request', payloadRefId: requesterId },
          });
        }
      });
    } catch (err) {
      if (ticket && paced) await paced.release(ticket);
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
        throw err;
      }
      // Two presses at once: the other one created it. Same answer, nothing counted here.
    }
    return { following: false, requested: true };
  }

  // DELETE /users/:id/follow. Symmetric idempotency to unlikePost: no
  // Follow row for this (followerId, followeeId) pair is a no-op
  // success, not a 404 -- "you don't follow this user" and "you
  // successfully ensured you don't follow this user" are the same
  // observable end state. Self-unfollow is rejected the same way
  // self-follow is (400) -- stated once in this PR's brief for both
  // verbs together, and there is genuinely no Follow row a self-follow
  // rejection could ever have allowed to exist, so this is a consistency
  // choice, not a behavior change from the P2025-idempotent path it would
  // otherwise fall into.
  //
  // No Notification on unfollow, on purpose -- removing an action isn't
  // performing one; only followUser (and likePost/addComment in
  // FeedService) create Notification rows.
  async unfollowUser(followerId: string, followeeId: string): Promise<{ following: false }> {
    if (followerId === followeeId) {
      throw new BadRequestException('You cannot unfollow yourself');
    }
    await this.assertUserExists(followeeId, followerId);

    try {
      await this.prisma.follow.delete({ where: { followerId_followeeId: { followerId, followeeId } } });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025')) {
        throw err;
      }
      // Wasn't following -- idempotent success.
    }
    // Pressing Follow again on someone who has not answered a request cancels it. A DECLINED request stays as it is,
    // so unfollowing cannot be used to clear the 30-day wait.
    await this.prisma.followRequest.deleteMany({ where: { requesterId: followerId, targetId: followeeId, status: 'pending' } });

    return { following: false };
  }

  // GET /users/:id/followers -- users who follow :id (Follow rows where
  // followeeId = :id, each entry is the follower). NOT self-scoped -- see
  // users/README.md's "followers/following public-scope reasoning" for
  // the full argument; short version: this is standard public social
  // graph data on every platform this product is modeled after, and
  // nothing in Section 8.3 step 5's *enumerated* restricted-pending list
  // or Section 5.7 restricts it by name.
  //
  // sprint-2/followers-scope-fix: that public-scope conclusion (Decision
  // Log #31) is revisited, not overridden, for one specific case -- a
  // restricted-pending minor as the TARGET (:id), regardless of who's
  // asking. See assertFollowGraphVisible and users/README.md's
  // "followers/following restricted-pending gap" section (supersedes
  // Decision Log #31, pending founder review).
  //
  // Same keyset-cursor pagination pattern as FeedService (cursor.util.ts
  // reused as-is, no second pagination scheme invented), ordered
  // most-recently-followed-first (createdAt desc, sequence desc
  // tiebreaker on Follow's own row -- NOT the embedded user's id).
  //
  // fix/follow-pagination-tiebreaker: the tiebreaker used to be Follow.id
  // (a random UUID with no relation to insertion order -- the same class
  // of bug fix/feed-pagination-tiebreaker fixed for Post/Comment/
  // SavedPost). Follow.sequence (see its own comment in schema.prisma) is
  // a genuinely monotonic counter, so ties now resolve in true
  // most-recently-followed-first order. This reuses FeedSequenceCursor/
  // encodeFeedSequenceCursor/decodeFeedSequenceCursor from
  // feed/cursor.util.ts (the same pair feed.service.ts's own three
  // sequence-tiebroken call sites use) rather than the plain FeedCursor/
  // encodeFeedCursor/decodeFeedCursor pair this method used to import --
  // that pair's envelope shape ({ createdAt, id: string }) has no room
  // for a numeric sequence, so a second cursor shape would have to be
  // invented if FeedSequenceCursor weren't already generic enough; it is.
  // :id not referencing a real User -> 404.
  async getFollowers(userId: string, query: FeedQueryDto, viewerId?: string): Promise<FollowPage> {
    await this.assertFollowGraphVisible(userId, viewerId);
    const opened = openCursor(query.cursor, 'users:followers', !!viewerId);
    if (opened.exhausted) return { items: [], nextCursor: null };

    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);

    // B-039: list entries who are blocked in either direction with the VIEWER
    // are hidden from the viewer (rosters, #402 item 4).
    const where: Prisma.FollowWhereInput = {
      followeeId: userId,
      follower: { is: visibleFollowEntry(viewerId) },
      ...(opened.inner ? this.buildFollowCursorFilter(opened.inner) : {}),
    };

    const rows = await this.prisma.follow.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { sequence: 'desc' }],
      take: limit + 1,
      select: { sequence: true, createdAt: true, follower: { select: FOLLOW_LIST_USER_SELECT } },
    });

    const hidden = await this.under18HiddenFromList(userId, viewerId, rows.slice(0, limit).map((row) => row.follower));
    return this.toFollowPage(rows, limit, (row) => row.follower, 'users:followers', opened.pages, hidden);
  }

  // GET /users/:id/following -- users :id follows (Follow rows where
  // followerId = :id, each entry is the followee). Same scope/pagination
  // reasoning as getFollowers above, mirrored exactly.
  async getFollowing(userId: string, query: FeedQueryDto, viewerId?: string): Promise<FollowPage> {
    await this.assertFollowGraphVisible(userId, viewerId);
    const opened = openCursor(query.cursor, 'users:following', !!viewerId);
    if (opened.exhausted) return { items: [], nextCursor: null };

    const limit = Math.min(query.limit ?? FEED_DEFAULT_PAGE_SIZE, FEED_MAX_PAGE_SIZE);

    const where: Prisma.FollowWhereInput = {
      followerId: userId,
      followee: { is: visibleFollowEntry(viewerId) },
      ...(opened.inner ? this.buildFollowCursorFilter(opened.inner) : {}),
    };

    const rows = await this.prisma.follow.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { sequence: 'desc' }],
      take: limit + 1,
      select: { sequence: true, createdAt: true, followee: { select: FOLLOW_LIST_USER_SELECT } },
    });

    const hidden = await this.under18HiddenFromList(userId, viewerId, rows.slice(0, limit).map((row) => row.followee));
    return this.toFollowPage(rows, limit, (row) => row.followee, 'users:following', opened.pages, hidden);
  }

  // GET /users/suggested?limit= -- the Search & Trending "Suggested"
  // follow panel (Build Plan Section 4.7, Decision Log #139;
  // sprint-6/suggested-people-backend). JwtAuthGuard-required (unlike
  // GET /search / GET /trending, both genuinely public) -- this
  // endpoint's whole job is "who is the CALLER not already following,"
  // which has no meaning without knowing who the caller is.
  //
  // Ranking is a v1 HEURISTIC, not a real recommendation algorithm --
  // ordered by createdAt desc (most-recently-joined), tiebroken by id
  // desc for a stable order across ties. schema.prisma's User model has
  // NO lastActiveAt / lastLoginAt / updatedAt field anywhere (confirmed
  // by grep before writing this -- the only DateTime columns on User are
  // dateOfBirth, createdAt, and pendingDeletionAt), so
  // "most-recently-active" is not a signal this codebase can cheaply
  // compute today; createdAt is the only free timestamp available.
  // Revisit this ordering once a real activity signal exists (e.g. a
  // dedicated lastActiveAt column, or deriving it from the most recent
  // Post/Like/Comment row -- both are real future work, not done here).
  //
  // Exclusion rules: the shared visible-author rule (visible-author.ts) -- an active account that is not a minor
  // without confirmed guardian consent -- the same one search, follower lists and member lists use. The caller
  // themselves and every user they already follow are excluded too.
  //
  // Founder decision 2026-12-26: only finished profiles are suggested, to every caller. An account with no username has
  // no public name of its own, so it is left out in the query itself and the list still fills up to its limit with
  // named people. Follower, following and member lists are unchanged.
  //
  // Founder decision 2026-12-19: an adult is never shown an under-18 here. The caller's own `isMinor` is read fresh
  // (not from the token); a caller who is not a minor, or who cannot be read, is treated as an ADULT, so children are
  // left out. A child (under 18) caller sees the list exactly as before. People search follows the same rule
  // (search/search.service.ts, founder decision 2026-12-24). Profiles and the club and group rosters are unchanged.
  //
  // User-to-user Block (B-039, backend/w5-profile-block) is excluded in both
  // directions via notBlockedWith below. That module's own
  // split still applies here: this is a DISCOVERY-time filter ("should
  // this person ever be suggested"), not an ACTION-time check ("am I
  // specifically allowed to message/follow this person") -- the latter
  // is messaging.service.ts's own assertRecipientMessageable, which this
  // method does not duplicate.
  async getSuggestedUsers(callerId: string, limit: number): Promise<SuggestedUsersResult> {
    const caller = await this.prisma.user.findUnique({ where: { id: callerId }, select: { isMinor: true } });
    const callerIsMinor = caller?.isMinor === true;
    const rows = await this.prisma.user.findMany({
      where: {
        id: { not: callerId },
        username: { not: null },
        ...(callerIsMinor ? {} : { isMinor: false }),
        AND: [visibleAuthorWhere()],
        followedBy: { none: { followerId: callerId } },
        // B-039: nobody the caller has blocked, or who has blocked the caller.
        ...notBlockedWith(callerId),
      },
      select: FOLLOW_USER_SELECT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });

    return { items: rows.map(toPublicUser) };
  }

  // Someone else's follower or following list, read by an adult: the under-18 people on this page the daily count
  // (minors-seen-gate.service.ts) does not allow. The viewer's OWN lists, and a signed-out read, are not limited.
  private async under18HiddenFromList(
    listOwnerId: string,
    viewerId: string | undefined,
    users: ReadonlyArray<{ id: string; isMinor: boolean }>,
  ): Promise<Set<string>> {
    if (!viewerId || viewerId === listOwnerId) return new Set();
    return under18IdsToHide({ prisma: this.prisma, gate: this.minorsSeenGate }, viewerId, users);
  }

  // Shared pagination-shaping helper for getFollowers/getFollowing --
  // both fetch limit+1 Follow rows (each embedding either `follower` or
  // `followee`, the only difference between the two callers) and need
  // the identical "trim the lookahead row, build nextCursor from the
  // last kept row's (createdAt, sequence)" logic FeedService.getFeed/
  // getComments/getSavedPosts each repeat inline for their own single
  // caller. With two callers sharing the exact same shape here, factoring
  // it once is worth the small indirection.
  private toFollowPage<T extends { sequence: number; createdAt: Date }>(
    rows: T[],
    limit: number,
    pickUser: (row: T) => { id: string; username: string | null; displayName: string },
    cursorScope: string,
    pagesServed: number,
    hidden: ReadonlySet<string> = new Set(),
  ): FollowPage {
    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const last = sliced[sliced.length - 1];
    const nextCursor =
      hasMore && last
        ? sealCursor(
            encodeFeedSequenceCursor({ createdAt: last.createdAt, sequence: last.sequence }),
            cursorScope,
            pagesServed + 1,
          )
        : null;

    // `hidden` only removes rows from this page: nextCursor above is built from the last row read, as before.
    return {
      items: sliced.filter((row) => !hidden.has(pickUser(row).id)).map((row) => toPublicUser(pickUser(row))),
      nextCursor,
    };
  }

  private buildFollowCursorFilter(rawCursor: string): Prisma.FollowWhereInput {
    const cursor = decodeFeedSequenceCursor(rawCursor);
    return {
      OR: [
        { createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, sequence: { lt: cursor.sequence } },
      ],
    };
  }
}
