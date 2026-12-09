import { ContestService } from './contest.service';

// CH-H51 (spec 6): the server's own entry validation. Mocked database; the real schedule runs (no mock of
// the window), so the 08:00 London opening and the end of Phase 1 are the real instants.
// January 2027 is GMT: week 1 opens 2027-01-01T08:00Z, Phase 1 ends 2027-01-05T00:00Z.
const NOW = new Date('2027-01-02T12:00:00Z');
const OPENED = new Date('2027-01-01T08:00:00Z');

interface PostOver {
  authorId?: string;
  createdAt?: Date;
  media?: { kind: string; durationSeconds: number | null }[];
  mediaUrls?: string[];
  contestEntry?: { id: string } | null;
  removedByModerationAt?: Date | null;
}

function setup(over: PostOver = {}, existingEntry: { id: string } | null = null) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    contestRound: { findUniqueOrThrow: jest.fn().mockResolvedValue({ status: 'open' }) },
    competitionEntry: { findUnique: jest.fn().mockResolvedValue(null) },
    contestEntry: { create: jest.fn().mockResolvedValue({ id: 'e1', postId: 'p1' }) },
  };
  const prisma = {
    contestCycle: { findUnique: jest.fn().mockResolvedValue({ id: 'cy', monthKey: '2027-01' }) },
    contestRound: { findUnique: jest.fn().mockResolvedValue({ id: 'r1' }) },
    post: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'p1',
        authorId: 'me',
        removedByModerationAt: null,
        createdAt: new Date('2027-01-02T11:00:00Z'),
        mediaUrls: ['https://x.test/clip.mp4'],
        media: [{ kind: 'video', durationSeconds: 20 }],
        contestEntry: null,
        ...over,
      }),
    },
    contestEntry: { findUnique: jest.fn().mockResolvedValue(existingEntry) },
    $transaction: jest.fn((work: (t: typeof tx) => unknown) => work(tx)),
  };
  const service = Object.create(ContestService.prototype) as ContestService;
  Object.assign(service as unknown as Record<string, unknown>, { prisma });
  return { service, tx, prisma };
}

describe('submitEntry validation', () => {
  it('accepts the caller\'s own new video made inside the week\'s entry window', async () => {
    const t = setup();
    await expect(t.service.submitEntry('me', 'p1', NOW)).resolves.toMatchObject({ id: 'e1', weekNumber: 1 });
    expect(t.tx.contestEntry.create).toHaveBeenCalledTimes(1);
  });

  it('refuses a post that is not the caller\'s (403)', async () => {
    const t = setup({ authorId: 'someone-else' });
    await expect(t.service.submitEntry('me', 'p1', NOW)).rejects.toMatchObject({ status: 403 });
    expect(t.tx.contestEntry.create).not.toHaveBeenCalled();
  });

  it('refuses a post that is not a video: a photo, a text post, or a stored image with a video-looking name', async () => {
    for (const over of [
      { media: [{ kind: 'image', durationSeconds: null }], mediaUrls: ['https://x.test/a.jpg'] },
      { media: [], mediaUrls: [] },
      { media: [{ kind: 'image', durationSeconds: null }], mediaUrls: ['https://x.test/a.mp4'] },
    ]) {
      const t = setup(over);
      await expect(t.service.submitEntry('me', 'p1', NOW)).rejects.toMatchObject({
        status: 409,
        response: { code: 'contest_entry_not_video' },
      });
      expect(t.tx.contestEntry.create).not.toHaveBeenCalled();
    }
  });

  it('accepts a legacy video post with no stored media rows by its file extension', async () => {
    const t = setup({ media: [], mediaUrls: ['https://x.test/clip.mp4'] });
    await expect(t.service.submitEntry('me', 'p1', NOW)).resolves.toMatchObject({ id: 'e1' });
  });

  it('refuses a post made before the week opened (one second before 08:00 London)', async () => {
    const t = setup({ createdAt: new Date(OPENED.getTime() - 1000) });
    await expect(t.service.submitEntry('me', 'p1', NOW)).rejects.toMatchObject({
      status: 409,
      response: { code: 'contest_entry_post_not_new' },
    });
  });

  it('accepts a post made exactly at the opening instant', async () => {
    const t = setup({ createdAt: OPENED });
    await expect(t.service.submitEntry('me', 'p1', NOW)).resolves.toMatchObject({ id: 'e1' });
  });

  it('refuses a post made after the entry window ended', async () => {
    const t = setup({ createdAt: new Date('2027-01-05T00:00:00Z') });
    await expect(t.service.submitEntry('me', 'p1', NOW)).rejects.toMatchObject({
      response: { code: 'contest_entry_post_not_new' },
    });
  });

  it('refuses a post that is already an entry (another week, or this one)', async () => {
    const t = setup({ contestEntry: { id: 'older' } });
    await expect(t.service.submitEntry('me', 'p1', NOW)).rejects.toMatchObject({
      status: 409,
      response: { code: 'contest_post_already_entered' },
    });
  });

  it('refuses a second entry in the same week with the existing message', async () => {
    const t = setup({}, { id: 'mine-already' });
    await expect(t.service.submitEntry('me', 'p1', NOW)).rejects.toMatchObject({
      status: 409,
      response: { code: 'contest_already_entered', message: 'You have already submitted an entry for this contest round' },
    });
    expect(t.prisma.contestEntry.findUnique).toHaveBeenCalledWith({
      where: { roundId_userId: { roundId: 'r1', userId: 'me' } },
      select: { id: true },
    });
    expect(t.tx.contestEntry.create).not.toHaveBeenCalled();
  });

  it('a removed post is a 404, as before', async () => {
    const t = setup({ removedByModerationAt: new Date() });
    await expect(t.service.submitEntry('me', 'p1', NOW)).rejects.toMatchObject({ status: 404 });
  });
});
