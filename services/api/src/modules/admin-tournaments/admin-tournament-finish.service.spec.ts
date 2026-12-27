import { playerWorld } from '../tournaments/test-support/player-world';
import { AdminTournamentMatchContactService } from './admin-tournament-match-contact.service';
import { AdminTournamentsService } from './admin-tournaments.service';

// TRN-4F1 (Decision Log #808, founder-decided 2026-12-07). "Finish tournament": running to finished, by an admin or a superadmin,
// and never by anything else. The service against an in-memory database (the same one the TRN-3D1 cancel spec uses), so what
// the specs check is who really ends up with what. Every name and number is invented; two differently shaped tournaments are used.

const RELEASED = {
  emergencyName: null,
  emergencyRelationship: null,
  emergencyPhone: null,
  guardianPhone: null,
  consentTokenHash: null,
  consentTokenExpiresAt: null,
  withdrawTokenHash: null,
  ageProofKey: null,
};
const FULL = {
  emergencyName: 'Pat Parent',
  emergencyRelationship: 'Parent',
  emergencyPhone: '+44 7000 000001',
  guardianPhone: '+44 7000 000002',
  consentTokenHash: 'c-hash',
  consentTokenExpiresAt: new Date('2027-01-01T00:00:00Z'),
  withdrawTokenHash: 'w-hash',
};

function setup(status = 'running') {
  const w = playerWorld();
  const admin = new AdminTournamentsService(w.prisma, w.world.clock, w.storage as never);
  const tournament = (id = 't17') => w.world.tournaments.find((t) => t.id === id)!;
  tournament('t17').status = status;
  tournament('t30').status = 'running';
  const stage17 = w.world.stages.filter((s) => s.tournamentId === 't17')[0];
  const match = (status: string, tournamentId = 't17', extra: Record<string, unknown> = {}) => {
    const id = `m-${w.world.tournamentMatches.length + 1}`;
    w.world.tournamentMatches.push({ id, tournamentId, stageId: stage17.id, areaId: null, status, publishedAt: null, ...extra });
    return id;
  };
  const matchStatuses = (tournamentId = 't17') => w.world.tournamentMatches.filter((m) => m.tournamentId === tournamentId).map((m) => [m.id, m.status]);
  const filled = (userId: string, entryId: string, tournamentId: string, extra: Record<string, unknown> = {}) =>
    w.world.addPlayer(tournamentId, entryId, userId, {
      consentBy: w.world.users.find((u) => u.id === userId)!.isMinor ? 'guardian' : 'self',
      consentStatus: 'given',
      consentGivenAt: new Date('2026-12-01T10:00:00Z'),
      consentGuardianKey: 'guardian-key',
      ageProofStatus: 'approved',
      ageProofKey: `tournament-age-proof/${userId}/${userId}.pdf`,
      ageProofDecidedAt: new Date('2026-12-02T10:00:00Z'),
      ageProofDecidedByAdminId: 'admin-1',
      ...FULL,
      ...extra,
    });
  const row = (id: string) => w.world.players.find((p) => p.id === id)!;
  const refusal = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e: any) {
      return { status: e.getStatus?.(), body: e.getResponse?.() };
    }
    throw new Error('expected a refusal');
  };
  const finishLogs = () => w.world.logs.filter((l) => l.action === 'tournament.finished');
  return { ...w, admin, tournament, stage17, match, matchStatuses, filled, row, refusal, finishLogs };
}
describe('finish: which statuses may be finished', () => {
  it('a running tournament is finished: status, who, when, one audit row, and the detail comes back finished', async () => {
    const s = setup();
    const detail: any = await s.admin.finish('admin-7', 't17', {});
    expect(detail).toMatchObject({ id: 't17', status: 'finished', finishedAt: s.world.now, finishedByAdminId: 'admin-7' });
    expect(s.tournament()).toMatchObject({ status: 'finished', finishedAt: s.world.now, finishedByAdminId: 'admin-7' });
    expect(s.finishLogs()).toEqual([expect.objectContaining({ adminId: 'admin-7', targetType: 'tournament', targetId: 't17' })]);
  });

  it.each(['draft', 'open', 'finished', 'cancelled'])('a %s tournament is a plain 409 and nothing changes', async (status) => {
    const s = setup(status);
    const before = structuredClone(s.world.tournaments);
    const out = await s.refusal(s.admin.finish('admin-1', 't17', { acknowledgeOpenMatches: true }));
    expect(out.status).toBe(409);
    expect(out.body).toMatchObject({ code: 'tournament_not_running', from: status });
    expect(s.world.tournaments).toEqual(before);
    expect(s.finishLogs()).toEqual([]);
  });

  it('an unknown tournament is a 404', async () => {
    const s = setup();
    expect((await s.refusal(s.admin.finish('admin-1', 'nope', {}))).status).toBe(404);
  });

  it('finishing twice: the second is the plain 409 (finished is not running), with one audit row only', async () => {
    const s = setup();
    await s.admin.finish('admin-1', 't17', {});
    expect((await s.refusal(s.admin.finish('admin-1', 't17', {}))).body).toMatchObject({ code: 'tournament_not_running', from: 'finished' });
    expect(s.finishLogs()).toHaveLength(1);
  });

  it('a body of nothing at all finishes a tournament that has no open matches (the service takes an empty body)', async () => {
    const s = setup();
    await expect(s.admin.finish('admin-1', 't17')).resolves.toMatchObject({ status: 'finished' });
  });

  it('is guarded on the status: if another request moved the tournament first, it is a 409 and nothing is released', async () => {
    const s = setup();
    const kid = s.filled('kid', s.e17, 't17');
    // The guarded write finds no running row (another finish got there first between the read and the write).
    s.prisma.tournament.updateMany.mockResolvedValueOnce({ count: 0 });
    const out = await s.refusal(s.admin.finish('admin-1', 't17', {}));
    expect(out).toMatchObject({ status: 409, body: { code: 'tournament_changed' } });
    expect(s.tournament().status).toBe('running');
    expect(s.row(kid)).toMatchObject(FULL);
    expect(s.finishLogs()).toEqual([]);
    expect(s.storage.delete).not.toHaveBeenCalled();
  });
});

