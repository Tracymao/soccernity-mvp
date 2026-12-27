import { createHash } from 'node:crypto';
import {
  GUARDIAN_ASKED_TOO_OFTEN_MESSAGE,
  GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY,
  GUARDIAN_RESENDS_PER_REGISTRATION_PER_DAY,
  GUARDIAN_SAID_NO_RECENTLY_MESSAGE,
  NO_ASK_AGAIN_DAYS,
} from '../guardian-consent-history/guardian-consent-history.constants';
import { TournamentConsentService } from './tournament-consent.service';
import { TournamentPlayersService } from './tournament-players.service';
import { CONTACT, lastConsentToken, playerWorld } from './test-support/player-world';

// The guardian consent history, the 30-day rule, the limits on asking a guardian, and what a guardian's "no" releases,
// for tournament players, against the in-memory database.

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
const DAY = 24 * 60 * 60 * 1000;
const sha = (token: string) => createHash('sha256').update(`consent-event|${token}`).digest('hex');
const eventsOf = (s: ReturnType<typeof setup>) => s.world.consentEvents.map((e) => e.event);

async function addedKid(s: ReturnType<typeof setup>, userId = 'kid') {
  const added = await s.players.add('org', 'team-1', s.e17, { userId });
  return { id: added.id, token: lastConsentToken(s.email), row: s.world.players.find((p) => p.id === added.id)! };
}

describe('consent history: one row per event, written with the change it describes', () => {
  it('records requested, given and withdrawn with the wording version and a hash of the link, never the link', async () => {
    const s = setup();
    const { id, token } = await addedKid(s);
    await s.consent.guardianApprove({ token, ...CONTACT });
    const withdrawToken = s.email.sendTournamentConsentGivenEmail.mock.calls[0][1] as string;
    await s.consent.guardianWithdraw(withdrawToken);

    expect(s.world.consentEvents.map((e) => [e.kind, e.subjectId, e.event, e.wordingVersion, e.tokenHash])).toEqual([
      ['tournament_player', id, 'requested', 'tournament-v1', sha(token)],
      ['tournament_player', id, 'given', 'tournament-v1', sha(token)],
      ['tournament_player', id, 'withdrawn', 'tournament-v1', sha(withdrawToken)],
    ]);
    const text = JSON.stringify(s.world.consentEvents);
    expect(text).not.toContain(token);
    expect(text).not.toContain(withdrawToken);
  });

  it('records declined, and a resend is a new "requested" with the new link’s hash', async () => {
    const s = setup();
    const { id, token: first } = await addedKid(s);
    await s.players.resendConsent('org', 'team-1', s.e17, id);
    const second = lastConsentToken(s.email);
    await s.consent.guardianDecline(second);
    expect(s.world.consentEvents.map((e) => [e.event, e.tokenHash])).toEqual([
      ['requested', sha(first)],
      ['requested', sha(second)],
      ['declined', sha(second)],
    ]);
  });

  it('records a cancelled when the organiser removes a registration the guardian had not answered, and nothing for one they had', async () => {
    const s = setup();
    const { id } = await addedKid(s);
    await s.players.remove('org', 'team-1', s.e17, id);
    expect(eventsOf(s)).toEqual(['requested', 'cancelled']);
    expect(s.world.consentEvents[1].tokenHash).toBeNull();

    const s2 = setup();
    const kid = await addedKid(s2);
    await s2.consent.guardianApprove({ token: kid.token, ...CONTACT });
    await s2.players.remove('org', 'team-1', s2.e17, kid.id);
    expect(eventsOf(s2)).toEqual(['requested', 'given']);
  });

  it('holds no name, email address, IP address or user agent: only the seven columns', async () => {
    const s = setup();
    const { token } = await addedKid(s);
    await s.consent.guardianApprove({ token, ...CONTACT });
    for (const e of s.world.consentEvents) {
      // (The in-memory table adds updatedAt to every row it holds; the real table has no such column.)
      expect(Object.keys(e).filter((k) => k !== 'updatedAt').sort()).toEqual(['createdAt', 'event', 'id', 'kind', 'subjectId', 'tokenHash', 'wordingVersion']);
    }
    expect(JSON.stringify(s.world.consentEvents)).not.toMatch(/example|Parent|kid_one|Pat/i);
  });

  it('a change without its record cannot happen: if the history write fails, the answer is not stored', async () => {
    const s = setup();
    const { id, token } = await addedKid(s);
    s.prisma.guardianConsentEvent.create.mockRejectedValueOnce(new Error('boom'));
    await expect(s.consent.guardianDecline(token)).rejects.toThrow('boom');
    // (The failed transaction put the in-memory tables back, so the row is read again.)
    expect(s.world.players.find((p) => p.id === id)).toMatchObject({ consentStatus: 'pending' });
    expect(s.world.consentEvents.map((e) => e.event)).toEqual(['requested']);
    // And the link still works afterwards.
    await expect(s.consent.guardianApprove({ token, ...CONTACT })).resolves.toEqual({ status: 'approved' });
  });

  it('a record without its change cannot happen: a refused request leaves no row behind', async () => {
    const s = setup();
    const { token } = await addedKid(s);
    await s.consent.guardianDecline(token);
    const before = s.world.consentEvents.length;
    await refusal(s.consent.guardianDecline(token));
    await refusal(s.consent.guardianApprove({ token, ...CONTACT }));
    expect(s.world.consentEvents).toHaveLength(before);
  });
});

