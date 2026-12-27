import { AdminTournamentsService } from '../admin-tournaments/admin-tournaments.service';
import { playerWorld } from './test-support/player-world';
import { TournamentEntriesService } from './tournament-entries.service';
import { TournamentEntryLimiter } from './tournament-entry.limiter';
import { withdrawEntriesOnReclaim } from './tournament-team-lifecycle';

// TRN-3D1, stage 3. When a place is lost (the entry is withdrawn or rejected, the tournament is cancelled, a takeover
// withdraws the previous organiser's entry) every player on it is released IN THE SAME TRANSACTION: emergency contact,
// guardian phone, both consent links and the age-proof file go. Who decided an age proof, when and the outcome stay, and
// so does the consent history. Nothing is restored if the entry is entered again.
//
// The age-proof FILE is deleted after the commit and the row's pointer to it is cleared only once the delete worked: the
// release itself leaves the key, so a delete that fails is found again (see tournament-age-proof-sweep.service.spec.ts).

const RELEASED = {
  emergencyName: null,
  emergencyRelationship: null,
  emergencyPhone: null,
  guardianPhone: null,
  consentTokenHash: null,
  consentTokenExpiresAt: null,
  withdrawTokenHash: null,
};
// What a registration looks like once its file is gone too: the pointer is cleared after a successful delete.
const RELEASED_AND_FILE_GONE = { ...RELEASED, ageProofKey: null };
const FULL = {
  emergencyName: 'Pat Parent',
  emergencyRelationship: 'Parent',
  emergencyPhone: '+44 7000 000001',
  guardianPhone: '+44 7000 000002',
  consentTokenHash: 'c-hash',
  consentTokenExpiresAt: new Date('2027-01-01T00:00:00Z'),
  withdrawTokenHash: 'w-hash',
};

function setup() {
  const w = playerWorld();
  const limiter = { consume: jest.fn().mockResolvedValue(undefined) };
  const entries = new TournamentEntriesService(w.prisma, limiter as unknown as TournamentEntryLimiter, w.world.clock, w.storage as never);
  const admin = new AdminTournamentsService(w.prisma, w.world.clock, w.storage as never);
  /** A fully filled-in registration, with a stored age-proof file. */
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
  return { ...w, limiter, entries, admin, filled, row };
}
type S = ReturnType<typeof setup>;

/** A minor and an adult, both on the entry, both filled in. */
function twoPlayers(s: S, entryId: string, tournamentId: string, minor: string, adult: string) {
  return { minor: s.filled(minor, entryId, tournamentId), adult: s.filled(adult, entryId, tournamentId) };
}

function expectReleased(s: S, id: string, fileGone = true) {
  const r = s.row(id);
  expect(r).toMatchObject(fileGone ? RELEASED_AND_FILE_GONE : RELEASED);
  // Kept: the consent history, who decided the proof, when and the outcome; and the person is NOT removed.
  expect(r).toMatchObject({
    consentStatus: 'given',
    consentGivenAt: new Date('2026-12-01T10:00:00Z'),
    consentGuardianKey: 'guardian-key',
    ageProofStatus: 'approved',
    ageProofDecidedAt: new Date('2026-12-02T10:00:00Z'),
    ageProofDecidedByAdminId: 'admin-1',
    removedAt: null,
  });
}
function expectUntouched(s: S, id: string, userId: string) {
  expect(s.row(id)).toMatchObject({ ...FULL, ageProofKey: `tournament-age-proof/${userId}/${userId}.pdf` });
}

