import { DobEncryptionService } from '../../../crypto/dob-encryption.service';
import { BadRequestException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Guardian, Prisma, User } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { AccountEmailService } from '../../account-emails/account-email.service';
import { ClubsService } from '../../clubs/clubs.service';
import { GeoIpService } from '../../../geoip/geoip.service';
import {
  normalizeCountryCode,
  requiresCardVerification,
} from '../guardian-consent/card-verification-policy.util';
import { computeConsentTokenExpiresAt, hashGuardianToken, newGuardianToken } from '../guardian-consent/consent-token.constants';
import { runInBackground } from '../guardian-consent/run-in-background.util';
import { isSameMailbox } from '../../../email-address/canonical-email.util';
import { GuardianConsentService } from '../guardian-consent/guardian-consent.service';
import { PasswordService } from '../password/password.service';
import {
  BELOW_MINIMUM_AGE_CODE,
  BELOW_MINIMUM_AGE_MESSAGE,
  computeIsMinor,
  computeIsUnder16,
  isPlausibleDateOfBirth,
  meetsMinimumSignupAge,
} from './age.util';
import { buildStoredGuardianRelationship } from './constants/guardian-relationship.util';
import { RegisterDto } from './dto/register.dto';
import { EmailVerificationTokenStore } from './email-verification/email-verification-token.store';
import { PendingSignupService } from './pending-signup/pending-signup.service';
import { PendingSignupPayload } from './pending-signup/pending-signup.types';
import { UserInvitationAcceptanceService } from '../../user-invitations/user-invitation-acceptance.service';
import { RegistrationEmailService } from './email/registration-email.service';

// Sprint 2 / sprint-2/verify-email-consent-status-field (Decision Log
// #38). POST /auth/verify-email needs to let a minor's own frontend tell
// apart "fully verified, no consent gate applies" from "still
// restricted-pending" right after the email-verification step, without a
// second round-trip to GET /auth/guardian-consent/status.
//
// Deliberately a plain `string`, not a narrower TypeScript union — this
// mirrors GuardianConsentStatusResponse.consentStatus's own established
// convention (guardian-consent.service.ts) of typing the real DB column's
// value as `string` rather than hardcoding a union that would go stale
// the moment a new value is added to the schema. That foresight paid off
// in sprint-1/guardian-consent-decline-withdraw-expiry, which built
// exactly the Decision Log #34 guardian-decline flow this comment
// anticipated: 'declined' is now a real value and NO change to this type
// was needed. The four values this endpoint can actually produce today:
//   - 'not_applicable' — a synthesized value (never stored anywhere): the
//     caller is not a minor, or is a minor with no Guardian row (a
//     data-invariant violation RegistrationService should never produce,
//     but not guaranteed by a DB constraint — treated the same as "not
//     applicable" here, deliberately, since email verification must
//     never fail over a downstream consent-data question unrelated to the
//     token being verified; contrast with getConsentStatus()'s own 404 in
//     guardian-consent.service.ts, which is the right behavior for ITS
//     endpoint but wrong for this one).
//   - 'pending' | 'confirmed' | 'declined' — Guardian.consentStatus's
//     real, current value, straight from
//     GuardianConsentService.getConsentStatusForUser (never re-derived
//     independently — see that method's own comment). 'declined' covers
//     all three refusal routes (guardian declined, guardian withdrew, or
//     two requests lapsed unanswered); a caller seeing it should expect
//     the account to be closed and scheduled for deletion.
// CH-H58: what confirmSignup() answers once the emailed link has made the account. `clubUnavailable` is true when the
// club picked at sign-up was disabled before the link was opened, so the account was made without it. No personal data.
export type ConfirmSignupResult = { clubUnavailable: boolean };

export type VerifyEmailResult = {
  userId: string;
  guardianConsentStatus: string;
};