describe('finish: disputed matches block, and say how many', () => {
  it('one disputed match refuses, even with the acknowledgement, and names the count', async () => {
    const s = setup();
    s.match('disputed');
    s.match('confirmed');
    const out = await s.refusal(s.admin.finish('admin-1', 't17', { acknowledgeOpenMatches: true }));
    expect(out.status).toBe(409);
    expect(out.body).toMatchObject({ code: 'tournament_disputed_matches', disputed: 1 });
    expect(out.body.message).toContain('1 match is disputed');
    expect(s.tournament().status).toBe('running');
  });

  it('several disputed matches: the message names the number', async () => {
    const s = setup();
    for (let i = 0; i < 3; i++) s.match('disputed');
    const out = await s.refusal(s.admin.finish('admin-1', 't17', { acknowledgeOpenMatches: true }));
    expect(out.body.message).toContain('3 matches are disputed');
    expect(out.body.disputed).toBe(3);
  });

  it('a refused finish releases nobody, deletes no file, closes no stage and writes no audit row', async () => {
    const s = setup();
    s.match('disputed');
    const kid = s.filled('kid', s.e17, 't17');
    await s.refusal(s.admin.finish('admin-1', 't17', { acknowledgeOpenMatches: true }));
    expect(s.row(kid)).toMatchObject({ ...FULL, ageProofKey: 'tournament-age-proof/kid/kid.pdf' });
    expect(s.storage.delete).not.toHaveBeenCalled();
    expect(s.stage17.status).not.toBe('finished');
    expect(s.finishLogs()).toEqual([]);
  });

  it('a dispute in another tournament does not block this one', async () => {
    const s = setup();
    s.match('disputed', 't30');
    await expect(s.admin.finish('admin-1', 't17', {})).resolves.toMatchObject({ status: 'finished' });
  });
});

