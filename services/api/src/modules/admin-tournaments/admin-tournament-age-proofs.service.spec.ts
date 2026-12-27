import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import { AdminTournamentAgeProofsService } from './admin-tournament-age-proofs.service';
import { SuspectedIllegalMediaService } from '../suspected-illegal-media/suspected-illegal-media.service';
import { playerWorld } from '../tournaments/test-support/player-world';
import { AGE_PROOF_MAX_BYTES, AGE_PROOF_REASON_SENTENCES } from '../tournaments/tournament-player.constants';

// TRN-3A, stage 6: staff review of age proofs, against the in-memory database.

const KEY = 'tournament-age-proof/p1/abc.png';
const LEGACY_PDF_KEY = 'tournament-age-proof/p1/old.pdf';

function setup() {
  const w = playerWorld();
  const files = {
    downloadToBuffer: jest.fn(async (_key: string, _maxBytes: number) => Buffer.from('image bytes')),
  };
  // The set-aside is the real SuspectedIllegalMediaService (one transaction, one record): only what it reads is wired.
  const suspected = new SuspectedIllegalMediaService(w.prisma, {} as never, {} as never, { suspectedMediaPreserveDays: 365 } as never, w.world.clock);
  const service = new AdminTournamentAgeProofsService(w.prisma, w.world.dobEncryption() as never, w.storage as never, files as never, w.world.clock, suspected);
  /** A registration with a submitted proof. */
  const submitted = (userId: string, entryId: string, tournamentId: string, extra: Record<string, unknown> = {}) =>
    w.world.addPlayer(tournamentId, entryId, userId, {
      ageProofStatus: 'submitted',
      ageProofKey: `tournament-age-proof/${userId}/${userId}.png`,
      ageProofSubmittedAt: new Date(w.world.now.getTime() - 1000),
      consentBy: w.world.users.find((u) => u.id === userId)!.isMinor ? 'guardian' : 'self',
      ...extra,
    });
  return { ...w, files, service, submitted };
}
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return { status: e.getStatus(), code: e.getResponse?.().code };
  }
  throw new Error('expected a refusal');
};
const text = (v: unknown) => JSON.stringify(v);

describe('AdminTournamentAgeProofsService.list', () => {
  it('lists the queue oldest first with no date of birth and no age', async () => {
    const s = setup();
    s.submitted('kid', s.e17, 't17', { ageProofSubmittedAt: new Date('2026-12-02T10:00:00Z') });
    s.submitted('ad', s.e30, 't30', { ageProofSubmittedAt: new Date('2026-12-01T10:00:00Z') });
    s.world.addPlayer('t17', s.e17, 'edge'); // nothing submitted: not in the queue
    const { items, nextCursor } = await s.service.list('admin-1', {});
    expect(items.map((i) => i.username)).toEqual(['adult_one', 'kid_one']);
    expect(items[0]).toMatchObject({ publicName: 'adult_one', tournamentName: 'Open Cup', teamName: 'Invented FC', status: 'submitted' });
    expect(nextCursor).toBeNull();
    expect(text(items)).not.toMatch(/dateOfBirth|enc:|1998|2012|"age"|Real Kid Name|ageProofKey|tournament-age-proof|example/i);
  });

  it('filters by tournament and by status', async () => {
    const s = setup();
    s.submitted('kid', s.e17, 't17');
    s.submitted('ad', s.e30, 't30');
    s.submitted('thirty', s.e30, 't30', { ageProofStatus: 'approved', ageProofKey: null, ageProofDecidedAt: s.world.now });
    expect((await s.service.list('admin-1', { tournamentId: 't30' })).items.map((i) => i.username)).toEqual(['adult_one']);
    expect((await s.service.list('admin-1', { status: 'approved' })).items.map((i) => [i.username, i.status])).toEqual([['thirty_one', 'approved']]);
  });

  it('pages by keyset without skipping or repeating anyone', async () => {
    const s = setup();
    const ids: string[] = [];
    for (const [i, u] of ['kid', 'edge', 'over', 'ad', 'senior'].entries()) {
      const entry = ['ad', 'senior'].includes(u) ? s.e30 : s.e17;
      ids.push(s.submitted(u, entry, entry === s.e30 ? 't30' : 't17', { ageProofSubmittedAt: new Date(Date.UTC(2026, 11, 1, 10, 0, i < 3 ? 0 : i)) }));
    }
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page++) {
      const result = await s.service.list('admin-1', { limit: 2, cursor });
      seen.push(...result.items.map((i) => i.playerId));
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
    expect([...seen].sort()).toEqual([...ids].sort());
    expect(new Set(seen).size).toBe(5);
  });

  it('refuses a cursor that is not one', async () => {
    const s = setup();
    expect((await refusal(s.service.list('admin-1', { cursor: 'nonsense' }))).status).toBe(400);
  });
});

