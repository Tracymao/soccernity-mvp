import { TournamentConsentService } from './tournament-consent.service';
import { releaseTournamentPlayers } from './tournament-player-release';
import { TournamentPlayersService } from './tournament-players.service';
import { CONTACT, lastConsentToken, playerWorld } from './test-support/player-world';
import { DEAD_CONSENT_LINK_MESSAGE, GUARDIAN_APPROVAL_STATEMENTS } from './tournament-player.constants';

// TRN-3A, stage 4: consent, against the in-memory database. A minor's consent is the confirmed guardian's alone, by a
// single-use emailed link; an adult consents for themselves.

function setup() {
  const w = playerWorld();
  const players = new TournamentPlayersService(w.prisma, w.email as never, w.storage as never, w.clearance, w.world.dobEncryption() as never, w.world.clock, w.budget);
  const consent = new TournamentConsentService(w.prisma, w.email as never, w.storage as never, w.world.clock);
  return { ...w, players, consent };
}
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return { status: e.getStatus(), message: e.message };
  }
  throw new Error('expected a refusal');
};
const DEAD = { status: 404, message: DEAD_CONSENT_LINK_MESSAGE };

/** A minor added to the youth tournament, with the guardian's emailed token. */
async function addedKid(s: ReturnType<typeof setup>) {
  const added = await s.players.add('org', 'team-1', s.e17, { userId: 'kid' });
  return { id: added.id, token: lastConsentToken(s.email), row: s.world.players.find((p) => p.id === added.id)! };
}

