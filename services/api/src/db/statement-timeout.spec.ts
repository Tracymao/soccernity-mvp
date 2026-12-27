import { ServiceUnavailableException } from '@nestjs/common';
import {
  SEARCH_STATEMENT_TIMEOUT_DEFAULT_MS,
  isStatementTimeout,
  resolveSearchStatementTimeoutMs,
  searchStatementTimeoutProblem,
  withStatementTimeout,
} from './statement-timeout';

describe('resolveSearchStatementTimeoutMs', () => {
  it('defaults to 10000 when unset, blank or not a whole number', () => {
    expect(SEARCH_STATEMENT_TIMEOUT_DEFAULT_MS).toBe(10_000);
    for (const raw of [undefined, '', '  ', 'abc', '12.5', '-5']) {
      expect(resolveSearchStatementTimeoutMs(raw)).toBe(10_000);
    }
  });

  it('uses a value in range and pulls one outside it to the nearest end', () => {
    expect(resolveSearchStatementTimeoutMs('2500')).toBe(2500);
    expect(resolveSearchStatementTimeoutMs('1')).toBe(1000);
    expect(resolveSearchStatementTimeoutMs('999999')).toBe(60_000);
  });
});

describe('searchStatementTimeoutProblem', () => {
  it('accepts unset, blank and in-range values', () => {
    for (const v of [undefined, '', '1000', '60000', '10000']) {
      expect(searchStatementTimeoutProblem({ SEARCH_STATEMENT_TIMEOUT_MS: v })).toBeNull();
    }
  });

  it('names the variable for anything else, without echoing the value', () => {
    for (const v of ['999', '60001', 'abc', '1.5', '-1']) {
      const problem = searchStatementTimeoutProblem({ SEARCH_STATEMENT_TIMEOUT_MS: v });
      expect(problem).toContain('SEARCH_STATEMENT_TIMEOUT_MS');
      expect(problem).not.toContain(v);
    }
  });
});

describe('isStatementTimeout', () => {
  it('recognises a cancelled statement by message, SQLSTATE or Prisma transaction code', () => {
    expect(isStatementTimeout(new Error('canceling statement due to statement timeout'))).toBe(true);
    expect(isStatementTimeout({ message: 'Raw query failed', meta: { code: '57014' } })).toBe(true);
    expect(isStatementTimeout({ code: 'P2028' })).toBe(true);
  });

  it('does not match other errors', () => {
    expect(isStatementTimeout(new Error('connection refused'))).toBe(false);
    expect(isStatementTimeout(null)).toBe(false);
  });
});

describe('withStatementTimeout', () => {
  function prismaThat(txRun: (tx: unknown) => Promise<unknown>) {
    const tx = { $executeRaw: jest.fn().mockResolvedValue(0) };
    const prisma = {
      $transaction: jest.fn(async (fn: (t: unknown) => Promise<unknown>, _options?: unknown) => fn(tx)),
    };
    void txRun;
    return { prisma, tx };
  }

  it('sets the limit for the transaction first, then runs the work with the transaction client', async () => {
    const { prisma, tx } = prismaThat(async () => 1);
    const result = await withStatementTimeout(prisma as never, 'search', async (t) => (t === (tx as never) ? 'ok' : 'wrong'), 2500);
    expect(result).toBe('ok');
    expect(tx.$executeRaw.mock.calls[0][1]).toBe('2500');
    expect((prisma.$transaction.mock.calls[0] as unknown[])[1]).toEqual({ timeout: 7500, maxWait: 5000 });
  });

  it('turns a cancelled statement into a generic 503', async () => {
    const { prisma } = prismaThat(async () => 1);
    const err = await withStatementTimeout(prisma as never, 'search', async () => {
      throw new Error('canceling statement due to statement timeout');
    }).catch((e) => e);
    expect(err).toBeInstanceOf(ServiceUnavailableException);
  });

  it('passes other errors on unchanged', async () => {
    const { prisma } = prismaThat(async () => 1);
    await expect(
      withStatementTimeout(prisma as never, 'search', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
  });
});
