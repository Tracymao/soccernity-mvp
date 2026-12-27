-- W1-C: the guardian consent, withdrawal and reinstatement links are stored as SHA-256 hashes, not as the tokens.
--
-- Guardian."consentToken", "withdrawalToken" and "reinstatementToken" held the working link secrets in plain text and
-- were looked up by value, so a database read, a backup or a log line was a working link. They become
-- "consentTokenHash", "withdrawalTokenHash" and "reinstatementTokenHash": the lowercase SHA-256 hex of the UTF-8 token
-- (the same function the API uses, hashGuardianToken in guardian-consent/consent-token.constants.ts). The expiry
-- columns are unchanged.
--
-- Order, all in this one file so the table is never left half-converted:
--   1. add the three nullable hash columns;
--   2. backfill them from the existing values, so every link already emailed keeps working (a link is the raw value;
--      the API hashes what it is given and looks the hash up);
--   3. make "consentTokenHash" NOT NULL (as "consentToken" was) and give all three the unique index;
--   4. drop the plaintext columns. Dropping a column drops its unique index with it.
--
-- Backfill uses sha256(bytea) and encode(), both built into PostgreSQL 11 and later (production runs 16).
--
-- NOT backward compatible with the previous release's code: that code reads and writes the dropped columns. This was
-- asked for explicitly (drop the plaintext in the same change); see docs/deployment.md "Release flow" for what that
-- means for a rollback. A rollback of the CODE cannot restore the plaintext: the values are gone and cannot be
-- recovered from a hash. Outstanding links would stop working under the old code; a guardian can ask for a new one.
--
-- Rollback (manual, and only of the schema shape): re-add the three plaintext columns as nullable, backfill nothing
-- (it is impossible), then drop the three hash columns. Do not do this once any link has been issued after this
-- migration: those exist only as hashes.

ALTER TABLE "Guardian"
    ADD COLUMN "consentTokenHash" TEXT,
    ADD COLUMN "withdrawalTokenHash" TEXT,
    ADD COLUMN "reinstatementTokenHash" TEXT;

UPDATE "Guardian"
   SET "consentTokenHash" = encode(sha256(convert_to("consentToken", 'UTF8')), 'hex'),
       "withdrawalTokenHash" = CASE
           WHEN "withdrawalToken" IS NULL THEN NULL
           ELSE encode(sha256(convert_to("withdrawalToken", 'UTF8')), 'hex')
       END,
       "reinstatementTokenHash" = CASE
           WHEN "reinstatementToken" IS NULL THEN NULL
           ELSE encode(sha256(convert_to("reinstatementToken", 'UTF8')), 'hex')
       END;

ALTER TABLE "Guardian" ALTER COLUMN "consentTokenHash" SET NOT NULL;

CREATE UNIQUE INDEX "Guardian_consentTokenHash_key" ON "Guardian"("consentTokenHash");
CREATE UNIQUE INDEX "Guardian_withdrawalTokenHash_key" ON "Guardian"("withdrawalTokenHash");
CREATE UNIQUE INDEX "Guardian_reinstatementTokenHash_key" ON "Guardian"("reinstatementTokenHash");

ALTER TABLE "Guardian"
    DROP COLUMN "consentToken",
    DROP COLUMN "withdrawalToken",
    DROP COLUMN "reinstatementToken";
