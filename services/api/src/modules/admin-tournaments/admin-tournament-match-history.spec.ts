import { TournamentWorld } from '../tournaments/test-support/in-memory-tournament-db';
import { buildLeague, matchesOf } from '../tournaments/test-support/fixtures-world';
import { TournamentStandingsService } from '../tournaments/tournament-standings.service';
import { AdminTournamentFixturesService } from './admin-tournament-fixtures.service';
import { AdminTournamentMatchesService } from './admin-tournament-matches.service';

// W3-G. The match history match staff open (GET /admin/tournaments/:id/matches/:matchId, `history`) carries the admin action log rows
// of the match, but never the emergency-contact reveal rows, shown or refused: their notes hold the free-text reason, which can name a health
// problem. The rows stay in the action log. `detail()` takes no role, so what it returns is the same for a coordinator, an admin
// and a superadmin; that is what these specs rely on.

const REASON = 'asthma attack, collapsed on the pitch';

async function setup() {
  const world = new TournamentWorld();
  world.addAdmin('admin-1');
  const prisma = world.prisma();
  const fixtures = new AdminTournamentFixturesService(prisma, new TournamentStandingsService(prisma));
  const l = buildLeague(world, { areas: [['North', 4]], stage: { format: 'round_robin' } });
  await fixtures.generate('admin-1', l.tournamentId, l.stageId, { areaId: l.areaIds[0] });
  const [match, other] = matchesOf(world, l.stageId, l.areaIds[0]) as any[];
  world.logs.length = 0; // the rows of setting the world up are not under test
  const service = new AdminTournamentMatchesService(prisma, { clearanceOf: () => 'cleared' } as never, { read: async () => [] } as never, world.clock as never);
  const log = (action: string, targetId: string, notes: string) =>
    prisma.adminActionLog.create({ data: { adminId: 'admin-1', action, targetType: 'tournament_match', targetId, notes } });
  return { world, l, match, other, service, log };
}

describe('the match history for match staff', () => {
  it('leaves out the emergency-contact reveal rows, so the reason is never in the answer', async () => {
    const { world, l, match, service, log } = await setup();
    await log('tournament.match_updated', match.id, 'rescheduled');
    await log('tournament.match_contact_revealed', match.id, `player=p1 reason=${REASON}`);
    await log('tournament.match_result_entered', match.id, 'result=2-1');
    const out = await service.detail(l.tournamentId, match.id);
    expect(out.history.map((h: any) => h.action)).toEqual(['tournament.match_updated', 'tournament.match_result_entered']);
    expect(JSON.stringify(out)).not.toMatch(/asthma|reason=|match_contact_revealed|player=p1/);
    // The row is still in the action log.
    expect(world.logs.filter((r: any) => r.action === 'tournament.match_contact_revealed')).toHaveLength(1);
  });

  it('leaves out the refused reveal rows too', async () => {
    const { world, l, match, service, log } = await setup();
    await log('tournament.match_updated', match.id, 'rescheduled');
    await log('tournament.match_contact_refused', match.id, `player=p1 refused=tournament_match_player_not_found reason=${REASON}`);
    const out = await service.detail(l.tournamentId, match.id);
    expect(out.history.map((h: any) => h.action)).toEqual(['tournament.match_updated']);
    expect(JSON.stringify(out)).not.toMatch(/asthma|reason=|match_contact_refused|player=p1/);
    expect(world.logs.filter((r: any) => r.action === 'tournament.match_contact_refused')).toHaveLength(1);
  });

  it('shows the history as before when there is no reveal row, and for a match with only reveal rows shows none', async () => {
    const { match, other, l, service, log } = await setup();
    await log('tournament.match_updated', match.id, 'rescheduled');
    await log('tournament.match_contact_revealed', other.id, `player=p2 reason=${REASON}`);
    expect((await service.detail(l.tournamentId, match.id)).history).toHaveLength(1);
    expect((await service.detail(l.tournamentId, other.id)).history).toEqual([]);
  });
});
