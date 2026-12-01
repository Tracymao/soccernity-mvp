// R116 (B-100): the pure window and lock rules. Every instant is UTC and `now` is the server's.

export const PLAYER_VISIBLE_STATUSES = ['open', 'closed', 'scored', 'judged', 'published'] as const;

export function isPlayerVisible(status: string): boolean {
  return (PLAYER_VISIBLE_STATUSES as readonly string[]).includes(status);
}

export type EntryWindow = 'open' | 'not_open_yet' | 'closed';

/** Entries need status Open AND now inside [opensAt, closesAt). */
export function entryWindow(c: { status: string; opensAt: Date; closesAt: Date }, now: Date): EntryWindow {
  if (c.status !== 'open') return 'closed';
  if (now.getTime() < c.opensAt.getTime()) return 'not_open_yet';
  return now.getTime() < c.closesAt.getTime() ? 'open' : 'closed';
}

export type VotingState = 'not_available' | 'not_open' | 'open' | 'closed';

/** Voting: a community-voted Commentary competition, from status Closed until votingClosesAt. */
export function votingState(
  c: { type: string; mechanism: string; status: string; votingClosesAt: Date | null },
  now: Date,
): VotingState {
  if (c.type !== 'commentary' || c.mechanism !== 'community_vote' || !c.votingClosesAt) return 'not_available';
  if (c.status === 'draft' || c.status === 'open') return 'not_open';
  if (c.status !== 'closed') return 'closed';
  return now.getTime() < c.votingClosesAt.getTime() ? 'open' : 'closed';
}

/**
 * A fixture takes a prediction only while its match is 'scheduled' AND its kickoff is still ahead. Both, so a
 * match the provider already reports as live (or postponed, or cancelled) is locked whatever the clock says,
 * and a stale 'scheduled' status past kickoff is locked too.
 */
export function fixtureLocked(match: { status: string; kickoffTime: Date }, now: Date): boolean {
  return match.status !== 'scheduled' || now.getTime() >= match.kickoffTime.getTime();
}

/** Predictions can be set while the competition is open or closed (entries closed); never once results exist. */
export function predictionsAcceptedInStatus(status: string): boolean {
  return status === 'open' || status === 'closed';
}
