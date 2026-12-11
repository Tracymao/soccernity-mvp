// Decision Log #904: the migration step that matches each existing free-text Preferred Club to
// a catalogue club. There is no database in the unit run, so this pins the rules the SQL must
// keep (exact name, ignoring case and surrounding spaces, never guess on a shared name, never
// touch or delete the legacy text) by reading the migration file, and mirrors the matching rule
// in plain code on sample data so the intent is executable. The SQL itself is not run here.
import { readFileSync } from 'fs';
import { join } from 'path';

const SQL = readFileSync(join(__dirname, '../../../prisma/migrations/20261214120000_user_preferred_club_id/migration.sql'), 'utf8');
const code = SQL.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');

type Club = { id: string; name: string };
// The rule the UPDATE implements.
function match(text: string | null, clubs: Club[]): string | null {
  if (text === null) return null;
  const key = text.trim().toLowerCase();
  const hits = clubs.filter((c) => c.name.trim().toLowerCase() === key);
  return hits.length === 1 ? hits[0].id : null;
}

describe('preferred club migration (Decision Log #904)', () => {
  it('adds a nullable FK to ClubPage that sets null when the club is deleted, and drops nothing', () => {
    expect(code).toMatch(/ADD COLUMN "preferredClubId" TEXT;/);
    expect(code).toMatch(/FOREIGN KEY \("preferredClubId"\) REFERENCES "ClubPage"\("id"\) ON DELETE SET NULL/);
    expect(code).not.toMatch(/DROP COLUMN|DROP TABLE|DELETE FROM/i);
    expect(code).not.toMatch(/SET\s+"preferredClub"\s*=/);
  });

  it('matches by exact name, ignoring case and surrounding spaces, only where unambiguous', () => {
    expect(code).toMatch(/lower\(btrim\("name"\)\)/);
    expect(code).toMatch(/lower\(btrim\(u\."preferredClub"\)\) = m\.key/);
    expect(code).toMatch(/HAVING count\(\*\) = 1/);
    expect(code).toMatch(/u\."preferredClubId" IS NULL/);
  });

  it('the matching rule on sample data', () => {
    const clubs: Club[] = [
      { id: 'a', name: 'Ikoyi Rovers' },
      { id: 'b', name: 'Dock Street FC' },
      { id: 'c', name: 'Twin FC' },
      { id: 'd', name: 'twin fc ' },
    ];
    expect(match('Ikoyi Rovers', clubs)).toBe('a');
    expect(match('  ikoyi ROVERS ', clubs)).toBe('a');
    expect(match('Ikoyi', clubs)).toBeNull(); // not an exact name
    expect(match('Some Local Side', clubs)).toBeNull(); // stays as legacy text
    expect(match('Twin FC', clubs)).toBeNull(); // two catalogue clubs share it: not guessed
    expect(match(null, clubs)).toBeNull();
  });
});
