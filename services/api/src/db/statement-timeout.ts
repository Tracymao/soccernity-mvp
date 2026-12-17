import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

// A time limit for the queries a signed-out visitor can start (search and trending). The query runs inside a short
// transaction whose first statement sets `statement_timeout` for that transaction only (set_config(..., true) is the
// parameterised form of SET LOCAL), so it never leaks to the pooled connection's next user.
//
// One setting, SEARCH_STATEMENT_TIMEOUT_MS: optional, default 10000, from 1000 to 60000 milliseconds.

export const SEARCH_STATEMENT_TIMEOUT_DEFAULT_MS = 10_000;
export const SEARCH_STATEMENT_TIMEOUT_MIN_MS = 1_000;
export const SEARCH_STATEMENT_TIMEOUT_MAX_MS = 60_000;

export const SEARCH_UNAVAILABLE_MESSAGE = 'Search is busy right now. Try again a little later.';

/** The configured limit. Unset or not a whole number gives the default; a number outside the range is pulled into it. */
export function resolveSearchStatementTimeoutMs(raw: string | undefined = process.env.SEARCH_STATEMENT_TIMEOUT_MS): number {
  const v = raw?.trim();
  if (!v || !/^\d+$/.test(v)) return SEARCH_STATEMENT_TIMEOUT_DEFAULT_MS;
  return Math.min(Math.max(Number(v), SEARCH_STATEMENT_TIMEOUT_MIN_MS), SEARCH_STATEMENT_TIMEOUT_MAX_MS);
}

/** Start-up check: a value that is set but is not a whole number from 1000 to 60000 is a configuration mistake. */
export function searchStatementTimeoutProblem(env: Record<string, string | undefined>): string | null {
  const v = env.SEARCH_STATEMENT_TIMEOUT_MS?.trim();
  if (!v) return null;
  if (!/^\d+$/.test(v) || Number(v) < SEARCH_STATEMENT_TIMEOUT_MIN_MS || Number(v) > SEARCH_STATEMENT_TIMEOUT_MAX_MS) {
    return `SEARCH_STATEMENT_TIMEOUT_MS must be a whole number of milliseconds from ${SEARCH_STATEMENT_TIMEOUT_MIN_MS} to ${SEARCH_STATEMENT_TIMEOUT_MAX_MS}, or unset.`;
  }
  return null;
}

/** True when Postgres cancelled the statement for running too long (SQLSTATE 57014), or Prisma gave up on the transaction. */
export function isStatementTimeout(err: unknown): boolean {
  const e = err as { code?: unknown; message?: unknown; meta?: unknown } | null | undefined;
  if (!e) return false;
  if (e.code === 'P2028') return true;
  const text = `${typeof e.message === 'string' ? e.message : ''} ${JSON.stringify(e.meta ?? {})}`;
  return /statement timeout|57014/i.test(text);
}

const logger = new Logger('StatementTimeout');

/**
 * Runs `work` in a transaction with the search time limit. On a timeout, answers a plain 503 (nothing about the query)
 * and logs one line with the label only, never the query text. Any other error is passed on unchanged.
 */
export async function withStatementTimeout<T>(
  prisma: Pick<PrismaClient, '$transaction'>,
  label: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
  timeoutMs: number = resolveSearchStatementTimeoutMs(),
): Promise<T> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT set_config('statement_timeout', ${String(timeoutMs)}, true)`;
        return work(tx);
      },
      // Prisma's own interactive-transaction limit defaults to 5 s; keep it above the statement limit so Postgres
      // is the one that ends a slow query.
      { timeout: timeoutMs + 5_000, maxWait: 5_000 },
    );
  } catch (err) {
    if (isStatementTimeout(err)) {
      logger.warn(`${label} stopped after the ${timeoutMs} ms time limit`);
      throw new ServiceUnavailableException(SEARCH_UNAVAILABLE_MESSAGE);
    }
    throw err;
  }
}
