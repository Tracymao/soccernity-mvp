import { Prisma } from '@prisma/client';

// backend/w6-purge-anonymised-rows (B-043; Decision Log #375, supersedes #344, builds on #341).
//
// Everything that still points at a User row, and what the purge timer does about it. The purge
// (AnonymizedRowPurgeService) hard-deletes an anonymised User row only if NOTHING here still refers to
// it. The "is there anything left" test is explicit -- one lookup per reference, never "try the DELETE and
// see what the database says" -- because five of the foreign keys into User CASCADE (ContestEntry,
// ContestRoundWinner, ContestStanding, PointsLedgerEntry, CommunityGroup.createdById), so a DELETE would
// silently destroy their rows instead of refusing, and because several references have no foreign key at
// all (Report.targetId, RevokedUsername.userId, AdminActionLog.targetId, ...), so no DELETE would ever
// complain about them.
//
// THE FOREIGN-KEY LIST IS DERIVED, NOT TYPED. userForeignKeyRelations() reads Prisma.dmmf, so a model
// added next year with a relation to User is checked automatically (fail safe: it blocks the purge) with
// no edit here. The two classification lists below exist so a human has to DECIDE what each relation is:
// anonymized-row-purge.references.spec.ts fails the build when a derived relation is in neither list.
//
// Both lists BLOCK the purge. They differ only in why a surviving row is expected or not:
//   CONTENT_RELATIONS               a record the anonymiser deliberately leaves behind (it keeps content
//                                   other users depend on, #341). A row here is the NORMAL reason an
//                                   anonymised user is not purged.
//   ANONYMISER_DELETES_RELATIONS    rows AccountDeletionSweepService.anonymizeUser removes (or nulls)
//                                   itself, in the same transaction that sets anonymizedAt. A row still
//                                   here 30 days later is an ANOMALY (something wrote to an anonymised
//                                   account). It also blocks -- a DELETE would fail on RESTRICT or
//                                   silently cascade -- but is logged as an anomaly, not as content.

/** "Model.field" of a relation FIELD on the model that owns the foreign key. */
export type RelationKey = string;

export interface UserForeignKeyRelation {
  model: string;
  /** The relation field, e.g. "author". */
  field: string;
  /** The foreign-key scalar on `model`, e.g. "authorId". */
  fkField: string;
  /** Prisma delegate name, e.g. "post". */
  delegate: string;
  key: RelationKey;
}

export function userForeignKeyRelations(): UserForeignKeyRelation[] {
  const out: UserForeignKeyRelation[] = [];
  for (const model of Prisma.dmmf.datamodel.models) {
    for (const f of model.fields) {
      if (f.kind !== 'object' || f.type !== 'User') continue;
      const from = f.relationFromFields ?? [];
      if (from.length !== 1) continue; // the inverse (list) side, or a composite key (none exists)
      out.push({
        model: model.name,
        field: f.name,
        fkField: from[0],
        delegate: model.name.charAt(0).toLowerCase() + model.name.slice(1),
        key: `${model.name}.${f.name}`,
      });
    }
  }
  return out;
}

/**
 * Implicit many-to-many relations User takes part in (Prisma's `_<RelationName>` join tables). There is
 * no model for them in the dmmf, so they are listed by relation name. Today: ClubMembership.
 */
export function userImplicitManyToManyRelations(): string[] {
  const user = Prisma.dmmf.datamodel.models.find((m) => m.name === 'User');
  const names: string[] = [];
  for (const f of user?.fields ?? []) {
    if (f.kind !== 'object' || !f.isList) continue;
    const other = Prisma.dmmf.datamodel.models.find((m) => m.name === f.type);
    const back = other?.fields.find((o) => o.relationName === f.relationName && o.type === 'User');
    if (back?.isList) names.push(f.relationName ?? '');
  }
  return names.sort();
}

// ---- classification (a human decision per relation; the spec enforces completeness) ----

