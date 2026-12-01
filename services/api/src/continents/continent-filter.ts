import { Prisma } from '@prisma/client';
import { Continent, CONTINENTS, countriesIn } from './continents';

const EVERY_MAPPED_CODE = CONTINENTS.flatMap((c) => [...countriesIn(c)]);

/**
 * effectiveContinent() as a database filter, so keyset paging stays correct: the profile country is in the
 * continent, or (adults only) the profile country gives no continent and the sign-up country is in it.
 */
export function usersInContinent(continent: Continent): Prisma.UserWhereInput {
  const codes = [...countriesIn(continent)];
  return {
    OR: [
      { profileCountry: { in: codes } },
      {
        isMinor: false,
        derivedCountry: { in: codes },
        OR: [{ profileCountry: null }, { profileCountry: { notIn: EVERY_MAPPED_CODE } }],
      },
    ],
  };
}
