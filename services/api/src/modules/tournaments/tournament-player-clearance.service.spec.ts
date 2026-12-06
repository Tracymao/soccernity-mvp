import {
  ClearancePlayer,
  TournamentPlayerClearanceService,
  clearedPlayerWhere,
  evaluateClearance,
  guardianAddressKey,
} from './tournament-player-clearance.service';

const day = (s: string) => new Date(`${s}T00:00:00.000Z`);
const GUARDIAN_EMAIL = 'Parent@Example.com';

type Overrides = {
  player?: Partial<Omit<ClearancePlayer, 'entry' | 'user'>>;
  entry?: Partial<Omit<ClearancePlayer['entry'], 'tournament'>>;
  tournament?: Partial<ClearancePlayer['entry']['tournament']>;
  user?: Partial<ClearancePlayer['user']>;
};

/** A fully cleared ADULT on a tournament of maximum age 30, then bent one field at a time. */
function adult(o: Overrides = {}): ClearancePlayer {
  return {
    id: 'p1',
    removedAt: null,
    ageProofStatus: 'approved',
    consentBy: 'self',
    consentStatus: 'given',
    consentGuardianKey: null,
    emergencyName: 'Sam',
    emergencyPhone: '+44 7000 000000',
    ...o.player,
    entry: {
      status: 'approved',
      teamId: 't1',
      ...o.entry,
      tournament: { status: 'open', startDate: day('2027-06-10'), maxAgeYears: 30, ...o.tournament },
    },
    user: {
      accountStatus: 'active',
      isMinor: false,
      dateOfBirth: 'enc',
      guardian: null,
      guardianNoticeWithhold: null,
      grassrootsMemberships: [{ teamId: 't1', status: 'active', guardianApprovedAt: null }],
      ...o.user,
    },
  };
}

/** A fully cleared MINOR on a tournament of maximum age 17. */
function minor(o: Overrides = {}): ClearancePlayer {
  return adult({
    ...o,
    player: {
      consentBy: 'guardian',
      consentGuardianKey: guardianAddressKey(GUARDIAN_EMAIL),
      ...o.player,
    },
    tournament: { maxAgeYears: 17, ...o.tournament },
    user: {
      isMinor: true,
      guardian: { email: GUARDIAN_EMAIL, consentStatus: 'confirmed' },
      grassrootsMemberships: [{ teamId: 't1', status: 'active', guardianApprovedAt: new Date('2027-01-01') }],
      ...o.user,
    },
  });
}

const young = day('2012-05-05');
const old = day('1998-01-01'); // 29 on the start date: inside a maximum of 30, outside a maximum of 17

