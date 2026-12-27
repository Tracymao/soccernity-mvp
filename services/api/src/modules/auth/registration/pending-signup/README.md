# Pending sign-ups

See "Sign-up confirms the email address first" in `modules/auth/README.md` for the flow. Short reference:

- Table `PendingSignup` (migration `20261217100000_pending_signup`): `email` (unique, lowercase), `tokenHash` (unique, SHA-256 of
  the 32-byte link token), `payload` (JSON, see `pending-signup.types.ts`), `expiresAt` (24 hours), `createdAt`.
- Held data: names, argon2id password hash, date of birth encrypted (`DobEncryptionService`), country code, optional club id and,
  for an under-18, the guardian's name, email and relationship. Kept at most 24 hours, then deleted by the hourly sweep or on use.
- Email limits per address (Redis): one every 10 minutes, 3 in 24 hours, shared by the confirmation email and the
  "already have an account" email.
- Rollback: `DROP TABLE "PendingSignup";` (the table is additive).
