import { createHash } from 'node:crypto';
import { ConflictException, NotFoundException } from '@nestjs/common';
import {
  GUARDIAN_SAID_NO_RECENTLY_MESSAGE,
  NO_ASK_AGAIN_DAYS,
} from '../guardian-consent-history/guardian-consent-history.constants';
import { hashLinkToken } from '../guardian-consent-history/guardian-consent-history';
import { guardianEmailKey } from './talent-eligibility.util';
import { ALREADY_DECIDED_MESSAGE, TalentsConsentService } from './talents-consent.service';

// The author's "Feature on Home" opt-in and the guardian's decision on a clip, against a small in-memory stand-in for the
// three tables it touches. Every name and address here is invented.

type Row = Record<string, any>;
const DAY = 24 * 60 * 60 * 1000;
const GUARDIAN = 'parent@example.test';

function matches(row: any, where: any): boolean {
  return Object.entries(where ?? {}).every(([key, cond]: [string, any]) => {
    if (cond === undefined) return true;
    const value = row?.[key];
    if (cond === null) return value === null || value === undefined;
    if (cond instanceof Date) return value instanceof Date && value.getTime() === cond.getTime();
    if (typeof cond !== 'object') return value === cond;
    if ('in' in cond) return cond.in.includes(value);
    if ('gt' in cond) return value != null && value > cond.gt;
    return false;
  });
}

function setup(over: { status?: string | null } = {}) {
  const clock = { now: new Date('2026-12-10T12:00:00Z') };
  const consents: Row[] = [];
  const events: Row[] = [];
  const secret = 'the-secret';
  const hashFor = (s: string) => createHash('sha256').update(`${s}|${GUARDIAN}`).digest('hex');
  if (over.status !== null) {
    consents.push({
      id: 'c1', postId: 'p1', userId: 'kid', grantedAt: clock.now, withdrawnAt: null,
      guardianStatus: over.status ?? 'pending', guardianTokenHash: hashFor(secret), guardianEmailHash: guardianEmailKey(GUARDIAN),
      guardianTokenExpiresAt: new Date(clock.now.getTime() + 14 * DAY), guardianDecidedAt: null,
    });
  }
  const post = {
    id: 'p1', authorId: 'kid', removedByModerationAt: null,
    media: [{ id: 'm1', publicUrl: 'https://media.example/p1.mp4' }],
    author: {
      username: 'kid_one', dateOfBirth: '2012-05-05', isUnder16: true,
      guardian: { email: GUARDIAN, consentStatus: 'confirmed' }, guardianNoticeWithhold: null,
    },
  };
  const prisma: any = {
    post: { findUnique: jest.fn(async () => ({ ...post, featureConsent: consents[0] ? { ...consents[0] } : null })) },
    postFeatureConsent: {
      findUnique: jest.fn(async ({ where }: any) => {
        const hit = consents.find((r) => matches(r, where));
        return hit ? { ...hit } : null;
      }),
      update: jest.fn(async ({ where, data }: any) => Object.assign(consents.find((r) => matches(r, where))!, data)),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const hits = consents.filter((r) => matches(r, where));
        hits.forEach((r) => Object.assign(r, data));
        return { count: hits.length };
      }),
      upsert: jest.fn(async ({ where, create, update }: any) => {
        const hit = consents.find((r) => matches(r, where));
        if (hit) Object.assign(hit, update);
        else consents.push({ id: 'c1', ...create });
      }),
    },
    guardianConsentEvent: {
      create: jest.fn(async ({ data }: any) => events.push({ id: `e${events.length + 1}`, ...data })),
      findFirst: jest.fn(async ({ where }: any) => events.find((r) => matches(r, where)) ?? null),
    },
  };
  // One transaction at a time, like a database that serialises writers; a failed one puts its own changes back.
  let queue: Promise<unknown> = Promise.resolve();
  prisma.$transaction = jest.fn((fn: any) => {
    const run = queue.then(async () => {
      const before = structuredClone({ consents, events });
      try {
        return await fn(prisma);
      } catch (e) {
        consents.splice(0, consents.length, ...before.consents);
        events.splice(0, events.length, ...before.events);
        throw e;
      }
    });
    queue = run.catch(() => undefined);
    return run;
  });
  const email = { sendGuardianFeatureRequestEmail: jest.fn().mockResolvedValue(undefined) };
  const publicTalents = { purge: jest.fn() };
  const dob = { decrypt: (v: string) => new Date(v) };
  const service = new TalentsConsentService(prisma, dob as never, email as never, publicTalents as never, { now: () => clock.now } as never);
  return { clock, consents, events, prisma, email, service, token: `p1.${secret}`, hashFor, secret };
}

