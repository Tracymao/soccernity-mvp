import { PublicTalentsService, placeSponsored, WEEKEND_CLIPS_CACHE_MS } from './public-talents.service';
import { featurePostWhere, guardianEmailKey, passesAgeAndConsent, publishedVideoWhere } from './talent-eligibility.util';
import { capProblem, TalentsAdminService } from './talents-admin.service';
import { defaultSource, inCooldown, nextWeekStart, weekStartFor, weekStatus } from './talent-week.util';

const NOW = new Date('2026-11-29T12:00:00Z');

const dob = {
  decrypt: (v: string) => {
    if (v === 'broken') throw new Error('bad');
    return new Date(v);
  },
};

type Over = {
  dob?: string | null;
  isUnder16?: boolean;
  guardianStatus?: string | null;
  guardian?: string;
  withheld?: boolean;
  withdrawn?: boolean;
  guardianEmail?: string;
};

function post(id: string, over: Over = {}) {
  return {
    id,
    authorId: `author-${id}`,
    createdAt: NOW,
    author: {
      username: `user_${id}`,
      // Fields that must never leave the service.
      displayName: 'Real Name',
      dateOfBirth: over.dob === undefined ? '2000-01-01' : over.dob,
      isUnder16: over.isUnder16 ?? false,
      createdAt: NOW,
      representedClubId: 'club-secret',
      clubAffiliationId: null,
      guardian: { consentStatus: over.guardian ?? 'confirmed', email: over.guardianEmail ?? 'parent@example.com' },
      guardianNoticeWithhold: over.withheld ? { id: 'w' } : null,
    },
    featureConsent: {
      withdrawnAt: over.withdrawn ? NOW : null,
      guardianStatus: over.guardianStatus ?? null,
      guardianEmailHash: guardianEmailKey('parent@example.com'),
    },
    media: [{ publicUrl: `https://media.example/${id}.mp4`, durationSeconds: 12 }],
    contestEntry: null,
  };
}

const passes = (over: Over) => passesAgeAndConsent(post('a', over) as never, dob as never, NOW);

describe('talent weeks (Europe/London)', () => {
  it('maps days to weeks at the boundaries', () => {
    const at = (iso: string) => weekStartFor(new Date(iso));
    expect(at('2026-12-07T23:59:00Z')).toBe('2026-12-01');
    expect(at('2026-12-08T00:00:00Z')).toBe('2026-12-08');
    expect(at('2026-12-22T00:00:00Z')).toBe('2026-12-22');
    expect(at('2026-12-31T23:59:00Z')).toBe('2026-12-22');
    expect(at('2027-02-28T12:00:00Z')).toBe('2027-02-22');
    // Summer time: 23:30 UTC on the 7th is already the 8th in London.
    expect(at('2027-06-07T23:30:00Z')).toBe('2027-06-08');
  });

  it('rolls over months and years, and alternates the source', () => {
    expect(nextWeekStart('2026-12-22')).toBe('2027-01-01');
    expect(['01', '08', '15', '22'].map((d) => defaultSource(`2026-12-${d}`))).toEqual([
      'community',
      'contest',
      'community',
      'contest',
    ]);
  });

  it('is live only once a person has published it', () => {
    const week = { weekStart: '2026-11-22', publishedAt: null, endedAt: null };
    expect(weekStatus(week, NOW)).toBe('draft');
    expect(weekStatus({ ...week, publishedAt: NOW }, NOW)).toBe('live');
    expect(weekStatus({ ...week, weekStart: '2026-12-01', publishedAt: NOW }, NOW)).toBe('scheduled');
    expect(weekStatus({ ...week, publishedAt: NOW, endedAt: NOW }, NOW)).toBe('ended');
  });

  it('holds a player back 8 weeks (community) or 6 months (contest)', () => {
    expect(inCooldown('2026-12-22', '2026-11-01', 'community')).toBe(true);
    expect(inCooldown('2027-01-01', '2026-11-01', 'community')).toBe(false);
    expect(inCooldown('2027-05-22', '2026-12-01', 'contest')).toBe(true);
    expect(inCooldown('2027-06-01', '2026-12-01', 'contest')).toBe(false);
  });
});

