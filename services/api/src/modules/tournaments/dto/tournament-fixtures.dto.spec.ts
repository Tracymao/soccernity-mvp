import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateStageDto } from '../../admin-tournaments/dto/tournament.dto';
import { GenerateFixturesDto, ProgressionDto, ScheduleMatchesDto, StandingOrderDto, StandingsQueryDto } from './tournament-fixtures.dto';

// TRN-4B. Shape and length only: what needs the database is the service's job (and is in its own specs).

const errors = async (cls: new () => object, plain: object) => (await validate(plainToInstance(cls, plain))).map((e) => e.property).sort();

describe('the fixtures DTOs', () => {
  const schedule = { stageId: 's1', startsAt: '2027-03-14T10:00', intervalMinutes: 60 };

  it('schedule: a local time without an offset, a whole interval', async () => {
    expect(await errors(ScheduleMatchesDto, schedule)).toEqual([]);
    expect(await errors(ScheduleMatchesDto, { ...schedule, startsAt: '2027-03-14T10:00:00' })).toEqual([]);
    expect(await errors(ScheduleMatchesDto, { ...schedule, startsAt: '2027-03-14T10:00:00Z' })).toEqual(['startsAt']);
    expect(await errors(ScheduleMatchesDto, { ...schedule, startsAt: '14 March' })).toEqual(['startsAt']);
    expect(await errors(ScheduleMatchesDto, { ...schedule, intervalMinutes: 0 })).toEqual(['intervalMinutes']);
    expect(await errors(ScheduleMatchesDto, { ...schedule, intervalMinutes: 1.5 })).toEqual(['intervalMinutes']);
    expect(await errors(ScheduleMatchesDto, { ...schedule, venues: ['A', 'B'], slotsPerVenue: 2 })).toEqual([]);
    expect(await errors(ScheduleMatchesDto, { ...schedule, slotsPerVenue: 0 })).toEqual(['slotsPerVenue']);
  });

  it('generate: a seed is short plain text, pairings are ids', async () => {
    expect(await errors(GenerateFixturesDto, {})).toEqual([]);
    expect(await errors(GenerateFixturesDto, { preview: true, seed: 'lots-7', replace: false })).toEqual([]);
    expect(await errors(GenerateFixturesDto, { seed: 'x'.repeat(200) })).toEqual(['seed']);
    expect(await errors(GenerateFixturesDto, { preview: 'yes' })).toEqual(['preview']);
    expect(await errors(GenerateFixturesDto, { pairings: [{ homeEntryId: 'a', awayEntryId: 'b' }] })).toEqual([]);
    expect(await errors(GenerateFixturesDto, { pairings: [{ homeEntryId: 'a' }] })).toEqual(['pairings']);
  });

  it('progression needs an explicit preview true or false (never a default that applies)', async () => {
    expect(await errors(ProgressionDto, {})).toEqual(['preview']);
    expect(await errors(ProgressionDto, { preview: false })).toEqual([]);
  });

  it('a manual order names at least two entries', async () => {
    expect(await errors(StandingOrderDto, { entryIds: ['a'] })).toEqual(['entryIds']);
    expect(await errors(StandingOrderDto, { entryIds: ['a', 'b'], group: 'Group A' })).toEqual([]);
  });

  it('standings paging', async () => {
    expect(await errors(StandingsQueryDto, { limit: '25', areaId: 'a' })).toEqual([]);
    expect(await errors(StandingsQueryDto, { limit: '0' })).toEqual(['limit']);
  });
});

describe('the stage settings DTO', () => {
  it('takes null to clear and refuses values outside the bounds, an unknown seeding mode or legs', async () => {
    expect(await errors(UpdateStageDto, { pointsWin: null, tieBreakers: null, legs: null, seedingMode: null })).toEqual([]);
    expect(await errors(UpdateStageDto, { pointsWin: 2, pointsDraw: 1, pointsLoss: 0, legs: 2, groupCount: 3, seedingMode: 'manual' })).toEqual([]);
    expect(await errors(UpdateStageDto, { pointsWin: 500 })).toEqual(['pointsWin']);
    expect(await errors(UpdateStageDto, { legs: 3 })).toEqual(['legs']);
    expect(await errors(UpdateStageDto, { seedingMode: 'by_height' })).toEqual(['seedingMode']);
    expect(await errors(UpdateStageDto, { groupSize: 1.5 })).toEqual(['groupSize']);
    expect(await errors(UpdateStageDto, { tieBreakers: 'wins' })).toEqual(['tieBreakers']);
  });
});