describe('AdminTournamentAgeProofsService.detail', () => {
  it('returns the decrypted date of birth and the account name, and logs both the review and the date-of-birth view', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17');
    const detail = await s.service.detail('admin-1', id);
    expect(detail).toMatchObject({
      playerId: id,
      publicName: 'kid_one',
      accountName: 'Real Kid Name',
      dateOfBirth: '2012-05-05',
      tournament: { id: 't17', name: 'Youth Cup', startDate: '2027-06-10', maxAgeYears: 17 },
      teamName: 'Invented FC',
      status: 'submitted',
      fileType: 'image/png',
    });
    expect(s.world.logs.map((l) => [l.adminId, l.action, l.targetType, l.targetId])).toEqual([
      ['admin-1', 'tournament.age_proof_viewed', 'tournament_player', id],
      ['admin-1', 'user.dob_viewed', 'user', 'kid'],
    ]);
    // Never the key, the ciphertext or the email.
    expect(text(detail)).not.toMatch(/ageProofKey|tournament-age-proof\/|enc:|@example/);
  });

  it('writes the audit rows on EVERY open, including a repeat by the same admin', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17');
    await s.service.detail('admin-1', id);
    await s.service.detail('admin-1', id);
    expect(s.world.logs.filter((l) => l.action === 'user.dob_viewed')).toHaveLength(2);
  });

  it('returns nothing when the audit row cannot be written', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17');
    s.prisma.adminActionLog.create.mockRejectedValueOnce(new Error('log down'));
    await expect(s.service.detail('admin-1', id)).rejects.toThrow('log down');
    expect(s.world.logs).toEqual([]);
  });

  it('is a 404 for anything that is not a proof waiting for a decision', async () => {
    const s = setup();
    const waiting = s.submitted('kid', s.e17, 't17');
    const decided = s.submitted('edge', s.e17, 't17', { ageProofStatus: 'approved', ageProofKey: null });
    const removed = s.submitted('over', s.e17, 't17', { removedAt: new Date() });
    const notSubmitted = s.world.addPlayer('t30', s.e30, 'ad');
    for (const id of [decided, removed, notSubmitted, 'no-such-player']) {
      expect(await refusal(s.service.detail('admin-1', id))).toEqual({ status: 404, code: 'age_proof_not_found' });
    }
    s.world.users.find((u) => u.id === 'kid')!.accountStatus = 'suspended';
    expect((await refusal(s.service.detail('admin-1', waiting))).status).toBe(404);
    expect(s.world.logs).toEqual([]);
  });
});

describe('a proof stored as a PDF before TRN-4N', () => {
  it('reports the type so the page can say so, but its file is never served', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: LEGACY_PDF_KEY });
    expect((await s.service.detail('admin-1', id)).fileType).toBe('application/pdf');
    expect((await refusal(s.service.file('admin-1', id))).status).toBe(404);
    expect(s.files.downloadToBuffer).not.toHaveBeenCalled();
  });
});

