import { ConflictException, ForbiddenException, HttpException, NotFoundException } from '@nestjs/common';
import { FakeRequestRedis } from '../guardian-consent-history/test-support/fake-request-redis';
import { GrassrootsService } from './grassroots.service';
import { RosterInviteLimiter } from './roster-invite.limiter';
import {
  GUARDIAN_ASKED_TOO_OFTEN_MESSAGE,
  GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY,
  GUARDIAN_RESENDS_PER_REGISTRATION_PER_DAY,
  GUARDIAN_SAID_NO_RECENTLY_MESSAGE,
  NO_ASK_AGAIN_DAYS,
} from '../guardian-consent-history/guardian-consent-history.constants';
import { hashLinkToken } from '../guardian-consent-history/guardian-consent-history';
import { CANNOT_INVITE_MESSAGE, DEAD_GUARDIAN_LINK_MESSAGE } from './roster.constants';
import { RosterService } from './roster.service';

// CH-H35. A small in-memory stand-in for the few tables rosters touch, with a generic evaluator for the Prisma
// `where` operators the service uses, so the tests check who is really shown / changed rather than call shapes.
// Every name and address here is invented.

type Row = Record<string, any>;

function matches(row: any, where: any): boolean {
  if (where === undefined) return true;
  return Object.entries(where).every(([key, cond]: [string, any]) => {
    if (cond === undefined) return true;
    if (key === 'AND') return [cond].flat().every((c) => matches(row, c));
    if (key === 'OR') return cond.some((c: any) => matches(row, c));
    if (key === 'NOT') return ![cond].flat().some((c) => matches(row, c));
    if (key === 'teamId_userId') return matches(row, cond);
    const value = row?.[key];
    if (cond === null) return value === null || value === undefined;
    if (cond instanceof Date || typeof cond !== 'object') return value === cond;
    if ('is' in cond) return !!value && matches(value, cond.is);
    if ('some' in cond) return (value ?? []).some((v: any) => matches(v, cond.some));
    if ('none' in cond) return !(value ?? []).some((v: any) => matches(v, cond.none));
    if ('in' in cond) return cond.in.includes(value);
    if ('not' in cond) return cond.not === null ? value !== null && value !== undefined : value !== cond.not;
    if ('gt' in cond) return value !== null && value !== undefined && value > cond.gt;
    if ('lte' in cond) return value !== null && value !== undefined && value <= cond.lte;
    if ('equals' in cond) return String(value).toLowerCase() === String(cond.equals).toLowerCase();
    return !!value && matches(value, cond);
  });
}

class World {
  users: Row[] = [];
  teams: Row[] = [];
  members: Row[] = [];
  blocks: Row[] = [];
  notifications: Row[] = [];
  prefs: Row[] = [];
  events: Row[] = [];
  now = new Date('2026-12-02T12:00:00Z');
  private ids = 0;

  addUser(id: string, extra: Row = {}) {
    this.users.push({
      id,
      username: id,
      displayName: 'Invented Name',
      accountStatus: 'active',
      isMinor: false,
      guardian: null,
      guardianNoticeWithhold: null,
      avatarUrl: null,
      avatarKey: null,
      avatarStatus: null,
      createdAt: new Date('2025-01-01'),
      ...extra,
    });
  }

  addMinor(id: string, extra: Row = {}) {
    this.addUser(id, {
      isMinor: true,
      guardian: { email: `${id}.guardian@example.test`, consentStatus: 'confirmed' },
      ...extra,
    });
  }

  addMember(teamId: string, userId: string, status = 'active', extra: Row = {}) {
    const row = {
      id: `m${++this.ids}`,
      teamId,
      userId,
      status,
      position: null,
      createdAt: this.now,
      joinedAt: null,
      guardianTokenHash: null,
      guardianTokenExpiresAt: null,
      guardianApprovedAt: null,
      ...extra,
    };
    this.members.push(row);
    return row;
  }

  private user(u: Row): Row {
    return {
      ...u,
      blockedBy: this.blocks.filter((b) => b.blockedId === u.id),
      blocksMade: this.blocks.filter((b) => b.blockerId === u.id),
      grassrootsMemberships: this.members.filter((m) => m.userId === u.id),
    };
  }

  private member(m: Row): Row {
    const u = this.users.find((x) => x.id === m.userId);
    return { ...m, user: u && this.user(u), team: { ...this.teams.find((t) => t.id === m.teamId) } };
  }

