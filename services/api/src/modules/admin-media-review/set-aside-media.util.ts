import { PrismaService } from '../../prisma/prisma.service';

// Records of a file set aside as suspected illegal imagery (B-206) are for child-safety-vetted admins only, WHOEVER
// uploaded the file. The media review queue and the admin search list post-media items; for an admin who is not vetted
// they leave out the ones that have such a record, and open none of them by id (a coded 403).
//
// Only post-media records name a PostMedia id in `mediaId`; a profile picture's record is named "avatar:<user>:<file>",
// a tournament age proof's by a registration id. Those kinds are left out here: profile pictures are checked in
// ProfileImageReviewService, and an age proof is not a media-review item at all. The table holds only files a vetted
// admin set aside, so the list is small.
const NOT_POST_MEDIA_KINDS = ['profile_avatar', 'profile_cover', 'tournament_age_proof'];

export async function setAsidePostMediaIds(prisma: Pick<PrismaService, 'suspectedIllegalMedia'>): Promise<string[]> {
  const rows = await prisma.suspectedIllegalMedia.findMany({
    where: { kind: { notIn: NOT_POST_MEDIA_KINDS } },
    select: { mediaId: true },
  });
  return rows.map((r) => r.mediaId);
}
