import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { hasBlockBetween, notBlockedWith } from '../block/block.util';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../admin-action-log/admin-action-log.constants';
import {
  decodeFixtureCursor,
  decodeTeamCursor,
  encodeFixtureCursor,
  encodeTeamCursor,
} from './cursor.util';
import { CreateFixtureDto } from './dto/create-fixture.dto';
import { CreateTeamDto } from './dto/create-team.dto';
import { ListFixturesQueryDto } from './dto/list-fixtures-query.dto';
import { ListTeamsQueryDto } from './dto/list-teams-query.dto';
import { LogResultDto } from './dto/log-result.dto';
import { deleteAgeProofObjects, removeAgeProofFiles } from '../tournaments/tournament-age-proof-file.util';
import { assertTeamNotInPlay, deleteTeamEntries, withdrawEntriesOnReclaim } from '../tournaments/tournament-team-lifecycle';
import { UpdateFixtureStatusDto } from './dto/update-fixture-status.dto';
import {
  SENSITIVE_CONTENT_REVIEW_MESSAGE,
  SENSITIVE_CONTENT_REVIEW_REQUIRED_CODE,
  SensitiveFieldFlag,
  buildSensitiveContentReportReason,
  screenSensitiveContent,
} from '../sensitive-content/sensitive-content.util';
import {
  FixtureStatus,
  GRASSROOTS_DEFAULT_PAGE_SIZE,
  GRASSROOTS_MAX_PAGE_SIZE,
} from './grassroots.constants';

// ---------- Response shapes (all via Prisma `select`, never a post-hoc strip) ----------

// GET /teams and GET /teams/:id. Deliberately does NOT include the
// organiser's nested `User` — no email, phone, displayName, isMinor. Only
// `createdById` (the opaque id) is exposed, so a client can tell whether
// the current user is the organiser without leaking any organiser PII.
// Same discipline as feed's POST_AUTHOR_SELECT.
const TEAM_SELECT = {
  id: true,
  name: true,
  city: true,
  leagueType: true,
  createdById: true,
  verified: true,
} as const;

export type GrassrootsTeamView = Prisma.GrassrootsTeamGetPayload<{ select: typeof TEAM_SELECT }>;

// POST /teams response: the team plus whether it was a takeover of a
// dormant team (`reclaimed`) rather than a fresh row, with an explanatory
// `message` on the takeover path.
export type CreateTeamResult = GrassrootsTeamView & { reclaimed: boolean; message?: string };

// Pre-publication sensitive-content screen gate. Throws a 422 carrying a
// machine-readable code and the flagged FIELD NAMES + categories (never the
// submitted text) unless the submitter already confirmed. Returns the flags
// when a flagged submission was confirmed, so the caller can log it for
// moderation after the record is created; [] when nothing was flagged.
function gateSensitiveContent(
  fields: Record<string, string | null | undefined>,
  confirmSensitive: boolean | undefined,
): SensitiveFieldFlag[] {
  const flags = screenSensitiveContent(fields);
  if (flags.length > 0 && confirmSensitive !== true) {
    throw new UnprocessableEntityException({
      statusCode: 422,
      error: 'Unprocessable Entity',
      code: SENSITIVE_CONTENT_REVIEW_REQUIRED_CODE,
      message: SENSITIVE_CONTENT_REVIEW_MESSAGE,
      flaggedFields: flags,
    });
  }
  return flags;
}

// Identity key for the (name, city) match: trimmed + lowercased, used only
// to derive the advisory-lock key, never stored.
function teamIdentityKey(name: string, city: string): string {
  return `grassroots-team:${name.trim().toLowerCase()}|${city.trim().toLowerCase()}`;
}

// Minimal team shape embedded inside a fixture — enough to render a
// fixture row without a second request, nothing more.
const FIXTURE_TEAM_SELECT = {
  id: true,
  name: true,
  city: true,
  verified: true,
} as const;

const RESULT_SELECT = {
  id: true,
  scoreA: true,
  scoreB: true,
  enteredById: true,
  enteredAt: true,
} as const;

const FIXTURE_SELECT = {
  id: true,
  teamAId: true,
  teamBId: true,
  // Free-text away-opponent name (Decision Log #256). `string | null` — the
  // API never renders the "Opponent TBC" fallback; that stays a frontend
  // concern. Deliberately NOT on FIXTURE_AUTHZ_SELECT (not permission-relevant).
  opponentName: true,
  scheduledAt: true,
  venue: true,
  status: true,
  // When teamB's organiser accepted the fixture; null while it waits (or when there is no registered teamB).
  teamBAcceptedAt: true,
  teamA: { select: FIXTURE_TEAM_SELECT },
  teamB: { select: FIXTURE_TEAM_SELECT },
  result: { select: RESULT_SELECT },
} as const;

export type FixtureView = Prisma.FixtureGetPayload<{ select: typeof FIXTURE_SELECT }>;

export interface TeamPage {
  items: GrassrootsTeamView[];
  nextCursor: string | null;
}

export interface FixturePage {
  items: FixtureView[];
  nextCursor: string | null;
}

// A fixture waiting for the signed-in person (teamB's organiser) to accept it. Only what they need to decide: who is
// asking, when and where. No contact details, no result, no status (a waiting fixture is always "scheduled").
const WAITING_FIXTURE_SELECT = {
  id: true,
  scheduledAt: true,
  venue: true,
  teamA: { select: { id: true, name: true } },
  teamB: { select: { id: true, name: true } },
} as const;

export type WaitingFixtureView = Prisma.FixtureGetPayload<{ select: typeof WAITING_FIXTURE_SELECT }>;

export interface WaitingFixturePage {
  items: WaitingFixtureView[];
  nextCursor: string | null;
}