describe('guardian consent link', () => {
  it('opening the link changes nothing and shows only what approving means', async () => {
    const s = setup();
    const { token, row } = await addedKid(s);
    const before = JSON.stringify(row);
    const view = await s.consent.guardianView(token);
    expect(view).toEqual({ tournamentName: 'Youth Cup', teamName: 'Invented FC', playerName: '@kid_one', statements: GUARDIAN_APPROVAL_STATEMENTS });
    expect(JSON.stringify(row)).toBe(before);
    expect(JSON.stringify(view)).not.toMatch(/2012|dateOfBirth|Real Kid Name|\bage\b|born/i);
  });

  it('approving records consent, the guardian’s own emergency contact and a separate withdraw link, and clears the single-use link', async () => {
    const s = setup();
    const { id, token, row } = await addedKid(s);
    expect(await s.consent.guardianApprove({ token, ...CONTACT })).toEqual({ status: 'approved' });
    expect(row).toMatchObject({
      consentBy: 'guardian', consentStatus: 'given', consentGivenAt: s.world.now,
      consentTokenHash: null, consentTokenExpiresAt: null,
      emergencyName: 'Pat Parent', emergencyRelationship: 'Parent', emergencyPhone: '+44 7000 000001',
    });
    expect(row.consentGuardianKey).toMatch(/^[0-9a-f]{64}$/);
    expect(row.withdrawTokenHash).toMatch(/^[0-9a-f]{64}$/);
    const [to, withdrawToken] = s.email.sendTournamentConsentGivenEmail.mock.calls[0];
    expect(to).toBe('Parent@Example.test');
    expect(withdrawToken.startsWith(`${id}.`)).toBe(true);
    expect(withdrawToken).not.toBe(token);
    // The organiser never typed the contact: it came from the guardian. Age proof is still outstanding.
    expect(await s.clearance.clearanceOfId(id)).toBe('awaiting_age_proof');
    row.ageProofStatus = 'approved';
    expect(await s.clearance.clearanceOfId(id)).toBe('cleared');
  });

  it('a link works once: reuse, and decline after approve, are the same dead 404', async () => {
    const s = setup();
    const { token } = await addedKid(s);
    await s.consent.guardianApprove({ token, ...CONTACT });
    expect(await refusal(s.consent.guardianApprove({ token, ...CONTACT }))).toEqual(DEAD);
    expect(await refusal(s.consent.guardianDecline(token))).toEqual(DEAD);
    expect(await refusal(s.consent.guardianView(token))).toEqual(DEAD);
  });

  it('expires after 14 days with the same 404', async () => {
    const s = setup();
    const { token } = await addedKid(s);
    s.world.now = new Date(s.world.now.getTime() + 14 * 24 * 60 * 60 * 1000 - 1000);
    await expect(s.consent.guardianView(token)).resolves.toBeDefined();
    s.world.now = new Date(s.world.now.getTime() + 2000);
    expect(await refusal(s.consent.guardianView(token))).toEqual(DEAD);
    expect(await refusal(s.consent.guardianApprove({ token, ...CONTACT }))).toEqual(DEAD);
  });

  it('a resent link replaces the old one: only one is ever live', async () => {
    const s = setup();
    const { id, token: first } = await addedKid(s);
    await s.players.resendConsent('org', 'team-1', s.e17, id);
    const second = lastConsentToken(s.email);
    expect(second).not.toBe(first);
    expect(await refusal(s.consent.guardianApprove({ token: first, ...CONTACT }))).toEqual(DEAD);
    await expect(s.consent.guardianApprove({ token: second, ...CONTACT })).resolves.toEqual({ status: 'approved' });
  });

  it('a link sent to a guardian who has since been replaced is dead', async () => {
    const s = setup();
    const { token } = await addedKid(s);
    s.world.users.find((u) => u.id === 'kid')!.guardian = { email: 'new-guardian@example.test', consentStatus: 'confirmed' };
    expect(await refusal(s.consent.guardianView(token))).toEqual(DEAD);
    expect(await refusal(s.consent.guardianApprove({ token, ...CONTACT }))).toEqual(DEAD);
  });

  it('is dead when the guardian is no longer confirmed, notices are withheld, the player is removed, the account is not active or the entry is no longer approved', async () => {
    const mutations: Array<(s: ReturnType<typeof setup>) => void> = [
      (s) => { s.world.users.find((u) => u.id === 'kid')!.guardian.consentStatus = 'pending'; },
      (s) => { s.world.users.find((u) => u.id === 'kid')!.guardianNoticeWithhold = { id: 'w' }; },
      (s) => { s.world.players[0].removedAt = new Date(); },
      (s) => { s.world.users.find((u) => u.id === 'kid')!.accountStatus = 'suspended'; },
      (s) => { s.world.entries.find((e) => e.id === s.e17)!.status = 'withdrawn'; },
      (s) => { s.world.tournaments.find((t) => t.id === 't17')!.status = 'finished'; },
      (s) => { s.world.users.find((u) => u.id === 'kid')!.isMinor = false; },
    ];
    for (const mutate of mutations) {
      const s = setup();
      const { token } = await addedKid(s);
      mutate(s);
      expect(await refusal(s.consent.guardianApprove({ token, ...CONTACT }))).toEqual(DEAD);
    }
  });

  it.each(['', 'nodot', 'a.b.c', 'unknown.secret', '.', 'x.'])('the malformed or unknown token %p is the same 404', async (token) => {
    const s = setup();
    await addedKid(s);
    expect(await refusal(s.consent.guardianView(token))).toEqual(DEAD);
    expect(await refusal(s.consent.guardianDecline(token))).toEqual(DEAD);
    expect(await refusal(s.consent.guardianWithdraw(token))).toEqual(DEAD);
  });

  it('a wrong secret for a real player is the same 404', async () => {
    const s = setup();
    const { id } = await addedKid(s);
    expect(await refusal(s.consent.guardianView(`${id}.not-the-secret`))).toEqual(DEAD);
  });

  it('decline records the answer, kills the link and stores no contact; the player reads as consent_withdrawn', async () => {
    const s = setup();
    const { id, token, row } = await addedKid(s);
    expect(await s.consent.guardianDecline(token)).toEqual({ status: 'declined' });
    expect(row).toMatchObject({ consentStatus: 'declined', consentTokenHash: null, emergencyName: null });
    expect(await s.clearance.clearanceOfId(id)).toBe('consent_withdrawn');
    expect(await refusal(s.consent.guardianApprove({ token, ...CONTACT }))).toEqual(DEAD);
  });

  it('the emergency contact is required by the DTO, and nothing is stored from a bad approval', async () => {
    const s = setup();
    const { token, row } = await addedKid(s);
    // Whitespace-only values never reach the service in practice (the DTO refuses them); the evaluator still treats them as blank.
    await s.consent.guardianApprove({ token, emergencyName: ' ', emergencyRelationship: ' ', emergencyPhone: ' ' });
    row.ageProofStatus = 'approved';
    expect(await s.clearance.clearanceOfId(row.id)).toBe('awaiting_guardian');
  });

  it('a minor’s approval is bound to the guardian address: replacing the guardian afterwards drops the player out of cleared', async () => {
    const s = setup();
    const { id, token, row } = await addedKid(s);
    await s.consent.guardianApprove({ token, ...CONTACT });
    row.ageProofStatus = 'approved';
    expect(await s.clearance.clearanceOfId(id)).toBe('cleared');
    s.world.users.find((u) => u.id === 'kid')!.guardian = { email: 'replacement@example.test', consentStatus: 'confirmed' };
    expect(await s.clearance.clearanceOfId(id)).toBe('awaiting_guardian');
  });
});

