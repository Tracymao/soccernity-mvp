import { TournamentPlayersService } from './tournament-players.service';
import { CONTACT, lastConsentToken, playerWorld } from './test-support/player-world';
import { CANNOT_ADD_PLAYER_MESSAGE, GUARDIAN_CANT_BE_ASKED_MESSAGE } from './tournament-player.constants';

// TRN-3A, stage 3: the organiser's routes, against the in-memory database. Two tournaments of different shapes
// (a maximum of 17 and a maximum of 30) and one adult player.

function setup() {
  const w = playerWorld();
  const service = new TournamentPlayersService(
    w.prisma,
    w.email as never,
    w.storage as never,
    w.clearance,
    w.world.dobEncryption() as never,
    w.world.clock,
    w.budget,
  );
  return { ...w, service };
}
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return { status: e.getStatus(), message: e.message };
  }
  throw new Error('expected a refusal');
};

// The row ids are random and can spell a birth year ("…2a2009fbd465"), so they are left out of the text that is
// searched for private data. The toEqual beside each search pins which fields there are.
const withoutIds = (v: unknown) => JSON.stringify(v, (key, value) => (key === 'id' ? undefined : value));

describe('TournamentPlayersService.add', () => {
  it('adds a minor: guardian asked by an emailed link, nothing returned about age or guardian', async () => {
    const { service, world, email, e17 } = setup();
    const result = await service.add('org', 'team-1', e17, { userId: 'kid', guardianPhone: '+44 7000 111111' });
    expect(result).toEqual({ id: expect.any(String), publicName: 'kid_one', username: 'kid_one', clearance: 'awaiting_age_proof' });
    const row = world.players.find((p) => p.userId === 'kid')!;
    expect(row).toMatchObject({ consentBy: 'guardian', consentStatus: 'pending', ageProofStatus: 'none', addedById: 'org', guardianPhone: '+44 7000 111111' });
    expect(email.sendTournamentGuardianConsentEmail).toHaveBeenCalledTimes(1);
    const [to, token, data] = email.sendTournamentGuardianConsentEmail.mock.calls[0];
    expect(to).toBe('Parent@Example.test');
    expect(token.startsWith(`${row.id}.`)).toBe(true);
    // Only a hash is stored, never the secret itself, and it expires in 14 days.
    expect(row.consentTokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(token).not.toContain(row.consentTokenHash);
    expect(row.consentTokenExpiresAt.getTime() - world.now.getTime()).toBe(14 * 24 * 60 * 60 * 1000);
    expect(data).toEqual({ to, token, childName: '@kid_one', tournamentName: 'Youth Cup', teamName: 'Invented FC' });
    // A notice for the player, in-app.
    expect(world.notifications).toEqual([expect.objectContaining({ userId: 'kid', actorId: 'org', type: 'tournament_player_added', payloadRefId: row.id })]);
    // The guardian phone is stored and returned by nothing.
    expect(withoutIds(result)).not.toMatch(/111111|Parent|guardian|dateOfBirth|2012|isMinor|"age"|born/i);
  });

  it('adds an adult (self consent) to a tournament with a maximum of 30', async () => {
    const { service, world, email, e30 } = setup();
    const result = await service.add('org', 'team-1', e30, { userId: 'ad', guardianPhone: '+44 7000 111111' });
    expect(result.clearance).toBe('awaiting_age_proof');
    const row = world.players.find((p) => p.userId === 'ad')!;
    expect(row).toMatchObject({ consentBy: 'self', consentStatus: 'none', guardianPhone: null, consentTokenHash: null });
    expect(email.sendTournamentGuardianConsentEmail).not.toHaveBeenCalled();
  });

  it('adds a minor on the last eligible birth date and refuses the day before, with the same answer as every other refusal', async () => {
    const { service, e17 } = setup();
    await expect(service.add('org', 'team-1', e17, { userId: 'edge' })).resolves.toMatchObject({ publicName: 'edge_one' });
    const tooOld = await refusal(service.add('org', 'team-1', e17, { userId: 'over' }));
    const unknown = await refusal(service.add('org', 'team-1', e17, { userId: 'nobody' }));
    expect(tooOld).toEqual({ status: 403, message: CANNOT_ADD_PLAYER_MESSAGE });
    expect(tooOld).toEqual(unknown);
  });

  it('refuses an adult who is too old for a maximum of 17, exactly like any other refusal', async () => {
    const { service, e17 } = setup();
    expect(await refusal(service.add('org', 'team-1', e17, { userId: 'ad' }))).toEqual({ status: 403, message: CANNOT_ADD_PLAYER_MESSAGE });
  });

  describe('refuses with one plain answer for every reason', () => {
    const cases: Array<[string, (s: ReturnType<typeof setup>) => Promise<unknown>]> = [
      ['an unknown person', (s) => s.service.add('org', 'team-1', s.e30, { userId: 'nobody' })],
      ['a person not on the roster', (s) => { s.world.addPerson('x', { dob: '1999-01-01', username: 'x_one' }); return s.service.add('org', 'team-1', s.e30, { userId: 'x' }); }],
      ['a person on another team only', (s) => { s.world.addPerson('x', { dob: '1999-01-01', username: 'x_one' }); s.world.addMember('x', 'team-2'); return s.service.add('org', 'team-1', s.e30, { userId: 'x' }); }],
      ['a roster place that is not active', (s) => { s.world.memberships.find((m) => m.userId === 'ad')!.status = 'pending'; return s.service.add('org', 'team-1', s.e30, { userId: 'ad' }); }],
      ['a minor whose roster place has no guardian approval', (s) => { s.world.memberships.find((m) => m.userId === 'kid')!.guardianApprovedAt = null; return s.service.add('org', 'team-1', s.e17, { userId: 'kid' }); }],
      ['a suspended account', (s) => { s.world.users.find((u) => u.id === 'ad')!.accountStatus = 'suspended'; return s.service.add('org', 'team-1', s.e30, { userId: 'ad' }); }],
      ['a block either way', (s) => { s.world.addBlock('ad', 'org'); return s.service.add('org', 'team-1', s.e30, { userId: 'ad' }); }],
      ['a person already registered in this tournament', async (s) => { await s.service.add('org', 'team-1', s.e30, { userId: 'ad' }); return s.service.add('org', 'team-1', s.e30, { userId: 'ad' }); }],
      ['someone who is not the team’s organiser', (s) => { s.world.addPerson('other', { dob: '1980-01-01' }); return s.service.add('other', 'team-1', s.e30, { userId: 'ad' }); }],
      ['a minor organiser', (s) => { s.world.users.find((u) => u.id === 'org')!.isMinor = true; return s.service.add('org', 'team-1', s.e30, { userId: 'ad' }); }],
      ['an entry that is not approved', (s) => { s.world.entries.find((e) => e.id === s.e30)!.status = 'submitted'; return s.service.add('org', 'team-1', s.e30, { userId: 'ad' }); }],
      ['an entry of another team', (s) => s.service.add('org', 'team-2', s.e30, { userId: 'ad' })],
      ['a tournament that is running', (s) => { s.world.tournaments.find((t) => t.id === 't30')!.status = 'running'; return s.service.add('org', 'team-1', s.e30, { userId: 'ad' }); }],
      ['a tournament that is cancelled', (s) => { s.world.tournaments.find((t) => t.id === 't30')!.status = 'cancelled'; return s.service.add('org', 'team-1', s.e30, { userId: 'ad' }); }],
      ['a tournament with no start date', (s) => { s.world.tournaments.find((t) => t.id === 't30')!.startDate = null; return s.service.add('org', 'team-1', s.e30, { userId: 'ad' }); }],
    ];
    it.each(cases)('%s', async (_label, run) => {
      const s = setup();
      expect(await refusal(run(s))).toEqual({ status: 403, message: CANNOT_ADD_PLAYER_MESSAGE });
      // Nothing is left behind except the registration that came first in the "already registered" case.
      expect(s.email.sendTournamentGuardianConsentEmail).not.toHaveBeenCalled();
    });
  });

  it('allows adding while the tournament is a draft, and while it is open after registration closed', async () => {
    const s = setup();
    s.world.tournaments.find((t) => t.id === 't30')!.status = 'draft';
    await expect(s.service.add('org', 'team-1', s.e30, { userId: 'ad' })).resolves.toMatchObject({ publicName: 'adult_one' });
    s.world.tournaments.find((t) => t.id === 't30')!.registrationClosedAt = new Date('2027-01-01T00:00:00Z');
    s.world.tournaments.find((t) => t.id === 't30')!.status = 'open';
    await expect(s.service.add('org', 'team-1', s.e30, { userId: 'thirty' })).resolves.toMatchObject({ publicName: 'thirty_one' });
  });

  it('one team per player per tournament: a person on team 1 cannot be added by another entry of the same tournament', async () => {
    const s = setup();
    const area = s.world.areas.find((a) => a.tournamentId === 't30')!.id;
    s.world.addMember('ad', 'team-2');
    const other = s.world.addEntry('t30', 'team-2', area, 'approved');
    await s.service.add('org', 'team-1', s.e30, { userId: 'ad' });
    expect(await refusal(s.service.add('org', 'team-2', other, { userId: 'ad' }))).toEqual({ status: 403, message: CANNOT_ADD_PLAYER_MESSAGE });
  });

  it('a minor with no confirmed guardian can be added but nobody is emailed, and the organiser is told plainly', async () => {
    const s = setup();
    s.world.users.find((u) => u.id === 'kid')!.guardian = { email: 'p@example.test', consentStatus: 'pending' };
    const result = await s.service.add('org', 'team-1', s.e17, { userId: 'kid' });
    expect(result).toMatchObject({ notice: GUARDIAN_CANT_BE_ASKED_MESSAGE, clearance: 'awaiting_age_proof' });
    expect(s.email.sendTournamentGuardianConsentEmail).not.toHaveBeenCalled();
    expect(s.world.players[0]).toMatchObject({ consentStatus: 'none', consentTokenHash: null });
  });

  it('does not email a guardian when the guardian notice is withheld, or the guardian has no address', async () => {
    const s = setup();
    s.world.users.find((u) => u.id === 'kid')!.guardianNoticeWithhold = { id: 'w' };
    await s.service.add('org', 'team-1', s.e17, { userId: 'kid' });
    s.world.users.find((u) => u.id === 'edge')!.guardian = { email: ' ', consentStatus: 'confirmed' };
    await s.service.add('org', 'team-1', s.e17, { userId: 'edge' });
    expect(s.email.sendTournamentGuardianConsentEmail).not.toHaveBeenCalled();
  });

  it('sends the email only after the registration is committed (a failed add sends nothing)', async () => {
    const s = setup();
    // The notice insert fails inside the transaction, so everything is rolled back and no email goes out.
    s.prisma.notification.create.mockRejectedValueOnce(new Error('boom'));
    await expect(s.service.add('org', 'team-1', s.e17, { userId: 'kid' })).rejects.toThrow('boom');
    expect(s.world.players).toHaveLength(0);
    expect(s.email.sendTournamentGuardianConsentEmail).not.toHaveBeenCalled();
  });

  it('re-adding a removed player resets the row, drops the old proof file and asks the guardian again', async () => {
    const s = setup();
    const first = await s.service.add('org', 'team-1', s.e17, { userId: 'kid' });
    const row = s.world.players[0];
    Object.assign(row, { ageProofStatus: 'approved', ageProofKey: 'tournament-age-proof/x/y.pdf', emergencyName: 'Pat', emergencyPhone: '+44 7000', consentStatus: 'given' });
    await s.service.remove('org', 'team-1', s.e17, first.id);
    s.storage.delete.mockClear();
    Object.assign(row, { ageProofKey: 'tournament-age-proof/x/z.pdf' }); // a file left over from before the removal
    const again = await s.service.add('org', 'team-1', s.e17, { userId: 'kid' });
    expect(again.id).toBe(first.id);
    expect(s.world.players).toHaveLength(1);
    expect(row).toMatchObject({ removedAt: null, ageProofStatus: 'none', ageProofKey: null, consentStatus: 'pending', emergencyName: null, emergencyPhone: null });
    expect(s.storage.delete).toHaveBeenCalledWith('tournament-age-proof/x/z.pdf');
    expect(s.email.sendTournamentGuardianConsentEmail).toHaveBeenCalledTimes(2);
  });
});

describe('TournamentPlayersService.list', () => {
  it('shows only the id, public name, username and clearance of the caller’s own entry', async () => {
    const s = setup();
    await s.service.add('org', 'team-1', s.e17, { userId: 'kid', guardianPhone: '+44 7000 111111' });
    await s.service.add('org', 'team-1', s.e17, { userId: 'edge' });
    const { items } = await s.service.list('org', 'team-1', s.e17);
    expect(items).toEqual([
      { id: expect.any(String), publicName: 'kid_one', username: 'kid_one', clearance: 'awaiting_age_proof' },
      { id: expect.any(String), publicName: 'edge_one', username: 'edge_one', clearance: 'awaiting_age_proof' },
    ]);
    expect(withoutIds(items)).not.toMatch(/Real Kid Name|111111|2012|2009|parent|example|"age|dob|dateOfBirth|isMinor|emergency|Pat Parent/i);
  });

  it('never lists a removed player or someone the organiser has a block with', async () => {
    const s = setup();
    const kid = await s.service.add('org', 'team-1', s.e17, { userId: 'kid' });
    await s.service.add('org', 'team-1', s.e17, { userId: 'edge' });
    await s.service.remove('org', 'team-1', s.e17, kid.id);
    s.world.addBlock('edge', 'org');
    expect((await s.service.list('org', 'team-1', s.e17)).items).toEqual([]);
  });

  it('is a 404 for anyone but the team’s organiser, and for an entry of a different team', async () => {
    const s = setup();
    s.world.addPerson('other', { dob: '1980-01-01' });
    expect((await refusal(s.service.list('other', 'team-1', s.e17))).status).toBe(404);
    expect((await refusal(s.service.list('org', 'team-2', s.e17))).status).toBe(404);
  });
});

describe('TournamentPlayersService.remove', () => {
  it('sets removedAt, clears everything typed or uploaded, kills the tokens and deletes the proof file', async () => {
    const s = setup();
    const added = await s.service.add('org', 'team-1', s.e17, { userId: 'kid', guardianPhone: '+44 7000 111111' });
    const row = s.world.players[0];
    Object.assign(row, {
      ageProofStatus: 'approved',
      ageProofKey: 'tournament-age-proof/p/f.pdf',
      emergencyName: 'Pat',
      emergencyRelationship: 'Parent',
      emergencyPhone: '+44 7000',
      withdrawTokenHash: 'h',
    });
    await s.service.remove('org', 'team-1', s.e17, added.id);
    expect(row).toMatchObject({
      emergencyName: null, emergencyRelationship: null, emergencyPhone: null, guardianPhone: null,
      consentTokenHash: null, consentTokenExpiresAt: null, withdrawTokenHash: null, ageProofKey: null,
      ageProofStatus: 'approved',
    });
    expect(row.removedAt).toEqual(s.world.now);
    expect(s.storage.delete).toHaveBeenCalledWith('tournament-age-proof/p/f.pdf');
    expect((await s.clearance.clearanceOfId(added.id))).toBe('removed');
  });

  it('sends a proof that was waiting for a decision back to none', async () => {
    const s = setup();
    const added = await s.service.add('org', 'team-1', s.e17, { userId: 'kid' });
    Object.assign(s.world.players[0], { ageProofStatus: 'submitted', ageProofKey: 'tournament-age-proof/p/f.pdf', ageProofSubmittedAt: s.world.now });
    await s.service.remove('org', 'team-1', s.e17, added.id);
    expect(s.world.players[0]).toMatchObject({ ageProofStatus: 'none', ageProofKey: null, ageProofSubmittedAt: null });
  });

  it('still succeeds when storage cannot delete the file', async () => {
    const s = setup();
    const added = await s.service.add('org', 'team-1', s.e17, { userId: 'kid' });
    s.world.players[0].ageProofKey = 'tournament-age-proof/p/f.pdf';
    s.storage.delete.mockRejectedValueOnce(new Error('down'));
    await expect(s.service.remove('org', 'team-1', s.e17, added.id)).resolves.toBeUndefined();
    expect(s.world.players[0].removedAt).not.toBeNull();
  });

  it('is a 404 for a player of someone else’s team or an unknown id, and a 409 once the tournament is over', async () => {
    const s = setup();
    const added = await s.service.add('org', 'team-1', s.e17, { userId: 'kid' });
    s.world.addPerson('other', { dob: '1980-01-01' });
    expect((await refusal(s.service.remove('other', 'team-1', s.e17, added.id))).status).toBe(404);
    expect((await refusal(s.service.remove('org', 'team-1', s.e17, 'nope'))).status).toBe(404);
    s.world.tournaments.find((t) => t.id === 't17')!.status = 'finished';
    expect((await refusal(s.service.remove('org', 'team-1', s.e17, added.id))).status).toBe(409);
  });

  it('a player can be removed while the tournament is running', async () => {
    const s = setup();
    const added = await s.service.add('org', 'team-1', s.e17, { userId: 'kid' });
    s.world.tournaments.find((t) => t.id === 't17')!.status = 'running';
    await expect(s.service.remove('org', 'team-1', s.e17, added.id)).resolves.toBeUndefined();
  });
});

describe('TournamentPlayersService.resendConsent', () => {
  it('replaces the link: the new one is emailed and the old hash is gone', async () => {
    const s = setup();
    const added = await s.service.add('org', 'team-1', s.e17, { userId: 'kid' });
    const oldHash = s.world.players[0].consentTokenHash;
    const oldToken = lastConsentToken(s.email);
    expect(await s.service.resendConsent('org', 'team-1', s.e17, added.id)).toEqual({ guardianAsked: true });
    expect(s.world.players[0].consentTokenHash).not.toBe(oldHash);
    expect(lastConsentToken(s.email)).not.toBe(oldToken);
    expect(s.email.sendTournamentGuardianConsentEmail).toHaveBeenCalledTimes(2);
  });

  it('is refused for an adult, for a guardian who already answered, and for a guardian who cannot be asked', async () => {
    const s = setup();
    const adult = await s.service.add('org', 'team-1', s.e30, { userId: 'ad' });
    expect((await refusal(s.service.resendConsent('org', 'team-1', s.e30, adult.id))).status).toBe(409);
    const kid = await s.service.add('org', 'team-1', s.e17, { userId: 'kid' });
    s.world.players.find((p) => p.userId === 'kid')!.consentStatus = 'given';
    expect((await refusal(s.service.resendConsent('org', 'team-1', s.e17, kid.id))).status).toBe(409);
    s.world.players.find((p) => p.userId === 'kid')!.consentStatus = 'pending';
    s.world.users.find((u) => u.id === 'kid')!.guardian = { email: 'p@example.test', consentStatus: 'pending' };
    expect(await refusal(s.service.resendConsent('org', 'team-1', s.e17, kid.id))).toEqual({ status: 403, message: GUARDIAN_CANT_BE_ASKED_MESSAGE });
  });

  it('is a 404 for someone who is not the organiser', async () => {
    const s = setup();
    const kid = await s.service.add('org', 'team-1', s.e17, { userId: 'kid' });
    s.world.addPerson('other', { dob: '1980-01-01' });
    expect((await refusal(s.service.resendConsent('other', 'team-1', s.e17, kid.id))).status).toBe(404);
  });
});

void CONTACT;
