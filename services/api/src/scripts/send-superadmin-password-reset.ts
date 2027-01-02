import * as dotenv from 'dotenv';
import * as path from 'path';
import { isEmail } from 'class-validator';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { PrismaClient } from '@prisma/client';
import { ADMIN_ACTION_LOG_ACTIONS, ADMIN_ACTION_LOG_TARGET_TYPES } from '../modules/admin-action-log/admin-action-log.constants';
import { firstNameOf } from '../modules/account-emails/account-email.service';
import { AdminResetTokenStore } from '../modules/admin-staff-roles/admin-reset-token.store';
import { STAFF_RESET_PATH } from '../modules/admin-staff-roles/admin-password-reset.service';
import { DEFAULT_RESET_TOKEN_TTL_MINUTES } from '../modules/auth/password-reset/reset-token.constants';
import { RegistrationEmailService } from '../modules/auth/registration/email/registration-email.service';
import { buildWebAppLink } from '../modules/auth/registration/email/web-app-link.util';
import { askLine, CliIo, describeDatabase, EMAIL_MAX_LENGTH } from './create-first-superadmin';

// TRN-4P. Server-side recovery for a superadmin who has lost their password. Runbook: docs/superadmin-password-recovery.md.
//   node dist/scripts/send-superadmin-password-reset.js --email you@example.com [--print-link] [--dry-run] [--yes]
//   (npm run send-superadmin-password-reset -- --email ...)
//
// What it does: makes the SAME one-time token the Admin route makes (AdminResetTokenStore: hash only in Redis, single use, one
// outstanding token per account so an earlier unused one is replaced) and emails the SAME staff-password-reset email. The person
// opens the link and sets a new password on the existing /reset-password page. Two-factor is not touched.
//
// What it never does: create an account, change a role, set a password, or work on any account that is not an existing,
// ACTIVE superadmin (a removed or deactivated one is refused, and staff of other roles are reset from Admin, Settings, Roles).
//
// Safety properties:
//  - Shows which database it will use (host and database name only, never credentials) and asks for the database name
//    unless --yes is given. A non-interactive run without --yes is refused. REDIS_URL must be set (the token has to land in
//    the same Redis the API reads), and ADMIN_APP_BASE_URL must give a usable link, or nothing is made.
//  - The link is the credential. By default it exists only in the email. With --print-link it is written ONCE to standard
//    output, for the operator who already holds the server and database credentials, when the email provider is down. It is
//    never written to a log file, to the action log or anywhere else, and a run without --print-link never prints it.
//  - If the email cannot be sent, the token is withdrawn again, so no usable link is left behind.
//  - The use is recorded in the action log (admin.superadmin_password_reset_command) once the link exists; if that write
//    fails the token is withdrawn and the run fails. The row never carries the address, the link or the token.
//  - For an unexpected error only the error class and code are printed, never the message.

export type ResetRefusalCode = 'unknown_account' | 'not_superadmin' | 'removed' | 'deactivated';

const REFUSALS: Record<ResetRefusalCode, string> = {
  unknown_account: 'No admin account has that email address. Nothing was done.',
  not_superadmin:
    'That account is not a superadmin. This command is only for a superadmin who is locked out; staff of other roles are reset from Admin, Settings, Roles. Nothing was done.',
  removed: 'That account has been removed and cannot be reset. This command never reopens an account. Nothing was done.',
  deactivated: 'That account is deactivated, so no reset link was made. This command never reactivates an account. Nothing was done.',
};

export interface ResetTarget {
  id: string;
  email: string;
  fullName: string;
  role: string;
  accountStatus: string;
}

// Returns the refusal for an account that must not be reset, or null when it may be.
export function refusalFor(target: ResetTarget | null): ResetRefusalCode | null {
  if (!target) return 'unknown_account';
  if (target.accountStatus === 'removed') return 'removed';
  if (target.role !== 'superadmin') return 'not_superadmin';
  if (target.accountStatus !== 'active') return 'deactivated';
  return null;
}

export const NOTES_EMAILED = 'server_command';
export const NOTES_PRINTED = 'server_command_print_link';

export interface ResetCommandStore {
  findByEmail(email: string): Promise<ResetTarget | null>;
  recordUse(adminId: string, notes: string): Promise<void>;
}
export interface ResetTokens {
  issue(adminId: string, ttlMinutes: number): Promise<{ token: string }>;
  revokeFor(adminId: string): Promise<void>;
}
export interface ResetMailer {
  sendStaffPasswordResetEmail(to: string, firstName: string, link: string | null, expiryMinutes: number): Promise<boolean>;
}
export interface ResetServices {
  store: ResetCommandStore;
  tokens: ResetTokens;
  mailer: ResetMailer;
  adminAppBaseUrl: string | undefined;
  ttlMinutes: number;
  close: () => Promise<void>;
}
export interface ResetDeps {
  createServices?: (env: Record<string, string | undefined>) => ResetServices;
}

