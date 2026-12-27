import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { AdminActionLogService } from '../admin-action-log/admin-action-log.service';
import { PostMediaConfig } from '../post-media/post-media.config';
import { PostMediaDecisionService } from '../post-media/post-media-decision.service';
import { AdminMediaReviewService } from './admin-media-review.service';
import { ProfileImageReviewService, ProfileQueueRow } from './profile-image-review.service';

// A signed link to a child's picture or video, or to suspected-illegal evidence, is recorded: one row per link issued,
// no notes, written before the link leaves the server. A link to an adult's ordinary item writes nothing.

const NOW = new Date('2026-11-05T10:00:00Z');
const OWNER = '9c776b8d-c69f-4862-b8cc-ae7c660cf951';
const PROFILE_ID = `avatar:${OWNER}:f-avatar.jpg`;

const dbRow = (id: string, isMinor: boolean) => ({
  id,
  sequence: 10,
  kind: 'image',
  contentType: 'image/jpeg',
  byteSize: 1234,
  durationSeconds: null,
  status: 'pending',
  decisionSource: null,
  decidedAt: null,
  rejectionReason: null,
  checkLabels: [],
  privateKey: `private-media/u1/${id}.jpg`,
  publishedAt: null,
  publicKey: `post-media/u1/${id}.jpg`,
  postId: null,
  confirmedAt: new Date('2026-11-05T09:00:00Z'),
  createdAt: new Date('2026-11-05T08:59:00Z'),
  reviewEnteredAt: new Date('2026-11-05T09:05:00Z'),
  reviewEntrySource: 'auto_check',
  reportCount: 0,
  hiddenPendingReview: false,
  uploader: { id: 'u1', username: 'ada_l', displayName: 'Ada', isMinor },
  _count: { reports: 0 },
  reports: [],
});

function build(opts: { vetted?: boolean; setAside?: string[]; minorProfileOwners?: string[]; noLinks?: boolean; profileNoLink?: boolean } = {}) {
  const prisma = {
    postMedia: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn(), count: jest.fn().mockResolvedValue(0) },
    adminUser: { findUnique: jest.fn().mockResolvedValue({ childSafetyVetted: opts.vetted ?? true }) },
    postMediaReport: { groupBy: jest.fn().mockResolvedValue([]) },
    adminActionLog: { count: jest.fn().mockResolvedValue(0) },
    suspectedIllegalMedia: {
      findUnique: jest.fn(async ({ where }: { where: { mediaId: string } }) =>
        (opts.setAside ?? []).includes(where.mediaId) ? { id: 'rec-1', status: 'set_aside' } : null,
      ),
      findMany: jest.fn(async ({ where }: { where: { mediaId: { in: string[] } } }) =>
        where.mediaId.in.filter((m) => (opts.setAside ?? []).includes(m)).map((mediaId) => ({ mediaId })),
      ),
    },
    user: {
      findMany: jest.fn(async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in.filter((u) => (opts.minorProfileOwners ?? []).includes(u)).map((id) => ({ id })),
      ),
    },
  };
  const storage = {
    createDownloadUrl: jest.fn(async (key: string) => {
      if (opts.noLinks) throw new ServiceUnavailableException('storage down');
      return `https://view.test/${key}`;
    }),
  };
  const actionLog = { record: jest.fn().mockResolvedValue({}), recordReads: jest.fn().mockResolvedValue(undefined) };
  const profileImages = {
    listCandidates: jest.fn().mockResolvedValue([] as ProfileQueueRow[]),
    toItems: jest.fn(async (rows: ProfileQueueRow[]) =>
      rows.map((r) => ({ id: `${r.kind}:${r.userId}:f-${r.kind}.jpg`, type: 'profile_avatar', viewUrl: opts.profileNoLink ? null : 'https://view.test/p' })),
    ),
    get: jest.fn(async () => ({ id: PROFILE_ID, viewUrl: opts.profileNoLink ? null : 'https://view.test/p' })),
  };
  const service = new AdminMediaReviewService(
    prisma as unknown as PrismaService,
    storage as unknown as DirectUploadStorageService,
    { approve: jest.fn(), reject: jest.fn() } as unknown as PostMediaDecisionService,
    actionLog as unknown as AdminActionLogService,
    new PostMediaConfig(new ConfigService({})),
    { now: () => NOW },
    profileImages as unknown as ProfileImageReviewService,
  );
  return { service, prisma, actionLog, profileImages };
}

const EVIDENCE = 'media.suspected_illegal_evidence_viewed';
const MINOR = 'media.minor_media_viewed';

