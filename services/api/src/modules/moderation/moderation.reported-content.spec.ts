import { ServiceUnavailableException } from '@nestjs/common';
import { ModerationService } from './moderation.service';

// Decision Log #1063: the single-report read carries the reported post or comment, so a moderator can judge it.

const WHEN = new Date('2026-12-30T10:00:00.000Z');
const AUTHOR = { id: 'u-author', isMinor: false, username: 'ada_9', displayName: 'Ada' };
const POST = { id: 'post-1', createdAt: WHEN, contentText: 'What was said', removedByModerationAt: null, author: AUTHOR };
const FILE = { id: 'm-1', kind: 'image', status: 'approved', publishedAt: null, publicKey: null, privateKey: 'private/post-1/a.jpg' };

function build(opts: { targetType?: string; post?: unknown; comment?: unknown; vetted?: boolean; files?: unknown[]; setAside?: string[]; storage?: jest.Mock } = {}) {
  const prisma = {
    report: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'report-1', targetType: opts.targetType ?? 'post', targetId: 'target-1', status: 'open', concernsMinor: false, appealRecordedByAdminId: null,
      }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    adminUser: { findUnique: jest.fn().mockResolvedValue({ childSafetyVetted: opts.vetted ?? false }) },
    post: { findUnique: jest.fn().mockResolvedValue('post' in opts ? opts.post : POST) },
    comment: { findUnique: jest.fn().mockResolvedValue(opts.comment ?? null) },
    postMedia: { findMany: jest.fn().mockResolvedValue(opts.files ?? [FILE]) },
    mediaReviewDecision: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const createDownloadUrl = opts.storage ?? jest.fn().mockResolvedValue('https://signed/a.jpg');
  const none = {} as never;
  const service = new ModerationService(prisma as never, none, none, none, none, none);
  Object.assign(service, { directStorage: { createDownloadUrl } });
  return { service, prisma, createDownloadUrl };
}

jest.mock('../admin-media-review/set-aside-media.util', () => ({ setAsidePostMediaIds: jest.fn().mockResolvedValue(['evidence-1']) }));

describe('getReportById: a reported post', () => {
  it('carries the text, the author and signed links, and leaves out deleted and set-aside files', async () => {
    const { service, prisma, createDownloadUrl } = build();
    const { reportedPost } = await service.getReportById('report-1', 'admin-1');
    expect(reportedPost).toMatchObject({
      id: 'post-1',
      contentText: 'What was said',
      author: { id: 'u-author', publicName: 'ada_9' },
      mediaHidden: false,
      media: [{ id: 'm-1', kind: 'image', status: 'approved', viewUrl: 'https://signed/a.jpg' }],
    });
    expect(JSON.stringify(reportedPost)).not.toContain('isMinor');
    expect(JSON.stringify(reportedPost)).not.toContain('private/post-1');
    expect(createDownloadUrl).toHaveBeenCalledWith('private/post-1/a.jpg', expect.any(Number));
    expect(prisma.postMedia.findMany.mock.calls[0][0].where).toEqual({
      postId: 'target-1', uploadState: 'ready', deletedByModerationAt: null, removedByUserAt: null, id: { notIn: ['evidence-1'] },
    });
  });

  it("hides an under-18 author's files from an admin who is not child-safety vetted, without reading them", async () => {
    const { service, prisma, createDownloadUrl } = build({ post: { ...POST, author: { ...AUTHOR, isMinor: true } } });
    const { reportedPost } = await service.getReportById('report-1', 'admin-1');
    expect(reportedPost).toMatchObject({ contentText: 'What was said', media: [], mediaHidden: true });
    expect(prisma.postMedia.findMany).not.toHaveBeenCalled();
    expect(createDownloadUrl).not.toHaveBeenCalled();
  });

  it("shows an under-18 author's files to a vetted admin", async () => {
    const { service } = build({ vetted: true, post: { ...POST, author: { ...AUTHOR, isMinor: true } } });
    const { reportedPost } = await service.getReportById('report-1', 'admin-1');
    expect(reportedPost).toMatchObject({ mediaHidden: false });
    expect(reportedPost!.media).toHaveLength(1);
  });

  it('still gives the text when the file store is down', async () => {
    const { service } = build({ storage: jest.fn().mockRejectedValue(new ServiceUnavailableException()) });
    const { reportedPost } = await service.getReportById('report-1', 'admin-1');
    expect(reportedPost!.contentText).toBe('What was said');
    expect(reportedPost!.media[0].viewUrl).toBeNull();
  });

  it('is null when the post is gone', async () => {
    expect((await build({ post: null }).service.getReportById('report-1', 'admin-1')).reportedPost).toBeNull();
  });
});

describe('getReportById: a reported comment', () => {
  it('carries the comment and the post it was written under', async () => {
    const { service, prisma } = build({
      targetType: 'comment',
      comment: { id: 'c-1', createdAt: WHEN, contentText: 'Rude reply', removedByModerationAt: null, author: AUTHOR, post: { id: 'post-1', contentText: 'Original', author: { username: 'bo_1', displayName: 'Bo' } } },
    });
    const detail = await service.getReportById('report-1', 'admin-1');
    expect(detail.reportedComment).toMatchObject({ contentText: 'Rude reply', author: { publicName: 'ada_9' }, post: { contentText: 'Original', author: { publicName: 'bo_1' } } });
    expect('reportedPost' in detail).toBe(false);
    expect(prisma.post.findUnique).not.toHaveBeenCalled();
  });

  it('is null when the comment is gone', async () => {
    expect((await build({ targetType: 'comment' }).service.getReportById('report-1', 'admin-1')).reportedComment).toBeNull();
  });
});