describe('the organiser withdraws an entry', () => {
  it('releases a minor and an adult on it, deletes their files, and leaves the other tournament’s players alone', async () => {
    const s = setup();
    const { minor, adult } = twoPlayers(s, s.e17, 't17', 'kid', 'edge');
    const elsewhere = s.filled('ad', s.e30, 't30');
    await s.entries.withdraw('org', 'team-1', s.e17);
    expect(s.world.entries.find((e) => e.id === s.e17)!.status).toBe('withdrawn');
    expectReleased(s, minor);
    expectReleased(s, adult);
    expectUntouched(s, elsewhere, 'ad');
    expect(s.storage.delete.mock.calls.map((c) => c[0]).sort()).toEqual(['tournament-age-proof/edge/edge.pdf', 'tournament-age-proof/kid/kid.pdf']);
  });

  it('an adult player (consent given by themselves) is released the same way', async () => {
    const s = setup();
    const adult = s.filled('ad', s.e30, 't30');
    await s.entries.withdraw('org', 'team-1', s.e30);
    expectReleased(s, adult);
  });

  it('a proof still waiting for a decision goes back to none, with its file deleted; a decided one keeps its outcome', async () => {
    const s = setup();
    const waiting = s.filled('kid', s.e17, 't17', { ageProofStatus: 'submitted', ageProofSubmittedAt: s.world.now, ageProofDecidedAt: null, ageProofDecidedByAdminId: null });
    const rejected = s.filled('edge', s.e17, 't17', { ageProofStatus: 'rejected', ageProofRejectReason: 'unreadable', ageProofKey: null });
    await s.entries.withdraw('org', 'team-1', s.e17);
    expect(s.row(waiting)).toMatchObject({ ageProofStatus: 'none', ageProofSubmittedAt: null, ageProofKey: null, emergencyPhone: null });
    expect(s.row(rejected)).toMatchObject({ ageProofStatus: 'rejected', ageProofRejectReason: 'unreadable', emergencyPhone: null, guardianPhone: null });
    expect(s.storage.delete).toHaveBeenCalledTimes(1);
  });

  it('a player already removed is not touched (their data was released when they were removed)', async () => {
    const s = setup();
    const gone = s.filled('kid', s.e17, 't17', { removedAt: new Date('2026-11-01T00:00:00Z'), emergencyName: null, emergencyRelationship: null, emergencyPhone: null, guardianPhone: null, consentTokenHash: null, consentTokenExpiresAt: null, withdrawTokenHash: null, ageProofKey: null });
    const before = structuredClone(s.row(gone));
    await s.entries.withdraw('org', 'team-1', s.e17);
    expect(s.row(gone)).toEqual({ ...before, updatedAt: expect.anything() });
    expect(s.row(gone).removedAt).toEqual(before.removedAt);
  });

  it('a large entry is released with a constant number of writes, not one per player', async () => {
    const s = setup();
    for (let i = 0; i < 120; i++) {
      s.world.addPerson(`bulk-${i}`, { dob: '1998-01-01', username: `bulk_${i}` });
      s.filled(`bulk-${i}`, s.e30, 't30');
    }
    s.prisma.tournamentPlayer.updateMany.mockClear();
    s.prisma.tournamentPlayer.update.mockClear();
    await s.entries.withdraw('org', 'team-1', s.e30);
    // Two writes for the release, and one to clear the pointers of the files that are gone: three however large the entry is.
    expect(s.prisma.tournamentPlayer.updateMany.mock.calls.length).toBeLessThanOrEqual(3);
    expect(s.prisma.tournamentPlayer.update).not.toHaveBeenCalled();
    expect(s.world.players.filter((p) => p.emergencyPhone === null)).toHaveLength(120);
    expect(s.world.players.filter((p) => p.ageProofKey === null)).toHaveLength(120);
    expect(s.storage.delete).toHaveBeenCalledTimes(120);
  });

  it('is one transaction: if the release fails, the entry is not withdrawn and nobody is released', async () => {
    const s = setup();
    const id = s.filled('kid', s.e17, 't17');
    s.prisma.tournamentPlayer.updateMany.mockRejectedValueOnce(new Error('db down'));
    await expect(s.entries.withdraw('org', 'team-1', s.e17)).rejects.toThrow('db down');
    expect(s.world.entries.find((e) => e.id === s.e17)!.status).toBe('approved');
    expectUntouched(s, id, 'kid');
    expect(s.storage.delete).not.toHaveBeenCalled();
  });

  it('nothing is restored when the team enters again: the details must be given again', async () => {
    const s = setup();
    const id = s.filled('kid', s.e17, 't17');
    await s.entries.withdraw('org', 'team-1', s.e17);
    await s.entries.submit('org', 'team-1', 't17', s.a17);
    expect(s.world.entries.find((e) => e.id === s.e17)!.status).toBe('submitted');
    expect(s.row(id)).toMatchObject({ ...RELEASED, consentStatus: 'given' });
  });

  it('a storage outage does not undo the withdrawal, and the pointer stays so the file is found again', async () => {
    const s = setup();
    const id = s.filled('kid', s.e17, 't17');
    s.storage.delete.mockRejectedValue(new Error('store down'));
    await expect(s.entries.withdraw('org', 'team-1', s.e17)).resolves.toBeUndefined();
    expect(s.world.entries.find((e) => e.id === s.e17)!.status).toBe('withdrawn');
    expectReleased(s, id, false);
    // The delete failed, so the registration still points at the file: nothing forgets it.
    expect(s.row(id).ageProofKey).toBe('tournament-age-proof/kid/kid.pdf');
  });
});

