// TRN-3A tournament players, consent and clearance: allow-lists, limits and wording (string columns, the repo
// convention; no Postgres enum).
//
// Nothing here names a place, an age band or a number of players. How old a player may be is the tournament's own
// data (maxAgeYears, startDate); the only numbers below are limits on what is typed or uploaded and how long a link
// lives.

// ---- clearance ----
// The one value clearanceOf() returns. First match wins, in this order (tournament-player-clearance.ts).
export const CLEARANCE_VALUES = [
  'removed',
  'not_eligible',
  'consent_withdrawn',
  'awaiting_age_proof',
  'awaiting_guardian',
  'awaiting_player_consent',
  'cleared',
] as const;
export type Clearance = (typeof CLEARANCE_VALUES)[number];

// ---- age proof ----
export const AGE_PROOF_STATUSES = ['none', 'submitted', 'approved', 'rejected'] as const;
export type AgeProofStatus = (typeof AGE_PROOF_STATUSES)[number];

// What a reviewer may give as the reason for a rejection. The player reads a fixed plain sentence for the code,
// never the reviewer's note.
export const AGE_PROOF_REJECT_REASONS = ['unreadable', 'name_mismatch', 'dob_mismatch', 'not_a_document', 'other'] as const;
export type AgeProofRejectReason = (typeof AGE_PROOF_REJECT_REASONS)[number];

// The sentence the player reads for each code (their own screen and the in-app notice). Plain; it never says what the
// date of birth on the account is. These are player-facing strings.
export const AGE_PROOF_REASON_SENTENCES: Record<AgeProofRejectReason, string> = {
  unreadable: 'We could not read your document. Please send a clearer photo or scan.',
  name_mismatch: 'The name on your document does not match your account. Please send a document that does.',
  dob_mismatch:
    'The date of birth on your document does not match your account. If your account’s date of birth is wrong, please contact us through the Contact Us page.',
  // Founder decision 2026-12-06: ANY legal document that shows the person's name and date of birth is accepted. The code
  // never checks which kind; the reviewer decides, and this code is for a file that is not a document at all.
  not_a_document:
    'The file you sent is not a legal document that shows your name and date of birth. Please send one that does, such as a passport, a birth certificate, a school ID or any other legal document.',
  other: 'We could not accept your document. Please send it again, or contact us through the Contact Us page.',
};

export const AGE_PROOF_MAX_BYTES = 5 * 1024 * 1024;
// The multipart limits of the age-proof upload: exactly one file part and nothing else (no other file, no text field), at
// most AGE_PROOF_MAX_BYTES. The allowed types are not a multer filter (multer-no-filefilter.guard.spec.ts forbids one):
// the service decides the type from the file's own first bytes before anything is stored.
export const AGE_PROOF_UPLOAD_LIMITS = { fileSize: AGE_PROOF_MAX_BYTES, files: 1, fields: 0, parts: 1 } as const;
// Checked by the file's own first bytes, never by its name or the type the client declared (age-proof-file.util.ts).
export const AGE_PROOF_ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AgeProofContentType = (typeof AGE_PROOF_ALLOWED_TYPES)[number];
export const ADMIN_AGE_PROOFS_PAGE_SIZE = 30;

// ---- consent ----
export const CONSENT_BY_VALUES = ['guardian', 'self', 'none'] as const;
export type ConsentBy = (typeof CONSENT_BY_VALUES)[number];
export const CONSENT_STATUSES = ['none', 'pending', 'given', 'declined', 'withdrawn'] as const;
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];

// How long the guardian's emailed consent link works. A default (the same as the Talents guardian link), recorded in
// the Decision Log for the founder to veto; the roster link is 72 hours because it is answered in the moment.
export const GUARDIAN_CONSENT_TOKEN_MS = 14 * 24 * 60 * 60 * 1000;