  prisma(): any {
    const table = (list: () => Row[], hydrate: (r: Row) => Row, raw: () => Row[]) => ({
      findUnique: jest.fn(async ({ where }: any) => {
        const hit = list().find((r) => matches(hydrate(r), where));
        return hit ? hydrate(hit) : null;
      }),
      findFirst: jest.fn(async ({ where }: any) => {
        const hit = list().find((r) => matches(hydrate(r), where));
        return hit ? hydrate(hit) : null;
      }),
      findMany: jest.fn(async ({ where }: any = {}) =>
        list()
          .map(hydrate)
          .filter((r) => matches(r, where)),
      ),
      count: jest.fn(async ({ where }: any = {}) => list().filter((r) => matches(hydrate(r), where)).length),
      create: jest.fn(async ({ data }: any) => {
        const row = { id: `m${++this.ids}`, position: null, createdAt: this.now, guardianTokenHash: null, ...data };
        raw().push(row);
        return row;
      }),
      update: jest.fn(async ({ where, data }: any) => Object.assign(list().find((r) => matches(r, where))!, data)),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const hits = list().filter((r) => matches(hydrate(r), where));
        hits.forEach((r) => Object.assign(r, data));
        return { count: hits.length };
      }),
      deleteMany: jest.fn(async ({ where }: any) => {
        const hits = list().filter((r) => matches(hydrate(r), where));
        hits.forEach((r) => raw().splice(raw().indexOf(r), 1));
        return { count: hits.length };
      }),
    });
    const plain = (rows: () => Row[]) => table(rows, (r) => r, rows);
    const prisma: any = {
      user: table(
        () => this.users,
        (r) => this.user(r),
        () => this.users,
      ),
      grassrootsTeam: table(
        () => this.teams,
        (r) => ({ ...r, _count: { fixturesHome: 0, fixturesAway: 0 } }),
        () => this.teams,
      ),
      // TRN-2A: team deletion also looks at, and clears, the team's tournament entries. None exist in these specs.
      tournamentEntry: { findFirst: jest.fn(async () => null), deleteMany: jest.fn(async () => ({ count: 0 })) },
      tournamentPlayer: { findMany: jest.fn(async () => []), deleteMany: jest.fn(async () => ({ count: 0 })) },
      // TRN-4A: no team here is in a match.
      tournamentMatch: { findFirst: jest.fn(async () => null) },
      tournamentMatchPlayer: { deleteMany: jest.fn(async () => ({ count: 0 })) },
      tournamentMatchGoal: { updateMany: jest.fn(async () => ({ count: 0 })) },
      // The admin team delete records the removal in the same transaction.
      adminActionLog: { create: jest.fn(async () => ({})) },
      grassrootsTeamMember: table(
        () => this.members,
        (r) => this.member(r),
        () => this.members,
      ),
      block: plain(() => this.blocks),
      notification: plain(() => this.notifications),
      notificationPreference: plain(() => this.prefs),
      guardianConsentEvent: plain(() => this.events),
      mute: plain(() => []),
      follow: plain(() => []),
      $executeRaw: jest.fn(),
    };
    prisma.$transaction = jest.fn((fn: any) => fn(prisma));
    return prisma;
  }
}

function setup() {
  const world = new World();
  world.addUser('organiser');
  world.addUser('adult');
  world.addMinor('child');
  world.teams.push({ id: 't1', name: 'Sample Rovers', city: 'Sample City', createdById: 'organiser' });
  const prisma = world.prisma();
  const email = { sendGuardianRosterRequestEmail: jest.fn().mockResolvedValue(undefined) };
  let invites = 0;
  const redis = { incr: jest.fn(async () => ++invites), expire: jest.fn() };
  const requestRedis = new FakeRequestRedis();
  const service = new RosterService(
    prisma,
    email as any,
    new RosterInviteLimiter(redis as any),
    {
      now: () => world.now,
    },
    requestRedis.budget(),
  );
  const rowOf = (userId: string) => world.members.find((m) => m.userId === userId);
  const token = () => email.sendGuardianRosterRequestEmail.mock.calls.at(-1)![1] as string;
  const roster = async (viewer = 'adult') => (await service.listMembers(viewer, 't1')).items.map((i) => i.userId);
  // child asks, organiser says yes: the guardian email is out.
  const askAndApprove = async () => {
    await service.requestToJoin('child', 't1');
    return service.approveRequest('organiser', 't1', 'child');
  };
  return { world, prisma, service, email, rowOf, token, roster, askAndApprove, requestRedis };
}

