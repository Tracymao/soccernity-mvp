import { TournamentWorld } from '../tournaments/test-support/in-memory-tournament-db';
import { buildLeague, confirm, matchesOf } from '../tournaments/test-support/fixtures-world';
import { TournamentMatchesService } from '../tournaments/tournament-matches.service';
import { TournamentStandingsService } from '../tournaments/tournament-standings.service';
import { TournamentTeamSheetService } from '../tournaments/tournament-team-sheet.service';
import { TournamentPlayerClearanceService } from '../tournaments/tournament-player-clearance.service';
import { AdminTournamentFixturesService } from './admin-tournament-fixtures.service';
import { AdminTournamentMatchContactService } from './admin-tournament-match-contact.service';
import { AdminTournamentMatchesService } from './admin-tournament-matches.service';

// TRN-4F1 (Decision Log #808). Once a tournament is finished every match write refuses with ONE plain 409 ("This tournament is
// finished.", code tournament_matches_closed with tournamentStatus finished) for every role, except the existing match reopen by an admin or a superadmin, which stays
// allowed and audited so a mistake can be put right. Reads are unchanged. A finished tournament holds no emergency contact, so the
// reveal answers "none held". Through the real services, against the in-memory database.

const FINISHED = { status: 409, body: { code: 'tournament_matches_closed', message: 'This tournament is finished.', tournamentStatus: 'finished' } };

async function build() {
  const world = new TournamentWorld();
  world.addAdmin('admin-1');
  world.addUser('org');
  const prisma = world.prisma();
  const standings = new TournamentStandingsService(prisma);
  const fixtures = new AdminTournamentFixturesService(prisma, standings);
  const clearance = new TournamentPlayerClearanceService(prisma, world.dobEncryption() as never);
  const sheets = new TournamentTeamSheetService(prisma, clearance);
  const matches = new AdminTournamentMatchesService(prisma, clearance, sheets, world.clock as never);
  const manager = new TournamentMatchesService(prisma, sheets, world.clock as never);
  const contact = new AdminTournamentMatchContactService(prisma, clearance);
  jest.spyOn(matches as any, 'detail').mockResolvedValue({});
  jest.spyOn(matches as any, 'notifyOrganisers').mockResolvedValue(undefined);
  const l = buildLeague(world, { areas: [['North', 4]], stage: { format: 'round_robin' } });
  // The first team is run by `org`, so the manager's own routes can be called.
  world.teams.find((t) => t.id === `${l.tournamentId}-North-1`)!.createdById = 'org';
  await fixtures.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
  const rows = () => matchesOf(world, l.stageId, l.areaIds[0]) as any[];
  for (const m of rows()) m.publishedAt = new Date('2026-12-05T13:00:00Z');
  const managers = (m: any) => m.homeEntryId === l.entries[0][0] || m.awayEntryId === l.entries[0][0];
  // `mine` and `second` are two matches of the manager's own team (a sheet and a dispute are theirs to make); the rest are other matches.
  const [mine, second] = rows().filter(managers);
  const [played, entered, open, ...rest] = rows().filter((m) => m !== mine && m !== second);
  confirm(world, played.id, 2, 0);
  Object.assign(entered, { status: 'result_entered', resultType: 'played', homeScore: 1, awayScore: 1, resultEnteredAt: new Date('2026-12-05T12:00:00Z') });
  const cancelled = rest[0];
  Object.assign(cancelled, { status: 'cancelled' });
  world.logs.length = 0; // the audit rows of setting the world up are not under test
  const finish = () => {
    world.tournaments.find((t) => t.id === l.tournamentId)!.status = 'finished';
  };
  const managerEntry = l.entries[0][0];
  return { world, prisma, fixtures, matches, manager, contact, l, rows, finish, played, entered, open, cancelled, mine, second, managerEntry };
}
type B = Awaited<ReturnType<typeof build>>;

const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return { status: e.getStatus?.(), body: e.getResponse?.() };
  }
  return null;
};
const ROLES = ['tournament_coordinator', 'admin', 'superadmin'];

