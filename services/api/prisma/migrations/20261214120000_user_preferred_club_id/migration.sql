-- Edit Profile club picker (Decision Log #902, register Section 443).
-- Preferred Club becomes a pick from the club catalogue: a nullable FK on "User".
-- The old free-text "preferredClub" column stays as LEGACY, read-only text; nothing is dropped.
--
-- ROLLBACK (manual): DROP INDEX "User_preferredClubId_idx";
--   ALTER TABLE "User" DROP CONSTRAINT "User_preferredClubId_fkey", DROP COLUMN "preferredClubId";

ALTER TABLE "User" ADD COLUMN "preferredClubId" TEXT;

CREATE INDEX "User_preferredClubId_idx" ON "User"("preferredClubId");

ALTER TABLE "User" ADD CONSTRAINT "User_preferredClubId_fkey"
  FOREIGN KEY ("preferredClubId") REFERENCES "ClubPage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Match each existing free-text value to a catalogue club by EXACT name, ignoring case and
-- surrounding spaces. A name shared by two or more catalogue clubs is ambiguous and is left
-- alone, like a value that matches nothing: it stays as legacy text for the person to resolve.
-- The legacy text itself is never changed here.
UPDATE "User" u
SET "preferredClubId" = m."id"
FROM (
  SELECT lower(btrim("name")) AS key, min("id") AS id
  FROM "ClubPage"
  GROUP BY lower(btrim("name"))
  HAVING count(*) = 1
) m
WHERE u."preferredClub" IS NOT NULL
  AND u."preferredClubId" IS NULL
  AND lower(btrim(u."preferredClub")) = m.key;
