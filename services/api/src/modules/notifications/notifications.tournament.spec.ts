import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from './notifications.service';
import { AGE_PROOF_REASON_SENTENCES } from '../tournaments/tournament-player.constants';

// TRN-3A: how the four tournament notices read. In-app only; a plain pointer row resolved at read time to the tournament,
// the team and the player's PUBLIC name, with the reason sentence for a rejection. Never a date of birth, an age, a contact
// detail or the staff note.

const CALLER = 'caller-1';
const PLAYER = { id: 'player-1', tournament: { name: 'Youth Cup' }, entry: { team: { name: 'Invented FC' } }, user: { username: 'kid_one', displayName: 'Real Kid Name' } };

function service(players: unknown[], rows: unknown[]) {
  const prisma = {
    notification: { findMany: jest.fn().mockResolvedValue(rows), count: jest.fn().mockResolvedValue(0) },
    block: { findMany: jest.fn().mockResolvedValue([]) },
    tournamentPlayer: { findMany: jest.fn().mockResolvedValue(players) },
    $queryRaw: jest.fn().mockResolvedValue([]),
  } as unknown as PrismaService;
  return { prisma, service: new NotificationsService(prisma) };
}
const row = (type: string, payloadRefId: string | null, id = 'n1') => ({ id, userId: CALLER, type, payloadRefId, read: false, createdAt: new Date('2026-12-05T10:00:00Z') });

describe('tournament notices', () => {
  it.each(['tournament_player_added', 'tournament_age_proof_approved', 'tournament_consent_withdrawn'])('%s names the tournament, the team and the public name', async (type) => {
    const { service: s } = service([PLAYER], [row(type, 'player-1')]);
    const page = await s.listNotifications(CALLER, {});
    expect(page.items[0].data).toEqual({ tournamentPlayer: { tournamentName: 'Youth Cup', teamName: 'Invented FC', publicName: 'kid_one' } });
    expect(JSON.stringify(page)).not.toMatch(/Real Kid Name|dateOfBirth|"age"/);
  });

  it('a rejected proof carries the fixed sentence for the reason code, never a staff note', async () => {
    const { service: s } = service([PLAYER], [row('tournament_age_proof_rejected', 'player-1:dob_mismatch')]);
    const page = await s.listNotifications(CALLER, {});
    expect(page.items[0].data).toEqual({
      tournamentPlayer: {
        tournamentName: 'Youth Cup',
        teamName: 'Invented FC',
        publicName: 'kid_one',
        reason: { code: 'dob_mismatch', sentence: AGE_PROOF_REASON_SENTENCES.dob_mismatch },
      },
    });
  });

  it('a rejected proof with a reason code we do not know resolves to nothing rather than guess', async () => {
    const { service: s } = service([PLAYER], [row('tournament_age_proof_rejected', 'player-1:something-else'), row('tournament_age_proof_rejected', 'player-1', 'n2')]);
    const page = await s.listNotifications(CALLER, {});
    expect(page.items.map((i) => i.data)).toEqual([null, null]);
  });

  it('resolves a whole page with ONE query, and none at all when the page has no tournament notice', async () => {
    const withNotices = service([PLAYER], [row('tournament_player_added', 'player-1'), row('tournament_consent_withdrawn', 'player-1', 'n2')]);
    await withNotices.service.listNotifications(CALLER, {});
    expect(withNotices.prisma.tournamentPlayer.findMany).toHaveBeenCalledTimes(1);
    expect((withNotices.prisma.tournamentPlayer.findMany as jest.Mock).mock.calls[0][0].where).toEqual({ id: { in: ['player-1'] } });
    const without = service([], []);
    await without.service.listNotifications(CALLER, {});
    expect(without.prisma.tournamentPlayer.findMany).not.toHaveBeenCalled();
  });

  it('a registration that is gone resolves to null data', async () => {
    const { service: s } = service([], [row('tournament_player_added', 'player-1')]);
    expect((await s.listNotifications(CALLER, {})).items[0].data).toBeNull();
  });
});
