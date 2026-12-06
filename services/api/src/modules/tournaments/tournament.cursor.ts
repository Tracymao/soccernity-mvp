import { BadRequestException } from '@nestjs/common';

// TRN-2D1. Keyset cursors for the two public tournament lists. Same opaque base64 envelope and the same plain
// refusal message as the other cursor utils (grassroots/cursor.util.ts, admin-content/cursor.util.ts); a client never
// builds or reads one. A cursor holds only a position in the ordering (a timestamp and an id, or a team name and an
// id), so it carries no filter and no fact about any person.
//
// Each list's own where-clause is always applied on top of the position, so a cursor taken under one filter and used
// under another only moves the start point: it can never bring back a row the new request would not have shown.

export const INVALID_CURSOR_MESSAGE = 'Invalid pagination cursor';

function decode(raw: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw new BadRequestException(INVALID_CURSOR_MESSAGE);
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new BadRequestException(INVALID_CURSOR_MESSAGE);
  return parsed as Record<string, unknown>;
}

function encode(payload: Record<string, string>): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

// ---------- Tournament list: newest first, { createdAt, id } ----------

export interface PublicTournamentCursor {
  createdAt: Date;
  id: string;
}

export function encodePublicTournamentCursor(c: PublicTournamentCursor): string {
  return encode({ createdAt: c.createdAt.toISOString(), id: c.id });
}

export function decodePublicTournamentCursor(raw: string): PublicTournamentCursor {
  const { createdAt, id } = decode(raw);
  if (typeof createdAt !== 'string' || typeof id !== 'string') throw new BadRequestException(INVALID_CURSOR_MESSAGE);
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) throw new BadRequestException(INVALID_CURSOR_MESSAGE);
  return { createdAt: date, id };
}

// ---------- Area teams: by team name, then entry id, { name, id } ----------

export interface PublicAreaTeamCursor {
  name: string;
  id: string;
}

export function encodePublicAreaTeamCursor(c: PublicAreaTeamCursor): string {
  return encode({ name: c.name, id: c.id });
}

export function decodePublicAreaTeamCursor(raw: string): PublicAreaTeamCursor {
  const { name, id } = decode(raw);
  if (typeof name !== 'string' || typeof id !== 'string') throw new BadRequestException(INVALID_CURSOR_MESSAGE);
  return { name, id };
}
