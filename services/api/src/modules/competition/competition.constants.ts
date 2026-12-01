// R115 (B-100 / B-052): the Competition umbrella's fixed values. Founder decisions of 2026-11-30;
// see docs/r115-report.md for which of these are ASSUMED. No money, no prize, and no per-competition
// placement points (they are fixed at 500 / 300 / 150, Decision Log #385, and written by R117).

export const COMPETITION_TYPES = ['prediction', 'commentary'] as const;
export type CompetitionType = (typeof COMPETITION_TYPES)[number];

export const COMPETITION_MECHANISMS = ['accuracy', 'community_vote', 'custom'] as const;
export type CompetitionMechanism = (typeof COMPETITION_MECHANISMS)[number];

export const COMPETITION_STATUSES = ['draft', 'open', 'closed', 'scored', 'judged', 'published', 'cancelled'] as const;
export type CompetitionStatus = (typeof COMPETITION_STATUSES)[number];

export const COMPETITION_NAME_MAX_LENGTH = 80;
export const COMPETITION_BRIEF_MAX_LENGTH = 2000;
export const COMPETITION_CUSTOM_TEXT_MAX_LENGTH = 2000;
export const COMPETITION_MIN_ENTRIES_PER_USER = 1;
export const COMPETITION_MAX_ENTRIES_PER_USER = 5;
export const COMPETITION_MIN_FIXTURES = 1;
export const COMPETITION_MAX_FIXTURES = 10;
// R117 (ASSUMED): a hand-entered score, and how many one request may set.
export const COMPETITION_CUSTOM_SCORE_MAX = 1_000_000;
export const COMPETITION_CUSTOM_SCORES_PER_REQUEST = 200;
// "3 days after closesAt", taken as 72 hours of real time.
export const COMPETITION_DEFAULT_VOTING_MS = 3 * 24 * 60 * 60 * 1000;