describe('finish: matches that are not confirmed need the acknowledgement', () => {
  it.each(['scheduled', 'postponed', 'result_entered'])('a %s match refuses without the acknowledgement, with the counts', async (status) => {
    const s = setup();
    s.match(status);
    s.match('confirmed');
    for (const body of [{}, { acknowledgeOpenMatches: false }]) {
      const out = await s.refusal(s.admin.finish('admin-1', 't17', body));
      expect(out.status).toBe(409);
      expect(out.body).toMatchObject({ code: 'tournament_open_matches' });
      expect(out.body.message).toContain('1 match has no confirmed result yet');
    }
    expect(s.tournament().status).toBe('running');
    expect(s.finishLogs()).toEqual([]);
  });

  it('the refusal names each count', async () => {
    const s = setup();
    for (const status of ['scheduled', 'scheduled', 'postponed', 'result_entered', 'result_entered', 'result_entered']) s.match(status);
    const out = await s.refusal(s.admin.finish('admin-1', 't17', {}));
    expect(out.body).toMatchObject({ scheduled: 2, postponed: 1, resultEntered: 3 });
    expect(out.body.message).toContain('6 matches have no confirmed result yet (2 scheduled, 1 postponed, 3 with a result not yet confirmed)');
  });

  it('with acknowledgeOpenMatches: true it finishes, and every open match is left exactly as it was (not cancelled, not confirmed)', async () => {
    const s = setup();
    for (const status of ['scheduled', 'postponed', 'result_entered', 'confirmed', 'cancelled']) s.match(status);
    const before = structuredClone(s.world.tournamentMatches);
    await expect(s.admin.finish('admin-1', 't17', { acknowledgeOpenMatches: true })).resolves.toMatchObject({ status: 'finished' });
    expect(s.world.tournamentMatches).toEqual(before);
    expect(s.matchStatuses().map(([, st]) => st)).toEqual(['scheduled', 'postponed', 'result_entered', 'confirmed', 'cancelled']);
  });

  it('only a confirmed and a cancelled match: it finishes without any acknowledgement', async () => {
    const s = setup();
    s.match('confirmed');
    s.match('cancelled');
    await expect(s.admin.finish('admin-1', 't17', {})).resolves.toMatchObject({ status: 'finished' });
  });

  it('a different tournament’s open matches are not counted', async () => {
    const s = setup();
    s.match('scheduled', 't30');
    await expect(s.admin.finish('admin-1', 't17', {})).resolves.toMatchObject({ status: 'finished' });
  });

  it('the audit note records the counts and the acknowledgement, and no name', async () => {
    const s = setup();
    for (const status of ['scheduled', 'postponed', 'result_entered', 'result_entered', 'confirmed', 'confirmed', 'confirmed', 'cancelled']) s.match(status);
    s.filled('kid', s.e17, 't17');
    await s.admin.finish('admin-1', 't17', { acknowledgeOpenMatches: true });
    const note = s.finishLogs()[0].notes as string;
    expect(note).toBe(
      'from=running scheduled=1 postponed=1 resultEntered=2 disputed=0 confirmed=3 cancelled=1 acknowledgedOpenMatches=true playersReleased=1',
    );
    expect(note).not.toMatch(/Youth Cup|Invented|kid|Real Kid|organiser/i);
  });

  it('an unacknowledged finish with nothing open records acknowledgedOpenMatches=false', async () => {
    const s = setup();
    s.match('confirmed');
    await s.admin.finish('admin-1', 't17', {});
    expect(s.finishLogs()[0].notes).toContain('acknowledgedOpenMatches=false');
  });
});

describe('finish: stages', () => {
  it('every stage that is not finished becomes finished, one that already was stays, and another tournament’s stages are left alone', async () => {
    const s = setup();
    const extra = s.world.addStage('t17', 'Second', 1, { status: 'running' });
    const third = s.world.addStage('t17', 'Third', 2, { status: 'finished' });
    const fourth = s.world.addStage('t17', 'Fourth', 3, { status: 'pending' });
    const other = s.world.stages.filter((x) => x.tournamentId === 't30').map((x) => x.status);
    await s.admin.finish('admin-1', 't17', {});
    const statuses = Object.fromEntries(s.world.stages.filter((x) => x.tournamentId === 't17').map((x) => [x.id, x.status]));
    expect(Object.values(statuses)).toEqual(['finished', 'finished', 'finished', 'finished']);
    expect(Object.keys(statuses)).toEqual(expect.arrayContaining([s.stage17.id, extra, third, fourth]));
    expect(s.world.stages.filter((x) => x.tournamentId === 't30').map((x) => x.status)).toEqual(other);
  });

  it('a tournament shaped differently (many stages, many areas) finishes the same way', async () => {
    const s = setup();
    s.world.seed('big', 'running', Array.from({ length: 20 }, (_, i) => `Ward ${i + 1}`), 5);
    await s.admin.finish('admin-1', 'big', {});
    expect(s.world.stages.filter((x) => x.tournamentId === 'big').map((x) => x.status)).toEqual(Array(5).fill('finished'));
  });
});

