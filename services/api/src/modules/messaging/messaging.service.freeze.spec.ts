import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { MessagingService } from './messaging.service';

// An existing thread freezes when the other person can no longer receive: sendMessage and editMessage re-run the
// recipient checks a new conversation passes. A refusal is the same 404 a blocked sender gets, nothing is written and
// no notification is created. Reading and deleting are unchanged (covered by the other messaging specs).

const ME = 'me-1';
const OTHER = 'other-2';

type Row = { isMinor: boolean; isUnder16: boolean; accountStatus: string; guardian: { consentStatus: string } | null };
const adult: Row = { isMinor: false, isUnder16: false, accountStatus: 'active', guardian: null };
const confirmedMinor: Row = { isMinor: true, isUnder16: false, accountStatus: 'active', guardian: { consentStatus: 'confirmed' } };

function build(sender: Row, recipient: Row) {
  const tx = {
    message: { create: jest.fn().mockResolvedValue({ id: 'm-new', senderId: ME, contentText: 'hi', sentAt: new Date(), readAt: null }) },
    conversation: { update: jest.fn() },
    block: { findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]) },
    notification: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn() },
  };
  const prisma = {
    conversation: { findUnique: jest.fn().mockResolvedValue({ id: 'convo-1', participantIds: [ME, OTHER].sort(), lastMessageAt: new Date(), createdAt: new Date() }) },
    message: {
      findFirst: jest.fn().mockResolvedValue({ id: 'm-1', senderId: ME, contentText: 'first', mediaUrl: null, sentAt: new Date(), originalContentText: null, deletedForEveryoneAt: null, removedByModerationAt: null }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'm-1', senderId: ME, contentText: 'second', sentAt: new Date(), readAt: null }),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([
        { id: ME, ...sender },
        { id: OTHER, ...recipient },
      ]),
    },
    block: { findMany: jest.fn().mockResolvedValue([]) },
    notification: tx.notification,
    $transaction: jest.fn(async (cb: (t: typeof tx) => unknown) => cb(tx)),
  };
  return { prisma, tx, service: new MessagingService(prisma as unknown as PrismaService) };
}

const REFUSED: Array<[string, Row, Row]> = [
  ['a deactivated recipient', adult, { ...adult, accountStatus: 'deactivated' }],
  ['a recipient pending deletion', adult, { ...adult, accountStatus: 'pending_deletion' }],
  ['a suspended recipient', adult, { ...adult, accountStatus: 'suspended' }],
  ['an under-16 recipient', confirmedMinor, { ...confirmedMinor, isUnder16: true }],
  ['a minor whose guardian consent is pending', confirmedMinor, { ...confirmedMinor, guardian: { consentStatus: 'pending' } }],
  ['a minor whose guardian declined', confirmedMinor, { ...confirmedMinor, guardian: { consentStatus: 'declined' } }],
  ['a minor whose guardian withdrew consent', confirmedMinor, { ...confirmedMinor, guardian: { consentStatus: 'withdrawn' } }],
  ['a minor with no guardian row', confirmedMinor, { ...confirmedMinor, guardian: null }],
];

describe('MessagingService: a thread freezes when the recipient can no longer receive', () => {
  describe.each(REFUSED)('%s', (_name, sender, recipient) => {
    it('sendMessage answers the 404 a blocked sender gets, writes nothing and creates no notification', async () => {
      const { service, prisma, tx } = build(sender, recipient);
      const err = await service.sendMessage('convo-1', ME, { contentText: 'hi' }).catch((e) => e);
      expect(err).toBeInstanceOf(NotFoundException);
      expect(err.message).toBe('Conversation not found');
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(tx.message.create).not.toHaveBeenCalled();
      expect(tx.notification.create).not.toHaveBeenCalled();
    });

    it('editMessage answers the same 404 and changes nothing', async () => {
      const { service, prisma } = build(sender, recipient);
      const err = await service.editMessage('convo-1', 'm-1', ME, { contentText: 'second' }).catch((e) => e);
      expect(err).toBeInstanceOf(NotFoundException);
      expect(err.message).toBe('Conversation not found');
      expect(prisma.message.updateMany).not.toHaveBeenCalled();
    });
  });

  it('the refusal is the same 404 body a blocked sender gets', async () => {
    const frozen = build(adult, { ...adult, accountStatus: 'deactivated' });
    const blocked = build(adult, adult);
    blocked.prisma.block.findMany.mockResolvedValue([{ blockerId: OTHER, blockedId: ME }]);
    const a = await frozen.service.sendMessage('convo-1', ME, { contentText: 'hi' }).catch((e) => e);
    const b = await blocked.service.sendMessage('convo-1', ME, { contentText: 'hi' }).catch((e) => e);
    expect(a.getResponse()).toEqual(b.getResponse());
  });

  describe('still allowed', () => {
    it.each([
      ['an adult to an adult', adult, adult],
      ['a minor to an adult', confirmedMinor, adult],
      ['a minor to a minor whose guardian confirmed', confirmedMinor, confirmedMinor],
      ['an adult into a thread with a confirmed minor (the adult-to-minor rule is for starting only)', adult, confirmedMinor],
    ] as Array<[string, Row, Row]>)('%s', async (_n, sender, recipient) => {
      const { service, tx } = build(sender, recipient);
      await expect(service.sendMessage('convo-1', ME, { contentText: 'hi' })).resolves.toBeDefined();
      expect(tx.message.create).toHaveBeenCalledTimes(1);
      await expect(service.editMessage('convo-1', 'm-1', ME, { contentText: 'second' })).resolves.toBeDefined();
    });
  });

  it('a thread with no other participant is not re-checked', async () => {
    const { service, prisma } = build(adult, adult);
    prisma.conversation.findUnique.mockResolvedValue({ id: 'convo-1', participantIds: [ME], lastMessageAt: new Date(), createdAt: new Date() });
    await service.sendMessage('convo-1', ME, { contentText: 'note to self' });
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });
});