/** Every match write on the admin routes, each as a function of the caller's role. */
function adminWrites(b: B): Array<[string, (role: string) => Promise<unknown>]> {
  const t = b.l.tournamentId;
  const m = b.open.id;
  return [
    ['create a match', () => b.matches.create('admin-1', t, { stageId: b.l.stageId } as never)],
    ['edit a match', () => b.matches.update('admin-1', t, m, { venueName: 'Pitch' } as never)],
    ['postpone', (role) => b.matches.postpone('admin-1', role, t, m)],
    ['cancel', (role) => b.matches.cancel('admin-1', role, t, m, {} as never)],
    ['reschedule', (role) => b.matches.reschedule('admin-1', role, t, m, { scheduledAt: '2027-01-01T10:00:00Z' } as never)],
    ['enter a result', (role) => b.matches.enterResult('admin-1', role, t, m, { resultType: 'played', homeScore: 1, awayScore: 0 } as never)],
    ['correct a result', (role) => b.matches.enterResult('admin-1', role, t, b.entered.id, { resultType: 'played', homeScore: 2, awayScore: 2 } as never)],
    ['confirm', (role) => b.matches.confirm('admin-1', role, t, b.entered.id)],
    ['resolve a dispute', (role) => b.matches.resolveDispute('admin-1', role, t, m, { note: 'ok' } as never)],
    ['publish one match', () => b.matches.publish('admin-1', t, m)],
    ['unpublish one match', () => b.matches.unpublish('admin-1', t, m)],
    ['publish a stage', () => b.matches.publishStage('admin-1', t, { stageId: b.l.stageId } as never)],
    ['set a team sheet (staff)', () => b.matches.setTeamSheet('admin-1', t, b.mine.id, b.managerEntry, { players: [] } as never)],
    ['generate fixtures', () => b.fixtures.generate('admin-1', t, b.l.stageId, { areaId: b.l.areaIds[0], replace: true } as never)],
    ['preview generated fixtures', () => b.fixtures.generate('admin-1', t, b.l.stageId, { areaId: b.l.areaIds[0], preview: true } as never)],
    ['generate every area', () => b.fixtures.generateAll('admin-1', t, b.l.stageId, {} as never)],
    ['schedule', () => b.fixtures.schedule('admin-1', t, { stageId: b.l.stageId, areaId: b.l.areaIds[0], firstKickoff: '2027-01-01T10:00:00Z' } as never)],
    ['apply progression', () => b.fixtures.progression('admin-1', t, b.l.stageId, { areaId: b.l.areaIds[0] } as never)],
    ['set the standings order', () => b.fixtures.setStandingsOrder('admin-1', t, b.l.stageId, { areaId: b.l.areaIds[0], entryIds: [b.l.entries[0][0], b.l.entries[0][1]] } as never)],
  ];
}

describe('a finished tournament refuses every match write with one plain 409', () => {
  it.each(ROLES)('for a %s: all the admin write routes', async (role) => {
    const b = await build();
    b.finish();
    const before = structuredClone({ m: b.world.tournamentMatches, l: b.world.logs, s: b.world.stages });
    for (const [label, call] of adminWrites(b)) {
      expect({ label, out: await refusal(call(role)) }).toMatchObject({ label, out: FINISHED });
    }
    // Nothing was written by any of them.
    expect({ m: b.world.tournamentMatches, l: b.world.logs, s: b.world.stages }).toEqual(before);
  });

  it('the manager’s own routes too: a team sheet and a dispute', async () => {
    const b = await build();
    b.world.tournaments.find((t) => t.id === b.l.tournamentId)!.disputeWindowHours = 48;
    const team = `${b.l.tournamentId}-North-1`;
    // The manager's team has a published scheduled match (a sheet could be named) and a published result inside the window (a dispute
    // would be allowed), so on a running tournament both calls get past the status check.
    const second = b.second;
    Object.assign(second, { status: 'result_entered', resultType: 'played', homeScore: 0, awayScore: 0, resultEnteredAt: b.world.now, disputedAt: null });
    await expect(b.manager.dispute('org', team, b.managerEntry, second.id, { note: 'wrong score' } as never)).resolves.toEqual({ status: 'disputed' });
    Object.assign(second, { status: 'result_entered', disputedAt: null }); // back to the state before, for the finished run
    await expect(b.manager.setSheet('org', team, b.managerEntry, b.mine.id, { players: [] } as never)).resolves.toMatchObject({ players: [] });
    b.finish();
    expect(await refusal(b.manager.setSheet('org', team, b.managerEntry, b.mine.id, { players: [] } as never))).toMatchObject(FINISHED);
    expect(await refusal(b.manager.dispute('org', team, b.managerEntry, second.id, { note: 'wrong score' } as never))).toMatchObject(FINISHED);
    expect(b.world.tournamentMatches.find((m) => m.id === second.id)!.status).toBe('result_entered');
  });

  it('the same calls on a running tournament do not answer with the finished refusal (the refusal is the status, not the call)', async () => {
    const b = await build();
    for (const [label, call] of adminWrites(b)) {
      const out = await refusal(call('superadmin'));
      expect({ label, message: out?.body?.message }).not.toEqual({ label, message: 'This tournament is finished.' });
    }
  });

  it('a draft or cancelled tournament keeps its own plain refusal (not the finished words)', async () => {
    for (const status of ['draft', 'cancelled']) {
      const b = await build();
      b.world.tournaments.find((t) => t.id === b.l.tournamentId)!.status = status;
      const out = await refusal(b.matches.publish('admin-1', b.l.tournamentId, b.open.id));
      expect(out).toMatchObject({ status: 409, body: { code: 'tournament_matches_closed', tournamentStatus: status } });
      expect(out?.body?.message).not.toBe('This tournament is finished.');
    }
  });
});

