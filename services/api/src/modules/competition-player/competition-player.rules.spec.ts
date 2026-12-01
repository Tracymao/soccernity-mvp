import { competitionAgeAllows, ineligibleReason, PlayerFacts } from './competition-eligibility';
import {
  entryWindow,
  fixtureLocked,
  isPlayerVisible,
  predictionsAcceptedInStatus,
  votingState,
} from './competition-player.rules';

const at = (iso: string) => new Date(iso);

describe('competition eligibility', () => {
  const adult: PlayerFacts = {
    accountStatus: 'active',
    verificationStatus: 'verified',
    username: 'kim',
    isMinor: false,
    guardian: null,
  };
  const minor = (consentStatus: string | null): PlayerFacts => ({
    ...adult,
    isMinor: true,
    guardian: consentStatus ? { consentStatus } : null,
  });

  it('lets a verified, complete, active adult enter either type', () => {
    expect(ineligibleReason(adult, 'prediction')).toBeNull();
    expect(ineligibleReason(adult, 'commentary')).toBeNull();
  });

  it('lets a minor with confirmed guardian consent enter BOTH types (no age block)', () => {
    expect(ineligibleReason(minor('confirmed'), 'prediction')).toBeNull();
    expect(ineligibleReason(minor('confirmed'), 'commentary')).toBeNull();
    expect(competitionAgeAllows({ isMinor: true }, 'prediction')).toBe(true);
    expect(competitionAgeAllows({ isMinor: true }, 'commentary')).toBe(true);
  });

  it.each([
    ['a missing account', null, 'account_restricted'],
    ['a suspended account', { ...adult, accountStatus: 'suspended' }, 'account_restricted'],
    ['an account pending deletion', { ...adult, accountStatus: 'pending_deletion' }, 'account_restricted'],
    ['a minor with pending consent', minor('pending'), 'guardian_consent_pending'],
    ['a minor with declined consent', minor('declined'), 'guardian_consent_pending'],
    ['a minor with no guardian row', minor(null), 'guardian_consent_pending'],
    ['an unverified email', { ...adult, verificationStatus: 'unverified' }, 'email_not_verified'],
    ['no username', { ...adult, username: null }, 'profile_incomplete'],
  ])('refuses %s', (_label, player, reason) => {
    expect(ineligibleReason(player as PlayerFacts | null, 'commentary')).toBe(reason);
  });
});

describe('competition windows and locks', () => {
  const window = { status: 'open', opensAt: at('2027-01-01T10:00:00Z'), closesAt: at('2027-01-08T10:00:00Z') };

  it('takes entries only in [opensAt, closesAt) while Open', () => {
    expect(entryWindow(window, at('2027-01-01T09:59:59.999Z'))).toBe('not_open_yet');
    expect(entryWindow(window, at('2027-01-01T10:00:00Z'))).toBe('open');
    expect(entryWindow(window, at('2027-01-08T09:59:59.999Z'))).toBe('open');
    expect(entryWindow(window, at('2027-01-08T10:00:00Z'))).toBe('closed');
  });

  it.each(['draft', 'closed', 'scored', 'judged', 'published', 'cancelled'])(
    'refuses on status %s even inside the dates',
    (status) => {
      expect(entryWindow({ ...window, status }, at('2027-01-02T00:00:00Z'))).toBe('closed');
    },
  );

  it('shows players every status but draft and cancelled', () => {
    expect(['draft', 'open', 'closed', 'scored', 'judged', 'published', 'cancelled'].filter(isPlayerVisible)).toEqual([
      'open',
      'closed',
      'scored',
      'judged',
      'published',
    ]);
  });

  const kickoff = at('2027-01-05T15:00:00Z');

  it('locks a fixture from kickoff on', () => {
    const match = { status: 'scheduled', kickoffTime: kickoff };
    expect(fixtureLocked(match, at('2027-01-05T14:59:59.999Z'))).toBe(false);
    expect(fixtureLocked(match, kickoff)).toBe(true);
    expect(fixtureLocked(match, at('2027-01-05T15:00:01Z'))).toBe(true);
  });

  it.each(['live', 'full_time', 'finished', 'postponed', 'cancelled', 'anything_else'])(
    'locks a %s match even when its kickoff time is still ahead',
    (status) => {
      expect(fixtureLocked({ status, kickoffTime: kickoff }, at('2027-01-01T00:00:00Z'))).toBe(true);
    },
  );

  it('takes predictions while open or closed only', () => {
    expect(['open', 'closed'].every(predictionsAcceptedInStatus)).toBe(true);
    expect(['draft', 'scored', 'judged', 'published', 'cancelled'].some(predictionsAcceptedInStatus)).toBe(false);
  });

  const voting = {
    type: 'commentary',
    mechanism: 'community_vote',
    status: 'closed',
    votingClosesAt: at('2027-01-11T10:00:00Z'),
  };

  it('opens voting when Closed and ends it at votingClosesAt', () => {
    expect(votingState({ ...voting, status: 'open' }, at('2027-01-09T00:00:00Z'))).toBe('not_open');
    expect(votingState(voting, at('2027-01-11T09:59:59.999Z'))).toBe('open');
    expect(votingState(voting, at('2027-01-11T10:00:00Z'))).toBe('closed');
    for (const status of ['judged', 'published', 'cancelled']) {
      expect(votingState({ ...voting, status }, at('2027-01-09T00:00:00Z'))).toBe('closed');
    }
  });

  it('has no voting for a prediction or a custom commentary', () => {
    const now = at('2027-01-09T00:00:00Z');
    expect(votingState({ ...voting, type: 'prediction', mechanism: 'accuracy' }, now)).toBe('not_available');
    expect(votingState({ ...voting, mechanism: 'custom', votingClosesAt: null }, now)).toBe('not_available');
  });
});
