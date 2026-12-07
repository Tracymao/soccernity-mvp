import { readFileSync } from 'fs';
import { join } from 'path';

// TRN-4B (the brief's guard). Nothing about a tournament's shape is a rule: no number of teams, groups, qualifiers or points, and no
// points system, is written into the code. The defaults live in tournament-stage.constants.ts and nowhere else. This spec fails if a
// literal 3, 4, 5 or 20 appears as a count or a points value in the files TRN-4B added (comments, strings and regular expressions are
// ignored: a number inside a message or a pattern is not a rule).

const FILES = [
  'tournaments/tournament-fixtures.ts',
  'tournaments/tournament-standings.ts',
  'tournaments/tournament-standings.view.ts',
  'tournaments/tournament-standings.service.ts',
  'tournaments/tournament-tie.ts',
  'tournaments/tournament-progression.ts',
  'tournaments/tournament-schedule.ts',
  'tournaments/tournament-stage-settings.ts',
  'tournaments/tournament-stage.query.ts',
  'tournaments/tournament-bracket-progress.ts',
  'tournaments/tournament-seeded-random.ts',
  'tournaments/tournament-fixture.constants.ts',
  'tournaments/public-tournament-standings.service.ts',
  'tournaments/public-tournament-standings.controller.ts',
  'tournaments/dto/tournament-fixtures.dto.ts',
  'admin-tournaments/admin-tournament-fixtures.service.ts',
  'admin-tournaments/admin-tournament-fixtures.controller.ts',
  'admin-tournaments/admin-tournaments.service.ts',
  'admin-tournaments/dto/tournament.dto.ts',
];
const BANNED = /(?<![\w.{$])(3|4|5|20)(?![\w.}])/;

function code(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1')
    .replace(/\/(?![*/])(?:[^/\\\n[]|\\.|\[[^\]\\]*(?:\\.[^\]\\]*)*\])+\/[a-z]*/g, (m) => (/\\[dsw]|\{\d/.test(m) ? '""' : m))
    .replace(/'(?:\\.|[^'\\\n])*'/g, '""')
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""')
    .replace(/`(?:\\.|[^`\\])*`/g, '""');
}

describe('no tournament shape is written into the code', () => {
  it.each(FILES)('%s has no literal 3, 4, 5 or 20 as a count or a points value', (file) => {
    const lines = code(readFileSync(join(__dirname, '..', file), 'utf8')).split('\n');
    const hits = lines.map((l, i) => ({ line: i + 1, text: l.trim() })).filter((l) => BANNED.test(l.text));
    expect(hits).toEqual([]);
  });

  it('the guard can fail: it finds a literal in code, and ignores one in a string, a comment or a pattern', () => {
    expect(BANNED.test(code('const groups = 4;'))).toBe(true);
    expect(BANNED.test(code('pointsWin: 3,'))).toBe(true);
    expect(BANNED.test(code('items.slice(0, 20)'))).toBe(true);
    expect(BANNED.test(code("const m = 'a 4-team knockout'; // 5 groups\n/* 20 */"))).toBe(false);
    expect(BANNED.test(code('const DAY = /^\\d{4}-\\d{2}$/;'))).toBe(false);
  });

  it('the defaults really are in the constants file', () => {
    const constants = readFileSync(join(__dirname, 'tournament-stage.constants.ts'), 'utf8');
    for (const name of ['groupSize', 'qualifiersPerGroup', 'pointsWin', 'pointsDraw', 'pointsLoss', 'walkoverScore', 'tieBreakers', 'seedingMode']) {
      expect(constants).toMatch(new RegExp(`${name}\\s*:`));
    }
  });
});