describe('who may be featured (safeguarding)', () => {
  it('starts at 13, to the day', () => {
    const approved = { guardianStatus: 'approved' };
    expect(passes({ ...approved, dob: '2013-11-29' })).toBe(true);
    expect(passes({ ...approved, dob: '2013-11-30' })).toBe(false);
    expect(passes({ ...approved, dob: null })).toBe(false);
    expect(passes({ ...approved, dob: 'broken' })).toBe(false);
  });

  it('needs the guardian under 16, and nothing less than a recorded approval', () => {
    const child = { dob: '2012-01-01' };
    expect(passes(child)).toBe(false);
    expect(passes({ ...child, guardianStatus: 'pending' })).toBe(false);
    expect(passes({ ...child, guardianStatus: 'declined' })).toBe(false);
    expect(passes({ ...child, guardianStatus: 'approved' })).toBe(true);
    expect(passes({ ...child, guardianStatus: 'approved', guardian: 'pending' })).toBe(false);
    expect(passes({ ...child, guardianStatus: 'approved', withheld: true })).toBe(false);
    // The under-16 flag wins over a date of birth that says otherwise.
    expect(passes({ isUnder16: true })).toBe(false);
    expect(passes({ dob: '2010-11-29' })).toBe(true);
  });

  it('stops counting an approval once the guardian is a different person', () => {
    const child = { dob: '2012-01-01', guardianStatus: 'approved' };
    expect(passes({ ...child, guardianEmail: 'Parent@Example.com ' })).toBe(true);
    expect(passes({ ...child, guardianEmail: 'someone.else@example.com' })).toBe(false);
  });

  it('needs the author opt-in, not withdrawn', () => {
    expect(passes({ withdrawn: true })).toBe(false);
    expect(passesAgeAndConsent({ ...post('a'), featureConsent: null } as never, dob as never, NOW)).toBe(false);
  });

  it('asks for approved video of 10 to 60 seconds and an account in good standing', () => {
    expect(publishedVideoWhere()).toMatchObject({
      status: 'approved',
      hiddenPendingReview: false,
      durationSeconds: { gte: 10, lte: 60 },
    });
    const parts = featurePostWhere(NOW).AND as Array<Record<string, any>>;
    expect(parts).toContainEqual({ removedByModerationAt: null });
    expect(parts).toContainEqual({ featureConsent: { is: { withdrawnAt: null } } });
    expect(parts.find((p) => 'author' in p)!.author.is).toMatchObject({
      accountStatus: 'active',
      pendingDeletionAt: null,
      suspendedByReportId: null,
      mediaSensitive: false,
    });
  });
});

describe('caps and sponsored positions', () => {
  const ref = (authorId: string, clubId: string | null = null, contestId: string | null = null) => ({
    authorId,
    clubId,
    contestId,
  });

  it('allows one clip a player, two a club and two a contest', () => {
    expect(capProblem('community', [ref('a')], ref('a'))).toMatch(/player/);
    expect(capProblem('community', [ref('a', 'c')], ref('b', 'c'))).toBeNull();
    expect(capProblem('community', [ref('a', 'c'), ref('b', 'c')], ref('d', 'c'))).toMatch(/club/);
    expect(capProblem('contest', [ref('a', null, 'r'), ref('b', null, 'r')], ref('d', null, 'r'))).toMatch(/contest/);
  });

  it('never puts a sponsored clip in the first three places, even after drop-outs', () => {
    const list = (types: string[]) => placeSponsored(types.map((slotType, i) => ({ slotType, i }))).map((x) => x.i);
    expect(list(['organic', 'organic', 'sponsored', 'organic'])).toEqual([0, 1, 3, 2]);
    expect(list(['organic', 'sponsored', 'organic'])).toEqual([0, 2]);
  });

  it('refuses to save a sponsored clip above position 4 or without a sponsor', () => {
    const admin = new TalentsAdminService({} as never, {} as never, {} as never, {} as never, {} as never) as any;
    expect(() => admin.slotFields('Goal', 'sponsored', 'Boots', 3)).toThrow(/positions 4 to 10/);
    expect(() => admin.slotFields('Goal', 'sponsored', '  ', 4)).toThrow(/sponsor name/);
    expect(() => admin.slotFields('  ', 'organic', undefined, 1)).toThrow(/headline/);
    expect(admin.slotFields('Goal', 'sponsored', 'Boots', 4).sponsorName).toBe('Boots');
  });
});

