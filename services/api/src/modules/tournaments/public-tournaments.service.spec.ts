import { PublicTournamentsService } from './public-tournaments.service';
import { TournamentPlayerClearanceService } from './tournament-player-clearance.service';
import { PUBLIC_AREA_TEAMS_MAX, PUBLIC_TOURNAMENTS_MAX } from './tournament.constants';
import { INVALID_CURSOR_MESSAGE } from './tournament.cursor';
import { TournamentWorld } from './test-support/in-memory-tournament-db';

// TRN-2A. What a signed-out visitor may read, against an in-memory database. Allow-rules: anything unclear is out.
// Two differently shaped tournaments, so no assertion depends on a count or a place.

const SMALL = ['Zone 1', 'Zone 2', 'Zone 3'];
const LARGE = Array.from({ length: 20 }, (_, i) => `Ward ${i + 1}`);
const notFound = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return { status: e.getStatus(), message: e.message };
  }
  throw new Error('expected a refusal');
};

function setup() {
  const world = new TournamentWorld();
  const prisma = world.prisma();
  const service = new PublicTournamentsService(prisma, new TournamentPlayerClearanceService(prisma, world.dobEncryption() as never));
  return { world, service };
}
function team(world: TournamentWorld, n: string, organiser: Record<string, unknown> = {}) {
  world.addUser(`org-${n}`, { email: `${n}@private.example`, displayName: 'Real Name Here', username: `secret-handle-${n}`, ...organiser });
  return world.addTeam(`team-${n}`, `org-${n}`, { name: `Team ${n}`, city: `City ${n}` });
}

describe('PublicTournamentsService.list', () => {
  it('lists only open, running and finished tournaments, never a draft or a cancelled one', async () => {
    const { world, service } = setup();
    for (const s of ['draft', 'open', 'running', 'finished', 'cancelled']) world.seed(s, s, SMALL, 1);
    const { items } = await service.list({});
    expect(items.map((t) => t.id).sort()).toEqual(['finished', 'open', 'running']);
  });

  it('shows name, country, region, area label, status, start date, age rule and each stage’s name and status, and nothing else', async () => {
    const { world, service } = setup();
    world.seed('small', 'open', SMALL, 1, { country: 'GB', regionName: 'Some Region', areaLabel: 'Council', maxAgeYears: 14 });
    world.seed('large', 'running', LARGE, 2, { country: 'KE', startDate: new Date('2027-05-03T00:00:00Z') });
    world.stages.find((s) => s.tournamentId === 'large')!.status = 'running';
    const { items } = await service.list({});
    const large = items.find((t) => t.id === 'large')!;
    expect(large).toEqual({
      id: 'large',
      name: 'large',
      country: 'KE',
      regionName: null,
      areaLabel: 'Area',
      maxAgeYears: 16,
      status: 'running',
      startDate: '2027-05-03',
      registrationOpen: false,
      stages: [{ name: 'Stage 1', status: 'running' }, { name: 'Stage 2', status: 'pending' }],
    });
    expect(items.find((t) => t.id === 'small')).toMatchObject({ regionName: 'Some Region', areaLabel: 'Council', maxAgeYears: 14, registrationOpen: true });
  });

  it('filters by country and by status; a draft or cancelled status is never answered', async () => {
    const { world, service } = setup();
    world.seed('a', 'open', SMALL, 1, { country: 'GB' });
    world.seed('b', 'finished', LARGE, 2, { country: 'KE' });
    world.seed('c', 'draft', SMALL, 1, { country: 'KE' });
    expect((await service.list({ country: 'KE' })).items.map((t) => t.id)).toEqual(['b']);
    expect((await service.list({ status: 'open' })).items.map((t) => t.id)).toEqual(['a']);
    expect((await service.list({ status: 'draft' as never })).items).toEqual([]);
  });

  it('says registration is open only while open and not closed', async () => {
    const { world, service } = setup();
    world.seed('open', 'open', SMALL, 1);
    world.seed('closed', 'open', SMALL, 1, { registrationClosedAt: new Date() });
    const byId = Object.fromEntries((await service.list({})).items.map((t) => [t.id, t.registrationOpen]));
    expect(byId).toEqual({ open: true, closed: false });
  });
});

