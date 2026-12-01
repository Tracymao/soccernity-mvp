import {
  assertValidDefinition,
  CompetitionDefinition,
  defaultMechanism,
  defaultVotingClosesAt,
  mechanismAllowed,
  nextEntrySequence,
} from './competition.rules';

const base: CompetitionDefinition = {
  type: 'prediction',
  mechanism: 'accuracy',
  customScoringText: null,
  opensAt: new Date('2026-12-01T00:00:00Z'),
  closesAt: new Date('2026-12-08T00:00:00Z'),
  votingClosesAt: null,
  maxEntriesPerUser: 1,
};
const voted: CompetitionDefinition = {
  ...base,
  type: 'commentary',
  mechanism: 'community_vote',
  votingClosesAt: new Date('2026-12-11T00:00:00Z'),
};
const code = (c: string) => expect.objectContaining({ response: expect.objectContaining({ code: c }) });
const thrown = (d: CompetitionDefinition) => {
  try {
    assertValidDefinition(d);
  } catch (err) {
    return err;
  }
  return null;
};

describe('competition rules', () => {
  it('defaults the mechanism from the type', () => {
    expect(defaultMechanism('prediction')).toBe('accuracy');
    expect(defaultMechanism('commentary')).toBe('community_vote');
  });

  it.each([
    ['prediction', 'accuracy', true],
    ['prediction', 'community_vote', false],
    ['prediction', 'custom', true],
    ['commentary', 'accuracy', false],
    ['commentary', 'community_vote', true],
    ['commentary', 'custom', true],
  ] as const)('%s + %s allowed: %s', (type, mechanism, allowed) => {
    expect(mechanismAllowed(type, mechanism)).toBe(allowed);
  });

  it('puts the default voting close 72 hours after closesAt, across a clock change too', () => {
    // 25 October 2026 is the end of British Summer Time: the default is real time, not wall time.
    expect(defaultVotingClosesAt(new Date('2026-10-24T19:00:00Z')).toISOString()).toBe('2026-10-27T19:00:00.000Z');
  });

  it('accepts a valid definition of each kind', () => {
    expect(thrown(base)).toBeNull();
    expect(thrown(voted)).toBeNull();
    expect(thrown({ ...base, mechanism: 'custom', customScoringText: 'Judged by hand' })).toBeNull();
  });

  it.each<[string, CompetitionDefinition]>([
    ['competition_mechanism_not_allowed', { ...base, mechanism: 'community_vote' }],
    ['competition_custom_text_required', { ...base, mechanism: 'custom' }],
    ['competition_custom_text_required', { ...base, mechanism: 'custom', customScoringText: '  ' }],
    ['competition_custom_text_not_allowed', { ...base, customScoringText: 'x' }],
    ['competition_closes_before_opens', { ...base, closesAt: base.opensAt }],
    ['competition_voting_closes_too_early', { ...voted, votingClosesAt: voted.closesAt }],
    ['competition_voting_closes_too_early', { ...voted, votingClosesAt: null }],
    ['competition_voting_not_applicable', { ...base, votingClosesAt: voted.votingClosesAt }],
    ['competition_max_entries_out_of_range', { ...base, maxEntriesPerUser: 0 }],
    ['competition_max_entries_out_of_range', { ...base, maxEntriesPerUser: 6 }],
    ['competition_max_entries_out_of_range', { ...base, maxEntriesPerUser: 1.5 }],
  ])('rejects with %s', (expected, definition) => {
    expect(thrown(definition)).toEqual(code(expected));
  });

  it('hands out the lowest free entry sequence and stops at the limit', () => {
    expect(nextEntrySequence([], 1)).toBe(1);
    expect(nextEntrySequence([1], 1)).toBeNull();
    expect(nextEntrySequence([1, 3], 3)).toBe(2);
    expect(nextEntrySequence([1, 2, 3], 3)).toBeNull();
  });
});
