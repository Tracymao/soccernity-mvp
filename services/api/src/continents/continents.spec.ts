import { readFileSync } from 'fs';
import { join } from 'path';
import { PROFILE_COUNTRY_CODES } from '../modules/users/profile-country.constants';
import { usersInContinent } from './continent-filter';
import { CONTINENTS, continentOf, countriesIn, effectiveContinent } from './continents';

const read = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

describe('continents', () => {
  it('is the same file as the one in packages/shared', () => {
    const shared = join(__dirname, '../../../../packages/shared/src/continents.ts');
    expect(read(join(__dirname, 'continents.ts'))).toBe(read(shared));
  });

  it('has the six names in order', () => {
    expect(CONTINENTS).toEqual(['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania']);
  });

  it('maps every ISO 3166-1 alpha-2 code exactly once (plus XK)', () => {
    const all = CONTINENTS.flatMap((c) => [...countriesIn(c)]);
    expect(PROFILE_COUNTRY_CODES.size).toBe(249);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual([...PROFILE_COUNTRY_CODES, 'XK'].sort());
  });

  it('agrees both ways and ignores case', () => {
    for (const c of CONTINENTS) {
      for (const code of countriesIn(c)) expect(continentOf(code.toLowerCase())).toBe(c);
    }
  });

  it.each(['ZZ', 'EU', '', null, undefined])('gives null for %p', (code) => {
    expect(continentOf(code)).toBeNull();
  });

  it('places the stated exceptions', () => {
    for (const code of ['RU', 'TR', 'CY', 'AM', 'AZ', 'GE']) expect(continentOf(code)).toBe('Europe');
    for (const code of ['MX', 'PA', 'JM', 'TT']) expect(continentOf(code)).toBe('North America');
  });

  it.each([
    // profile, sign-up, minor, expected
    [null, null, false, null],
    [null, null, true, null],
    ['NG', null, false, 'Africa'],
    ['NG', null, true, 'Africa'],
    [null, 'GB', false, 'Europe'],
    [null, 'GB', true, null],
    ['NG', 'GB', false, 'Africa'],
    ['NG', 'GB', true, 'Africa'],
    ['ZZ', 'GB', false, 'Europe'],
    ['ZZ', 'GB', true, null],
    ['ZZ', 'ZZ', false, null],
  ])('effectiveContinent(profile %p, sign-up %p, minor %p) is %p', (profileCountry, derivedCountry, isMinor, expected) => {
    expect(effectiveContinent({ profileCountry, derivedCountry, isMinor })).toBe(expected);
  });

  it('only lets the database filter read the sign-up country of adults', () => {
    const [byProfile, bySignUp] = usersInContinent('Europe').OR ?? [];
    expect(byProfile).toEqual({ profileCountry: { in: [...countriesIn('Europe')] } });
    expect(bySignUp.isMinor).toBe(false);
  });
});