describe('PublicTournamentsService.detail and areaTeams', () => {
  it('counts only approved teams whose organiser is active, per area, in the order the admin set', async () => {
    const { world, service } = setup();
    const areas = world.seed('t1', 'open', LARGE, 2);
    world.addEntry('t1', team(world, 'a'), areas[0], 'approved');
    world.addEntry('t1', team(world, 'b'), areas[0], 'approved');
    world.addEntry('t1', team(world, 'c'), areas[0], 'submitted');
    world.addEntry('t1', team(world, 'd'), areas[0], 'rejected');
    world.addEntry('t1', team(world, 'e'), areas[0], 'withdrawn');
    world.addEntry('t1', team(world, 'f', { accountStatus: 'suspended' }), areas[0], 'approved');
    world.addTeam('team-orphan', null);
    world.addEntry('t1', 'team-orphan', areas[0], 'approved');
    world.addEntry('t1', team(world, 'g'), areas[5], 'approved');
    const t = await service.detail('t1');
    expect(t.areas).toHaveLength(20);
    expect(t.areas.map((a) => a.approvedTeamCount).slice(0, 6)).toEqual([2, 0, 0, 0, 0, 1]);
    expect(t.areas[0]).toEqual({ id: areas[0], name: 'Ward 1', approvedTeamCount: 2 });
  });

  it('TRN-4L1: the detail read says the day a tournament was really started, in its own timezone; the list read does not', async () => {
    const { world, service } = setup();
    world.seed('r', 'running', SMALL, 1, { startDate: new Date('2026-12-20T00:00:00Z'), timezone: 'Pacific/Auckland' });
    world.seed('f', 'finished', SMALL, 1, { timezone: 'Europe/London' });
    world.seed('o', 'open', SMALL, 1);
    world.seed('legacy', 'running', SMALL, 1);
    // 22:30 UTC on 8 December is already 9 December in Auckland, still 8 December in London.
    const row = (targetId: string, createdAt: string) => ({ id: `log-${targetId}`, adminId: 'a', action: 'tournament.started', targetType: 'tournament', targetId, notes: null, createdAt: new Date(createdAt) });
    world.logs.push(row('r', '2026-12-08T22:30:00Z'), row('f', '2026-12-08T22:30:00Z'), row('o', '2026-12-08T22:30:00Z'));
    expect((await service.detail('r')).startedOn).toBe('2026-12-09');
    expect((await service.detail('f')).startedOn).toBe('2026-12-08');
    expect((await service.detail('o')).startedOn).toBeNull();
    expect((await service.detail('legacy')).startedOn).toBeNull();
    const { items } = await service.list({});
    expect(Object.keys(items[0])).not.toContain('startedOn');
    expect(JSON.stringify(await service.detail('r'))).not.toContain('Pacific/Auckland');
  });

  it('an emergency-contact reveal row for a match of the tournament never reaches a public read', async () => {
    const { world, service } = setup();
    world.seed('r', 'running', SMALL, 1, { timezone: 'Europe/London' });
    world.logs.push({
      id: 'log-reveal',
      adminId: 'a',
      action: 'tournament.match_contact_revealed',
      targetType: 'tournament_match',
      targetId: 'r',
      notes: 'player=p1 reason=injury',
      createdAt: new Date('2026-12-08T10:00:00Z'),
    });
    const detail = await service.detail('r');
    expect(detail.startedOn).toBeNull(); // only the "started" row is ever read
    expect(JSON.stringify(detail)).not.toMatch(/reveal|injury|player=p1/);
  });

  it('lists an area’s approved teams by name and city only', async () => {
    const { world, service } = setup();
    const [a, b] = world.seed('t1', 'running', SMALL, 1);
    world.addEntry('t1', team(world, 'b'), a, 'approved');
    world.addEntry('t1', team(world, 'a'), a, 'approved');
    world.addEntry('t1', team(world, 'c'), a, 'submitted');
    world.addEntry('t1', team(world, 'x'), b, 'approved');
    world.addEntry('t1', team(world, 'z', { accountStatus: 'deleted' }), a, 'approved');
    const result = await service.areaTeams('t1', a);
    expect(result).toEqual({
      areaName: 'Zone 1',
      teams: [
        { teamId: 'team-a', name: 'Team a', city: 'City a', playersShown: false },
        { teamId: 'team-b', name: 'Team b', city: 'City b', playersShown: false },
      ],
      nextCursor: null,
    });
  });

  it('returns nothing about any person: no organiser, username, email, name, age or user id, in any public answer', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL, 1);
    world.addEntry('t1', team(world, 'a'), a, 'approved');
    const everything = JSON.stringify([await service.list({}), await service.detail('t1'), await service.areaTeams('t1', a)]);
    expect(everything).not.toMatch(/secret-handle|private\.example|Real Name|org-a|isMinor|email|username|displayName|createdBy|submittedBy|admin-1|decision|note|creator|organi[sz]er/i);
  });

  it('asks the database for the team’s id, name and city only', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL, 1);
    world.addEntry('t1', team(world, 'a'), a, 'approved');
    await service.areaTeams('t1', a);
    const args = (service as any).prisma.tournamentEntry.findMany.mock.calls[0][0];
    // No entry id is read at all (a cursor is built from the team's own id); the team is its id, name and city only.
    expect(args.select).toEqual({ team: { select: { id: true, name: true, city: true } } });
  });

  it.each(['draft', 'cancelled', 'missing'])('answers a %s tournament exactly like one that does not exist', async (status) => {
    const { world, service } = setup();
    const [a] = world.seed('hidden', status === 'missing' ? 'draft' : status, SMALL, 1);
    const id = status === 'missing' ? 'never-created' : 'hidden';
    const unknown = await notFound(service.detail('also-never-created'));
    expect(await notFound(service.detail(id))).toEqual(unknown);
    expect(await notFound(service.areaTeams(id, a))).toEqual(unknown);
  });

  it('404s for an area of a different tournament', async () => {
    const { world, service } = setup();
    world.seed('a', 'open', SMALL, 1);
    const [other] = world.seed('b', 'open', LARGE, 2);
    expect((await notFound(service.areaTeams('a', other))).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// TRN-2D1: paging. Two differently shaped data sets: a handful of rows (every page edge is a few rows away) and many
// (more than the server cap, so the default page is itself cut short). Expectations come from the data, not from a
// number written into the spec.
// ---------------------------------------------------------------------------------------------------------------

const MANY = 120;
const STATUSES = ['open', 'running', 'finished', 'draft', 'cancelled'];

async function walkTournaments(service: PublicTournamentsService, query: Record<string, unknown>) {
  const pages: Awaited<ReturnType<PublicTournamentsService['list']>>[] = [];
  let cursor: string | undefined;
  do {
    const page = await service.list({ ...query, cursor } as never);
    pages.push(page);
    cursor = page.nextCursor ?? undefined;
    if (pages.length > 500) throw new Error('paging did not finish');
  } while (cursor);
  return pages;
}

describe('PublicTournamentsService.list paging', () => {
  it('pages a short list: first page has a cursor, the last page has none, nothing is repeated or skipped', async () => {
    const { world, service } = setup();
    for (const id of ['a', 'b', 'c']) world.seed(id, 'open', SMALL, 1);
    const first = await service.list({ limit: 2 });
    expect(first.items.map((t) => t.id)).toEqual(['c', 'b']);
    expect(first.nextCursor).toEqual(expect.any(String));
    const last = await service.list({ limit: 2, cursor: first.nextCursor! });
    expect(last.items.map((t) => t.id)).toEqual(['a']);
    expect(last.nextCursor).toBeNull();
  });

  it('gives no cursor when the page ends exactly where the list does', async () => {
    const { world, service } = setup();
    for (const id of ['a', 'b', 'c']) world.seed(id, 'open', SMALL, 1);
    const all = await service.list({ limit: 3 });
    expect(all.items).toHaveLength(3);
    expect(all.nextCursor).toBeNull();
  });

  it('pages a long list: the middle page is exactly its slice, every page is newest first, the walk covers each public tournament once', async () => {
    const { world, service } = setup();
    for (let i = 0; i < MANY; i++) world.seed(`t${String(i).padStart(3, '0')}`, STATUSES[i % STATUSES.length], i % 2 ? SMALL : LARGE, 1);
    const publicIds = world.tournaments
      .filter((t) => ['open', 'running', 'finished'].includes(t.status))
      .sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime())
      .map((t) => t.id);

    const pages = await walkTournaments(service, { limit: 7 });
    expect(pages.slice(0, -1).every((p) => p.items.length === 7 && p.nextCursor !== null)).toBe(true);
    expect(pages[pages.length - 1].nextCursor).toBeNull();
    expect(pages.flatMap((p) => p.items.map((t) => t.id))).toEqual(publicIds);
    // a middle page, asked for directly with the cursor of the page before it
    const middle = await service.list({ limit: 7, cursor: pages[1].nextCursor! });
    expect(middle.items.map((t) => t.id)).toEqual(publicIds.slice(14, 21));
  });

  it('without a limit the page is as long as the server cap, and the cap leaves the rest reachable', async () => {
    const { world, service } = setup();
    for (let i = 0; i < MANY; i++) world.seed(`t${i}`, 'open', SMALL, 1);
    const first = await service.list({});
    expect(first.items).toHaveLength(Math.min(MANY, PUBLIC_TOURNAMENTS_MAX));
    if (MANY > PUBLIC_TOURNAMENTS_MAX) {
      expect(first.nextCursor).not.toBeNull();
      const rest = await service.list({ cursor: first.nextCursor! });
      expect(first.items.length + rest.items.length).toBe(MANY);
      expect(rest.nextCursor).toBeNull();
    }
  });

  it('a short list with no limit is one page with no cursor', async () => {
    const { world, service } = setup();
    world.seed('a', 'open', SMALL, 1);
    world.seed('b', 'finished', SMALL, 1);
    expect(await service.list({})).toEqual({ items: expect.any(Array), nextCursor: null });
  });

  it('clamps a limit above the cap instead of refusing it', async () => {
    const { world, service } = setup();
    for (let i = 0; i < MANY; i++) world.seed(`t${i}`, 'open', SMALL, 1);
    const page = await service.list({ limit: PUBLIC_TOURNAMENTS_MAX * 1000 });
    expect(page.items).toHaveLength(Math.min(MANY, PUBLIC_TOURNAMENTS_MAX));
    const args = (service as any).prisma.tournament.findMany.mock.calls[0][0];
    expect(args.take).toBe(PUBLIC_TOURNAMENTS_MAX + 1);
  });

  it('orders tournaments created at the same moment by id, and pages across the tie', async () => {
    const { world, service } = setup();
    const same = new Date('2026-12-01T00:00:00Z');
    for (const id of ['a', 'b', 'c', 'd']) world.seed(id, 'open', SMALL, 1, { createdAt: same });
    const pages = await walkTournaments(service, { limit: 1 });
    expect(pages.flatMap((p) => p.items.map((t) => t.id))).toEqual(['d', 'c', 'b', 'a']);
  });

  it('keeps the country and status filters on every page, and never lets a draft or a cancelled tournament into any of them', async () => {
    const { world, service } = setup();
    for (let i = 0; i < MANY; i++) {
      world.seed(`t${i}`, STATUSES[i % STATUSES.length], i % 3 ? SMALL : LARGE, 1, { country: i % 2 ? 'KE' : 'GB' });
    }
    const wanted = (pred: (t: any) => boolean) =>
      world.tournaments.filter(pred).sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime()).map((t) => t.id);

    const byCountry = await walkTournaments(service, { limit: 5, country: 'KE' });
    expect(byCountry.flatMap((p) => p.items.map((t) => t.id))).toEqual(
      wanted((t) => t.country === 'KE' && ['open', 'running', 'finished'].includes(t.status)),
    );
    const byStatus = await walkTournaments(service, { limit: 5, status: 'running' });
    expect(byStatus.flatMap((p) => p.items.map((t) => t.id))).toEqual(wanted((t) => t.status === 'running'));
    const both = await walkTournaments(service, { limit: 4, status: 'finished', country: 'GB' });
    expect(both.flatMap((p) => p.items.map((t) => t.id))).toEqual(wanted((t) => t.status === 'finished' && t.country === 'GB'));
    const unfiltered = await walkTournaments(service, { limit: 9 });
    const statuses = new Set(unfiltered.flatMap((p) => p.items.map((t) => t.status)));
    expect([...statuses].sort()).toEqual(['finished', 'open', 'running']);
  });

  it('a draft or cancelled status still answers an empty last page, with the new field', async () => {
    const { world, service } = setup();
    world.seed('a', 'open', SMALL, 1);
    expect(await service.list({ status: 'cancelled' as never, limit: 3 })).toEqual({ items: [], nextCursor: null });
  });

  it('a cursor taken under one filter and used under another only moves the start point', async () => {
    const { world, service } = setup();
    for (let i = 0; i < 30; i++) world.seed(`t${i}`, STATUSES[i % STATUSES.length], SMALL, 1, { country: i % 2 ? 'KE' : 'GB' });
    const ke = await service.list({ limit: 3, country: 'KE' });
    const position = world.tournaments.find((t) => t.id === ke.items[ke.items.length - 1].id)!;
    const gb = await service.list({ limit: 100, country: 'GB', cursor: ke.nextCursor! });
    expect(gb.items.length).toBeGreaterThan(0);
    for (const t of gb.items) {
      const row = world.tournaments.find((r) => r.id === t.id)!;
      expect(row.country).toBe('GB');
      expect(['open', 'running', 'finished']).toContain(row.status);
      expect(row.createdAt.getTime()).toBeLessThan(position.createdAt.getTime());
    }
  });

  it.each([
    ['not base64 json', 'not-a-cursor!!'],
    ['json that is not an object', Buffer.from('"x"').toString('base64url')],
    ['an array', Buffer.from('[]').toString('base64url')],
    ['a missing id', Buffer.from(JSON.stringify({ createdAt: '2026-12-01T00:00:00Z' })).toString('base64url')],
    ['a date that is not a date', Buffer.from(JSON.stringify({ createdAt: 'nope', id: 'x' })).toString('base64url')],
    ['a cursor of the other list', Buffer.from(JSON.stringify({ name: 'x', id: 'y' })).toString('base64url')],
  ])('refuses %s with 400 and the plain cursor message', async (_label, cursor) => {
    const { world, service } = setup();
    world.seed('a', 'open', SMALL, 1);
    const e = await notFound(service.list({ cursor }));
    expect(e).toEqual({ status: 400, message: INVALID_CURSOR_MESSAGE });
  });

  it('adds nothing but nextCursor: the old fields are the same and the paging position is not shown', async () => {
    const { world, service } = setup();
    world.seed('a', 'open', SMALL, 1);
    const page = await service.list({});
    expect(Object.keys(page).sort()).toEqual(['items', 'nextCursor']);
    expect(Object.keys(page.items[0]).sort()).toEqual(
      ['areaLabel', 'country', 'id', 'maxAgeYears', 'name', 'regionName', 'registrationOpen', 'stages', 'startDate', 'status'],
    );
  });
});

function manyTeams(world: TournamentWorld, area: string, names: string[], status = 'approved') {
  names.forEach((name, i) => {
    world.addUser(`o${i}-${name}`);
    world.addTeam(`tm${i}-${name}`, `o${i}-${name}`, { name, city: `City ${i}` });
    world.addEntry('t1', `tm${i}-${name}`, area, status);
  });
}

async function walkTeams(service: PublicTournamentsService, area: string, limit: number) {
  const pages: Awaited<ReturnType<PublicTournamentsService['areaTeams']>>[] = [];
  let cursor: string | undefined;
  do {
    const page = await service.areaTeams('t1', area, { limit, cursor });
    pages.push(page);
    cursor = page.nextCursor ?? undefined;
    if (pages.length > 500) throw new Error('paging did not finish');
  } while (cursor);
  return pages;
}

describe('PublicTournamentsService.areaTeams paging', () => {
  it('pages a short list by team name: first, last, and no cursor on the last', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL, 1);
    manyTeams(world, a, ['Cobras', 'Ajax', 'Bulls']);
    const first = await service.areaTeams('t1', a, { limit: 2 });
    expect(first.teams.map((t) => t.name)).toEqual(['Ajax', 'Bulls']);
    expect(first.areaName).toBe('Zone 1');
    expect(first.nextCursor).toEqual(expect.any(String));
    const last = await service.areaTeams('t1', a, { limit: 2, cursor: first.nextCursor! });
    expect(last.teams.map((t) => t.name)).toEqual(['Cobras']);
    expect(last.nextCursor).toBeNull();
  });

  it('pages a long list: the middle page is exactly its slice and the walk covers each shown team once, ties by team id', async () => {
    const { world, service } = setup();
    const [a, b] = world.seed('t1', 'running', SMALL, 1);
    // Few distinct names for many rows, so many teams share a name and the team id has to break the tie.
    const names = Array.from({ length: MANY }, (_, i) => `Club ${String.fromCharCode(65 + (i % 9))}`);
    manyTeams(world, a, names);
    manyTeams(world, b, ['Elsewhere']);
    world.addEntry('t1', team(world, 'sub'), a, 'submitted');
    world.addEntry('t1', team(world, 'gone', { accountStatus: 'suspended' }), a, 'approved');
    const expected = world.entries
      .filter((e) => e.areaId === a && e.status === 'approved' && world.users.find((u) => u.id === world.teams.find((t) => t.id === e.teamId)!.createdById)!.accountStatus === 'active')
      .sort((x, y) => {
        const nx = world.teams.find((t) => t.id === x.teamId)!.name;
        const ny = world.teams.find((t) => t.id === y.teamId)!.name;
        return nx < ny ? -1 : nx > ny ? 1 : x.teamId < y.teamId ? -1 : 1;
      })
      .map((e) => world.teams.find((t) => t.id === e.teamId)!.city);

    const pages = await walkTeams(service, a, 11);
    expect(pages.slice(0, -1).every((p) => p.teams.length === 11 && p.nextCursor !== null)).toBe(true);
    expect(pages[pages.length - 1].nextCursor).toBeNull();
    expect(pages.flatMap((p) => p.teams.map((t) => t.city))).toEqual(expected);
    const middle = await service.areaTeams('t1', a, { limit: 11, cursor: pages[2].nextCursor! });
    expect(middle.teams.map((t) => t.city)).toEqual(expected.slice(33, 44));
  });

  it('an area with no entries, or none shown, is an empty page with no cursor', async () => {
    const { world, service } = setup();
    const [a, b] = world.seed('t1', 'open', SMALL, 1);
    world.addEntry('t1', team(world, 'a'), b, 'submitted');
    expect(await service.areaTeams('t1', a, { limit: 5 })).toEqual({ areaName: 'Zone 1', teams: [], nextCursor: null });
    expect(await service.areaTeams('t1', b)).toEqual({ areaName: 'Zone 2', teams: [], nextCursor: null });
  });

  it('a tournament with no entries at all pages cleanly', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', LARGE, 2);
    expect(await service.areaTeams('t1', a, { limit: 1 })).toEqual({ areaName: 'Ward 1', teams: [], nextCursor: null });
  });

  it('without a limit the page is as long as the server cap; a limit above the cap is clamped, not refused', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL, 1);
    manyTeams(world, a, Array.from({ length: MANY }, (_, i) => `Team ${String(i).padStart(3, '0')}`));
    const dflt = await service.areaTeams('t1', a);
    expect(dflt.teams).toHaveLength(Math.min(MANY, PUBLIC_AREA_TEAMS_MAX));
    await service.areaTeams('t1', a, { limit: PUBLIC_AREA_TEAMS_MAX * 1000 });
    const calls = (service as any).prisma.tournamentEntry.findMany.mock.calls;
    expect(calls[0][0].take).toBe(PUBLIC_AREA_TEAMS_MAX + 1);
    expect(calls[1][0].take).toBe(PUBLIC_AREA_TEAMS_MAX + 1);
  });

  it('the cursor a page hands out holds the team name and the team id and no entry id', async () => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL, 1);
    manyTeams(world, a, ['Ajax', 'Bulls', 'Cobras']);
    const first = await service.areaTeams('t1', a, { limit: 1 });
    const entryIds = world.entries.map((e) => e.id);
    const decode = (c: string) => {
      const found: string[] = [];
      // The cursor is signed text around readable parts: look for any entry id in what a visitor can read of it.
      for (const part of [c, ...c.split('.')]) {
        try {
          found.push(Buffer.from(part, 'base64url').toString('utf8'));
        } catch {
          // not base64
        }
      }
      return found.join('\n') + c;
    };
    const readable = decode(first.nextCursor!);
    for (const id of entryIds) expect(readable).not.toContain(id);
    expect(readable).toContain('Ajax');
  });

  it('a cursor from another area only moves the start point and never shows a team that is not in this area', async () => {
    const { world, service } = setup();
    const [a, b] = world.seed('t1', 'open', SMALL, 1);
    manyTeams(world, a, ['Ajax', 'Bulls', 'Cobras', 'Dingos']);
    manyTeams(world, b, ['Bats', 'Crows', 'Eagles']);
    const first = await service.areaTeams('t1', a, { limit: 2 });
    const other = await service.areaTeams('t1', b, { cursor: first.nextCursor! });
    expect(other.teams.map((t) => t.name)).toEqual(['Crows', 'Eagles']);
  });

  it.each([
    ['not base64 json', '%%%'],
    ['a missing name', Buffer.from(JSON.stringify({ id: 'x' })).toString('base64url')],
    ['a cursor of the older shape that carried an entry id', Buffer.from(JSON.stringify({ name: 'Ajax', id: 'entry-1' })).toString('base64url')],
    ['a cursor whose team id is not text', Buffer.from(JSON.stringify({ name: 'Ajax', teamId: 7 })).toString('base64url')],
    ['a cursor of the tournament list', Buffer.from(JSON.stringify({ createdAt: '2026-12-01T00:00:00Z', id: 'x' })).toString('base64url')],
  ])('refuses %s with 400 and the plain cursor message', async (_label, cursor) => {
    const { world, service } = setup();
    const [a] = world.seed('t1', 'open', SMALL, 1);
    expect(await notFound(service.areaTeams('t1', a, { cursor }))).toEqual({ status: 400, message: INVALID_CURSOR_MESSAGE });
  });

  it('a hidden or unknown tournament or area still answers 404 whatever the cursor, and nothing about the entry ids is returned', async () => {
    const { world, service } = setup();
    const [a] = world.seed('hidden', 'draft', SMALL, 1);
    const unknown = await notFound(service.areaTeams('never', 'never', { cursor: 'bad' }));
    expect(unknown.status).toBe(404);
    expect(await notFound(service.areaTeams('hidden', a, { cursor: 'bad' }))).toEqual(unknown);
    const [b] = world.seed('t1', 'open', SMALL, 1);
    world.addEntry('t1', team(world, 'a'), b, 'approved');
    const page = await service.areaTeams('t1', b);
    expect(Object.keys(page).sort()).toEqual(['areaName', 'nextCursor', 'teams']);
    expect(Object.keys(page.teams[0]).sort()).toEqual(['city', 'name', 'playersShown', 'teamId']);
  });
});
