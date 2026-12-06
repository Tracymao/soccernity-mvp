import { HttpException } from '@nestjs/common';
import {
  ALREADY_ENTERED_MESSAGE,
  CANNOT_ENTER_MESSAGE,
  CANNOT_WITHDRAW_STARTED_MESSAGE,
  ENTRY_CLOSED_FOR_GOOD_MESSAGE,
  ENTRY_NOT_FOUND_MESSAGE,
  ENTRY_RATE_MESSAGE,
  NOT_AN_AREA_OF_TOURNAMENT_MESSAGE,
} from './tournament.constants';
import { TournamentEntriesService } from './tournament-entries.service';
import { TournamentEntryLimiter } from './tournament-entry.limiter';
import { TournamentWorld } from './test-support/in-memory-tournament-db';

// TRN-2A. The organiser's side against an in-memory database. Two differently shaped tournaments: SMALL (3 areas, 1
// stage) and LARGE (20 areas, 2 stages), so nothing depends on a count or a place.

const SMALL = ['Zone 1', 'Zone 2', 'Zone 3'];
const LARGE = Array.from({ length: 20 }, (_, i) => `Ward ${i + 1}`);

function setup() {
  const world = new TournamentWorld();
  world.addAdmin('admin-1');
  world.addUser('org');
  world.addUser('other');
  world.addTeam('team', 'org');
  world.addTeam('their-team', 'other');
  const limiter = { consume: jest.fn().mockResolvedValue(undefined) };
  const service = new TournamentEntriesService(world.prisma(), limiter as unknown as TournamentEntryLimiter, world.clock);
  return { world, service, limiter };
}
const errorOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return { status: e.getStatus?.() as number, message: e.message as string };
  }
  throw new Error('expected a refusal');
};
const REFUSED = { status: 403, message: CANNOT_ENTER_MESSAGE };

