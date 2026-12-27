import * as Sentry from '@sentry/nestjs';
import { runInBackground } from './run-in-background.util';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }));

const nextTurn = () => new Promise((resolve) => setImmediate(resolve));

describe('runInBackground (W1-C)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('does not run the task before the caller has returned', async () => {
    const task = jest.fn(async () => undefined);
    runInBackground('t', task);
    expect(task).not.toHaveBeenCalled();
    await nextTurn();
    await nextTurn();
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('reports a rejection to Sentry and never throws or leaves an unhandled rejection', async () => {
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const boom = new Error('db is down');
      expect(() => runInBackground('rejecting', async () => Promise.reject(boom))).not.toThrow();
      await nextTurn();
      await nextTurn();
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(Sentry.captureException).toHaveBeenCalledWith(boom, { tags: { guardian_background_task: 'rejecting' } });
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('also catches a task that throws synchronously', async () => {
    const boom = new Error('sync');
    runInBackground('sync', () => {
      throw boom;
    });
    await nextTurn();
    await nextTurn();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(Sentry.captureException).toHaveBeenCalledWith(boom, { tags: { guardian_background_task: 'sync' } });
  });

  it('reports nothing when the task succeeds', async () => {
    runInBackground('ok', async () => 'fine');
    await nextTurn();
    await nextTurn();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });
});
