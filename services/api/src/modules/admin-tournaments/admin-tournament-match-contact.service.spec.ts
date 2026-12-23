import { AdminTournamentMatchContactService } from './admin-tournament-match-contact.service';

// The emergency-contact reveal logs every attempt: a successful one before the contact is shown, a refused one with why it was
// refused (founder-decided 2026-12-23). No row ever holds the contact or a name.

const REASON = 'a player is hurt';
const CONTACT = { emergencyName: 'Pat Parent', emergencyRelationship: 'Parent', emergencyPhone: '+44 7000 000001' };

function build(over: { tournament?: { status: string } | null; match?: { id: string; status: string } | null; onSheet?: boolean; clearance?: string } = {}) {
  const rows: any[] = [];
  const create = jest.fn(async ({ data }: { data: any }) => {
    rows.push(data);
    return data;
  });
  const tournament = 'tournament' in over ? over.tournament : { status: 'running' };
  const match = 'match' in over ? over.match : { id: 'm-1', status: 'scheduled' };
  const prisma = {
    tournament: { findUnique: jest.fn(async () => tournament) },
    tournamentMatch: { findFirst: jest.fn(async () => match) },
    tournamentMatchPlayer: { findUnique: jest.fn(async () => (over.onSheet === false ? null : { id: 'mp-1' })) },
    tournamentPlayer: { findUnique: jest.fn(async () => ({ ...CONTACT, user: { username: 'kickabout', deletedAt: null, status: 'active' } })) },
    adminActionLog: { create },
  };
  const service = new AdminTournamentMatchContactService(prisma as never, { clearanceOf: () => over.clearance ?? 'cleared' } as never);
  const reveal = (playerId = 'p-1', matchId = 'm-1') => service.reveal('coord-1', 't-1', matchId, playerId, REASON);
  return { rows, create, prisma, reveal };
}

const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return { status: e.getStatus?.(), code: e.getResponse?.().code };
  }
  throw new Error('expected a refusal');
};

describe('a refused emergency-contact reveal is logged', () => {
  it.each([
    ['a tournament that does not exist', { tournament: null }, 404, 'tournament_not_found', 'tournament_not_found'],
    ['a finished tournament', { tournament: { status: 'finished' } }, 404, 'tournament_match_contact_not_held', 'tournament_match_contact_not_held'],
    ['an unknown match of a finished tournament', { tournament: { status: 'finished' }, match: null }, 404, 'tournament_match_not_found', 'tournament_match_not_found'],
    ['a tournament not taking match changes', { tournament: { status: 'cancelled' } }, 409, 'tournament_matches_closed', 'tournament_matches_closed'],
    ['an unknown match', { match: null }, 404, 'tournament_match_not_found', 'tournament_match_not_found'],
    ['a cancelled match', { match: { id: 'm-1', status: 'cancelled' } }, 404, 'tournament_match_not_found', 'tournament_match_not_found'],
    ['a player not on the team sheet', { onSheet: false }, 404, 'tournament_match_player_not_found', 'tournament_match_player_not_found'],
    ['a player on the sheet who is not cleared', { clearance: 'withdrawn' }, 404, 'tournament_match_player_not_found', 'tournament_match_player_not_cleared'],
  ])('%s: one row with who, which match and player, the reason and the code', async (_name, over, status, answered, logged) => {
    const t = build(over as never);
    expect(await refusal(t.reveal())).toEqual({ status, code: answered });
    expect(t.rows).toEqual([
      { adminId: 'coord-1', action: 'tournament.match_contact_refused', targetType: 'tournament_match', targetId: 'm-1', notes: `player=p-1 refused=${logged} reason=${REASON}` },
    ]);
    expect(JSON.stringify(t.rows)).not.toMatch(/Pat Parent|Parent|7000|kickabout/);
  });

  it('keeps only id characters, and at most 64 of them, from the ids in the address', async () => {
    const t = build({ onSheet: false });
    await refusal(t.reveal(`p 1 refused=x ${'a'.repeat(200)}`, `m<1>${'b'.repeat(200)}`));
    expect(t.rows[0].targetId).toBe(`m1${'b'.repeat(62)}`);
    expect(t.rows[0].notes).toBe(`player=p1refusedx${'a'.repeat(54)} refused=tournament_match_player_not_found reason=${REASON}`);
  });

  it('shows nothing when the refused row cannot be written', async () => {
    const t = build({ onSheet: false });
    t.create.mockRejectedValueOnce(new Error('log down'));
    await expect(t.reveal()).rejects.toThrow('log down');
    expect(t.prisma.tournamentPlayer.findUnique).not.toHaveBeenCalled();
  });
});

describe('a successful reveal is unchanged', () => {
  it('writes the one "shown" row, then returns the contact', async () => {
    const t = build();
    await expect(t.reveal()).resolves.toEqual({ player: 'kickabout', emergencyContact: { name: 'Pat Parent', relationship: 'Parent', phone: '+44 7000 000001' } });
    expect(t.rows.map((r) => r.action)).toEqual(['tournament.match_contact_revealed']);
    expect(t.rows[0].notes).toBe(`player=p-1 reason=${REASON}`);
  });

  it('a failed "shown" row is not turned into a refused one', async () => {
    const t = build();
    t.create.mockRejectedValueOnce(new Error('log down'));
    await expect(t.reveal()).rejects.toThrow('log down');
    expect(t.create).toHaveBeenCalledTimes(1);
  });
});