describe('RosterService: adults', () => {
  it('organiser invites an adult by username and the adult accepts', async () => {
    const { world, service, rowOf, roster } = setup();
    const invite = await service.invite('organiser', 't1', '@Adult');
    expect(invite.status).toBe('invited');
    expect(await roster()).toEqual([]);
    expect(world.notifications).toMatchObject([{ userId: 'adult', actorId: 'organiser', type: 'roster_invited' }]);

    await service.acceptInvitation('adult', 't1', invite.id);
    expect(rowOf('adult')!.status).toBe('active');
    expect(await roster()).toEqual(['adult']);
  });

  it('an adult asks to join; the organiser approves straight to active', async () => {
    const { service, email, roster } = setup();
    await service.requestToJoin('adult', 't1');
    await expect(service.approveRequest('organiser', 't1', 'adult')).resolves.toEqual({ status: 'active' });
    expect(email.sendGuardianRosterRequestEmail).not.toHaveBeenCalled();
    expect(await roster()).toEqual(['adult']);
  });

  it('only the invited person can accept, and only the organiser can invite or approve', async () => {
    const { world, service } = setup();
    world.addUser('other');
    const invite = await service.invite('organiser', 't1', 'adult');
    await expect(service.acceptInvitation('other', 't1', invite.id)).rejects.toThrow(NotFoundException);
    await expect(service.invite('other', 't1', 'adult')).rejects.toThrow(ForbiddenException);
    await expect(service.approveRequest('other', 't1', 'adult')).rejects.toThrow(ForbiddenException);
    await expect(service.listPending('other', 't1')).rejects.toThrow(ForbiddenException);
  });

  it('invitations are rate limited per organiser, refused attempts included', async () => {
    const { service } = setup();
    for (let i = 0; i < 20; i += 1) {
      await expect(service.invite('organiser', 't1', 'nobody_here')).rejects.toThrow(NotFoundException);
    }
    await expect(service.invite('organiser', 't1', 'adult')).rejects.toMatchObject({ status: 429 });
    await expect(service.invite('organiser', 't1', 'adult')).rejects.toThrow(HttpException);
  });
});

