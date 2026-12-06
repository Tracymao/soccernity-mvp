import { Prisma } from '@prisma/client';
import {
  ANONYMISER_DELETES_IMPLICIT_M2M,
  ANONYMISER_DELETES_RELATIONS,
  CONTENT_RELATIONS,
  PLAIN_USER_REFERENCES,
  REPORT_EVIDENCE_MODELS,
  findFirstBlocker,
  unclassifiedRelationKeys,
  userForeignKeyRelations,
  userImplicitManyToManyRelations,
} from './anonymized-row-purge.references';

// backend/w6-purge-anonymised-rows (B-043; Decision Log #375).

const models = Prisma.dmmf.datamodel.models;

/** A transaction client in which every model's findFirst finds nothing and every raw query is empty. */
function emptyTx() {
  const tx: Record<string, unknown> = { $queryRaw: jest.fn().mockResolvedValue([]) };
  for (const m of models) {
    tx[m.name.charAt(0).toLowerCase() + m.name.slice(1)] = { findFirst: jest.fn().mockResolvedValue(null) };
  }
  return tx;
}
const asTx = (tx: Record<string, unknown>) => tx as unknown as Prisma.TransactionClient;

describe('purge reference classification', () => {
  it('every relation FROM a model TO User is classified as content or anonymiser-deletes', () => {
    // If this fails, a model with a relation to User was added. Decide which list it belongs in (see
    // anonymized-row-purge.references.ts); until then the purge treats it as a blocker, which is safe.
    expect(unclassifiedRelationKeys()).toEqual([]);
  });

  it('notices a NEW model with a relation to User that nobody classified', () => {
    const fake = { key: 'BrandNewThing.owner' };
    expect(unclassifiedRelationKeys([...userForeignKeyRelations(), fake])).toEqual(['BrandNewThing.owner']);
  });

  it('the two lists are disjoint and neither names a relation that no longer exists', () => {
    const derived = new Set(userForeignKeyRelations().map((r) => r.key));
    const overlap = CONTENT_RELATIONS.filter((k) => ANONYMISER_DELETES_RELATIONS.includes(k));
    expect(overlap).toEqual([]);
    expect([...CONTENT_RELATIONS, ...ANONYMISER_DELETES_RELATIONS].filter((k) => !derived.has(k))).toEqual([]);
  });

  it('every CASCADE foreign key into User is classified (a DELETE would silently destroy its rows)', () => {
    const cascading = userForeignKeyRelations().filter((r) => {
      const field = models.find((m) => m.name === r.model)?.fields.find((f) => f.name === r.field);
      return field?.relationOnDelete === 'Cascade';
    });
    // The five the register named, plus the two membership tables the anonymiser empties itself, plus the
    // two-factor backup codes it deletes (B-086), plus the open recovery requests (B-276), plus the withhold-guardian-
    // notices flag (B-280), plus the pending email-change requests (B-059).
    expect(cascading.map((r) => r.key).sort()).toEqual(
      [
        'BanterRoomMember.user',
        'CommunityGroup.createdBy',
        'CommunityGroupMember.user',
        'CompetitionEntry.user',
        'CompetitionVote.voter',
        'ContestEntry.user',
        'ContestFinalist.user',
        'ContestRoundWinner.user',
        'ContestStanding.user',
        'EmailChangeRequest.user',
        'GuardianNoticeWithhold.user',
        'NotificationPreference.user',
        'PushSubscription.user',
        'PointsLedgerEntry.user',
        'TwoFactorRecoveryRequest.user',
        'UserBackupCode.user',
      ].sort(),
    );
    expect(unclassifiedRelationKeys(cascading)).toEqual([]);
  });

  it('the implicit many-to-many relations User takes part in are the ones the anonymiser clears', () => {
    expect(userImplicitManyToManyRelations()).toEqual([...ANONYMISER_DELETES_IMPLICIT_M2M].sort());
  });

  it('every scalar column that looks like a plain user reference is classified (new ones fail the build)', () => {
    const fkScalars = new Set(userForeignKeyRelations().map((r) => `${r.model}.${r.fkField}`));
    // Any relation's own FK scalar (to any model) is not a "plain" reference.
    for (const m of models) {
      for (const f of m.fields) {
        if (f.kind === 'object') for (const from of f.relationFromFields ?? []) fkScalars.add(`${m.name}.${from}`);
      }
    }
    const looksLikeUserRef = /^(userId|voterId|viewerId|actorId|minorUserId|createdBy|participantIds|targetId|[a-z]+UserId)$/;
    const found: string[] = [];
    for (const m of models) {
      for (const f of m.fields) {
        if (f.kind === 'scalar' && looksLikeUserRef.test(f.name) && !fkScalars.has(`${m.name}.${f.name}`)) {
          found.push(`${m.name}.${f.name}`);
        }
      }
    }
    expect(found.sort()).toEqual(Object.keys(PLAIN_USER_REFERENCES).sort());
  });
});