describe('an admin decides an entry', () => {
  /** A submitted entry for the second team in the first tournament. */
  function pending(s: S) {
    s.world.addUser('org2', { dateOfBirth: 'enc:1985-03-03' });
    s.world.addTeam('team-3', 'org2', { name: 'Third FC' });
    return s.world.addEntry('t17', 'team-3', s.a17, 'submitted');
  }

  it('REJECTING releases a minor and an adult on the entry, and deletes their files', async () => {
    const s = setup();
    const entry = pending(s);
    const { minor, adult } = twoPlayers(s, entry, 't17', 'kid', 'edge');
    const bystander = s.filled('ad', s.e30, 't30');
    await s.admin.rejectEntry('admin-1', 't17', entry, 'not this time');
    expect(s.world.entries.find((e) => e.id === entry)).toMatchObject({ status: 'rejected', decidedByAdminId: 'admin-1', decisionNote: 'not this time' });
    expectReleased(s, minor);
    expectReleased(s, adult);
    expectUntouched(s, bystander, 'ad');
    expect(s.storage.delete).toHaveBeenCalledTimes(2);
  });

  it('APPROVING releases nothing', async () => {
    const s = setup();
    const entry = pending(s);
    const kid = s.filled('kid', entry, 't17');
    await s.admin.approveEntry('admin-1', 't17', entry);
    expect(s.world.entries.find((e) => e.id === entry)!.status).toBe('approved');
    expectUntouched(s, kid, 'kid');
    expect(s.storage.delete).not.toHaveBeenCalled();
  });

  it('an entry that merely stays pending releases nothing, and a refused decision releases nothing', async () => {
    const s = setup();
    const entry = pending(s);
    const other = s.world.addEntry('t17', 'team-2', s.a17, 'submitted');
    const kid = s.filled('kid', entry, 't17');
    const edge = s.filled('edge', other, 't17');
    await s.admin.rejectEntry('admin-1', 't17', other); // a different pending entry is decided
    expectUntouched(s, kid, 'kid');
    expect(s.row(edge)).toMatchObject(RELEASED);
    // A decision on an entry that is no longer submitted is a 409 and changes nothing.
    await expect(s.admin.rejectEntry('admin-1', 't17', s.e17)).rejects.toMatchObject({ status: 409 });
    const approvedKid = s.filled('over', s.e17, 't17');
    await expect(s.admin.rejectEntry('admin-1', 't17', s.e17)).rejects.toMatchObject({ status: 409 });
    expectUntouched(s, approvedKid, 'over');
  });

  it('is one transaction: if the release fails the entry stays submitted', async () => {
    const s = setup();
    const entry = pending(s);
    const kid = s.filled('kid', entry, 't17');
    s.prisma.tournamentPlayer.updateMany.mockRejectedValueOnce(new Error('db down'));
    await expect(s.admin.rejectEntry('admin-1', 't17', entry)).rejects.toThrow('db down');
    expect(s.world.entries.find((e) => e.id === entry)!.status).toBe('submitted');
    expectUntouched(s, kid, 'kid');
  });
});

