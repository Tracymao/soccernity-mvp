import { ContestService } from './contest.service';

// R120: POST /contest/entries refuses a post that is already in a Competition. The other direction is
// competition-player.service.spec.ts ("a Contest entry").

jest.mock('./contest-schedule.util', () => ({
  ...jest.requireActual('./contest-schedule.util'),
  isWithinEntryWindow: () => true,
}));

const NOW = new Date('2027-01-02T12:00:00Z');

function setup(inCompetition: boolean) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    contestRound: { findUniqueOrThrow: jest.fn().mockResolvedValue({ status: 'open' }) },
    competitionEntry: { findUnique: jest.fn().mockResolvedValue(inCompetition ? { id: 'ce1' } : null) },
    contestEntry: { create: jest.fn().mockResolvedValue({ id: 'e1', postId: 'p1' }) },
  };
  const prisma = {
    contestCycle: { findUnique: jest.fn().mockResolvedValue({ id: 'cy', monthKey: '2027-01' }) },
    contestRound: { findUnique: jest.fn().mockResolvedValue({ id: 'r1' }) },
    post: { findUnique: jest.fn().mockResolvedValue({ id: 'p1', authorId: 'me', removedByModerationAt: null, createdAt: NOW, mediaUrls: [], media: [{ kind: 'video', durationSeconds: 20 }], contestEntry: null }) },
    contestEntry: { findUnique: jest.fn().mockResolvedValue(null) },
    $transaction: jest.fn((work: (t: typeof tx) => unknown) => work(tx)),
  };
  // Only submitEntry runs, so the service is built without its collaborators.
  const service = Object.create(ContestService.prototype) as ContestService;
  Object.assign(service as unknown as Record<string, unknown>, {
    prisma,
    scheduleOf: () => ({ weeks: [{ weekNumber: 1 }], final: { monthEndAt: new Date('2027-02-01T00:00:00Z') } }),
  });
  return { service, tx };
}

it('refuses with 409 contest_post_in_competition and writes no entry', async () => {
  const t = setup(true);
  await expect(t.service.submitEntry('me', 'p1', NOW)).rejects.toMatchObject({
    status: 409,
    response: { statusCode: 409, error: 'Conflict', code: 'contest_post_in_competition' },
  });
  expect(t.tx.competitionEntry.findUnique).toHaveBeenCalledWith({ where: { postId: 'p1' }, select: { id: true } });
  expect(t.tx.contestEntry.create).not.toHaveBeenCalled();
});

it('enters a post that is in no competition', async () => {
  const t = setup(false);
  await expect(t.service.submitEntry('me', 'p1', NOW)).resolves.toMatchObject({ id: 'e1', weekNumber: 1 });
});