describe('tournament entries (TRN-2A)', () => {
  it('the submitter reference is one the anonymiser clears, and it is a nullable RESTRICT key like GrassrootsTeam.createdBy', () => {
    expect(ANONYMISER_DELETES_RELATIONS).toContain('TournamentEntry.submittedBy');
    const field = (model: string, name: string) => models.find((m) => m.name === model)!.fields.find((f) => f.name === name)!;
    expect(field('TournamentEntry', 'submittedBy').relationOnDelete).toBe('Restrict');
    expect(field('TournamentEntry', 'submittedById').isRequired).toBe(false);
  });
});

describe('report evidence models (backend/b286-message-report-context)', () => {
  it('ReportContextMessage is classified, exists in the schema, and has no relation to User of its own', () => {
    expect(REPORT_EVIDENCE_MODELS).toEqual(['ReportContextMessage']);
    const model = models.find((m) => m.name === 'ReportContextMessage');
    expect(model).toBeDefined();
    expect(model!.fields.some((f) => f.kind === 'object' && f.type === 'User')).toBe(false);
  });

  it('its message foreign key is RESTRICT (evidence cannot be deleted) and its report foreign key CASCADEs', () => {
    const model = models.find((m) => m.name === 'ReportContextMessage')!;
    const byName = (name: string) => model.fields.find((f) => f.name === name)!;
    expect(byName('message').relationOnDelete).toBe('Restrict');
    expect(byName('report').relationOnDelete).toBe('Cascade');
  });

  it('the sender of a context message is covered by the purge check through Message.sender and the thread', () => {
    expect(CONTENT_RELATIONS).toContain('Message.sender');
    expect(Object.keys(PLAIN_USER_REFERENCES)).toContain('Conversation.participantIds');
  });
});