describe('evaluateClearance (TRN-3A)', () => {
  describe('cleared', () => {
    it('clears an adult who consented, has an approved proof and an emergency contact', () => {
      expect(evaluateClearance(adult(), old)).toBe('cleared');
    });
    it('clears a minor whose confirmed guardian consented to the current address', () => {
      expect(evaluateClearance(minor(), young)).toBe('cleared');
    });
    it('matches the guardian address regardless of case and spacing', () => {
      const p = minor({ user: { guardian: { email: `  ${GUARDIAN_EMAIL.toUpperCase()} `, consentStatus: 'confirmed' } } });
      expect(evaluateClearance(p, young)).toBe('cleared');
    });
    it('works for an adult on a tournament of maximum age 30 and for a young player on one of 17', () => {
      expect(evaluateClearance(adult({ tournament: { maxAgeYears: 30 } }), day('1998-01-01'))).toBe('cleared');
      expect(evaluateClearance(minor({ tournament: { maxAgeYears: 17 } }), day('2011-01-01'))).toBe('cleared');
    });
  });

  describe('removed', () => {
    it.each<[string, Overrides]>([
      ['the row is removed', { player: { removedAt: new Date() } }],
      ['the entry is pending', { entry: { status: 'pending' } }],
      ['the entry is rejected', { entry: { status: 'rejected' } }],
      ['the entry is withdrawn', { entry: { status: 'withdrawn' } }],
      ['the tournament is cancelled', { tournament: { status: 'cancelled' } }],
      ['the account is suspended', { user: { accountStatus: 'suspended' } }],
      ['the account is deleted', { user: { accountStatus: 'deleted' } }],
      ['the person left the roster', { user: { grassrootsMemberships: [] } }],
      ['the membership is on another team', { user: { grassrootsMemberships: [{ teamId: 'other', status: 'active', guardianApprovedAt: null }] } }],
      ['the membership is not active', { user: { grassrootsMemberships: [{ teamId: 't1', status: 'pending', guardianApprovedAt: null }] } }],
    ])('is removed when %s', (_label, o) => {
      expect(evaluateClearance(adult(o), old)).toBe('removed');
    });

    it('is removed for a minor whose roster place has no guardian approval', () => {
      const p = minor({ user: { grassrootsMemberships: [{ teamId: 't1', status: 'active', guardianApprovedAt: null }] } });
      expect(evaluateClearance(p, young)).toBe('removed');
    });

    it('comes before every other value', () => {
      const p = adult({ player: { removedAt: new Date(), ageProofStatus: 'none', consentStatus: 'withdrawn' } });
      expect(evaluateClearance(p, day('1900-01-01'))).toBe('removed');
    });
  });

  describe('not_eligible', () => {
    it('is not_eligible when the person is too old on the start date', () => {
      expect(evaluateClearance(minor(), day('2009-06-10'))).toBe('not_eligible');
      expect(evaluateClearance(minor(), day('2009-06-11'))).toBe('cleared');
    });
    it('is not_eligible when the date of birth cannot be read', () => {
      expect(evaluateClearance(adult(), null)).toBe('not_eligible');
    });
    it('is not_eligible when the tournament has no start date', () => {
      expect(evaluateClearance(adult({ tournament: { startDate: null } }), old)).toBe('not_eligible');
    });
    it('follows a start date that moves, so a player ages out', () => {
      const dob = day('2009-09-01');
      expect(evaluateClearance(minor({ tournament: { startDate: day('2027-08-31') } }), dob)).toBe('cleared');
      expect(evaluateClearance(minor({ tournament: { startDate: day('2027-09-01') } }), dob)).toBe('not_eligible');
    });
    it('is decided on the start date, not on the account flag (a stale isMinor does not matter)', () => {
      // isMinor false but still too young is fine for age; isMinor true but a grown adult is not eligible.
      expect(evaluateClearance(minor({ tournament: { maxAgeYears: 17 } }), old)).toBe('not_eligible');
    });
    it('treats a leap-day birthday as 18 on 1 March of a common year', () => {
      const dob = day('2008-02-29');
      expect(evaluateClearance(minor({ tournament: { startDate: day('2026-02-28') } }), dob)).toBe('cleared');
      expect(evaluateClearance(minor({ tournament: { startDate: day('2026-03-01') } }), dob)).toBe('not_eligible');
    });
    it('comes before consent and proof', () => {
      const p = minor({ player: { consentStatus: 'withdrawn', ageProofStatus: 'none' } });
      expect(evaluateClearance(p, old)).toBe('not_eligible');
    });
  });

  describe('consent_withdrawn', () => {
    it.each(['withdrawn', 'declined'])('is consent_withdrawn when consent is %s', (consentStatus) => {
      expect(evaluateClearance(minor({ player: { consentStatus } }), young)).toBe('consent_withdrawn');
      expect(evaluateClearance(adult({ player: { consentStatus } }), old)).toBe('consent_withdrawn');
    });
    it('comes before the age proof', () => {
      expect(evaluateClearance(minor({ player: { consentStatus: 'withdrawn', ageProofStatus: 'none' } }), young)).toBe('consent_withdrawn');
    });
  });

  describe('awaiting_age_proof', () => {
    it.each(['none', 'submitted', 'rejected'])('is awaiting_age_proof while the proof is %s', (ageProofStatus) => {
      expect(evaluateClearance(adult({ player: { ageProofStatus } }), old)).toBe('awaiting_age_proof');
      expect(evaluateClearance(minor({ player: { ageProofStatus } }), young)).toBe('awaiting_age_proof');
    });
    it('comes before the consent checks', () => {
      expect(evaluateClearance(minor({ player: { ageProofStatus: 'none', consentStatus: 'none' } }), young)).toBe('awaiting_age_proof');
    });
  });

  describe('awaiting_guardian (a minor)', () => {
    it.each<[string, Overrides]>([
      ['no consent yet', { player: { consentStatus: 'none', consentBy: 'none', consentGuardianKey: null } }],
      ['consent pending', { player: { consentStatus: 'pending' } }],
      ['consent given by the player themselves', { player: { consentBy: 'self' } }],
      ['no guardian on the account', { user: { guardian: null } }],
      ['a guardian who is not confirmed', { user: { guardian: { email: GUARDIAN_EMAIL, consentStatus: 'pending' } } }],
      ['a guardian who has been replaced (new address)', { user: { guardian: { email: 'new@example.com', consentStatus: 'confirmed' } } }],
      ['a guardian with a blank address', { user: { guardian: { email: ' ', consentStatus: 'confirmed' } } }],
      ['no consent key stored', { player: { consentGuardianKey: null } }],
      ['a withheld guardian notice', { user: { guardianNoticeWithhold: { id: 'w' } } }],
      ['no emergency contact name', { player: { emergencyName: null } }],
      ['no emergency contact phone', { player: { emergencyPhone: null } }],
      ['a blank emergency contact', { player: { emergencyName: '  ' } }],
    ])('is awaiting_guardian with %s', (_label, o) => {
      expect(evaluateClearance(minor(o), young)).toBe('awaiting_guardian');
    });
  });

  describe('awaiting_player_consent (an adult)', () => {
    it.each<[string, Overrides]>([
      ['no consent yet', { player: { consentStatus: 'none', consentBy: 'none' } }],
      ['consent pending', { player: { consentStatus: 'pending' } }],
      ['consent recorded as given by a guardian', { player: { consentBy: 'guardian' } }],
      ['no emergency contact', { player: { emergencyName: null, emergencyPhone: null } }],
    ])('is awaiting_player_consent with %s', (_label, o) => {
      expect(evaluateClearance(adult(o), old)).toBe('awaiting_player_consent');
    });
  });

  it('uses the CURRENT guardian: a minor whose guardian is replaced after consent is no longer cleared', () => {
    const consented = minor();
    expect(evaluateClearance(consented, young)).toBe('cleared');
    const replaced = minor({ user: { guardian: { email: 'someone-else@example.com', consentStatus: 'confirmed' } } });
    expect(evaluateClearance(replaced, young)).toBe('awaiting_guardian');
  });

  it('never returns a value outside the allow-list', () => {
    const values = new Set([
      evaluateClearance(adult(), old),
      evaluateClearance(minor(), young),
      evaluateClearance(adult({ player: { removedAt: new Date() } }), old),
    ]);
    for (const v of values) expect(['removed', 'not_eligible', 'consent_withdrawn', 'awaiting_age_proof', 'awaiting_guardian', 'awaiting_player_consent', 'cleared']).toContain(v);
  });
});

