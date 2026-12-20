import { FollowDb, followedAmong } from './follow-request-state.util';
import { MinorsSeenGate } from './minors-seen-gate.service';

// The one place the daily count of different under-18 people (minors-seen-gate.service.ts) is applied to a LIST of
// people shown to an adult: the club and Community Group member lists, people search, and other people's follower and
// following lists. Each caller reads its page first (after every other filter), then asks here which of the page's
// under-18 rows to leave out, and removes those rows. The page's nextCursor, counts and shape are not touched.
//
// The rules, in order:
//   * No viewer (signed out): nothing here. Signed-out search already returns adults only.
//   * A page with no under-18 row: nothing here, no query and no Redis call.
//   * The viewer is read fresh (isMinor, createdAt), one small query, only once a page has an under-18 row. A viewer who
//     cannot be read is treated as an adult with a new account. A viewer who is under 18 is never limited.
//   * An under-18 person the viewer already follows (an approved follow) is shown and NOT counted: that person approved
//     this adult.
//   * The rest go to MinorsSeenGate in ONE call, in page order. Those it does not allow are returned to be dropped.
//   * The viewer's own row is never counted. Adults are never affected.
//   * No gate wired in (a spec that builds a service without it): no under-18 person is shown (fail closed).

export interface MinorsSeenListDb extends FollowDb {
  user: { findUnique: (args: { where: { id: string }; select: { isMinor: true; createdAt: true } }) => Promise<unknown> };
}

export interface MinorsSeenListRow {
  id: string;
  /** Internal only: selected so the page can be checked, never returned. */
  isMinor?: boolean | null;
}

/** The ids, among these rows, that must be left out of the page for this viewer. Empty when nothing is to be left out. */
export async function under18IdsToHide(
  deps: { prisma: MinorsSeenListDb; gate?: MinorsSeenGate },
  viewerId: string | undefined,
  rows: readonly MinorsSeenListRow[],
  now: Date = new Date(),
): Promise<Set<string>> {
  if (!viewerId) return new Set();
  const minorIds = [...new Set(rows.filter((row) => row.isMinor === true && row.id !== viewerId).map((row) => row.id))];
  if (minorIds.length === 0) return new Set();

  const viewer = await readViewer(deps.prisma, viewerId, now);
  if (viewer.isMinor) return new Set();

  const followed = await followedAmong(deps.prisma, viewerId, minorIds);
  const counted = minorIds.filter((id) => !followed.has(id));
  if (counted.length === 0) return new Set();

  const allowed = deps.gate ? await deps.gate.allowedAmong(viewer, counted, now) : new Set<string>();
  return new Set(counted.filter((id) => !allowed.has(id)));
}

async function readViewer(
  prisma: MinorsSeenListDb,
  viewerId: string,
  now: Date,
): Promise<{ id: string; createdAt: Date; isMinor: boolean }> {
  try {
    const row = (await prisma.user.findUnique({ where: { id: viewerId }, select: { isMinor: true, createdAt: true } })) as {
      isMinor: boolean;
      createdAt: Date;
    } | null;
    if (row) return { id: viewerId, createdAt: row.createdAt, isMinor: row.isMinor === true };
  } catch {
    // fall through: treated as an adult with a new account
  }
  return { id: viewerId, createdAt: now, isMinor: false };
}
