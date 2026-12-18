import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import { ContestAdminService } from './contest-admin.service';
import { ContestReadModel } from './contest-read-model.service';
import { CreateCycleDto } from './dto/create-cycle.dto';

// backend/w7-contest (B-091). The admin form's rules on a mocked database: what a contest is created
// with, which dates are derived (never supplied), and the post-launch locking of section 4a. The same
// flow against real Postgres is in test/contest.e2e-spec.ts.

// November 2026 is GMT: week 1 opens 2026-11-01T08:00Z, week 4 opens 2026-11-22T08:00Z.
const BEFORE_LAUNCH = new Date('2026-10-31T12:00:00Z');
const WEEK_1_OPENS = new Date('2026-11-01T08:00:00Z');
const WEEK_2_OPENS = new Date('2026-11-08T08:00:00Z');
const WEEK_4_OPENS = new Date('2026-11-22T08:00:00Z');

const dto = (over: Partial<CreateCycleDto> = {}): CreateCycleDto => ({
  month: '2026-11',
  title: '  November Challenge  ',
  description: ' Show us. ',
  weeks: [
    { weekNumber: 3, task: 'Finishing', viewWatchLimitSeconds: 30 },
    { weekNumber: 1, task: 'Juggling', viewWatchLimitSeconds: 10 },
    { weekNumber: 2, task: 'Dribbling', viewWatchLimitSeconds: 20 },
  ],
  finalTask: ' Best goal ',
  minimumTally: 5,
  ...over,
});

function storedCycle(over: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    title: 'November Challenge',
    description: 'Show us.',
    monthKey: '2026-11',
    minimumTally: 5,
    weeklyPoints1: 500,
    weeklyPoints2: 300,
    weeklyPoints3: 150,
    monthlyPoints1: 2000,
    monthlyPoints2: 1200,
    monthlyPoints3: 600,
    followersExcludedWeek4: false,
    exposureTolerancePercent: 10,
    exposureViewerDailyCap: 3,
    rounds: [
      { id: 'r1', weekNumber: 1, task: 'Juggling', viewWatchLimitSeconds: 10 },
      { id: 'r2', weekNumber: 2, task: 'Dribbling', viewWatchLimitSeconds: 20 },
      { id: 'r3', weekNumber: 3, task: 'Finishing', viewWatchLimitSeconds: 30 },
      { id: 'r4', weekNumber: 4, task: 'Best goal', viewWatchLimitSeconds: null },
    ],
    ...over,
  };
}

function build() {
  const prisma = {
    contestCycle: { create: jest.fn().mockResolvedValue({ id: 'c1' }), findUnique: jest.fn(), update: jest.fn() },
    contestRound: { update: jest.fn() },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma));
  const audit = { record: jest.fn().mockResolvedValue({}) };
  const service = new ContestAdminService(
    prisma as unknown as PrismaService,
    {} as ContestReadModel,
    audit as unknown as AdminActionLogService,
    { now: () => BEFORE_LAUNCH },
  );
  // The detail response is covered by the e2e suite; here it is stubbed.
  jest.spyOn(service, 'getCycleByIdForAdmin').mockResolvedValue({ cycle: { id: 'c1' } } as never);
  return { prisma, audit, service };
}

