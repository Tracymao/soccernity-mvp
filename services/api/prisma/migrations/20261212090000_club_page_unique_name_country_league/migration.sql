-- R131 club catalogue (Decision Log #828). The duplicate rule, enforced by the database as well as the service: one ClubPage
-- per normalised name, country and league. Normalised name = the same fold as services/api clubs/club-name-search.ts
-- clubNameKey(): accents removed, lower case, the letters decomposition leaves alone (o-stroke, d-stroke, l-stroke, dotless i,
-- h-stroke, t-stroke) mapped to plain letters, then letters and digits only. Country and league compare case-insensitively.
-- A club with the same name and country in a DIFFERENT league is allowed.
-- Additive: one unique index, no column or row is changed. It FAILS (and the migration stops, nothing else applied) if two
-- existing rows already break the rule; find them with the query in the rollback note and fix them by hand first. Today the
-- table is filled only by test specs, so there is nothing to clash.
-- Prisma cannot express an expression index in schema.prisma, so the schema file is unchanged and `prisma migrate dev` will
-- not try to drop it (Prisma ignores indexes it does not model).
-- Rollback: DROP INDEX "ClubPage_name_country_league_key";
-- Find clashes: SELECT lower(coalesce("country", '')), lower(coalesce("league", '')), count(*) FROM "ClubPage" GROUP BY 1, 2,
--   regexp_replace(translate(lower(regexp_replace(normalize("name", NFD), '[̀-ͯ]', '', 'g')), 'øđłıħŧ', 'odliht'), '[^a-z0-9]+', '', 'g') HAVING count(*) > 1;

CREATE UNIQUE INDEX "ClubPage_name_country_league_key" ON "ClubPage" (
  (regexp_replace(translate(lower(regexp_replace(normalize("name", NFD), '[̀-ͯ]', '', 'g')), 'øđłıħŧ', 'odliht'), '[^a-z0-9]+', '', 'g')),
  (lower(coalesce("country", ''))),
  (lower(coalesce("league", '')))
);
