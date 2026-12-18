import { createHash, randomBytes } from 'node:crypto';
import { visibleAuthorWhere } from '../users/visible-author';
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock } from '../../clock/clock';
import { PrismaService } from '../../prisma/prisma.service';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { hasBlockBetween, notBlockedWith } from '../block/block.util';
import {
  GUARDIAN_ASKED_TOO_OFTEN_MESSAGE,
  GUARDIAN_SAID_NO_RECENTLY_MESSAGE,
} from '../guardian-consent-history/guardian-consent-history.constants';
import {
  guardianSaidNoRecently,
  recordConsentEvent,
  rosterSubjectId,
} from '../guardian-consent-history/guardian-consent-history';
import { BudgetReservation, GuardianRequestBudget } from '../guardian-consent-history/guardian-request-budget.service';
import { NotificationPolicyDb, shouldCreateNotification } from '../notifications/notification-policy.util';
import { isPublicProfileKey } from '../users/profile-image.util';
import { PUBLIC_NAME_SELECT, resolvePublicName } from '../users/public-name.util';
import {
  decodeUserNameCursor,
  USER_NAME_ORDER_BY,
  userNameAfterCursor,
  userNameCursorOf,
} from '../users/user-name-keyset.util';
import { RosterInviteLimiter } from './roster-invite.limiter';
import {
  ALREADY_ON_ROSTER_MESSAGE,
  CANNOT_APPROVE_MESSAGE,
  CANNOT_INVITE_MESSAGE,
  CANNOT_JOIN_MESSAGE,
  DEAD_GUARDIAN_LINK_MESSAGE,
  GUARDIAN_ROSTER_TOKEN_MS,
  INVITATIONS_FULL_MESSAGE,
  MAX_ACTIVE_MEMBERS_PER_TEAM,
  MAX_PENDING_INVITATIONS_PER_TEAM,
  MAX_PENDING_REQUESTS_PER_USER,
  MAX_TEAMS_PER_USER,
  NO_GUARDIAN_ROSTER_MESSAGE,
  NOT_FOUND_ROW_MESSAGE,
  REQUESTS_FULL_MESSAGE,
  RosterPosition,
  RosterStatus,
  ROSTER_PAGE_SIZE,
  TEAM_FULL_MESSAGE,
  USER_TEAMS_FULL_MESSAGE,
} from './roster.constants';

// CH-H35: grassroots team rosters. See README.md ("Rosters") for the permission matrix, status machine and the
// under-18 flow. Rules every path here keeps:
//   - members are accounts; nothing about a person is typed in by anyone else;
//   - under-18 (User.isMinor, the stored flag the guardian code uses) is never invited, and never becomes active
//     without the confirmed guardian's own approval;
//   - nothing returned about another person carries more than userId, publicName, username, avatarUrl, position;
//   - status changes are guarded updateMany / deleteMany inside a transaction holding the team and user locks.

type Tx = Prisma.TransactionClient;

// The only User columns another person's roster entry is built from. isMinor is deliberately absent.
const PERSON_SELECT = {
  id: true,
  ...PUBLIC_NAME_SELECT,
  avatarUrl: true,
  avatarKey: true,
  avatarStatus: true,
} as const;

type PersonRow = Prisma.UserGetPayload<{ select: typeof PERSON_SELECT }>;

export interface RosterPerson {
  userId: string;
  publicName: string;
  username: string | null;
  avatarUrl: string | null;
}

function toPerson(row: PersonRow): RosterPerson {
  const approved = row.avatarStatus === 'approved' && !!row.avatarKey && isPublicProfileKey(row.avatarKey);
  return {
    userId: row.id,
    publicName: resolvePublicName(row),
    username: row.username ?? null,
    avatarUrl: approved ? row.avatarUrl : null,
  };
}

