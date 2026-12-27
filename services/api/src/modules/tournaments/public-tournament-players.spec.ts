import { PublicTournamentsService } from './public-tournaments.service';
import { playerWorld } from './test-support/player-world';

// Player names are for signed-in visitors only: every read below is made by one.
const VIEWER = 'a-signed-in-visitor';

// TRN-3A, stage 7: the public squad. Empty unless the tournament is open, running or finished AND the superadmin's
// showPlayerNames switch is on AND the entry is approved; only cleared players, each { publicName }; every rule is
// evaluated again on every read.

function setup() {
  const w = playerWorld();
  const service = new PublicTournamentsService(w.prisma, w.clearance);
  /** A cleared player on the youth tournament. */
  const clear = (userId: string, entryId = w.e17, tournamentId = 't17', extra: Record<string, unknown> = {}) => {
    const guardianEmail = w.world.users.find((u) => u.id === userId)!.guardian?.email;
    const minor = w.world.users.find((u) => u.id === userId)!.isMinor;
    return w.world.addPlayer(tournamentId, entryId, userId, {
      ageProofStatus: 'approved',
      consentBy: minor ? 'guardian' : 'self',
      consentStatus: 'given',
      consentGuardianKey: minor ? require('./tournament-player-clearance.service').guardianAddressKey(guardianEmail) : null,
      emergencyName: 'Pat',
      emergencyPhone: '+44 7000 000001',
      ...extra,
    });
  };
  const switchOn = (id = 't17') => (w.world.tournaments.find((t) => t.id === id)!.showPlayerNames = true);
  return { ...w, service, clear, switchOn };
}