export const CONTENT_RELATIONS: readonly RelationKey[] = [
  'Result.enteredBy',
  'Post.author',
  'Comment.author',
  'CommunityGroup.createdBy', // CASCADE: a DELETE would take the whole group
  'Message.sender',
  'PostView.viewer',
  'Report.reporter',
  'LeaderboardEntry.user',
  'ContestEntry.user', // CASCADE
  'ContestRoundWinner.user', // CASCADE
  'ContestVote.voter',
  'ContestEngagement.user',
  'ContestStanding.user', // CASCADE
  'ContestFinalist.user', // CASCADE (B-300: the frozen finalist set)
  'PointsLedgerEntry.user', // CASCADE
  'PostMediaReport.reporter',
  // B-044: an admin legal / bad-faith hold is audit evidence of who held whom and why. It survives the
  // account, so it blocks the purge (veto-able default).
  'AccountHold.user',
  // B-046 (#444): anonymizeUser deletes the user's enquiries EXCEPT an escalated one, which follows the linked
  // report's retention; so what is left is escalated by design and blocks the purge, like a report.
  'ContactEnquiry.user',
];

export const ANONYMISER_DELETES_RELATIONS: readonly RelationKey[] = [
  'Guardian.minorUser', // snapshotted into ConsentAuditRecord, then deleted
  'GrassrootsTeam.createdBy', // nulled
  'GrassrootsTeamMember.user', // CH-H35: roster rows; deleted
  'TournamentEntry.submittedBy', // TRN-2A: the entry stays with its team; the reference is nulled
  'TournamentPlayer.user', // TRN-3A: RESTRICT; the registration is deleted (emergency contact, hashes), its age-proof file after the commit
  'TournamentPlayer.addedBy', // TRN-3A: nullable RESTRICT; the registration stays with its team, the reference is nulled
  'BanterRoomMember.user', // CASCADE; deleted
  'CommunityGroupMember.user', // CASCADE; deleted
  'Notification.user',
  'SavedPost.user',
  'Like.user',
  'Follow.follower',
  'Follow.followee',
  'FollowRequest.requester', // deleted by anonymizeUser, like Follow
  'FollowRequest.target',
  'Block.blocker',
  'Block.blocked',
  'Mute.muter', // sprint-6/muted-accounts-list: deleted by anonymizeUser
  'Mute.muted',
  'MatchSubscription.user',
  'ContestImpression.viewer',
  // R116 (founder decision 2026-12-01): competition entries (predictions cascade with them) and votes.
  'CompetitionEntry.user', // CASCADE; deleted
  'CompetitionVote.voter', // CASCADE; deleted
  'PostMedia.uploader', // rows deleted; the files follow, a rejected one's private object too unless held / open report (B-283)
  'UserBackupCode.user', // B-086: CASCADE; deleted (credential material goes with the account's ability to sign in)
  'TwoFactorRecoveryRequest.user', // B-276: CASCADE; deleted (open recovery requests hold link-token hashes)
  'DataExportRequest.user', // B-060: RESTRICT; deleted (rows and stored files) at anonymisation and at minimisation
  'EmailChangeRequest.user', // B-059: CASCADE; deleted (an open request holds an address and a link-token hash)
  'NotificationPreference.user', // B-062: CASCADE; deleted (the person's own notification filter options)
  'PushSubscription.user', // B-285: CASCADE; deleted (browser push endpoints and keys)
  'MessageHide.user', // B-067: the user's own per-message "delete for me" rows; deleted
  'ConversationHide.user', // B-067: the user's own "delete chat" rows; deleted
  'DobCorrectionRequest.user', // RESTRICT; deleted in anonymizeUser (a pending correction holds an encrypted date of birth)
  'GuardianNoticeWithhold.user', // B-280: CASCADE; deleted in anonymizeUser (not in minimiseHeldUser: the flag stays)
];

/**
 * backend/b286-message-report-context (Decision Log #477). Models that hold EVIDENCE for a report and have no
 * relation to User of their own, so the two lists above cannot see them. Classified here so the decision is explicit:
 *   ReportContextMessage  the messages a reporter attached as context to a 'message' report. Its messageId is RESTRICT
 *                         on purpose, so such a message cannot be deleted while the report exists. It does NOT need an
 *                         entry of its own in the purge check: the SENDER of every message it points at is already
 *                         covered by 'Message.sender' (content) and 'Conversation.participantIds' (content), which
 *                         block the purge of any account that wrote or took part in the thread. A future retention
 *                         sweep for messages MUST skip any message that has a ReportContextMessage row.
 */
export const REPORT_EVIDENCE_MODELS: readonly string[] = ['ReportContextMessage'];

