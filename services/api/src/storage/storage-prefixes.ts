// B-265 (two-bucket media storage). Which key prefixes live in the PUBLIC bucket (the one S3_PUBLIC_BASE_URL
// serves). This is an explicit ALLOW-LIST: every key that does not start with one of these prefixes is PRIVATE
// by default (private-media/, private-profile/, quarantine/, data-export/, the legacy avatars/ and covers/, and
// any prefix added later), so a new prefix can never become publicly readable by accident.
//
// A leaf file (no imports) on purpose: the modules that build keys import their prefix constants FROM here, so
// there is one source of truth and no import cycle with the storage service.

/** Approved post and contest-entry media (post-media-objects.service.ts). */
export const PUBLIC_POST_MEDIA_PREFIX = 'post-media';
/** Approved profile pictures and covers (profile-image.util.ts). */
export const PUBLIC_PROFILE_MEDIA_PREFIX = 'profile-media';
/** The admin media library (media.service.ts). */
export const PUBLIC_ADMIN_MEDIA_PREFIX = 'media';

/**
 * TRN-3A: a player's age-proof document for a tournament (a photo of an identity document; PDFs are refused since TRN-4N). PRIVATE, and it is
 * deliberately NOT in PUBLIC_KEY_PREFIXES below: it is never given a public URL, never copied to a public prefix and
 * never passed to the post-media or image-check pipeline. It is read only through the admin file route, and deleted the
 * moment a reviewer decides (or the registration ends). Every key is "tournament-age-proof/<player id>/<random>.<ext>".
 */
export const PRIVATE_TOURNAMENT_AGE_PROOF_PREFIX = 'tournament-age-proof';

export const PUBLIC_KEY_PREFIXES: readonly string[] = [
  PUBLIC_POST_MEDIA_PREFIX,
  PUBLIC_PROFILE_MEDIA_PREFIX,
  PUBLIC_ADMIN_MEDIA_PREFIX,
];

/** True when the object key belongs in the public bucket. Everything else is private. */
export function isPublicKey(key: string): boolean {
  return PUBLIC_KEY_PREFIXES.some((p) => key.startsWith(`${p}/`));
}

/**
 * True when a LIST prefix points into the public bucket ("post-media/" or "post-media/<user>/"). An empty prefix
 * or any other prefix is private.
 */
export function isPublicPrefix(prefix: string): boolean {
  return PUBLIC_KEY_PREFIXES.some((p) => prefix === p || prefix.startsWith(`${p}/`));
}

/** Cache-Control for an object a browser or an edge cache may keep for good: every public key is unique to its file. */
export const PUBLIC_CACHE_CONTROL = 'public, max-age=31536000, immutable';
/** Cache-Control for everything that is not public (under review, rejected, quarantined, exports, identity documents). */
export const PRIVATE_CACHE_CONTROL = 'no-store';

/**
 * The Cache-Control header written with an object. A published key ("post-media/<user>/<file-id>.<ext>" and the
 * other allow-listed prefixes) is never reused for different bytes, so it may be cached for a year and marked
 * immutable. Anything else is private or under review and is never stored by a cache. Removing a public object does
 * not recall copies an edge cache already holds: see README "Caching".
 */
export function cacheControlFor(key: string): string {
  return isPublicKey(key) ? PUBLIC_CACHE_CONTROL : PRIVATE_CACHE_CONTROL;
}
