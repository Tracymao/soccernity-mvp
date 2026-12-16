import { Controller, Get, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { safeErrorMessage } from '../logging/log-safety';
import { PrismaService } from '../prisma/prisma.service';
import { SkipGlobalRateLimit } from '../rate-limit/global-rate-limit.decorators';

// What a failed health check tells the CALLER. Fixed: the reason is in the server log, never in the response, because a database
// driver's message can name the host, the port, the user, or quote the connection string.
export const HEALTH_FAILURE_MESSAGE = 'Database unavailable';

// Sprint 0 infra requirement (MVP Build Plan Section 5) — a real DB check,
// not a hardcoded 200. Runs a trivial query against the live Postgres
// connection on every request rather than caching a last-known-good state.
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly prisma: PrismaService) {}

  // Exempt from the global rate limit: load balancers and uptime probes poll this constantly.
  @Get()
  @SkipGlobalRateLimit()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', database: 'connected' };
    } catch (error) {
      // W1-B: the detail goes to the server log (error class, driver code, and the message with any connection string, address
      // or link removed), never to the caller. The line is a few words long on purpose: a probe polls this every few seconds.
      const code = (error as { code?: unknown } | null)?.code;
      this.logger.error(
        `Health check failed: database query error (${error instanceof Error ? error.name : 'unknown'}` +
          `${typeof code === 'string' ? ` ${code}` : ''}): ${safeErrorMessage(error)}`,
      );
      throw new HttpException(
        { status: 'error', database: 'disconnected', message: HEALTH_FAILURE_MESSAGE },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }
}