describe('the match reopen is the one write that still works on a finished tournament', () => {
  it.each(['admin', 'superadmin'])('%s reopens a confirmed match: it goes back to result entered, audited', async (role) => {
    const b = await build();
    b.finish();
    await b.matches.reopen('admin-2', role, b.l.tournamentId, b.played.id);
    expect(b.world.tournamentMatches.find((m) => m.id === b.played.id)).toMatchObject({ status: 'result_entered', confirmedAt: null, confirmedByAdminId: null });
    expect(b.world.logs).toEqual([expect.objectContaining({ action: 'tournament.match_reopened', targetId: b.played.id, adminId: 'admin-2', notes: 'from=confirmed to=result_entered' })]);
    // The tournament itself is still finished: a reopen does not reopen the tournament.
    expect(b.world.tournaments.find((t) => t.id === b.l.tournamentId)!.status).toBe('finished');
  });

  it.each(['admin', 'superadmin'])('%s reopens a cancelled match: it goes back to scheduled, audited', async (role) => {
    const b = await build();
    b.finish();
    await b.matches.reopen('admin-2', role, b.l.tournamentId, b.cancelled.id);
    expect(b.world.tournamentMatches.find((m) => m.id === b.cancelled.id)!.status).toBe('scheduled');
    expect(b.world.logs.map((l) => l.action)).toEqual(['tournament.match_reopened']);
  });

  it('a coordinator is still refused a reopen (403), finished or not', async () => {
    const b = await build();
    b.finish();
    expect(await refusal(b.matches.reopen('admin-2', 'tournament_coordinator', b.l.tournamentId, b.played.id))).toMatchObject({ status: 403 });
    expect(b.world.logs).toEqual([]);
  });

  it('a cancelled tournament still refuses a reopen (the exception is for finished only)', async () => {
    const b = await build();
    b.world.tournaments.find((t) => t.id === b.l.tournamentId)!.status = 'cancelled';
    expect(await refusal(b.matches.reopen('admin-2', 'superadmin', b.l.tournamentId, b.played.id))).toMatchObject({ status: 409, body: { code: 'tournament_matches_closed' } });
  });

  it('after a reopen, no other write works yet: the reopened match cannot be confirmed or corrected on a finished tournament (open question for the founder)', async () => {
    const b = await build();
    b.finish();
    await b.matches.reopen('admin-2', 'superadmin', b.l.tournamentId, b.played.id);
    expect(await refusal(b.matches.confirm('admin-2', 'superadmin', b.l.tournamentId, b.played.id))).toMatchObject(FINISHED);
    expect(await refusal(b.matches.enterResult('admin-2', 'superadmin', b.l.tournamentId, b.played.id, { resultType: 'played', homeScore: 3, awayScore: 0 } as never))).toMatchObject(FINISHED);
  });
});

describe('reads on a finished tournament are unchanged', () => {
  it('the staff match list and the standings read as they did while it was running', async () => {
    const b = await build();
    const running: any = await b.matches.list(b.l.tournamentId, {} as never);
    const table: any = await b.fixtures.standingsFor(b.l.tournamentId, b.l.stageId, { areaId: b.l.areaIds[0] } as never);
    b.finish();
    const finished: any = await b.matches.list(b.l.tournamentId, {} as never);
    expect(finished).toEqual(running);
    expect(await b.fixtures.standingsFor(b.l.tournamentId, b.l.stageId, { areaId: b.l.areaIds[0] } as never)).toEqual(table);
  });
});

describe('the emergency-contact reveal on a finished tournament', () => {
  it('answers the plain "none held" for a player on the sheet, logs the refused attempt and reads no contact field', async () => {
    const b = await build();
    b.world.matchPlayers.push({ id: 'mp-1', matchId: b.played.id, tournamentPlayerId: 'p-1', entryId: b.managerEntry });
    b.finish();
    b.prisma.tournamentPlayer.findUnique.mockClear();
    const out = await refusal(b.contact.reveal('admin-1', b.l.tournamentId, b.played.id, 'p-1', 'a player is hurt'));
    expect(out).toMatchObject({ status: 404, body: { code: 'tournament_match_contact_not_held', message: 'No emergency contact is held for this player.' } });
    expect(b.world.logs).toEqual([
      expect.objectContaining({ action: 'tournament.match_contact_refused', targetId: b.played.id, notes: 'player=p-1 refused=tournament_match_contact_not_held reason=a player is hurt' }),
    ]);
    expect(b.prisma.tournamentPlayer.findUnique).not.toHaveBeenCalled();
  });

  it('an unknown match is still the plain match 404', async () => {
    const b = await build();
    b.finish();
    expect(await refusal(b.contact.reveal('admin-1', b.l.tournamentId, 'nope', 'p-1', 'a player is hurt'))).toMatchObject({ status: 404, body: { code: 'tournament_match_not_found' } });
  });

  it('while the tournament is running it is as before: the one logged exception', async () => {
    const b = await build();
    b.world.tournaments.find((t) => t.id === b.l.tournamentId)!.status = 'draft';
    expect(await refusal(b.contact.reveal('admin-1', b.l.tournamentId, b.played.id, 'p-1', 'a player is hurt'))).toMatchObject({ status: 409, body: { code: 'tournament_matches_closed' } });
  });
});