describe('finish: release (DEFAULT, founder-veto-able): the contact is kept for this tournament only', () => {
  it('releases every player of every entry in the tournament in one go, and leaves other tournaments alone', async () => {
    const s = setup();
    s.world.addUser('org2', { dateOfBirth: 'enc:1985-03-03' });
    s.world.addTeam('team-3', 'org2', { name: 'Third FC' });
    const second = s.world.addEntry('t17', 'team-3', s.a17, 'submitted'); // an entry that was never approved
    const a = s.filled('kid', s.e17, 't17');
    const b = s.filled('edge', second, 't17');
    const c = s.filled('over', s.e17, 't17');
    const elsewhere = s.filled('ad', s.e30, 't30');
    s.prisma.tournamentPlayer.updateMany.mockClear();
    await s.admin.finish('admin-1', 't17', {});
    for (const id of [a, b, c]) {
      expect(s.row(id)).toMatchObject(RELEASED);
      // Kept: the consent history, who decided the proof, when and the outcome; and the person is not removed.
      expect(s.row(id)).toMatchObject({
        consentStatus: 'given',
        consentGivenAt: new Date('2026-12-01T10:00:00Z'),
        consentGuardianKey: 'guardian-key',
        ageProofStatus: 'approved',
        ageProofDecidedAt: new Date('2026-12-02T10:00:00Z'),
        ageProofDecidedByAdminId: 'admin-1',
        removedAt: null,
      });
    }
    expect(s.row(elsewhere)).toMatchObject({ ...FULL, ageProofKey: 'tournament-age-proof/ad/ad.pdf' });
    // Two updateMany writes for the release (the contact data, and proofs still waiting) plus one that clears the pointers of files that are gone: never a loop over players.
    expect(s.prisma.tournamentPlayer.updateMany.mock.calls.length).toBeLessThanOrEqual(3);
    expect(s.finishLogs()[0].notes).toContain('playersReleased=3');
  });

  it('kills a live consent link and a live withdraw link', async () => {
    const s = setup();
    const kid = s.filled('kid', s.e17, 't17');
    expect(s.row(kid)).toMatchObject({ consentTokenHash: 'c-hash', withdrawTokenHash: 'w-hash' });
    await s.admin.finish('admin-1', 't17', {});
    expect(s.row(kid)).toMatchObject({ consentTokenHash: null, consentTokenExpiresAt: null, withdrawTokenHash: null });
  });

  it('deletes the age-proof files after the commit, one per file, and the age-proof outcome stays', async () => {
    const s = setup();
    s.filled('kid', s.e17, 't17');
    s.filled('edge', s.e17, 't17');
    await s.admin.finish('admin-1', 't17', {});
    expect(s.storage.delete.mock.calls.map((c) => c[0]).sort()).toEqual(['tournament-age-proof/edge/edge.pdf', 'tournament-age-proof/kid/kid.pdf']);
  });

  it('a proof still waiting for a decision goes back to none; a decided one keeps its outcome', async () => {
    const s = setup();
    const waiting = s.filled('kid', s.e17, 't17', { ageProofStatus: 'submitted', ageProofSubmittedAt: s.world.now, ageProofDecidedAt: null, ageProofDecidedByAdminId: null });
    const rejected = s.filled('edge', s.e17, 't17', { ageProofStatus: 'rejected', ageProofRejectReason: 'unreadable', ageProofKey: null });
    await s.admin.finish('admin-1', 't17', {});
    expect(s.row(waiting)).toMatchObject({ ageProofStatus: 'none', ageProofSubmittedAt: null, ageProofKey: null, emergencyPhone: null });
    expect(s.row(rejected)).toMatchObject({ ageProofStatus: 'rejected', ageProofRejectReason: 'unreadable', emergencyPhone: null, guardianPhone: null });
  });

  it('a player already removed is not touched (their data went when they were removed)', async () => {
    const s = setup();
    const gone = s.filled('kid', s.e17, 't17', { removedAt: new Date('2026-12-03T00:00:00Z') });
    await s.admin.finish('admin-1', 't17', {});
    expect(s.row(gone)).toMatchObject({ ...FULL, removedAt: new Date('2026-12-03T00:00:00Z') });
  });

  it('a file under a set-aside hold is kept (the B-206 hold), and a deferral is recorded; the contact is released all the same', async () => {
    const s = setup();
    const held = s.filled('kid', s.e17, 't17');
    const heldKey = `tournament-age-proof/${held}/f.pdf`;
    s.row(held).ageProofKey = heldKey;
    const free = s.filled('edge', s.e17, 't17');
    s.world.suspected.push({
      id: 'rec-1',
      mediaId: held,
      uploaderId: 'kid',
      status: 'set_aside',
      preserveUntil: new Date(s.world.now.getTime() + 365 * 24 * 3600 * 1000),
    });
    await s.admin.finish('admin-1', 't17', {});
    expect(s.storage.delete.mock.calls.map((c) => c[0])).toEqual(['tournament-age-proof/edge/edge.pdf']);
    expect(s.world.deferred).toEqual([expect.objectContaining({ objectKey: heldKey, mediaId: held, uploaderId: 'kid' })]);
    expect(s.row(held)).toMatchObject({ emergencyPhone: null, guardianPhone: null, consentTokenHash: null });
    expect(s.row(free).ageProofKey).toBeNull();
  });

  it('entries are not changed by a finish (nobody is withdrawn: this is not a cancel)', async () => {
    const s = setup();
    s.filled('kid', s.e17, 't17');
    await s.admin.finish('admin-1', 't17', {});
    expect(s.world.entries.find((e) => e.id === s.e17)!.status).toBe('approved');
    expect(s.tournament().cancelledAt ?? null).toBeNull();
  });
});