interface ParsedArgs {
  email?: string;
  printLink: boolean;
  dryRun: boolean;
  yes: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): ParsedArgs | { error: string } {
  const out: ParsedArgs = { printLink: false, dryRun: false, yes: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const eq = arg.indexOf('=');
    const name = arg.startsWith('--') && eq > 0 ? arg.slice(0, eq) : arg;
    if (name.startsWith('--password')) return { error: 'This command never sets a password. The person sets their own from the link.' };
    if (name === '--print-link') out.printLink = true;
    else if (name === '--dry-run') out.dryRun = true;
    else if (name === '--yes') out.yes = true;
    else if (name === '--help' || name === '-h') out.help = true;
    else if (name === '--email') {
      const value = eq > 0 ? arg.slice(eq + 1) : argv[++i];
      if (value === undefined || value.startsWith('--')) return { error: '--email needs a value.' };
      out.email = value;
    } else return { error: `Unknown argument: ${name.slice(0, 40)}` };
  }
  return out;
}

const HELP = [
  'Sends a superadmin who has lost their password a one-time "set a new password" link. For the ONLY superadmin being locked out;',
  'when another superadmin exists, use Admin, Settings, Roles instead (docs/superadmin-password-recovery.md).',
  '',
  'Usage: node dist/scripts/send-superadmin-password-reset.js --email <email> [--print-link] [--dry-run] [--yes]',
  '',
  '  Works only for an existing, ACTIVE superadmin. It never creates an account, changes a role, sets a password or reopens',
  '  a removed or deactivated account. Two-factor is not touched.',
  '  --print-link  DO NOT EMAIL: print the link once to this terminal instead, for when the email provider is down.',
  '                For the operator who already holds the server and database credentials. The link is a password-reset',
  '                credential: it is shown once, never saved to a log file or the action log, and without this flag it is never printed.',
  '                Pass it to the account holder over a channel you trust, and do not paste it anywhere else.',
  '  --dry-run     check the account and the settings, make nothing, send nothing',
  '  --yes         skip the confirmation question (required when there is no terminal)',
  '  Needs DATABASE_URL, REDIS_URL and ADMIN_APP_BASE_URL (the root .env is read first; variables already set win), and',
  '  EMAIL_PROVIDER_API_KEY / POSTMARK_FROM_EMAIL unless --print-link is used.',
].join('\n');

function defaultServices(env: Record<string, string | undefined>): ResetServices {
  const prisma = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  const redis = new Redis(env.REDIS_URL as string, { maxRetriesPerRequest: 3 });
  return {
    store: {
      findByEmail: (email) =>
        prisma.adminUser.findUnique({ where: { email }, select: { id: true, email: true, fullName: true, role: true, accountStatus: true } }),
      async recordUse(adminId, notes) {
        // AdminActionLog.adminId is a required foreign key and a command has no signed-in admin, so the superadmin is both
        // the actor and the target, as in admin.staff_password_reset_completed. `notes` says it was a server command.
        await prisma.adminActionLog.create({
          data: {
            adminId,
            action: ADMIN_ACTION_LOG_ACTIONS.ADMIN_SUPERADMIN_PASSWORD_RESET_COMMAND,
            targetType: ADMIN_ACTION_LOG_TARGET_TYPES.ADMIN_USER,
            targetId: adminId,
            notes,
          },
        });
      },
    },
    tokens: new AdminResetTokenStore(redis),
    mailer: new RegistrationEmailService(new ConfigService(env)),
    adminAppBaseUrl: env.ADMIN_APP_BASE_URL,
    ttlMinutes: Number(env.RESET_TOKEN_TTL_MINUTES) || DEFAULT_RESET_TOKEN_TTL_MINUTES,
    close: async () => {
      redis.disconnect();
      await prisma.$disconnect();
    },
  };
}

