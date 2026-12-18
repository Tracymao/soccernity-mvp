import * as fs from 'node:fs';
import * as path from 'node:path';

// TRN-4F1 (Decision Log #808, founder-decided 2026-12-07): "A tournament never finishes automatically, as a safety measure."
// A grep-style spec, so it fails the day any other code path writes `status: 'finished'` on a tournament: a job, a result that
// confirms the last match, a stage that finishes, a script, a migration, raw SQL. The ONLY writer is
// AdminTournamentsService.finish, which only POST admin/tournaments/:id/finish calls, and which only an admin or a superadmin
// reaches (admin-role-matrix.spec.ts). Specs and test support are skipped: they set a tournament up in the state they need.

const SRC = path.resolve(__dirname, '..', '..');
const API = path.resolve(SRC, '..');

function files(dir: string, accept: (f: string) => boolean, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) files(p, accept, out);
    else if (accept(p)) out.push(p);
  }
  return out;
}
const isProductionTs = (f: string) => f.endsWith('.ts') && !/\.spec\.ts$/.test(f) && !f.includes(`${path.sep}test-support${path.sep}`) && !f.endsWith('.d.ts');
const PRODUCTION = files(SRC, isProductionTs);
const read = (f: string) => fs.readFileSync(f, 'utf8');
const rel = (f: string) => path.relative(API, f).split(path.sep).join('/');

/** The text of every call `<x>.tournament.<method>( ... )` in `source`, with the parentheses balanced. */
function tournamentWrites(source: string): Array<{ method: string; args: string; line: number }> {
  const out: Array<{ method: string; args: string; line: number }> = [];
  const re = /\btournament\.(update|updateMany|upsert|create|createMany)\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) {
    let depth = 1;
    let i = re.lastIndex;
    while (i < source.length && depth > 0) {
      if (source[i] === '(') depth++;
      else if (source[i] === ')') depth--;
      i++;
    }
    out.push({ method: m[1], args: source.slice(re.lastIndex, i - 1), line: source.slice(0, m.index).split('\n').length });
  }
  return out;
}

