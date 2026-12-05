import { GUARDIAN_RELATIONSHIPS, GuardianRelationship } from './guardian-relationship.constants';

// CH-H41: when a minor picks "Other" as their guardian's relationship they
// type the relationship themselves ("Aunt"). The typed text is stored in the
// existing Guardian.relationship String column as `Other: <text>` -- no
// migration, no new column, and the four load-bearing options in
// guardian-relationship.constants.ts are untouched. Rows written before this
// change hold plain "Other" and keep rendering "Other".
//
// The text is UNTRUSTED input that is later printed to a third party (the
// guardian). The character set below is the first line of defence (no `<`,
// `>`, `@`, digits or links can pass); every renderer must still escape it.

export const OTHER_RELATIONSHIP = 'Other' satisfies GuardianRelationship;
export const STORED_OTHER_PREFIX = 'Other: ';

export const RELATIONSHIP_OTHER_MIN_LENGTH = 2;
export const RELATIONSHIP_OTHER_MAX_LENGTH = 40;

// Letters (any script, so "Ọ̀rẹ́" or "Tía" pass), combining marks, single
// spaces, hyphens and apostrophes. It must START with a letter. No digits,
// `@`, `.`, `/`, `:` or other symbols, so no link, email or handle can pass.
const RELATIONSHIP_OTHER_PATTERN = /^\p{L}[\p{L}\p{M} '’-]*$/u;

// Messages are plain and say what to do. The web forms use the same wording.
export const RELATIONSHIP_OTHER_REQUIRED_MESSAGE = 'Enter their relationship to you.';
export const RELATIONSHIP_OTHER_LENGTH_MESSAGE = `Their relationship must be ${RELATIONSHIP_OTHER_MIN_LENGTH} to ${RELATIONSHIP_OTHER_MAX_LENGTH} characters.`;
export const RELATIONSHIP_OTHER_CHARACTERS_MESSAGE = 'Use letters, spaces, hyphens and apostrophes only.';
// Generic on purpose, like USERNAME_NOT_ALLOWED_MESSAGE: it does not say which
// word or rule tripped.
export const RELATIONSHIP_OTHER_NOT_ALLOWED_MESSAGE = 'That wording is not available for their relationship to you. Please try something else.';
export const RELATIONSHIP_OTHER_FORBIDDEN_MESSAGE = 'relationshipOther can only be given when relationship is Other.';

// Trim and collapse runs of spaces: "  Older   sister " -> "Older sister".
export function normaliseRelationshipOther(raw: string): string {
  return raw.trim().replace(/ {2,}/g, ' ');
}

// The shape rules only (length and characters), on already-normalised text.
// Returns a plain message, or null when the text is acceptable. The
// profanity / reserved-word rule is applied separately by the DTO validator,
// because it lives in the users module.
export function relationshipOtherShapeError(normalised: string): string | null {
  if (normalised.length === 0) return RELATIONSHIP_OTHER_REQUIRED_MESSAGE;
  if (normalised.length < RELATIONSHIP_OTHER_MIN_LENGTH || normalised.length > RELATIONSHIP_OTHER_MAX_LENGTH) {
    return RELATIONSHIP_OTHER_LENGTH_MESSAGE;
  }
  if (!RELATIONSHIP_OTHER_PATTERN.test(normalised)) return RELATIONSHIP_OTHER_CHARACTERS_MESSAGE;
  return null;
}

// What goes in Guardian.relationship. Pass the DTO's `relationship` and
// `relationshipOther`; the DTO validators have already guaranteed that the
// text is present exactly when relationship is "Other".
export function buildStoredGuardianRelationship(
  relationship: GuardianRelationship | string,
  relationshipOther?: string | null,
): string {
  if (relationship !== OTHER_RELATIONSHIP) return relationship;
  const text = relationshipOther == null ? '' : normaliseRelationshipOther(relationshipOther);
  return text ? `${STORED_OTHER_PREFIX}${text}` : OTHER_RELATIONSHIP;
}

// What every reader shows. A stored `Other: aunt` becomes "Aunt" (exactly what
// was typed, first letter capitalised, never the literal "Other:" prefix). The
// four fixed options and legacy plain "Other" come back unchanged. The result
// is plain text: callers must escape it for HTML.
export function parseStoredGuardianRelationship(stored: string): string {
  if (!stored.startsWith(STORED_OTHER_PREFIX)) return stored;
  const text = stored.slice(STORED_OTHER_PREFIX.length).trim();
  if (!text) return OTHER_RELATIONSHIP;
  const [first, ...rest] = Array.from(text);
  return first.toLocaleUpperCase() + rest.join('');
}

export function isGuardianRelationshipOption(value: unknown): value is GuardianRelationship {
  return typeof value === 'string' && (GUARDIAN_RELATIONSHIPS as readonly string[]).includes(value);
}
