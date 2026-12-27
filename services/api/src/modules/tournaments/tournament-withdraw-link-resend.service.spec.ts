import { TournamentConsentService } from './tournament-consent.service';
import { TournamentPlayersService } from './tournament-players.service';
import { CONTACT, lastConsentToken, playerWorld } from './test-support/player-world';
import { DEAD_CONSENT_LINK_MESSAGE } from './tournament-player.constants';
import { TournamentWithdrawLinkResendService } from './tournament-withdraw-link-resend.service';
import { GUARDIAN_WITHDRAW_LINK_RESENDS_PER_REGISTRATION_PER_DAY } from '../guardian-consent-history/guardian-consent-history.constants';
import { withdrawLinkHash } from './tournament-consent.util';

// A guardian asks for the withdraw link again. The stored hash is replaced (the secret is never stored, so the old link
// cannot be rebuilt), the new link goes to the address on file, the old link stops working, and the answer is the same
// for every registration and every state.

function setup() {
  const w = playerWorld();
  const players = new TournamentPlayersService(w.prisma, w.email as never, w.storage as never, w.clearance, w.world.dobEncryption() as never, w.world.clock, w.budget);
  const consent = new TournamentConsentService(w.prisma, w.email as never, w.storage as never, w.world.clock);
  const resend = new TournamentWithdrawLinkResendService(w.prisma, w.email as never, w.budget);
  return { ...w, players, consent, resend };
}
type S = ReturnType<typeof setup>;

const DEAD = { status: 404, message: DEAD_CONSENT_LINK_MESSAGE };
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return { status: e.getStatus(), message: e.message };
  }
  throw new Error('expected a refusal');
};

/** A minor whose guardian approved: the registration id, the first withdraw link and the stored row. */
async function approved(s: S) {
  const added = await s.players.add('org', 'team-1', s.e17, { userId: 'kid' });
  await s.consent.guardianApprove({ token: lastConsentToken(s.email), ...CONTACT });
  // A getter: the in-memory database swaps its rows for copies when a transaction throws, so a held reference goes stale.
  return {
    id: added.id,
    get row() {
      return s.world.players.find((p) => p.id === added.id)!;
    },
    firstLink: s.email.sendTournamentConsentGivenEmail.mock.calls[0][1] as string,
  };
}
const kid = (s: S) => s.world.users.find((u) => u.id === 'kid')!;
const sentLinks = (s: S) => s.email.sendTournamentWithdrawLinkEmail.mock.calls.map((c) => c[1] as string);
const tableOf = (s: S) => JSON.stringify([s.world.players, s.world.consentEvents, s.world.notifications]);
const counter = (s: S, id: string) => s.redis.counters.get(`guardian-request:withdraw-link:${id}`) ?? 0;

