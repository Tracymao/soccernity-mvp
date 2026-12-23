import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { TeamSheetPlayerDto } from './dto/tournament-match.dto';
import { TournamentTeamSheetService } from './tournament-team-sheet.service';

// Shirt numbers run from 1 to 99 (founder-decided 2026-12-23, keeping Decision Log #798). Refused in the request validation
// and again in the service, which the manager's and the staff's team-sheet routes both save through.

const message = 'Shirt numbers must be different whole numbers from 1 to 99.';

describe('shirt numbers', () => {
  const replace = (...numbers: (number | null)[]) =>
    // The number check runs before anything is read, so no database is needed for a refusal.
    new TournamentTeamSheetService({} as never, { findCleared: async () => [] } as never).replace({
      tournamentId: 't-1',
      matchId: 'm-1',
      entryId: 'e-1',
      players: numbers.map((shirtNumber, i) => ({ tournamentPlayerId: `p-${i}`, shirtNumber })),
      mode: 'manager',
      now: new Date('2027-01-01T00:00:00Z'),
    });

  it.each([[[0]], [[-1]], [[100]], [[1.5]], [[7, 7]]])('the service refuses %j with the plain sentence', async (numbers) => {
    await expect(replace(...numbers)).rejects.toMatchObject({ response: { code: 'team_sheet_shirt_invalid', message } });
  });

  it.each([[[1]], [[99]], [[null]]])('the service lets %j past the number check', async (numbers) => {
    // It gets as far as the cleared-player check, which this stand-in fails.
    await expect(replace(...numbers)).rejects.toMatchObject({ response: { code: 'team_sheet_player_not_allowed' } });
  });

  it.each([
    [0, false],
    [1, true],
    [99, true],
    [100, false],
    [null, true],
  ])('the request validation: %j is accepted: %s', async (shirtNumber, ok) => {
    const errors = await validate(plainToInstance(TeamSheetPlayerDto, { tournamentPlayerId: 'p-1', shirtNumber }));
    expect(errors.length === 0).toBe(ok);
  });
});
