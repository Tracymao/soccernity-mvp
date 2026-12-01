import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';

// R116: the player API's machine-readable error codes (the Contest's `contest_*` style).

export function conflict(code: string, message: string, extra: Record<string, unknown> = {}): ConflictException {
  return new ConflictException({ statusCode: 409, error: 'Conflict', code, message, ...extra });
}

export function notFound(code: string, message: string): NotFoundException {
  return new NotFoundException({ statusCode: 404, error: 'Not Found', code, message });
}

export function forbidden(code: string, message: string, extra: Record<string, unknown> = {}): ForbiddenException {
  return new ForbiddenException({ statusCode: 403, error: 'Forbidden', code, message, ...extra });
}
