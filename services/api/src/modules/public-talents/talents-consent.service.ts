import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CLOCK, Clock } from '../../clock/clock';
import { DobEncryptionService } from '../../crypto/dob-encryption.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RegistrationEmailService } from '../auth/registration/email/registration-email.service';
import { PublicTalentsService } from './public-talents.service';
import {
  CLIP_MAX_SECONDS,
  CLIP_MIN_SECONDS,
  FEATURE_MIN_AGE,
  GUARDIAN_APPROVAL_UNDER_AGE,
  guardianEmailKey,
  publishedVideoWhere,
  readableAge,
} from './talent-eligibility.util';

// The author's "Feature on Home" opt-in, and the guardian's approval for an
// author under 16 (Decision Log #649). It reuses the account's confirmed guardian
// and the guardian email sender; it adds no way to become a guardian.

export const GUARDIAN_FEATURE_TOKEN_MS = 14 * 24 * 60 * 60 * 1000;
export const NO_GUARDIAN_MESSAGE = 'We cannot ask your guardian about this at the moment.';

export interface FeatureOnHomeState {
  // False when the post has no suitable video or the author may not use this.
  available: boolean;
  enabled: boolean;
  guardian: 'not_needed' | 'needed' | 'pending' | 'approved' | 'declined';
}

// The guardian's current address is part of the hash, so a link sent to a guardian
// who has since been replaced stops working.
function hashFor(secret: string, guardianEmail: string): string {
  return createHash('sha256').update(`${secret}|${guardianEmail.trim().toLowerCase()}`).digest('hex');
}

// A video of this post that has not been removed and is not known to be the wrong length.
function ownVideoWhere(): Prisma.PostMediaWhereInput {
  return {
    kind: 'video',
    deletedByModerationAt: null,
    OR: [{ durationSeconds: null }, { durationSeconds: { gte: CLIP_MIN_SECONDS, lte: CLIP_MAX_SECONDS } }],
  };
}

// Username only, never the real or display name.
const publicHandle = (username: string | null) => (username ? `@${username}` : 'Your child');

function askedCurrentGuardian(
  consent: { guardianEmailHash: string | null } | null | undefined,
  email: string | undefined,
): boolean {
  return !!consent?.guardianEmailHash && !!email && consent.guardianEmailHash === guardianEmailKey(email);
}

