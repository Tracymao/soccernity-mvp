import { Prisma } from '@prisma/client';
import { CONTEST_ELIGIBLE_USER } from '../contest/contest-eligibility';
import { COMPETITION_NOTIFICATION_COPY } from './competition-notification.copy';

// R117 (B-100): the three in-app Competition notifications, idempotent exactly as B-122's are: a unique
// dedupeKey per (event, competition, account) and createMany({ skipDuplicates }). payloadRefId is the
// competition id. They carry no actorId and are not a suppressible type, so no preference filters them.

export type CompetitionNotificationType = keyof typeof COMPETITION_NOTIFICATION_COPY;
export const COMPETITION_NOTIFICATION_TYPES = Object.keys(COMPETITION_NOTIFICATION_COPY) as CompetitionNotificationType[];

/** What the web app links to. ASSUMED path (R119 builds the page). */
export function competitionLink(competitionId: string): string {
  return `/competitions/${competitionId}`;
}

export function competitionMessage(type: CompetitionNotificationType, name: string): string {
  return COMPETITION_NOTIFICATION_COPY[type].replace('{name}', () => name);
}

/** "Every account eligible to enter" (competition-player/competition-eligibility.ts, as a query). */
export const COMPETITION_OPENS_AUDIENCE: Prisma.UserWhereInput = { AND: [CONTEST_ELIGIBLE_USER, { username: { not: null } }] };

const BATCH = 1000;

type Db = Pick<Prisma.TransactionClient, 'user' | 'notification'>;

/** Sends `type` for one competition to every account matching `audience`, in id-ordered pages. */
export async function notifyCompetition(
  db: Db,
  type: CompetitionNotificationType,
  competitionId: string,
  audience: Prisma.UserWhereInput,
): Promise<number> {
  let created = 0;
  let cursor: string | undefined;
  for (;;) {
    const page = await db.user.findMany({
      where: audience,
      select: { id: true },
      orderBy: { id: 'asc' },
      take: BATCH,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    if (page.length === 0) break;
    created += await createCompetitionNotifications(db, type, competitionId, page.map((u) => u.id));
    if (page.length < BATCH) break;
    cursor = page[page.length - 1].id;
  }
  return created;
}

/**
 * R120: a cancelled competition is a 404 for players, so its unread "is open" notices are marked read. The
 * notifications module has no recall; rows are kept.
 */
export async function markOpensNotificationsRead(
  db: Pick<Prisma.TransactionClient, 'notification'>,
  competitionId: string,
): Promise<void> {
  await db.notification.updateMany({
    where: { type: 'competition_opens', payloadRefId: competitionId, read: false },
    data: { read: true },
  });
}

export async function createCompetitionNotifications(
  db: Pick<Prisma.TransactionClient, 'notification'>,
  type: CompetitionNotificationType,
  competitionId: string,
  userIds: readonly string[],
): Promise<number> {
  if (userIds.length === 0) return 0;
  const result = await db.notification.createMany({
    data: userIds.map((userId) => ({
      userId,
      type,
      payloadRefId: competitionId,
      dedupeKey: `${type}|${competitionId}|-|${userId}`,
    })),
    skipDuplicates: true,
  });
  return result.count;
}