describe('GET /public/talents/weekend-clips', () => {
  function setup(posts: ReturnType<typeof post>[], week: unknown = undefined) {
    const slate =
      week === undefined
        ? {
            source: 'community',
            items: posts.map((p) => ({ postId: p.id, headline: `H ${p.id}`, slotType: 'organic', sponsorName: null })),
          }
        : week;
    const prisma = {
      talentWeek: { findFirst: jest.fn().mockResolvedValue(slate) },
      post: { findMany: jest.fn().mockResolvedValue(posts) },
      report: { findMany: jest.fn().mockResolvedValue([]) },
      suspectedIllegalMedia: { findMany: jest.fn().mockResolvedValue([]) },
    };
    let now = NOW;
    const service = new PublicTalentsService(prisma as never, dob as never, { now: () => now } as never);
    return { service, prisma, advance: (ms: number) => (now = new Date(now.getTime() + ms)) };
  }

  it('returns username only, with no age, club or real name anywhere', async () => {
    const { service } = setup([post('a')]);
    const body = await service.weekendClips();
    expect(body.items).toEqual([
      {
        position: 1,
        mediaUrl: 'https://media.example/a.mp4',
        durationSeconds: 12,
        headline: 'H a',
        username: 'user_a',
        slotType: 'organic',
        sponsorName: null,
        sourceLabel: null,
      },
    ]);
    expect(JSON.stringify(body)).not.toMatch(/Real Name|2000|club-secret|author-a/);
  });

  it('reads published weeks only and returns nothing when there is none', async () => {
    const { service, prisma } = setup([], null);
    expect(await service.weekendClips()).toEqual({ source: null, items: [] });
    expect(prisma.talentWeek.findFirst.mock.calls[0][0].where).toEqual({
      publishedAt: { not: null },
      weekStart: { lte: '2026-11-22' },
    });
  });

  it('drops a clip that stopped qualifying', async () => {
    const { service } = setup([post('a'), post('b', { withdrawn: true })]);
    expect((await service.weekendClips()).items.map((i) => i.username)).toEqual(['user_a']);
  });

  it('caches for 60 seconds and a takedown purges at once', async () => {
    const { service, prisma, advance } = setup([post('a')]);
    await service.weekendClips();
    await service.weekendClips();
    expect(prisma.talentWeek.findFirst).toHaveBeenCalledTimes(1);
    service.purge();
    await service.weekendClips();
    expect(prisma.talentWeek.findFirst).toHaveBeenCalledTimes(2);
    advance(WEEKEND_CLIPS_CACHE_MS);
    await service.weekendClips();
    expect(prisma.talentWeek.findFirst).toHaveBeenCalledTimes(3);
  });

  it('does not cache a read that a takedown overtook', async () => {
    const { service, prisma } = setup([post('a')]);
    const slow = service.weekendClips();
    service.purge();
    await slow;
    await service.weekendClips();
    expect(prisma.talentWeek.findFirst).toHaveBeenCalledTimes(2);
  });
});

