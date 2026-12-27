import { HttpException } from '@nestjs/common';
import { SuspectedIllegalMediaService } from './suspected-illegal-media.service';

// TRN-3D1 (B-206 extended to tournament age proofs). A record of kind tournament_age_proof has mediaId = the
// registration id and objectKey = the private "tournament-age-proof/..." key. The EXISTING list, detail and filing routes
// must work on it with no PostMedia row. (The set-aside itself is covered in
// admin-tournaments/admin-tournament-age-proofs.safety.spec.ts.)

const NOW = new Date('2026-12-15T10:00:00Z');
const PLAYER = '9b2f0c1e-1111-4222-8333-444455556666';
const KEY = `tournament-age-proof/${PLAYER}/abc.pdf`;

function record(over: Record<string, unknown> = {}) {
  return {
    id: 'rec1',
    mediaId: PLAYER,
    uploaderId: 'user-1',
    postId: null,
    reportId: null,
    kind: 'tournament_age_proof',
    reason: 'staff-only',
    uploaderCountry: 'GB',
    uploaderIsMinor: true,
    status: 'set_aside',
    setAsideByAdminId: 'a1',
    setAsideAt: NOW,
    preserveUntil: new Date(NOW.getTime() + 365 * 24 * 3600 * 1000),
    decidedByAdminId: null,
    decidedAt: null,
    bodyKey: null,
    bodyOther: null,
    reference: null,
    filedAt: null,
    note: null,
    notFiledReason: null,
    ...over,
  };
}

function build(opts: { vetted?: boolean } = {}) {
  const tx = {
    suspectedIllegalMedia: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn().mockResolvedValue(record({ status: 'filed' })),
    },
    adminActionLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const prisma = {
    adminUser: { findUnique: jest.fn().mockResolvedValue({ childSafetyVetted: opts.vetted ?? true }) },
    adminActionLog: { create: jest.fn().mockResolvedValue({}) },
    suspectedIllegalMedia: {
      findUnique: jest.fn().mockResolvedValue(record()),
      findMany: jest.fn().mockResolvedValue([record()]),
    },
    // The age-proof record has NO PostMedia row: if the service looked one up it would find nothing and show no link.
    postMedia: { findUnique: jest.fn().mockResolvedValue(null), findFirst: jest.fn().mockResolvedValue(null) },
    $transaction: jest.fn(async (fn: (t: unknown) => unknown) => fn(tx)),
  };
  const mediaReview = { viewLinkForObject: jest.fn().mockResolvedValue({ url: 'https://signed.example/age-proof', expiresAt: NOW }) };
  const service = new SuspectedIllegalMediaService(
    prisma as never,
    {} as never,
    mediaReview as never,
    { suspectedMediaPreserveDays: 365 } as never,
    { now: () => NOW },
  );
  return { service, prisma, tx, mediaReview };
}

async function outcome(p: Promise<unknown>): Promise<{ status: number; code?: string }> {
  try {
    await p;
    return { status: 200 };
  } catch (e) {
    if (e instanceof HttpException) return { status: e.getStatus(), code: (e.getResponse() as { code?: string }).code };
    throw e;
  }
}

describe('the existing suspected-illegal routes on a tournament age-proof record', () => {
  it('the list returns it, with the suggested bodies for its country snapshot', async () => {
    const h = build();
    const page = await h.service.list({}, 'a1');
    expect(page.items).toEqual([expect.objectContaining({ id: 'rec1', kind: 'tournament_age_proof', mediaId: PLAYER })]);
    expect(page.items[0]).toHaveProperty('suggestedBodies');
  });

  it('the detail opens it with a signed link built from the record’s own objectKey, and never reads a PostMedia row', async () => {
    const h = build();
    h.prisma.suspectedIllegalMedia.findUnique
      .mockResolvedValueOnce(record())
      .mockResolvedValueOnce({ objectKey: KEY });
    const detail = await h.service.get('rec1', 'a1');
    expect(h.mediaReview.viewLinkForObject).toHaveBeenCalledWith(KEY);
    expect(h.prisma.postMedia.findUnique).not.toHaveBeenCalled();
    expect(detail).toMatchObject({ id: 'rec1', kind: 'tournament_age_proof', viewUrl: 'https://signed.example/age-proof' });
    // One evidence row for the link issued: the registered player as the target, no notes.
    expect(h.prisma.adminActionLog.create).toHaveBeenCalledTimes(1);
    expect(h.prisma.adminActionLog.create).toHaveBeenCalledWith({
      data: { adminId: 'a1', action: 'media.suspected_illegal_evidence_viewed', targetType: 'tournament_player', targetId: PLAYER, notes: null },
    });
  });

  it('the file is still there after the registration row is gone: the record alone names it', async () => {
    const h = build();
    h.prisma.suspectedIllegalMedia.findUnique.mockResolvedValueOnce(record()).mockResolvedValueOnce({ objectKey: KEY });
    // No TournamentPlayer lookup of any kind is needed (the mock has no such table).
    await expect(h.service.get('rec1', 'a1')).resolves.toMatchObject({ viewUrl: expect.any(String) });
  });

  it.each([
    ['list', (h: ReturnType<typeof build>) => h.service.list({}, 'a1')],
    ['get', (h: ReturnType<typeof build>) => h.service.get('rec1', 'a1')],
    ['filed', (h: ReturnType<typeof build>) => h.service.recordFiled('rec1', 'a1', { bodyKey: 'x', reference: 'ref' } as never)],
    ['not-filed', (h: ReturnType<typeof build>) => h.service.recordNotFiled('rec1', 'a1', { reason: 'a reason of ten or more' } as never)],
  ])('%s is refused for an unvetted admin with the coded 403', async (_n, run) => {
    const h = build({ vetted: false });
    expect(await outcome(run(h))).toEqual({ status: 403, code: 'child_safety_vetting_required' });
  });

  it('"filed" records the filing and writes its audit row on the registration, with no reference or note in it', async () => {
    const h = build();
    await h.service.recordFiled('rec1', 'a1', { bodyKey: 'some-body', reference: 'SECRET-REF-123', note: 'secret note' } as never);
    const audit = h.tx.adminActionLog.create.mock.calls[0][0].data;
    expect(audit).toMatchObject({
      action: 'media.suspected_illegal_filed',
      targetType: 'tournament_player',
      targetId: PLAYER,
      notes: 'record=rec1; body=some-body',
    });
    expect(JSON.stringify(audit)).not.toMatch(/SECRET-REF|secret note/);
  });

  it('"not filed" works the same way', async () => {
    const h = build();
    h.tx.suspectedIllegalMedia.findUniqueOrThrow.mockResolvedValue(record({ status: 'not_filed' }));
    await h.service.recordNotFiled('rec1', 'a1', { reason: 'not illegal on a second look' } as never);
    expect(h.tx.adminActionLog.create.mock.calls[0][0].data).toMatchObject({
      action: 'media.suspected_illegal_not_filed',
      targetType: 'tournament_player',
      targetId: PLAYER,
    });
  });

  it('a decided record cannot be decided again (409)', async () => {
    const h = build();
    h.tx.suspectedIllegalMedia.updateMany.mockResolvedValue({ count: 0 });
    h.tx.suspectedIllegalMedia.findUnique.mockResolvedValue({ id: 'rec1' });
    expect(await outcome(h.service.recordNotFiled('rec1', 'a1', { reason: 'not illegal on a second look' } as never))).toEqual({
      status: 409,
      code: 'suspected_illegal_already_decided',
    });
  });
});