describe('the finish check', () => {
  const COUNTS_ZERO = { scheduled: 0, postponed: 0, resultEntered: 0, disputed: 0, confirmed: 0, cancelled: 0 };

  it('a running tournament with nothing open can be finished, and the answer says so', async () => {
    const s = setup();
    s.match('confirmed');
    await expect(s.admin.finishCheck('t17')).resolves.toEqual({
      canFinish: true,
      status: 'running',
      counts: { ...COUNTS_ZERO, confirmed: 1 },
      blockers: [],
      openMatches: 0,
      needsAcknowledgement: false,
    });
  });

  it('counts every state, and says an acknowledgement is needed when matches are open (still canFinish: the acknowledgement is the way)', async () => {
    const s = setup();
    for (const status of ['scheduled', 'scheduled', 'postponed', 'result_entered', 'confirmed', 'confirmed', 'confirmed', 'cancelled']) s.match(status);
    const out = await s.admin.finishCheck('t17');
    expect(out).toMatchObject({
      canFinish: true,
      counts: { scheduled: 2, postponed: 1, resultEntered: 1, disputed: 0, confirmed: 3, cancelled: 1 },
      blockers: [],
      openMatches: 4,
      needsAcknowledgement: true,
    });
  });

  it('a disputed match is a blocker with its count, and canFinish is false', async () => {
    const s = setup();
    s.match('disputed');
    s.match('disputed');
    const out = await s.admin.finishCheck('t17');
    expect(out.canFinish).toBe(false);
    expect(out.counts.disputed).toBe(2);
    expect(out.blockers).toEqual([expect.objectContaining({ code: 'tournament_disputed_matches', count: 2 })]);
  });

  it.each(['draft', 'open', 'finished', 'cancelled'])('a %s tournament cannot be finished, and the blocker says it is not running', async (status) => {
    const s = setup(status);
    const out = await s.admin.finishCheck('t17');
    expect(out).toMatchObject({ canFinish: false, status });
    expect(out.blockers.map((b) => b.code)).toContain('tournament_not_running');
  });

  it('agrees with the finish route: whatever the check says cannot be finished, the route refuses', async () => {
    const s = setup();
    s.match('disputed');
    expect((await s.admin.finishCheck('t17')).canFinish).toBe(false);
    expect((await s.refusal(s.admin.finish('admin-1', 't17', { acknowledgeOpenMatches: true }))).status).toBe(409);
  });

  it('changes nothing: no write of any kind and no audit row', async () => {
    const s = setup();
    s.match('scheduled');
    const kid = s.filled('kid', s.e17, 't17');
    const before = structuredClone({ t: s.world.tournaments, m: s.world.tournamentMatches, p: s.world.players, st: s.world.stages });
    await s.admin.finishCheck('t17');
    expect({ t: s.world.tournaments, m: s.world.tournamentMatches, p: s.world.players, st: s.world.stages }).toEqual(before);
    expect(s.world.logs).toEqual([]);
    for (const table of ['tournament', 'tournamentStage', 'tournamentPlayer', 'tournamentMatch', 'adminActionLog'] as const) {
      for (const write of ['create', 'update', 'updateMany', 'delete', 'deleteMany'] as const) {
        expect((s.prisma[table][write] as jest.Mock).mock.calls).toEqual([]);
      }
    }
    expect(s.row(kid)).toMatchObject(FULL);
    expect(s.storage.delete).not.toHaveBeenCalled();
  });

  it('an unknown tournament is a 404', async () => {
    const s = setup();
    expect((await s.refusal(s.admin.finishCheck('nope'))).status).toBe(404);
  });
});