describe('asking for the withdraw link again: a registration whose approval stands', () => {
  it('replaces the stored hash, emails one new link to the address on file, and the old link no longer works', async () => {
    const s = setup();
    const approvedReg = await approved(s);
    const { id, firstLink } = approvedReg;
    const row = (): any => approvedReg.row;
    const hashBefore = row().withdrawTokenHash;
    await expect(s.resend.resend(id)).resolves.toBeUndefined();

    expect(row().withdrawTokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row().withdrawTokenHash).not.toBe(hashBefore);
    expect(s.email.sendTournamentWithdrawLinkEmail).toHaveBeenCalledTimes(1);
    const [to, newLink, data] = s.email.sendTournamentWithdrawLinkEmail.mock.calls[0];
    expect(to).toBe('Parent@Example.test');
    expect(newLink).not.toBe(firstLink);
    expect(newLink.startsWith(`${id}.`)).toBe(true);
    expect(data).toEqual({ childName: '@kid_one', tournamentName: 'Youth Cup', teamName: 'Invented FC' });

    // The old link is dead, in the read and in the write; the new one opens and withdraws.
    expect(await refusal(s.consent.guardianWithdrawView(firstLink))).toEqual(DEAD);
    expect(await refusal(s.consent.guardianWithdraw(firstLink))).toEqual(DEAD);
    await expect(s.consent.guardianWithdrawView(newLink)).resolves.toMatchObject({ consent: 'given', playerName: '@kid_one' });
    await expect(s.consent.guardianWithdraw(newLink)).resolves.toEqual({ status: 'withdrawn' });
    expect(row()).toMatchObject({ consentStatus: 'withdrawn', withdrawTokenHash: null });
  });

  it('stores only a hash of the new link (not the token), and writes no history row and changes nothing else about the registration', async () => {
    const s = setup();
    const approvedReg = await approved(s);
    const { id } = approvedReg;
    const row = (): any => approvedReg.row;
    const eventsBefore = s.world.consentEvents.length;
    const restBefore: Record<string, unknown> = structuredClone(row());
    delete restBefore.withdrawTokenHash;
    delete restBefore.updatedAt;
    await s.resend.resend(id);
    const [, newLink] = s.email.sendTournamentWithdrawLinkEmail.mock.calls[0];
    const secret = (newLink as string).slice(id.length + 1);
    expect(row().withdrawTokenHash).toBe(withdrawLinkHash(secret, 'Parent@Example.test'));
    expect(JSON.stringify(s.world.players)).not.toContain(secret);
    expect(JSON.stringify(s.world.consentEvents)).not.toContain(secret);
    expect(s.world.consentEvents).toHaveLength(eventsBefore);
    const restAfter: Record<string, unknown> = structuredClone(row());
    delete restAfter.withdrawTokenHash;
    delete restAfter.updatedAt;
    expect(restAfter).toEqual(restBefore);
  });

  it('every ask makes a newer link: the one before it stops working', async () => {
    const s = setup();
    const { id } = await approved(s);
    await s.resend.resend(id);
    await s.resend.resend(id);
    const [first, second] = sentLinks(s);
    expect(await refusal(s.consent.guardianWithdrawView(first))).toEqual(DEAD);
    await expect(s.consent.guardianWithdrawView(second)).resolves.toBeDefined();
  });

  it('if the email is not accepted the new hash stays, nothing is undone, and the guardian can ask again', async () => {
    const s = setup();
    const approvedReg = await approved(s);
    const { id, firstLink } = approvedReg;
    const row = (): any => approvedReg.row;
    s.email.sendTournamentWithdrawLinkEmail.mockResolvedValueOnce(false);
    await expect(s.resend.resend(id)).resolves.toBeUndefined();
    // The stored hash was replaced, and the link that was not delivered is the only one that matches it.
    const lost = sentLinks(s)[0];
    expect(await refusal(s.consent.guardianWithdrawView(firstLink))).toEqual(DEAD);
    await expect(s.consent.guardianWithdrawView(lost)).resolves.toBeDefined();
    expect(row().withdrawTokenHash).not.toBeNull();
    // Asking again sends a link that works.
    await s.resend.resend(id);
    await expect(s.consent.guardianWithdrawView(sentLinks(s)[1])).resolves.toBeDefined();
  });

  it('if the write does not commit, the old hash stays, no email is sent and the count is given back', async () => {
    const s = setup();
    const approvedReg = await approved(s);
    const { id, firstLink } = approvedReg;
    const row = (): any => approvedReg.row;
    const hashBefore = row().withdrawTokenHash;
    const failing = jest.spyOn(s.prisma.tournamentPlayer, 'updateMany').mockRejectedValueOnce(new Error('database went away'));
    await expect(s.resend.resend(id)).rejects.toThrow('database went away');
    failing.mockRestore();
    expect(row().withdrawTokenHash).toBe(hashBefore);
    expect(s.email.sendTournamentWithdrawLinkEmail).not.toHaveBeenCalled();
    expect(counter(s, id)).toBe(0);
    await expect(s.consent.guardianWithdrawView(firstLink)).resolves.toBeDefined();
  });

  it('a write that finds the hash already changed does nothing and gives the count back', async () => {
    const s = setup();
    const approvedReg = await approved(s);
    const { id } = approvedReg;
    const row = (): any => approvedReg.row;
    const real = s.prisma.tournamentPlayer.updateMany;
    // Someone else replaces the hash between this ask's read and its write.
    const spy = jest.spyOn(s.prisma.tournamentPlayer, 'updateMany').mockImplementationOnce(async (args: any) => {
      row().withdrawTokenHash = 'f'.repeat(64);
      return real(args);
    });
    await expect(s.resend.resend(id)).resolves.toBeUndefined();
    spy.mockRestore();
    expect(row().withdrawTokenHash).toBe('f'.repeat(64));
    expect(s.email.sendTournamentWithdrawLinkEmail).not.toHaveBeenCalled();
    expect(counter(s, id)).toBe(0);
  });
});

describe('asking for the withdraw link again: every other state is a silent no-op', () => {
  const noops: Array<[string, (s: S, id: string) => void | Promise<void>]> = [
    ['an id that matches no registration', () => undefined],
    ['consent withdrawn by the guardian', async (s) => { await s.consent.guardianWithdraw(s.email.sendTournamentConsentGivenEmail.mock.calls[0][1]); }],
    ['consent still pending', (s, id) => { Object.assign(s.world.players.find((p) => p.id === id)!, { consentStatus: 'pending', withdrawTokenHash: null }); }],
    ['consent declined', (s, id) => { Object.assign(s.world.players.find((p) => p.id === id)!, { consentStatus: 'declined', withdrawTokenHash: null }); }],
    ['consent never asked for', (s, id) => { Object.assign(s.world.players.find((p) => p.id === id)!, { consentBy: 'none', consentStatus: 'none', withdrawTokenHash: null }); }],
    ['an adult player who consented for themselves', (s, id) => { Object.assign(s.world.players.find((p) => p.id === id)!, { consentBy: 'self', withdrawTokenHash: null }); }],
    ['a registration the organiser removed', (s, id) => { s.world.players.find((p) => p.id === id)!.removedAt = new Date(); }],
    ['a guardian with no address on file', (s) => { kid(s).guardian.email = '  '; }],
    ['no guardian on the account', (s) => { kid(s).guardian = null; }],
    ['a guardian who is no longer confirmed', (s) => { kid(s).guardian.consentStatus = 'pending'; }],
    ['guardian notices withheld for the account', (s) => { kid(s).guardianNoticeWithhold = { id: 'w' }; }],
    ['a guardian who has since been replaced', (s) => { kid(s).guardian = { email: 'replacement@example.test', consentStatus: 'confirmed' }; }],
  ];

  it.each(noops)('%s', async (_name, arrange) => {
    const s = setup();
    const { id } = await approved(s);
    await arrange(s, id);
    const target = _name === 'an id that matches no registration' ? '11111111-1111-4111-8111-111111111111' : id;
    const before = tableOf(s);
    await expect(s.resend.resend(target)).resolves.toBeUndefined();
    expect(s.email.sendTournamentWithdrawLinkEmail).not.toHaveBeenCalled();
    expect(tableOf(s)).toBe(before);
    expect(counter(s, id)).toBe(0);
  });
});