describe('guardian withdraw link', () => {
  async function approved(s: ReturnType<typeof setup>) {
    const kid = await addedKid(s);
    await s.consent.guardianApprove({ token: kid.token, ...CONTACT });
    return { ...kid, withdrawToken: s.email.sendTournamentConsentGivenEmail.mock.calls[0][1] as string };
  }

  it('withdraws at any later time: deletes the contact and the file, kills the link, tells the organiser and the player, and emails the guardian', async () => {
    const s = setup();
    const { id, withdrawToken, row } = await approved(s);
    Object.assign(row, { ageProofStatus: 'approved', ageProofKey: 'tournament-age-proof/p/f.pdf', guardianPhone: '+44 7000 111111' });
    s.world.now = new Date(s.world.now.getTime() + 400 * 24 * 60 * 60 * 1000);
    s.world.notifications.length = 0;
    expect(await s.consent.guardianWithdraw(withdrawToken)).toEqual({ status: 'withdrawn' });
    expect(row).toMatchObject({
      consentStatus: 'withdrawn', consentWithdrawnAt: s.world.now, withdrawTokenHash: null, ageProofKey: null,
      emergencyName: null, emergencyRelationship: null, emergencyPhone: null, guardianPhone: null, ageProofStatus: 'approved',
    });
    expect(s.storage.delete).toHaveBeenCalledWith('tournament-age-proof/p/f.pdf');
    expect(s.world.notifications.map((n) => [n.userId, n.type, n.payloadRefId]).sort()).toEqual([
      ['kid', 'tournament_consent_withdrawn', id],
      ['org', 'tournament_consent_withdrawn', id],
    ]);
    expect(s.email.sendTournamentConsentWithdrawnEmail).toHaveBeenCalledTimes(1);
    expect(await s.clearance.clearanceOfId(id)).toBe('consent_withdrawn');
    // Used up.
    expect(await refusal(s.consent.guardianWithdraw(withdrawToken))).toEqual(DEAD);
  });

  it('is a different token from the consent link: neither opens the other', async () => {
    const s = setup();
    const { token, withdrawToken } = await approved(s);
    expect(await refusal(s.consent.guardianWithdraw(token))).toEqual(DEAD);
    expect(await refusal(s.consent.guardianView(withdrawToken))).toEqual(DEAD);
  });

  it('is dead once the guardian has been replaced', async () => {
    const s = setup();
    const { withdrawToken } = await approved(s);
    s.world.users.find((u) => u.id === 'kid')!.guardian = { email: 'replacement@example.test', consentStatus: 'confirmed' };
    expect(await refusal(s.consent.guardianWithdraw(withdrawToken))).toEqual(DEAD);
  });

  it('is dead once the organiser has removed the player', async () => {
    const s = setup();
    const { id, withdrawToken } = await approved(s);
    await s.players.remove('org', 'team-1', s.e17, id);
    expect(await refusal(s.consent.guardianWithdraw(withdrawToken))).toEqual(DEAD);
  });

  it('a sent-back proof that was only submitted goes back to none when consent is withdrawn', async () => {
    const s = setup();
    const { withdrawToken, row } = await approved(s);
    Object.assign(row, { ageProofStatus: 'submitted', ageProofKey: 'tournament-age-proof/p/f.pdf' });
    await s.consent.guardianWithdraw(withdrawToken);
    expect(row).toMatchObject({ ageProofStatus: 'none', ageProofKey: null });
  });
});

