import { BadRequestException } from '@nestjs/common';

// Keyset cursor for GET /admin/user-invitations: this module's own copy of the (createdAt, id) shape every module here keeps.
export interface InvitationCursor {
  createdAt: Date;
  id: string;
}

export function encodeInvitationCursor(c: InvitationCursor): string {
  return Buffer.from(JSON.stringify({ createdAt: c.createdAt.toISOString(), id: c.id }), 'utf8').toString('base64url');
}

export function decodeInvitationCursor(raw: string): InvitationCursor {
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as { createdAt?: unknown; id?: unknown };
    if (typeof parsed.createdAt !== 'string' || typeof parsed.id !== 'string') throw new Error('shape');
    const date = new Date(parsed.createdAt);
    if (Number.isNaN(date.getTime())) throw new Error('date');
    return { createdAt: date, id: parsed.id };
  } catch {
    throw new BadRequestException('Invalid pagination cursor');
  }
}
