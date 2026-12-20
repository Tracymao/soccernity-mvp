// Small stand-ins for the daily under-18 count, shared by the list specs (club and group rosters, people search,
// followers and following). The real counting is the Lua script in minors-seen-gate.service.ts.
import type { MinorsSeenGate } from '../minors-seen-gate.service';

/** A gate that allows exactly these ids (an adult at the ceiling), or everything with 'all'. Records every call. */
export function fakeMinorsSeenGate(allowed: readonly string[] | 'all' = 'all') {
  const allowedAmong = jest.fn(async (_viewer: unknown, ids: string[]) =>
    new Set(allowed === 'all' ? ids : ids.filter((id) => allowed.includes(id))),
  );
  return { gate: { allowedAmong } as unknown as MinorsSeenGate, allowedAmong };
}

/** The fresh read of the viewer (isMinor, createdAt) that the list filter makes. */
export function viewerReadRow(over: { isMinor?: boolean; createdAt?: Date } = {}) {
  return { isMinor: false, createdAt: new Date('2025-01-01T00:00:00Z'), ...over };
}
