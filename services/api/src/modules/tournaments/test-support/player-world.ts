import { TournamentPlayerClearanceService } from '../tournament-player-clearance.service';
import { FakeRequestRedis } from '../../guardian-consent-history/test-support/fake-request-redis';
import { TournamentWorld } from './in-memory-tournament-db';

// TRN-3A test support: one organiser, one team entered (and approved) in two differently shaped tournaments, and a few
// invented people. Every name and address is made up. Dates of birth are chosen against each tournament's start date
// (2027-06-10): with a maximum of 17 the cut-off is 2009-06-11, with a maximum of 30 it is 1996-06-11.

export const START = new Date('2027-06-10T00:00:00Z');

export function playerWorld() {
  const world = new TournamentWorld();
  world.addAdmin();
  const prisma = world.prisma();
  const clearance = new TournamentPlayerClearanceService(prisma, world.dobEncryption() as never);

  world.addPerson('org', { dob: '1985-03-03', username: 'organiser', email: 'org@private.example' });
  world.addTeam('team-1', 'org', { name: 'Invented FC' });
  world.addTeam('team-2', 'org', { name: 'Other FC' });

  const [a17] = world.seed('t17', 'open', ['Zone 1'], 1, { name: 'Youth Cup', maxAgeYears: 17, startDate: START });
  const [a30] = world.seed('t30', 'open', ['Ward 1', 'Ward 2'], 2, { name: 'Open Cup', maxAgeYears: 30, startDate: START });
  const e17 = world.addEntry('t17', 'team-1', a17, 'approved');
  const e30 = world.addEntry('t30', 'team-1', a30, 'approved');

  // A minor, a 17-year-old on the start date, an adult inside a maximum of 30, and an adult outside it.
  world.addPerson('kid', { dob: '2012-05-05', minor: true, username: 'kid_one', displayName: 'Real Kid Name', guardianEmail: 'Parent@Example.test' });
  world.addPerson('edge', { dob: '2009-06-11', minor: true, username: 'edge_one', guardianEmail: 'edge-parent@example.test' });
  world.addPerson('over', { dob: '2009-06-10', minor: true, username: 'over_one', guardianEmail: 'over-parent@example.test' });
  world.addPerson('ad', { dob: '1998-01-01', username: 'adult_one' });
  world.addPerson('senior', { dob: '1985-01-01', username: 'senior_one' });
  world.addPerson('thirty', { dob: '1996-06-11', username: 'thirty_one' });
  for (const id of ['kid', 'edge', 'over', 'ad', 'senior', 'thirty']) world.addMember(id, 'team-1');

  const email = {
    sendTournamentGuardianConsentEmail: jest.fn().mockResolvedValue(undefined),
    sendTournamentConsentGivenEmail: jest.fn().mockResolvedValue(undefined),
    sendTournamentWithdrawLinkEmail: jest.fn().mockResolvedValue(true),
    sendTournamentConsentWithdrawnEmail: jest.fn().mockResolvedValue(undefined),
  };
  const storage = {
    upload: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
  };
  // The guardian request budget (the real service) on a stand-in for Redis.
  const redis = new FakeRequestRedis();
  const budget = redis.budget();
  return { world, prisma, clearance, email, storage, a17, a30, e17, e30, redis, budget };
}

export const CONTACT = { emergencyName: 'Pat Parent', emergencyRelationship: 'Parent', emergencyPhone: '+44 7000 000001' };

/** The text of the token in the (only) guardian email sent so far. */
export function lastConsentToken(email: { sendTournamentGuardianConsentEmail: jest.Mock }): string {
  const calls = email.sendTournamentGuardianConsentEmail.mock.calls;
  return calls[calls.length - 1][1] as string;
}
