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

// ---------- Area teams: by team name, then team id, { name, teamId } ----------
//
// The team id is already in every item of the answer. An entry id is NOT put in a cursor: the cursor is readable, and an entry
// id is not something a visitor is given anywhere else. A cursor of the older shape (which carried the entry id under `id`) is
// refused as an invalid cursor, so the client starts the list again.

export interface PublicAreaTeamCursor {
  name: string;
  teamId: string;
}

export function encodePublicAreaTeamCursor(c: PublicAreaTeamCursor): string {
  return encode({ name: c.name, teamId: c.teamId });
}

export function decodePublicAreaTeamCursor(raw: string): PublicAreaTeamCursor {
  const { name, teamId } = decode(raw);
  if (typeof name !== 'string' || typeof teamId !== 'string') throw new BadRequestException(INVALID_CURSOR_MESSAGE);
  return { name, teamId };
}

// ---------- TRN-4A matches: by kick-off (no time last), then match id, { at, id } ----------

export interface MatchCursor {
  /** null when the last row had no kick-off time yet. */
  at: Date | null;
  id: string;
}

export function encodeMatchCursor(c: MatchCursor): string {
  return encode({ at: c.at ? c.at.toISOString() : '', id: c.id });
}

export function decodeMatchCursor(raw: string): MatchCursor {
  const { at, id } = decode(raw);
  if (typeof at !== 'string' || typeof id !== 'string') throw new BadRequestException(INVALID_CURSOR_MESSAGE);
  if (at === '') return { at: null, id };
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) throw new BadRequestException(INVALID_CURSOR_MESSAGE);
  return { at: date, id };
}

// ---------- TRN-4B standings: a position in the flattened list of table rows, { o } ----------

export function encodeOffsetCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ o: String(offset) }), 'utf8').toString('base64url');
}

export function decodeOffsetCursor(raw: string): number {
  const { o } = decode(raw);
  const n = typeof o === 'string' ? Number(o) : NaN;
  if (!Number.isInteger(n) || n < 0) throw new BadRequestException(INVALID_CURSOR_MESSAGE);
  return n;
}