// Build Plan Section 4.1 (POST /auth/register, POST /auth/verify-email),
// Section 5.7 (auth spec) and Section 8.3 (guardian-consent flow, steps
// 1-3: age declaration, guardian-details capture, guardian consent
// email). Section 8.3 steps 4-6 (guardian confirming consent, the
// restricted-pending state's enforcement on other endpoints, and
// activation) belong to other modules — this service only covers what
// happens at registration time.
@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly emailVerificationTokenStore: EmailVerificationTokenStore,
    private readonly emailService: RegistrationEmailService,
    private readonly config: ConfigService,
    private readonly clubsService: ClubsService,
    private readonly guardianConsentService: GuardianConsentService,
    private readonly dobEncryption: DobEncryptionService,
    private readonly geoIp: GeoIpService,
    private readonly pendingSignups: PendingSignupService,
    // backend/b069-transactional-emails (B-069): the welcome email. @Optional(): absent = nothing is sent.
    @Optional() private readonly accountEmails?: AccountEmailService,
    // sprint-6/user-invitations (Decision Log #865): marks a pending invitation for the same address accepted. @Optional(): absent = nothing.
    @Optional() private readonly invitationAcceptance?: UserInvitationAcceptanceService,
  ) {}

  // `clientIp` is the request's IP as Express resolved it (see
  // trust-proxy.ts). It is used for exactly one in-memory GeoLite2 lookup
  // below and is NEVER written to the database, a log or an email: B-024,
  // Decision Log #368. Optional so non-HTTP callers and tests need not supply
  // one -- an absent IP simply resolves to "unresolved" (the stronger control).
  //
  // W2-A: asking to sign up does not create an account. It validates the request, does the slow work (password hash,
  // country lookup) and returns; AFTER that the address is looked at. An address with no account gets a pending sign-up
  // and a confirmation link, an address that already has one gets a short notice, and either way the caller was
  // already given the same answer, after the same work, so neither can be told from the other. The account (and, for
  // an under-18, the guardian row and the guardian's email) comes into being in confirmSignup().
  async register(dto: RegisterDto, clientIp?: string): Promise<void> {
    // Decision Log #16 (Build Plan Section 9): normalize email to lowercase on write so matching is case-insensitive.
    const email = dto.email.trim().toLowerCase();

    const dateOfBirth = new Date(dto.dateOfBirth);
    if (!isPlausibleDateOfBirth(dateOfBirth)) {
      throw new BadRequestException('dateOfBirth must be a real, non-future date');
    }

    // Decision Log #19 / #407 item 2 (QA D-02): the age-5 floor is enforced here
    // too, not only in the web Age Gate. Checked before any write and regardless
    // of any guardian block in the request.
    if (!meetsMinimumSignupAge(dateOfBirth)) {
      throw new BadRequestException({ code: BELOW_MINIMUM_AGE_CODE, message: BELOW_MINIMUM_AGE_MESSAGE });
    }

    const isMinor = computeIsMinor(dateOfBirth);

    // Build Plan Section 8.3, step 2: "If the declared age is under 18,
    // the signup flow branches here: capture guardian name, email and
    // relationship to the minor before account creation completes."
    if (isMinor && !dto.guardian) {
      throw new BadRequestException(
        'Guardian details (name, email, relationship) are required for a declared age under 18',
      );
    }

    // safeguarding/guardian-email-change-endpoint (Decision Log #365): a minor must not be able to list THEIR OWN inbox
    // as their guardian and approve their own consent request. Compared as the mailbox it delivers to (lower case, a
    // +tag dropped, Gmail dots ignored), the same rule as POST /auth/guardian-consent/change-guardian-email.
    if (isMinor && dto.guardian && isSameMailbox(dto.guardian.email, email)) {
      throw new BadRequestException("The guardian email can't be your own email address.");
    }

    // The club is checked now (a bad clubId is a 404 whoever the address belongs to); the join itself happens when the
    // address is confirmed.
    if (dto.clubId) {
      await this.clubsService.assertClubJoinable(dto.clubId);
    }

    const passwordHash = await this.passwordService.hash(dto.password);

    // B-023 / B-025 (Decision Log #368). The DERIVED country is authoritative; the declared one is stored for audit
    // only. lookupCountry never throws and returns { resolved: false } for every failure.
    const declaredCountry = normalizeCountryCode(dto.countryCode);
    const lookup = await this.geoIp.lookupCountry(clientIp);
    const derivedCountry = lookup.resolved ? lookup.countryCode : null;

    const payload: PendingSignupPayload = {
      displayName: dto.displayName,
      phone: dto.phone ?? null,
      passwordHash,
      dateOfBirthEncrypted: this.dobEncryption.encrypt(dateOfBirth),
      declaredCountry,
      derivedCountry,
      countryDerivationMethod: lookup.method,
      countryDerivedAt: new Date().toISOString(),
      clubId: dto.clubId ?? null,
      guardian:
        isMinor && dto.guardian
          ? {
              name: dto.guardian.name,
              email: dto.guardian.email.trim(),
              // CH-H41: `Other: <text>` when the minor typed their own relationship.
              relationship: buildStoredGuardianRelationship(dto.guardian.relationship, dto.guardian.relationshipOther),
            }
          : null,
    };

    runInBackground('signup-request', () => this.pendingSignups.requestSignup(email, payload));
  }

  // W2-A. POST /auth/verify-email for a link from a sign-up confirmation email. In ONE transaction the pending row is
  // deleted (delete-and-return, so two parallel uses cannot both win) and the account is created already verified, with
  // its guardian row for an under-18. After the commit: the club join, the guardian's consent email (so a guardian is
  // emailed only once the child has proved their own address), the welcome and the invitation hook. Returns false for
  // an unknown, used or expired link, and for an address that got an account in the meantime: the caller answers all
  // of them with the same 400.
  //
  // CH-H58: returns null for those cases and `{ clubUnavailable }` once the account exists. `clubUnavailable` is true
  // only when a club was picked at sign-up and it is no longer joinable by the time the link is opened (staff
  // disabled it; the join answers its 404). The account is made without a club either way. A boolean only, no data.
  async confirmSignup(token: string): Promise<ConfirmSignupResult | null> {
    const tokenHash = hashGuardianToken(token);

    let created: { user: User; guardian: Guardian | null; guardianConsentToken: string | null; clubId: string | null } | null;
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<{ id: string; email: string; payload: unknown }>>`
          DELETE FROM "PendingSignup" WHERE "tokenHash" = ${tokenHash} AND "expiresAt" > NOW() RETURNING "id", "email", "payload"`;
        if (rows.length === 0) return null;
        const row = rows[0];
        const payload = row.payload as PendingSignupPayload;

        const dateOfBirth = this.dobEncryption.decrypt(payload.dateOfBirthEncrypted);
        const isMinor = computeIsMinor(dateOfBirth);
        const isUnder16 = computeIsUnder16(dateOfBirth);

        const user = await tx.user.create({
          data: {
            email: row.email,
            phone: payload.phone,
            passwordHash: payload.passwordHash,
            displayName: payload.displayName,
            dateOfBirth: payload.dateOfBirthEncrypted,
            isMinor,
            isUnder16,
            verificationStatus: 'verified',
            declaredCountry: payload.declaredCountry,
            derivedCountry: payload.derivedCountry,
            countryDerivationMethod: payload.countryDerivationMethod,
            countryDerivedAt: new Date(payload.countryDerivedAt),
          },
        });

        let guardian: Guardian | null = null;
        let guardianConsentToken: string | null = null;
        if (isMinor && payload.guardian) {
          const consentToken = newGuardianToken();
          guardianConsentToken = consentToken.token;
          guardian = await tx.guardian.create({
            data: {
              minorUserId: user.id,
              name: payload.guardian.name,
              email: payload.guardian.email,
              relationship: payload.guardian.relationship,
              // sprint-1/coppa-card-verification: decided once, frozen here. B-025: keyed off the DERIVED country.
              cardVerificationRequired: requiresCardVerification(dateOfBirth, payload.derivedCountry),
              consentTokenHash: consentToken.tokenHash,
              // DPIA finding R5: the token has an expiry; see guardian-consent/consent-token.constants.ts.
              consentTokenExpiresAt: computeConsentTokenExpiresAt(this.config),
            },
          });
        }
        return { user, guardian, guardianConsentToken, clubId: payload.clubId };
      });
    } catch (err) {
      // The address got an account after the sign-up was requested: the link fails like any other bad link.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        await this.prisma.pendingSignup.deleteMany({ where: { tokenHash } }).catch(() => undefined);
        return null;
      }
      throw err;
    }
    if (!created) return null;

    const { user, guardian, guardianConsentToken, clubId } = created;

    // Auto-join on signup (sprint-2/auto-join-on-signup). Its own step, after the commit: joinClub is itself
    // transactional. A failure is logged and does not undo the account.
    let clubUnavailable = false;
    if (clubId) {
      await this.clubsService.joinClub(user.id, clubId).catch((err: Error) => {
        // CH-H58: a 404 here means the club was disabled after it was picked (CH-H57): tell the person, once.
        if (err instanceof NotFoundException) clubUnavailable = true;
        this.logger.warn(`Club join after sign-up failed for user ${user.id}: ${err.message}`);
      });
    }

    if (guardian && guardianConsentToken) {
      void this.emailService
        .sendGuardianConsentEmail(guardian.email, guardianConsentToken, user.displayName)
        .catch((err: Error) => {
          this.logger.warn(`Failed to queue guardian consent email for user ${user.id}: ${err.message}`);
        });
    }

    this.accountEmails?.welcomeIfReadyInBackground(user.id);
    this.invitationAcceptance?.markAcceptedInBackground(user.id);
    return { clubUnavailable };
  }

  async verifyEmail(token: string): Promise<VerifyEmailResult> {
    const userId = await this.emailVerificationTokenStore.verifyAndConsume(token);
    if (!userId) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { verificationStatus: 'verified' },
    });

    // B-069: the email is now verified. If that makes the account fully active (an adult; or a minor whose
    // guardian has already approved) the welcome is sent; otherwise AccountEmailService finds it not ready and
    // sends nothing, and the guardian's approval sends it later. Fire-and-log, never delays the response.
    this.accountEmails?.welcomeIfReadyInBackground(userId);
    // Decision Log #865: an invitation for this same address becomes accepted. Fire-and-log; never changes the verification.
    this.invitationAcceptance?.markAcceptedInBackground(userId);

    // Decision Log #38: reuses GuardianConsentService.getConsentStatusForUser
    // — the exact same query/shape GET /auth/guardian-consent/status itself
    // is built on — rather than a second, independent way of deriving
    // consent status. `null` (no Guardian row) covers both "not a minor"
    // and the data-invariant-violation case identically; see
    // VerifyEmailResult's own comment for why that's the right behavior
    // here specifically.
    const consentStatus = await this.guardianConsentService.getConsentStatusForUser(userId);
    const guardianConsentStatus = consentStatus ? consentStatus.consentStatus : 'not_applicable';

    return { userId, guardianConsentStatus };
  }
}