describe('TournamentPlayerClearanceService (TRN-3A)', () => {
  function make(rows: ClearancePlayer[], dobs: Record<string, Date | 'throw'>) {
    const prisma = {
      tournamentPlayer: {
        findUnique: jest.fn(async ({ where }: { where: { id: string } }) => rows.find((r) => r.id === where.id) ?? null),
        findMany: jest.fn(async () => rows),
      },
    };
    const dobEncryption = {
      decrypt: jest.fn((stored: string) => {
        const v = dobs[stored];
        if (v === 'throw' || v === undefined) throw new Error('cannot decrypt');
        return v;
      }),
    };
    return { service: new TournamentPlayerClearanceService(prisma as never, dobEncryption as never), prisma };
  }

  it('clearanceOf decrypts the stored date and decides', () => {
    const { service } = make([], { enc: old });
    expect(service.clearanceOf(adult())).toBe('cleared');
  });

  it('a date of birth that cannot be decrypted is not_eligible, and nothing is logged or thrown', () => {
    const { service } = make([], { enc: 'throw' });
    expect(service.clearanceOf(adult())).toBe('not_eligible');
  });

  it('isPlayerCleared is true only for a cleared player and false for one that does not exist', async () => {
    const { service } = make([adult(), minor({ player: { ageProofStatus: 'none' } })].map((p, i) => ({ ...p, id: `p${i}` })), { enc: old });
    expect(await service.isPlayerCleared('p0')).toBe(true);
    expect(await service.isPlayerCleared('p1')).toBe(false);
    expect(await service.isPlayerCleared('missing')).toBe(false);
  });

  it('findCleared runs the full decision on every row the prefilter lets through', async () => {
    const rows = [
      { ...adult(), id: 'ok' },
      { ...adult({ tournament: { maxAgeYears: 5 } }), id: 'too-old' },
      { ...adult({ user: { grassrootsMemberships: [] } }), id: 'left-roster' },
    ];
    const { service, prisma } = make(rows, { enc: old });
    const found = await service.findCleared({ entryId: 'e1' }, { id: true });
    expect(found.map((r) => r.id)).toEqual(['ok']);
    const call = (prisma.tournamentPlayer.findMany.mock.calls as unknown as Array<[{ where: unknown }]>)[0][0];
    expect(JSON.stringify(call.where)).toContain('"entryId":"e1"');
  });

  it('findCleared respects take after the full decision', async () => {
    const rows = [1, 2, 3].map((n) => ({ ...adult(), id: `p${n}` }));
    const { service } = make(rows, { enc: old });
    expect((await service.findCleared({}, { id: true }, { take: 2 })).map((r) => r.id)).toEqual(['p1', 'p2']);
  });
});

describe('clearedPlayerWhere (TRN-3A)', () => {
  it('only prefilters: it carries the database-checkable rules', () => {
    const w = clearedPlayerWhere();
    expect(w).toMatchObject({ removedAt: null, ageProofStatus: 'approved', consentStatus: 'given' });
    expect(JSON.stringify(w)).toContain('"accountStatus":"active"');
    expect(JSON.stringify(w)).toContain('"status":"approved"');
  });
});

describe('guardianAddressKey (TRN-3A)', () => {
  it('is the same for the same address in any case and differs for another address', () => {
    expect(guardianAddressKey(' A@B.com ')).toBe(guardianAddressKey('a@b.com'));
    expect(guardianAddressKey('a@b.com')).not.toBe(guardianAddressKey('c@b.com'));
    expect(guardianAddressKey('a@b.com')).toMatch(/^[0-9a-f]{64}$/);
  });
});