describe('a guardian’s no releases the child’s age proof', () => {
  it('declining deletes the file, clears the key and takes a waiting proof out of the queue, and keeps the rest', async () => {
    const s = setup();
    const { token, row } = await addedKid(s);
    Object.assign(row, { guardianPhone: '+44 7000 111111', ageProofStatus: 'submitted', ageProofKey: 'tournament-age-proof/p/f.jpg', ageProofSubmittedAt: s.world.now });
    await s.consent.guardianDecline(token);
    expect(row).toMatchObject({
      consentStatus: 'declined', ageProofKey: null, ageProofStatus: 'none', ageProofSubmittedAt: null,
      // Everything else on the registration is as it was.
      guardianPhone: '+44 7000 111111', removedAt: null,
    });
    expect(s.storage.delete).toHaveBeenCalledWith('tournament-age-proof/p/f.jpg');
  });

  it('a proof that was already decided keeps its outcome but loses its file', async () => {
    const s = setup();
    const { token, row } = await addedKid(s);
    Object.assign(row, { ageProofStatus: 'approved', ageProofKey: 'tournament-age-proof/p/f.jpg' });
    await s.consent.guardianDecline(token);
    expect(row).toMatchObject({ ageProofStatus: 'approved', ageProofKey: null });
    expect(s.storage.delete).toHaveBeenCalledWith('tournament-age-proof/p/f.jpg');
  });

  it('withdrawing does the same through the same release (kept as it was)', async () => {
    const s = setup();
    const { token, row } = await addedKid(s);
    await s.consent.guardianApprove({ token, ...CONTACT });
    Object.assign(row, { ageProofStatus: 'submitted', ageProofKey: 'tournament-age-proof/p/g.jpg' });
    await s.consent.guardianWithdraw(s.email.sendTournamentConsentGivenEmail.mock.calls[0][1]);
    expect(row).toMatchObject({ consentStatus: 'withdrawn', ageProofKey: null, ageProofStatus: 'none' });
    expect(s.storage.delete).toHaveBeenCalledWith('tournament-age-proof/p/g.jpg');
  });
});