describe('PublicTournamentsService.teamPlayers', () => {
  it('lists only the cleared players of an approved team, by public name, once the switch is on', async () => {
    const s = setup();
    s.switchOn();
    s.clear('kid');
    s.clear('edge');
    s.world.addPlayer('t17', s.e17, 'over'); // registered but nothing done: not cleared
    const result = await s.service.teamPlayers('t17', 'team-1', VIEWER);
    expect(result).toEqual({ players: [{ publicName: 'edge_one' }, { publicName: 'kid_one' }] });
    const text = JSON.stringify(result);
    expect(text).not.toMatch(/Real Kid Name|example|2012|2009|emergency|Pat|guardian|"id"|userId|isMinor|dateOfBirth/i);
  });

  it('is empty for a visitor who is not signed in, even with the switch on and a cleared player; the switch stays off by default', async () => {
    const s = setup();
    s.clear('kid');
    // The switch is off by default and is not turned on by anything here but the one line below.
    expect(s.world.tournaments.find((t) => t.id === 't17')!.showPlayerNames).toBeFalsy();
    s.switchOn();
    expect(await s.service.teamPlayers('t17', 'team-1')).toEqual({ players: [] });
    expect(await s.service.teamPlayers('t17', 'team-1', undefined)).toEqual({ players: [] });
    // The same read, signed in, shows the name: so it is the sign-in that was missing, nothing else.
    expect((await s.service.teamPlayers('t17', 'team-1', VIEWER)).players).toHaveLength(1);
  });

  it('is empty while the switch is off (the default), whatever else is true', async () => {
    const s = setup();
    s.clear('kid');
    expect(await s.service.teamPlayers('t17', 'team-1', VIEWER)).toEqual({ players: [] });
  });

  it.each([
    ['draft', true],
    ['cancelled', true],
    ['open', false],
    ['running', false],
    ['finished', false],
  ])('a %s tournament: empty=%s', async (status, empty) => {
    const s = setup();
    s.switchOn();
    s.clear('kid');
    s.world.tournaments.find((t) => t.id === 't17')!.status = status;
    const { players } = await s.service.teamPlayers('t17', 'team-1', VIEWER);
    expect(players.length === 0).toBe(empty);
    // A cancelled tournament clears everyone anyway; a draft is hidden from the public entirely.
  });

  it.each(['submitted', 'rejected', 'withdrawn'])('is empty when the entry is %s', async (status) => {
    const s = setup();
    s.switchOn();
    s.clear('kid');
    s.world.entries.find((e) => e.id === s.e17)!.status = status;
    expect(await s.service.teamPlayers('t17', 'team-1', VIEWER)).toEqual({ players: [] });
  });

  it('is empty for a team whose organiser is not active, and for an unknown tournament or team', async () => {
    const s = setup();
    s.switchOn();
    s.clear('kid');
    expect(await s.service.teamPlayers('nope', 'team-1', VIEWER)).toEqual({ players: [] });
    expect(await s.service.teamPlayers('t17', 'nope', VIEWER)).toEqual({ players: [] });
    s.world.users.find((u) => u.id === 'org')!.accountStatus = 'suspended';
    expect(await s.service.teamPlayers('t17', 'team-1', VIEWER)).toEqual({ players: [] });
  });

  it('takes a player off at once when the guardian withdraws, with nothing to refresh', async () => {
    const s = setup();
    s.switchOn();
    const id = s.clear('kid');
    s.clear('edge');
    expect((await s.service.teamPlayers('t17', 'team-1', VIEWER)).players).toHaveLength(2);
    Object.assign(s.world.players.find((p) => p.id === id)!, { consentStatus: 'withdrawn' });
    expect(await s.service.teamPlayers('t17', 'team-1', VIEWER)).toEqual({ players: [{ publicName: 'edge_one' }] });
  });

  it('takes a player off when they are removed, their guardian is replaced, their account is suspended or they leave the roster', async () => {
    const mutations: Array<(s: ReturnType<typeof setup>, id: string) => void> = [
      (s, id) => { s.world.players.find((p) => p.id === id)!.removedAt = new Date(); },
      (s) => { s.world.users.find((u) => u.id === 'kid')!.guardian = { email: 'replacement@example.test', consentStatus: 'confirmed' }; },
      (s) => { s.world.users.find((u) => u.id === 'kid')!.accountStatus = 'suspended'; },
      (s) => { s.world.memberships = s.world.memberships.filter((m) => m.userId !== 'kid'); },
      (s) => { s.world.tournaments.find((t) => t.id === 't17')!.startDate = new Date('2030-06-10T00:00:00Z'); }, // aged out
      (s, id) => { s.world.players.find((p) => p.id === id)!.ageProofStatus = 'rejected'; },
    ];
    for (const mutate of mutations) {
      const s = setup();
      s.switchOn();
      const id = s.clear('kid');
      mutate(s, id);
      expect(await s.service.teamPlayers('t17', 'team-1', VIEWER)).toEqual({ players: [] });
    }
  });

  it('works on a tournament of a different shape (maximum age 30, an adult player)', async () => {
    const s = setup();
    s.switchOn('t30');
    s.clear('ad', s.e30, 't30');
    s.clear('thirty', s.e30, 't30');
    expect(await s.service.teamPlayers('t30', 'team-1', VIEWER)).toEqual({ players: [{ publicName: 'adult_one' }, { publicName: 'thirty_one' }] });
  });

  it('leaves out a person who has no username rather than show a placeholder', async () => {
    const s = setup();
    s.switchOn();
    s.clear('kid');
    s.world.users.find((u) => u.id === 'kid')!.username = null;
    expect(await s.service.teamPlayers('t17', 'team-1', VIEWER)).toEqual({ players: [] });
  });

  it('areaTeams tells the page whether names are shown', async () => {
    const s = setup();
    const area = s.a17;
    expect((await s.service.areaTeams('t17', area)).teams[0]).toMatchObject({ teamId: 'team-1', playersShown: false });
    s.switchOn();
    expect((await s.service.areaTeams('t17', area)).teams[0]).toMatchObject({ playersShown: true });
  });
});
