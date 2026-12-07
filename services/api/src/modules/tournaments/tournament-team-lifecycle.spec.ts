import { assertTeamNotInPlay, deleteTeamEntries, withdrawEntriesOnReclaim } from './tournament-team-lifecycle';
import { TEAM_IN_TOURNAMENT_MESSAGE } from './tournament.constants';
import { TournamentWorld } from './test-support/in-memory-tournament-db';

// TRN-2A: what a team's tournament entries do when the team is deleted or taken over. Two shapes: SMALL (3 areas) and
// LARGE (20 areas).

const SMALL = ['Zone 1', 'Zone 2', 'Zone 3'];
const LARGE = Array.from({ length: 20 }, (_, i) => `Ward ${i + 1}`);

function setup() {
  const world = new TournamentWorld();
  world.addUser('o1');
  world.addTeam('team', null);
  const prisma = world.prisma();
  return { world, tx: prisma };
}

describe('assertTeamNotInPlay', () => {
  it.each(['open', 'running'])('refuses with a plain message while the team has a submitted or approved entry in a %s tournament', async (status) => {
    for (const entryStatus of ['submitted', 'approved']) {
      const { world, tx } = setup();
      const [a] = world.seed('t', status, status === 'open' ? SMALL : LARGE, 1);
      world.addEntry('t', 'team', a, entryStatus);
      await expect(assertTeamNotInPlay(tx, 'team')).rejects.toMatchObject({ status: 409, message: TEAM_IN_TOURNAMENT_MESSAGE });
    }
  });

  it('does not refuse for history: withdrawn or rejected entries, or any entry in a draft, finished or cancelled tournament', async () => {
    const { world, tx } = setup();
    const [a] = world.seed('open', 'open', SMALL, 1);
    world.addEntry('open', 'team', a, 'withdrawn');
    world.addTeam('t2', null);
    world.addEntry('open', 't2', a, 'rejected');
    for (const s of ['draft', 'finished', 'cancelled']) {
      const [x] = world.seed(s, s, LARGE, 2);
      world.addTeam(`team-${s}`, null);
      world.addEntry(s, `team-${s}`, x, 'approved');
    }
    for (const id of ['team', 't2', 'team-draft', 'team-finished', 'team-cancelled']) await expect(assertTeamNotInPlay(tx, id)).resolves.toBeUndefined();
  });

  it('plain message: no place, no person', () => {
    expect(TEAM_IN_TOURNAMENT_MESSAGE).toMatch(/open or running/);
    expect(TEAM_IN_TOURNAMENT_MESSAGE).not.toMatch(/\d/);
  });
});

describe('deleteTeamEntries', () => {
  it('deletes all of the team’s entries and no one else’s', async () => {
    const { world, tx } = setup();
    const [a] = world.seed('open', 'open', SMALL, 1);
    const [b] = world.seed('fin', 'finished', LARGE, 2);
    world.addTeam('other', null);
    world.addEntry('open', 'team', a, 'withdrawn');
    world.addEntry('fin', 'team', b, 'approved');
    world.addEntry('open', 'other', a, 'approved');
    await deleteTeamEntries(tx, 'team');
    expect(world.entries.map((e) => e.teamId)).toEqual(['other']);
  });
});

describe('deleteTeamEntries and the players (TRN-3A)', () => {
  it('deletes the players registered on the team’s entries first, returns their private proof keys, and leaves other teams’ players alone', async () => {
    const { world, tx } = setup();
    const [a] = world.seed('fin', 'finished', SMALL, 1);
    world.addTeam('other', null);
    world.addPerson('p1', { dob: '2000-01-01', username: 'one' });
    world.addPerson('p2', { dob: '2000-01-01', username: 'two' });
    world.addPerson('p3', { dob: '2000-01-01', username: 'three' });
    const mine = world.addEntry('fin', 'team', a, 'approved');
    const theirs = world.addEntry('fin', 'other', a, 'approved');
    world.addPlayer('fin', mine, 'p1', { ageProofKey: 'tournament-age-proof/x/a.pdf' });
    world.addPlayer('fin', mine, 'p2'); // no file: nothing to remove from storage
    world.addPlayer('fin', theirs, 'p3', { ageProofKey: 'tournament-age-proof/y/b.pdf' });
    expect(await deleteTeamEntries(tx, 'team')).toEqual(['tournament-age-proof/x/a.pdf']);
    expect(world.players.map((p) => p.userId)).toEqual(['p3']);
    expect(world.entries.map((e) => e.teamId)).toEqual(['other']);
  });
});

describe('withdrawEntriesOnReclaim', () => {
  it('withdraws entries still in play in a draft or open tournament, and leaves a running, finished or cancelled one alone', async () => {
    const { world, tx } = setup();
    const cases: [string, string, string][] = [
      ['draft', 'submitted', 'withdrawn'],
      ['open', 'approved', 'withdrawn'],
      ['open', 'rejected', 'rejected'],
      ['running', 'approved', 'approved'],
      ['finished', 'approved', 'approved'],
      ['cancelled', 'withdrawn', 'withdrawn'],
    ];
    cases.forEach(([status, entry], i) => {
      const [a] = world.seed(`t${i}`, status, SMALL, 1);
      world.addEntry(`t${i}`, 'team', a, entry);
    });
    await withdrawEntriesOnReclaim(tx, 'team');
    expect(world.entries.map((e) => e.status)).toEqual(cases.map((c) => c[2]));
  });
});
