import { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { SportsCallerContextInterceptor, isAnonymousSportsCaller, runAsSportsCaller } from './sports-caller-context';

function contextWith(user: unknown): ExecutionContext {
  return { switchToHttp: () => ({ getRequest: () => ({ user }) }) } as unknown as ExecutionContext;
}

function handlerThatReports(seen: boolean[]): CallHandler {
  return {
    handle: () => {
      seen.push(isAnonymousSportsCaller());
      return of('done');
    },
  };
}

describe('SportsCallerContextInterceptor', () => {
  it('is not anonymous outside a request', () => {
    expect(isAnonymousSportsCaller()).toBe(false);
  });

  it('marks the handler as anonymous when there is no signed-in caller', async () => {
    const seen: boolean[] = [];
    await lastValueFrom(new SportsCallerContextInterceptor().intercept(contextWith(undefined), handlerThatReports(seen)));
    expect(seen).toEqual([true]);
    expect(isAnonymousSportsCaller()).toBe(false);
  });

  it('marks the handler as not anonymous for a signed-in caller', async () => {
    const seen: boolean[] = [];
    await lastValueFrom(new SportsCallerContextInterceptor().intercept(contextWith({ sub: 'u1' }), handlerThatReports(seen)));
    expect(seen).toEqual([false]);
  });

  it('carries the flag across awaits', async () => {
    const seen = await runAsSportsCaller(true, async () => {
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 1));
      return isAnonymousSportsCaller();
    });
    expect(seen).toBe(true);
  });
});
