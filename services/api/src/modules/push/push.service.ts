import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePushSubscriptionDto } from './dto/push-subscription.dto';
import { isAllowedPushEndpoint } from './push-endpoint.util';
import { PushConfig } from './push.config';
import { PUSH_MAX_SUBSCRIPTIONS_PER_USER, PUSH_NOT_CONFIGURED_CODE } from './push.constants';

export const PUSH_ENDPOINT_NOT_ACCEPTED_CODE = 'push_endpoint_not_accepted';

export interface PushStatus {
  available: boolean;
  publicKey?: string;
}

// backend/b285-web-push (B-285; Decision Log #472 adopted default (e)): the three settings calls. Self-scoped by the
// token subject; the subscription's keys are never returned or logged.
@Injectable()
export class PushService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: PushConfig,
  ) {}

  /** `{ available: false }` when the VAPID keys are unset; otherwise the PUBLIC key the browser subscribes with. */
  getStatus(): PushStatus {
    const vapid = this.config.vapid();
    return vapid ? { available: true, publicKey: vapid.publicKey } : { available: false };
  }

  // One row per browser (the endpoint is unique): subscribing again from the same browser is a no-op that refreshes
  // the keys. A row can only be refreshed by the account that owns it: if the endpoint already belongs to ANOTHER
  // account the request is refused with the same 400 as an unusable address, which does not say whose it is. Each
  // account keeps at most PUSH_MAX_SUBSCRIPTIONS_PER_USER rows; adding a new browser beyond that drops the account's
  // oldest one.
  async subscribe(userId: string, dto: CreatePushSubscriptionDto): Promise<{ subscribed: true }> {
    this.assertAvailable();
    if (!isAllowedPushEndpoint(dto.endpoint)) throw this.endpointNotAccepted();
    try {
      await this.store(userId, dto);
    } catch (err) {
      // Two requests for the same new endpoint at once: the loser finds the row the winner made and takes the
      // refresh-or-refuse path.
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
      await this.store(userId, dto);
    }
    return { subscribed: true };
  }

  private store(userId: string, dto: CreatePushSubscriptionDto): Promise<void> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.pushSubscription.findUnique({ where: { endpoint: dto.endpoint }, select: { userId: true } });
      if (existing) {
        if (existing.userId !== userId) throw this.endpointNotAccepted();
        await tx.pushSubscription.update({
          where: { endpoint: dto.endpoint },
          data: { p256dh: dto.keys.p256dh, auth: dto.keys.auth },
          select: { id: true },
        });
        return;
      }
      const mine = await tx.pushSubscription.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      const excess = mine.length - (PUSH_MAX_SUBSCRIPTIONS_PER_USER - 1);
      if (excess > 0) {
        await tx.pushSubscription.deleteMany({ where: { id: { in: mine.slice(0, excess).map((r) => r.id) }, userId } });
      }
      await tx.pushSubscription.create({
        data: { userId, endpoint: dto.endpoint, p256dh: dto.keys.p256dh, auth: dto.keys.auth },
        select: { id: true },
      });
    });
  }

  private endpointNotAccepted(): BadRequestException {
    return new BadRequestException({
      statusCode: 400,
      error: 'Bad Request',
      code: PUSH_ENDPOINT_NOT_ACCEPTED_CODE,
      message: 'This browser address cannot be used for notifications.',
    });
  }

  // Only the caller's own row: another account's endpoint is a silent no-op (never reveals that it exists).
  async unsubscribe(userId: string, endpoint: string): Promise<void> {
    this.assertAvailable();
    await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
  }

  private assertAvailable(): void {
    if (!this.config.isConfigured()) {
      throw new ServiceUnavailableException({
        statusCode: 503,
        error: 'Service Unavailable',
        code: PUSH_NOT_CONFIGURED_CODE,
        message: 'Notifications on this device are not available right now.',
      });
    }
  }
}
