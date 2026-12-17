import { validateSync } from 'class-validator';
import { IsSafeEmail, isSafeEmailAddress } from './safe-email';

describe('isSafeEmailAddress', () => {
  it.each([
    'a@example.com',
    'first.last@example.co.uk',
    'name+tag@example.com',
    "o'brien@example.ie",
    'a_b-c@sub.example.org',
    'UPPER@Example.COM',
    'digits123@example.com',
    'zoë@example.com',
    `${'a'.repeat(64)}@example.com`,
  ])('accepts %s', (address) => {
    expect(isSafeEmailAddress(address)).toBe(true);
  });

  it.each([
    ['a quoted local part', '"a b"@example.com'],
    ['a quoted local part with no space', '"ab"@example.com'],
    ['a comment', 'a(comment)@example.com'],
    ['a trailing comment', 'a@example.com(comment)'],
    ['two @ signs', 'a@b@example.com'],
    ['an @ inside the local part', 'a\\@b@example.com'],
    ['a space', 'a b@example.com'],
    ['a leading space', ' a@example.com'],
    ['a trailing space', 'a@example.com '],
    ['a tab', 'a\t@example.com'],
    ['a line break', 'a@example.com\r\nBcc: x@example.com'],
    ['a NUL', 'a\u0000@example.com'],
    ['an angle bracket', '<a@example.com>'],
    ['a comma', 'a,b@example.com'],
    ['a semicolon', 'a;b@example.com'],
    ['a backslash', 'a\\b@example.com'],
    ['a leading dot', '.a@example.com'],
    ['a trailing dot in the local part', 'a.@example.com'],
    ['a doubled dot', 'a..b@example.com'],
    ['no local part', '@example.com'],
    ['no domain', 'a@'],
    ['no @', 'example.com'],
    ['an IP-literal domain', 'a@[127.0.0.1]'],
    ['a local part over 64 characters', `${'a'.repeat(65)}@example.com`],
    ['an address over 254 characters', `a@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.${'e'.repeat(62)}.com`],
    ['an empty string', ''],
    ['a number', 42],
    ['null', null],
    ['an object', { a: 1 }],
  ])('refuses %s', (_label, value) => {
    expect(isSafeEmailAddress(value)).toBe(false);
  });

  it('accepts exactly 254 characters and refuses 255', () => {
    const build = (lastLabel: number) =>
      `a@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.${'e'.repeat(lastLabel)}.com`;
    expect(build(56)).toHaveLength(254);
    expect(isSafeEmailAddress(build(56))).toBe(true);
    expect(build(57)).toHaveLength(255);
    expect(isSafeEmailAddress(build(57))).toBe(false);
  });
});

describe('IsSafeEmail decorator', () => {
  class Dto {
    @IsSafeEmail()
    email!: unknown;
  }
  const check = (email: unknown) => {
    const dto = new Dto();
    dto.email = email;
    return validateSync(dto);
  };

  it('passes a normal address', () => {
    expect(check('person@example.com')).toHaveLength(0);
  });

  it('fails a quoted local part, with a plain message', () => {
    const errors = check('"a b"@example.com');
    expect(errors).toHaveLength(1);
    expect(Object.values(errors[0].constraints ?? {})[0]).toBe('email must be an email address');
  });
});