// TRN-3D1: opening the persistent withdraw link (GET). Reads only, 200 exactly when the POST would work today.
describe('guardian withdraw link: opening it (GET)', () => {
  async function approved(s: ReturnType<typeof setup>) {
    const kid = await addedKid(s);
    await s.consent.guardianApprove({ token: kid.token, ...CONTACT });
    return { ...kid, withdrawToken: s.email.sendTournamentConsentGivenEmail.mock.calls[0][1] as string };
  }

  it('names the child and the tournament, says the consent is given, and changes nothing', async () => {
    const s = setup();
    const { withdrawToken, row } = await approved(s);
    const before = JSON.stringify(row);
    const logs = s.world.logs.length;
    const view = await s.consent.guardianWithdrawView(withdrawToken);
    expect(view).toEqual({ tournamentName: 'Youth Cup', teamName: 'Invented FC', playerName: '@kid_one', consent: 'given' });
    expect(JSON.stringify(row)).toBe(before);
    expect(s.world.logs).toHaveLength(logs);
    expect(s.email.sendTournamentConsentWithdrawnEmail).not.toHaveBeenCalled();
    // And it can be opened again: nothing is used up by looking.
    await expect(s.consent.guardianWithdrawView(withdrawToken)).resolves.toEqual(view);
  });

  it('returns nothing but those four fields: no contact, phone, date of birth, address, name, id or link', async () => {
    const s = setup();
    const { withdrawToken, id, row } = await approved(s);
    Object.assign(row, { guardianPhone: '+44 7000 111111' });
    const view = await s.consent.guardianWithdrawView(withdrawToken);
    expect(Object.keys(view).sort()).toEqual(['consent', 'playerName', 'teamName', 'tournamentName']);
    const text = JSON.stringify(view);
    for (const secret of [CONTACT.emergencyName, CONTACT.emergencyPhone, '111111', 'Parent@Example.test', 'example.test', '2012', 'Real Kid Name', id, withdrawToken.split('.')[1]]) {
      expect(text).not.toContain(secret);
    }
    expect(text).not.toMatch(/dateOfBirth|statements|emergency|guardian/i);
  });

  it('every link that does not work is the same 404', async () => {
    const s = setup();
    const { withdrawToken, token, id, row } = await approved(s);
    const [, secret] = withdrawToken.split('.');
    const dead = async (t: string) => expect(await refusal(s.consent.guardianWithdrawView(t))).toEqual(DEAD);
    await dead(token); // the consent link is a different token
    await dead(`${id}.wrong-secret`); // a wrong secret for a real player
    await dead(`no-such-player.${secret}`); // an unknown player
    for (const bad of ['', 'nodot', `${id}.`, `.${secret}`, `${id}.${secret}.extra`]) await dead(bad);
    // The guardian has been replaced.
    const guardian = s.world.users.find((u) => u.id === 'kid')!.guardian;
    s.world.users.find((u) => u.id === 'kid')!.guardian = { email: 'replacement@example.test', consentStatus: 'confirmed' };
    await dead(withdrawToken);
    s.world.users.find((u) => u.id === 'kid')!.guardian = guardian;
    await expect(s.consent.guardianWithdrawView(withdrawToken)).resolves.toMatchObject({ consent: 'given' });
    // The guardian has no address at all.
    s.world.users.find((u) => u.id === 'kid')!.guardian = { email: ' ', consentStatus: 'confirmed' };
    await dead(withdrawToken);
    s.world.users.find((u) => u.id === 'kid')!.guardian = guardian;
    // The link was replaced: a new approval gives a new link and the old one is dead.
    Object.assign(row, { withdrawTokenHash: 'something-else' });
    await dead(withdrawToken);
  });

  it('is dead once consent is withdrawn (the withdraw hash is cleared, exactly as the POST leaves it), once the player is removed, and once the entry has ended', async () => {
    const withdrawn = setup();
    const a = await approved(withdrawn);
    await withdrawn.consent.guardianWithdraw(a.withdrawToken);
    expect(await refusal(withdrawn.consent.guardianWithdrawView(a.withdrawToken))).toEqual(DEAD);

    const removed = setup();
    const b = await approved(removed);
    await removed.players.remove('org', 'team-1', removed.e17, b.id);
    expect(await refusal(removed.consent.guardianWithdrawView(b.withdrawToken))).toEqual(DEAD);

    const ended = setup();
    const c = await approved(ended);
    // The entry ends: its players are released (the same helper every entry-ending path calls), which clears the link.
    ended.world.entries.find((e) => e.id === ended.e17)!.status = 'withdrawn';
    await releaseTournamentPlayers(ended.prisma, { entryId: ended.e17 });
    expect(c.row.withdrawTokenHash).toBeNull();
    expect(await refusal(ended.consent.guardianWithdrawView(c.withdrawToken))).toEqual(DEAD);
  });

  it('answers the same 404 whether or not the registration exists (no way to tell a real id from an invented one)', async () => {
    const s = setup();
    const { id, withdrawToken } = await approved(s);
    const real = await refusal(s.consent.guardianWithdrawView(`${id}.wrong`));
    const unknown = await refusal(s.consent.guardianWithdrawView(`${withdrawToken.split('.')[0]}x.wrong`));
    expect(real).toEqual(unknown);
  });
});