describe('TournamentEntriesService: submit', () => {
  it.each([
    ['SMALL', SMALL],
    ['LARGE', LARGE],
  ])('enters a team the caller runs in an open tournament for one of its areas (%s)', async (_n, areas) => {
    const { world, service } = setup();
    const ids = world.seed('t1', 'open', areas, 1);
    const last = ids[ids.length - 1];
    const entry = await service.submit('org', 'team', 't1', last);
    expect(entry).toMatchObject({ tournamentId: 't1', teamId: 'team', areaId: last, status: 'submitted' });
    expect(world.entries).toMatchObject([{ teamId: 'team', areaId: last, status: 'submitted', submittedById: 'org' }]);
    // no one is notified (in-app notices are not built in this phase) and nothing else is written
    expect(world.logs).toEqual([]);
  });

  it('gives ONE refusal for every case where the caller may not enter, so it never says which', async () => {
    const { world, service } = setup();
    const [area] = world.seed('open', 'open', SMALL, 1);
    const [dArea] = world.seed('draft', 'draft', SMALL, 1);
    const [rArea] = world.seed('run', 'running', LARGE, 2);
    const [fArea] = world.seed('fin', 'finished', LARGE, 2);
    const [cArea] = world.seed('can', 'cancelled', SMALL, 1);
    const [closedArea] = world.seed('closed', 'open', SMALL, 1, { registrationClosedAt: new Date('2026-12-01T00:00:00Z') });
    world.addUser('kid', { isMinor: true });
    world.addTeam('kid-team', 'kid');
    world.addUser('suspended', { accountStatus: 'suspended' });
    world.addTeam('suspended-team', 'suspended');
    world.addTeam('orphan', null);

    const attempts: [string, Promise<unknown>][] = [
      ['a team that is not theirs', service.submit('org', 'their-team', 'open', area)],
      ['a team that does not exist', service.submit('org', 'nope', 'open', area)],
      ['a team nobody runs', service.submit('org', 'orphan', 'open', area)],
      ['a tournament that does not exist', service.submit('org', 'team', 'nope', area)],
      ['a draft', service.submit('org', 'team', 'draft', dArea)],
      ['a running tournament', service.submit('org', 'team', 'run', rArea)],
      ['a finished tournament', service.submit('org', 'team', 'fin', fArea)],
      ['a cancelled tournament', service.submit('org', 'team', 'can', cArea)],
      ['registration that is closed', service.submit('org', 'team', 'closed', closedArea)],
      ['an under-18 account', service.submit('kid', 'kid-team', 'open', area)],
      ['an account that is not active', service.submit('suspended', 'suspended-team', 'open', area)],
      ['an account that does not exist', service.submit('ghost', 'team', 'open', area)],
    ];
    for (const [label, attempt] of attempts) expect({ label, ...(await errorOf(attempt)) }).toEqual({ label, ...REFUSED });
    expect(world.entries).toEqual([]);
  });

  it('never mentions an age or a minor in what it says to an under-18 account', async () => {
    const { world, service } = setup();
    const [area] = world.seed('t1', 'open', SMALL, 1);
    world.addUser('kid', { isMinor: true });
    world.addTeam('kid-team', 'kid');
    const refused = await errorOf(service.submit('kid', 'kid-team', 't1', area));
    expect(refused.message).toBe(CANNOT_ENTER_MESSAGE);
    expect(refused.message).not.toMatch(/18|age|minor|adult|child|guardian/i);
  });

  it('refuses an area that belongs to a different tournament', async () => {
    const { world, service } = setup();
    world.seed('a', 'open', SMALL, 1);
    const [other] = world.seed('b', 'open', LARGE, 2);
    const refused = await errorOf(service.submit('org', 'team', 'a', other));
    expect(refused).toEqual({ status: 400, message: NOT_AN_AREA_OF_TOURNAMENT_MESSAGE });
    expect(world.entries).toEqual([]);
  });

  it('a team enters a tournament once: a second entry is refused, for the same area or another', async () => {
    const { world, service } = setup();
    const [a, b] = world.seed('t1', 'open', SMALL, 1);
    await service.submit('org', 'team', 't1', a);
    expect(await errorOf(service.submit('org', 'team', 't1', a))).toEqual({ status: 409, message: ALREADY_ENTERED_MESSAGE });
    expect(await errorOf(service.submit('org', 'team', 't1', b))).toEqual({ status: 409, message: ALREADY_ENTERED_MESSAGE });
    world.entries[0].status = 'approved';
    expect((await errorOf(service.submit('org', 'team', 't1', b))).message).toBe(ALREADY_ENTERED_MESSAGE);
    expect(world.entries).toHaveLength(1);
  });

  it('a rejected team cannot enter again; a withdrawn one can, on the same row, from scratch', async () => {
    const { world, service } = setup();
    const [a, b] = world.seed('t1', 'open', SMALL, 1);
    world.addEntry('t1', 'team', a, 'rejected', { decisionNote: 'no', decidedByAdminId: 'admin-1', decidedAt: world.now });
    expect(await errorOf(service.submit('org', 'team', 't1', b))).toEqual({ status: 409, message: ENTRY_CLOSED_FOR_GOOD_MESSAGE });

    world.entries[0].status = 'withdrawn';
    const again = await service.submit('org', 'team', 't1', b);
    expect(again.id).toBe(world.entries[0].id);
    expect(world.entries).toHaveLength(1);
    expect(world.entries[0]).toMatchObject({ status: 'submitted', areaId: b, decisionNote: null, decidedByAdminId: null, decidedAt: null, submittedById: 'org' });
  });

  it('counts every attempt against the per-user limit, refused ones too, and stops at the limit before reading anything', async () => {
    const { world, service, limiter } = setup();
    const [a] = world.seed('t1', 'open', SMALL, 1);
    await errorOf(service.submit('org', 'their-team', 't1', a));
    await service.submit('org', 'team', 't1', a);
    expect(limiter.consume).toHaveBeenCalledTimes(2);
    expect(limiter.consume).toHaveBeenCalledWith('org');

    limiter.consume.mockRejectedValueOnce(new HttpException(ENTRY_RATE_MESSAGE, 429));
    world.addTeam('team-2', 'org');
    expect(await errorOf(service.submit('org', 'team-2', 't1', a))).toEqual({ status: 429, message: ENTRY_RATE_MESSAGE });
    expect(world.entries).toHaveLength(1);
  });
});

describe('TournamentEntryLimiter', () => {
  it('allows a fixed number an hour per user, then answers 429, and starts the window on the first', async () => {
    const counts = new Map<string, number>();
    const redis = {
      incr: jest.fn(async (k: string) => counts.set(k, (counts.get(k) ?? 0) + 1).get(k)),
      expire: jest.fn(),
    };
    const limiter = new TournamentEntryLimiter(redis as never);
    for (let i = 0; i < 20; i++) await limiter.consume('u1');
    expect(redis.expire).toHaveBeenCalledTimes(1);
    expect(redis.expire).toHaveBeenCalledWith('tournament-entry:u1', 3600);
    expect((await errorOf(limiter.consume('u1'))).status).toBe(429);
    await expect(limiter.consume('u2')).resolves.toBeUndefined();
  });
});

