// backend/w14-post-media-pipeline (B-036; Decision Log #419 item 4). The PURE decision rule of the
// automatic image check: labels in, one of three outcomes out. No I/O, no clock and no configuration
// read here, so the whole rule is unit-testable and cannot drift from what the sweep applies.

import { createHash } from 'crypto';

/** One moderation label as the check service sees it (Rekognition's name, parent and confidence). */
export interface ModerationLabel {
  name: string;
  parentName: string | null;
  /** 0-100. */
  confidence: number;
}

export interface ModerationThresholds {
  /** A label at or above this keeps a file out of auto-approval (it goes to a moderator). */
  pass: number;
  /** A label of a reject category at or above this auto-rejects the file. */
  reject: number;
  /** Top-level moderation categories that can auto-reject, lower-cased. */
  rejectCategories: ReadonlySet<string>;
}

export type ModerationOutcome = 'approved' | 'rejected' | 'pending';

export interface ModerationDecision {
  outcome: ModerationOutcome;
  /**
   * Category names only (never a confidence, never an image): the distinct labels at or above the pass
   * threshold across every checked frame. Stored in PostMedia.checkLabels; never shown to the uploader.
   */
  categories: string[];
}

/** The generic reason shown to an uploader whose file was auto-rejected. */
export const AUTO_REJECTION_REASON = "This file didn't meet our rules";

// A label counts as a reject category if it, its parent, or any ancestor up the taxonomy is one. Rekognition
// normally returns each ancestor as a label of its own, but that is not relied on: the chain is also walked
// through the `parentName` links seen in the same frame (a level-3 label whose level-1 ancestor was not
// returned still reaches it through its level-2 parent). The walk is bounded, so a malformed cycle ends.
function isRejectCategory(
  label: ModerationLabel,
  parentOf: ReadonlyMap<string, string | null>,
  rejectCategories: ReadonlySet<string>,
): boolean {
  let name: string | null = label.name;
  for (let depth = 0; name !== null && depth < 6; depth += 1) {
    if (rejectCategories.has(name.toLowerCase())) return true;
    name = depth === 0 ? label.parentName : (parentOf.get(name) ?? null);
  }
  return false;
}

/**
 * Decides from the labels of EVERY checked frame (an image is one frame).
 *
 *  - rejected: any label of a reject category at or above the reject threshold, on any frame;
 *  - approved: every label on every frame is below the pass threshold (and at least one frame was
 *    checked: a check that looked at nothing proves nothing, so it can never approve);
 *  - pending: anything between, left for a moderator.
 */
export function decideModeration(
  frames: readonly (readonly ModerationLabel[])[],
  t: ModerationThresholds,
): ModerationDecision {
  const categories = new Set<string>();
  let reject = false;
  let anyAtOrAbovePass = false;
  for (const labels of frames) {
    const parentOf = new Map<string, string | null>(labels.map((l) => [l.name, l.parentName]));
    for (const label of labels) {
      if (label.confidence >= t.pass) {
        anyAtOrAbovePass = true;
        categories.add(label.name);
      }
      if (label.confidence >= t.reject && isRejectCategory(label, parentOf, t.rejectCategories)) reject = true;
    }
  }
  const list = [...categories].sort();
  if (reject) return { outcome: 'rejected', categories: list };
  if (frames.length === 0) return { outcome: 'pending', categories: [] };
  return { outcome: anyAtOrAbovePass ? 'pending' : 'approved', categories: list };
}

/** A small seeded random-number generator (mulberry32): the same seed always gives the same sequence. */
function seededRandom(seed: string): () => number {
  let a = createHash('sha256').update(seed).digest().readUInt32BE(0);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The frame times (seconds) to sample from a video, from the video's REAL decoded duration (not the duration its
 * header states).
 *
 * How many: one per `intervalSeconds`, never more than `maxFrames` (the samples are then spread over the whole clip),
 * and at least two for a clip longer than a second, so the schedule can always reach both ends.
 *
 * Where: one sample always falls in the first second and one in the last second of the clip; the others are spread
 * over the clip with one sample in each slice at a position that varies from file to file. The positions come from a
 * generator seeded with `seed` (the file's content hash), so the same file always gets the same schedule on a re-check
 * but a different file gets a different one, and a sample position cannot be worked out from the interval alone.
 * Times are sorted, in seconds, in milliseconds precision.
 */
export function sampleFrameTimes(durationSeconds: number, intervalSeconds: number, maxFrames: number, seed: string): number[] {
  const duration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 0;
  if (duration === 0) return [0];
  const random = seededRandom(seed);
  const round = (t: number) => Math.round(Math.min(Math.max(t, 0), duration) * 1000) / 1000;
  // A clip of a second or less is all "first second" and "last second": one sample somewhere in it.
  if (duration <= 1) return [round(random() * duration * 0.9)];

  const interval = intervalSeconds > 0 ? intervalSeconds : 1;
  const wanted = Math.max(1, Math.ceil(duration / interval));
  const n = Math.max(2, Math.min(Math.max(1, Math.floor(maxFrames)), wanted));
  const times: number[] = [];
  // The first second: [0, 1). The last second: [duration - 1, duration - 0.2], kept clear of the very end, where a
  // seek can land past the last decodable frame.
  times.push(round(random() * Math.min(1, duration)));
  const middle = n - 2;
  const from = Math.min(1, duration / 2);
  const to = Math.max(duration - 1, duration / 2);
  for (let k = 0; k < middle; k += 1) {
    times.push(round(from + ((k + random()) * (to - from)) / middle));
  }
  times.push(round(duration - 0.2 - random() * Math.min(0.8, duration - 0.2)));
  return times.sort((x, y) => x - y);
}