describe('RosterService: under-18s', () => {
  it('can never be invited, with the same answer as an unknown account', async () => {
    const { service, rowOf } = setup();
    const minor = await service.invite('organiser', 't1', 'child').catch((e) => e);
    const unknown = await service.invite('organiser', 't1', 'nobody_here').catch((e) => e);
    expect(minor.message).toBe(CANNOT_INVITE_MESSAGE);
    expect(unknown.getResponse()).toEqual(minor.getResponse());
    expect(rowOf('child')).toBeUndefined();
  });

  it('cannot accept an invitation sent before being re-classified as under 18', async () => {
    const { world, service, rowOf } = setup();
    const invite = await service.invite('organiser', 't1', 'adult');
    world.users.find((u) => u.id === 'adult')!.isMinor = true;
    await expect(service.acceptInvitation('adult', 't1', invite.id)).rejects.toThrow(ForbiddenException);
    expect(rowOf('adult')!.status).toBe('invited');
  });

  it('needs the organiser and THEN the guardian', async () => {
    const { world, service, email, rowOf, token, roster, askAndApprove } = setup();
    await expect(askAndApprove()).resolves.toEqual({ status: 'awaiting_confirmation' });
    expect(rowOf('child')!.status).toBe('awaiting_guardian');
    expect(await roster()).toEqual([]);
    expect(email.sendGuardianRosterRequestEmail).toHaveBeenCalledWith(
      'child.guardian@example.test',
      expect.any(String),
      { minorDisplayName: '@child', teamName: 'Sample Rovers', teamCity: 'Sample City', organiserName: '@organiser' },
    );
    // The secret itself is never stored.
    expect(rowOf('child')!.guardianTokenHash).not.toContain(token().split('.')[1]);
    // The organiser sees no age, email or guardian detail.
    const [pending] = (await service.listPending('organiser', 't1')).items;
    expect(Object.keys(pending).sort()).toEqual(
      ['avatarUrl', 'createdAt', 'membershipId', 'publicName', 'status', 'userId', 'username'].sort(),
    );
    expect(pending.status).toBe('awaiting_confirmation');

    await expect(service.guardianView(token())).resolves.toEqual({
      childName: '@child',
      teamName: 'Sample Rovers',
      teamCity: 'Sample City',
      organiserName: '@organiser',
    });
    await expect(service.guardianDecide(token(), 'approve')).resolves.toEqual({ status: 'approved' });
    expect(rowOf('child')).toMatchObject({ status: 'active', guardianTokenHash: null, guardianApprovedAt: world.now });
    const shown = await service.listMembers('adult', 't1');
    expect(Object.keys(shown.items[0]).sort()).toEqual(['avatarUrl', 'position', 'publicName', 'userId', 'username']);
  });

  it('the guardian link is single use and every dead link gets the same answer', async () => {
    const { service, token, askAndApprove } = setup();
    await askAndApprove();
    const live = token();
    await service.guardianDecide(live, 'approve');
    const used = await service.guardianDecide(live, 'approve').catch((e) => e);
    const forged = await service.guardianView(`${live.split('.')[0]}.wrong`).catch((e) => e);
    const unknown = await service.guardianView('no-such-row.secret').catch((e) => e);
    const junk = await service.guardianView('junk').catch((e) => e);
    for (const error of [used, forged, unknown, junk]) {
      expect(error).toBeInstanceOf(NotFoundException);
      expect(error.message).toBe(DEAD_GUARDIAN_LINK_MESSAGE);
    }
  });

  it('"I didn\'t expect this" cancels the request', async () => {
    const { service, rowOf, token, askAndApprove } = setup();
    await askAndApprove();
    await expect(service.guardianDecide(token(), 'cancel')).resolves.toEqual({ status: 'declined' });
    expect(rowOf('child')).toBeUndefined();
    await expect(service.guardianDecide(token(), 'approve')).rejects.toThrow(NotFoundException);
  });

  it('a resend replaces the link', async () => {
    const { service, token, askAndApprove } = setup();
    await askAndApprove();
    const first = token();
    await service.resendGuardianLink('child', 't1');
    expect(token()).not.toBe(first);
    await expect(service.guardianDecide(first, 'approve')).rejects.toThrow(NotFoundException);
    await expect(service.guardianDecide(token(), 'approve')).resolves.toEqual({ status: 'approved' });
  });

  it('lapses after 72 hours: the link dies and the request is gone', async () => {
    const { world, service, rowOf, token, askAndApprove } = setup();
    await askAndApprove();
    world.now = new Date(world.now.getTime() + 72 * 60 * 60 * 1000);
    await expect(service.guardianDecide(token(), 'approve')).rejects.toThrow(NotFoundException);
    expect((await service.listPending('organiser', 't1')).items).toEqual([]);
    expect((await service.myTeams('child')).requests).toEqual([]);
    expect((await service.myMembership('child', 't1')).membership).toBeNull();
    await expect(service.requestToJoin('child', 't1')).resolves.toMatchObject({ status: 'requested' });
    expect(world.members.filter((m) => m.userId === 'child')).toHaveLength(1);
    expect(rowOf('child')!.status).toBe('requested');
  });

  it.each([
    ['guardian replaced', (w: World) => (w.users.find((u) => u.id === 'child')!.guardian.email = 'new@example.test')],
    ['consent withdrawn', (w: World) => (w.users.find((u) => u.id === 'child')!.guardian.consentStatus = 'declined')],
    ['notices withheld', (w: World) => (w.users.find((u) => u.id === 'child')!.guardianNoticeWithhold = { id: 'w' })],
    ['team changed hands', (w: World) => (w.teams[0].createdById = 'adult')],
    ['organiser closed', (w: World) => (w.users.find((u) => u.id === 'organiser')!.accountStatus = 'suspended')],
    ['block added', (w: World) => w.blocks.push({ id: 'b', blockerId: 'child', blockedId: 'organiser' })],
  ])('the link stops working when %s', async (_name, change) => {
    const { world, service, rowOf, token, askAndApprove } = setup();
    await askAndApprove();
    change(world);
    await expect(service.guardianDecide(token(), 'approve')).rejects.toThrow(NotFoundException);
    expect(rowOf('child')!.status).toBe('awaiting_guardian');
  });

  it.each([
    ['no guardian', { guardian: null }],
    ['unconfirmed consent', { guardian: { email: 'g@example.test', consentStatus: 'pending' } }],
    ['withheld notices', { guardianNoticeWithhold: { id: 'w' } }],
  ])('cannot even ask with %s', async (_name, extra) => {
    const { world, service, rowOf } = setup();
    world.addMinor('kid', extra);
    await expect(service.requestToJoin('kid', 't1')).rejects.toThrow(ForbiddenException);
    expect(rowOf('kid')).toBeUndefined();
  });

  it('a minor row without a guardian approval is never shown', async () => {
    const { world, roster } = setup();
    world.addMember('t1', 'child', 'active');
    expect(await roster()).toEqual([]);
  });
});