describe('media review: the list records the links it issues', () => {
  it('an adult\'s ordinary item writes no row', async () => {
    const { service, prisma, actionLog } = build();
    prisma.postMedia.findMany.mockResolvedValue([dbRow('m1', false)]);
    await service.list({}, 'a1');
    expect(actionLog.recordReads).not.toHaveBeenCalled();
  });

  it('a minor\'s item writes one minor-media row per link, with the media as the target and no notes', async () => {
    const { service, prisma, actionLog } = build();
    prisma.postMedia.findMany.mockResolvedValue([dbRow('m1', true), dbRow('m2', true), dbRow('m3', false)]);
    await service.list({}, 'a1');
    expect(actionLog.recordReads).toHaveBeenCalledTimes(1);
    const [adminId, action, targets] = actionLog.recordReads.mock.calls[0];
    expect(adminId).toBe('a1');
    expect(action).toBe(MINOR);
    expect(targets.map((t: { targetType: string; targetId: string }) => [t.targetType, t.targetId])).toEqual([
      ['post_media', 'm1'],
      ['post_media', 'm2'],
    ]);
    expect(actionLog.recordReads.mock.calls[0]).toHaveLength(3);
  });

  it('a set-aside item is the evidence row (not also a minor row), whoever uploaded it', async () => {
    const { service, prisma, actionLog } = build({ setAside: ['m1', 'm2'] });
    prisma.postMedia.findMany.mockResolvedValue([dbRow('m1', true), dbRow('m2', false), dbRow('m3', true)]);
    await service.list({}, 'a1');
    const byAction = Object.fromEntries(
      actionLog.recordReads.mock.calls.map((c) => [c[1], c[2].map((t: { targetId: string }) => t.targetId)]),
    );
    expect(byAction).toEqual({ [EVIDENCE]: ['m1', 'm2'], [MINOR]: ['m3'] });
  });

  it('an item with no link (storage outage) writes nothing', async () => {
    const { service, prisma, actionLog } = build({ noLinks: true });
    prisma.postMedia.findMany.mockResolvedValue([dbRow('m1', true)]);
    await service.list({}, 'a1');
    expect(actionLog.recordReads).not.toHaveBeenCalled();
  });

  it('a profile picture of a minor writes one row with the person as the target', async () => {
    const { service, profileImages, actionLog } = build({ minorProfileOwners: [OWNER] });
    profileImages.listCandidates.mockResolvedValue([{ kind: 'avatar', userId: OWNER, key: 'k', uploadedAt: NOW }]);
    await service.list({}, 'a1');
    expect(actionLog.recordReads).toHaveBeenCalledTimes(1);
    expect(actionLog.recordReads.mock.calls[0][1]).toBe(MINOR);
    expect(actionLog.recordReads.mock.calls[0][2]).toEqual([expect.objectContaining({ targetType: 'profile_image', targetId: OWNER })]);
  });

  it('fails closed: if the rows cannot be written the page is not returned', async () => {
    const { service, prisma, actionLog } = build();
    prisma.postMedia.findMany.mockResolvedValue([dbRow('m1', true)]);
    actionLog.recordReads.mockRejectedValueOnce(new Error('db down'));
    await expect(service.list({}, 'a1')).rejects.toThrow('db down');
  });
});

describe('media review: opening one item records the link it issues', () => {
  it('a minor\'s item: one minor-media row; an adult\'s item: none; each open is its own row', async () => {
    const { service, prisma, actionLog } = build();
    prisma.postMedia.findFirst.mockResolvedValue(dbRow('m1', true));
    await service.get('m1', 'a1');
    await service.get('m1', 'a1');
    expect(actionLog.recordReads).toHaveBeenCalledTimes(2);
    expect(actionLog.recordReads).toHaveBeenCalledWith('a1', MINOR, [expect.objectContaining({ targetType: 'post_media', targetId: 'm1' })]);
    actionLog.recordReads.mockClear();
    prisma.postMedia.findFirst.mockResolvedValue(dbRow('m2', false));
    await service.get('m2', 'a1');
    expect(actionLog.recordReads).not.toHaveBeenCalled();
  });

  it('a set-aside item: one evidence row', async () => {
    const { service, prisma, actionLog } = build({ setAside: ['m1'] });
    prisma.postMedia.findFirst.mockResolvedValue(dbRow('m1', false));
    await service.get('m1', 'a1');
    expect(actionLog.recordReads).toHaveBeenCalledTimes(1);
    expect(actionLog.recordReads).toHaveBeenCalledWith('a1', EVIDENCE, [expect.objectContaining({ targetType: 'post_media', targetId: 'm1' })]);
  });

  it('a set-aside item for an unvetted admin is refused before any link or row', async () => {
    const { service, prisma, actionLog } = build({ setAside: ['m1'], vetted: false });
    prisma.postMedia.findFirst.mockResolvedValue(dbRow('m1', false));
    await expect(service.get('m1', 'a1')).rejects.toMatchObject({ status: 403 });
    expect(actionLog.recordReads).not.toHaveBeenCalled();
  });

  it('a profile picture: a minor\'s writes one row for the person; an adult\'s writes none; evidence wins', async () => {
    const minor = build({ minorProfileOwners: [OWNER] });
    await minor.service.get(PROFILE_ID, 'a1');
    expect(minor.actionLog.recordReads).toHaveBeenCalledWith('a1', MINOR, [expect.objectContaining({ targetType: 'profile_image', targetId: OWNER })]);

    const adult = build();
    await adult.service.get(PROFILE_ID, 'a1');
    expect(adult.actionLog.recordReads).not.toHaveBeenCalled();

    const evidence = build({ setAside: [PROFILE_ID], minorProfileOwners: [OWNER] });
    await evidence.service.get(PROFILE_ID, 'a1');
    expect(evidence.actionLog.recordReads).toHaveBeenCalledTimes(1);
    expect(evidence.actionLog.recordReads).toHaveBeenCalledWith('a1', EVIDENCE, [expect.objectContaining({ targetType: 'profile_image', targetId: OWNER })]);
  });

  it('no link, no row', async () => {
    const { service, actionLog } = build({ profileNoLink: true, minorProfileOwners: [OWNER] });
    await service.get(PROFILE_ID, 'a1');
    expect(actionLog.recordReads).not.toHaveBeenCalled();
  });
});
