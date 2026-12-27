import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { RegistrationEmailService } from '../../src/modules/auth/registration/email/registration-email.service';
import { getTestPrismaClient } from '../reset-database';
import { waitFor } from './wait-for';

// W2-A: POST /auth/register no longer creates an account or signs anyone in (202, nothing else). The account exists once
// the emailed link has been used (POST /auth/verify-email), and the person signs in after that. A spec that only needs a
// ready, signed-in account calls registerVerified() instead of repeating those steps.
//
// The link tokens exist only inside the emails, so this helper reads them where the emails are made: it wraps
// RegistrationEmailService's two senders (the real send still happens through whatever the spec configured). Reading them from the database is not possible by design (only hashes are stored).

const signupTokens = new Map<string, string>();
const guardianTokens = new Map<string, string[]>();
let installed = false;

// RegistrationEmailService is provided by several modules, so there is more than one instance in a running app. The
// wrapping is therefore done once on the class itself (the same place other specs spy), which sees every instance.
function capture(_app: INestApplication): void {
  if (installed) return;
  installed = true;
  const proto = RegistrationEmailService.prototype as unknown as Record<string, (...args: any[]) => Promise<unknown>>;

  const originalConfirm = proto.sendSignupConfirmationEmail;
  proto.sendSignupConfirmationEmail = function (this: unknown, to: string, token: string, ...rest: unknown[]) {
    signupTokens.set(to.toLowerCase(), token);
    return originalConfirm.call(this, to, token, ...rest);
  };

  const originalConsent = proto.sendGuardianConsentEmail;
  proto.sendGuardianConsentEmail = function (this: unknown, to: string, token: string, ...rest: unknown[]) {
    guardianTokens.set(to.toLowerCase(), [...(guardianTokens.get(to.toLowerCase()) ?? []), token]);
    return originalConsent.call(this, to, token, ...rest);
  };
}

export interface RegisterVerifiedDto {
  email: string;
  password: string;
  displayName: string;
  dateOfBirth: string;
  countryCode?: string;
  phone?: string;
  clubId?: string;
  guardian?: { name: string; email: string; relationship: string; relationshipOther?: string };
}

// The same shape the old register response had, so a spec changes one line: `user`, `guardian` (the stored row's public
// fields, or null), and the token pair. The extra `guardianConsentToken` is the raw token a guardian was emailed (under-18).
export interface RegisteredAccount {
  user: { id: string; email: string; [key: string]: unknown };
  guardian: { id: string; name: string; email: string; relationship: string; consentStatus: string } | null;
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken: string;
  guardianConsentToken: string | null;
}

// Asks to sign up, uses the emailed link, signs in. Throws (with the response) if any step does not answer as expected.
export async function registerVerified(
  app: INestApplication,
  dto: RegisterVerifiedDto,
  headers: Record<string, string> = {},
): Promise<RegisteredAccount> {
  capture(app);
  const email = dto.email.trim().toLowerCase();
  signupTokens.delete(email);
  guardianTokens.delete(dto.guardian?.email.trim().toLowerCase() ?? '');

  const server = app.getHttpServer();
  const registered = await request(server)
    .post('/auth/register')
    .set(headers)
    .send({ countryCode: 'GB', ...dto });
  if (registered.status !== 202) throw new Error(`register: expected 202, got ${registered.status} ${JSON.stringify(registered.body)}`);

  const token = await waitFor(() => signupTokens.get(email), (value) => value !== undefined);
  const verified = await request(server).post('/auth/verify-email').send({ token });
  if (verified.status !== 200) throw new Error(`verify-email: expected 200, got ${verified.status} ${JSON.stringify(verified.body)}`);

  const login = await request(server).post('/auth/login').send({ email, password: dto.password });
  if (login.status !== 200) throw new Error(`login: expected 200, got ${login.status} ${JSON.stringify(login.body)}`);

  let guardian: RegisteredAccount['guardian'] = null;
  let guardianConsentToken: string | null = null;
  if (dto.guardian) {
    const row = await getTestPrismaClient().guardian.findUnique({ where: { minorUserId: login.body.user.id as string } });
    if (row) guardian = { id: row.id, name: row.name, email: row.email, relationship: row.relationship, consentStatus: row.consentStatus };
    const tokens = await waitFor(() => guardianTokens.get(dto.guardian!.email.trim().toLowerCase()), (value) => (value?.length ?? 0) > 0);
    guardianConsentToken = tokens?.[tokens.length - 1] ?? null;
  }

  return {
    user: login.body.user,
    guardian,
    accessToken: login.body.accessToken,
    accessTokenExpiresIn: login.body.accessTokenExpiresIn,
    refreshToken: login.body.refreshToken,
    guardianConsentToken,
  };
}

// Asks to sign up and returns the confirmation token without using it, for specs about the confirmation step itself.
export async function requestSignup(app: INestApplication, dto: RegisterVerifiedDto): Promise<{ status: number; body: unknown; token: string | null }> {
  capture(app);
  const email = dto.email.trim().toLowerCase();
  signupTokens.delete(email);
  const res = await request(app.getHttpServer()).post('/auth/register').send({ countryCode: 'GB', ...dto });
  if (res.status !== 202) return { status: res.status, body: res.body, token: null };
  const token = await waitFor(() => signupTokens.get(email), (value) => value !== undefined).catch(() => undefined);
  return { status: res.status, body: res.body, token: token ?? null };
}
