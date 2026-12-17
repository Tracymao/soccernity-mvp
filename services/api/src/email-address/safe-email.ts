import { isEmail, registerDecorator, ValidationOptions } from 'class-validator';

// One rule for every email address a person types into a form. class-validator's own IsEmail accepts quoted local
// parts ("a b"@x.com), comment syntax, odd punctuation and, depending on version, more than one @. Here the
// address must be a plain mailbox:
//   - at most 254 characters, the local part at most 64;
//   - exactly one @;
//   - no whitespace and no control characters anywhere;
//   - the local part is dot-separated runs of letters, digits and the ordinary punctuation `!#$%&'*+/=?^_`{|}~-`
//     (no quotes, brackets, parentheses, commas, backslashes or angle brackets; no leading, trailing or doubled dot);
//   - the whole address also passes class-validator's isEmail (a real domain with a top-level part).
export const SAFE_EMAIL_MAX_LENGTH = 254;
const LOCAL_PART_MAX_LENGTH = 64;
const LOCAL_PART = /^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+(?:\.[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+)*$/u;
// Whitespace, C0 and C1 controls, DEL, line and paragraph separators, and the invisible direction controls.
const FORBIDDEN = /[\s\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;

export function isSafeEmailAddress(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > SAFE_EMAIL_MAX_LENGTH) return false;
  if (FORBIDDEN.test(value)) return false;
  const at = value.indexOf('@');
  if (at < 1 || at !== value.lastIndexOf('@')) return false;
  const local = value.slice(0, at);
  if (local.length > LOCAL_PART_MAX_LENGTH || !LOCAL_PART.test(local)) return false;
  return isEmail(value);
}

// Property decorator for DTOs, used wherever @IsEmail() used to be.
export function IsSafeEmail(options?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isSafeEmail',
      target: object.constructor,
      propertyName,
      options: { message: `${propertyName} must be an email address`, ...options },
      validator: {
        validate: (value: unknown) => isSafeEmailAddress(value),
      },
    });
  };
}