describe('admin talents', () => {
  const week = (over: Record<string, unknown> = {}) => ({
    id: 'w1',
    weekStart: '2026-12-01',
    source: 'community',
    publishedAt: null,
    endedAt: null,
    items: [{ id: 'i1', postId: 'a', position: 1, headline: 'H', slotType: 'organic', sponsorName: null, pulledAt: null }],
    ...over,
  });

  function setup(row: unknown, posts = [post('a')], history: unknown[] = []) {
    const prisma = {
      talentWeek: {
        findUnique: jest.fn().mockResolvedValue(row),
        findMany: jest.fn().mockResolvedValue(history),
        update: jest.fn(),
      },
      talentSlateItem: { update: jest.fn() },
      post: { findMany: jest.fn().mockResolvedValue(posts) },
      report: { findMany: jest.fn().mockResolvedValue([]) },
      suspectedIllegalMedia: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(),
    };
    // Every change and its audit row run in one interactive transaction; the stand-in hands its own client to the callback.
    prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(prisma));
    const publicTalents = { purge: jest.fn() };
    const log = { record: jest.fn() };
    const service = new TalentsAdminService(
      prisma as never,
      dob as never,
      log as never,
      publicTalents as never,
      { now: () => NOW } as never,
    );
    return { service, prisma, publicTalents, log };
  }

  it('purges the public cache and writes the action log when a clip is pulled or a week ends', async () => {
    const { service, publicTalents, log } = setup(week({ publishedAt: NOW }));
    await service.pullItem('admin', '2026-12-01', 'i1');
    expect(publicTalents.purge).toHaveBeenCalled();
    expect(log.record.mock.calls[0][1]).toBe('talents.clip_pulled');
    publicTalents.purge.mockClear();
    await service.endWeek('admin', '2026-12-01');
    expect(publicTalents.purge).toHaveBeenCalled();
    expect(log.record.mock.calls[1][1]).toBe('talents.week_ended');
  });

  it('writes each audit row with the transaction client, so it commits or rolls back with the change', async () => {
    const { service, prisma, log } = setup(week({ publishedAt: NOW }));
    await service.pullItem('admin', '2026-12-01', 'i1');
    await service.endWeek('admin', '2026-12-01');
    expect(log.record).toHaveBeenCalledTimes(2);
    for (const call of log.record.mock.calls) expect(call[5]).toBe(prisma);
  });

  it('a failed audit write fails the change, and the public cache is not purged for it', async () => {
    const { service, publicTalents, log } = setup(week({ publishedAt: NOW }));
    log.record.mockRejectedValueOnce(new Error('audit down'));
    await expect(service.pullItem('admin', '2026-12-01', 'i1')).rejects.toThrow('audit down');
    expect(publicTalents.purge).not.toHaveBeenCalled();
  });

  it('refuses to publish a player featured inside the cooldown', async () => {
    const history = [{ weekStart: '2026-11-15', items: [{ post: { authorId: 'author-a' } }] }];
    const { service, prisma } = setup(week(), [post('a')], history);
    await expect(service.publish('admin', '2026-12-01', true)).rejects.toThrow(/too recently/);
    expect(prisma.talentWeek.update).not.toHaveBeenCalled();
  });

  it('publishes only on a person confirming they checked every clip', async () => {
    const { service, prisma } = setup(week());
    await expect(service.publish('admin', '2026-12-01', false)).rejects.toThrow(/checked/);
    await service.publish('admin', '2026-12-01', true);
    expect(prisma.talentWeek.update).toHaveBeenCalledTimes(1);
  });

  it('shows editors no age, club, real name or guardian address', async () => {
    const { service } = setup(week());
    const body = JSON.stringify(await service.getWeek('2026-12-01'));
    expect(body).toContain('user_a');
    expect(body).not.toMatch(/Real Name|2000-01-01|club-secret|parent@example|dateOfBirth/);
  });

  it('ranks a contest week by weekly placement, then votes', () => {
    const { service } = setup(week());
    const entry = (id: string, position: number | null, votes: number) => ({
      ...post(id),
      contestEntry: {
        cycleId: id,
        winner: position ? { position } : null,
        _count: { votes },
        cycle: { title: 'Cup' },
      },
    });
    const ranked = (service as any).rankContest(
      [entry('c', null, 9), entry('b', 2, 20), entry('a', 1, 5), entry('d', null, 11)],
      [],
      NOW,
    );
    expect(ranked.map((r: { postId: string }) => r.postId)).toEqual(['a', 'b', 'd', 'c']);
    expect(JSON.stringify(ranked)).not.toMatch(/Real Name|2000-01-01|club-secret/);
  });
});