describe('only one place writes status: finished on a tournament', () => {
  it('finds the production files and the tournament writes it is looking for (so a broken walker cannot pass by finding none)', () => {
    expect(PRODUCTION.length).toBeGreaterThan(300);
    const writes = PRODUCTION.flatMap((f) => tournamentWrites(read(f)).map((w) => ({ file: rel(f), ...w })));
    expect(writes.length).toBeGreaterThanOrEqual(7);
    expect(writes.some((w) => w.args.includes("'running'"))).toBe(true);
  });

  it('exactly one write on the tournament table mentions finished, and it is the guarded updateMany in AdminTournamentsService.finish', () => {
    const hits = PRODUCTION.flatMap((f) =>
      tournamentWrites(read(f))
        .filter((w) => /finished/i.test(w.args))
        .map((w) => ({ file: rel(f), method: w.method, args: w.args })),
    );
    expect(hits).toHaveLength(1);
    expect(hits[0].file).toBe('src/modules/admin-tournaments/admin-tournaments.service.ts');
    expect(hits[0].method).toBe('updateMany');
    // Guarded on the status it read, so a second racer is told rather than overwriting.
    expect(hits[0].args).toMatch(/where:\s*\{\s*id,\s*status:\s*'running'\s*\}/);
    expect(hits[0].args).toMatch(/status:\s*'finished'/);
  });

  it('that write sits inside the `finish` method and nowhere else in that file', () => {
    const source = read(path.join(SRC, 'modules', 'admin-tournaments', 'admin-tournaments.service.ts'));
    const start = source.indexOf('  async finish(');
    expect(start).toBeGreaterThan(0);
    const next = source.indexOf('\n  private async matchCounts(', start);
    expect(next).toBeGreaterThan(start);
    const outside = source.slice(0, start) + source.slice(next);
    expect(outside).not.toMatch(/status:\s*'finished'/);
  });

  it('no write on the tournament table takes its status from a variable (a status is always a literal, so this list is complete)', () => {
    for (const f of PRODUCTION) {
      for (const w of tournamentWrites(read(f))) {
        const dynamic = [...w.args.matchAll(/\bstatus:\s*([^,}\s][^,}]*)/g)].map((m) => m[1].trim()).filter((v) => !/^'[a-z_]+'$/.test(v) && !v.startsWith('{') && !v.startsWith("{ in"));
        expect({ file: rel(f), line: w.line, dynamic }).toEqual({ file: rel(f), line: w.line, dynamic: [] });
      }
    }
  });

  it('the tournament edit route cannot carry a status: the DTO has no status field and the service never assigns one', () => {
    const dto = read(path.join(SRC, 'modules', 'admin-tournaments', 'dto', 'tournament.dto.ts'));
    const updateDto = dto.slice(dto.indexOf('export class UpdateTournamentDto'));
    expect(updateDto.slice(0, updateDto.indexOf('\n}\n'))).not.toMatch(/\bstatus\b/);
    const service = read(path.join(SRC, 'modules', 'admin-tournaments', 'admin-tournaments.service.ts'));
    expect(service).not.toMatch(/\bdata\.status\b/);
  });

  it('finish has one caller: the controller route (nothing else calls it: no job, no hook, no other service)', () => {
    const callers = PRODUCTION.filter((f) => /\.finish\(/.test(read(f))).map(rel);
    expect(callers).toEqual(['src/modules/admin-tournaments/admin-tournaments.controller.ts']);
    // And no scheduled job or event listener sits in the tournament modules at all, except the one daily clean-up of the stored
    // age-proof documents. That file is named here on purpose; it is checked below to touch no tournament status.
    const ALLOWED_SCHEDULE = ['src/modules/tournaments/tournament-age-proof-sweep.service.ts'];
    for (const f of PRODUCTION.filter((x) => /modules\/(admin-)?tournaments\//.test(x.split(path.sep).join('/')))) {
      if (ALLOWED_SCHEDULE.includes(rel(f))) continue;
      expect({ file: rel(f), schedule: /@Cron\(|@Interval\(|@Timeout\(|@OnEvent\(/.test(read(f)) }).toEqual({ file: rel(f), schedule: false });
    }
    for (const file of ALLOWED_SCHEDULE) {
      const source = read(path.join(SRC, '..', file));
      expect({ file, writesATournament: /\btournament\.(update|updateMany|upsert)\b/.test(source) }).toEqual({ file, writesATournament: false });
      expect({ file, mentionsFinished: /status:\s*'finished'/.test(source) }).toEqual({ file, mentionsFinished: false });
    }
  });

  it('no raw SQL, script or migration sets a tournament to finished', () => {
    for (const f of PRODUCTION) {
      expect({ file: rel(f), rawTournamentSql: /\bUPDATE\s+"?Tournament"?\b/i.test(read(f)) }).toEqual({ file: rel(f), rawTournamentSql: false });
    }
    const migrations = files(path.join(API, 'prisma'), (f) => f.endsWith('.sql') || (f.endsWith('.ts') && !f.endsWith('.d.ts')));
    expect(migrations.length).toBeGreaterThan(10);
    for (const f of migrations) {
      expect({ file: rel(f), rawTournamentSql: /\bUPDATE\s+"?Tournament"?\b/i.test(read(f)) }).toEqual({ file: rel(f), rawTournamentSql: false });
    }
  });

  it('the audit action exists and the finish route is the only thing that writes it', () => {
    const writers = PRODUCTION.filter((f) => /ACTIONS\.TOURNAMENT_FINISHED|ADMIN_ACTION_LOG_ACTIONS\.TOURNAMENT_FINISHED|'tournament\.finished'/.test(read(f)) && !f.endsWith('admin-action-log.constants.ts')).map(rel);
    expect(writers).toEqual(['src/modules/admin-tournaments/admin-tournaments.service.ts']);
  });
});
