// backend/w12-points (B-093; Decision Log #384; docs/contest-spec.md section 9c).
// What a viewer must do before a view QUALIFIES, as pure functions. Two independent rules apply to
// one viewing session:
//
//   BASELINE (everyday points, outside any contest)
//     photo       at least 3 seconds on screen
//     text-only   at least 3 seconds visible
//     video       the full length if shorter than 60 seconds, otherwise 60 seconds watched
//
//   CONTEST tally (views counted for the contestant; weeks 1-3 only, "views are not counted in the final")
//     video       min(video length, the contest's weekly view-qualifying limit L in seconds)
//     photo       at least 5 seconds on the image
//     text-only   NOT STATED by the spec. DEFAULT: treated like a photo (5 seconds). OPEN.

export type PostMediaKind = 'video' | 'photo' | 'text';

export const BASELINE_IMAGE_OR_TEXT_SECONDS = 3;
export const BASELINE_VIDEO_MAX_REQUIRED_SECONDS = 60;
export const CONTEST_IMAGE_SECONDS = 5;

// CH-H51 (docs/contest-spec.md sections 9c and 13): the video length is a SERVER fact, never the client's.
// The upload pipeline probes every video when it is confirmed and stores PostMedia.kind and
// PostMedia.durationSeconds (post-media.service.ts), so a post's media kind and length come from those rows
// (see postMediaFacts below). A length the client reports is ignored. When the server has no stored length
// for a video (a post that predates the pipeline, a probe that stored nothing) the view must earn the FULL
// requirement: the weekly watch limit for a contest view, the 60 second baseline maximum for a point. The
// 1 second floor therefore applies only to a video the server KNOWS is very short.
export const MIN_REQUIRED_SECONDS = 1;

// v1 HEURISTIC, the same one apps/web/src/lib/media.ts uses and for the same reason: Post.mediaUrls is a
// bare list of URL strings with no media type. A URL is a video iff its path ends in a common video
// extension (query string and fragment ignored). An extensionless or signed URL is not recognised, and
// so is treated as a photo (the shorter, 3-5 second rule) -- a known limit, listed in the report.
const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v', '.ogv'];

function isVideoUrl(url: string): boolean {
  let path = url;
  try {
    path = new URL(url).pathname;
  } catch {
    path = url.split(/[?#]/)[0];
  }
  const lower = path.toLowerCase();
  return VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** A post's media kind, decided by the SERVER from the post, never by the client. */
export function classifyPostMedia(mediaUrls: readonly string[]): PostMediaKind {
  if (mediaUrls.some(isVideoUrl)) return 'video';
  return mediaUrls.length > 0 ? 'photo' : 'text';
}

/** What the server knows about a post's media: its kind, and a video's stored length (null = not known). */
export interface PostMediaFacts {
  kind: PostMediaKind;
  serverDurationSeconds: number | null;
}

export interface StoredMediaRow {
  kind: string;
  durationSeconds: number | null;
}

/**
 * The server's own view of a post's media. The stored PostMedia rows win when the post has any: 'video' if
 * any attached file is a video, else 'photo'; a video's length is the LONGEST stored length among its video
 * files (the safest reading), and unknown (null) if ANY video file has no usable stored length. A post with
 * no stored rows (it predates the upload pipeline) falls back to the extension guess for its kind and has
 * no known length.
 */
export function postMediaFacts(stored: readonly StoredMediaRow[] | null | undefined, mediaUrls: readonly string[]): PostMediaFacts {
  const rows = stored ?? [];
  if (rows.length === 0) return { kind: classifyPostMedia(mediaUrls), serverDurationSeconds: null };
  const videos = rows.filter((r) => r.kind === 'video');
  if (videos.length === 0) return { kind: 'photo', serverDurationSeconds: null };
  const lengths = videos.map((v) => v.durationSeconds);
  const usable = lengths.every((d) => typeof d === 'number' && Number.isFinite(d) && d > 0);
  return {
    kind: 'video',
    serverDurationSeconds: usable ? Math.max(...(lengths as number[])) : null,
  };
}

/** Seconds of active viewing for the BASELINE view point (spec 9c, "Baseline" table). */
export function baselineRequiredSeconds(kind: PostMediaKind, serverDurationSeconds: number | null | undefined): number {
  if (kind !== 'video') return BASELINE_IMAGE_OR_TEXT_SECONDS;
  // No stored length: the full 60 seconds. Shorter than 60: the full length. Otherwise 60.
  if (serverDurationSeconds == null) return BASELINE_VIDEO_MAX_REQUIRED_SECONDS;
  return Math.max(MIN_REQUIRED_SECONDS, Math.min(serverDurationSeconds, BASELINE_VIDEO_MAX_REQUIRED_SECONDS));
}

/** Seconds of active viewing for the CONTEST view (spec 9c, "Contest and competition tallies"). */
export function contestRequiredSeconds(
  kind: PostMediaKind,
  serverDurationSeconds: number | null | undefined,
  weeklyLimitSeconds: number,
): number {
  if (kind !== 'video') return CONTEST_IMAGE_SECONDS;
  // No stored length: the whole weekly watch limit.
  if (serverDurationSeconds == null) return weeklyLimitSeconds;
  return Math.max(MIN_REQUIRED_SECONDS, Math.min(serverDurationSeconds, weeklyLimitSeconds));
}
