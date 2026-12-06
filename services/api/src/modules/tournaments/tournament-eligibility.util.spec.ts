import { ageOnStartDate, bornOnOrAfter, isEligibleByAge, readDateOfBirth } from './tournament-eligibility.util';

const day = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe('bornOnOrAfter (TRN-3A)', () => {
  it('is the day after the start date minus (max + 1) years', () => {
    expect(bornOnOrAfter({ startDate: day('2027-06-10'), maxAgeYears: 17 })).toBe('2009-06-11');
    expect(bornOnOrAfter({ startDate: day('2027-06-10'), maxAgeYears: 30 })).toBe('1996-06-11');
  });

  it('handles month ends and year ends', () => {
    expect(bornOnOrAfter({ startDate: day('2027-01-31'), maxAgeYears: 17 })).toBe('2009-02-01');
    expect(bornOnOrAfter({ startDate: day('2027-12-31'), maxAgeYears: 17 })).toBe('2010-01-01');
    expect(bornOnOrAfter({ startDate: day('2027-03-01'), maxAgeYears: 17 })).toBe('2009-03-02');
  });

  it('handles a 29 February start date and a 29 February cut-off', () => {
    // 2028-02-29 minus 18 years = 2010-02-29, which does not exist: counts from 28 February, so the next day is 1 March.
    expect(bornOnOrAfter({ startDate: day('2028-02-29'), maxAgeYears: 17 })).toBe('2010-03-01');
    // 2028-02-29 minus 5 years (max 4) = 2023-02-29 does not exist either.
    expect(bornOnOrAfter({ startDate: day('2028-02-29'), maxAgeYears: 4 })).toBe('2023-03-01');
    // 2028-02-29 minus 28 years (max 27) = 2000-02-29 exists, so the next day is 1 March.
    expect(bornOnOrAfter({ startDate: day('2028-02-29'), maxAgeYears: 27 })).toBe('2000-03-01');
  });

  it('agrees with ageOnStartDate for every day around the cut-off, for max ages 17 and 30 and many start dates', () => {
    const starts = ['2027-01-01', '2027-02-28', '2027-03-01', '2027-06-15', '2027-12-31', '2028-02-28', '2028-02-29', '2028-03-01', '2032-02-29'];
    for (const max of [17, 30, 0, 12]) {
      for (const s of starts) {
        const startDate = day(s);
        const cutoff = bornOnOrAfter({ startDate, maxAgeYears: max });
        const cut = day(cutoff);
        for (let offset = -40; offset <= 40; offset++) {
          const dob = new Date(cut.getTime() + offset * 86_400_000);
          const allowed = ageOnStartDate(dob, startDate) <= max;
          expect({ s, max, dob: dob.toISOString().slice(0, 10), allowed }).toEqual({
            s,
            max,
            dob: dob.toISOString().slice(0, 10),
            allowed: dob.getTime() >= cut.getTime(),
          });
        }
      }
    }
  });
});

describe('isEligibleByAge (TRN-3A)', () => {
  const t = { startDate: day('2027-06-10'), maxAgeYears: 17 };

  it('is true on the last eligible birth date and false the day before', () => {
    expect(isEligibleByAge(day('2009-06-11'), t)).toBe(true);
    expect(isEligibleByAge(day('2009-06-10'), t)).toBe(false);
  });

  it('is true on the start date itself being a birthday only until the next year', () => {
    expect(isEligibleByAge(day('2010-06-10'), t)).toBe(true); // 17 on the start date
    expect(isEligibleByAge(day('2009-06-10'), t)).toBe(false); // 18 on the start date
  });

  it('treats a leap-day birthday as having come on 1 March in a common year', () => {
    const start = (s: string) => ({ startDate: day(s), maxAgeYears: 17 });
    // Born 2010-02-29? not a real date; born 2008-02-29 turns 18 (counted 1 March) in 2026 -> 2027-02-28 is 18 already.
    expect(ageOnStartDate(day('2008-02-29'), day('2026-02-28'))).toBe(17);
    expect(ageOnStartDate(day('2008-02-29'), day('2026-03-01'))).toBe(18);
    expect(isEligibleByAge(day('2008-02-29'), start('2026-02-28'))).toBe(true);
    expect(isEligibleByAge(day('2008-02-29'), start('2026-03-01'))).toBe(false);
  });

  it('works for a tournament with a maximum of 30', () => {
    const t30 = { startDate: day('2027-06-10'), maxAgeYears: 30 };
    expect(isEligibleByAge(day('1996-06-11'), t30)).toBe(true);
    expect(isEligibleByAge(day('1996-06-10'), t30)).toBe(false);
    expect(isEligibleByAge(day('2012-01-01'), t30)).toBe(true);
  });

  it('fails closed when the date of birth or the start date is missing', () => {
    expect(isEligibleByAge(null, t)).toBe(false);
    expect(isEligibleByAge(day('2012-01-01'), { startDate: null, maxAgeYears: 17 })).toBe(false);
  });

  it('answers the same in any server time zone', () => {
    const original = process.env.TZ;
    try {
      for (const tz of ['UTC', 'Pacific/Auckland', 'America/Los_Angeles']) {
        process.env.TZ = tz;
        expect(isEligibleByAge(day('2009-06-11'), t)).toBe(true);
        expect(isEligibleByAge(day('2009-06-10'), t)).toBe(false);
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });
});

describe('readDateOfBirth (TRN-3A)', () => {
  const crypto = { decrypt: jest.fn() } as never;
  it('is null for a missing value, a value that cannot be decrypted and an invalid date', () => {
    expect(readDateOfBirth(null, crypto)).toBeNull();
    (crypto as { decrypt: jest.Mock }).decrypt.mockImplementationOnce(() => {
      throw new Error('bad');
    });
    expect(readDateOfBirth('x', crypto)).toBeNull();
    (crypto as { decrypt: jest.Mock }).decrypt.mockReturnValueOnce(new Date('nope'));
    expect(readDateOfBirth('x', crypto)).toBeNull();
  });
  it('returns the decrypted date', () => {
    (crypto as { decrypt: jest.Mock }).decrypt.mockReturnValueOnce(day('2010-01-02'));
    expect(readDateOfBirth('x', crypto)?.toISOString()).toBe('2010-01-02T00:00:00.000Z');
  });
});
