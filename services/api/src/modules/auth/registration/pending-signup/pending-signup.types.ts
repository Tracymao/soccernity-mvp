// What a pending sign-up carries, stored as JSON in PendingSignup.payload. Everything the account needs when the email
// address is confirmed, and nothing the confirmation link itself needs. Dates are ISO strings (JSON has no Date).
export interface PendingSignupGuardian {
  name: string;
  email: string;
  // Already in the stored form (`Other: <text>` for a typed relationship); see buildStoredGuardianRelationship.
  relationship: string;
}

export interface PendingSignupPayload {
  displayName: string;
  phone: string | null;
  // argon2id hash made by PasswordService at the time of the request.
  passwordHash: string;
  // Encrypted with DobEncryptionService, the same form User.dateOfBirth is stored in.
  dateOfBirthEncrypted: string;
  declaredCountry: string | null;
  derivedCountry: string | null;
  countryDerivationMethod: string;
  countryDerivedAt: string;
  clubId: string | null;
  guardian: PendingSignupGuardian | null;
}

// How long a pending sign-up lives after the last email for it: 24 hours.
export const PENDING_SIGNUP_TTL_MS = 24 * 60 * 60 * 1000;
