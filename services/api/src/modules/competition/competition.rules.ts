import { BadRequestException } from '@nestjs/common';
import {
  COMPETITION_DEFAULT_VOTING_MS,
  COMPETITION_MAX_ENTRIES_PER_USER,
  COMPETITION_MIN_ENTRIES_PER_USER,
  CompetitionMechanism,
  CompetitionType,
} from './competition.constants';

// The pure half of the Competition rules: no database, no clock.

export function defaultMechanism(type: CompetitionType): CompetitionMechanism {
  return type === 'prediction' ? 'accuracy' : 'community_vote';
}

/** 'accuracy' only on Prediction, 'community_vote' only on Commentary, 'custom' on either. */
export function mechanismAllowed(type: CompetitionType, mechanism: CompetitionMechanism): boolean {
  return mechanism === 'custom' || mechanism === defaultMechanism(type);
}

/** Only a community-voted competition has a voting window. */
export function hasVoting(mechanism: string): boolean {
  return mechanism === 'community_vote';
}

export function defaultVotingClosesAt(closesAt: Date): Date {
  return new Date(closesAt.getTime() + COMPETITION_DEFAULT_VOTING_MS);
}

export interface CompetitionDefinition {
  type: CompetitionType;
  mechanism: CompetitionMechanism;
  customScoringText: string | null;
  opensAt: Date;
  closesAt: Date;
  votingClosesAt: Date | null;
  maxEntriesPerUser: number;
}

export function badRequest(code: string, message: string): BadRequestException {
  return new BadRequestException({ statusCode: 400, error: 'Bad Request', code, message });
}

/** Throws a 400 with a `code` for the first rule the definition breaks. */
export function assertValidDefinition(d: CompetitionDefinition): void {
  if (!mechanismAllowed(d.type, d.mechanism)) {
    throw badRequest('competition_mechanism_not_allowed', `The ${d.mechanism} mechanism is not available for a ${d.type} competition`);
  }
  if (d.mechanism === 'custom' && !d.customScoringText?.trim()) {
    throw badRequest('competition_custom_text_required', 'A custom mechanism needs customScoringText');
  }
  if (d.mechanism !== 'custom' && d.customScoringText !== null) {
    throw badRequest('competition_custom_text_not_allowed', 'customScoringText is only for the custom mechanism');
  }
  if (d.closesAt.getTime() <= d.opensAt.getTime()) {
    throw badRequest('competition_closes_before_opens', 'closesAt must be after opensAt');
  }
  if (hasVoting(d.mechanism)) {
    if (!d.votingClosesAt || d.votingClosesAt.getTime() <= d.closesAt.getTime()) {
      throw badRequest('competition_voting_closes_too_early', 'votingClosesAt must be after closesAt');
    }
  } else if (d.votingClosesAt !== null) {
    throw badRequest('competition_voting_not_applicable', 'votingClosesAt is only for a community-voted competition');
  }
  if (
    !Number.isInteger(d.maxEntriesPerUser) ||
    d.maxEntriesPerUser < COMPETITION_MIN_ENTRIES_PER_USER ||
    d.maxEntriesPerUser > COMPETITION_MAX_ENTRIES_PER_USER
  ) {
    throw badRequest('competition_max_entries_out_of_range', 'maxEntriesPerUser must be between 1 and 5');
  }
}

/**
 * The sequence number for a user's next entry: the lowest free one in 1..max, or null when they are
 * at the limit. `used` is every sequence the user already holds in the competition, INCLUDING removed
 * entries (a removed entry keeps its slot, as the Contest's does). R116 calls this under a lock; the
 * unique (competitionId, userId, sequence) index is the backstop.
 */
export function nextEntrySequence(used: readonly number[], max: number): number | null {
  if (used.length >= max) return null;
  for (let n = 1; n <= max; n++) if (!used.includes(n)) return n;
  return null;
}