/** Implicit m2m relations the anonymiser clears itself (ClubPage membership). */
export const ANONYMISER_DELETES_IMPLICIT_M2M: readonly string[] = ['ClubMembership'];

/**
 * Relations that are in the schema but in NEITHER classification list. Empty when every relation has been
 * decided. The spec asserts it is empty (so a new model with a relation to User fails the build until
 * someone classifies it); `relations` is a parameter only so the spec can prove that it notices.
 */
export function unclassifiedRelationKeys(relations: readonly { key: RelationKey }[] = userForeignKeyRelations()): RelationKey[] {
  const known = new Set<RelationKey>([...CONTENT_RELATIONS, ...ANONYMISER_DELETES_RELATIONS]);
  return relations.map((r) => r.key).filter((k) => !known.has(k));
}

// ---- references with NO foreign key (found by reading the schema; the spec scans for new ones) ----

export type PlainReferenceClass = 'content' | 'excluded' | 'tolerated';

/**
 * "Model.field" -> what to do. 'content' blocks the purge. 'excluded' is intentionally not checked and
 * survives the purge by design. 'tolerated' is an opaque id on ANOTHER user's row that is allowed to dangle.
 */
export const PLAIN_USER_REFERENCES: Readonly<Record<string, PlainReferenceClass>> = {
  'Report.targetId': 'content', // targetType 'user', or a post/comment/message the user authored
  // Talents (Decision Log #649): the author's own opt-in on their own post. It goes with the post (cascade).
  'PostFeatureConsent.userId': 'content',
  // B-139 (founder decision 2026-10-30): blocks only while a hold is RUNNING. The record is deleted once its
  // user is anonymised and holdUntil has passed (AccountDeletionSweepService.anonymizeUser at anonymisation,
  // AnonymizedRowPurgeService.cleanupRevokedUsernames afterwards, and purgeOne for this row just before it
  // looks), so any record this check still finds is a running hold: it blocks this run, retried next run.
  'RevokedUsername.userId': 'content',
  // backend/b139-username-review (Decision Log #467): a revoked user's request for a review. Deleted by cascade with
  // its RevokedUsername record, and at anonymisation (anonymizeUser), so after the anonymiser has run none is left;
  // classified 'content' so a surviving request blocks the purge rather than being silently dropped.
  'UsernameReviewRequest.userId': 'content',
  // backend/b036-avatar-cover-check: retry bookkeeping of the avatar / cover image check (no image, no labels). Deleted at
  // anonymisation (deleteBehaviouralRows) and by the check's own cleanup, so none is left; classified 'content' so a
  // survivor blocks the purge rather than being silently dropped.
  'ProfileImageCheck.userId': 'content',
  // sprint-6/user-invitations (#865): the account an invitation led to, a plain column with no foreign key. The row holds the
  // invited address. It goes with the anonymised account: AnonymizedRowPurgeService.purgeOne deletes the user's accepted
  // invitation rows inside the purge transaction, just before this check, so none is left to block it. Classified 'content'
  // so that a row written between that delete and the check blocks this run (retried the next) rather than being dropped.
  'UserInvitation.acceptedUserId': 'content',
  'AdminActionLog.targetId': 'content', // targetType 'user'; veto-able default
  'ContestVoteEvent.voterId': 'content', // append-only audit of this user's votes
  // R116: deleted by anonymizeUser with the votes; 'content' so a survivor blocks the purge.
  'CompetitionVoteEvent.voterId': 'content',
  'AgeReclassificationLog.userId': 'content', // append-only audit; veto-able default
  'BanterRoom.createdBy': 'content', // the room survives its creator (a bare string, no FK)
  'Conversation.participantIds': 'content', // a thread this user is a party to
  'ConsentAuditRecord.minorUserId': 'excluded', // survives on its OWN 6-month clock (#42, #375)
  'Notification.actorId': 'tolerated', // another user's notification naming this user as the actor
};

// ---- the check ----

type Delegate = { findFirst: (args: unknown) => Promise<unknown> };

export interface Blocker {
  /** A stable label, e.g. "Post.author", "Report.targetId", "_ClubMembership". */
  label: string;
  kind: 'content' | 'anomaly';
}

/**
 * The first reference that stops this user's row being purged, or null if the row is clear. Order: content
 * first (the expected reasons), then anomalies. Every lookup is a plain read.
 */