describe('asking for the withdraw link again: the limit per registration', () => {
  it('allows 3 per registration per 24 hours; the next asks change nothing and send nothing', async () => {
    const s = setup();
    const approvedReg = await approved(s);
    const { id } = approvedReg;
    const row = (): any => approvedReg.row;
    expect(GUARDIAN_WITHDRAW_LINK_RESENDS_PER_REGISTRATION_PER_DAY).toBe(3);
    for (let i = 0; i < 5; i++) await s.resend.resend(id);
    expect(s.email.sendTournamentWithdrawLinkEmail).toHaveBeenCalledTimes(3);
    // The third link is still the live one.
    const live = sentLinks(s)[2];
    expect(row().withdrawTokenHash).toBe(withdrawLinkHash(live.slice(id.length + 1), 'Parent@Example.test'));
  });

  it('is counted per registration: another registration is not held back', async () => {
    const s = setup();
    const a = await approved(s);
    for (let i = 0; i < 3; i++) await s.resend.resend(a.id);
    s.email.sendTournamentWithdrawLinkEmail.mockClear();
    // A second approved registration for another child.
    const second = await s.players.add('org', 'team-1', s.e17, { userId: 'edge' });
    await s.consent.guardianApprove({ token: lastConsentToken(s.email), ...CONTACT });
    await s.resend.resend(second.id);
    expect(s.email.sendTournamentWithdrawLinkEmail).toHaveBeenCalledTimes(1);
  });

  it('does not use the consent resend counters, and a no-op does not use any', async () => {
    const s = setup();
    const { id } = await approved(s);
    const before = new Map(s.redis.counters);
    await s.resend.resend(id);
    const after = [...s.redis.counters.keys()].filter((k) => !before.has(k));
    expect(after).toEqual([`guardian-request:withdraw-link:${id}`]);
  });

  it('when Redis cannot be reached nothing is sent or changed and the answer is the same', async () => {
    const s = setup();
    const approvedReg = await approved(s);
    const { id } = approvedReg;
    const row = (): any => approvedReg.row;
    const hashBefore = row().withdrawTokenHash;
    s.redis.eval = jest.fn().mockRejectedValue(new Error('down'));
    await expect(s.resend.resend(id)).resolves.toBeUndefined();
    expect(row().withdrawTokenHash).toBe(hashBefore);
    expect(s.email.sendTournamentWithdrawLinkEmail).not.toHaveBeenCalled();
  });
});

describe('asking for the withdraw link again: two asks at the same time', () => {
  it('end with exactly one valid stored hash, and it is the one in an email that was sent', async () => {
    const s = setup();
    const approvedReg = await approved(s);
    const { id, firstLink } = approvedReg;
    const row = (): any => approvedReg.row;
    await Promise.all([s.resend.resend(id), s.resend.resend(id)]);

    const sent = sentLinks(s);
    expect(sent.length).toBeGreaterThanOrEqual(1);
    expect(sent.length).toBeLessThanOrEqual(2);
    const valid: string[] = [];
    for (const link of [firstLink, ...sent]) {
      try {
        await s.consent.guardianWithdrawView(link);
        valid.push(link);
      } catch {
        /* a dead link */
      }
    }
    expect(valid).toHaveLength(1);
    expect(sent).toContain(valid[0]);
    expect(row().withdrawTokenHash).toBe(withdrawLinkHash(valid[0].slice(id.length + 1), 'Parent@Example.test'));
    // The state is consistent: still given, and the count matches the number of links made.
    expect(row().consentStatus).toBe('given');
    expect(counter(s, id)).toBe(sent.length);
  });

  it('an ask that overlaps a withdrawal never brings a withdrawn registration back or leaves a live link', async () => {
    const s = setup();
    const approvedReg = await approved(s);
    const { id, firstLink } = approvedReg;
    const row = (): any => approvedReg.row;
    await Promise.all([s.resend.resend(id), s.consent.guardianWithdraw(firstLink).catch(() => undefined)]);
    if (row().consentStatus === 'withdrawn') {
      expect(row().withdrawTokenHash).toBeNull();
      for (const link of sentLinks(s)) expect(await refusal(s.consent.guardianWithdrawView(link))).toEqual(DEAD);
    } else {
      expect(row().consentStatus).toBe('given');
    }
  });
});
