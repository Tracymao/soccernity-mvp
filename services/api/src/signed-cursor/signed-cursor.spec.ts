import { BadRequestException } from '@nestjs/common';
import {
  INVALID_CURSOR_MESSAGE,
  SIGNED_IN_MAX_PAGES,
  SIGNED_OUT_MAX_PAGES,
  UNSIGNED_CURSOR_ACCEPTED_UNTIL_MS,
  maxPagesFor,
  openCursor,
  sealCursor,
} from './signed-cursor';

const inner = Buffer.from(JSON.stringify({ id: 'abc' }), 'utf8').toString('base64url');

describe('signed cursor', () => {
  it('returns the first page for no cursor', () => {
    expect(openCursor(undefined, 'blog:articles', false)).toEqual({ inner: undefined, pages: 0, exhausted: false });
  });

  it('seals and opens a cursor, keeping the inner cursor and the page count', () => {
    const sealed = sealCursor(inner, 'blog:articles', 3);
    expect(sealed).not.toBeNull();
    expect(openCursor(sealed as string, 'blog:articles', false)).toEqual({ inner, pages: 3, exhausted: false });
  });

  it('keeps a null cursor null', () => {
    expect(sealCursor(null, 'blog:articles', 1)).toBeNull();
  });

  it('refuses a cursor with an edited inner part, page count or tag', () => {
    const [prefix, pages, body, tag] = (sealCursor(inner, 'blog:articles', 2) as string).split('.');
    const other = Buffer.from(JSON.stringify({ id: 'xyz' }), 'utf8').toString('base64url');
    for (const bad of [
      [prefix, pages, other, tag],
      [prefix, '1', body, tag],
      [prefix, pages, body, tag.slice(0, -2) + (tag.endsWith('AA') ? 'BB' : 'AA')],
      [prefix, pages, body, ''],
      [prefix, pages, body],
    ]) {
      expect(() => openCursor(bad.join('.'), 'blog:articles', false)).toThrow(BadRequestException);
    }
  });

  it('refuses a cursor made for another list', () => {
    const sealed = sealCursor(inner, 'search:posts', 1) as string;
    expect(() => openCursor(sealed, 'search:clubs', false)).toThrow(INVALID_CURSOR_MESSAGE);
  });

  it('refuses a cursor signed with another secret', () => {
    const sealed = sealCursor(inner, 'blog:articles', 1) as string;
    const original = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'a-different-secret';
    try {
      expect(() => openCursor(sealed, 'blog:articles', false)).toThrow(BadRequestException);
    } finally {
      process.env.JWT_SECRET = original;
    }
  });

  it('answers 400 for text that is not a cursor', () => {
    expect(() => openCursor('s1.x.y.z', 'blog:articles', false)).toThrow(BadRequestException);
    expect(() => openCursor('not a cursor!', 'blog:articles', false)).toThrow(BadRequestException);
    expect(() => openCursor('s1.99999.aaa.bbb', 'blog:articles', false)).toThrow(BadRequestException);
  });

  describe('page limit', () => {
    it('is 20 pages signed out and 100 signed in', () => {
      expect(SIGNED_OUT_MAX_PAGES).toBe(20);
      expect(SIGNED_IN_MAX_PAGES).toBe(100);
      expect(maxPagesFor(false)).toBe(20);
      expect(maxPagesFor(true)).toBe(100);
    });

    it('lets page 20 be served and marks the request after it as exhausted for a signed-out reader', () => {
      const after19 = sealCursor(inner, 's', 19) as string;
      const after20 = sealCursor(inner, 's', 20) as string;
      expect(openCursor(after19, 's', false).exhausted).toBe(false);
      expect(openCursor(after20, 's', false).exhausted).toBe(true);
    });

    it('lets a signed-in reader go on to 100', () => {
      const after20 = sealCursor(inner, 's', 20) as string;
      const after99 = sealCursor(inner, 's', 99) as string;
      const after100 = sealCursor(inner, 's', 100) as string;
      expect(openCursor(after20, 's', true).exhausted).toBe(false);
      expect(openCursor(after99, 's', true).exhausted).toBe(false);
      expect(openCursor(after100, 's', true).exhausted).toBe(true);
    });
  });

  describe('cursors made before signing', () => {
    it('are accepted before the fixed cut-off, counted as one page', () => {
      expect(openCursor(inner, 's', false, UNSIGNED_CURSOR_ACCEPTED_UNTIL_MS - 1)).toEqual({ inner, pages: 1, exhausted: false });
    });

    it('are refused from the fixed cut-off on, whatever time the process started', () => {
      expect(() => openCursor(inner, 's', false, UNSIGNED_CURSOR_ACCEPTED_UNTIL_MS)).toThrow(BadRequestException);
      expect(() => openCursor(inner, 's', true, UNSIGNED_CURSOR_ACCEPTED_UNTIL_MS + 86_400_000)).toThrow(BadRequestException);
    });

    it('the cut-off is the fixed date 2026-12-20T00:00:00Z', () => {
      expect(new Date(UNSIGNED_CURSOR_ACCEPTED_UNTIL_MS).toISOString()).toBe('2026-12-20T00:00:00.000Z');
    });

    it('signed cursors are unaffected by the cut-off', () => {
      const sealed = sealCursor(inner, 's', 1)!;
      expect(openCursor(sealed, 's', false, UNSIGNED_CURSOR_ACCEPTED_UNTIL_MS + 86_400_000)).toEqual({ inner, pages: 1, exhausted: false });
    });
  });
});
