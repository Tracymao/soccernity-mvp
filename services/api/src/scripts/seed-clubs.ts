import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import { clubNameKey } from '../modules/clubs/club-name-search';

// R131: loads the researched club list into ClubPage.
//   node dist/scripts/seed-clubs.js --dry-run
//   node dist/scripts/seed-clubs.js --yes
//   (npm run seed:clubs -- --dry-run / --yes)
//
// Reads prisma/seed-data/clubs.csv (header: name,league,country; sources in clubs.sources.md).
//  - Every row is validated first (non-empty fields, the API's length limits, no duplicate by normalised name plus
//    country plus league). Any problem stops the run with the row number, before anything is written.
//  - IDEMPOTENT and SAFE: a row is looked up by normalised name plus country (ANY league, so a league that staff later
//    corrected is never re-created). Missing: created with memberCount 0. Present: left exactly as it is. Nothing
//    is ever updated or deleted, so a second run creates nothing.
//  - --dry-run prints the created / skipped / invalid counts and writes nothing. A real run needs --yes.
//  - Creates run in a transaction per batch of 100; a failed batch rolls back and is reported.
// Reads DATABASE_URL like the other scripts (root .env first; variables already set win).

export const SEED_CLUBS_BATCH_SIZE = 100;
// The same limits as the admin endpoints (admin-clubs/dto/club-fields.ts).
export const NAME_MAX = 80;
export const LEAGUE_MAX = 80;
export const COUNTRY_MAX = 60;
export const CSV_HEADER = ['name', 'league', 'country'];
export const DEFAULT_CSV_PATH = path.resolve(__dirname, '../../prisma/seed-data/clubs.csv');

export interface SeedRow {
  line: number; // the line number in the file (the header is line 1)
  name: string;
  league: string;
  country: string;
}

/** A small RFC 4180 reader: quoted fields, doubled quotes, commas and line breaks inside quotes. Returns [line, cells]. */
export function parseCsv(text: string): { line: number; cells: string[] }[] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text; // drop a byte order mark
  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let recordLine = 1;
  const endRecord = () => {
    cells.push(field);
    if (!(cells.length === 1 && cells[0] === '')) records.push({ line: recordLine, cells });
    cells = [];
    field = '';
  };
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else {
        if (ch === '\n') line++;
        field += ch;
      }
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      cells.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++;
      endRecord();
      line++;
      recordLine = line;
    } else field += ch;
  }
  if (field !== '' || cells.length > 0) endRecord();
  return records;
}

const tidy = (v: string) => v.replace(/\s+/g, ' ').trim();
const rowKey = (name: string, country: string) => `${clubNameKey(name)}|${clubNameKey(country)}`;

export interface Validation {
  rows: SeedRow[];
  errors: string[];
}

/** Checks the whole file. `errors` carry the file line number; nothing is written when there is one. */
export function validateCsv(text: string): Validation {
  const records = parseCsv(text);
  const errors: string[] = [];
  const rows: SeedRow[] = [];
  const [header, ...body] = records;
  if (!header || header.cells.map((c) => c.trim().toLowerCase()).join(',') !== CSV_HEADER.join(',')) {
    return { rows, errors: [`Line 1: the header must be exactly ${CSV_HEADER.join(',')}.`] };
  }
  const seen = new Map<string, number>();
  for (const { line, cells } of body) {
    if (cells.length !== 3) {
      errors.push(`Line ${line}: expected 3 columns (name, league, country), found ${cells.length}.`);
      continue;
    }
    const [name, league, country] = cells.map(tidy);
    const problems: string[] = [];
    if (!name) problems.push('name is empty');
    else if (name.length > NAME_MAX) problems.push(`name is longer than ${NAME_MAX} characters`);
    else if (!clubNameKey(name)) problems.push('name has no letters or numbers');
    if (!league) problems.push('league is empty');
    else if (league.length > LEAGUE_MAX) problems.push(`league is longer than ${LEAGUE_MAX} characters`);
    if (!country) problems.push('country is empty');
    else if (country.length > COUNTRY_MAX) problems.push(`country is longer than ${COUNTRY_MAX} characters`);
    if (problems.length > 0) {
      errors.push(`Line ${line}: ${problems.join(', ')}.`);
      continue;
    }
    const dupKey = `${rowKey(name, country)}|${clubNameKey(league)}`;
    const first = seen.get(dupKey);
    if (first !== undefined) {
      errors.push(`Line ${line}: duplicate of line ${first} (same name, league and country: "${name}", ${league}, ${country}).`);
      continue;
    }
    seen.set(dupKey, line);
    rows.push({ line, name, league, country });
  }
  return { rows, errors };
}