// Who may be SHOWN as an active member: an active account that is either an adult, or a minor whose membership a
// guardian approved and whose guardian consent is still confirmed. (An adult row later re-classified as a minor
// therefore disappears.)
function shownMember(teamId: string): Prisma.UserWhereInput {
  return {
    accountStatus: 'active',
    OR: [
      { isMinor: false, grassrootsMemberships: { some: { teamId, status: 'active' } } },
      {
        grassrootsMemberships: { some: { teamId, status: 'active', guardianApprovedAt: { not: null } } },
        guardian: { is: { consentStatus: 'confirmed' } },
      },
    ],
  };
}

// An awaiting_guardian row whose link has run out has lapsed: it is treated as not there.
function lapsedWhere(now: Date): Prisma.GrassrootsTeamMemberWhereInput {
  return { status: 'awaiting_guardian', guardianTokenExpiresAt: { lte: now } };
}

// The guardian's address and the organiser are part of the hash: a link sent to a guardian who has since been
// replaced, or about a team that has since changed hands, stops working.
function guardianHash(secret: string, guardianEmail: string, organiserId: string): string {
  return createHash('sha256')
    .update(`${secret}|${guardianEmail.trim().toLowerCase()}|${organiserId}`)
    .digest('hex');
}

type NoticeType =
  | 'roster_invited'
  | 'roster_request_received'
  | 'roster_request_approved'
  | 'roster_request_declined'
  | 'roster_removed';

interface GuardianMail {
  to: string;
  token: string;
  minorDisplayName: string;
  teamName: string;
  teamCity: string;
  organiserName: string;
}

// The guardian on record, only if their consent is confirmed, they have an address, and guardian notices are not
// withheld for this account (B-280).
function guardianWeMayAsk(account: {
  guardian: { email: string; consentStatus: string } | null;
  guardianNoticeWithhold: { id: string } | null;
}): { email: string } | null {
  const guardian = account.guardian;
  if (!guardian?.email?.trim() || guardian.consentStatus !== 'confirmed' || account.guardianNoticeWithhold) return null;
  return { email: guardian.email.trim() };
}

// Username only, never the real or display name.
function handle(username: string | null | undefined, fallback: string): string {
  return username ? `@${username}` : fallback;
}

// Every guardian-link failure is this same 404: unknown, expired, used, replaced, guardian changed, team changed
// hands, account closed.
function dead(): NotFoundException {
  return new NotFoundException(DEAD_GUARDIAN_LINK_MESSAGE);
}

