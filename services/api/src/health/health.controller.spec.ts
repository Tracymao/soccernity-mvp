import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import { HEALTH_FAILURE_MESSAGE, HealthController } from './health.controller';
import type { PrismaService } from '../prisma/prisma.service';

describe('HealthController', () => {
  const build = (queryRaw: jest.Mock) => new HealthController({ $queryRaw: queryRaw } as unknown as PrismaService);
  afterEach(() => jest.restoreAllMocks());

  it('answers ok when the database answers', async () => {
    await expect(build(jest.fn().mockResolvedValue([{ '?column?': 1 }])).check()).resolves.toEqual({ status: 'ok', database: 'connected' });
  });

  describe('when the database fails', () => {
    const SECRET_ERROR = Object.assign(
      new Error(
        'Can\'t reach database server at `db.internal.example:5432` using postgresql://soccernity:hunter2@db.internal.example:5432/soccernity?schema=public',
      ),
      { code: 'P1001', name: 'PrismaClientInitializationError' },
    );

    async function failure(): Promise<HttpException> {
      return build(jest.fn().mockRejectedValue(SECRET_ERROR))
        .check()
        .then(
          () => {
            throw new Error('expected the check to fail');
          },
          (e: unknown) => e as HttpException,
        );
    }

    it('is a 503 with a FIXED message, and nothing from the driver in the body', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const e = await failure();
      expect(e.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      expect(e.getResponse()).toEqual({ status: 'error', database: 'disconnected', message: HEALTH_FAILURE_MESSAGE });
      const body = JSON.stringify(e.getResponse());
      expect(body).not.toMatch(/hunter2|postgres|db\.internal|5432|P1001|reach/);
    });

    it('logs the detail on the server, with the error class and code, but never the connection string, password or host', async () => {
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      await failure();
      expect(error).toHaveBeenCalledTimes(1);
      const line = String(error.mock.calls[0][0]);
      expect(line).toContain('PrismaClientInitializationError');
      expect(line).toContain('P1001');
      expect(line).toContain('[connection-string]');
      expect(line).not.toMatch(/hunter2|soccernity:|postgresql:\/\//);
    });

    it('is the same fixed answer for a non-Error rejection', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const e = await build(jest.fn().mockRejectedValue('boom')).check().then(() => undefined, (x: unknown) => x as HttpException);
      expect(e?.getResponse()).toEqual({ status: 'error', database: 'disconnected', message: HEALTH_FAILURE_MESSAGE });
    });
  });
});