// The part of PrismaClient this script uses, so a spec can hand in a mock.
export interface SeedPrisma {
  clubPage: {
    findMany(args: { select: { name: true; country: true } }): Promise<{ name: string; country: string | null }[]>;
  };
  $transaction<T>(fn: (tx: { clubPage: { createMany(args: { data: { name: string; league: string; country: string; memberCount: number }[] }): Promise<unknown> } }) => Promise<T>): Promise<T>;
}

export interface SeedCounts {
  created: number;
  skipped: number;
  invalid: number;
  failedBatches: number;
}

export interface SeedIo {
  argv: string[];
  csvText: string;
  prisma: SeedPrisma;
  out: (line: string) => void;
  err: (line: string) => void;
}

/** Returns the process exit code. Nothing in here exits the process or reads a file, so a spec can drive it. */
export async function runSeedClubs(io: SeedIo): Promise<number> {
  const known = new Set(['--dry-run', '--yes']);
  const bad = io.argv.find((a) => !known.has(a));
  if (bad) {
    io.err(`Unknown argument: ${bad.slice(0, 40)}. Use --dry-run or --yes.`);
    return 1;
  }
  const dryRun = io.argv.includes('--dry-run');
  const yes = io.argv.includes('--yes');
  if (!dryRun && !yes) {
    io.err('Refusing to write without --yes. Run with --dry-run first to see the counts; nothing was written.');
    return 1;
  }

  const { rows, errors } = validateCsv(io.csvText);
  if (errors.length > 0) {
    for (const e of errors) io.err(e);
    io.err(`${errors.length} invalid row(s) (a duplicate is reported at its second line). Nothing was written.`);
    return 1;
  }

  // CH-H57: every row counts here, disabled ones too, and the only write below is createMany of new rows, so a re-run
  // never changes (or re-enables) a disabled club: `disabledAt` is never read or written by this script.
  const existing = await io.prisma.clubPage.findMany({ select: { name: true, country: true } });
  const taken = new Set(existing.filter((c) => c.country).map((c) => rowKey(c.name, c.country as string)));
  const toCreate: SeedRow[] = [];
  let skipped = 0;
  for (const row of rows) {
    const key = rowKey(row.name, row.country);
    if (taken.has(key)) skipped++;
    else {
      taken.add(key); // two rows of the same name and country in two leagues: only the first is created
      toCreate.push(row);
    }
  }
  // A second league for a name and country already in the file is skipped like an existing club: staff add it by hand.
  const skippedInFile = rows.length - toCreate.length - skipped;
  skipped += skippedInFile;

  const counts: SeedCounts = { created: 0, skipped, invalid: 0, failedBatches: 0 };
  if (dryRun) {
    io.out(`Dry run: would create ${toCreate.length}, skip ${counts.skipped}, invalid ${counts.invalid}. Nothing was written.`);
    return 0;
  }

  for (let i = 0; i < toCreate.length; i += SEED_CLUBS_BATCH_SIZE) {
    const batch = toCreate.slice(i, i + SEED_CLUBS_BATCH_SIZE);
    try {
      await io.prisma.$transaction((tx) =>
        tx.clubPage.createMany({
          data: batch.map((r) => ({ name: r.name, league: r.league, country: r.country, memberCount: 0 })),
        }),
      );
      counts.created += batch.length;
    } catch (e) {
      counts.failedBatches++;
      // Only the class and code: a database error message can echo query values.
      const code = typeof (e as { code?: unknown })?.code === 'string' ? (e as { code: string }).code : 'none';
      io.err(`Batch of lines ${batch[0].line} to ${batch[batch.length - 1].line} failed and was rolled back (${e instanceof Error ? e.name : 'error'}, code ${code}).`);
    }
  }
  io.out(`Done: created ${counts.created}, skipped ${counts.skipped}, invalid ${counts.invalid}, failed batches ${counts.failedBatches}.`);
  return counts.failedBatches > 0 ? 1 : 0;
}

async function main(): Promise<number> {
  dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set. Nothing was done.');
    return 1;
  }
  const csvText = fs.readFileSync(DEFAULT_CSV_PATH, 'utf8');
  const prisma = new PrismaClient();
  try {
    return await runSeedClubs({
      argv: process.argv.slice(2),
      csvText,
      prisma: prisma as unknown as SeedPrisma,
      out: (l) => console.log(l),
      err: (l) => console.error(l),
    });
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main()
    .then((code) => process.exit(code))
    .catch((e: unknown) => {
      const code = typeof (e as { code?: unknown })?.code === 'string' ? (e as { code: string }).code : 'none';
      console.error(`Unexpected error (${e instanceof Error ? e.name : 'unknown'}, code ${code}). Check the database before running again.`);
      process.exit(1);
    });
}