describe('ContestAdminService.createCycle', () => {
  it('derives every date from the month, stores trimmed text, defaults the spec points, and audits it', async () => {
    const { prisma, audit, service } = build();
    await service.createCycle('admin-1', dto(), BEFORE_LAUNCH);

    const data = prisma.contestCycle.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      title: 'November Challenge',
      description: 'Show us.',
      monthKey: '2026-11',
      status: 'active',
      startsAt: WEEK_1_OPENS,
      endsAt: new Date('2026-12-01T00:00:00Z'), // 00:00 GMT on 1 December
      minimumTally: 5,
      weeklyPoints1: 500,
      weeklyPoints2: 300,
      weeklyPoints3: 150,
      monthlyPoints1: 2000,
      monthlyPoints2: 1200,
      monthlyPoints3: 600,
      followersExcludedWeek4: false,
      exposureTolerancePercent: 10,
      exposureViewerDailyCap: 3,
    });
    const rounds = data.rounds.create;
    expect(rounds.map((r: { weekNumber: number }) => r.weekNumber)).toEqual([1, 2, 3, 4]);
    // weeks 1-3 close at the vote lock (20:00), week 4 at the reveal; the weeks may be sent in any order
    expect(rounds[0]).toMatchObject({ opensAt: WEEK_1_OPENS, closesAt: new Date('2026-11-07T20:00:00Z'), task: 'Juggling', viewWatchLimitSeconds: 10 });
    expect(rounds[2]).toMatchObject({ task: 'Finishing', viewWatchLimitSeconds: 30 });
    expect(rounds[3]).toMatchObject({ opensAt: WEEK_4_OPENS, closesAt: new Date('2026-11-25T00:00:00Z'), task: 'Best goal', viewWatchLimitSeconds: null });
    expect(audit.record).toHaveBeenCalledWith('admin-1', 'contest_cycle.created', 'contest_cycle', 'c1', expect.not.stringMatching(/\b5\b/), expect.anything());
  });

  it('takes the admin\'s placement points and week-4 settings when given', async () => {
    const { prisma, service } = build();
    await service.createCycle(
      'a',
      dto({
        placementPoints: { weekly: [100, 50, 25], monthly: [400, 200, 100] },
        followersExcludedWeek4: true,
        exposureTolerancePercent: 20,
        exposureViewerDailyCap: 7,
      }),
      BEFORE_LAUNCH,
    );
    expect(prisma.contestCycle.create.mock.calls[0][0].data).toMatchObject({
      weeklyPoints1: 100,
      weeklyPoints3: 25,
      monthlyPoints1: 400,
      monthlyPoints3: 100,
      followersExcludedWeek4: true,
      exposureTolerancePercent: 20,
      exposureViewerDailyCap: 7,
    });
  });

  it('a final task is optional (it can be set until week 4 starts)', async () => {
    const { prisma, service } = build();
    await service.createCycle('a', dto({ finalTask: undefined }), BEFORE_LAUNCH);
    expect(prisma.contestCycle.create.mock.calls[0][0].data.rounds.create[3].task).toBeNull();
  });

  // CH-H54 (founder 2026-12-10): the LATE START. November 2026 is GMT: weeks open 1, 8, 15 Nov at 08:00Z.
  describe('the late start (CH-H54)', () => {
    const WEEK_3_OPENS = new Date('2026-11-15T08:00:00Z');
    const week = (weekNumber: number) => ({ weekNumber, task: `Task ${weekNumber}`, viewWatchLimitSeconds: 10 });
    const lateDto = (weeks: number[]) => dto({ weeks: weeks.map(week) });

    it('created before 08:00 on day 1: weeks 1, 2, 3 all run, startsAt is week 1 (unchanged)', async () => {
      const { prisma, service } = build();
      await service.createCycle('a', dto(), new Date(WEEK_1_OPENS.getTime() - 1));
      const data = prisma.contestCycle.create.mock.calls[0][0].data;
      expect(data.startsAt).toEqual(WEEK_1_OPENS);
      expect(data.rounds.create.map((r: { status: string }) => r.status)).toEqual(['open', 'open', 'open', 'open']);
    });

    it('created from exactly 08:00 on day 1 (until before 08:00 on day 8): week 1 did not run; weeks 2, 3 and the final do', async () => {
      const { prisma, audit, service } = build();
      await service.createCycle('a', lateDto([2, 3]), WEEK_1_OPENS);
      const data = prisma.contestCycle.create.mock.calls[0][0].data;
      expect(data.startsAt).toEqual(WEEK_2_OPENS);
      const rounds = data.rounds.create;
      expect(rounds.map((r: { status: string }) => r.status)).toEqual(['not_run', 'open', 'open', 'open']);
      // the calendar is NOT shifted: every week keeps its fixed instants
      expect(rounds[0]).toMatchObject({ opensAt: WEEK_1_OPENS, closesAt: new Date('2026-11-07T20:00:00Z'), task: null, viewWatchLimitSeconds: null });
      expect(rounds[1]).toMatchObject({ opensAt: WEEK_2_OPENS, task: 'Task 2', viewWatchLimitSeconds: 10 });
      expect(rounds[3]).toMatchObject({ opensAt: WEEK_4_OPENS, closesAt: new Date('2026-11-25T00:00:00Z') });
      expect(audit.record).toHaveBeenCalledWith('a', 'contest_cycle.created', 'contest_cycle', 'c1', expect.stringContaining('first week 2'), expect.anything());
      // the last millisecond before 08:00 on day 8 is still the same window
      await service.createCycle('a', lateDto([2, 3]), new Date(WEEK_2_OPENS.getTime() - 1));
      expect(prisma.contestCycle.create).toHaveBeenCalledTimes(2);
    });

    it('created from 08:00 on day 8 (until before 08:00 on day 15): weeks 1 and 2 did not run; week 3 and the final do', async () => {
      const { prisma, service } = build();
      await service.createCycle('a', lateDto([3]), WEEK_2_OPENS);
      const data = prisma.contestCycle.create.mock.calls[0][0].data;
      expect(data.startsAt).toEqual(WEEK_3_OPENS);
      expect(data.rounds.create.map((r: { status: string }) => r.status)).toEqual(['not_run', 'not_run', 'open', 'open']);
      await expect(service.createCycle('a', lateDto([3]), new Date(WEEK_3_OPENS.getTime() - 1))).resolves.toBeDefined();
    });

    it('from 08:00 on day 15 no contest can be created for that month: contest_month_started, with the new message', async () => {
      const { prisma, service } = build();
      await expect(service.createCycle('a', lateDto([3]), WEEK_3_OPENS)).rejects.toMatchObject({
        response: expect.objectContaining({
          code: 'contest_month_started',
          message: 'That month’s contest can no longer be started. Choose a later month.',
        }),
      });
      await expect(service.createCycle('a', dto(), new Date('2026-11-29T12:00:00Z'))).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'contest_month_started' }),
      });
      expect(prisma.contestCycle.create).not.toHaveBeenCalled();
    });

    it('validates that exactly the weeks that will run are supplied', async () => {
      const { prisma, service } = build();
      // day 9: only week 3 runs. Sending 1-3 (an old caller), 2-3 or nothing useful is a 400
      await expect(service.createCycle('a', dto(), WEEK_2_OPENS)).rejects.toThrow('weeks must cover exactly week 3');
      await expect(service.createCycle('a', lateDto([2, 3]), WEEK_2_OPENS)).rejects.toBeInstanceOf(BadRequestException);
      // day 3: weeks 2 and 3
      await expect(service.createCycle('a', dto(), WEEK_1_OPENS)).rejects.toThrow('weeks must cover exactly weeks 2 and 3');
      await expect(service.createCycle('a', lateDto([1, 3]), WEEK_1_OPENS)).rejects.toBeInstanceOf(BadRequestException);
      // before the month: the old message is unchanged
      await expect(service.createCycle('a', lateDto([2, 3]), BEFORE_LAUNCH)).rejects.toThrow('weeks must cover exactly weeks 1, 2 and 3');
      expect(prisma.contestCycle.create).not.toHaveBeenCalled();
    });

    it('the clock is the BST-aware London clock: October 2027 (BST) opens at 07:00Z, March 2027 (GMT) at 08:00Z', async () => {
      const { prisma, service } = build();
      const oct = (d: Partial<CreateCycleDto> = {}) => dto({ month: '2027-10', ...d });
      // 07:00Z on 1 Oct 2027 IS 08:00 London: week 1 has opened. 06:59:59.999Z is still before it.
      await service.createCycle('a', oct(), new Date('2027-10-01T06:59:59.999Z'));
      await service.createCycle('a', oct({ weeks: [week(2), week(3)] }), new Date('2027-10-01T07:00:00Z'));
      expect(prisma.contestCycle.create.mock.calls[1][0].data.startsAt).toEqual(new Date('2027-10-08T07:00:00Z'));
      // cutoff: 08:00 BST on 15 Oct = 07:00Z
      await service.createCycle('a', oct({ weeks: [week(3)] }), new Date('2027-10-15T06:59:59.999Z'));
      await expect(service.createCycle('a', oct({ weeks: [week(3)] }), new Date('2027-10-15T07:00:00Z'))).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'contest_month_started' }),
      });
      // March 2027: GMT until 28 March, so the cutoff is 08:00Z
      const mar = (weeks: number[]) => dto({ month: '2027-03', weeks: weeks.map(week) });
      await service.createCycle('a', mar([3]), new Date('2027-03-15T07:59:59.999Z'));
      await expect(service.createCycle('a', mar([3]), new Date('2027-03-15T08:00:00Z'))).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'contest_month_started' }),
      });
    });
  });

  it('refuses a malformed month and a weeks list that is not exactly 1, 2, 3', async () => {
    const { service } = build();
    await expect(service.createCycle('a', dto({ month: '2026-13' }), BEFORE_LAUNCH)).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createCycle('a', dto({ weeks: [dto().weeks[0], dto().weeks[0], dto().weeks[1]] }), BEFORE_LAUNCH),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('a second contest for the same month is a coded 409 (unique month key)', async () => {
    const { prisma, audit, service } = build();
    prisma.contestCycle.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }));
    await expect(service.createCycle('a', dto(), BEFORE_LAUNCH)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'contest_month_taken' }),
    });
    expect(audit.record).not.toHaveBeenCalled();
  });
});

