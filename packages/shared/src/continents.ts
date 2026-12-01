// Continents for the Leaderboard's "By region" scope (founder decision 2026-12-01).
//
// This file exists twice, byte for byte: packages/shared/src/continents.ts (the source, used by apps) and
// services/api/src/continents/continents.ts (the API cannot import TypeScript source from outside its own
// rootDir). services/api/src/continents/continents.spec.ts fails if the two differ.
//
// Placement is the UN geoscheme (M49), except: Russia, Turkey, Cyprus, Armenia, Azerbaijan and Georgia are in
// Europe (football confederation grouping); Mexico, Central America and the Caribbean are in North America.
// Not covered by M49 and placed by judgement: AQ (Antarctica) in Oceania, TW in Asia, XK (Kosovo, not an
// official ISO code but returned by IP lookups) in Europe.

export const CONTINENTS = ["Africa", "Asia", "Europe", "North America", "South America", "Oceania"] as const;

export type Continent = (typeof CONTINENTS)[number];

const CODES: Record<Continent, string> = {
  Africa:
    "AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW IO KE KM LR LS LY MA MG ML MR MU " +
    "MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TF TG TN TZ UG YT ZA ZM ZW",
  Asia:
    "AE AF BD BH BN BT CN HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS " +
    "QA SA SG SY TH TJ TL TM TW UZ VN YE",
  Europe:
    "AD AL AM AT AX AZ BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GE GG GI GR HR HU IE IM IS IT JE LI LT " +
    "LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM TR UA VA XK",
  "North America":
    "AG AI AW BB BL BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MF MQ MS MX NI PA PM PR SV " +
    "SX TC TT US VC VG VI",
  "South America": "AR BO BR BV CL CO EC FK GF GS GY PE PY SR UY VE",
  Oceania: "AQ AS AU CC CK CX FJ FM GU HM KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV UM VU WF WS",
};

const BY_CONTINENT = new Map<Continent, readonly string[]>(CONTINENTS.map((c) => [c, CODES[c].split(" ")]));

const BY_CODE = new Map<string, Continent>(
  CONTINENTS.flatMap((c) => (BY_CONTINENT.get(c) ?? []).map((code): [string, Continent] => [code, c])),
);

/** The continent of an ISO 3166-1 alpha-2 code (any case), or null for an unknown or empty one. */
export function continentOf(countryCode: string | null | undefined): Continent | null {
  return countryCode ? (BY_CODE.get(countryCode.toUpperCase()) ?? null) : null;
}

/** Every upper-case country code placed in `continent`. */
export function countriesIn(continent: Continent): readonly string[] {
  return BY_CONTINENT.get(continent) ?? [];
}

/**
 * The continent shown and filtered on: the profile country first. Only for an adult, the sign-up country
 * when the profile country gives nothing.
 *
 * SAFEGUARDING: `derivedCountry` is the safeguarding country. It is read on the server only, to work out a
 * continent. It is never copied into profileCountry, returned to a client or logged.
 */
export function effectiveContinent(person: {
  profileCountry: string | null | undefined;
  derivedCountry: string | null | undefined;
  isMinor: boolean;
}): Continent | null {
  return continentOf(person.profileCountry) ?? (person.isMinor ? null : continentOf(person.derivedCountry));
}
