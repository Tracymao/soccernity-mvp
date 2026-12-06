// CH-H41: the free-text relationship a minor types when they pick "Other" as
// their guardian's relationship ("Aunt", "older sister"). Shared by the signup
// Guardian details step and the change-guardian-email page, and kept in step
// with the API's rules in services/api/src/modules/auth/registration/constants/
// guardian-relationship.util.ts (2-40 characters after trimming; letters,
// spaces, hyphens and apostrophes only). The server re-checks all of it and
// also applies the username profanity / reserved-word rules, which this module
// deliberately does not copy.
import type { GuardianRelationship } from "./types";

export const OTHER_RELATIONSHIP: GuardianRelationship = "Other";
export const RELATIONSHIP_OTHER_MIN_LENGTH = 2;
export const RELATIONSHIP_OTHER_MAX_LENGTH = 40;

// CH-H45: distinct from the select's own label ("Their relationship to you") so a screen reader does not announce
// the same name twice. [COPY PENDING LEGAL REVIEW]
export const RELATIONSHIP_OTHER_LABEL = "Their relationship, in your words";
export const RELATIONSHIP_OTHER_HELPER = "For example: aunt, older sister, family friend.";

// Same wording as the API's messages.
export const RELATIONSHIP_OTHER_REQUIRED_MESSAGE = "Enter their relationship to you.";
export const RELATIONSHIP_OTHER_LENGTH_MESSAGE = `Their relationship must be ${RELATIONSHIP_OTHER_MIN_LENGTH} to ${RELATIONSHIP_OTHER_MAX_LENGTH} characters.`;
export const RELATIONSHIP_OTHER_CHARACTERS_MESSAGE = "Use letters, spaces, hyphens and apostrophes only.";
// CH-H45: the API's username-rules refusal (profanity, reserved words, contact-detail fragments), which this
// module does not copy. Generic on purpose: it never says which word tripped. [COPY PENDING LEGAL REVIEW]
export const RELATIONSHIP_OTHER_NOT_ALLOWED_MESSAGE =
  "That wording is not available for their relationship to you. Please try something else.";

const REFUSAL_MESSAGES: readonly string[] = [
  RELATIONSHIP_OTHER_REQUIRED_MESSAGE,
  RELATIONSHIP_OTHER_LENGTH_MESSAGE,
  RELATIONSHIP_OTHER_CHARACTERS_MESSAGE,
  RELATIONSHIP_OTHER_NOT_ALLOWED_MESSAGE,
];

// CH-H45: the first message in `messages` that is exactly one of the API's four refusals of the typed relationship
// (required, length, characters, not allowed), or null. Whole-string equality only, never a substring match.
export function findRelationshipOtherRefusal(messages: readonly string[] | undefined): string | null {
  return messages?.find((message) => REFUSAL_MESSAGES.includes(message)) ?? null;
}

// A letter first, then letters (any script), combining marks, spaces,
// hyphens and apostrophes. No digits, `@`, `.`, `/`, `:` or other symbols, so
// no link, email address or handle can pass.
const PATTERN = /^\p{L}[\p{L}\p{M} '’-]*$/u;

// Trim, and collapse runs of spaces ("older   sister" -> "older sister").
export function normaliseRelationshipOther(raw: string): string {
  return raw.trim().replace(/ {2,}/g, " ");
}

// A plain message for the first rule the text breaks, or null when it is fine.
export function relationshipOtherError(raw: string): string | null {
  const text = normaliseRelationshipOther(raw);
  if (text.length === 0) return RELATIONSHIP_OTHER_REQUIRED_MESSAGE;
  if (text.length < RELATIONSHIP_OTHER_MIN_LENGTH || text.length > RELATIONSHIP_OTHER_MAX_LENGTH) {
    return RELATIONSHIP_OTHER_LENGTH_MESSAGE;
  }
  if (!PATTERN.test(text)) return RELATIONSHIP_OTHER_CHARACTERS_MESSAGE;
  return null;
}

// The request fields for a chosen relationship: `relationshipOther` is sent
// only for "Other", and never as an empty string.
export function relationshipRequestFields(
  relationship: GuardianRelationship,
  relationshipOther: string,
): { relationship: GuardianRelationship; relationshipOther?: string } {
  return relationship === OTHER_RELATIONSHIP
    ? { relationship, relationshipOther: normaliseRelationshipOther(relationshipOther) }
    : { relationship };
}