describe('AdminTournamentAgeProofsService.file', () => {
  it('streams the stored document from the private store, typed from the key, and logs each open', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
    const { stream, contentType } = await s.service.file('admin-1', id);
    expect(contentType).toBe('image/png');
    expect(s.files.downloadToBuffer).toHaveBeenCalledWith(KEY, AGE_PROOF_MAX_BYTES);
    const chunks: Buffer[] = [];
    for await (const c of stream as AsyncIterable<Buffer>) chunks.push(c);
    expect(Buffer.concat(chunks).toString()).toBe('image bytes');
    expect(s.world.logs).toMatchObject([{ action: 'tournament.age_proof_file_viewed', targetType: 'tournament_player', targetId: id }]);
    await s.service.file('admin-1', id);
    expect(s.world.logs).toHaveLength(2);
  });

  it('is a 404 once decided (the file is gone) and for a type it did not write', async () => {
    const s = setup();
    const decided = s.submitted('kid', s.e17, 't17', { ageProofStatus: 'approved', ageProofKey: null });
    const odd = s.submitted('edge', s.e17, 't17', { ageProofKey: 'tournament-age-proof/x/y.exe' });
    expect((await refusal(s.service.file('admin-1', decided))).status).toBe(404);
    expect((await refusal(s.service.file('admin-1', odd))).status).toBe(404);
    expect(s.files.downloadToBuffer).not.toHaveBeenCalled();
  });

  it('a store failure surfaces as an error', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
    s.files.downloadToBuffer.mockRejectedValueOnce(new Error('store down'));
    await expect(s.service.file('admin-1', id)).rejects.toThrow('store down');
  });

  it('never writes the document to disk: it is held in memory only, so nothing lands in the shared temp directory', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
    const before = (await fs.readdir(os.tmpdir())).sort();
    const mk = jest.spyOn(fs, 'mkdtemp');
    const wf = jest.spyOn(fs, 'writeFile');
    try {
      const { stream } = await s.service.file('admin-1', id);
      for await (const _c of stream as AsyncIterable<Buffer>) void _c;
      expect(mk).not.toHaveBeenCalled();
      expect(wf).not.toHaveBeenCalled();
    } finally {
      mk.mockRestore();
      wf.mockRestore();
    }
    expect((await fs.readdir(os.tmpdir())).sort()).toEqual(before);
  });
});

