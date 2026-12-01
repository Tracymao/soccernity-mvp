import { PrismaService } from '../../prisma/prisma.service';
import { CompetitionLifecycleService } from './competition-lifecycle.service';
import { cannotPlaceReason, CompetitionResultsService } from './competition-results.service';

// R120: the admin preview says whether each entry is eligible to place, and why not.

const base = {
  accountEligible: true,
  placeable: true,
  hasPick: true as boolean | null,
  liveFixtures: 2 as number | null,
  mechanism: 'accuracy',
  score: 3 as number | null,
  rank: 1 as number | null,
  ranked: true,
  playerPlacedElsewhere: false,
};

it.each([
  ['a placed entry', {}, null],
  ['an ineligible account', { accountEligible: false, rank: null }, 'account_not_eligible'],
  ['unapproved or removed media', { placeable: false, rank: null }, 'media_not_approved'],
  ['no saved pick', { hasPick: false, rank: null, score: 0 }, 'no_picks'],
  ['every match void', { liveFixtures: 0, rank: null }, 'all_matches_void'],
  ['custom, not scored', { mechanism: 'custom', hasPick: null, score: null, rank: null, ranked: false }, 'no_score'],
  ['custom, scored, places not made yet', { mechanism: 'custom', rank: null, ranked: false }, null],
  ['no votes', { mechanism: 'community_vote', hasPick: null, score: 0, rank: null }, 'no_votes'],
  ['the player’s second entry', { rank: null, playerPlacedElsewhere: true }, 'not_best_entry'],
  ['changed since the places were made', { rank: null }, 'not_ranked'],
])('%s', (_label, over, reason) => {
  expect(cannotPlaceReason({ ...base, ...over })).toBe(reason);
});

it('adds eligibleToPlace and cannotPlaceReason to each preview item, beside the old fields', async () => {
  const row = (id: string, rank: number | null, score: number) => ({
    id,
    userId: `u-${id}`,
    score,
    accuracy: 50,
    rank,
    submittedAt: new Date('2027-01-02T00:00:00Z'),
    user: { username: id, representedClub: null },
  });
  const findMany = jest
    .fn()
    .mockResolvedValueOnce([row('a', 1, 3), row('b', null, 0)]) // the page
    .mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }]) // eligible accounts
    .mockResolvedValueOnce([{ id: 'a' }, { id: 'b' }]) // placeable
    .mockResolvedValueOnce([{ id: 'a' }]) // has a pick
    .mockResolvedValueOnce([{ userId: 'u-a' }]); // players with a place
  const prisma = {
    competition: {
      findUnique: jest.fn().mockResolvedValue({ id: 'c1', type: 'prediction', mechanism: 'accuracy', status: 'scored' }),
    },
    competitionEntry: { findMany },
    competitionFixture: { count: jest.fn().mockResolvedValue(2) },
  };
  const service = new CompetitionResultsService(prisma as unknown as PrismaService, {} as CompetitionLifecycleService);
  const out = await service.preview('c1', { limit: 20 });

  expect(out.items.map((i) => [i.entryId, i.eligibleToPlace, i.cannotPlaceReason, i.placementPoints])).toEqual([
    ['a', true, null, 500],
    ['b', false, 'no_picks', null],
  ]);
  expect(Object.keys(out.items[0])).toEqual(
    expect.arrayContaining([
      'entryId',
      'userId',
      'publicName',
      'club',
      'rank',
      'overallRank',
      'score',
      'accuracy',
      'votes',
      'medal',
      'submittedAt',
      'placementPoints',
    ]),
  );
});
