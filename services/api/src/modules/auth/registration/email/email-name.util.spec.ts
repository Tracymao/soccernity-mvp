import { MAX_EMAIL_NAME_LENGTH, sanitizeEmailName } from './email-name.util';

describe('sanitizeEmailName (W1-C)', () => {
  it('leaves an ordinary name alone', () => {
    expect(sanitizeEmailName('Sam Example')).toBe('Sam Example');
    expect(sanitizeEmailName('Zoë O’Brien-Núñez 王')).toBe('Zoë O’Brien-Núñez 王');
  });

  it('caps at 60 characters', () => {
    expect(MAX_EMAIL_NAME_LENGTH).toBe(60);
    expect(sanitizeEmailName('a'.repeat(200))).toBe('a'.repeat(60));
    expect(sanitizeEmailName('b'.repeat(60))).toHaveLength(60);
  });

  it('counts whole characters, never cutting an emoji or an accented letter in half', () => {
    const cut = sanitizeEmailName('⚽'.repeat(100));
    expect(Array.from(cut)).toHaveLength(60);
    expect(cut).toBe('⚽'.repeat(60));
  });

  const ch = (...codes: number[]) => String.fromCharCode(...codes);
  it.each([
    ['LF', ch(0x0a)],
    ['CR LF', ch(0x0d, 0x0a)],
    ['CR', ch(0x0d)],
    ['line separator', ch(0x2028)],
    ['paragraph separator', ch(0x2029)],
    ['NEL', ch(0x85)],
    ['tab', ch(0x09)],
  ])('turns a %s into a space, so a name can never start a new header or paragraph', (_label, breaker) => {
    const out = sanitizeEmailName(`Sam${breaker}Bcc: evil@example.com`);
    expect(out).toBe('Sam Bcc: evil@example.com');
    for (const code of [0x0a, 0x0d, 0x2028, 0x2029, 0x85, 0x09]) expect(out.includes(ch(code))).toBe(false);
  });

  it('removes other control characters and invisible direction controls', () => {
    expect(sanitizeEmailName(`Sa${ch(0)}m${ch(7)} ${ch(0x7f)}Ex${ch(0x9f)}ample`)).toBe('Sam Example');
    expect(sanitizeEmailName(`${ch(0x202e)}evil${ch(0x202c)} Sam ${ch(0x200e, 0x200f, 0x2066)}x${ch(0x2069)}`)).toBe('evil Sam x');
  });

  it('collapses runs of spaces and trims', () => {
    expect(sanitizeEmailName(`   Sam    ${ch(10, 10)}   Example  `)).toBe('Sam Example');
  });

  it('does not HTML-escape (the HTML part does that itself), so plain text stays readable', () => {
    expect(sanitizeEmailName('A & B <i>')).toBe('A & B <i>');
  });

  it.each([[''], ['   '], ['\n\r\t'], [String.fromCharCode(0, 0x202e)], [null], [undefined]])(
    'uses the fallback when nothing usable is left (%j)',
    (input) => {
      expect(sanitizeEmailName(input as string)).toBe('the account holder');
      expect(sanitizeEmailName(input as string, 'their child')).toBe('their child');
    },
  );
});