export async function findFirstBlocker(db: Prisma.TransactionClient, userId: string): Promise<Blocker | null> {
  const relations = userForeignKeyRelations();
  const contentSet = new Set(CONTENT_RELATIONS);
  // Anything not classified as content is checked as an anomaly, INCLUDING a relation nobody classified
  // yet (fail safe; anonymized-row-purge.references.spec.ts makes that a build failure).
  const contentRelations = relations.filter((r) => contentSet.has(r.key));
  const otherRelations = relations.filter((r) => !contentSet.has(r.key));

  for (const r of contentRelations) {
    if (await hasRow(db, r, userId)) return { label: r.key, kind: 'content' };
  }
  const plain = await plainContentBlocker(db, userId);
  if (plain) return { label: plain, kind: 'content' };
  for (const r of otherRelations) {
    if (await hasRow(db, r, userId)) return { label: r.key, kind: 'anomaly' };
  }
  const club = await db.$queryRaw<{ found: number }[]>`
    SELECT 1 AS found FROM "_ClubMembership" WHERE "B" = ${userId} LIMIT 1
  `;
  if (club.length > 0) return { label: '_ClubMembership', kind: 'anomaly' };
  return null;
}

async function hasRow(db: Prisma.TransactionClient, r: UserForeignKeyRelation, userId: string): Promise<boolean> {
  const delegate = (db as unknown as Record<string, Delegate | undefined>)[r.delegate];
  if (!delegate) throw new Error(`Purge check: no Prisma delegate for ${r.model}`);
  const row = await delegate.findFirst({ where: { [r.fkField]: userId }, select: { [r.fkField]: true } });
  return row != null;
}

/** The label of the first no-foreign-key 'content' reference that still names this user, or null. */
async function plainContentBlocker(db: Prisma.TransactionClient, userId: string): Promise<string | null> {

  // Report: filed AGAINST the user, or against a post/comment/message they authored. Any status counts (a closed
  // report is still the moderation record). The reporter side is the Report.reporter foreign key.
  const reports = await db.$queryRaw<{ found: number }[]>`
    SELECT 1 AS found
    FROM "Report" r
    WHERE (r."targetType" = 'user' AND r."targetId" = ${userId})
       OR (r."targetType" = 'post' AND EXISTS (
             SELECT 1 FROM "Post" p WHERE p."id" = r."targetId" AND p."authorId" = ${userId}))
       OR (r."targetType" = 'comment' AND EXISTS (
             SELECT 1 FROM "Comment" c WHERE c."id" = r."targetId" AND c."authorId" = ${userId}))
       OR (r."targetType" = 'message' AND EXISTS (
             SELECT 1 FROM "Message" m WHERE m."id" = r."targetId" AND m."senderId" = ${userId}))
    LIMIT 1
  `;
  if (reports.length > 0) return 'Report.targetId';

  const checks: [string, () => Promise<unknown>][] = [
    ['RevokedUsername.userId', () => db.revokedUsername.findFirst({ where: { userId }, select: { id: true } })],
    ['UserInvitation.acceptedUserId', () => db.userInvitation.findFirst({ where: { acceptedUserId: userId }, select: { id: true } })],
    ['UsernameReviewRequest.userId', () => db.usernameReviewRequest.findFirst({ where: { userId }, select: { id: true } })],
    [
      'AdminActionLog.targetId',
      () => db.adminActionLog.findFirst({ where: { targetType: 'user', targetId: userId }, select: { id: true } }),
    ],
    [
      'ContestVoteEvent.voterId',
      () => db.contestVoteEvent.findFirst({ where: { voterId: userId }, select: { id: true } }),
    ],
    [
      'CompetitionVoteEvent.voterId',
      () => db.competitionVoteEvent.findFirst({ where: { voterId: userId }, select: { id: true } }),
    ],
    [
      'AgeReclassificationLog.userId',
      () => db.ageReclassificationLog.findFirst({ where: { userId }, select: { id: true } }),
    ],
    ['BanterRoom.createdBy', () => db.banterRoom.findFirst({ where: { createdBy: userId }, select: { id: true } })],
    [
      'Conversation.participantIds',
      () => db.conversation.findFirst({ where: { participantIds: { has: userId } }, select: { id: true } }),
    ],
  ];
  for (const [label, run] of checks) {
    if ((await run()) != null) return label;
  }
  return null;
}