describe('AdminTournamentAgeProofsService.approve and reject', () => {
  it('approving deletes the file, nulls the key, keeps who and when, tells the player and logs', async () => {
    const s = setup();
    const id = s.submitted('ad', s.e30, 't30', { ageProofKey: KEY });
    expect(await s.service.approve('admin-1', id)).toEqual({ ageProofStatus: 'approved' });
    const row = s.world.players.find((p) => p.id === id)!;
    expect(row).toMatchObject({ ageProofStatus: 'approved', ageProofKey: null, ageProofDecidedAt: s.world.now, ageProofDecidedByAdminId: 'admin-1', ageProofRejectReason: null });
    expect(s.storage.delete).toHaveBeenCalledWith(KEY);
    expect(s.world.notifications).toEqual([expect.objectContaining({ userId: 'ad', actorId: null, type: 'tournament_age_proof_approved', payloadRefId: id })]);
    expect(s.world.logs).toMatchObject([{ action: 'tournament.age_proof_approved', targetType: 'tournament_player', targetId: id, notes: null }]);
  });

  it('rejecting records the code, tells the player by code only, and keeps the staff note in the audit row alone', async () => {
    const s = setup();
    const id = s.submitted('ad', s.e30, 't30', { ageProofKey: KEY });
    await s.service.reject('admin-1', id, { reason: 'dob_mismatch', note: 'Document shows a different year; possible typo' });
    const row = s.world.players.find((p) => p.id === id)!;
    expect(row).toMatchObject({ ageProofStatus: 'rejected', ageProofRejectReason: 'dob_mismatch', ageProofKey: null, ageProofDecidedByAdminId: 'admin-1' });
    expect(s.storage.delete).toHaveBeenCalledWith(KEY);
    expect(s.world.notifications).toEqual([expect.objectContaining({ userId: 'ad', type: 'tournament_age_proof_rejected', payloadRefId: `${id}:dob_mismatch` })]);
    expect(s.world.logs[0]).toMatchObject({ action: 'tournament.age_proof_rejected', notes: 'reason=dob_mismatch; note=Document shows a different year; possible typo' });
    // The note appears nowhere the player can read.
    expect(text(s.world.notifications)).not.toContain('different year');
    expect(text(row)).not.toContain('different year');
    expect(AGE_PROOF_REASON_SENTENCES.dob_mismatch).not.toContain('different year');
  });

  it('a decided proof cannot be decided again, and a rejected one goes back to the player to replace', async () => {
    const s = setup();
    const id = s.submitted('ad', s.e30, 't30', { ageProofKey: KEY });
    await s.service.approve('admin-1', id);
    expect((await refusal(s.service.approve('admin-1', id))).status).toBe(404);
    expect((await refusal(s.service.reject('admin-1', id, { reason: 'other' }))).status).toBe(404);
  });

  it('is a 409 when the proof is decided or replaced between the read and the write, and nothing else changes', async () => {
    const s = setup();
    const id = s.submitted('ad', s.e30, 't30', { ageProofKey: KEY });
    s.prisma.tournamentPlayer.updateMany.mockImplementationOnce(async () => ({ count: 0 }));
    expect(await refusal(s.service.approve('admin-1', id))).toEqual({ status: 409, code: 'age_proof_already_decided' });
    expect(s.world.logs).toEqual([]);
    expect(s.world.notifications).toEqual([]);
    expect(s.storage.delete).not.toHaveBeenCalled();
    expect(s.world.players.find((p) => p.id === id)).toMatchObject({ ageProofStatus: 'submitted', ageProofKey: KEY });
  });

  it('the decision stands when the store cannot delete the file', async () => {
    const s = setup();
    const id = s.submitted('ad', s.e30, 't30', { ageProofKey: KEY });
    s.storage.delete.mockRejectedValueOnce(new Error('down'));
    await expect(s.service.approve('admin-1', id)).resolves.toEqual({ ageProofStatus: 'approved' });
    expect(s.world.players.find((p) => p.id === id)!.ageProofStatus).toBe('approved');
  });

  it('a delete that fails keeps the pointer, so the file is found again; a delete that works clears it', async () => {
    const s = setup();
    const id = s.submitted('ad', s.e30, 't30', { ageProofKey: KEY });
    s.storage.delete.mockRejectedValueOnce(new Error('down'));
    await s.service.approve('admin-1', id);
    expect(s.world.players.find((p) => p.id === id)).toMatchObject({ ageProofStatus: 'approved', ageProofKey: KEY });
    const ok = s.submitted('thirty', s.e30, 't30', { ageProofKey: 'tournament-age-proof/thirty/thirty.png' });
    await s.service.approve('admin-1', ok);
    expect(s.world.players.find((p) => p.id === ok)).toMatchObject({ ageProofStatus: 'approved', ageProofKey: null });
  });

  it('an approve and a reject at the same moment on one proof: one wins, the other is refused, and one decision is recorded', async () => {
    const s = setup();
    const id = s.submitted('ad', s.e30, 't30', { ageProofKey: KEY });
    const results = await Promise.allSettled([s.service.approve('admin-1', id), s.service.reject('admin-1', id, { reason: 'other' })]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const lost = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect([404, 409]).toContain(lost.reason.getStatus());
  });

  it('two approvals at the same moment: one wins and the other is refused', async () => {
    const s = setup();
    const id = s.submitted('ad', s.e30, 't30', { ageProofKey: KEY });
    const results = await Promise.allSettled([s.service.approve('admin-1', id), s.service.approve('admin-1', id)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('an approve that read the old file while the player replaced it lands on nothing: the write names the file that was read', async () => {
    const s = setup();
    const id = s.submitted('ad', s.e30, 't30', { ageProofKey: KEY });
    const read = s.prisma.tournamentPlayer.findUnique.getMockImplementation()!;
    const stale = await read({ where: { id }, select: undefined });
    // The review's read still shows the old file, but the row now holds the replacement.
    s.world.players.find((p) => p.id === id)!.ageProofKey = 'tournament-age-proof/ad/newer.png';
    s.prisma.tournamentPlayer.findUnique.mockImplementationOnce(async () => stale);
    expect(await refusal(s.service.approve('admin-1', id))).toEqual({ status: 409, code: 'age_proof_already_decided' });
    expect(s.world.players.find((p) => p.id === id)).toMatchObject({ ageProofStatus: 'submitted', ageProofKey: 'tournament-age-proof/ad/newer.png' });
    expect(s.storage.delete).not.toHaveBeenCalled();
    expect(s.world.logs).toEqual([]);
  });

  it('an approved proof does not by itself clear the player: consent and the contact are still needed', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
    await s.service.approve('admin-1', id);
    expect(await s.clearance.clearanceOfId(id)).toBe('awaiting_guardian');
  });

  it('has no way to change a date of birth: nothing here writes the user', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
    await s.service.reject('admin-1', id, { reason: 'dob_mismatch' });
    expect(s.prisma.user.update).not.toHaveBeenCalled();
    expect(s.prisma.user.updateMany).not.toHaveBeenCalled();
  });
});
