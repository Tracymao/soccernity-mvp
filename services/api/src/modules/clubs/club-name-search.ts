import { PrismaService } from '../../prisma/prisma.service';

// GET /clubs?q= (Decision Log #662). Case- and accent-insensitive; q must start a word of the club name.
// ClubPage has no short name or alias column, so only `name` is searched. No extension (unaccent, pg_trgm)
// and no index, so no migration: both sides are folded with built-in functions and the catalog is scanned.

// Letters Unicode decomposition leaves alone. Position for position.
const FOLD_FROM = 'øđłıħŧ';
const FOLD_TO = 'odliht';
// The combining marks decomposition produces. Also sent to Postgres, whose regex reads the \u escapes itself.
const COMBINING_MARKS = '[\\u0300-\\u036f]';

/** Lower case, no accents, every run of other characters turned into one space. */
export function foldClubName(value: string): string {
  return value
    .normalize('NFD')
    .replace(new RegExp(COMBINING_MARKS, 'g'), '')
    .toLowerCase()
    .replace(/./g, (ch) => (FOLD_FROM.includes(ch) ? FOLD_TO[FOLD_FROM.indexOf(ch)] : ch))
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** The duplicate key of a club name (R131): folded, then letters and digits only ("St. Mirren" and "St Mirren" match). */
export function clubNameKey(value: string): string {
  return foldClubName(value).replace(/ /g, '');
}

/** The ids of every club whose name has a word (or run of words) starting with `q`. */
export async function findClubIdsByName(
  prisma: Pick<PrismaService, '$queryRaw'>,
  q: string,
  // 'word' (GET /clubs): q must start a word. 'substring' (the admin list, R131): q may sit anywhere in the name.
  match: 'word' | 'substring' = 'word',
): Promise<string[]> {
  const needle = foldClubName(q);
  if (!needle) return [];
  // The SQL folds the name the same way as foldClubName. strpos takes the needle literally, so nothing in it
  // is a wildcard.
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "ClubPage"
    WHERE strpos(
      ' ' || regexp_replace(
        translate(lower(regexp_replace(normalize("name", NFD), ${COMBINING_MARKS}, '', 'g')), ${FOLD_FROM}, ${FOLD_TO}),
        '[^a-z0-9]+', ' ', 'g'
      ),
      ${match === 'word' ? ` ${needle}` : needle}
    ) > 0
  `;
  return rows.map((r) => r.id);
}
