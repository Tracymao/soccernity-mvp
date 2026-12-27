import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ADMIN_ACTION_LOG_ACTIONS } from '../admin-action-log/admin-action-log.constants';
import { ADMIN_ACTION_LOG_CHILD_SAFETY_ACTIONS } from '../admin-action-log/admin-action-log-read.constants';
import { SuspectedIllegalMediaService } from '../suspected-illegal-media/suspected-illegal-media.service';
import { playerWorld } from '../tournaments/test-support/player-world';
import { AdminTournamentAgeProofsService } from './admin-tournament-age-proofs.service';

// TRN-3D1. Stage 1 (the reviewer sees the account's name, on the detail route only), stage 2 (age-proof review is
// child-safety work) and stage 4 (a vetted admin sets an age proof aside as suspected illegal imagery; the file is HELD).
// Against the in-memory database, with the REAL SuspectedIllegalMediaService doing the set-aside.

const KEY = 'tournament-age-proof/p1/abc.png';
const REASON = 'staff-only reason text that must never leave the record';

function setup() {
  const w = playerWorld();
  w.world.addAdmin('vetted-mod', { role: 'moderator', childSafetyVetted: true });
  w.world.addAdmin('vetted-super', { role: 'superadmin', childSafetyVetted: true });
  w.world.addAdmin('unvetted-mod', { role: 'moderator', childSafetyVetted: false });
  w.world.addAdmin('unvetted-super', { role: 'superadmin', childSafetyVetted: false });
  const files = { downloadToBuffer: jest.fn(async (_key: string, _maxBytes: number) => Buffer.from('image bytes')) };
  const suspected = new SuspectedIllegalMediaService(w.prisma, {} as never, {} as never, { suspectedMediaPreserveDays: 365 } as never, w.world.clock);
  const service = new AdminTournamentAgeProofsService(w.prisma, w.world.dobEncryption() as never, w.storage as never, files as never, w.world.clock, suspected);
  const submitted = (userId: string, entryId: string, tournamentId: string, extra: Record<string, unknown> = {}) =>
    w.world.addPlayer(tournamentId, entryId, userId, {
      ageProofStatus: 'submitted',
      ageProofKey: `tournament-age-proof/${userId}/${userId}.png`,
      ageProofSubmittedAt: new Date(w.world.now.getTime() - 1000),
      consentBy: w.world.users.find((u) => u.id === userId)!.isMinor ? 'guardian' : 'self',
      ...extra,
    });
  return { ...w, files, service, suspected, submitted };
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

describe('stage 1: the account name', () => {
  it('is returned by the detail route, as typed, and by nothing else in this service', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17');
    expect((await s.service.detail('vetted-mod', id)).accountName).toBe('Real Kid Name');
    // The list never carries it, whatever the status.
    for (const status of ['submitted', 'approved', 'rejected'] as const) {
      expect(text(await s.service.list('vetted-mod', { status }))).not.toContain('Real Kid Name');
    }
  });

  it('is copied into no audit note and no notice', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17');
    await s.service.detail('vetted-mod', id);
    await s.service.reject('vetted-mod', id, { reason: 'name_mismatch' });
    expect(text(s.world.logs)).not.toContain('Real Kid Name');
    expect(text(s.world.notifications)).not.toContain('Real Kid Name');
  });
});

