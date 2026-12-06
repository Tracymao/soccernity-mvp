import { AdminTournamentPlayersService } from './admin-tournament-players.service';
import { playerWorld } from '../tournaments/test-support/player-world';

// TRN-3A, stage 7 (staff side): the players of a team and the superadmin's switch.

function setup() {
  const w = playerWorld();
  const service = new AdminTournamentPlayersService(w.prisma, w.clearance);
  return { ...w, service };
}
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return e.getStatus();
  }
  throw new Error('expected a refusal');
};

describe('AdminTournamentPlayersService.listEntryPlayers', () => {
  it('shows public name, username and clearance with counts, and nothing about a person’s age or contact', async () => {
    const s = setup();
    s.world.addPlayer('t17', s.e17, 'kid', { ageProofStatus: 'approved', consentBy: 'guardian', consentStatus: 'given', emergencyName: 'Pat', emergencyPhone: '+44 7000 000001', guardianPhone: '+44 7000 111111' });
    s.world.addPlayer('t17', s.e17, 'edge');
    s.world.addPlayer('t17', s.e17, 'over', { removedAt: new Date() });
    const result = await s.service.listEntryPlayers('t17', s.e17);
    expect(result.players.map((p) => [p.username, p.clearance])).toEqual([
      ['kid_one', 'awaiting_guardian'],
      ['edge_one', 'awaiting_age_proof'],
    ]);
    expect(result.counts).toMatchObject({ total: 2, cleared: 0, byClearance: { awaiting_guardian: 1, awaiting_age_proof: 1, removed: 0 } });
    expect(JSON.stringify(result)).not.toMatch(/dateOfBirth|enc:|2012|"age"|Pat|7000|guardian@|example|Real Kid|emergency|isMinor/i);
  });

  // TRN-3D1, stage 1: the account's name (User.displayName, as the holder typed it) is for the age-proof DETAIL route only.
  it('never carries the account’s name: it is for the age-proof detail alone', async () => {
    const s = setup();
    s.world.users.find((u) => u.id === 'kid')!.displayName = 'Typed Account Name One';
    s.world.users.find((u) => u.id === 'edge')!.displayName = 'Typed Account Name Two';
    s.world.addPlayer('t17', s.e17, 'kid', { ageProofStatus: 'submitted', ageProofKey: 'tournament-age-proof/x/y.pdf' });
    s.world.addPlayer('t17', s.e17, 'edge');
    const result = await s.service.listEntryPlayers('t17', s.e17);
    expect(JSON.stringify(result)).not.toMatch(/Typed Account Name|displayName|accountName/);
    expect(result.players.every((p) => !('accountName' in p) && !('displayName' in p))).toBe(true);
  });

  it('counts a cleared player on a tournament of another shape', async () => {
    const s = setup();
    s.world.addPlayer('t30', s.e30, 'ad', { ageProofStatus: 'approved', consentBy: 'self', consentStatus: 'given', emergencyName: 'Sam', emergencyPhone: '+44 7000 000002' });
    expect((await s.service.listEntryPlayers('t30', s.e30)).counts).toMatchObject({ total: 1, cleared: 1 });
  });

  it('is a 404 for an entry of another tournament or an unknown one', async () => {
    const s = setup();
    expect(await refusal(s.service.listEntryPlayers('t30', s.e17))).toBe(404);
    expect(await refusal(s.service.listEntryPlayers('t17', 'nope'))).toBe(404);
  });
});

describe('AdminTournamentPlayersService.setPlayerNames', () => {
  it('is off by default, switches on and off, and logs each change with the admin who made it', async () => {
    const s = setup();
    expect(s.world.tournaments.find((t) => t.id === 't17')!.showPlayerNames).toBe(false);
    expect(await s.service.setPlayerNames('admin-1', 't17', true)).toEqual({ showPlayerNames: true });
    expect(s.world.tournaments.find((t) => t.id === 't17')!.showPlayerNames).toBe(true);
    await s.service.setPlayerNames('admin-1', 't17', false);
    expect(s.world.tournaments.find((t) => t.id === 't17')!.showPlayerNames).toBe(false);
    expect(s.world.logs.map((l) => [l.adminId, l.action, l.targetType, l.targetId, l.notes])).toEqual([
      ['admin-1', 'tournament.player_names_set', 'tournament', 't17', 'enabled=true'],
      ['admin-1', 'tournament.player_names_set', 'tournament', 't17', 'enabled=false'],
    ]);
  });

  it('is a 404 for an unknown tournament and writes nothing', async () => {
    const s = setup();
    expect(await refusal(s.service.setPlayerNames('admin-1', 'nope', true))).toBe(404);
    expect(s.world.logs).toEqual([]);
  });
});
