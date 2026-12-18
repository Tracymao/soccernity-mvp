import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { FinishTournamentDto, UpdateTournamentDto } from '../../admin-tournaments/dto/tournament.dto';
import { CreateMatchDto, UpdateMatchDto } from './tournament-match.dto';

// A true/false setting that is sent as an explicit null is a 400 (a refusal the client can read), never a 500 from the
// database. Leaving it out is still fine.

const errors = async (cls: new () => object, plain: object) => (await validate(plainToInstance(cls, plain))).map((e) => e.property).sort();

describe('true/false settings refuse null', () => {
  const create = { stageId: 's1', areaId: 'a1' };

  it('mustHaveWinner on a new match: left out is fine, true and false are fine, null and text are refused', async () => {
    expect(await errors(CreateMatchDto, create)).toEqual([]);
    expect(await errors(CreateMatchDto, { ...create, mustHaveWinner: true })).toEqual([]);
    expect(await errors(CreateMatchDto, { ...create, mustHaveWinner: false })).toEqual([]);
    expect(await errors(CreateMatchDto, { ...create, mustHaveWinner: null })).toEqual(['mustHaveWinner']);
    expect(await errors(CreateMatchDto, { ...create, mustHaveWinner: 'yes' })).toEqual(['mustHaveWinner']);
  });

  it('mustHaveWinner on a match change: the same', async () => {
    expect(await errors(UpdateMatchDto, {})).toEqual([]);
    expect(await errors(UpdateMatchDto, { mustHaveWinner: true })).toEqual([]);
    expect(await errors(UpdateMatchDto, { mustHaveWinner: null })).toEqual(['mustHaveWinner']);
  });

  it('the tournament setting excludeWithdrawnFromTables and the finish acknowledgement refuse null too', async () => {
    expect(await errors(UpdateTournamentDto, { excludeWithdrawnFromTables: false })).toEqual([]);
    expect(await errors(UpdateTournamentDto, { excludeWithdrawnFromTables: null })).toEqual(['excludeWithdrawnFromTables']);
    expect(await errors(FinishTournamentDto, {})).toEqual([]);
    expect(await errors(FinishTournamentDto, { acknowledgeOpenMatches: null })).toEqual(['acknowledgeOpenMatches']);
  });
});