describe('TournamentEntriesService: withdraw', () => {
  it.each(['draft', 'open'])('withdraws a submitted or an approved entry while the tournament is %s', async (status) => {
    const { world, service } = setup();
    const [a] = world.seed('t1', status, SMALL, 1);
    world.addTeam('team-2', 'org');
    const e1 = world.addEntry('t1', 'team', a, 'submitted');
    const e2 = world.addEntry('t1', 'team-2', a, 'approved');
    await service.withdraw('org', 'team', e1);
    await service.withdraw('org', 'team-2', e2);
    expect(world.entries.map((e) => e.status)).toEqual(['withdrawn', 'withdrawn']);
  });

  it.each(['running', 'finished'])('is refused once the tournament is %s', async (status) => {
    const { world, service } = setup();
    const [a] = world.seed('t1', status, LARGE, 2);
    const id = world.addEntry('t1', 'team', a, 'approved');
    expect(await errorOf(service.withdraw('org', 'team', id))).toEqual({ status: 409, message: CANNOT_WITHDRAW_STARTED_MESSAGE });
    expect(world.entries[0].status).toBe('approved');
  });

  it('answers 404 alike for an entry that is not the caller’s, not that team’s, unknown, or already over', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL, 1);
    const mine = world.addEntry('t1', 'team', a, 'submitted');
    const rejected = world.addEntry('t1', 'their-team', a, 'rejected');
    const gone = { status: 404, message: ENTRY_NOT_FOUND_MESSAGE };
    expect(await errorOf(service.withdraw('other', 'team', mine))).toEqual(gone); // not their team
    expect(await errorOf(service.withdraw('org', 'their-team', mine))).toEqual(gone); // right entry, wrong team in the path
    expect(await errorOf(service.withdraw('org', 'team', 'nope'))).toEqual(gone);
    expect(await errorOf(service.withdraw('other', 'their-team', rejected))).toEqual(gone); // nothing in play to withdraw
    world.entries[0].status = 'withdrawn';
    expect(await errorOf(service.withdraw('org', 'team', mine))).toEqual(gone);
  });

  it('is refused for an account that is not active, and allowed for an active under-18 one (withdrawing is the safe direction)', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL, 1);
    world.addUser('suspended', { accountStatus: 'suspended' });
    world.addTeam('s-team', 'suspended');
    const e1 = world.addEntry('t1', 's-team', a, 'submitted');
    expect((await errorOf(service.withdraw('suspended', 's-team', e1))).status).toBe(404);
    expect(world.entries[0].status).toBe('submitted');

    world.addUser('kid', { isMinor: true });
    world.addTeam('k-team', 'kid');
    const e2 = world.addEntry('t1', 'k-team', a, 'submitted');
    await service.withdraw('kid', 'k-team', e2);
    expect(world.entries[1].status).toBe('withdrawn');
  });
});

describe('TournamentEntriesService: myEntries', () => {
  it('lists the entries of the teams the caller runs with tournament, area, label, status and the admin’s note, and nothing about a person', async () => {
    const { world, service } = setup();
    const [a] = world.seed('small', 'open', SMALL, 1, { areaLabel: 'Council' });
    const [b] = world.seed('large', 'open', LARGE, 2);
    world.addTeam('team-2', 'org');
    world.addEntry('small', 'team', a, 'rejected', { decisionNote: 'Name unclear' });
    world.addEntry('large', 'team-2', b, 'approved');
    world.addEntry('small', 'their-team', a, 'approved');
    const { items } = await service.myEntries('org');
    expect(items).toHaveLength(2);
    expect(items.map((i) => i.tournamentId).sort()).toEqual(['large', 'small']);
    const small = items.find((i) => i.tournamentId === 'small')!;
    expect(small).toMatchObject({ teamName: 'team FC', areaName: 'Zone 1', areaLabel: 'Council', status: 'rejected', decisionNote: 'Name unclear' });
    expect(Object.keys(small).sort()).toEqual(
      ['areaId', 'areaLabel', 'areaName', 'city', 'createdAt', 'decisionNote', 'id', 'status', 'teamId', 'teamName', 'tournamentId', 'tournamentName', 'tournamentStatus'].sort(),
    );
    expect(JSON.stringify(items)).not.toMatch(/username|displayName|email|isMinor|organiser/i);
  });

  it('follows the team: a new organiser sees the entries, the previous one no longer does', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL, 1);
    world.addEntry('t1', 'team', a, 'approved');
    world.teams.find((t) => t.id === 'team')!.createdById = 'other';
    expect((await service.myEntries('org')).items).toEqual([]);
    expect((await service.myEntries('other')).items).toHaveLength(1);
  });
});