// Returns the process exit code. Nothing in here exits the process, so it can be driven from a test.
export async function runCli(io: CliIo, deps: ResetDeps = {}): Promise<number> {
  const out = (line: string) => void io.stdout.write(line + '\n');
  const err = (line: string) => void io.stderr.write(line + '\n');

  const args = parseArgs(io.argv);
  if ('error' in args) {
    err(args.error);
    return 1;
  }
  if (args.help) {
    out(HELP);
    return 0;
  }

  const databaseUrl = io.env.DATABASE_URL;
  const target = databaseUrl ? describeDatabase(databaseUrl) : null;
  if (!databaseUrl || !target) {
    err('DATABASE_URL is not set or is not a valid database address. Nothing was done.');
    return 1;
  }
  if (!io.env.REDIS_URL?.trim()) {
    err('REDIS_URL is not set. The link has to be stored in the same Redis the API reads, so nothing was done.');
    return 1;
  }

  let rawEmail = args.email;
  if (!rawEmail && io.interactive) rawEmail = await askLine('Email of the superadmin who is locked out: ', io);
  const email = (rawEmail ?? '').trim().toLowerCase();
  if (!email) {
    err('Invalid input: email is required (--email <address>). Nothing was done.');
    return 1;
  }
  if (email.length > EMAIL_MAX_LENGTH || !isEmail(email)) {
    err('Invalid input: that is not a valid email address. Nothing was done.');
    return 1;
  }

  const services = (deps.createServices ?? defaultServices)(io.env);
  try {
    out(`Database: ${target.database} on ${target.host}`);
    out(args.printLink ? 'Mode: print the link here (no email is sent).' : 'Mode: email the link to the account holder.');

    const account = await services.store.findByEmail(email);
    const refusal = refusalFor(account);
    if (refusal || !account) {
      err(`Refused: ${REFUSALS[refusal ?? 'unknown_account']}`);
      return 1;
    }

    // Same check as the Admin route: with no usable admin app address no link can be built, so make no token at all.
    if (!buildWebAppLink(services.adminAppBaseUrl, STAFF_RESET_PATH, {})) {
      err('ADMIN_APP_BASE_URL is missing, a placeholder, or not https, so no usable link can be built. Nothing was done.');
      return 1;
    }

    if (args.dryRun) {
      out(`Dry run: ${account.email} is an active superadmin and a link can be made. Nothing was made or sent.`);
      return 0;
    }

    if (!args.yes) {
      if (!io.interactive) {
        err('There is no terminal to confirm on. Re-run with --yes once you have checked the database above. Nothing was done.');
        return 1;
      }
      const answer = (await askLine(`Type the database name (${target.database}) to make this link there: `, io)).trim();
      if (answer !== target.database) {
        err('Not confirmed. Nothing was done.');
        return 1;
      }
    }

    // From here a token may exist. Whatever goes wrong, withdraw it again.
    let link: string;
    try {
      const issued = await services.tokens.issue(account.id, services.ttlMinutes);
      // The link carries the code after the #, as the Admin route's link does.
      link = buildWebAppLink(services.adminAppBaseUrl, STAFF_RESET_PATH, {}, { token: issued.token }) as string;
    } catch {
      await services.tokens.revokeFor(account.id).catch(() => undefined);
      err('The reset link could not be made (is Redis reachable?). Nothing was sent and no usable link was left behind.');
      return 1;
    }

    if (!args.printLink) {
      let sent = false;
      try {
        sent = await services.mailer.sendStaffPasswordResetEmail(account.email, firstNameOf(account.fullName), link, services.ttlMinutes);
      } catch {
        sent = false; // never log the error: it could carry the address or the link
      }
      if (!sent) {
        await services.tokens.revokeFor(account.id).catch(() => undefined);
        err(
          "The email could not be sent, so the link was withdrawn and nothing is usable. Check the email provider settings and try again, or, if the provider is down, run it again with --print-link (see --help).",
        );
        return 1;
      }
    }

    try {
      await services.store.recordUse(account.id, args.printLink ? NOTES_PRINTED : NOTES_EMAILED);
    } catch {
      // The use could not be recorded, so it must not stand: withdraw the link (an emailed one then stops working).
      await services.tokens.revokeFor(account.id).catch(() => undefined);
      err('The action log could not be written, so the link was withdrawn and nothing is usable. Check the database and try again.');
      return 1;
    }

    if (args.printLink) {
      out(`Link for ${account.email} (valid ${services.ttlMinutes} minutes, works once, shown only here and not saved anywhere):`);
      out(link);
      out('Pass it to the account holder over a channel you trust, then clear this terminal.');
    } else {
      out(`Sent the reset link to ${account.email}. It works once and expires in ${services.ttlMinutes} minutes; any earlier unused link no longer works.`);
    }
    out('Two-factor is unchanged. If the person has also lost their device, see docs/admin-two-factor-recovery.md.');
    return 0;
  } finally {
    await services.close();
  }
}

async function main(): Promise<number> {
  dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
  return runCli({
    argv: process.argv.slice(2),
    env: { ...process.env },
    stdin: process.stdin,
    stdout: process.stdout,
    stderr: process.stderr,
    interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
  });
}

if (require.main === module) {
  main()
    .then((code) => process.exit(code))
    .catch((e: unknown) => {
      // Only the class and code: a database error message can echo query values.
      const code = typeof (e as { code?: unknown })?.code === 'string' ? (e as { code: string }).code : 'none';
      console.error(`Unexpected error (${e instanceof Error ? e.name : 'unknown'}, code ${code}). Nothing more was done; check before running again.`);
      process.exit(1);
    });
}