describe('RosterService: blocks', () => {
  it('hides each from the other without deleting the membership', async () => {
    const { world, roster, rowOf } = setup();
    world.addUser('viewer');
    world.addMember('t1', 'adult');
    world.blocks.push({ id: 'b', blockerId: 'viewer', blockedId: 'adult' });
    expect(await roster('viewer')).toEqual([]);
    world.blocks[0] = { id: 'b', blockerId: 'adult', blockedId: 'viewer' };
    expect(await roster('viewer')).toEqual([]);
    expect(await roster('organiser')).toEqual(['adult']);
    expect(rowOf('adult')).toBeDefined();
  });

  it.each([
    ['organiser blocked them', 'organiser', 'adult'],
    ['they blocked the organiser', 'adult', 'organiser'],
  ])('refuses invite, request, accept and approve when %s', async (_name, blockerId, blockedId) => {
    const { world, service } = setup();
    world.blocks.push({ id: 'b', blockerId, blockedId });
    await expect(service.invite('organiser', 't1', 'adult')).rejects.toThrow(CANNOT_INVITE_MESSAGE);
    await expect(service.requestToJoin('adult', 't1')).rejects.toThrow(NotFoundException);
    const row = world.addMember('t1', 'adult', 'invited');
    await expect(service.acceptInvitation('adult', 't1', row.id)).rejects.toThrow(ForbiddenException);
    expect((await service.myTeams('adult')).invitations).toEqual([]);
    row.status = 'requested';
    await expect(service.approveRequest('organiser', 't1', 'adult')).rejects.toThrow(ConflictException);
    expect(world.notifications).toEqual([]);
  });
});

describe('RosterService: a team the caller cannot ask to join is one 404', () => {
  it.each([
    ['team is missing', (_w: World) => 't-missing'],
    ['nobody runs the team', (w: World) => ((w.teams[0].createdById = null), 't1')],
    ['organiser account is closed', (w: World) => ((w.users.find((u) => u.id === 'organiser')!.accountStatus = 'suspended'), 't1')],
    ['organiser blocked the caller', (w: World) => (w.blocks.push({ id: 'b', blockerId: 'organiser', blockedId: 'adult' }), 't1')],
    ['caller blocked the organiser', (w: World) => (w.blocks.push({ id: 'b', blockerId: 'adult', blockedId: 'organiser' }), 't1')],
  ])('%s', async (_name, arrange) => {
    const { world, service, rowOf } = setup();
    const teamId = arrange(world as World);
    const error = await service.requestToJoin('adult', teamId).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).message).toBe('Team not found');
    expect(rowOf('adult')).toBeUndefined();
    expect(world.notifications).toEqual([]);
  });
});

