import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PushConfig } from './push.config';
import { PUSH_MAX_SUBSCRIPTIONS_PER_USER, PUSH_NOT_CONFIGURED_CODE } from './push.constants';
import { PUSH_ENDPOINT_NOT_ACCEPTED_CODE, PushService } from './push.service';

const VAPID = { publicKey: 'PUBLIC-KEY', privateKey: 'private', subject: 'mailto:support@soccernity.com' };
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc';
const DTO = { endpoint: ENDPOINT, keys: { p256dh: 'p256dh-value', auth: 'auth-value' } };

function build(vapid: typeof VAPID | null = VAPID) {
  const prisma = {
    pushSubscription: {
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 's1' }),
      update: jest.fn().mockResolvedValue({ id: 's1' }),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((cb: (tx: unknown) => Promise<unknown>) => cb(prisma));
  const config = {
    vapid: jest.fn().mockReturnValue(vapid),
    isConfigured: jest.fn().mockReturnValue(vapid !== null),
  } as unknown as PushConfig;
  return { prisma, service: new PushService(prisma as unknown as PrismaService, config) };
}

async function codeOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (err) {
    return (err as { getResponse(): { code?: string } }).getResponse().code;
  }
  throw new Error('did not throw');
}

describe('PushService', () => {
  describe('getStatus', () => {
    it('returns the PUBLIC key when configured, and never the private key', () => {
      const { service } = build();
      const status = service.getStatus();
      expect(status).toEqual({ available: true, publicKey: 'PUBLIC-KEY' });
      expect(JSON.stringify(status)).not.toContain('private');
    });

    it('reports unavailable, with no key, when the VAPID keys are unset', () => {
      const { service } = build(null);
      expect(service.getStatus()).toEqual({ available: false });
    });
  });

  describe('subscribe', () => {
    it('stores one row for the browser, owned by the caller', async () => {
      const { service, prisma } = build();
      await expect(service.subscribe('user-1', DTO)).resolves.toEqual({ subscribed: true });
      expect(prisma.pushSubscription.create).toHaveBeenCalledWith({
        data: { userId: 'user-1', endpoint: ENDPOINT, p256dh: 'p256dh-value', auth: 'auth-value' },
        select: { id: true },
      });
      expect(prisma.pushSubscription.deleteMany).not.toHaveBeenCalled();
    });

    it('the same account subscribing the same browser again only refreshes the keys', async () => {
      const { service, prisma } = build();
      prisma.pushSubscription.findUnique.mockResolvedValue({ userId: 'user-1' });
      await expect(service.subscribe('user-1', DTO)).resolves.toEqual({ subscribed: true });
      expect(prisma.pushSubscription.update).toHaveBeenCalledWith({
        where: { endpoint: ENDPOINT },
        data: { p256dh: 'p256dh-value', auth: 'auth-value' },
        select: { id: true },
      });
      expect(prisma.pushSubscription.create).not.toHaveBeenCalled();
      expect(prisma.pushSubscription.findMany).not.toHaveBeenCalled();
    });

    it('refuses, with the unusable-address code and without writing, when the endpoint belongs to another account', async () => {
      const { service, prisma } = build();
      prisma.pushSubscription.findUnique.mockResolvedValue({ userId: 'user-1' });
      await expect(service.subscribe('user-2', DTO)).rejects.toBeInstanceOf(BadRequestException);
      expect(await codeOf(service.subscribe('user-2', DTO))).toBe(PUSH_ENDPOINT_NOT_ACCEPTED_CODE);
      expect(prisma.pushSubscription.update).not.toHaveBeenCalled();
      expect(prisma.pushSubscription.create).not.toHaveBeenCalled();
      expect(prisma.pushSubscription.deleteMany).not.toHaveBeenCalled();
    });

    it('allows a new browser while the account is under the cap, and drops nothing', async () => {
      const { service, prisma } = build();
      prisma.pushSubscription.findMany.mockResolvedValue(
        Array.from({ length: PUSH_MAX_SUBSCRIPTIONS_PER_USER - 1 }, (_, i) => ({ id: `old-${i}` })),
      );
      await service.subscribe('user-1', DTO);
      expect(prisma.pushSubscription.deleteMany).not.toHaveBeenCalled();
      expect(prisma.pushSubscription.create).toHaveBeenCalledTimes(1);
    });

    it('at the cap, a new browser replaces the callers oldest one (oldest first, callers rows only)', async () => {
      const { service, prisma } = build();
      prisma.pushSubscription.findMany.mockResolvedValue(
        Array.from({ length: PUSH_MAX_SUBSCRIPTIONS_PER_USER }, (_, i) => ({ id: `old-${i}` })),
      );
      await service.subscribe('user-1', DTO);
      expect(prisma.pushSubscription.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['old-0'] }, userId: 'user-1' } });
      expect(prisma.pushSubscription.create).toHaveBeenCalledTimes(1);
    });

    it('the cap is 10 per account', () => {
      expect(PUSH_MAX_SUBSCRIPTIONS_PER_USER).toBe(10);
    });

    it('a simultaneous duplicate (unique-key clash) is retried once and then takes the refresh path', async () => {
      const { service, prisma } = build();
      const clash = new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'test' });
      prisma.pushSubscription.create.mockRejectedValueOnce(clash);
      prisma.pushSubscription.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ userId: 'user-1' });
      await expect(service.subscribe('user-1', DTO)).resolves.toEqual({ subscribed: true });
      expect(prisma.pushSubscription.update).toHaveBeenCalledTimes(1);
    });

    it('answers 503 push_not_configured and writes nothing when the keys are unset', async () => {
      const { service, prisma } = build(null);
      await expect(service.subscribe('user-1', DTO)).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(await codeOf(service.subscribe('user-1', DTO))).toBe(PUSH_NOT_CONFIGURED_CODE);
      expect(prisma.pushSubscription.create).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('refuses an endpoint that is not a known browser push service (400, coded) and writes nothing', async () => {
      const { service, prisma } = build();
      const bad = { ...DTO, endpoint: 'https://169.254.169.254/latest' };
      await expect(service.subscribe('user-1', bad)).rejects.toBeInstanceOf(BadRequestException);
      expect(await codeOf(service.subscribe('user-1', bad))).toBe(PUSH_ENDPOINT_NOT_ACCEPTED_CODE);
      expect(prisma.pushSubscription.create).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('unsubscribe', () => {
    it('deletes only the callers own row for that endpoint', async () => {
      const { service, prisma } = build();
      await service.unsubscribe('user-1', ENDPOINT);
      expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1', endpoint: ENDPOINT } });
    });

    it('is a quiet no-op when nothing matches (also for another accounts endpoint)', async () => {
      const { service, prisma } = build();
      prisma.pushSubscription.deleteMany.mockResolvedValue({ count: 0 });
      await expect(service.unsubscribe('user-1', ENDPOINT)).resolves.toBeUndefined();
    });

    it('answers 503 push_not_configured when the keys are unset', async () => {
      const { service, prisma } = build(null);
      expect(await codeOf(service.unsubscribe('user-1', ENDPOINT))).toBe(PUSH_NOT_CONFIGURED_CODE);
      expect(prisma.pushSubscription.deleteMany).not.toHaveBeenCalled();
    });
  });
});
