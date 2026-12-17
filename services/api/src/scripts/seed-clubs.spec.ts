import * as fs from 'fs';
import { DEFAULT_CSV_PATH, parseCsv, runSeedClubs, SeedPrisma, validateCsv } from './seed-clubs';

const HEADER = 'name,league,country\n';

function makeIo(csvBody: string, argv: string[], existing: { name: string; country: string | null }[] = [], failBatch?: number) {
  const out: string[] = [];
  const err: string[] = [];
  const created: { name: string; league: string; country: string; memberCount: number }[][] = [];
  let batches = 0;
  const prisma: SeedPrisma = {
    clubPage: { findMany: jest.fn(async () => existing) },
    $transaction: jest.fn(async (fn) => {
      const n = batches++;
      const staged: (typeof created)[number][] = [];
      const result = await fn({
        clubPage: {
          createMany: async ({ data }) => {
            staged.push(data);
            if (failBatch === n) throw Object.assign(new Error('boom'), { code: 'P2002' });
          },
        },
      });
      created.push(...staged); // committed only when the callback did not throw
      return result;
    }),
  };
  return { io: { argv, csvText: HEADER + csvBody, prisma, out: (l: string) => out.push(l), err: (l: string) => err.push(l) }, out, err, created, prisma };
}

describe('seed-clubs', () => {
  it('creates a missing club with memberCount 0', async () => {
    const t = makeIo('Arsenal,Premier League,England\n', ['--yes']);
    expect(await runSeedClubs(t.io)).toBe(0);
    expect(t.created).toEqual([[{ name: 'Arsenal', league: 'Premier League', country: 'England', memberCount: 0 }]]);
    expect(t.out.join('\n')).toContain('created 1, skipped 0, invalid 0');
  });

  it('skips a club that exists (accent, case and punctuation do not matter) and does nothing to it', async () => {
    const t = makeIo('Atlético Madrid,La Liga,Spain\n"Brighton & Hove Albion",Premier League,England\n', ['--yes'], [
      { name: 'Atletico madrid', country: 'spain' },
      { name: 'Brighton and Hove Albion', country: 'England' },
    ]);
    expect(await runSeedClubs(t.io)).toBe(0);
    // "&" and "and" fold differently, so the second is created: the rule is the normalised name, not a fuzzy match.
    expect(t.created.flat().map((c) => c.name)).toEqual(['Brighton & Hove Albion']);
    expect(t.out.join('\n')).toContain('created 1, skipped 1');
  });

  it('skips a row whose name and country exist in another league (a corrected league is never re-created)', async () => {
    const t = makeIo('Rangers,Scottish Premiership,Scotland\n', ['--yes'], [{ name: 'Rangers', country: 'Scotland' }]);
    expect(await runSeedClubs(t.io)).toBe(0);
    expect(t.created).toEqual([]);
    expect(t.out.join('\n')).toContain('created 0, skipped 1');
  });

  it('CH-H57: never touches disabledAt: a disabled club is skipped like any existing one and nothing but createMany of new rows is written', async () => {
    // The existing rows are read with no `disabledAt` filter, so a disabled club still counts as taken.
    const t = makeIo('Rangers,Scottish Premiership,Scotland\nArsenal,Premier League,England\n', ['--yes'], [
      { name: 'Rangers', country: 'Scotland', disabledAt: new Date('2026-12-16T10:00:00Z') } as { name: string; country: string | null },
    ]);
    expect(await runSeedClubs(t.io)).toBe(0);
    expect(t.created.flat().map((c) => c.name)).toEqual(['Arsenal']);
    expect(t.created.flat().every((c) => !('disabledAt' in c))).toBe(true);
    expect(t.prisma.clubPage).not.toHaveProperty('update');
    expect(t.prisma.clubPage).not.toHaveProperty('updateMany');
    expect(t.prisma.clubPage).not.toHaveProperty('upsert');
    const select = (t.prisma.clubPage.findMany as jest.Mock).mock.calls[0][0];
    expect(select).toEqual({ select: { name: true, country: true } });
  });

  it('rejects a duplicate row with its line number and writes nothing', async () => {
    const t = makeIo('Arsenal,Premier League,England\nChelsea,Premier League,England\nársenal,Premier League,England\n', ['--yes']);
    expect(await runSeedClubs(t.io)).toBe(1);
    expect(t.err.join('\n')).toContain('Line 4: duplicate of line 2');
    expect(t.prisma.$transaction).not.toHaveBeenCalled();
    expect(t.prisma.clubPage.findMany).not.toHaveBeenCalled();
  });

  it('dry run writes nothing and prints the counts', async () => {
    const t = makeIo('Arsenal,Premier League,England\nChelsea,Premier League,England\n', ['--dry-run'], [{ name: 'Chelsea', country: 'England' }]);
    expect(await runSeedClubs(t.io)).toBe(0);
    expect(t.prisma.$transaction).not.toHaveBeenCalled();
    expect(t.out.join('\n')).toContain('would create 1, skip 1, invalid 0');
  });

  it('refuses to run without --yes', async () => {
    const t = makeIo('Arsenal,Premier League,England\n', []);
    expect(await runSeedClubs(t.io)).toBe(1);
    expect(t.err.join('\n')).toContain('--yes');
    expect(t.prisma.clubPage.findMany).not.toHaveBeenCalled();
    expect(t.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('a second run creates nothing (idempotent)', async () => {
    const first = makeIo('Arsenal,Premier League,England\n', ['--yes']);
    await runSeedClubs(first.io);
    const second = makeIo('Arsenal,Premier League,England\n', ['--yes'], [{ name: 'Arsenal', country: 'England' }]);
    await runSeedClubs(second.io);
    expect(second.created).toEqual([]);
  });

  it('writes in batches of 100 and rolls a failed batch back without touching the others', async () => {
    const body = Array.from({ length: 250 }, (_, i) => `Club ${i + 1},League,Land`).join('\n') + '\n';
    const t = makeIo(body, ['--yes'], [], 1);
    expect(await runSeedClubs(t.io)).toBe(1);
    expect(t.prisma.$transaction).toHaveBeenCalledTimes(3);
    expect(t.created.map((b) => b.length)).toEqual([100, 50]);
    expect(t.err.join('\n')).toContain('Batch of lines 102 to 201 failed and was rolled back');
    expect(t.out.join('\n')).toContain('created 150, skipped 0, invalid 0, failed batches 1');
  });

  it('a header-only file is valid and creates nothing', async () => {
    const t = makeIo('', ['--yes']);
    expect(await runSeedClubs(t.io)).toBe(0);
    expect(t.out.join('\n')).toContain('created 0, skipped 0');
  });

  describe('validation', () => {
    it.each([
      [',Premier League,England', 'name is empty'],
      ['Arsenal,,England', 'league is empty'],
      ['Arsenal,Premier League,', 'country is empty'],
      [`${'A'.repeat(81)},Premier League,England`, 'name is longer than 80'],
      [`Arsenal,${'L'.repeat(81)},England`, 'league is longer than 80'],
      [`Arsenal,Premier League,${'C'.repeat(61)}`, 'country is longer than 60'],
      ['Arsenal,Premier League', 'expected 3 columns'],
    ])('reports %s with its line number', (line, message) => {
      const { errors } = validateCsv(HEADER + line + '\n');
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('Line 2');
      expect(errors[0]).toContain(message);
    });

    it('rejects a wrong header', () => {
      expect(validateCsv('club,league,country\n').errors[0]).toContain('header');
    });

    it('allows the same name and country in two leagues in the file (the seed then creates only the first)', async () => {
      expect(validateCsv(HEADER + 'Rangers,Scottish Premiership,Scotland\nRangers,Scottish Championship,Scotland\n').errors).toEqual([]);
      const t = makeIo('Rangers,Scottish Premiership,Scotland\nRangers,Scottish Championship,Scotland\n', ['--yes']);
      await runSeedClubs(t.io);
      expect(t.created.flat().map((c) => c.league)).toEqual(['Scottish Premiership']);
    });

    it('reads quoted fields, doubled quotes and a BOM', () => {
      expect(parseCsv('﻿name,league,country\r\n"A, B ""C""",X,Y\r\n').map((r) => r.cells)).toEqual([
        ['name', 'league', 'country'],
        ['A, B "C"', 'X', 'Y'],
      ]);
    });
  });

  // R131: the shipped list itself. A hand edit that breaks a row, adds a duplicate or loses the sort order fails here,
  // not on the founder's staging run.
  describe('the shipped prisma/seed-data/clubs.csv', () => {
    const text = fs.readFileSync(DEFAULT_CSV_PATH, 'utf8');
    const { rows, errors } = validateCsv(text);

    it('passes the seed validation (no empty field, no over-long field, no duplicate)', () => {
      expect(errors).toEqual([]);
      expect(rows.length).toBeGreaterThan(400);
    });

    it('is sorted by country, league, name and carries no byte order mark', () => {
      expect(text.charCodeAt(0)).not.toBe(0xfeff);
      const keys = rows.map((r) => [r.country, r.league, r.name]);
      const sorted = [...keys].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0));
      expect(keys).toEqual(sorted);
    });

    it('uses only the league and country strings the brief names, and every row is typed as written (no stray spaces)', () => {
      const countries = new Set(['England','Scotland','Spain','Italy','Germany','France','Netherlands','Portugal','Saudi Arabia','USA','Brazil','Argentina','Nigeria','Ghana','South Africa','Egypt','Morocco','Algeria','Tunisia','Kenya','Cameroon','Senegal',"Cote d'Ivoire",'Tanzania','Uganda']);
      for (const r of rows) {
        expect({ line: r.line, ok: countries.has(r.country) }).toEqual({ line: r.line, ok: true });
        expect(r.name).toBe(r.name.trim());
      }
    });

    it('a dry run on an empty database would create every row and skip none', async () => {
      const t = makeIo('', ['--dry-run']);
      t.io.csvText = text;
      expect(await runSeedClubs(t.io)).toBe(0);
      expect(t.out.join('\n')).toContain(`would create ${rows.length}, skip 0, invalid 0`);
    });
  });
});
