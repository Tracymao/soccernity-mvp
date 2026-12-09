import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';

// CH-H51 (docs/contest-spec.md section 6): POST /contest/entries now checks that the post is a VIDEO (the stored
// PostMedia kind) made inside the week's entry window (Post.createdAt). The e2e specs run on a FAKE clock, so a
// post made through POST /posts gets the real wall-clock createdAt and would fall outside the window. This seeds
// a post the way the upload pipeline leaves one: an approved, attached 20 s video, created at `createdAt` (the
// test clock). Invented content only.
export async function seedContestVideoPost(
  prisma: PrismaClient,
  userId: string,
  createdAt: Date,
  text = 'skill',
): Promise<string> {
  const id = randomUUID();
  const url = `https://cdn.example.com/post-media/${userId}/${id}.mp4`;
  const post = await prisma.post.create({
    data: { authorId: userId, contentText: text, mediaUrls: [url], createdAt },
    select: { id: true },
  });
  await prisma.postMedia.create({
    data: {
      id,
      uploaderId: userId,
      kind: 'video',
      declaredContentType: 'video/mp4',
      declaredSize: 1000,
      uploadState: 'ready',
      publicKey: `post-media/${userId}/${id}.mp4`,
      publicUrl: url,
      byteSize: 1000,
      contentType: 'video/mp4',
      durationSeconds: 20,
      status: 'approved',
      decisionSource: 'auto',
      decidedAt: createdAt,
      confirmedAt: createdAt,
      postId: post.id,
    },
  });
  return post.id;
}