// ---- limits ----
export const GUARDIAN_PHONE_MAX_LENGTH = 30;
export const EMERGENCY_NAME_MAX_LENGTH = 100;
export const EMERGENCY_RELATIONSHIP_MAX_LENGTH = 60;
export const EMERGENCY_PHONE_MAX_LENGTH = 30;
// A phone is checked for SHAPE only: digits, spaces and the usual separators, with an optional leading +. No country
// is assumed, so no country rule is applied.
export const PHONE_SHAPE = /^\+?[0-9][0-9 ()./-]{4,28}[0-9]$/;
export const AGE_PROOF_NOTE_MAX_LENGTH = 200;
// TRN-3D1: the staff-only reason a vetted admin gives when setting an age proof aside as suspected illegal imagery (1 to 500).
export const AGE_PROOF_SUSPECTED_REASON_MAX_LENGTH = 500;

// Public consent routes: per client IP per minute, the same as the roster guardian link.
export const TOURNAMENT_CONSENT_RATE_LIMIT = { limit: 20, windowMs: 60_000 };
// Resending the guardian email: 5 per 15 minutes, the same throttle as the roster's resend (GuardianWithdrawalRateLimit).

// ---- wording the organiser reads (no tag needed) ----
// One answer for every case where the organiser may not add this person: unknown, not on the roster, not active,
// blocked, already registered, too old, a minor whose tournament cannot be reached. It never says which, so it
// discloses neither an age nor whether an account exists.
export const CANNOT_ADD_PLAYER_MESSAGE = 'You can’t add this player.';
export const PLAYER_NOT_FOUND_MESSAGE = 'Not found';
export const GUARDIAN_CANT_BE_ASKED_MESSAGE = 'This player’s guardian can’t be asked yet.';
export const PLAYERS_CLOSED_MESSAGE = 'This tournament is over, so its players can’t be changed.';
export const RESEND_NOT_AVAILABLE_MESSAGE = 'A new link can’t be sent for this player.';

// ---- wording the player or the guardian reads ----
// Every constant below is read by the player or the guardian. Plain, in the voice of the roster guardian messages.
export const DEAD_CONSENT_LINK_MESSAGE = 'This link has expired or has already been used.';
export const CONSENT_NOT_AVAILABLE_MESSAGE = 'This can’t be done right now.';
export const AGE_PROOF_FILE_REFUSED_MESSAGE = 'Please send a photo of the document (JPG, PNG or WEBP, up to 5 MB). If it is a PDF, take a screenshot or a photo of it.';
/** TRN-4N. A file with an image signature that cannot be decoded as an image. */
export const AGE_PROOF_FILE_DAMAGED_MESSAGE = 'We could not read that photo. Please take it again or choose another one (JPG, PNG or WEBP, up to 5 MB).';
export const AGE_PROOF_NOT_ALLOWED_MESSAGE = 'Your document has already been accepted.';

// What approving means, in the guardian's own words, and nothing else. The consent page returns this list; the emails
// say the same things.
export const GUARDIAN_APPROVAL_STATEMENTS: readonly string[] = [
  'Your child may play in this tournament for this team.',
  'If the tournament shows player names, your child’s public username, results and statistics may appear on this tournament’s pages inside Soccernity’s Grassroots area.',
  'The emergency contact you give will be kept and used only for this tournament.',
  'No medical details are collected.',
  'You can withdraw at any time. Your child’s name comes down straight away, and results stay as “player withdrawn”.',
];

// The adult's own version, shown on their own screen.
export const SELF_APPROVAL_STATEMENTS: readonly string[] = [
  'You may play in this tournament for this team.',
  'If the tournament shows player names, your public username, results and statistics may appear on this tournament’s pages inside Soccernity’s Grassroots area.',
  'The emergency contact you give will be kept and used only for this tournament.',
  'No medical details are collected.',
  'You can withdraw at any time. Your name comes down straight away, and results stay as “player withdrawn”.',
];

// Fixed placeholders when a name cannot be shown.
export const DEFAULT_CHILD_NAME = 'Your child';
