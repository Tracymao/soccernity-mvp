import { canonicalMailbox, isSameMailbox } from './canonical-email.util';

describe('canonicalMailbox / isSameMailbox', () => {
  it.each([
    ['the same address', 'kid@example.com', 'kid@example.com'],
    ['different case', 'Kid@Example.COM', 'kid@example.com'],
    ['surrounding whitespace', '  kid@example.com ', 'kid@example.com'],
    ['a +tag', 'kid+parent@example.com', 'kid@example.com'],
    ['two different +tags', 'kid+a@example.com', 'kid+b@example.com'],
    ['a +tag with more plus signs', 'kid+a+b@example.com', 'kid@example.com'],
    ['dots in a gmail.com local part', 'k.i.d@gmail.com', 'kid@gmail.com'],
    ['dots and a +tag on gmail.com', 'k.i.d+x@gmail.com', 'kid@gmail.com'],
    ['googlemail.com and gmail.com', 'kid@googlemail.com', 'kid@gmail.com'],
    ['googlemail.com with dots, tag and case', 'K.I.D+Z@GoogleMail.com', 'kid@gmail.com'],
  ])('treats %s as the same mailbox', (_label, a, b) => {
    expect(isSameMailbox(a, b)).toBe(true);
  });

  it.each([
    ['dots in a non-Gmail local part', 'k.id@example.com', 'kid@example.com'],
    ['a different local part', 'kid@example.com', 'kid2@example.com'],
    ['a different domain', 'kid@example.com', 'kid@example.org'],
    ['a look-alike Gmail domain', 'kid@gmail.com', 'kid@gmai1.com'],
    ['gmail.com and gmail.co', 'kid@gmail.com', 'kid@gmail.co'],
    ['a sub-domain of gmail.com', 'kid@mail.gmail.com', 'kid@gmail.com'],
    ['a tag-only difference in the domain', 'kid@example.com', 'kid@example.com.au'],
    ['an underscore versus a dot', 'k_id@gmail.com', 'k.id@gmail.com'],
    ['a hyphen versus nothing', 'k-id@gmail.com', 'kid@gmail.com'],
  ])('keeps %s apart', (_label, a, b) => {
    expect(isSameMailbox(a, b)).toBe(false);
  });

  it('is only for comparing: the canonical form of a plain address is the lower-cased address', () => {
    expect(canonicalMailbox('Person@Example.com')).toBe('person@example.com');
  });

  it('does not throw on text with no @', () => {
    expect(canonicalMailbox('not an address')).toBe('not an address');
  });
});