describe('no asking again after a no', () => {
  async function declinedAndRemoved(s: ReturnType<typeof setup>, how: 'decline' | 'withdraw') {
    const kid = await addedKid(s);
    if (how === 'decline') {
      await s.consent.guardianDecline(kid.token);
    } else {
      await s.consent.guardianApprove({ token: kid.token, ...CONTACT });
      await s.consent.guardianWithdraw(s.email.sendTournamentConsentGivenEmail.mock.calls[0][1]);
    }
    await s.players.remove('org', 'team-1', s.e17, kid.id);
    s.email.sendTournamentGuardianConsentEmail.mockClear();
    return kid;
  }

  it.each(['decline', 'withdraw'] as const)('after a %s, re-adding within 30 days adds the player but sends no email and says why', async (how) => {
    const s = setup();
    const kid = await declinedAndRemoved(s, how);
    s.world.now = new Date(s.world.now.getTime() + (NO_ASK_AGAIN_DAYS - 1) * DAY);
    const again = await s.players.add('org', 'team-1', s.e17, { userId: 'kid' });
    expect(again).toMatchObject({ id: kid.id, notice: GUARDIAN_SAID_NO_RECENTLY_MESSAGE });
    expect(s.email.sendTournamentGuardianConsentEmail).not.toHaveBeenCalled();
    expect(s.world.players.find((p) => p.id === kid.id)).toMatchObject({ consentStatus: 'none', consentTokenHash: null });
  });

  it('asking too soon through the resend is refused with the same plain message, and no email goes out', async () => {
    const s = setup();
    const kid = await declinedAndRemoved(s, 'decline');
    await s.players.add('org', 'team-1', s.e17, { userId: 'kid' });
    expect(await refusal(s.players.resendConsent('org', 'team-1', s.e17, kid.id))).toEqual({ status: 409, message: GUARDIAN_SAID_NO_RECENTLY_MESSAGE });
    expect(s.email.sendTournamentGuardianConsentEmail).not.toHaveBeenCalled();
  });

  it('after 30 days the guardian can be asked again', async () => {
    const s = setup();
    await declinedAndRemoved(s, 'decline');
    s.world.now = new Date(s.world.now.getTime() + NO_ASK_AGAIN_DAYS * DAY + 1000);
    const again = await s.players.add('org', 'team-1', s.e17, { userId: 'kid' });
    expect(again).not.toHaveProperty('notice');
    expect(s.email.sendTournamentGuardianConsentEmail).toHaveBeenCalledTimes(1);
  });

  it('another player’s guardian is not affected', async () => {
    const s = setup();
    await declinedAndRemoved(s, 'decline');
    await s.players.add('org', 'team-1', s.e17, { userId: 'edge' });
    expect(s.email.sendTournamentGuardianConsentEmail).toHaveBeenCalledTimes(1);
  });

  it('re-adding keeps the earlier consent timestamps instead of overwriting them', async () => {
    const s = setup();
    const kid = await addedKid(s);
    await s.consent.guardianApprove({ token: kid.token, ...CONTACT });
    const givenAt = kid.row.consentGivenAt as Date;
    expect(givenAt).toBeInstanceOf(Date);
    await s.consent.guardianWithdraw(s.email.sendTournamentConsentGivenEmail.mock.calls[0][1]);
    const withdrawnAt = kid.row.consentWithdrawnAt as Date;
    expect(withdrawnAt).toBeInstanceOf(Date);
    await s.players.remove('org', 'team-1', s.e17, kid.id);
    s.world.now = new Date(s.world.now.getTime() + NO_ASK_AGAIN_DAYS * DAY + 1000);
    await s.players.add('org', 'team-1', s.e17, { userId: 'kid' });
    expect(kid.row).toMatchObject({ consentStatus: 'pending', consentGivenAt: givenAt, consentWithdrawnAt: withdrawnAt });
  });
});

