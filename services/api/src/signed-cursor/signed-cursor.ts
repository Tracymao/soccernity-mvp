import { BadRequestException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';

// A signed, page-counting wrapper around the opaque keyset cursors the list routes already use.
//
// Each module keeps its own cursor encode/decode (the position inside its ordering). This file wraps that finished
// cursor string:  s1.<pages served>.<inner cursor>.<tag>
//   - <inner cursor> is the module's own base64url cursor, unchanged.
//   - <tag> is the first 16 bytes of HMAC-SHA256 over "s1.<pages>.<scope>.<inner>", base64url. The scope names the list
//     the cursor belongs to ("search:posts", "blog:articles"), so a cursor made for one list is refused on another.
//   - The key is derived from JWT_SECRET for the purpose "cursor" (a second HMAC), so the access-token key itself never
//     signs anything else.
// A cursor that is malformed, unsigned, signed with another key, edited, or made for another list gets the same 400 an
// invalid cursor always got. Cursors made before signing was added were accepted until 2026-12-20 and are now refused.
//
// The page counter caps how deep one caller can read: after SIGNED_OUT_MAX_PAGES (20) for a caller with no sign-in and
// SIGNED_IN_MAX_PAGES (100) for a signed-in one, the next request is answered with an empty last page (no items, no
// next cursor), not an error.

export const INVALID_CURSOR_MESSAGE = 'Invalid pagination cursor';

export const SIGNED_OUT_MAX_PAGES = 20;
export const SIGNED_IN_MAX_PAGES = 100;

const PREFIX = 's1';
const TAG_BYTES = 16;

let cachedKey: { secret: string; key: Buffer } | null = null;

function cursorKey(): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set; cursors cannot be signed');
  if (cachedKey?.secret !== secret) {
    cachedKey = { secret, key: createHmac('sha256', secret).update('cursor').digest() };
  }
  return cachedKey.key;
}

function tagFor(scope: string, pages: number, inner: string): Buffer {
  return createHmac('sha256', cursorKey())
    .update(`${PREFIX}.${pages}.${scope}.${inner}`)
    .digest()
    .subarray(0, TAG_BYTES);
}

export interface OpenedCursor {
  // The module's own cursor, ready for its decode function; undefined for the first page.
  inner: string | undefined;
  // Pages already served to this reader (0 for the first request).
  pages: number;
  // True when the reader has used up the pages allowed; the caller answers an empty last page.
  exhausted: boolean;
}

export function maxPagesFor(signedIn: boolean): number {
  return signedIn ? SIGNED_IN_MAX_PAGES : SIGNED_OUT_MAX_PAGES;
}

export function openCursor(raw: string | undefined, scope: string, signedIn: boolean): OpenedCursor {
  if (!raw) return { inner: undefined, pages: 0, exhausted: false };
  const max = maxPagesFor(signedIn);

  if (raw.startsWith(`${PREFIX}.`)) {
    const parts = raw.split('.');
    if (parts.length !== 4 || !/^\d{1,4}$/.test(parts[1]) || parts[2].length === 0 || !/^[A-Za-z0-9_-]+$/.test(parts[3])) {
      throw new BadRequestException(INVALID_CURSOR_MESSAGE);
    }
    const pages = Number(parts[1]);
    const given = Buffer.from(parts[3], 'base64url');
    const expected = tagFor(scope, pages, parts[2]);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      throw new BadRequestException(INVALID_CURSOR_MESSAGE);
    }
    return { inner: parts[2], pages, exhausted: pages >= max };
  }

  throw new BadRequestException(INVALID_CURSOR_MESSAGE);
}

// The cursor to hand back after serving page number `pagesServed`. Null stays null.
export function sealCursor(inner: string | null, scope: string, pagesServed: number): string | null {
  if (inner === null) return null;
  const tag = tagFor(scope, pagesServed, inner).toString('base64url');
  return `${PREFIX}.${pagesServed}.${inner}.${tag}`;
}