describe('TalentsConsentService: the guardian’s decision', () => {
  it('records given when approved, with the wording version and a hash of the link', async () => {
    const s = setup();
    await expect(s.service.guardianDecide(s.token, 'approve')).resolves.toEqual({ status: 'approved' });
    expect(s.consents[0]).toMatchObject({ guardianStatus: 'approved', guardianDecidedAt: s.clock.now });
    expect(s.events.map((e) => [e.kind, e.subjectId, e.event, e.wordingVersion, e.tokenHash])).toEqual([
      ['talents', 'p1', 'given', 'talents-v1', hashLinkToken(s.token)],
    ]);
    expect(JSON.stringify(s.events)).not.toContain(s.token);
  });

  it('a no is declined, and a no after an approval is a withdrawal', async () => {
    const s = setup();
    await s.service.guardianDecide(s.token, 'decline');
    expect(s.events.map((e) => e.event)).toEqual(['declined']);
    const t = setup({ status: 'approved' });
    await t.service.guardianDecide(t.token, 'decline');
    expect(t.events.map((e) => e.event)).toEqual(['withdrawn']);
    expect(t.consents[0].guardianStatus).toBe('declined');
  });

  it('saying the same thing again is allowed and writes no second record', async () => {
    const s = setup();
    await s.service.guardianDecide(s.token, 'approve');
    await expect(s.service.guardianDecide(s.token, 'approve')).resolves.toEqual({ status: 'approved' });
    expect(s.events).toHaveLength(1);
  });

  it('two decisions at the same moment end with one winner and one clean "already answered"', async () => {
    const s = setup();
    const results = await Promise.allSettled([s.service.guardianDecide(s.token, 'approve'), s.service.guardianDecide(s.token, 'decline')]);
    const won = results.filter((r) => r.status === 'fulfilled');
    const lost = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(won).toHaveLength(1);
    expect(lost).toHaveLength(1);
    expect(lost[0].reason).toBeInstanceOf(ConflictException);
    expect(lost[0].reason.message).toBe(ALREADY_DECIDED_MESSAGE);
    // One change and one record, and the stored answer is the winner's.
    expect(s.events).toHaveLength(1);
    const winner = (won[0] as PromiseFulfilledResult<{ status: string }>).value.status;
    expect(s.consents[0].guardianStatus).toBe(winner);
  });

  it('the update is guarded on the state that was read (the answer, when it was given and the link)', async () => {
    const s = setup();
    await s.service.guardianDecide(s.token, 'approve');
    expect(s.prisma.postFeatureConsent.updateMany.mock.calls[0][0].where).toEqual({
      postId: 'p1', guardianStatus: 'pending', guardianDecidedAt: null, guardianTokenHash: s.hashFor(s.secret),
    });
  });

  it('a change without its record cannot happen: if the history write fails, the answer is not stored', async () => {
    const s = setup();
    s.prisma.guardianConsentEvent.create.mockRejectedValueOnce(new Error('boom'));
    await expect(s.service.guardianDecide(s.token, 'approve')).rejects.toThrow('boom');
    expect(s.consents[0].guardianStatus).toBe('pending');
    expect(s.events).toEqual([]);
  });

  it('an approval after the author took the clip back is still refused, as before', async () => {
    const s = setup();
    s.consents[0].withdrawnAt = s.clock.now;
    await expect(s.service.guardianDecide(s.token, 'approve')).rejects.toThrow('This request can no longer be approved.');
    expect(s.events).toEqual([]);
  });

  it('a link that does not work is the same 404 and records nothing', async () => {
    const s = setup();
    await expect(s.service.guardianDecide('p1.wrong', 'approve')).rejects.toBeInstanceOf(NotFoundException);
    expect(s.events).toEqual([]);
  });
});

describe('TalentsConsentService: asking the guardian', () => {
  it('a new request writes the pending row and a "requested" record together, and emails the link', async () => {
    const s = setup({ status: null });
    await s.service.set('kid', 'p1', true);
    const link = s.email.sendGuardianFeatureRequestEmail.mock.calls[0][2] as string;
    expect(s.consents[0]).toMatchObject({ guardianStatus: 'pending' });
    expect(s.events.map((e) => [e.event, e.tokenHash])).toEqual([['requested', hashLinkToken(link)]]);
  });

  it('a request the author cannot send because the history write failed leaves nothing and sends nothing', async () => {
    const s = setup({ status: null });
    s.prisma.guardianConsentEvent.create.mockRejectedValueOnce(new Error('boom'));
    await expect(s.service.set('kid', 'p1', true)).rejects.toThrow('boom');
    expect(s.consents).toEqual([]);
    expect(s.email.sendGuardianFeatureRequestEmail).not.toHaveBeenCalled();
  });

  it('after the guardian said no, the clip cannot be put to a guardian again for 30 days', async () => {
    const s = setup({ status: null });
    s.events.push({ id: 'old', kind: 'talents', subjectId: 'p1', event: 'declined', createdAt: new Date(s.clock.now.getTime() - (NO_ASK_AGAIN_DAYS - 1) * DAY) });
    await expect(s.service.set('kid', 'p1', true)).rejects.toThrow(GUARDIAN_SAID_NO_RECENTLY_MESSAGE);
    expect(s.email.sendGuardianFeatureRequestEmail).not.toHaveBeenCalled();
    s.clock.now = new Date(s.clock.now.getTime() + 2 * DAY);
    await expect(s.service.set('kid', 'p1', true)).resolves.toBeDefined();
    expect(s.email.sendGuardianFeatureRequestEmail).toHaveBeenCalledTimes(1);
  });

  it('turning it off while the guardian has not answered cancels the request, and the record is written with it', async () => {
    const s = setup();
    await s.service.set('kid', 'p1', false);
    expect(s.consents[0].withdrawnAt).toEqual(s.clock.now);
    expect(s.events.map((e) => [e.event, e.tokenHash])).toEqual([['cancelled', null]]);
  });

  it('turning it off after an approval records nothing (it is the author’s own switch)', async () => {
    const s = setup({ status: 'approved' });
    await s.service.set('kid', 'p1', false);
    expect(s.events).toEqual([]);
  });
});
