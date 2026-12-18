// Guardian consent history and the limits on asking a guardian. See README.md in this folder.

export const CONSENT_KINDS = ['tournament_player', 'roster', 'talents'] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];

export const CONSENT_EVENTS = ['requested', 'given', 'declined', 'withdrawn', 'cancelled'] as const;
export type ConsentEventName = (typeof CONSENT_EVENTS)[number];

// The version of the wording a guardian saw when they were asked or answered. A manually bumped constant, like
// CONSENT_SCREEN_VERSION (auth/guardian-consent/consent-screen-version.constants.ts): change it in the same PR as any
// change to what that wording says or means, not for a typo. The tournament one has a tripwire spec (the hash of the
// statements the guardian is shown); the roster and Talents wording lives in the web pages and emails, so those two are
// bumped by hand.
export const CONSENT_WORDING_VERSION: Record<ConsentKind, string> = {
  tournament_player: 'tournament-v1',
  roster: 'roster-v1',
  talents: 'talents-v1',
};

// sha256 of GUARDIAN_APPROVAL_STATEMENTS joined by newlines (tournament-player.constants.ts). The spec prints the
// current value when it fails.
export const TOURNAMENT_STATEMENTS_HASH = '188bb10614e9abb54a359831c40991e904fe738c7bd1d5dabc9602fc7e0ddc0c';

// After a guardian declines or withdraws, the same player or registration is not asked again for this long.
export const NO_ASK_AGAIN_DAYS = 30;

// New consent requests to one guardian address, across every tournament and roster. Defaults; the founder may change them.
export const GUARDIAN_REQUESTS_PER_ADDRESS_PER_DAY = 5;
// Resends of the request for one registration (one tournament player, one roster membership). Default.
export const GUARDIAN_RESENDS_PER_REGISTRATION_PER_DAY = 3;
// New withdraw links for one registration (a guardian asking for the link to be sent again; every ask replaces the
// link before it). Counted separately from the consent resends above. Default; the founder may change it.
export const GUARDIAN_WITHDRAW_LINK_RESENDS_PER_REGISTRATION_PER_DAY = 3;
export const GUARDIAN_REQUEST_WINDOW_SECONDS = 24 * 60 * 60;

// Wording the manager reads. Plain; neither says who the guardian is.
export const GUARDIAN_SAID_NO_RECENTLY_MESSAGE =
  'This guardian said no recently, so they can’t be asked again yet. Please try again in a few weeks.';
export const GUARDIAN_ASKED_TOO_OFTEN_MESSAGE =
  'We can’t send another request to this guardian right now. Please try again tomorrow.';
