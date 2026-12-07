import { HttpException, HttpStatus } from '@nestjs/common';

// TRN-4A. The body shape the admin tournament modules already send: { statusCode, error, code, message }. One helper so
// the matches code (admin, manager, sheets) answers the same way as the rest of the module.
const LABELS: Partial<Record<HttpStatus, string>> = {
  [HttpStatus.BAD_REQUEST]: 'Bad Request',
  [HttpStatus.FORBIDDEN]: 'Forbidden',
  [HttpStatus.NOT_FOUND]: 'Not Found',
  [HttpStatus.CONFLICT]: 'Conflict',
};

export function problem(status: HttpStatus, code: string, message: string, extra: object = {}): HttpException {
  return new HttpException({ statusCode: status, error: LABELS[status] ?? 'Error', code, message, ...extra }, status);
}

export const badRequest = (code: string, message: string, extra?: object) => problem(HttpStatus.BAD_REQUEST, code, message, extra);
export const forbidden = (code: string, message: string) => problem(HttpStatus.FORBIDDEN, code, message);
export const notFound = (code: string, message: string) => problem(HttpStatus.NOT_FOUND, code, message);
export const conflict = (code: string, message: string, extra?: object) => problem(HttpStatus.CONFLICT, code, message, extra);