describe('RosterService: limits, leaving, removal and account state', () => {
  const fill = (world: World, n: number, status: string, teamId = 't1') => {
    for (let i = 0; i < n; i += 1) {
      world.addUser(`p_${status}_${i}`);
      world.addMember(teamId, `p_${status}_${i}`, status);
    }
  };

  it('a team holds at most 50 players', async () => {
    const { world, service } = setup();
    await service.requestToJoin('adult', 't1');
    fill(world, 50, 'active');
    await expect(service.approveRequest('organiser', 't1', 'adult')).rejects.toThrow(/50 players/);
  });

  it('a person is on at most 10 teams', async () => {
    const { world, service } = setup();
    for (let i = 0; i < 10; i += 1) world.addMember(`other${i}`, 'adult');
    await expect(service.requestToJoin('adult', 't1')).rejects.toThrow(/10 teams/);
  });

  it('at most 20 invitations wait per team and 20 requests per person', async () => {
    const { world, service } = setup();
    fill(world, 20, 'invited');
    await expect(service.invite('organiser', 't1', 'adult')).rejects.toThrow(/20 invitations/);
    for (let i = 0; i < 20; i += 1) world.addMember(`other${i}`, 'adult', 'requested');
    await expect(service.requestToJoin('adult', 't1')).rejects.toThrow(/20 requests/);
  });

  it('one row per person per team', async () => {
    const { service } = setup();
    await service.requestToJoin('adult', 't1');
    await expect(service.requestToJoin('adult', 't1')).rejects.toThrow(ConflictException);
    await expect(service.invite('organiser', 't1', 'adult')).rejects.toThrow(ConflictException);
  });

  it('a person leaves, the organiser removes, nobody else can', async () => {
    const { world, service, rowOf } = setup();
    world.addMember('t1', 'adult');
    world.addUser('other');
    await expect(service.removeMember('other', 't1', 'adult')).rejects.toThrow(ForbiddenException);
    await service.removeMember('adult', 't1', 'adult');
    expect(rowOf('adult')).toBeUndefined();
    expect(world.notifications).toEqual([]);
    world.addMember('t1', 'adult');
    await service.removeMember('organiser', 't1', 'adult');
    expect(world.notifications).toMatchObject([{ userId: 'adult', type: 'roster_removed' }]);
  });

  it('only a member sets their own position', async () => {
    const { world, service, rowOf } = setup();
    world.addMember('t1', 'adult');
    await service.setMyPosition('adult', 't1', 'defender');
    expect(rowOf('adult')!.position).toBe('defender');
    await expect(service.setMyPosition('organiser', 't1', 'defender')).rejects.toThrow(NotFoundException);
  });

  it.each(['deactivated', 'pending_deletion', 'suspended', 'deleted'])('hides a %s account', async (status) => {
    const { world, service, roster } = setup();
    world.addMember('t1', 'adult');
    world.users.find((u) => u.id === 'adult')!.accountStatus = status;
    expect(await roster('organiser')).toEqual([]);
    expect((await service.listMembers('organiser', 't1')).count).toBe(0);
  });

  it('two approvals cannot both win: the status change is guarded', async () => {
    const { prisma, service } = setup();
    await service.requestToJoin('adult', 't1');
    // The other approval got there between the read and the write.
    prisma.grassrootsTeamMember.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.approveRequest('organiser', 't1', 'adult')).rejects.toThrow(NotFoundException);
    expect(prisma.grassrootsTeamMember.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: 'requested' }) }),
    );
  });

  it("respects the organiser's mute preference for a join request", async () => {
    const { world, service } = setup();
    world.prefs.push({ userId: 'organiser', muteNonFollowing: true });
    await service.requestToJoin('adult', 't1');
    expect(world.notifications).toEqual([]);
  });

  it('a dormant team shows no roster; admin deletion removes its rows first', async () => {
    const { world, prisma, roster } = setup();
    world.addMember('t1', 'adult');
    world.teams[0].createdById = null;
    expect(await roster()).toEqual([]);
    await new GrassrootsService(prisma).deleteDormantTeam('t1', 'admin-1');
    expect(world.members).toEqual([]);
    expect(world.teams).toEqual([]);
    expect(prisma.grassrootsTeamMember.deleteMany.mock.invocationCallOrder.at(-1)).toBeLessThan(
      prisma.grassrootsTeam.deleteMany.mock.invocationCallOrder[0],
    );
  });
});

