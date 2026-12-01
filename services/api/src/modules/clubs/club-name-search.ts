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

/** The ids of every club whose name has a word (or run of words) starting with `q`. */
export async function findClubIdsByName(prisma: Pick<PrismaService, '$queryRaw'>, q: string): Promise<string[]> {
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
      ${` ${needle}`}
    ) > 0
  `;
  return rows.map((r) => r.id);
}