describe('what the detail shows after a finish', () => {
  it('finishedAt and finishedByAdminId, in full for an admin; the admin id is hidden from a coordinator, like the creator', async () => {
    const s = setup();
    await s.admin.finish('admin-7', 't17', {});
    expect(await s.admin.detail('t17', 'admin')).toMatchObject({ status: 'finished', finishedAt: s.world.now, finishedByAdminId: 'admin-7' });
    expect(await s.admin.detail('t17', 'tournament_coordinator')).toMatchObject({ status: 'finished', finishedAt: s.world.now, finishedByAdminId: null, createdByAdminId: null });
  });

  it('a tournament that is not finished shows both as null', async () => {
    const s = setup();
    expect(await s.admin.detail('t17', 'superadmin')).toMatchObject({ finishedAt: null, finishedByAdminId: null });
  });
});

describe('release and the emergency-contact reveal, end to end', () => {
  it('while running the reveal shows a cleared player’s contact; after the finish the same call answers "none held" and the contact is gone from the row', async () => {
    const s = setup();
    const contact = new AdminTournamentMatchContactService(s.prisma, s.clearance);
    // An adult, cleared on the open-age tournament (t30), named on a match's team sheet.
    const adult = s.filled('ad', s.e30, 't30', { id: 'player-ad' });
    const matchId = s.match('scheduled', 't30');
    s.world.matchPlayers.push({ id: 'mp-1', matchId, tournamentPlayerId: adult, entryId: s.e30 });
    await expect(contact.reveal('admin-1', 't30', matchId, adult, 'a player is hurt')).resolves.toMatchObject({
      emergencyContact: { name: 'Pat Parent', relationship: 'Parent', phone: '+44 7000 000001' },
    });
    expect(s.world.logs.filter((l) => l.action === 'tournament.match_contact_revealed')).toHaveLength(1);

    await s.admin.finish('admin-1', 't30', { acknowledgeOpenMatches: true });
    expect(s.row(adult)).toMatchObject({ emergencyName: null, emergencyRelationship: null, emergencyPhone: null, guardianPhone: null });
    const out = await s.refusal(contact.reveal('admin-1', 't30', matchId, adult, 'a player is hurt'));
    expect(out).toMatchObject({ status: 404, body: { code: 'tournament_match_contact_not_held' } });
    // Still one reveal row: the refused call shows nothing. It is logged as refused, without the contact.
    expect(s.world.logs.filter((l) => l.action === 'tournament.match_contact_revealed')).toHaveLength(1);
    const refused = s.world.logs.filter((l) => l.action === 'tournament.match_contact_refused');
    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatchObject({ adminId: 'admin-1', targetType: 'tournament_match', targetId: matchId, notes: `player=${adult} refused=tournament_match_contact_not_held reason=a player is hurt` });
  });
});