describe('RosterService: the guardian consent history, the 30-day rule and the limits', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const eventsOf = (world: { events: Array<Record<string, any>> }) => world.events.map((e) => e.event);

  it('records requested, then given, with the roster pair as the subject and a hash of the link', async () => {
    const { world, service, token, askAndApprove } = setup();
    await askAndApprove();
    const link = token();
    await service.guardianDecide(link, 'approve');
    expect(world.events.map((e) => [e.kind, e.subjectId, e.event, e.wordingVersion, e.tokenHash])).toEqual([
      ['roster', 't1:child', 'requested', 'roster-v1', hashLinkToken(link)],
      ['roster', 't1:child', 'given', 'roster-v1', hashLinkToken(link)],
    ]);
    expect(JSON.stringify(world.events)).not.toContain(link);
  });

  it('the guardian’s "cancel" deletes the live row as before, and the history row survives', async () => {
    const { world, service, rowOf, token, askAndApprove } = setup();
    await askAndApprove();
    const link = token();
    await service.guardianDecide(link, 'cancel');
    expect(rowOf('child')).toBeUndefined();
    expect(eventsOf(world)).toEqual(['requested', 'declined']);
    expect(world.events[1]).toMatchObject({ subjectId: 't1:child', tokenHash: hashLinkToken(link) });
  });

  it('the organiser declining or removing a request the guardian has not answered is a cancelled', async () => {
    const a = setup();
    await a.askAndApprove();
    await a.service.declineRequest('organiser', 't1', 'child');
    expect(eventsOf(a.world)).toEqual(['requested', 'cancelled']);
    expect(a.world.events[1].tokenHash).toBeNull();

    const b = setup();
    await b.askAndApprove();
    await b.service.removeMember('child', 't1', 'child');
    expect(eventsOf(b.world)).toEqual(['requested', 'cancelled']);

    // A request that was only with the organiser (no guardian asked yet) records nothing.
    const c = setup();
    await c.service.requestToJoin('child', 't1');
    await c.service.declineRequest('organiser', 't1', 'child');
    expect(c.world.events).toEqual([]);
  });

  it('after the guardian says no, the organiser cannot ask again for 30 days, and sees a plain message', async () => {
    const { world, service, email, token, askAndApprove } = setup();
    await askAndApprove();
    await service.guardianDecide(token(), 'cancel');
    email.sendGuardianRosterRequestEmail.mockClear();
    world.now = new Date(world.now.getTime() + (NO_ASK_AGAIN_DAYS - 1) * DAY);
    await service.requestToJoin('child', 't1');
    const refused = await service.approveRequest('organiser', 't1', 'child').catch((e) => e);
    expect(refused).toBeInstanceOf(ConflictException);
    expect(refused.message).toBe(GUARDIAN_SAID_NO_RECENTLY_MESSAGE);
    expect(email.sendGuardianRosterRequestEmail).not.toHaveBeenCalled();
    // The request is still waiting with the organiser, untouched.
    expect(world.members.find((m) => m.userId === 'child')).toMatchObject({ status: 'requested' });

    world.now = new Date(world.now.getTime() + 2 * DAY);
    await expect(service.approveRequest('organiser', 't1', 'child')).resolves.toEqual({ status: 'awaiting_confirmation' });
    expect(email.sendGuardianRosterRequestEmail).toHaveBeenCalledTimes(1);
  });

  it('one guardian address gets at most 5 new requests a day across teams, then the organiser is told to try tomorrow', async () => {
    const { world, requestRedis, service, email } = setup();
    for (let i = 0; i < GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY; i++) await requestRedis.budget().reserveNew('child.guardian@example.test');
    await service.requestToJoin('child', 't1');
    const refused = await service.approveRequest('organiser', 't1', 'child').catch((e) => e);
    expect(refused.getStatus()).toBe(429);
    expect(refused.message).toBe(GUARDIAN_ASKED_TOO_OFTEN_MESSAGE);
    expect(email.sendGuardianRosterRequestEmail).not.toHaveBeenCalled();
    expect(world.events).toEqual([]);
    expect(world.members.find((m) => m.userId === 'child')).toMatchObject({ status: 'requested' });
  });

  it('the resend is limited per membership, on top of the IP limit, and a refused resend sends and records nothing', async () => {
    const { world, service, email, askAndApprove } = setup();
    await askAndApprove();
    for (let i = 0; i < GUARDIAN_RESENDS_PER_REGISTRATION_PER_DAY; i++) await service.resendGuardianLink('child', 't1');
    const refused = await service.resendGuardianLink('child', 't1').catch((e) => e);
    expect(refused.getStatus()).toBe(429);
    expect(refused.message).toBe(GUARDIAN_ASKED_TOO_OFTEN_MESSAGE);
    expect(email.sendGuardianRosterRequestEmail).toHaveBeenCalledTimes(1 + GUARDIAN_RESENDS_PER_REGISTRATION_PER_DAY);
    expect(eventsOf(world)).toEqual(['requested', 'requested', 'requested', 'requested']);
  });

  it('the resend also counts against the shared per-address limit', async () => {
    const { requestRedis, service, askAndApprove } = setup();
    await askAndApprove();
    for (let i = 0; i < GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY - 1; i++) await requestRedis.budget().reserveNew('child.guardian@example.test');
    const refused = await service.resendGuardianLink('child', 't1').catch((e) => e);
    expect(refused.getStatus()).toBe(429);
  });
});