describe('ContestAdminService.updateCycle: the locking rules of spec section 4a', () => {
  const update = (service: ContestAdminService, body: Record<string, unknown>, now: Date) =>
    service.updateCycle('admin-1', 'c1', body as never, now);

  it('before launch everything but the dates can change, and the change is audited by field NAME only', async () => {
    const { prisma, audit, service } = build();
    prisma.contestCycle.findUnique.mockResolvedValue(storedCycle());
    await update(
      service,
      { title: 'New', minimumTally: 9, placementPoints: { weekly: [1, 1, 1] }, weeks: [{ weekNumber: 1, task: 'T', viewWatchLimitSeconds: 99 }] },
      BEFORE_LAUNCH,
    );
    expect(prisma.contestCycle.update).toHaveBeenCalledWith({
      where: { id: 'c1' },
      data: expect.objectContaining({ title: 'New', minimumTally: 9, weeklyPoints1: 1 }),
    });
    expect(prisma.contestRound.update).toHaveBeenCalledWith({
      where: { id: 'r1' },
      data: { task: 'T', viewWatchLimitSeconds: 99 },
    });
    const note = audit.record.mock.calls[0][4] as string;
    expect(note).toContain('minimumTally');
    expect(note).not.toMatch(/\b9\b|\b99\b/); // never the values of the secret settings
  });

  it('from the instant week 1 opens, a changed locked field is a coded 409 listing EVERY locked field', async () => {
    const { prisma, service } = build();
    prisma.contestCycle.findUnique.mockResolvedValue(storedCycle());
    await expect(
      update(
        service,
        { title: 'Other', minimumTally: 6, placementPoints: { monthly: [1, 2, 3] }, weeks: [{ weekNumber: 1, viewWatchLimitSeconds: 11 }] },
        WEEK_1_OPENS,
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'contest_field_locked',
        fields: expect.arrayContaining(['title', 'minimumTally', 'placementPoints.monthly', 'weeks[1].viewWatchLimitSeconds']),
      }),
    });
    expect(prisma.contestCycle.update).not.toHaveBeenCalled();
    expect(prisma.contestRound.update).not.toHaveBeenCalled();
  });

  it('one millisecond before week 1 opens it is still editable', async () => {
    const { prisma, service } = build();
    prisma.contestCycle.findUnique.mockResolvedValue(storedCycle());
    await expect(update(service, { minimumTally: 6 }, new Date(WEEK_1_OPENS.getTime() - 1))).resolves.toBeDefined();
    expect(prisma.contestCycle.update).toHaveBeenCalled();
  });

  it('posting a locked field UNCHANGED is not an edit (a form can send the whole object back)', async () => {
    const { prisma, audit, service } = build();
    prisma.contestCycle.findUnique.mockResolvedValue(storedCycle());
    await update(
      service,
      { title: 'November Challenge', minimumTally: 5, placementPoints: { weekly: [500, 300, 150] }, weeks: [{ weekNumber: 1, task: 'Juggling', viewWatchLimitSeconds: 10 }] },
      WEEK_1_OPENS,
    );
    expect(prisma.contestCycle.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('after launch the description and the task of weeks that have not started stay editable', async () => {
    const { prisma, service } = build();
    prisma.contestCycle.findUnique.mockResolvedValue(storedCycle());
    await update(
      service,
      { description: 'Updated', weeks: [{ weekNumber: 2, task: 'Better' }, { weekNumber: 3, viewWatchLimitSeconds: 45 }], finalTask: 'Final!' },
      new Date(WEEK_2_OPENS.getTime() - 1),
    );
    expect(prisma.contestCycle.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { description: 'Updated' } });
    const calls = prisma.contestRound.update.mock.calls.map((c) => [c[0].where.id, c[0].data]);
    expect(calls).toEqual(
      expect.arrayContaining([
        ['r2', { task: 'Better' }],
        ['r3', { viewWatchLimitSeconds: 45 }],
        ['r4', { task: 'Final!' }],
      ]),
    );
  });

  it('a week\'s task and limit lock when THAT week opens; week 2 is refused at 08:00 on day 8', async () => {
    const { prisma, service } = build();
    prisma.contestCycle.findUnique.mockResolvedValue(storedCycle());
    await expect(update(service, { weeks: [{ weekNumber: 2, task: 'Late change' }] }, WEEK_2_OPENS)).rejects.toMatchObject({
      response: expect.objectContaining({ fields: ['weeks[2].task'] }),
    });
  });

  it('the week-4 settings (followers switch, tolerance, per-viewer cap) are editable through week 3 and lock at week 4 (Decision Log #402)', async () => {
    const { prisma, service } = build();
    prisma.contestCycle.findUnique.mockResolvedValue(storedCycle());
    await update(
      service,
      { followersExcludedWeek4: true, exposureTolerancePercent: 15, exposureViewerDailyCap: 5 },
      new Date(WEEK_4_OPENS.getTime() - 1),
    );
    expect(prisma.contestCycle.update).toHaveBeenCalledWith({
      where: { id: 'c1' },
      data: { followersExcludedWeek4: true, exposureTolerancePercent: 15, exposureViewerDailyCap: 5 },
    });
    await expect(update(service, { exposureViewerDailyCap: 6 }, WEEK_4_OPENS)).rejects.toMatchObject({
      response: expect.objectContaining({ fields: ['exposureViewerDailyCap'] }),
    });
  });

  it('nothing is editable once the month is over', async () => {
    const { prisma, service } = build();
    prisma.contestCycle.findUnique.mockResolvedValue(storedCycle());
    await expect(update(service, { description: 'Too late' }, new Date('2026-12-01T00:00:00Z'))).rejects.toBeInstanceOf(ConflictException);
  });

  it('404s an unknown contest and refuses to edit a legacy admin-judged one', async () => {
    const { prisma, service } = build();
    prisma.contestCycle.findUnique.mockResolvedValue(null);
    await expect(update(service, { description: 'x' }, BEFORE_LAUNCH)).rejects.toBeInstanceOf(NotFoundException);
    prisma.contestCycle.findUnique.mockResolvedValue(storedCycle({ monthKey: null }));
    await expect(update(service, { description: 'x' }, BEFORE_LAUNCH)).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'contest_legacy_cycle' }),
    });
  });

  it('a contest created late stays editable until ITS first week opens, and a week that did not run cannot be edited (CH-H54)', async () => {
    const { prisma, service } = build();
    const late = storedCycle({
      rounds: [
        { id: 'r1', weekNumber: 1, status: 'not_run', task: null, viewWatchLimitSeconds: null },
        { id: 'r2', weekNumber: 2, status: 'not_run', task: null, viewWatchLimitSeconds: null },
        { id: 'r3', weekNumber: 3, status: 'open', task: 'Finishing', viewWatchLimitSeconds: 30 },
        { id: 'r4', weekNumber: 4, status: 'open', task: 'Best goal', viewWatchLimitSeconds: null },
      ],
    });
    prisma.contestCycle.findUnique.mockResolvedValue(late);
    // day 9: week 1 opened long ago, but the contest has not launched: tally and week 3's task are still editable
    await expect(
      update(service, { minimumTally: 2, weeks: [{ weekNumber: 3, task: 'New task' }] }, new Date('2026-11-09T12:00:00Z')),
    ).resolves.toBeDefined();
    // a not-run week has nothing to change
    await expect(update(service, { weeks: [{ weekNumber: 1, task: 'x' }] }, new Date('2026-11-09T12:00:00Z'))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    // from 08:00 on day 15 it has launched: the tally locks as always
    await expect(update(service, { minimumTally: 3 }, new Date('2026-11-15T08:00:00Z'))).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'contest_field_locked' }),
    });
  });

  it('the same week twice in one request is a 400', async () => {
    const { prisma, service } = build();
    prisma.contestCycle.findUnique.mockResolvedValue(storedCycle());
    await expect(
      update(service, { weeks: [{ weekNumber: 1, task: 'a' }, { weekNumber: 1, task: 'b' }] }, BEFORE_LAUNCH),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ContestAdminService: the audit row shares the change\'s transaction', () => {
  it('a failed audit write on create fails the whole create', async () => {
    const { service, audit, prisma } = build();
    audit.record.mockRejectedValueOnce(new Error('audit down'));
    await expect(service.createCycle('a', dto(), new Date(WEEK_1_OPENS.getTime() - 60_000))).rejects.toThrow('audit down');
    expect(prisma.$transaction).toHaveBeenCalled();
  });
});