describe('an admin cancels a tournament', () => {
  it('releases every player of every entry in it, in one go, and leaves other tournaments alone', async () => {
    const s = setup();
    s.world.addUser('org2', { dateOfBirth: 'enc:1985-03-03' });
    s.world.addTeam('team-3', 'org2', { name: 'Third FC' });
    const second = s.world.addEntry('t17', 'team-3', s.a17, 'submitted');
    const a = s.filled('kid', s.e17, 't17');
    const b = s.filled('edge', second, 't17');
    const c = s.filled('over', s.e17, 't17');
    const elsewhere = s.filled('ad', s.e30, 't30');
    s.prisma.tournamentPlayer.updateMany.mockClear();
    await s.admin.cancel('admin-1', 't17');
    expect(s.world.tournaments.find((t) => t.id === 't17')!.status).toBe('cancelled');
    expect(s.world.entries.filter((e) => e.tournamentId === 't17').map((e) => e.status)).toEqual(['withdrawn', 'withdrawn']);
    for (const id of [a, b, c]) expectReleased(s, id);
    expectUntouched(s, elsewhere, 'ad');
    expect(s.prisma.tournamentPlayer.updateMany.mock.calls.length).toBeLessThanOrEqual(3);
    expect(s.storage.delete).toHaveBeenCalledTimes(3);
  });

  it('cancelling an already cancelled tournament does nothing', async () => {
    const s = setup();
    await s.admin.cancel('admin-1', 't17');
    const kid = s.filled('kid', s.e17, 't17');
    s.storage.delete.mockClear();
    await s.admin.cancel('admin-1', 't17');
    expectUntouched(s, kid, 'kid');
    expect(s.storage.delete).not.toHaveBeenCalled();
  });
});

describe('a takeover of a team withdraws its previous entries', () => {
  it('releases the players on an entry in a tournament that has not started, and returns their file keys', async () => {
    const s = setup();
    const kid = s.filled('kid', s.e17, 't17');
    const keys = await withdrawEntriesOnReclaim(s.prisma, 'team-1');
    expect(s.world.entries.filter((e) => e.teamId === 'team-1').map((e) => e.status)).toEqual(['withdrawn', 'withdrawn']);
    // The release leaves the pointer: it is cleared by the caller once the file is deleted.
    expectReleased(s, kid, false);
    expect(s.row(kid).ageProofKey).toBe('tournament-age-proof/kid/kid.pdf');
    expect(keys).toEqual(['tournament-age-proof/kid/kid.pdf']);
  });

  it('leaves an entry in a running tournament, and its players, as they are', async () => {
    const s = setup();
    s.world.tournaments.find((t) => t.id === 't17')!.status = 'running';
    const kid = s.filled('kid', s.e17, 't17');
    const keys = await withdrawEntriesOnReclaim(s.prisma, 'team-1');
    expect(s.world.entries.find((e) => e.id === s.e17)!.status).toBe('approved');
    expectUntouched(s, kid, 'kid');
    expect(keys).toEqual([]);
  });
});

describe('a file under a set-aside hold is kept', () => {
  it('a protected key is not deleted on release, and a deferral is recorded for it', async () => {
    const s = setup();
    const held = s.filled('kid', s.e17, 't17');
    // Real keys are "tournament-age-proof/<registration id>/<file>": the rule is keyed by the registration id.
    const heldKey = `tournament-age-proof/${held}/f.pdf`;
    s.row(held).ageProofKey = heldKey;
    const free = s.filled('edge', s.e17, 't17');
    // A record protects the held registration's file (in practice its row key is already null; the guard is belt and braces).
    s.world.suspected.push({
      id: 'rec-1',
      mediaId: held,
      uploaderId: 'kid',
      status: 'set_aside',
      preserveUntil: new Date(s.world.now.getTime() + 365 * 24 * 3600 * 1000),
    });
    await s.entries.withdraw('org', 'team-1', s.e17);
    expect(s.storage.delete.mock.calls.map((c) => c[0])).toEqual(['tournament-age-proof/edge/edge.pdf']);
    expect(s.world.deferred).toEqual([expect.objectContaining({ objectKey: heldKey, mediaId: held, uploaderId: 'kid', postId: null })]);
    // The contact details are released all the same: only the stored file is kept.
    expect(s.row(held)).toMatchObject({ emergencyPhone: null, guardianPhone: null, consentTokenHash: null });
    expect(s.row(free).ageProofKey).toBeNull();
  });
});
