// A tiny evaluator for the user `where` fragments the visibility rule builds, so a spec can ask "which of these people
// would the real query return?" without a database. It understands exactly the keys those fragments use and THROWS on
// any other, so a new kind of clause cannot be silently ignored.

export interface FixtureUser {
  id: string;
  accountStatus: string;
  isMinor: boolean;
  guardian: { consentStatus: string } | null;
  /** This person has blocked the viewer (the `blocksMade: { none: { blockedId: viewer } }` clause). */
  blockedViewer?: boolean;
  /** The viewer has blocked this person (the `blockedBy: { none: { blockerId: viewer } }` clause). */
  blockedByViewer?: boolean;
}

// Keys about things this evaluator does not model and that say nothing about visibility.
const IGNORED_KEYS = new Set([
  'id', 'clubMemberships', 'communityGroupMemberships', 'followedBy', 'representedClubId', 'displayName', 'username',
  'publicName', 'profileCountry', 'derivedCountry',
]);

type Where = Record<string, unknown>;

export function matchesUserWhere(person: FixtureUser, where: Where | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, value]) => {
    if (key === 'id') {
      // `id: userId` selects the row; `id: { not: ... }` and `{ in: ... }` are list scoping, not visibility.
      return typeof value === 'string' ? person.id === value : true;
    }
    if (IGNORED_KEYS.has(key)) return true;
    switch (key) {
      case 'AND': return (value as Where[]).every((w) => matchesUserWhere(person, w));
      case 'OR': return (value as Where[]).some((w) => matchesUserWhere(person, w));
      case 'NOT': return !matchesUserWhere(person, value as Where);
      case 'accountStatus':
        return typeof value === 'string' ? person.accountStatus === value : (value as { in: string[] }).in.includes(person.accountStatus);
      case 'isMinor': return person.isMinor === value;
      case 'guardian': {
        const inner = ((value as Where).is ?? value) as { consentStatus?: string };
        return person.guardian !== null && (inner.consentStatus === undefined || person.guardian.consentStatus === inner.consentStatus);
      }
      case 'blocksMade': return !person.blockedViewer;
      case 'blockedBy': return !person.blockedByViewer;
      default: throw new Error(`fake-user-table cannot evaluate where key "${key}"`);
    }
  });
}

/** Ids of the people a `where` would return, sorted. */
export function idsMatching(people: FixtureUser[], where: Where | undefined): string[] {
  return people.filter((p) => matchesUserWhere(p, where)).map((p) => p.id).sort();
}

export const ADULT: FixtureUser = { id: 'adult', accountStatus: 'active', isMinor: false, guardian: null };
export const CONFIRMED_MINOR: FixtureUser = { id: 'confirmed', accountStatus: 'active', isMinor: true, guardian: { consentStatus: 'confirmed' } };
export const PENDING_MINOR: FixtureUser = { id: 'pending', accountStatus: 'active', isMinor: true, guardian: { consentStatus: 'pending' } };
export const DECLINED_MINOR: FixtureUser = { id: 'declined', accountStatus: 'active', isMinor: true, guardian: { consentStatus: 'declined' } };
export const WITHDRAWN_MINOR: FixtureUser = { id: 'withdrawn', accountStatus: 'active', isMinor: true, guardian: { consentStatus: 'withdrawn' } };
export const DEACTIVATED: FixtureUser = { ...ADULT, id: 'deactivated', accountStatus: 'deactivated' };
export const ANONYMISED: FixtureUser = { ...ADULT, id: 'anonymised', accountStatus: 'deleted' };
export const ANONYMISED_MINOR: FixtureUser = { id: 'anonymised-minor', accountStatus: 'deleted', isMinor: true, guardian: null };
export const BLOCKED_VIEWER: FixtureUser = { ...ADULT, id: 'blocked-viewer', blockedViewer: true };
export const BLOCKED_BY_VIEWER: FixtureUser = { ...ADULT, id: 'blocked-by-viewer', blockedByViewer: true };
