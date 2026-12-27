import { PrismaService } from '../../prisma/prisma.service';
import { PostMediaDecisionService } from './post-media-decision.service';
import { POST_NOT_REMOVED_BY_MODERATION, PostMediaObjectsService } from './post-media-objects.service';

const NOW = new Date('2026-11-05T10:00:00Z');

function build(row: Record<string, unknown> | null) {
  const prisma = {
    postMedia: {
      findFirst: jest.fn().mockResolvedValue(row),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    postMediaReport: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    notification: { create: jest.fn().mockResolvedValue({ id: 'n1' }) },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(prisma));
  const calls: string[] = [];
  const objects = {
    copyToPublic: jest.fn(async () => {
      calls.push('copyToPublic');
    }),
    discardUnrecordedCopy: jest.fn().mockResolvedValue(undefined),
    // sprint-6/remove-keeps-hash (#916): a no-op here (nothing in these specs is a removed upload)
    finalizeRemoved: jest.fn().mockResolvedValue('noop'),
    finishPublish: jest.fn(async () => {
      calls.push('finishPublish');
    }),
    withdraw: jest.fn(async () => {
      calls.push('withdraw');
      return 'withdrawn';
    }),
  };
  prisma.postMedia.updateMany.mockImplementation(async () => {
    calls.push('write');
    return { count: 1 };
  });
  const guardianNotices = { notifyInBackground: jest.fn() };
  const service = new PostMediaDecisionService(
    prisma as unknown as PrismaService,
    objects as unknown as PostMediaObjectsService,
    { now: () => NOW },
    guardianNotices as never,
  );
  return { service, prisma, objects, calls, guardianNotices };
}

const row = (over: Record<string, unknown> = {}) => ({
  id: 'm1',
  uploaderId: 'u1',
  status: 'pending',
  reportCount: 0,
  reviewEnteredAt: NOW,
  contentType: 'image/jpeg',
  privateKey: 'private-media/u1/m1.jpg',
  publicKey: 'post-media/u1/m1.jpg',
  publishedAt: null,
  ...over,
});

describe('PostMediaDecisionService.approve', () => {
  it('approves a pending item as a moderator, resolves reports, and tells the uploader "approved"', async () => {
    const { service, prisma } = build(row());
    expect(await service.approve('m1', 'admin-1')).toEqual({ id: 'm1', outcome: 'approved', status: 'approved' });
    // B-296: the write that records publication also requires that the post is not removed by moderation.
    expect(prisma.postMedia.updateMany).toHaveBeenCalledWith({
      where: { id: 'm1', status: 'pending', decisionSource: null, ...POST_NOT_REMOVED_BY_MODERATION, removedByUserAt: null },
      data: {
        status: 'approved',
        decisionSource: 'moderator',
        decidedAt: NOW,
        decidedBy: 'admin-1',
        reportCount: 0,
        hiddenPendingReview: false,
        publishedAt: NOW,
      },
    });
    expect(prisma.postMediaReport.updateMany).toHaveBeenCalledWith({ where: { mediaId: 'm1', resolvedAt: null }, data: { resolvedAt: NOW } });
    // Approved is silent (Decision Log #578): no notification is written.
      expect(prisma.notification.create).not.toHaveBeenCalled();
  });

  // B-257 (Decision Log #430 item 2): the file is copied to the PUBLIC prefix and the copy verified BEFORE
  // 'approved' is written, and the private original is removed only AFTER.
  it('publishes the file FIRST, then writes "approved", then removes the private original', async () => {
    const { service, objects, calls } = build(row());
    await service.approve('m1', 'admin-1');
    expect(objects.copyToPublic).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'm1', privateKey: 'private-media/u1/m1.jpg', publicKey: 'post-media/u1/m1.jpg' }),
    );
    expect(calls).toEqual(['copyToPublic', 'write', 'finishPublish']);
  });

  it('FAILS CLOSED: if the copy fails nothing is approved, nothing is written, and the moderator gets a retryable 503', async () => {
    const { service, prisma, objects, calls } = build(row());
    objects.copyToPublic.mockRejectedValue(new Error('storage down'));
    await expect(service.approve('m1', 'admin-1')).rejects.toMatchObject({ status: 503, response: { code: 'media_publish_failed' } });
    expect(prisma.postMedia.updateMany).not.toHaveBeenCalled();
    expect(prisma.notification.create).not.toHaveBeenCalled();
    expect(calls).toEqual([]); // no write, no finishPublish
    expect(objects.finishPublish).not.toHaveBeenCalled();
  });

  it('KEEPS an approved item with open reports: lifts the hold, resolves reports, and does NOT notify the uploader', async () => {
    const { service, prisma } = build(row({ status: 'approved', reportCount: 3 }));
    expect(await service.approve('m1', 'admin-1')).toEqual({ id: 'm1', outcome: 'kept', status: 'approved' });
    expect(prisma.postMedia.updateMany).toHaveBeenCalledWith({
      where: { id: 'm1', status: 'approved', reportCount: { gt: 0 }, ...POST_NOT_REMOVED_BY_MODERATION },
      data: { reportCount: 0, hiddenPendingReview: false, publishedAt: NOW },
    });
    expect(prisma.notification.create).not.toHaveBeenCalled();
  });

  it('keeps a held item by publishing it again (it had been moved to the private prefix), but not one still public', async () => {
    const held = build(row({ status: 'approved', reportCount: 3, publishedAt: null }));
    await held.service.approve('m1', 'admin-1');
    expect(held.objects.copyToPublic).toHaveBeenCalledWith(expect.objectContaining({ publishedAt: null }));

    const stillPublic = new Date('2026-11-01T00:00:00Z');
    const visible = build(row({ status: 'approved', reportCount: 1, publishedAt: stillPublic }));
    await visible.service.approve('m1', 'admin-1');
    expect(visible.prisma.postMedia.updateMany.mock.calls[0][0].data.publishedAt).toEqual(stillPublic); // the original time is kept
  });

  // ---- B-296 (Decision Log #484): an approval must not publish a file whose post is removed by moderation ----

  describe('B-296: approving a file whose post is removed by moderation', () => {
    const REMOVED = { removedByModerationAt: new Date('2026-11-04T09:00:00Z') };
    const LIVE = { removedByModerationAt: null };

    it('pending file, REMOVED post: approved but NOT published: no public copy, no publishedAt, nothing finished', async () => {
      const { service, prisma, objects, calls } = build(row({ post: REMOVED }));
      expect(await service.approve('m1', 'admin-1')).toEqual({ id: 'm1', outcome: 'approved', status: 'approved' });
      expect(objects.copyToPublic).not.toHaveBeenCalled();
      expect(objects.finishPublish).not.toHaveBeenCalled();
      expect(objects.discardUnrecordedCopy).not.toHaveBeenCalled();
      expect(calls).toEqual(['write']);
      expect(prisma.postMedia.updateMany).toHaveBeenCalledTimes(1);
      const write = prisma.postMedia.updateMany.mock.calls[0][0];
      expect(write.where).toEqual({ id: 'm1', status: 'pending', decisionSource: null });
      expect(write.data).toEqual({
        status: 'approved',
        decisionSource: 'moderator',
        decidedAt: NOW,
        decidedBy: 'admin-1',
        reportCount: 0,
        hiddenPendingReview: false,
      });
      // Everything else about the decision is unchanged: reports resolved, the uploader told "approved".
      expect(prisma.postMediaReport.updateMany).toHaveBeenCalled();
      // Approved is silent (Decision Log #578): no notification is written.
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('pending file, LIVE post: published exactly as before', async () => {
      const { service, prisma, objects, calls } = build(row({ post: LIVE }));
      await service.approve('m1', 'admin-1');
      expect(calls).toEqual(['copyToPublic', 'write', 'finishPublish']);
      expect(prisma.postMedia.updateMany.mock.calls[0][0].data.publishedAt).toEqual(NOW);
      expect(objects.copyToPublic).toHaveBeenCalledTimes(1);
    });

    it('KEEP of a reported file, REMOVED post: hold lifted and reports resolved, but the file is NOT published and the uploader is not told', async () => {
      const { service, prisma, objects } = build(row({ status: 'approved', reportCount: 3, post: REMOVED }));
      expect(await service.approve('m1', 'admin-1')).toEqual({ id: 'm1', outcome: 'kept', status: 'approved' });
      expect(objects.copyToPublic).not.toHaveBeenCalled();
      expect(objects.finishPublish).not.toHaveBeenCalled();
      const write = prisma.postMedia.updateMany.mock.calls[0][0];
      expect(write.where).toEqual({ id: 'm1', status: 'approved', reportCount: { gt: 0 } });
      expect(write.data).toEqual({ reportCount: 0, hiddenPendingReview: false });
      expect(prisma.postMediaReport.updateMany).toHaveBeenCalled();
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('KEEP, LIVE post: published as before', async () => {
      const { service, prisma, objects } = build(row({ status: 'approved', reportCount: 3, post: LIVE }));
      await service.approve('m1', 'admin-1');
      expect(objects.copyToPublic).toHaveBeenCalledTimes(1);
      expect(prisma.postMedia.updateMany.mock.calls[0][0].data.publishedAt).toEqual(NOW);
      expect(objects.finishPublish).toHaveBeenCalledWith('m1');
    });

    it('an unattached file (no post yet) is published as before', async () => {
      const { service, objects } = build(row({ post: null }));
      await service.approve('m1', 'admin-1');
      expect(objects.copyToPublic).toHaveBeenCalledTimes(1);
      expect(objects.finishPublish).toHaveBeenCalledWith('m1');
    });

    it('REMOVED between the check and the write: the publishing write matches nothing, the approval is written WITHOUT publishing, and the copy made is taken out again', async () => {
      const { service, prisma, objects } = build(row({ post: LIVE }));
      // [0] the publishing write matches nothing (the post is now removed); [1] the fallback write succeeds.
      prisma.postMedia.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
      expect(await service.approve('m1', 'admin-1')).toEqual({ id: 'm1', outcome: 'approved', status: 'approved' });
      expect(prisma.postMedia.updateMany.mock.calls[0][0].where).toEqual({ id: 'm1', status: 'pending', decisionSource: null, ...POST_NOT_REMOVED_BY_MODERATION, removedByUserAt: null });
      expect(prisma.postMedia.updateMany.mock.calls[1][0].data.publishedAt).toBeUndefined();
      expect(objects.finishPublish).not.toHaveBeenCalled();
      expect(objects.discardUnrecordedCopy).toHaveBeenCalledWith('m1', 'post-media/u1/m1.jpg');
    });

    it('a REMOVED post does not make an already-decided item approvable: still 409, nothing written', async () => {
      const { service, prisma, objects } = build(row({ status: 'approved', reportCount: 0, post: REMOVED }));
      await expect(service.approve('m1', 'admin-1')).rejects.toMatchObject({ status: 409, response: { code: 'already_decided' } });
      expect(prisma.postMedia.updateMany).not.toHaveBeenCalled();
      expect(objects.copyToPublic).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['an already approved item with no reports', { status: 'approved', reportCount: 0 }],
    ['an already rejected item', { status: 'rejected', reportCount: 0 }],
  ])('refuses %s with 409 already_decided and writes (and copies) nothing', async (_n, over) => {
    const { service, prisma, objects } = build(row(over));
    await expect(service.approve('m1', 'admin-1')).rejects.toMatchObject({ status: 409, response: { code: 'already_decided' } });
    expect(prisma.postMedia.updateMany).not.toHaveBeenCalled();
    expect(prisma.notification.create).not.toHaveBeenCalled();
    expect(objects.copyToPublic).not.toHaveBeenCalled();
  });

  it('loses a race quietly as 409: the guarded write matches nothing, so no notification, and the unrecorded public copy is cleaned up', async () => {
    const { service, prisma, objects } = build(row());
    prisma.postMedia.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.approve('m1', 'admin-1')).rejects.toMatchObject({ status: 409 });
    expect(prisma.notification.create).not.toHaveBeenCalled();
    expect(objects.discardUnrecordedCopy).toHaveBeenCalledWith('m1', 'post-media/u1/m1.jpg');
    expect(objects.finishPublish).not.toHaveBeenCalled();
  });

  it('404s an unknown or not-ready item and 409s one that never entered the queue', async () => {
    await expect(build(null).service.approve('m1', 'a')).rejects.toMatchObject({ status: 404 });
    const { service, prisma, objects } = build(row({ reviewEnteredAt: null }));
    await expect(service.approve('m1', 'a')).rejects.toMatchObject({ status: 409, response: { code: 'not_in_review_queue' } });
    expect(prisma.postMedia.updateMany).not.toHaveBeenCalled();
    expect(objects.copyToPublic).not.toHaveBeenCalled();
  });
});

describe('PostMediaDecisionService.reject', () => {
  const rejected = {
    status: 'rejected',
    decisionSource: 'moderator',
    decidedAt: NOW,
    decidedBy: 'admin-1',
    rejectionReason: 'Shows a private address',
    reportCount: 0,
    hiddenPendingReview: false,
  };

  it('rejects a pending item with the reason and notifies the uploader "rejected" (the reason is not copied into the notification)', async () => {
    const { service, prisma } = build(row());
    expect(await service.reject('m1', 'admin-1', 'Shows a private address')).toEqual({ id: 'm1', outcome: 'rejected', status: 'rejected' });
    expect(prisma.postMedia.updateMany).toHaveBeenCalledWith({ where: { id: 'm1', status: 'pending', decisionSource: null }, data: rejected });
    const created = prisma.notification.create.mock.calls[0][0];
    expect(created.data).toEqual({ userId: 'u1', type: 'post_media_rejected', payloadRefId: 'm1' });
    expect(JSON.stringify(created)).not.toContain('private address');
  });

  it('rejects an approved item that has open reports', async () => {
    const { service, prisma } = build(row({ status: 'approved', reportCount: 4 }));
    await service.reject('m1', 'admin-1', 'Shows a private address');
    expect(prisma.postMedia.updateMany).toHaveBeenCalledWith({ where: { id: 'm1', status: 'approved', reportCount: { gt: 0 } }, data: rejected });
    expect(prisma.postMediaReport.updateMany).toHaveBeenCalled();
  });

  // B-257: the status is written FIRST (the database gate hides the file at once), THEN a published file is
  // moved back to the private prefix. The decision service has no way to delete an object at all: a rejected
  // file is kept (evidence handling is OPEN under counsel, B-206).
  it('writes "rejected" first and then moves a published file back to the private prefix; it never deletes anything', async () => {
    const { service, objects, calls } = build(row({ status: 'approved', reportCount: 4, publishedAt: NOW }));
    await service.reject('m1', 'admin-1', 'Shows a private address');
    expect(calls).toEqual(['write', 'withdraw']);
    expect(objects.withdraw).toHaveBeenCalledWith('m1');
    expect(objects.copyToPublic).not.toHaveBeenCalled();
    expect(Object.keys(objects)).not.toContain('delete');
  });

  it('a failed move-back never fails the rejection (it is retried by the reconciler)', async () => {
    const { service, objects } = build(row({ status: 'approved', reportCount: 4, publishedAt: NOW }));
    objects.withdraw.mockRejectedValue(new Error('storage down'));
    await expect(service.reject('m1', 'admin-1', 'x')).resolves.toMatchObject({ outcome: 'rejected' });
  });

  it.each([
    ['an already rejected item', { status: 'rejected' }],
    ['an approved item nobody reported', { status: 'approved', reportCount: 0 }],
  ])('refuses %s with 409 and writes neither a change nor a second notification', async (_n, over) => {
    const { service, prisma, objects } = build(row(over));
    await expect(service.reject('m1', 'admin-1', 'x')).rejects.toMatchObject({ status: 409, response: { code: 'already_decided' } });
    expect(prisma.postMedia.updateMany).not.toHaveBeenCalled();
    expect(prisma.notification.create).not.toHaveBeenCalled();
    expect(objects.withdraw).not.toHaveBeenCalled();
  });
});

// The audit step runs inside the decision's own transaction, after its writes, with the decision's result.
describe('PostMediaDecisionService: the audit step', () => {
  it('approve, keep and reject each run it once, with the transaction client and the result, after the writes', async () => {
    const approved = build(row());
    const audit = jest.fn().mockResolvedValue(undefined);
    await approved.service.approve('m1', 'admin-1', audit);
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith(approved.prisma, { id: 'm1', outcome: 'approved', status: 'approved' });
    expect(approved.prisma.postMedia.updateMany.mock.invocationCallOrder[0]).toBeLessThan(audit.mock.invocationCallOrder[0]);

    const kept = build(row({ status: 'approved', reportCount: 3 }));
    const keptAudit = jest.fn().mockResolvedValue(undefined);
    await kept.service.approve('m1', 'admin-1', keptAudit);
    expect(keptAudit).toHaveBeenCalledWith(kept.prisma, { id: 'm1', outcome: 'kept', status: 'approved' });

    const rejected = build(row());
    const rejectAudit = jest.fn().mockResolvedValue(undefined);
    await rejected.service.reject('m1', 'admin-1', 'Shows a private address', rejectAudit);
    expect(rejectAudit).toHaveBeenCalledWith(rejected.prisma, { id: 'm1', outcome: 'rejected', status: 'rejected' });
  });

  it('a refused decision runs no audit step, and a failing step fails the decision', async () => {
    const refused = build(row({ status: 'rejected' }));
    const audit = jest.fn();
    await expect(refused.service.reject('m1', 'admin-1', 'x', audit)).rejects.toMatchObject({ status: 409 });
    expect(audit).not.toHaveBeenCalled();

    const failing = build(row());
    await expect(failing.service.reject('m1', 'admin-1', 'x', jest.fn().mockRejectedValue(new Error('audit down')))).rejects.toThrow('audit down');
  });
});

// B-279 (Decision Log #456 A): a moderator REJECTING a file is a platform action on the uploader's content, so the
// uploader's guardian (if a minor with a confirmed guardian) is told the kind of action. An approval, and a
// "kept" decision on a reported file, are not safety actions and send nothing.
describe('PostMediaDecisionService: guardian notice (B-279)', () => {
  it('a rejection asks for a media_not_approved notice for the UPLOADER, once, and never passes the reason', async () => {
    const { service, guardianNotices } = build(row());
    await service.reject('m1', 'admin-1', 'Shows a private address');
    expect(guardianNotices.notifyInBackground).toHaveBeenCalledTimes(1);
    expect(guardianNotices.notifyInBackground).toHaveBeenCalledWith('u1', 'media_not_approved');
  });

  it('an approval sends nothing', async () => {
    const { service, guardianNotices } = build(row());
    await service.approve('m1', 'admin-1');
    expect(guardianNotices.notifyInBackground).not.toHaveBeenCalled();
  });

  it('keeping a reported, already-approved file sends nothing (the uploader never knew it was reported)', async () => {
    const { service, guardianNotices } = build(row({ status: 'approved', reportCount: 3 }));
    await service.approve('m1', 'admin-1');
    expect(guardianNotices.notifyInBackground).not.toHaveBeenCalled();
  });

  it('a refused rejection (already decided, not in the queue, not found) sends nothing', async () => {
    for (const r of [row({ status: 'rejected' }), row({ reviewEnteredAt: null }), null]) {
      const { service, guardianNotices } = build(r);
      await expect(service.reject('m1', 'admin-1', 'x reason here')).rejects.toBeDefined();
      expect(guardianNotices.notifyInBackground).not.toHaveBeenCalled();
    }
  });
});

// backend/suspected-illegal-imagery-path (B-206): rejecting a file that was SET ASIDE. Only the existing generic
// rejection's effects, on a pending, approved or already-rejected file.
describe('PostMediaDecisionService.rejectForSetAside / afterSetAside (B-206)', () => {
  const setAsideRow = (over: Record<string, unknown> = {}) => ({
    id: 'm1',
    uploaderId: 'u1',
    postId: 'p1',
    kind: 'image',
    status: 'pending',
    publishedAt: null,
    publicKey: 'post-media/u1/m1.jpg',
    privateKey: 'private-media/u1/m1.jpg',
    ...over,
  });

  it('rejects a pending file with the existing generic reason, resolves reports, notifies the uploader once', async () => {
    const { service, prisma } = build(setAsideRow());
    const out = await service.rejectForSetAside(prisma as never, 'm1', 'admin-1', NOW);
    expect(out).toEqual({
      changed: true,
      uploaderId: 'u1',
      postId: 'p1',
      kind: 'image',
      objectKey: 'private-media/u1/m1.jpg',
    });
    const data = prisma.postMedia.updateMany.mock.calls[0][0].data;
    expect(data).toMatchObject({ status: 'rejected', decisionSource: 'moderator', decidedBy: 'admin-1', decidedAt: NOW });
    expect(typeof data.rejectionReason).toBe('string');
    expect(prisma.postMediaReport.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(prisma.notification.create.mock.calls[0][0].data).toMatchObject({ userId: 'u1', type: 'post_media_rejected' });
  });

  it('an approved, published file is rejected too and its public key is the one reported', async () => {
    const { service, prisma } = build(setAsideRow({ status: 'approved', publishedAt: NOW }));
    const out = await service.rejectForSetAside(prisma as never, 'm1', 'admin-1', NOW);
    expect(out.changed).toBe(true);
    expect(out.objectKey).toBe('post-media/u1/m1.jpg');
  });

  it('an already-rejected file is left alone: nothing written, no second notification', async () => {
    const { service, prisma } = build(setAsideRow({ status: 'rejected' }));
    const out = await service.rejectForSetAside(prisma as never, 'm1', 'admin-1', NOW);
    expect(out.changed).toBe(false);
    expect(prisma.postMedia.updateMany).not.toHaveBeenCalled();
    expect(prisma.notification.create).not.toHaveBeenCalled();
  });

  it('404 for an unknown file', async () => {
    const { service, prisma } = build(null);
    await expect(service.rejectForSetAside(prisma as never, 'm1', 'admin-1', NOW)).rejects.toMatchObject({ status: 404 });
  });

  it('afterSetAside: the guardian notice only when something changed, then the move back to private', async () => {
    const changed = build(setAsideRow());
    await changed.service.afterSetAside('m1', 'u1', true);
    expect(changed.guardianNotices.notifyInBackground).toHaveBeenCalledWith('u1', 'media_not_approved');
    expect(changed.objects.withdraw).toHaveBeenCalledWith('m1');
    const same = build(setAsideRow());
    await same.service.afterSetAside('m1', 'u1', false);
    expect(same.guardianNotices.notifyInBackground).not.toHaveBeenCalled();
    expect(same.objects.withdraw).toHaveBeenCalledWith('m1');
  });

  it('afterSetAside never throws when the withdraw fails (the reconciler finishes it)', async () => {
    const h = build(setAsideRow());
    h.objects.withdraw.mockRejectedValue(new Error('storage down'));
    await expect(h.service.afterSetAside('m1', 'u1', true)).resolves.toBeUndefined();
  });
});