describe('limits on asking one guardian', () => {
  it('a new request counts against the per-address daily limit across tournaments, and past it the player is added without an email', async () => {
    const s = setup();
    for (let i = 0; i < GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY; i++) await s.budget.reserveNew('parent@example.test');
    const result = await s.players.add('org', 'team-1', s.e17, { userId: 'kid' }); // guardian address differs only by case
    expect(result).toMatchObject({ notice: GUARDIAN_ASKED_TOO_OFTEN_MESSAGE });
    expect(s.email.sendTournamentGuardianConsentEmail).not.toHaveBeenCalled();
    expect(s.world.consentEvents).toHaveLength(0);
    // Another guardian is unaffected.
    await s.players.add('org', 'team-1', s.e17, { userId: 'edge' });
    expect(s.email.sendTournamentGuardianConsentEmail).toHaveBeenCalledTimes(1);
  });

  it('the fifth new request to one address goes out and the sixth does not (same address in two tournaments)', async () => {
    const s = setup();
    for (const id of ['k1', 'k2', 'k3']) {
      s.world.addPerson(id, { dob: '2012-05-05', minor: true, username: id, guardianEmail: 'shared@example.test' });
      s.world.addMember(id, 'team-1');
    }
    for (const id of ['k1', 'k2', 'k3']) await s.players.add('org', 'team-1', s.e17, { userId: id });
    const [k1] = ['k1'];
    await s.players.add('org', 'team-1', s.e30, { userId: k1 });
    await s.players.add('org', 'team-1', s.e30, { userId: 'k2' });
    expect(s.email.sendTournamentGuardianConsentEmail).toHaveBeenCalledTimes(5);
    const sixth = await s.players.add('org', 'team-1', s.e30, { userId: 'k3' });
    expect(sixth).toMatchObject({ notice: GUARDIAN_ASKED_TOO_OFTEN_MESSAGE });
    expect(s.email.sendTournamentGuardianConsentEmail).toHaveBeenCalledTimes(5);
  });

  it('a resend is limited per registration, and the limit counts only resends', async () => {
    const s = setup();
    const { id } = await addedKid(s);
    for (let i = 0; i < GUARDIAN_RESENDS_PER_REGISTRATION_PER_DAY; i++) await s.players.resendConsent('org', 'team-1', s.e17, id);
    expect(await refusal(s.players.resendConsent('org', 'team-1', s.e17, id))).toEqual({ status: 429, message: GUARDIAN_ASKED_TOO_OFTEN_MESSAGE });
    // 1 on add + 3 resends = 4 emails; the refused one sent nothing and made no history row.
    expect(s.email.sendTournamentGuardianConsentEmail).toHaveBeenCalledTimes(4);
    expect(eventsOf(s)).toEqual(['requested', 'requested', 'requested', 'requested']);
  });

  it('a resend also counts against the per-address limit, shared with new requests', async () => {
    const s = setup();
    const { id } = await addedKid(s);
    for (let i = 0; i < GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY - 1; i++) await s.budget.reserveNew('Parent@Example.test');
    expect(await refusal(s.players.resendConsent('org', 'team-1', s.e17, id))).toEqual({ status: 429, message: GUARDIAN_ASKED_TOO_OFTEN_MESSAGE });
  });

  it('a resend that does not commit gives its allowance back', async () => {
    const s = setup();
    const { id } = await addedKid(s);
    s.prisma.guardianConsentEvent.create.mockRejectedValueOnce(new Error('boom'));
    await expect(s.players.resendConsent('org', 'team-1', s.e17, id)).rejects.toThrow('boom');
    for (let i = 0; i < GUARDIAN_RESENDS_PER_REGISTRATION_PER_DAY; i++) await s.players.resendConsent('org', 'team-1', s.e17, id);
  });

  it('fails closed when Redis is down: no email, the player is still added', async () => {
    const s = setup();
    s.redis.eval = async () => {
      throw new Error('ECONNREFUSED');
    };
    const result = await s.players.add('org', 'team-1', s.e17, { userId: 'kid' });
    expect(result).toMatchObject({ notice: GUARDIAN_ASKED_TOO_OFTEN_MESSAGE });
    expect(s.email.sendTournamentGuardianConsentEmail).not.toHaveBeenCalled();
  });
});