describe('stage 2: age-proof review is vetted-only', () => {
  const routes: Array<[string, (s: ReturnType<typeof setup>, adminId: string, id: string) => Promise<unknown>]> = [
    ['list', (s, a) => s.service.list(a, {})],
    ['detail', (s, a, id) => s.service.detail(a, id)],
    ['file', (s, a, id) => s.service.file(a, id)],
    ['approve', (s, a, id) => s.service.approve(a, id)],
    ['reject', (s, a, id) => s.service.reject(a, id, { reason: 'other' })],
    ['suspected-illegal', (s, a, id) => s.service.setAsideSuspectedIllegal(a, id, { reason: REASON })],
  ];

  it.each(routes)('%s: an unvetted moderator and an unvetted superadmin both get the coded 403, and nothing changes', async (_name, call) => {
    for (const admin of ['unvetted-mod', 'unvetted-super']) {
      const s = setup();
      const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
      expect(await refusal(call(s, admin, id))).toEqual({ status: 403, code: 'child_safety_vetting_required' });
      expect(s.world.logs).toEqual([]);
      expect(s.world.notifications).toEqual([]);
      expect(s.storage.delete).not.toHaveBeenCalled();
      expect(s.files.downloadToBuffer).not.toHaveBeenCalled();
      expect(s.world.suspected).toEqual([]);
      expect(s.world.players.find((p) => p.id === id)).toMatchObject({ ageProofStatus: 'submitted', ageProofKey: KEY });
    }
  });

  it('is refused BEFORE the registration is looked up: an unvetted admin learns nothing about an id', async () => {
    const s = setup();
    expect(await refusal(s.service.detail('unvetted-super', 'no-such-player'))).toEqual({ status: 403, code: 'child_safety_vetting_required' });
  });

  it('a vetted moderator and a vetted superadmin pass every route', async () => {
    for (const admin of ['vetted-mod', 'vetted-super']) {
      const s = setup();
      const a = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
      const b = s.submitted('ad', s.e30, 't30', { ageProofKey: 'tournament-age-proof/ad/ad.png' });
      const c = s.submitted('senior', s.e30, 't30', { ageProofKey: 'tournament-age-proof/senior/s.png' });
      const d = s.submitted('thirty', s.e30, 't30', { ageProofKey: 'tournament-age-proof/thirty/t.png' });
      expect((await s.service.list(admin, {})).items).toHaveLength(4);
      await expect(s.service.detail(admin, a)).resolves.toMatchObject({ playerId: a });
      await expect(s.service.file(admin, a)).resolves.toMatchObject({ contentType: 'image/png' });
      await expect(s.service.approve(admin, b)).resolves.toEqual({ ageProofStatus: 'approved' });
      await expect(s.service.reject(admin, c, { reason: 'other' })).resolves.toEqual({ ageProofStatus: 'rejected' });
      await expect(s.service.setAsideSuspectedIllegal(admin, d, { reason: REASON })).resolves.toMatchObject({ kind: 'tournament_age_proof' });
    }
  });

  it('reads the vetting flag fresh each time: an admin whose vetting is withdrawn is refused on the very next call', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17');
    await s.service.detail('vetted-mod', id);
    s.world.admins.find((a) => a.id === 'vetted-mod')!.childSafetyVetted = false;
    expect((await refusal(s.service.detail('vetted-mod', id))).code).toBe('child_safety_vetting_required');
  });
});

describe('stage 2: every audit action this module writes is a child-safety row', () => {
  const dir = __dirname;
  const sources = [
    readFileSync(join(dir, 'admin-tournament-age-proofs.service.ts'), 'utf8'),
    // The set-aside the age-proof review calls writes its audit row in this service.
    readFileSync(join(dir, '..', 'suspected-illegal-media', 'suspected-illegal-media.service.ts'), 'utf8'),
  ];
  const writtenBy = (source: string) =>
    [...source.matchAll(/(?:ACTIONS|ADMIN_ACTION_LOG_ACTIONS)\.([A-Z_]+)/g)].map(
      (m) => (ADMIN_ACTION_LOG_ACTIONS as Record<string, string>)[m[1]],
    );

  it('the age-proof service writes at least its four actions, and every one is in ADMIN_ACTION_LOG_CHILD_SAFETY_ACTIONS', () => {
    const written = [...new Set(writtenBy(sources[0]))];
    // A guard against the scan itself rotting: the four known actions plus the date-of-birth view.
    expect(written).toEqual(
      expect.arrayContaining([
        'tournament.age_proof_viewed',
        'tournament.age_proof_file_viewed',
        'tournament.age_proof_approved',
        'tournament.age_proof_rejected',
        'user.dob_viewed',
      ]),
    );
    const missing = written.filter((action) => !ADMIN_ACTION_LOG_CHILD_SAFETY_ACTIONS.includes(action));
    // If this fails: add the listed actions to ADMIN_ACTION_LOG_CHILD_SAFETY_ACTIONS (admin-action-log-read.constants.ts).
    expect(missing).toEqual([]);
  });

  it('the suspected-illegal service’s own actions are in the list too (the age-proof set-aside reuses them)', () => {
    const written = [...new Set(writtenBy(sources[1]))].filter((a) => a.startsWith('media.suspected_illegal'));
    expect(written.length).toBeGreaterThanOrEqual(3);
    expect(written.filter((action) => !ADMIN_ACTION_LOG_CHILD_SAFETY_ACTIONS.includes(action))).toEqual([]);
  });

  it('the fifth TRN-3A action, the player-names switch, is in the list as well', () => {
    expect(ADMIN_ACTION_LOG_CHILD_SAFETY_ACTIONS).toContain('tournament.player_names_set');
  });
});