describe('findFirstBlocker', () => {
  const userId = 'user-1';

  it('returns null when nothing refers to the user', async () => {
    expect(await findFirstBlocker(asTx(emptyTx()), userId)).toBeNull();
  });

  // One test per model in the derived list: a surviving row there blocks the purge. For the CASCADE
  // foreign keys this is the "no silent cascade" proof at unit level (the e2e proves it against Postgres).
  it.each(userForeignKeyRelations().map((r) => [r.key, r] as const))('%s blocks the purge', async (_key, r) => {
    const tx = emptyTx();
    (tx[r.delegate] as { findFirst: jest.Mock }).findFirst.mockImplementation(async (args: { where: Record<string, string> }) =>
      args.where[r.fkField] === userId ? { [r.fkField]: userId } : null,
    );

    const blocker = await findFirstBlocker(asTx(tx), userId);

    expect(blocker).toEqual({
      label: r.key,
      kind: (CONTENT_RELATIONS as readonly string[]).includes(r.key) ? 'content' : 'anomaly',
    });
    // and it is the FK scalar for THIS user that was looked up, not something broader
    expect((tx[r.delegate] as { findFirst: jest.Mock }).findFirst).toHaveBeenCalledWith({
      where: { [r.fkField]: userId },
      select: { [r.fkField]: true },
    });
  });

  it('a row for a DIFFERENT user does not block', async () => {
    const tx = emptyTx();
    (tx.post as { findFirst: jest.Mock }).findFirst.mockImplementation(async (args: { where: Record<string, string> }) =>
      args.where.authorId === 'someone-else' ? { authorId: 'someone-else' } : null,
    );
    expect(await findFirstBlocker(asTx(tx), userId)).toBeNull();
  });

  it('the implicit club-membership join table blocks as an anomaly', async () => {
    const tx = emptyTx();
    (tx.$queryRaw as jest.Mock).mockImplementation(async (strings: TemplateStringsArray) =>
      strings.join('?').includes('"_ClubMembership"') ? [{ found: 1 }] : [],
    );
    expect(await findFirstBlocker(asTx(tx), userId)).toEqual({ label: '_ClubMembership', kind: 'anomaly' });
  });

  describe('references with no foreign key', () => {
    it('a Report filed against the user (or a post/comment they authored) blocks', async () => {
      const tx = emptyTx();
      (tx.$queryRaw as jest.Mock).mockImplementation(async (strings: TemplateStringsArray) => {
        const sql = strings.join('?');
        if (sql.includes('FROM "Report"')) {
          // the three arms of the report check are all present in the one query
          expect(sql).toContain(`r."targetType" = 'user'`);
          expect(sql).toContain(`r."targetType" = 'post'`);
          expect(sql).toContain(`r."targetType" = 'comment'`);
          return [{ found: 1 }];
        }
        return [];
      });
      expect(await findFirstBlocker(asTx(tx), userId)).toEqual({ label: 'Report.targetId', kind: 'content' });
    });

    it.each([
      ['RevokedUsername.userId', 'revokedUsername', { userId }],
      ['UsernameReviewRequest.userId', 'usernameReviewRequest', { userId }],
      ['AdminActionLog.targetId', 'adminActionLog', { targetType: 'user', targetId: userId }],
      ['ContestVoteEvent.voterId', 'contestVoteEvent', { voterId: userId }],
      ['AgeReclassificationLog.userId', 'ageReclassificationLog', { userId }],
      ['BanterRoom.createdBy', 'banterRoom', { createdBy: userId }],
      ['Conversation.participantIds', 'conversation', { participantIds: { has: userId } }],
    ])('%s blocks', async (label, delegate, where) => {
      const tx = emptyTx();
      (tx[delegate] as { findFirst: jest.Mock }).findFirst.mockResolvedValue({ id: 'x' });
      expect(await findFirstBlocker(asTx(tx), userId)).toEqual({ label, kind: 'content' });
      expect((tx[delegate] as { findFirst: jest.Mock }).findFirst).toHaveBeenCalledWith({ where, select: { id: true } });
    });

    it('the ConsentAuditRecord snapshot and other users\' Notification.actorId pointers are NOT checked', async () => {
      const tx = emptyTx();
      (tx.consentAuditRecord as { findFirst: jest.Mock }).findFirst.mockResolvedValue({ id: 'c' });
      (tx.notification as { findFirst: jest.Mock }).findFirst.mockImplementation(async (args: { where: Record<string, string> }) =>
        args.where.actorId === userId ? { id: 'n' } : null,
      );
      expect(await findFirstBlocker(asTx(tx), userId)).toBeNull();
      expect((tx.consentAuditRecord as { findFirst: jest.Mock }).findFirst).not.toHaveBeenCalled();
    });
  });
});

describe('tournament players (TRN-3A)', () => {
  it('the player reference is deleted by the anonymiser, and the adder reference is a nullable RESTRICT key that it clears', () => {
    expect(ANONYMISER_DELETES_RELATIONS).toContain('TournamentPlayer.user');
    expect(ANONYMISER_DELETES_RELATIONS).toContain('TournamentPlayer.addedBy');
    const field = (model: string, name: string) => models.find((m) => m.name === model)!.fields.find((f) => f.name === name)!;
    expect(field('TournamentPlayer', 'user').relationOnDelete).toBe('Restrict');
    expect(field('TournamentPlayer', 'addedBy').relationOnDelete).toBe('Restrict');
    expect(field('TournamentPlayer', 'addedById').isRequired).toBe(false);
  });
});
