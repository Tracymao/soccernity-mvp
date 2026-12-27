import { ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { shouldBePublic } from './post-media-objects.service';
import { currentObjectKey } from './post-media.service';

// backend/media-privacy-vetting-followups (B-257), shared by the feed and the competition reads (R120):
// short-lived signed links to the VIEWER'S OWN files that are not publicly available (pending, held by
// reports, or rejected), so an author can see their own file while it is under review. The uploaderId filter
// is the guard: nobody else's file can be signed here. A storage outage just leaves the links off.
export async function ownMediaViewUrls(
  prisma: Pick<PrismaService, 'postMedia'>,
  storage: DirectUploadStorageService | undefined,
  ttlSeconds: number,
  viewerId: string,
  mediaIds: string[],
): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  if (!storage || mediaIds.length === 0) return links;
  const rows = await prisma.postMedia.findMany({
    // A removed file (held, or kept as a hash record) is never shown to its uploader again (#916).
    where: { id: { in: mediaIds }, uploaderId: viewerId, uploadState: 'ready', removedByUserAt: null },
    select: { id: true, status: true, hiddenPendingReview: true, publishedAt: true, publicKey: true, privateKey: true },
  });
  for (const r of rows) {
    if (shouldBePublic(r)) continue; // public: the author reads it from mediaUrls like everyone else
    const key = currentObjectKey(r);
    if (!key) continue;
    try {
      links.set(r.id, await storage.createDownloadUrl(key, ttlSeconds));
    } catch (err) {
      if (!(err instanceof ServiceUnavailableException)) throw err;
    }
  }
  return links;
}

/** A post's files as the feed shows them: { id, kind } in the order of mediaUrls, never the stored URL. */
export function orderedPostMedia(
  mediaUrls: string[],
  media: { id: string; kind: string; publicUrl: string | null }[],
): { id: string; kind: 'image' | 'video'; viewUrl?: string }[] {
  return [...media]
    .sort((a, b) => mediaUrls.indexOf(a.publicUrl ?? '') - mediaUrls.indexOf(b.publicUrl ?? ''))
    .map((m) => ({ id: m.id, kind: m.kind as 'image' | 'video' }));
}
