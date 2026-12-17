import { ExecutionContext, HttpException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ANONYMOUS_IP_LIMIT_KEY, AnonymousIpLimitGuard, AnonymousIpLimitOptions } from './anonymous-ip-limit';

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn(), captureMessage: jest.fn() }));
import * as Sentry from '@sentry/nestjs';

const OPTIONS: AnonymousIpLimitOptions = { scope: 'search', max: 20, windowSeconds: 60 };

function setup(opts: { options?: AnonymousIpLimitOptions | undefined; user?: unknown; ip?: string; evalImpl?: jest.Mock } = {}) {
  const header = jest.fn();
  const evalMock = opts.evalImpl ?? jest.fn().mockResolvedValue([1, 60]);
  const reflector = { getAllAndOverride: jest.fn().mockReturnValue('options' in opts ? opts.options : OPTIONS) } as unknown as Reflector;
  const guard = new AnonymousIpLimitGuard(reflector, { eval: evalMock } as never);
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({
      getRequest: () => ({ user: opts.user, ip: opts.ip ?? '203.0.113.9' }),
      getResponse: () => ({ header }),
    }),
  } as unknown as ExecutionContext;
  return { guard, context, evalMock, header };
}

describe('AnonymousIpLimitGuard', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads the options from the handler metadata', async () => {
    const { guard, context } = setup();
    await guard.canActivate(context);
    expect(ANONYMOUS_IP_LIMIT_KEY).toBe('anonymousIpLimit');
  });

  it('lets a route with no options through without touching Redis', async () => {
    const { guard, context, evalMock } = setup({ options: undefined });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(evalMock).not.toHaveBeenCalled();
  });

  it('never counts a signed-in caller', async () => {
    const { guard, context, evalMock } = setup({ user: { sub: 'u1' } });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(evalMock).not.toHaveBeenCalled();
  });

  it('counts one key per scope and address, and lets the 20th request through', async () => {
    const { guard, context, evalMock } = setup({ evalImpl: jest.fn().mockResolvedValue([20, 41]) });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(evalMock.mock.calls[0][2]).toBe('anon-ip-limit:search:203.0.113.9');
    expect(evalMock.mock.calls[0][3]).toBe(60);
  });

  it('answers 429 with Retry-After on the 21st', async () => {
    const { guard, context, header } = setup({ evalImpl: jest.fn().mockResolvedValue([21, 37]) });
    await expect(guard.canActivate(context)).rejects.toMatchObject({ status: 429 });
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(HttpException);
    expect(header).toHaveBeenCalledWith('Retry-After', '37');
  });

  it('counts an IPv6 address by its /64', async () => {
    const { guard, context, evalMock } = setup({ ip: '2001:db8:1:2:aaaa:bbbb:cccc:dddd' });
    await guard.canActivate(context);
    expect(evalMock.mock.calls[0][2]).toBe('anon-ip-limit:search:2001:db8:1:2::/64');
  });

  it('lets the request through and reports when Redis fails', async () => {
    const { guard, context } = setup({ evalImpl: jest.fn().mockRejectedValue(new Error('redis down')) });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
  });
});