// The permission-relevant fields of a fixture — who created each side, so
// GrassrootsService can decide whether the caller may act on it.
const FIXTURE_AUTHZ_SELECT = {
  id: true,
  status: true,
  teamAId: true,
  teamBId: true,
  teamBAcceptedAt: true,
  teamA: { select: { createdById: true } },
  teamB: { select: { createdById: true } },
  result: { select: { id: true } },
} as const;

type FixtureAuthzRow = Prisma.FixtureGetPayload<{ select: typeof FIXTURE_AUTHZ_SELECT }>;

// The two legal forward transitions PATCH /fixtures/:id/status permits.
// POST /fixtures/:id/result performs the third path (scheduled|live ->
// full_time) via a different route. Everything not in this map is a 409.
const LEGAL_STATUS_TRANSITIONS: Record<string, FixtureStatus[]> = {
  scheduled: ['live'],
  live: ['full_time'],
  full_time: [],
  // Terminal: only POST /fixtures/:id/cancel sets it, and nothing moves a cancelled fixture on.
  cancelled: [],
};

// Said when a fixture can no longer be accepted, declined or withdrawn because it moved on (accepted, started, finished) or was
// removed at the same moment.
// How long after kick-off a match can still be added.
const FIXTURE_START_GRACE_MS = 2 * 60 * 60 * 1000;

const FIXTURE_NO_LONGER_WAITING = 'This fixture is no longer waiting for the opposing team to answer';

@Injectable()
export class GrassrootsService {
  // `storage` is optional so the service still works where no object store is wired (TRN-3A: only to remove tournament
  // age-proof documents after a dormant team is deleted).
  private readonly logger = new Logger(GrassrootsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly storage?: StorageService,
  ) {}

  // ---------- Teams ----------

