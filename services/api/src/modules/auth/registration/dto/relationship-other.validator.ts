import { registerDecorator, ValidationArguments, ValidationOptions } from 'class-validator';
import { checkUsernameRules } from '../../../users/username-rules.util';
import {
  normaliseRelationshipOther,
  OTHER_RELATIONSHIP,
  RELATIONSHIP_OTHER_FORBIDDEN_MESSAGE,
  RELATIONSHIP_OTHER_NOT_ALLOWED_MESSAGE,
  RELATIONSHIP_OTHER_REQUIRED_MESSAGE,
  relationshipOtherShapeError,
} from '../constants/guardian-relationship.util';

// CH-H41: the cross-field rule for `relationshipOther`, shared by
// GuardianDetailsDto (registration, admin DOB correction) and
// ChangeGuardianEmailDto.
//
//   relationship === 'Other'  -> relationshipOther is REQUIRED: 2-40 characters
//                                after trimming, letters / spaces / hyphens /
//                                apostrophes only, and not something the
//                                existing username profanity / reserved-word
//                                rules refuse.
//   any other relationship    -> relationshipOther must be absent (undefined or
//                                null). An empty string is refused too: the
//                                forms omit the field rather than send "".
//
// The rule reads the whole object via args.object, so it is one decorator on
// one property. Like IsAtLeastOneDimensionPresent it is a custom validator
// because the rule is cross-field; the first message found is the one shown.
function relationshipOtherError(value: unknown, relationship: unknown): string | null {
  if (relationship !== OTHER_RELATIONSHIP) {
    return value === undefined || value === null ? null : RELATIONSHIP_OTHER_FORBIDDEN_MESSAGE;
  }
  if (value === undefined || value === null || typeof value !== 'string') return RELATIONSHIP_OTHER_REQUIRED_MESSAGE;
  const normalised = normaliseRelationshipOther(value);
  const shape = relationshipOtherShapeError(normalised);
  if (shape) return shape;
  // Reuse the username rules (reserved words, profanity incl. leet-speak
  // forms, contact-detail fragments such as "gmail" / "whatsapp"). That check
  // is a pure function over the letters; it is applied to the guardian
  // relationship text so one blocklist serves every child-typed free text.
  if (checkUsernameRules(normalised) !== null) return RELATIONSHIP_OTHER_NOT_ALLOWED_MESSAGE;
  return null;
}

export function IsRelationshipOther(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isRelationshipOther',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          return relationshipOtherError(value, (args.object as { relationship?: unknown }).relationship) === null;
        },
        defaultMessage(args: ValidationArguments) {
          return (
            relationshipOtherError(args.value, (args.object as { relationship?: unknown }).relationship) ??
            RELATIONSHIP_OTHER_NOT_ALLOWED_MESSAGE
          );
        },
      },
    });
  };
}

// Trims and collapses spaces on the way in so the stored text and the length
// rule see the same string. Non-strings pass through untouched (and then fail
// the validator above).
export function normaliseRelationshipOtherInput({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? normaliseRelationshipOther(value) : value;
}