describe('stage 4: suspected illegal imagery on an age proof', () => {
  it('sets a waiting proof aside: rejected with the generic code, the record written, the file HELD and not deleted', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
    const record = await s.service.setAsideSuspectedIllegal('vetted-mod', id, { reason: REASON });
    expect(record).toMatchObject({
      mediaId: 'p1:abc',
      uploaderId: 'kid',
      postId: null,
      reportId: null,
      kind: 'tournament_age_proof',
      reason: REASON,
      status: 'set_aside',
      setAsideByAdminId: 'vetted-mod',
      uploaderIsMinor: true,
    });
    expect(s.world.suspected).toEqual([
      expect.objectContaining({ mediaId: 'p1:abc', objectKey: KEY, kind: 'tournament_age_proof', preserveUntil: new Date(s.world.now.getTime() + 365 * 24 * 3600 * 1000) }),
    ]);
    expect(s.world.players.find((p) => p.id === id)).toMatchObject({
      ageProofStatus: 'rejected',
      ageProofRejectReason: 'other',
      ageProofKey: null,
      ageProofDecidedAt: s.world.now,
      ageProofDecidedByAdminId: 'vetted-mod',
    });
    expect(s.storage.delete).not.toHaveBeenCalled();
  });

  it('writes ONE audit row: the existing set-aside action on the registration, with no reason text', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
    const record = await s.service.setAsideSuspectedIllegal('vetted-mod', id, { reason: REASON });
    expect(s.world.logs).toEqual([
      expect.objectContaining({
        adminId: 'vetted-mod',
        action: 'media.suspected_illegal_set_aside',
        targetType: 'tournament_player',
        targetId: id,
        notes: `record=${record.id}; kind=tournament_age_proof`,
      }),
    ]);
    expect(text(s.world.logs)).not.toContain(REASON);
    expect(text(s.world.logs)).not.toContain('Real Kid Name');
  });

  it('the player gets only what a normal rejection gives: the generic reason, one in-app notice, no email, no hold, no mention of imagery', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
    await s.service.setAsideSuspectedIllegal('vetted-mod', id, { reason: REASON });
    expect(s.world.notifications).toEqual([
      expect.objectContaining({ userId: 'kid', actorId: null, type: 'tournament_age_proof_rejected', payloadRefId: `${id}:other` }),
    ]);
    // Nothing for the guardian or the organiser, and no email of any kind.
    expect(Object.values(s.email).every((fn) => (fn as jest.Mock).mock.calls.length === 0)).toBe(true);
    const everything = text([s.world.notifications, s.world.players.find((p) => p.id === id)]);
    expect(everything).not.toMatch(/illegal|imagery|suspect|set.aside|authority/i);
    expect(everything).not.toContain(REASON);
    // The same row a normal rejection with reason "other" leaves, apart from the record that now holds the key.
    const normal = setup();
    const nid = normal.submitted('kid', normal.e17, 't17', { ageProofKey: KEY });
    await normal.service.reject('vetted-mod', nid, { reason: 'other' });
    const pick = ({ ageProofStatus, ageProofRejectReason, ageProofKey }: any) => ({ ageProofStatus, ageProofRejectReason, ageProofKey });
    expect(pick(s.world.players.find((p) => p.id === id))).toEqual(pick(normal.world.players.find((p) => p.id === nid)));
    expect(s.world.notifications[0].type).toBe(normal.world.notifications[0].type);
  });

  it('is refused for an unvetted admin, and 409 on a proof that is already decided or has no waiting file', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
    expect((await refusal(s.service.setAsideSuspectedIllegal('unvetted-mod', id, { reason: REASON }))).status).toBe(403);
    for (const status of ['approved', 'rejected', 'none']) {
      const done = s.submitted('ad', s.e30, 't30', { ageProofStatus: status, ageProofKey: null });
      expect(await refusal(s.service.setAsideSuspectedIllegal('vetted-mod', done, { reason: REASON }))).toEqual({ status: 409, code: 'age_proof_already_decided' });
      s.world.players.splice(s.world.players.findIndex((p) => p.id === done), 1);
    }
    expect(s.world.suspected).toEqual([]);
    expect(s.world.logs).toEqual([]);
  });

  it('is a 404 for an unknown or removed registration', async () => {
    const s = setup();
    const removed = s.submitted('kid', s.e17, 't17', { removedAt: new Date() });
    for (const id of ['no-such-player', removed]) {
      expect(await refusal(s.service.setAsideSuspectedIllegal('vetted-mod', id, { reason: REASON }))).toEqual({ status: 404, code: 'age_proof_not_found' });
    }
  });

  it('is a 409 when the proof was replaced or decided between the read and the write, and leaves nothing behind', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
    s.prisma.tournamentPlayer.updateMany.mockImplementationOnce(async () => ({ count: 0 }));
    expect((await refusal(s.service.setAsideSuspectedIllegal('vetted-mod', id, { reason: REASON }))).status).toBe(409);
    expect(s.world.suspected).toEqual([]);
    expect(s.world.logs).toEqual([]);
    expect(s.world.notifications).toEqual([]);
    expect(s.world.players.find((p) => p.id === id)).toMatchObject({ ageProofStatus: 'submitted', ageProofKey: KEY });
  });

  it('a second set-aside of the SAME file is the 409 the media route gives', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
    await s.service.setAsideSuspectedIllegal('vetted-mod', id, { reason: REASON });
    // The same document is waiting again.
    Object.assign(s.world.players.find((p) => p.id === id)!, { ageProofStatus: 'submitted', ageProofKey: KEY });
    expect(await refusal(s.service.setAsideSuspectedIllegal('vetted-mod', id, { reason: REASON }))).toEqual({
      status: 409,
      code: 'suspected_illegal_already_recorded',
    });
  });

  it('a second, DIFFERENT file of the same registration can be set aside too: the first record does not block it', async () => {
    const s = setup();
    const id = s.submitted('kid', s.e17, 't17', { ageProofKey: KEY });
    await s.service.setAsideSuspectedIllegal('vetted-mod', id, { reason: REASON });
    Object.assign(s.world.players.find((p) => p.id === id)!, { ageProofStatus: 'submitted', ageProofKey: 'tournament-age-proof/p1/second.png' });
    await s.service.setAsideSuspectedIllegal('vetted-mod', id, { reason: REASON });
    expect(s.world.suspected.map((r: any) => r.mediaId).sort()).toEqual(['p1:abc', 'p1:second']);
  });

  it('the country snapshot follows the rule the service already uses (derived, else declared)', async () => {
    const s = setup();
    s.world.users.find((u) => u.id === 'kid')!.declaredCountry = 'XA';
    s.world.users.find((u) => u.id === 'ad')!.derivedCountry = 'XB';
    s.world.users.find((u) => u.id === 'ad')!.declaredCountry = 'XC';
    const a = s.submitted('kid', s.e17, 't17');
    const b = s.submitted('ad', s.e30, 't30');
    expect((await s.service.setAsideSuspectedIllegal('vetted-mod', a, { reason: REASON })).uploaderCountry).toBe('XA');
    expect((await s.service.setAsideSuspectedIllegal('vetted-mod', b, { reason: REASON })).uploaderCountry).toBe('XB');
  });

  it('no scan hook: the module calls no vendor, queue or detection job', () => {
    const source = readFileSync(join(__dirname, 'admin-tournament-age-proofs.service.ts'), 'utf8');
    expect(source).not.toMatch(/rekognition|hive|iwf|scan|queue\.add|detect/i);
  });
});