  // POST /teams. createdById is the caller, taken from the access token —
  // never the body. Guards (JwtAuthGuard + GuardianConsentGuard) are on
  // the controller: a team page is a public-facing record, so creating one
  // is a "posting"-class action under Section 5.7's broad reading
  // (Decision Log #21).
  //
  // backend/team-organiser-flag: the moment team creation succeeds,
  // User.isTeamOrganiser flips to true in the SAME transaction as the
  // GrassrootsTeam row — never settable any other way, never unset. This
  // is a genuine addition beyond Section 3's literal User field list,
  // flagged as a Decision Log candidate (see the field's own schema
  // comment and grassroots/README.md). Deliberately distinct from
  // User.role, which this flag does not touch or repurpose.
  //
  // sprint-5/grassroots-team-dormant-reclaim: before creating, the request
  // is matched against existing teams on (name, city), trimmed and
  // case-insensitive (there is no normalised/unique column -- adding one
  // would be a schema change; see the Decision Log candidate in
  // grassroots/README.md). Outcomes:
  //   - a LIVE match (createdById set) -> 409, a plain duplicate;
  //   - a DORMANT match (createdById null, left behind by an anonymised
  //     organiser, Decision Log #341) -> the existing row is reassigned to
  //     the caller instead of a duplicate being created, and the response
  //     says so (`reclaimed: true`) so the caller knows they took over an
  //     existing team with its fixtures/results, not a fresh one. The
  //     existing row's name/city/leagueType/verified are kept as they are;
  //     the request's leagueType is ignored on this path;
  //   - no match -> the original create path.
  // A per-key transaction-scoped advisory lock serialises concurrent
  // registrations of the same (name, city), so two racing requests cannot
  // both pass the match check and create duplicates; the reassignment
  // itself is an updateMany guarded on `createdById: null`, so even
  // without the lock two claimants of one dormant team cannot both win.
  async createTeam(userId: string, dto: CreateTeamDto): Promise<CreateTeamResult> {
    // Only someone aged 18 or over runs a team: this covers a new team and taking over a team that has no organiser,
    // the only two ways a person becomes an organiser. Teams that already exist are not changed here.
    const creator = await this.prisma.user.findUnique({ where: { id: userId }, select: { isMinor: true } });
    if (!creator || creator.isMinor) {
      throw new ForbiddenException('Teams can only be created by someone aged 18 or over');
    }
    const name = dto.name.trim();
    const city = dto.city.trim();
    // TRN-3D1: the age-proof documents of players released when a takeover withdraws the previous organiser's entries.
    let releasedAgeProofKeys: string[] = [];

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${teamIdentityKey(name, city)}))`;

      const matches = await tx.grassrootsTeam.findMany({
        where: {
          name: { equals: name, mode: 'insensitive' },
          city: { equals: city, mode: 'insensitive' },
        },
        orderBy: { id: 'asc' },
        select: TEAM_SELECT,
      });

      if (matches.some((m) => m.createdById !== null)) {
        throw new ConflictException('A team with this name already exists in this city');
      }

      let team: GrassrootsTeamView;
      let reclaimed = false;
      const dormant = matches[0];
      // Screen only a genuinely new record: a takeover republishes the
      // existing, already-public name/city unchanged, so the submitter is
      // not disclosing anything new. Thrown inside the transaction, before
      // any write, so a refused submission leaves nothing behind.
      const sensitiveFlags = dormant
        ? []
        : gateSensitiveContent({ name, city }, dto.confirmSensitive);
      if (dormant) {
        const claimed = await tx.grassrootsTeam.updateMany({
          where: { id: dormant.id, createdById: null },
          data: { createdById: userId },
        });
        if (claimed.count === 0) {
          throw new ConflictException('A team with this name already exists in this city');
        }
        // CH-H35: a new organiser starts with an empty roster. Players (and any guardian) agreed to be on the
        // PREVIOUS organiser's team, so nothing carries over.
        await tx.grassrootsTeamMember.deleteMany({ where: { teamId: dormant.id } });
        // TRN-2A: the same goes for a tournament entry the previous organiser made, if the tournament has not
        // started: it is withdrawn and the new organiser enters again if they want to.
        // TRN-3D1: and the players on those entries are released (their contact details and documents go).
        releasedAgeProofKeys = await withdrawEntriesOnReclaim(tx, dormant.id);
        team = { ...dormant, createdById: userId };
        reclaimed = true;
      } else {
        team = await tx.grassrootsTeam.create({
          data: {
            name,
            city,
            leagueType: dto.leagueType,
            createdById: userId,
            // `verified` stays at its @default(false). No endpoint sets it in
            // MVP -- it's an operations/trust decision, not self-service.
          },
          select: TEAM_SELECT,
        });
      }

      if (sensitiveFlags.length > 0) {
        await this.logSensitiveContentReport(tx, 'grassroots_team', team.id, sensitiveFlags);
      }

      await tx.user.update({
        where: { id: userId },
        data: { isTeamOrganiser: true },
      });

      return reclaimed
        ? {
            ...team,
            reclaimed: true,
            message:
              'This team was already registered on Soccernity but had no organiser. You are now its organiser, and its existing fixtures and results are unchanged.',
          }
        : { ...team, reclaimed: false };
    });
    // Best effort, AFTER the commit; a file a set-aside record protects is kept (removeAgeProofFiles asks the rule).
    await removeAgeProofFiles(this.storage, this.logger, releasedAgeProofKeys, { db: this.prisma, now: new Date() });
    return result;
  }

  // Logs a flagged-AND-confirmed submission into the existing Moderation
  // Queue (the Report table) -- no parallel queue. Runs inside the same
  // transaction as the record it describes, so a report never exists for a
  // record that failed to save and vice versa. reporterId and
  // reporterContactEmail are both null: the only report shape that is
  // neither a logged-in user's nor a public reporter's (the public route
  // requires the email), i.e. system-generated. The reason carries an
  // [Automated ...] prefix and lists flagged field names + categories,
  // never the text itself. Severity stays at its default; concernsMinor
  // stays false (inferring it from leagueType school/academy is a flagged
  // follow-up, not decided here).
  private async logSensitiveContentReport(
    tx: Prisma.TransactionClient,
    targetType: 'grassroots_team' | 'fixture',
    targetId: string,
    flags: SensitiveFieldFlag[],
  ): Promise<void> {
    await tx.report.create({
      data: {
        reporterId: null,
        targetType,
        targetId,
        reason: buildSensitiveContentReportReason(flags),
      },
    });
  }

  // DELETE /teams/:id -- the smallest team-deletion capability, existing
  // only so a caller who does not want to take over a dormant team can
  // clear the way for a genuinely new one. Deliberately narrow:
  //   - DORMANT teams only (createdById null). A live team is never
  //     end-user-deletable: 409, under any framing.
  //   - Only a team with NO fixtures (as teamA or teamB). Fixtures/results
  //     are other organisers' records too, so a team with history can only
  //     be taken over via POST /teams, never deleted: 409.
  //   - 404 (existence) settles before 409 (state), the module convention.
  // Who may call it (currently any consent-confirmed user) is a Decision
  // Log candidate, see grassroots/README.md.
  // The removal is recorded (grassroots_team.deleted, the admin who did it and the team's name), in the same transaction.
  async deleteDormantTeam(teamId: string, adminId: string): Promise<void> {
    let ageProofKeys: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      const team = await tx.grassrootsTeam.findUnique({
        where: { id: teamId },
        select: { id: true, name: true, createdById: true, _count: { select: { fixturesHome: true, fixturesAway: true } } },
      });
      if (!team) {
        throw new NotFoundException('Team not found');
      }
      if (team.createdById !== null) {
        throw new ConflictException('Only a team with no organiser can be deleted');
      }
      if (team._count.fixturesHome + team._count.fixturesAway > 0) {
        throw new ConflictException(
          'This team has fixtures on record and cannot be deleted; register it to take it over instead',
        );
      }
      // TRN-2A: a team that is entered in a tournament that is open or running is not deleted. Otherwise its
      // entries go with it (RESTRICT foreign key). Both rolled back by a failed guard below.
      await assertTeamNotInPlay(tx, teamId);
      ageProofKeys = await deleteTeamEntries(tx, teamId);
      // CH-H35: roster rows go first (RESTRICT foreign key). A failed guard below rolls this back with it.
      await tx.grassrootsTeamMember.deleteMany({ where: { teamId } });
      // Guarded on createdById: null so a reclaim landing between the read
      // and the delete cannot delete a now-live team.
      const deleted = await tx.grassrootsTeam.deleteMany({ where: { id: teamId, createdById: null } });
      if (deleted.count === 0) {
        throw new ConflictException('Only a team with no organiser can be deleted');
      }
      await tx.adminActionLog.create({
        data: {
          adminId,
          action: ADMIN_ACTION_LOG_ACTIONS.GRASSROOTS_TEAM_DELETED,
          targetType: ADMIN_ACTION_LOG_TARGET_TYPES.GRASSROOTS_TEAM,
          targetId: teamId,
          notes: `name "${team.name}"`,
        },
      });
    });
    // TRN-3A: best effort, AFTER the commit; no row points at these documents any more.
    await deleteAgeProofObjects(this.storage, this.logger, ageProofKeys, { db: this.prisma, now: new Date() });
  }

  // GET /teams/:id. 404 for a non-existent id, never a null 200 — matching
  // FeedService.getPostById / ClubsService.getClubById. No organiser PII.
  async getTeamById(teamId: string): Promise<GrassrootsTeamView> {
    const team = await this.prisma.grassrootsTeam.findUnique({
      where: { id: teamId },
      select: TEAM_SELECT,
    });
    if (!team) {
      throw new NotFoundException('Team not found');
    }
    return team;
  }

  // GET /teams?city=. Keyset pagination alphabetically by name, id
  // tiebreaker — GrassrootsTeam has no timestamp column (same as ClubPage
  // — see cursor.util.ts). `city` is an optional exact-match equality
  // filter ANDed alongside the cursor filter.
  async listTeams(query: ListTeamsQueryDto): Promise<TeamPage> {
    const limit = Math.min(query.limit ?? GRASSROOTS_DEFAULT_PAGE_SIZE, GRASSROOTS_MAX_PAGE_SIZE);

    const filters: Prisma.GrassrootsTeamWhereInput[] = [];
    if (query.city) filters.push({ city: query.city });
    if (query.cursor) {
      const cursor = decodeTeamCursor(query.cursor);
      filters.push({
        OR: [{ name: { gt: cursor.name } }, { name: cursor.name, id: { gt: cursor.id } }],
      });
    }
    const where: Prisma.GrassrootsTeamWhereInput = filters.length > 0 ? { AND: filters } : {};

    const rows = await this.prisma.grassrootsTeam.findMany({
      where,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      select: TEAM_SELECT,
    });

    const hasMore = rows.length > limit;
    const trimmed = hasMore ? rows.slice(0, limit) : rows;
    const last = trimmed[trimmed.length - 1];
    const nextCursor =
      hasMore && last ? encodeTeamCursor({ name: last.name, id: last.id }) : null;

    return { items: trimmed, nextCursor };
  }

  // Shared existence check — mirrors ClubsService.assertClubExists /
  // FeedService.assertPostExists. Public so future callers (and the
  // GET /teams/:id/fixtures path) can reuse it without the heavier
  // getTeamById select.
  async assertTeamExists(teamId: string): Promise<void> {
    const team = await this.prisma.grassrootsTeam.findUnique({
      where: { id: teamId },
      select: { id: true },
    });
    if (!team) {
      throw new NotFoundException('Team not found');
    }
  }

  // ---------- Fixtures ----------

  // POST /fixtures. Permission model (Decision Log #255): the caller must
  // be the `createdById` of teamA — the team registering the fixture.
  // "Either team's creator may create a fixture" was considered and NOT
  // chosen (a fixture is created by the organiser scheduling it, from
  // their own team's context).
  //
  // Ordering, matching FeedService.deleteComment: resource existence
  // (404) is settled before authorization (403). So both teams are
  // asserted to exist first, THEN the teamA-creator check runs.
  async createFixture(userId: string, dto: CreateFixtureDto): Promise<FixtureView> {
    await this.assertTeamExists(dto.teamAId);
    if (dto.teamBId !== undefined) {
      await this.assertTeamExists(dto.teamBId);
    }

    // A team cannot play itself. Checked after existence so a bad id still
    // 404s rather than 400.
    // A new fixture is for a match still to come (Decision Log #1063). The small allowance lets an organiser add a match that
    // has just kicked off. Existing fixtures are untouched: results are still logged on them whenever they were played.
    if (new Date(dto.scheduledAt).getTime() < Date.now() - FIXTURE_START_GRACE_MS) {
      throw new BadRequestException('Choose a date and time that has not passed yet.');
    }

    if (dto.teamBId !== undefined && dto.teamBId === dto.teamAId) {
      throw new BadRequestException('A fixture cannot have the same team on both sides');
    }

    // teamBId XOR opponentName (or neither) — the cross-field rule for the
    // away side (Decision Log #256). An empty/whitespace-only opponentName
    // is treated as absent (never stored as "").
    const opponentName = dto.opponentName?.trim() || undefined;
    if (dto.teamBId !== undefined && opponentName !== undefined) {
      throw new BadRequestException(
        'Provide either a registered opponent team or an opponent name, not both.',
      );
    }

    const teamA = await this.prisma.grassrootsTeam.findUniqueOrThrow({
      where: { id: dto.teamAId },
      select: { createdById: true },
    });
    if (teamA.createdById !== userId) {
      throw new ForbiddenException('You may only create fixtures for a team you registered');
    }

    // Pre-publication sensitive-content screen over the free-text fields.
    // After the 403 so a non-organiser learns nothing about the screen;
    // before any write, so a refused submission saves nothing.
    const sensitiveFlags = gateSensitiveContent(
      { opponentName, venue: dto.venue },
      dto.confirmSensitive,
    );

    // teamB's createdById, needed only to pick the fixture_scheduled
    // Notification recipient below — stays null when the away side is a
    // free-text opponentName (no registered team, so no one to notify).
    let teamBCreatedById: string | null = null;
    if (dto.teamBId !== undefined) {
      const teamB = await this.prisma.grassrootsTeam.findUniqueOrThrow({
        where: { id: dto.teamBId },
        select: { createdById: true },
      });
      teamBCreatedById = teamB.createdById;
    }

    return this.prisma.$transaction(async (tx) => {
      const fixture = await tx.fixture.create({
        data: {
          teamAId: dto.teamAId,
          teamBId: dto.teamBId ?? null,
          // null (not "") when absent or whitespace-only.
          opponentName: opponentName ?? null,
          scheduledAt: new Date(dto.scheduledAt),
          venue: dto.venue ?? null,
          // Against a registered team, the fixture waits for that team's organiser, unless the same person
          // organises both teams (nobody else to ask).
          teamBAcceptedAt: teamBCreatedById !== null && teamBCreatedById === userId ? new Date() : null,
          // status stays at its @default('scheduled').
        },
        select: FIXTURE_SELECT,
      });

      if (sensitiveFlags.length > 0) {
        await this.logSensitiveContentReport(tx, 'fixture', fixture.id, sensitiveFlags);
      }

      // fixture_scheduled Notification (Decision Log #87's audit) --
      // recipient is teamB's organiser, only when teamB is a real
      // registered team (a free-text opponentName has no user to
      // notify). Guarded against self-notification: the schema does not
      // stop one person from being createdById of BOTH teamA and teamB
      // (two different teams they registered themselves), in which case
      // teamAId !== teamBId is true but the recipient would still be the
      // actor -- skipped in that case.
      // B-197: and not where the two organisers have a Block between them.
      if (
        teamBCreatedById !== null &&
        teamBCreatedById !== userId &&
        !(await hasBlockBetween(tx, userId, teamBCreatedById))
      ) {
        await tx.notification.create({
          data: {
            userId: teamBCreatedById,
            type: 'fixture_scheduled',
            payloadRefId: fixture.id,
          },
        });
      }

      return fixture;
    });
  }

  // GET /fixtures/:id. 404 for a non-existent id. Includes status, both
  // teams (minimal shape), and the result if present.
  async getFixtureById(fixtureId: string): Promise<FixtureView> {
    const fixture = await this.prisma.fixture.findUnique({
      where: { id: fixtureId },
      select: FIXTURE_SELECT,
    });
    if (!fixture) {
      throw new NotFoundException('Fixture not found');
    }
    return fixture;
  }

  // GET /teams/:id/fixtures. Every fixture the team is in (as teamA OR
  // teamB), keyset-paginated newest-scheduled-first. 404 if the team
  // itself is missing.
  async listTeamFixtures(teamId: string, query: ListFixturesQueryDto): Promise<FixturePage> {
    await this.assertTeamExists(teamId);

    const limit = Math.min(query.limit ?? GRASSROOTS_DEFAULT_PAGE_SIZE, GRASSROOTS_MAX_PAGE_SIZE);

    const filters: Prisma.FixtureWhereInput[] = [
      // A fixture that is still waiting for teamB's organiser is not listed on teamB's page.
      { OR: [{ teamAId: teamId }, { teamBId: teamId, teamBAcceptedAt: { not: null } }] },
    ];
    if (query.cursor) {
      const cursor = decodeFixtureCursor(query.cursor);
      // Descending (newest-first) keyset: "before this (scheduledAt, id)".
      filters.push({
        OR: [
          { scheduledAt: { lt: cursor.scheduledAt } },
          { scheduledAt: cursor.scheduledAt, id: { lt: cursor.id } },
        ],
      });
    }

    const rows = await this.prisma.fixture.findMany({
      where: { AND: filters },
      orderBy: [{ scheduledAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: FIXTURE_SELECT,
    });

    const hasMore = rows.length > limit;
    const trimmed = hasMore ? rows.slice(0, limit) : rows;
    const last = trimmed[trimmed.length - 1];
    const nextCursor =
      hasMore && last ? encodeFixtureCursor({ scheduledAt: last.scheduledAt, id: last.id }) : null;

    return { items: trimmed, nextCursor };
  }

  // POST /fixtures/:id/result. Permission model (Decision Log #255): the
  // caller must be the creator of EITHER team in the fixture (unlike
  // POST /fixtures, which is teamA-only).
  //
  // "First submission is final" race fix, enforced at the API layer:
  //   - Pre-checks (outside the transaction): 404 fixture, 403 not a
  //     manager, 409 wrong status. Ordered existence -> authz -> state so
  //     the status of the fixture is never leaked to a non-manager.
  //   - Inside a single interactive $transaction: re-read the fixture; if
  //     a Result row already exists -> 409 (never overwrite); create the
  //     Result with enteredById = caller; move the fixture to full_time.
  //   - Result.fixtureId is @unique, so a genuine concurrent race (both
  //     requests pass the pre-check, both enter their transaction) has one
  //     winner and one P2002 on tx.result.create — caught and re-thrown as
  //     the SAME 409, never a raw 500. Same belt-and-braces pattern as
  //     FeedService.likePost's P2002 handling.
  async logResult(userId: string, fixtureId: string, dto: LogResultDto): Promise<FixtureView> {
    const fixture = await this.loadFixtureForAuthz(fixtureId);
    this.assertFixtureManager(fixture, userId);
    this.assertFixtureAccepted(fixture);

    // Order matters: "a result already exists" is checked BEFORE the
    // status check, so the "first write is final" case reports the
    // informative message rather than "wrong status" (a fixture with a
    // result is always already full_time). The status check still fires
    // for the other path to full_time — a PATCH live -> full_time with no
    // score entered, after which logResult must not be usable.
    if (fixture.result) {
      // Fast path — a result already exists. The transaction below is the
      // authoritative check; this just avoids opening one needlessly.
      throw new ConflictException(
        "A result has already been recorded for this fixture and can't be changed",
      );
    }
    if (fixture.status !== 'scheduled' && fixture.status !== 'live') {
      throw new ConflictException(
        `A result can only be recorded while a fixture is "scheduled" or "live" (this fixture is "${fixture.status}")`,
      );
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const fresh = await tx.fixture.findUniqueOrThrow({
          where: { id: fixtureId },
          select: { status: true, result: { select: { id: true } } },
        });
        if (fresh.result) {
          throw new ConflictException(
            "A result has already been recorded for this fixture and can't be changed",
          );
        }
        if (fresh.status !== 'scheduled' && fresh.status !== 'live') {
          throw new ConflictException(
            `A result can only be recorded while a fixture is "scheduled" or "live" (this fixture is "${fresh.status}")`,
          );
        }

        await tx.result.create({
          data: {
            fixtureId,
            scoreA: dto.scoreA,
            scoreB: dto.scoreB,
            enteredById: userId,
          },
        });
        await tx.fixture.update({ where: { id: fixtureId }, data: { status: 'full_time' } });

        // result_logged Notification (Decision Log #87's audit) --
        // recipient is the OTHER team's organiser, never the submitter.
        // `fixture` here is FIXTURE_AUTHZ_SELECT's shape, loaded before
        // this transaction by loadFixtureForAuthz. Skipped when there's
        // no registered teamB (free-text opponent -- no one to notify)
        // or when the same person manages both teams (self-notification,
        // since "the other side" would still resolve to the actor).
        const otherManagerId =
          userId === fixture.teamA.createdById
            ? fixture.teamB?.createdById ?? null
            : fixture.teamA.createdById;
        if (
          otherManagerId !== null &&
          otherManagerId !== userId &&
          !(await hasBlockBetween(tx, userId, otherManagerId))
        ) {
          await tx.notification.create({
            data: { userId: otherManagerId, type: 'result_logged', payloadRefId: fixtureId },
          });
        }

        return tx.fixture.findUniqueOrThrow({ where: { id: fixtureId }, select: FIXTURE_SELECT });
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        // The true concurrent race: another request created the Result row
        // between this request's pre-check and its own tx.result.create.
        throw new ConflictException(
          "A result has already been recorded for this fixture and can't be changed",
        );
      }
      throw err;
    }
  }

  // PATCH /fixtures/:id/status — the dedicated status-transition endpoint
  // (Decision Log #254). Permission model: same as logResult — either
  // team's creator. Body target is `live` | `full_time` (DTO-validated);
  // this enforces the legal machine:
  //   scheduled -> live       ("Start match")
  //   live      -> full_time  ("End match" with no score entered)
  // Everything else (full_time -> *, scheduled -> full_time via this
  // route, a no-op same-status PATCH, any backwards move) -> 409 naming
  // the current and requested status.
  async updateFixtureStatus(
    userId: string,
    fixtureId: string,
    dto: UpdateFixtureStatusDto,
  ): Promise<FixtureView> {
    const fixture = await this.loadFixtureForAuthz(fixtureId);
    this.assertFixtureManager(fixture, userId);
    this.assertFixtureAccepted(fixture);

    const allowed = LEGAL_STATUS_TRANSITIONS[fixture.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw new ConflictException(
        `A fixture cannot move from "${fixture.status}" to "${dto.status}"`,
      );
    }

    await this.prisma.fixture.update({ where: { id: fixtureId }, data: { status: dto.status } });
    return this.prisma.fixture.findUniqueOrThrow({ where: { id: fixtureId }, select: FIXTURE_SELECT });
  }

  // GET /fixtures/waiting. The fixtures waiting for the signed-in person to accept: the second team is one they
  // organise and teamBAcceptedAt is still null. Newest first (the same (scheduledAt, id) keyset as the team list, so
  // the same cursor and page size). A fixture created by someone with a Block between them and the caller is left out,
  // the same rule as the notification. Nobody else's fixtures can appear: the filter is the caller's own teams.
  async listFixturesWaitingForMe(userId: string, query: ListFixturesQueryDto): Promise<WaitingFixturePage> {
    const limit = Math.min(query.limit ?? GRASSROOTS_DEFAULT_PAGE_SIZE, GRASSROOTS_MAX_PAGE_SIZE);

    const filters: Prisma.FixtureWhereInput[] = [
      {
        teamBId: { not: null },
        teamBAcceptedAt: null,
        teamB: { is: { createdById: userId } },
        teamA: { is: { OR: [{ createdById: null }, { createdBy: { is: notBlockedWith(userId) } }] } },
      },
    ];
    if (query.cursor) {
      const cursor = decodeFixtureCursor(query.cursor);
      filters.push({
        OR: [
          { scheduledAt: { lt: cursor.scheduledAt } },
          { scheduledAt: cursor.scheduledAt, id: { lt: cursor.id } },
        ],
      });
    }

    const rows = await this.prisma.fixture.findMany({
      where: { AND: filters },
      orderBy: [{ scheduledAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: WAITING_FIXTURE_SELECT,
    });

    const hasMore = rows.length > limit;
    const trimmed = hasMore ? rows.slice(0, limit) : rows;
    const last = trimmed[trimmed.length - 1];
    const nextCursor =
      hasMore && last ? encodeFixtureCursor({ scheduledAt: last.scheduledAt, id: last.id }) : null;

    return { items: trimmed, nextCursor };
  }

  // POST /fixtures/:id/accept. Only the organiser of the fixture's teamB (the registered opponent) may accept; anyone
  // else is a 403, a missing fixture a 404, and a fixture with no registered teamB a 409 (nobody has anything to
  // accept). Accepting again is a no-op that returns the fixture as it is.
  async acceptFixture(userId: string, fixtureId: string): Promise<FixtureView> {
    const fixture = await this.loadFixtureForAuthz(fixtureId);
    if (fixture.teamBId === null || fixture.teamB === null) {
      if (fixture.teamA.createdById !== userId) {
        throw new ForbiddenException('Only the organiser of the opposing team can accept this fixture');
      }
      throw new ConflictException('This fixture has no registered opponent to accept it');
    }
    if (fixture.teamB.createdById !== userId) {
      throw new ForbiddenException('Only the organiser of the opposing team can accept this fixture');
    }
    if (fixture.teamBAcceptedAt === null) {
      // updateMany with the null guard: two taps at once accept it once. Only the request that really changed the
      // row tells the creating organiser, so a second tap or a retry never sends a second notification.
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.fixture.updateMany({
          where: { id: fixtureId, teamBAcceptedAt: null },
          data: { teamBAcceptedAt: new Date() },
        });
        if (count === 0) {
          // Nothing changed: either it was accepted a moment ago (fine, the same no-op as above) or the other
          // organiser declined it at the same moment and it is gone.
          const stillThere = await tx.fixture.findUnique({ where: { id: fixtureId }, select: { id: true } });
          if (!stillThere) throw new ConflictException(FIXTURE_NO_LONGER_WAITING);
        }
        const creatorId = fixture.teamA.createdById;
        // B-197: and not where the two organisers have a Block between them. creatorId is null for a dormant team.
        if (count === 1 && creatorId !== null && creatorId !== userId && !(await hasBlockBetween(tx, userId, creatorId))) {
          await tx.notification.create({
            data: { userId: creatorId, type: 'fixture_accepted', payloadRefId: fixtureId },
          });
        }
      });
    }
    return this.prisma.fixture.findUniqueOrThrow({ where: { id: fixtureId }, select: FIXTURE_SELECT });
  }

  // POST /fixtures/:id/cancel. Either team's organiser may opt out of a fixture that is accepted (or has no registered
  // opponent to accept it) and has not started. The status becomes the terminal `cancelled`; nothing else about the
  // fixture changes and nothing moves it on (no start, no result). Order: 404 missing, 403 not an organiser of either
  // team, then state: already cancelled is a no-op 200 (a second tap, or the other organiser got there first), a fixture
  // still waiting to be accepted is a 409 (the opposing organiser declines it, the creating organiser withdraws it), and live or full_time is a 409 naming the
  // status. The other side's organiser is told once, by the request that really changed the row, unless a Block stands
  // between the two or both teams have the same organiser.
  async cancelFixture(userId: string, fixtureId: string): Promise<FixtureView> {
    const fixture = await this.loadFixtureForAuthz(fixtureId);
    this.assertFixtureManager(fixture, userId);

    if (fixture.status !== 'cancelled') {
      if (fixture.teamBId !== null && fixture.teamBAcceptedAt === null) {
        throw new ConflictException('This fixture is still waiting to be accepted, so there is nothing to cancel yet');
      }
      if (fixture.status !== 'scheduled') {
        throw new ConflictException(
          `A fixture can only be cancelled before it starts (this fixture is "${fixture.status}")`,
        );
      }

      const otherId =
        fixture.teamA.createdById === userId ? (fixture.teamB?.createdById ?? null) : fixture.teamA.createdById;
      const changed = await this.prisma.$transaction(async (tx) => {
        // Guarded on the status still being "scheduled": a start or a result that got in first wins, and two taps cancel once.
        const { count } = await tx.fixture.updateMany({
          where: { id: fixtureId, status: 'scheduled' },
          data: { status: 'cancelled' },
        });
        // B-197: and not where the two organisers have a Block between them. otherId is null for a free-text
        // opponent or a dormant team.
        if (count === 1 && otherId !== null && otherId !== userId && !(await hasBlockBetween(tx, userId, otherId))) {
          await tx.notification.create({
            data: { userId: otherId, type: 'fixture_cancelled', payloadRefId: fixtureId },
          });
        }
        return count === 1;
      });

      if (!changed) {
        const fresh = await this.prisma.fixture.findUniqueOrThrow({
          where: { id: fixtureId },
          select: { status: true },
        });
        if (fresh.status !== 'cancelled') {
          throw new ConflictException(
            `A fixture can only be cancelled before it starts (this fixture is "${fresh.status}")`,
          );
        }
      }
    }
    return this.prisma.fixture.findUniqueOrThrow({ where: { id: fixtureId }, select: FIXTURE_SELECT });
  }

  // POST /fixtures/:id/decline. The organiser of the fixture's registered opponent (teamB) says no to a fixture that is
  // still waiting for them, and it is removed for both teams. Refused like accept for anyone else (404 missing, 403 not
  // teamB's organiser, and for a fixture with no registered teamB the same 403 / 409 as accept). Once the fixture is
  // accepted, started or finished it can no longer be declined (409). The delete is guarded on the state that was read, so
  // a decline and an accept at the same moment have one winner; the loser is a 409 (a second decline of a fixture that
  // is already gone is a 404). The fixture_scheduled notices about it go in the same transaction, and the creating
  // organiser gets a fixture_declined notice that does not depend on the deleted row (it carries the two team ids).
  async declineFixture(userId: string, fixtureId: string): Promise<void> {
    const fixture = await this.loadFixtureForAuthz(fixtureId);
    if (fixture.teamBId === null || fixture.teamB === null) {
      if (fixture.teamA.createdById !== userId) {
        throw new ForbiddenException('Only the organiser of the opposing team can decline this fixture');
      }
      throw new ConflictException('This fixture has no registered opponent to decline it');
    }
    if (fixture.teamB.createdById !== userId) {
      throw new ForbiddenException('Only the organiser of the opposing team can decline this fixture');
    }
    if (fixture.teamBAcceptedAt !== null || fixture.status !== 'scheduled' || fixture.result !== null) {
      throw new ConflictException(FIXTURE_NO_LONGER_WAITING);
    }

    const teamBId = fixture.teamBId;
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.fixture.deleteMany({
        where: { id: fixtureId, teamBId, teamBAcceptedAt: null, status: 'scheduled', result: { is: null } },
      });
      if (count !== 1) {
        // Lost a race. Gone entirely: another decline got there first, so it answers like any missing fixture.
        // Still there: it was accepted (or moved on) a moment ago.
        const stillThere = await tx.fixture.findUnique({ where: { id: fixtureId }, select: { id: true } });
        if (!stillThere) throw new NotFoundException('Fixture not found');
        throw new ConflictException(FIXTURE_NO_LONGER_WAITING);
      }

      // Nothing may point at a fixture that no longer exists. A waiting fixture only ever has the "scheduled" notice;
      // the other two fixture types are listed so a stray one cannot be left behind either.
      await tx.notification.deleteMany({
        where: { payloadRefId: fixtureId, type: { in: ['fixture_scheduled', 'fixture_accepted', 'result_logged'] } },
      });

      const creatorId = fixture.teamA.createdById;
      // B-197: and not where the two organisers have a Block between them. creatorId is null for a dormant team.
      if (creatorId !== null && creatorId !== userId && !(await hasBlockBetween(tx, userId, creatorId))) {
        await tx.notification.create({
          data: {
            userId: creatorId,
            type: 'fixture_declined',
            // "<creating team id>:<declining team id>": the row names the declining team and opens the creating
            // team's page without the fixture. actorId is the decliner, for the read-time Block filter.
            payloadRefId: `${fixture.teamAId}:${teamBId}`,
            actorId: userId,
          },
        });
      }
    });
  }

  // POST /fixtures/:id/withdraw. The mirror of decline, for the CREATING side: the organiser of teamA takes back a fixture
  // that is still waiting for the registered opponent to accept it, and it is removed for both teams. Refused like decline:
  // 404 missing, 403 not teamA's organiser, and 409 (FIXTURE_NO_LONGER_WAITING) when nothing waits any more (accepted,
  // started, finished) or the fixture has no registered opponent (then nothing is waiting, and the existing cancel applies).
  // The delete is guarded on the state that was read, in a transaction, so a withdraw and an accept at the same moment have
  // one winner; the loser is a 409 (a second withdraw of a fixture that is already gone is a 404). The fixture's own notices
  // go in the same transaction, and the opposing organiser is told once with a fixture_withdrawn notice that does not depend
  // on the deleted row (it carries the two team ids), unless a Block stands between the two organisers or both teams have
  // the same organiser.
  async withdrawFixture(userId: string, fixtureId: string): Promise<void> {
    const fixture = await this.loadFixtureForAuthz(fixtureId);
    if (fixture.teamA.createdById !== userId) {
      throw new ForbiddenException('Only the organiser of the team that created this fixture can withdraw it');
    }
    if (
      fixture.teamBId === null ||
      fixture.teamB === null ||
      fixture.teamBAcceptedAt !== null ||
      fixture.status !== 'scheduled' ||
      fixture.result !== null
    ) {
      throw new ConflictException(FIXTURE_NO_LONGER_WAITING);
    }

    const teamBId = fixture.teamBId;
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.fixture.deleteMany({
        where: { id: fixtureId, teamBId, teamBAcceptedAt: null, status: 'scheduled', result: { is: null } },
      });
      if (count !== 1) {
        // Lost a race. Gone entirely: it was withdrawn or declined a moment ago, so it answers like any missing fixture.
        // Still there: it was accepted (or moved on) a moment ago.
        const stillThere = await tx.fixture.findUnique({ where: { id: fixtureId }, select: { id: true } });
        if (!stillThere) throw new NotFoundException('Fixture not found');
        throw new ConflictException(FIXTURE_NO_LONGER_WAITING);
      }

      // Nothing may point at a fixture that no longer exists (same list as decline).
      await tx.notification.deleteMany({
        where: { payloadRefId: fixtureId, type: { in: ['fixture_scheduled', 'fixture_accepted', 'result_logged'] } },
      });

      const opposingId = fixture.teamB?.createdById ?? null;
      // B-197: and not where the two organisers have a Block between them. opposingId is null for a dormant team.
      if (opposingId !== null && opposingId !== userId && !(await hasBlockBetween(tx, userId, opposingId))) {
        await tx.notification.create({
          data: {
            userId: opposingId,
            type: 'fixture_withdrawn',
            // "<creating team id>:<opposing team id>": the row names the creating team and opens the opposing team's
            // page without the fixture. actorId is the withdrawing organiser, for the read-time Block filter.
            payloadRefId: `${fixture.teamAId}:${teamBId}`,
            actorId: userId,
          },
        });
      }
    });
  }

  // ---------- shared helpers ----------

  // A fixture against a registered team does not count until that team's organiser has accepted it: no status change
  // and no result in the meantime.
  private assertFixtureAccepted(fixture: FixtureAuthzRow): void {
    if (fixture.teamBId !== null && fixture.teamBAcceptedAt === null) {
      throw new ConflictException("This fixture is waiting for the opposing team's organiser to accept it");
    }
  }

  private async loadFixtureForAuthz(fixtureId: string): Promise<FixtureAuthzRow> {
    const fixture = await this.prisma.fixture.findUnique({
      where: { id: fixtureId },
      select: FIXTURE_AUTHZ_SELECT,
    });
    if (!fixture) {
      throw new NotFoundException('Fixture not found');
    }
    return fixture;
  }

  // The caller must be the createdById of teamA, OR (when teamB is set)
  // the createdById of teamB. Neither -> 403, the same "authenticated but
  // not authorized for this resource" convention
  // FeedService.deleteComment / UsersController.assertSelf established.
  private assertFixtureManager(fixture: FixtureAuthzRow, userId: string): void {
    const isTeamAManager = fixture.teamA.createdById === userId;
    const isTeamBManager = fixture.teamBId !== null && fixture.teamB?.createdById === userId;
    if (!isTeamAManager && !isTeamBManager) {
      throw new ForbiddenException(
        'You may only manage fixtures for a team you registered',
      );
    }
  }
}