@Injectable()
export class TalentsConsentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dobEncryption: DobEncryptionService,
    private readonly email: RegistrationEmailService,
    private readonly publicTalents: PublicTalentsService,
    @Inject(APP_CLOCK) private readonly clock: Clock,
  ) {}

  async state(userId: string, postId: string): Promise<FeatureOnHomeState> {
    const { post, age, under16 } = await this.ownPost(userId, postId);
    const consent = post.featureConsent;
    const enabled = !!consent && !consent.withdrawnAt;
    const available = enabled || (post.media.length > 0 && age !== null && age >= FEATURE_MIN_AGE);
    let guardian: FeatureOnHomeState['guardian'] = 'not_needed';
    if (under16) {
      // An answer from a guardian who has since been replaced no longer counts.
      const status = askedCurrentGuardian(consent, post.author.guardian?.email) ? consent?.guardianStatus : null;
      const expired =
        status === 'pending' &&
        (consent?.guardianTokenExpiresAt?.getTime() ?? 0) <= this.clock.now().getTime();
      guardian = status === 'approved' || status === 'declined' ? status : status === 'pending' && !expired ? 'pending' : 'needed';
    }
    return { available, enabled, guardian };
  }

  async set(userId: string, postId: string, enabled: boolean): Promise<FeatureOnHomeState> {
    const now = this.clock.now();
    const { post, age, under16 } = await this.ownPost(userId, postId);
    const consent = post.featureConsent;

    // Withdrawing is always allowed and takes effect at once.
    if (!enabled) {
      if (consent && !consent.withdrawnAt) {
        await this.prisma.postFeatureConsent.update({ where: { postId }, data: { withdrawnAt: now } });
        this.publicTalents.purge();
      }
      return this.state(userId, postId);
    }

    if (age === null || age < FEATURE_MIN_AGE) throw new ForbiddenException('Feature on Home is not available on this account.');
    if (post.media.length === 0) throw new ConflictException('Only a video of 10 to 60 seconds can be featured.');

    const base = { grantedAt: now, withdrawnAt: null };
    const sameGuardian = askedCurrentGuardian(consent, post.author.guardian?.email);
    const answered = sameGuardian && consent?.guardianStatus === 'approved';
    const waiting =
      sameGuardian &&
      consent?.guardianStatus === 'pending' && (consent.guardianTokenExpiresAt?.getTime() ?? 0) > now.getTime();
    if (under16 && sameGuardian && consent?.guardianStatus === 'declined') {
      throw new ConflictException('Your guardian did not allow this clip.');
    }

    let request: { to: string; secret: string } | null = null;
    let guardianFields = {};
    // A fresh request only when there is no approval and none outstanding, so
    // switching off and on cannot flood the guardian with email.
    if (under16 && !answered && !waiting) {
      const to = post.author.guardian?.email?.trim();
      if (!to || post.author.guardian?.consentStatus !== 'confirmed' || post.author.guardianNoticeWithhold) {
        throw new ConflictException(NO_GUARDIAN_MESSAGE);
      }
      const secret = randomBytes(32).toString('base64url');
      request = { to, secret };
      guardianFields = {
        guardianStatus: 'pending',
        guardianTokenHash: hashFor(secret, to),
        guardianEmailHash: guardianEmailKey(to),
        guardianTokenExpiresAt: new Date(now.getTime() + GUARDIAN_FEATURE_TOKEN_MS),
        guardianDecidedAt: null,
      };
    }

    await this.prisma.postFeatureConsent.upsert({
      where: { postId },
      create: { postId, userId, ...base, ...guardianFields },
      update: { ...base, ...guardianFields },
    });
    if (request) {
      await this.email.sendGuardianFeatureRequestEmail(
        request.to,
        publicHandle(post.author.username),
        `${postId}.${request.secret}`,
      );
    }
    this.publicTalents.purge();
    return this.state(userId, postId);
  }

  async guardianView(token: string) {
    const { consent, post } = await this.byToken(token);
    return {
      name: publicHandle(post.author.username),
      status: consent.guardianStatus,
      expired: consent.guardianStatus === 'pending' && !this.canApprove(consent),
      withdrawnByAuthor: !!consent.withdrawnAt,
      mediaUrl: post.media[0]?.publicUrl ?? null,
    };
  }

  async guardianDecide(token: string, decision: 'approve' | 'decline') {
    const { consent } = await this.byToken(token);
    // Saying no is always possible, including taking an approval back.
    if (decision === 'approve' && consent.guardianStatus !== 'approved') {
      if (!this.canApprove(consent) || consent.withdrawnAt) {
        throw new ConflictException('This request can no longer be approved.');
      }
    }
    const status = decision === 'approve' ? 'approved' : 'declined';
    await this.prisma.postFeatureConsent.update({
      where: { postId: consent.postId },
      data: { guardianStatus: status, guardianDecidedAt: this.clock.now() },
    });
    this.publicTalents.purge();
    return { status };
  }

  private canApprove(consent: { guardianStatus: string | null; guardianTokenExpiresAt: Date | null }): boolean {
    return (
      consent.guardianStatus === 'pending' &&
      (consent.guardianTokenExpiresAt?.getTime() ?? 0) > this.clock.now().getTime()
    );
  }

  private async byToken(token: string) {
    const [postId, secret] = token.split('.');
    const bad = () => new NotFoundException('This link is not valid.');
    if (!postId || !secret) throw bad();
    const consent = await this.prisma.postFeatureConsent.findUnique({ where: { postId } });
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: {
        removedByModerationAt: true,
        author: { select: { username: true, guardian: { select: { email: true, consentStatus: true } } } },
        media: { where: publishedVideoWhere(), take: 1, select: { publicUrl: true } },
      },
    });
    const guardian = post?.author.guardian;
    if (!consent?.guardianTokenHash || !post || post.removedByModerationAt || guardian?.consentStatus !== 'confirmed') {
      throw bad();
    }
    const given = Buffer.from(hashFor(secret, guardian.email));
    const stored = Buffer.from(consent.guardianTokenHash);
    if (given.length !== stored.length || !timingSafeEqual(given, stored)) throw bad();
    return { consent, post };
  }

  private async ownPost(userId: string, postId: string) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: {
        authorId: true,
        removedByModerationAt: true,
        // The opt-in may be given while the file is still being checked; the public
        // page applies the full rules (approved, 10 to 60 seconds) on every read.
        media: { where: ownVideoWhere(), take: 1, select: { id: true } },
        featureConsent: true,
        author: {
          select: {
            username: true,
            dateOfBirth: true,
            isUnder16: true,
            guardian: { select: { email: true, consentStatus: true } },
            guardianNoticeWithhold: { select: { id: true } },
          },
        },
      },
    });
    if (!post || post.authorId !== userId || post.removedByModerationAt) throw new NotFoundException('Post not found.');
    const age = readableAge(post.author.dateOfBirth, this.dobEncryption, this.clock.now());
    const under16 = post.author.isUnder16 || (age !== null && age < GUARDIAN_APPROVAL_UNDER_AGE);
    return { post, age, under16 };
  }
}