@Injectable()
export class RosterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: RegistrationEmailService,
    private readonly inviteLimiter: RosterInviteLimiter,
    @Inject(APP_CLOCK) private readonly clock: Clock,
    private readonly budget: GuardianRequestBudget,
  ) {}

  // ---------- Reads ----------

  async listMembers(viewerId: string, teamId: string, cursor?: string) {
    const team = await this.team(this.prisma, teamId);
    // A dormant team has nobody running it, so its roster is not shown.
    if (team.createdById === null) return { items: [], count: 0, nextCursor: null };

    const visible: Prisma.UserWhereInput[] = [shownMember(teamId), notBlockedWith(viewerId)];
    const rows = await this.prisma.user.findMany({
      where: { AND: cursor ? [...visible, userNameAfterCursor(decodeUserNameCursor(cursor))] : visible },
      orderBy: USER_NAME_ORDER_BY,
      take: ROSTER_PAGE_SIZE + 1,
      select: { ...PERSON_SELECT, grassrootsMemberships: { where: { teamId }, select: { position: true } } },
    });
    const count = await this.prisma.user.count({ where: { AND: visible } });
    const page = rows.slice(0, ROSTER_PAGE_SIZE);
    const last = page[page.length - 1];
    return {
      items: page.map((r) => ({ ...toPerson(r), position: r.grassrootsMemberships[0]?.position ?? null })),
      count,
      nextCursor:
        rows.length > ROSTER_PAGE_SIZE && last ? userNameCursorOf({ username: last.username, id: last.id }) : null,
    };
  }

  // The caller's own row on this team. needsGuardian is about the CALLER only, to show them the right line.
  async myMembership(userId: string, teamId: string) {
    await this.team(this.prisma, teamId);
    const row = await this.prisma.grassrootsTeamMember.findFirst({
      where: { teamId, userId, NOT: lapsedWhere(this.clock.now()) },
      select: { id: true, status: true, position: true },
    });
    const me = await this.prisma.user.findUnique({ where: { id: userId }, select: { isMinor: true } });
    return { membership: row, needsGuardian: me?.isMinor === true };
  }

  // Organiser only. The organiser is never told that a row is waiting on a guardian: it reads
  // "awaiting_confirmation", with no age and no guardian detail.
  async listPending(userId: string, teamId: string) {
    await this.organisedTeam(this.prisma, userId, teamId);
    const rows = await this.prisma.grassrootsTeamMember.findMany({
      where: {
        teamId,
        status: { in: ['invited', 'requested', 'awaiting_guardian'] },
        NOT: lapsedWhere(this.clock.now()),
        user: { is: { AND: [visibleAuthorWhere(), notBlockedWith(userId)] } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 100,
      select: { id: true, status: true, createdAt: true, user: { select: PERSON_SELECT } },
    });
    return {
      items: rows.map((r) => ({
        ...toPerson(r.user),
        membershipId: r.id,
        status: r.status === 'awaiting_guardian' ? 'awaiting_confirmation' : r.status,
        createdAt: r.createdAt,
      })),
    };
  }

  async myTeams(userId: string) {
    const teamSelect = {
      id: true,
      name: true,
      city: true,
      leagueType: true,
      createdById: true,
      verified: true,
    } as const;
    const running = await this.prisma.grassrootsTeam.findMany({
      where: { createdById: userId },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: teamSelect,
    });
    const rows = await this.prisma.grassrootsTeamMember.findMany({
      where: { userId, NOT: lapsedWhere(this.clock.now()) },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, status: true, position: true, team: { select: teamSelect } },
    });
    // An invitation is not listed if nobody runs the team any more, or there is a Block with whoever does.
    const hidden = new Set<string>();
    for (const r of rows.filter((row) => row.status === 'invited')) {
      const organiser = r.team.createdById;
      if (!organiser || (await hasBlockBetween(this.prisma, userId, organiser))) hidden.add(r.id);
    }
    const of = (statuses: RosterStatus[]) =>
      rows
        .filter((r) => statuses.includes(r.status as RosterStatus) && !hidden.has(r.id))
        .map((r) => ({ membershipId: r.id, status: r.status, position: r.position, team: r.team }));
    return {
      running,
      playing: of(['active']),
      invitations: of(['invited']),
      requests: of(['requested', 'awaiting_guardian']),
    };
  }

  // ---------- Joining ----------

  async requestToJoin(userId: string, teamId: string) {
    return this.locked(teamId, userId, async (tx) => {
      // A team that is missing, has nobody running it, is run by someone who is blocked with the caller (either way)
      // or whose account is not open is ONE answer, a 404, and every case does the same reads (the stand-in id
      // below is only used when there is no organiser).
      const team = await tx.grassrootsTeam.findUnique({
        where: { id: teamId },
        select: { id: true, name: true, city: true, createdById: true },
      });
      const organiserId = team?.createdById ?? null;
      const lookupId = organiserId ?? teamId;
      const organiser = await this.account(tx, lookupId);
      const blocked = await hasBlockBetween(tx, userId, lookupId);
      if (!team || !organiserId || !organiser || organiser.accountStatus !== 'active' || blocked) {
        throw new NotFoundException('Team not found');
      }
      if (organiserId === userId) throw new ForbiddenException(CANNOT_JOIN_MESSAGE);
      const me = await this.account(tx, userId);
      if (!me || me.accountStatus !== 'active') throw new ForbiddenException(CANNOT_JOIN_MESSAGE);
      // Fail closed before anything is stored: a minor with no guardian we may email cannot ask at all.
      if (me.isMinor && !guardianWeMayAsk(me)) throw new ForbiddenException(NO_GUARDIAN_ROSTER_MESSAGE);

      await this.assertNoRow(tx, teamId, userId);
      await this.assertTeamsRoom(tx, userId);
      const pending = await tx.grassrootsTeamMember.count({
        where: { userId, status: { in: ['requested', 'awaiting_guardian'] } },
      });
      if (pending >= MAX_PENDING_REQUESTS_PER_USER) throw new ConflictException(REQUESTS_FULL_MESSAGE);

      const row = await tx.grassrootsTeamMember.create({
        data: { teamId, userId, status: 'requested' },
        select: { id: true, status: true },
      });
      await this.notify(tx, organiserId, userId, 'roster_request_received', teamId);
      return row;
    });
  }

  async invite(organiserId: string, teamId: string, username: string) {
    await this.organisedTeam(this.prisma, organiserId, teamId);
    await this.inviteLimiter.consume(organiserId);
    const target = await this.prisma.user.findUnique({
      where: { username: username.trim().replace(/^@/, '').toLowerCase() },
      select: { id: true },
    });
    if (!target || target.id === organiserId) throw new NotFoundException(CANNOT_INVITE_MESSAGE);

    return this.locked(teamId, target.id, async (tx) => {
      await this.organisedTeam(tx, organiserId, teamId);
      const user = await this.account(tx, target.id);
      // One message for unknown, inactive, under 18 and blocked alike.
      if (
        !user ||
        user.accountStatus !== 'active' ||
        user.isMinor ||
        (await hasBlockBetween(tx, organiserId, target.id))
      ) {
        throw new NotFoundException(CANNOT_INVITE_MESSAGE);
      }
      await this.assertNoRow(tx, teamId, target.id);
      await this.assertTeamRoom(tx, teamId);
      await this.assertTeamsRoom(tx, target.id);
      const waiting = await tx.grassrootsTeamMember.count({ where: { teamId, status: 'invited' } });
      if (waiting >= MAX_PENDING_INVITATIONS_PER_TEAM) throw new ConflictException(INVITATIONS_FULL_MESSAGE);

      const row = await tx.grassrootsTeamMember.create({
        data: { teamId, userId: target.id, status: 'invited' },
        select: { id: true, status: true },
      });
      await this.notify(tx, target.id, organiserId, 'roster_invited', teamId);
      return row;
    });
  }

  async acceptInvitation(userId: string, teamId: string, membershipId: string) {
    return this.locked(teamId, userId, async (tx) => {
      const team = await this.team(tx, teamId);
      const row = await tx.grassrootsTeamMember.findUnique({
        where: { id: membershipId },
        select: { userId: true, teamId: true, status: true },
      });
      if (!row || row.userId !== userId || row.teamId !== teamId || row.status !== 'invited') {
        throw new NotFoundException(NOT_FOUND_ROW_MESSAGE);
      }
      const me = await this.account(tx, userId);
      // A person re-classified as under 18 since the invitation cannot accept it.
      if (
        !team.createdById ||
        !me ||
        me.accountStatus !== 'active' ||
        me.isMinor ||
        (await hasBlockBetween(tx, userId, team.createdById))
      ) {
        throw new ForbiddenException(CANNOT_JOIN_MESSAGE);
      }
      await this.assertTeamRoom(tx, teamId);
      await this.assertTeamsRoom(tx, userId);
      const moved = await tx.grassrootsTeamMember.updateMany({
        where: { id: membershipId, userId, teamId, status: 'invited' },
        data: { status: 'active', joinedAt: this.clock.now() },
      });
      if (moved.count === 0) throw new NotFoundException(NOT_FOUND_ROW_MESSAGE);
      return { status: 'active' as const };
    });
  }

  async declineInvitation(userId: string, teamId: string, membershipId: string): Promise<void> {
    const gone = await this.prisma.grassrootsTeamMember.deleteMany({
      where: { id: membershipId, userId, teamId, status: 'invited' },
    });
    if (gone.count === 0) throw new NotFoundException(NOT_FOUND_ROW_MESSAGE);
  }

  // ---------- Organiser decisions ----------

  async approveRequest(organiserId: string, teamId: string, userId: string) {
    // The per-address allowance reserved inside the transaction, given back if it does not commit.
    let reserved: BudgetReservation | null = null;
    const outcome = await this.locked(teamId, userId, async (tx) => {
      const team = await this.organisedTeam(tx, organiserId, teamId);
      const row = await tx.grassrootsTeamMember.findUnique({
        where: { teamId_userId: { teamId, userId } },
        select: { id: true, status: true },
      });
      if (!row || row.status !== 'requested') throw new NotFoundException(NOT_FOUND_ROW_MESSAGE);
      const user = await this.account(tx, userId);
      if (!user || user.accountStatus !== 'active' || (await hasBlockBetween(tx, organiserId, userId))) {
        throw new ConflictException(CANNOT_APPROVE_MESSAGE);
      }
      await this.assertTeamRoom(tx, teamId);
      await this.assertTeamsRoom(tx, userId, CANNOT_APPROVE_MESSAGE);

      if (!user.isMinor) {
        const moved = await tx.grassrootsTeamMember.updateMany({
          where: { id: row.id, status: 'requested' },
          data: { status: 'active', joinedAt: this.clock.now() },
        });
        if (moved.count === 0) throw new NotFoundException(NOT_FOUND_ROW_MESSAGE);
        await this.notify(tx, userId, organiserId, 'roster_request_approved', teamId);
        return { status: 'active' as const, mail: null };
      }

      // Under 18: the organiser's yes only opens the question to the guardian. Never straight to active.
      const guardian = guardianWeMayAsk(user);
      if (!guardian) throw new ConflictException(CANNOT_APPROVE_MESSAGE);
      // A guardian who said no in the last 30 days is not asked again, and one address gets only so many new requests a day.
      const subjectId = rosterSubjectId(teamId, userId);
      if (await guardianSaidNoRecently(tx, 'roster', subjectId, this.clock.now())) {
        throw new ConflictException(GUARDIAN_SAID_NO_RECENTLY_MESSAGE);
      }
      reserved = await this.budget.reserveNew(guardian.email);
      if (!reserved) throw new HttpException(GUARDIAN_ASKED_TOO_OFTEN_MESSAGE, HttpStatus.TOO_MANY_REQUESTS);
      const link = this.newGuardianLink(row.id, guardian.email, organiserId);
      const moved = await tx.grassrootsTeamMember.updateMany({
        where: { id: row.id, status: 'requested' },
        data: { status: 'awaiting_guardian', ...link.data },
      });
      if (moved.count === 0) throw new NotFoundException(NOT_FOUND_ROW_MESSAGE);
      await recordConsentEvent(tx, { kind: 'roster', subjectId, event: 'requested', token: link.token, at: this.clock.now() });
      const mail = await this.mailFor(tx, team, user.username, guardian.email, link.token);
      return { status: 'awaiting_confirmation' as const, mail };
    }).catch(async (err: unknown) => {
      await this.budget.release(reserved);
      throw err;
    });
    // Sent after the commit, so a link never goes out for a change that was rolled back.
    if (outcome.mail) await this.send(outcome.mail);
    return { status: outcome.status };
  }

  async declineRequest(organiserId: string, teamId: string, userId: string): Promise<void> {
    await this.locked(teamId, userId, async (tx) => {
      await this.organisedTeam(tx, organiserId, teamId);
      const before = await tx.grassrootsTeamMember.findUnique({
        where: { teamId_userId: { teamId, userId } },
        select: { status: true },
      });
      const gone = await tx.grassrootsTeamMember.deleteMany({
        where: { teamId, userId, status: { in: ['requested', 'awaiting_guardian'] } },
      });
      if (gone.count === 0) throw new NotFoundException(NOT_FOUND_ROW_MESSAGE);
      // A request the guardian had not answered yet is cancelled by the organiser's no.
      if (before?.status === 'awaiting_guardian') {
        await recordConsentEvent(tx, { kind: 'roster', subjectId: rosterSubjectId(teamId, userId), event: 'cancelled', at: this.clock.now() });
      }
      await this.notify(tx, userId, organiserId, 'roster_request_declined', teamId);
    });
  }

  // The person asks for the guardian email again. The new link replaces the old one.
  async resendGuardianLink(userId: string, teamId: string): Promise<{ status: 'awaiting_guardian' }> {
    // The per-membership and per-address allowance reserved inside the transaction, given back if it does not commit.
    let reserved: BudgetReservation | null = null;
    const mail = await this.locked(teamId, userId, async (tx) => {
      const team = await this.team(tx, teamId);
      const row = await tx.grassrootsTeamMember.findUnique({
        where: { teamId_userId: { teamId, userId } },
        select: { id: true, status: true },
      });
      if (!row || row.status !== 'awaiting_guardian') throw new NotFoundException(NOT_FOUND_ROW_MESSAGE);
      const user = await this.account(tx, userId);
      const guardian = user && user.accountStatus === 'active' ? guardianWeMayAsk(user) : null;
      if (!user || !guardian || !team.createdById || (await hasBlockBetween(tx, userId, team.createdById))) {
        throw new ForbiddenException(NO_GUARDIAN_ROSTER_MESSAGE);
      }
      // A membership and an address can only be sent so many requests a day. The IP limit on the route stays as it was.
      reserved = await this.budget.reserveResend(row.id, guardian.email);
      if (!reserved) throw new HttpException(GUARDIAN_ASKED_TOO_OFTEN_MESSAGE, HttpStatus.TOO_MANY_REQUESTS);
      const link = this.newGuardianLink(row.id, guardian.email, team.createdById);
      await tx.grassrootsTeamMember.update({ where: { id: row.id }, data: link.data });
      await recordConsentEvent(tx, { kind: 'roster', subjectId: rosterSubjectId(teamId, userId), event: 'requested', token: link.token, at: this.clock.now() });
      return this.mailFor(tx, team, user.username, guardian.email, link.token);
    }).catch(async (err: unknown) => {
      await this.budget.release(reserved);
      throw err;
    });
    await this.send(mail);
    return { status: 'awaiting_guardian' };
  }

  // ---------- Leaving, removing, position ----------

  // The organiser removes anyone; a person removes their own row (leave, withdraw a request, refuse an invitation).
  async removeMember(callerId: string, teamId: string, userId: string): Promise<void> {
    await this.locked(teamId, userId, async (tx) => {
      const team = await this.team(tx, teamId);
      const own = callerId === userId;
      if (!own && team.createdById !== callerId) {
        throw new ForbiddenException('Only the team organiser can remove someone else');
      }
      const row = await tx.grassrootsTeamMember.findUnique({
        where: { teamId_userId: { teamId, userId } },
        select: { status: true },
      });
      if (!row) throw new NotFoundException(NOT_FOUND_ROW_MESSAGE);
      await tx.grassrootsTeamMember.deleteMany({ where: { teamId, userId } });
      // A request the guardian had not answered yet is cancelled by the row going.
      if (row.status === 'awaiting_guardian') {
        await recordConsentEvent(tx, { kind: 'roster', subjectId: rosterSubjectId(teamId, userId), event: 'cancelled', at: this.clock.now() });
      }
      // Only a removed PLAYER is told. Withdrawing an invitation is silent.
      if (!own && row.status === 'active') await this.notify(tx, userId, callerId, 'roster_removed', teamId);
    });
  }

  async setMyPosition(userId: string, teamId: string, position: RosterPosition | null) {
    const changed = await this.prisma.grassrootsTeamMember.updateMany({
      where: { teamId, userId, status: 'active' },
      data: { position },
    });
    if (changed.count === 0) throw new NotFoundException(NOT_FOUND_ROW_MESSAGE);
    return { position };
  }

  // ---------- Guardian link (no account; the single-use token is the authority) ----------

  async guardianView(token: string) {
    const { team, organiser, child } = await this.byGuardianToken(this.prisma, token);
    return {
      childName: handle(child.username, 'Your child'),
      teamName: team.name,
      teamCity: team.city,
      organiserName: handle(organiser.username, 'A Soccernity member'),
    };
  }

  async guardianDecide(token: string, decision: 'approve' | 'cancel'): Promise<{ status: 'approved' | 'declined' }> {
    const first = await this.byGuardianToken(this.prisma, token);
    return this.locked(first.team.id, first.row.userId, async (tx) => {
      // Read again under the lock.
      const { row, team, organiser, hash } = await this.byGuardianToken(tx, token);
      const guarded = { id: row.id, status: 'awaiting_guardian', guardianTokenHash: hash };

      const subjectId = rosterSubjectId(team.id, row.userId);
      if (decision === 'cancel') {
        const gone = await tx.grassrootsTeamMember.deleteMany({ where: guarded });
        if (gone.count === 0) throw dead();
        // The live row is deleted (as before); the history row below stays.
        await recordConsentEvent(tx, { kind: 'roster', subjectId, event: 'declined', token, at: this.clock.now() });
        await this.notify(tx, row.userId, organiser.id, 'roster_request_declined', team.id);
        return { status: 'declined' as const };
      }

      if (await hasBlockBetween(tx, row.userId, organiser.id)) throw dead();
      await this.assertTeamRoom(tx, team.id);
      await this.assertTeamsRoom(tx, row.userId, CANNOT_APPROVE_MESSAGE);
      const now = this.clock.now();
      const moved = await tx.grassrootsTeamMember.updateMany({
        where: { ...guarded, guardianTokenExpiresAt: { gt: now } },
        data: {
          status: 'active',
          joinedAt: now,
          guardianApprovedAt: now,
          guardianTokenHash: null,
          guardianTokenExpiresAt: null,
        },
      });
      if (moved.count === 0) throw dead();
      await recordConsentEvent(tx, { kind: 'roster', subjectId, event: 'given', token, at: now });
      await this.notify(tx, row.userId, organiser.id, 'roster_request_approved', team.id);
      return { status: 'approved' as const };
    });
  }

  private async byGuardianToken(db: Tx, token: string) {
    const [id, secret, extra] = token.split('.');
    if (!id || !secret || extra !== undefined) throw dead();
    const row = await db.grassrootsTeamMember.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        teamId: true,
        status: true,
        guardianTokenHash: true,
        guardianTokenExpiresAt: true,
      },
    });
    if (
      !row ||
      row.status !== 'awaiting_guardian' ||
      !row.guardianTokenHash ||
      !row.guardianTokenExpiresAt ||
      row.guardianTokenExpiresAt.getTime() <= this.clock.now().getTime()
    ) {
      throw dead();
    }
    const team = await db.grassrootsTeam.findUnique({
      where: { id: row.teamId },
      select: { id: true, name: true, city: true, createdById: true },
    });
    const child = await this.account(db, row.userId);
    if (!team?.createdById || !child || child.accountStatus !== 'active') throw dead();
    const organiser = await db.user.findUnique({
      where: { id: team.createdById },
      select: { id: true, username: true, accountStatus: true },
    });
    const guardian = guardianWeMayAsk(child);
    if (!guardian || !organiser || organiser.accountStatus !== 'active') throw dead();
    const hash = guardianHash(secret, guardian.email, organiser.id);
    if (hash !== row.guardianTokenHash) throw dead();
    return { row, team, organiser, child, hash };
  }

  // ---------- Helpers ----------

  // One transaction holding the team lock then the user lock (always that order), with lapsed requests for either
  // cleared first, so the caps and the unique (team, user) row are decided one caller at a time.
  private locked<T>(teamId: string, userId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`roster-team:${teamId}`}))`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`roster-user:${userId}`}))`;
      await tx.grassrootsTeamMember.deleteMany({
        where: { AND: [{ OR: [{ teamId }, { userId }] }, lapsedWhere(this.clock.now())] },
      });
      return work(tx);
    });
  }

  private async team(db: Tx, teamId: string) {
    const team = await db.grassrootsTeam.findUnique({
      where: { id: teamId },
      select: { id: true, name: true, city: true, createdById: true },
    });
    if (!team) throw new NotFoundException('Team not found');
    return team;
  }

  private async organisedTeam(db: Tx, userId: string, teamId: string) {
    const team = await this.team(db, teamId);
    if (team.createdById !== userId) throw new ForbiddenException('Only the team organiser can do that');
    return team;
  }

  private account(db: Tx, userId: string) {
    return db.user.findUnique({
      where: { id: userId },
      select: {
        username: true,
        accountStatus: true,
        isMinor: true,
        guardian: { select: { email: true, consentStatus: true } },
        guardianNoticeWithhold: { select: { id: true } },
      },
    });
  }

  private async assertNoRow(db: Tx, teamId: string, userId: string): Promise<void> {
    const row = await db.grassrootsTeamMember.findUnique({
      where: { teamId_userId: { teamId, userId } },
      select: { id: true },
    });
    if (row) throw new ConflictException(ALREADY_ON_ROSTER_MESSAGE);
  }

  private async assertTeamRoom(db: Tx, teamId: string): Promise<void> {
    const active = await db.grassrootsTeamMember.count({
      where: { teamId, status: 'active', user: { is: visibleAuthorWhere() } },
    });
    if (active >= MAX_ACTIVE_MEMBERS_PER_TEAM) throw new ConflictException(TEAM_FULL_MESSAGE);
  }

  private async assertTeamsRoom(db: Tx, userId: string, message = USER_TEAMS_FULL_MESSAGE): Promise<void> {
    const teams = await db.grassrootsTeamMember.count({ where: { userId, status: 'active' } });
    if (teams >= MAX_TEAMS_PER_USER) throw new ConflictException(message);
  }

  private newGuardianLink(membershipId: string, guardianEmail: string, organiserId: string) {
    const secret = randomBytes(32).toString('base64url');
    return {
      token: `${membershipId}.${secret}`,
      data: {
        guardianTokenHash: guardianHash(secret, guardianEmail, organiserId),
        guardianTokenExpiresAt: new Date(this.clock.now().getTime() + GUARDIAN_ROSTER_TOKEN_MS),
      },
    };
  }

  private async mailFor(
    db: Tx,
    team: { name: string; city: string; createdById: string | null },
    childUsername: string | null,
    to: string,
    token: string,
  ): Promise<GuardianMail> {
    const organiser = team.createdById
      ? await db.user.findUnique({ where: { id: team.createdById }, select: { username: true } })
      : null;
    return {
      to,
      token,
      minorDisplayName: handle(childUsername, 'Your child'),
      teamName: team.name,
      teamCity: team.city,
      organiserName: handle(organiser?.username, 'A Soccernity member'),
    };
  }

  private send({ to, token, ...data }: GuardianMail): Promise<void> {
    return this.email.sendGuardianRosterRequestEmail(to, token, data);
  }

  // In-app only. Never across a Block; the recipient's preferences apply (notification-policy).
  private async notify(tx: Tx, userId: string, actorId: string, type: NoticeType, teamId: string): Promise<void> {
    if (await hasBlockBetween(tx, actorId, userId)) return;
    const db = tx as unknown as NotificationPolicyDb;
    if (!(await shouldCreateNotification(db, userId, actorId, type, this.clock.now()))) return;
    await tx.notification.create({ data: { userId, actorId, type, payloadRefId: teamId } });
  }
}