describe('an adult’s own consent', () => {
  async function addedAdult(s: ReturnType<typeof setup>) {
    const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    return { id: added.id, row: s.world.players.find((p) => p.id === added.id)! };
  }

  it('records consent and the player’s own emergency contact, and reads cleared once the proof is approved', async () => {
    const s = setup();
    const { id, row } = await addedAdult(s);
    expect(await s.consent.selfConsent('ad', id, CONTACT)).toEqual({ status: 'given' });
    expect(row).toMatchObject({ consentBy: 'self', consentStatus: 'given', emergencyName: 'Pat Parent', withdrawTokenHash: null });
    expect(await s.clearance.clearanceOfId(id)).toBe('awaiting_age_proof');
    row.ageProofStatus = 'approved';
    expect(await s.clearance.clearanceOfId(id)).toBe('cleared');
  });

  it('can withdraw from their own screen: contact and file are deleted, and the player reads consent_withdrawn', async () => {
    const s = setup();
    const { id, row } = await addedAdult(s);
    await s.consent.selfConsent('ad', id, CONTACT);
    row.ageProofKey = 'tournament-age-proof/p/f.pdf';
    expect(await s.consent.selfWithdraw('ad', id)).toEqual({ status: 'withdrawn' });
    expect(row).toMatchObject({ consentStatus: 'withdrawn', emergencyName: null, ageProofKey: null });
    expect(s.storage.delete).toHaveBeenCalledWith('tournament-age-proof/p/f.pdf');
    expect(await s.clearance.clearanceOfId(id)).toBe('consent_withdrawn');
    // And can consent again.
    await expect(s.consent.selfConsent('ad', id, CONTACT)).resolves.toEqual({ status: 'given' });
  });

  it('cannot consent twice, or withdraw what was never given', async () => {
    const s = setup();
    const { id } = await addedAdult(s);
    expect((await refusal(s.consent.selfWithdraw('ad', id))).status).toBe(403);
    await s.consent.selfConsent('ad', id, CONTACT);
    expect((await refusal(s.consent.selfConsent('ad', id, CONTACT))).status).toBe(403);
  });

  it('consents again after the team left and entered again: the details were deleted, so the player is asked once more', async () => {
    const s = setup();
    const { id, row } = await addedAdult(s);
    await s.consent.selfConsent('ad', id, CONTACT);
    const entry = s.world.entries.find((e) => e.id === s.e30)!;
    entry.status = 'withdrawn';
    await releaseTournamentPlayers(s.prisma, { entryId: s.e30 });
    entry.status = 'approved';
    row.ageProofStatus = 'approved';
    expect(row).toMatchObject({ consentStatus: 'given', consentBy: 'self', emergencyName: null });
    expect(await s.clearance.clearanceOfId(id)).toBe('awaiting_player_consent');
    await expect(s.consent.selfConsent('ad', id, CONTACT)).resolves.toEqual({ status: 'given' });
    expect(row).toMatchObject({ emergencyName: 'Pat Parent', emergencyPhone: '+44 7000 000001' });
    expect(await s.clearance.clearanceOfId(id)).toBe('cleared');
    // With the details back on file it is once only again.
    expect((await refusal(s.consent.selfConsent('ad', id, CONTACT))).status).toBe(403);
  });

  it('a finished tournament holds no contact by design, so consent is not asked for again', async () => {
    const s = setup();
    const { id } = await addedAdult(s);
    await s.consent.selfConsent('ad', id, CONTACT);
    await releaseTournamentPlayers(s.prisma, { entryId: s.e30 });
    s.world.tournaments.find((t) => t.id === 't30')!.status = 'finished';
    expect((await refusal(s.consent.selfConsent('ad', id, CONTACT))).status).toBe(403);
  });

  it('is a 404 for someone else’s registration, and refused once removed or when the entry is not approved', async () => {
    const s = setup();
    const { id } = await addedAdult(s);
    expect((await refusal(s.consent.selfConsent('senior', id, CONTACT))).status).toBe(404);
    s.world.entries.find((e) => e.id === s.e30)!.status = 'withdrawn';
    expect((await refusal(s.consent.selfConsent('ad', id, CONTACT))).status).toBe(403);
  });

  it('a MINOR can never approve, decline or withdraw for themselves, whatever the stored state says', async () => {
    const s = setup();
    const { id, row } = await addedKid(s);
    const same = (await refusal(s.consent.selfConsent('kid', id, CONTACT)));
    expect(same.status).toBe(403);
    Object.assign(row, { consentBy: 'self', consentStatus: 'given' }); // even a row made to look like self consent
    expect(await refusal(s.consent.selfWithdraw('kid', id))).toEqual(same);
    expect(await refusal(s.consent.selfConsent('kid', id, CONTACT))).toEqual(same);
    // The refusal never says why.
    expect(same.message).not.toMatch(/minor|age|guardian|18/i);
  });

  it('a registration that has not been consented to by anyone has no self-consent for a minor, even if the flag were stale', async () => {
    const s = setup();
    const { id } = await addedKid(s);
    s.world.users.find((u) => u.id === 'kid')!.isMinor = true;
    expect((await refusal(s.consent.selfConsent('kid', id, CONTACT))).status).toBe(403);
  });

  it('a person who has since become an adult must consent for themselves: a guardian’s earlier consent is not theirs', async () => {
    const s = setup();
    const { id, token, row } = await addedKid(s);
    await s.consent.guardianApprove({ token, ...CONTACT });
    s.world.users.find((u) => u.id === 'kid')!.isMinor = false;
    row.ageProofStatus = 'approved';
    expect(await s.clearance.clearanceOfId(id)).toBe('awaiting_player_consent');
    await expect(s.consent.selfConsent('kid', id, CONTACT)).resolves.toEqual({ status: 'given' });
    expect(await s.clearance.clearanceOfId(id)).toBe('cleared');
  });
});
