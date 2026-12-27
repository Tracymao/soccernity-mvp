import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { GUARDIAN_APPROVAL_STATEMENTS } from '../tournaments/tournament-player.constants';
import {
  CONSENT_EVENTS,
  CONSENT_KINDS,
  CONSENT_WORDING_VERSION,
  NO_ASK_AGAIN_DAYS,
  TOURNAMENT_STATEMENTS_HASH,
} from './guardian-consent-history.constants';
import { guardianSaidNoRecently, hashLinkToken, recordConsentEvent, rosterSubjectId } from './guardian-consent-history';
import { guardianLinkToken } from './link-token.util';

// The guardian consent history is append only. Nothing in the application updates or deletes a row: this spec reads the
// source and fails if any file other than a spec does.

const SRC = join(__dirname, '..', '..');
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

describe('the guardian consent history has no update or delete path', () => {
  it('no non-spec source file calls update, updateMany, upsert, delete or deleteMany on it', () => {
    const offenders = walk(SRC)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
      .filter((f) => /guardianConsentEvent\s*\.\s*(update|updateMany|upsert|delete|deleteMany)\b/.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(SRC.length + 1));
    expect(offenders).toEqual([]);
  });

  it('it is written only through recordConsentEvent (one create call in the whole source)', () => {
    const writers = walk(SRC)
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
      .filter((f) => /guardianConsentEvent\s*\.\s*(create|createMany)\b/.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(SRC.length + 1));
    expect(writers).toEqual([join('modules', 'guardian-consent-history', 'guardian-consent-history.ts')]);
  });

  it('the table has no relation to User and no personal column', () => {
    const schema = readFileSync(join(SRC, '..', 'prisma', 'schema.prisma'), 'utf8');
    const model = /model GuardianConsentEvent \{([^}]*)\}/.exec(schema)?.[1] ?? '';
    const columns = model
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('//') && !l.startsWith('@@'))
      .map((l) => l.split(/\s+/)[0]);
    expect(columns).toEqual(['id', 'kind', 'subjectId', 'event', 'wordingVersion', 'tokenHash', 'createdAt']);
    expect(model).not.toMatch(/@relation/);
  });
});

describe('wording versions', () => {
  it('every kind has a version', () => {
    expect(Object.keys(CONSENT_WORDING_VERSION).sort()).toEqual([...CONSENT_KINDS].sort());
    for (const v of Object.values(CONSENT_WORDING_VERSION)) expect(v).toMatch(/-v\d+$/);
  });

  // TRIPWIRE. The tournament guardian page and emails show GUARDIAN_APPROVAL_STATEMENTS. When this fails, bump
  // CONSENT_WORDING_VERSION.tournament_player if the change alters what the guardian is told or agrees to, and update
  // TOURNAMENT_STATEMENTS_HASH in the same PR (a typo fix needs only the hash).
  it('the statements a tournament guardian is shown are the ones the recorded version describes', () => {
    const hash = createHash('sha256').update(GUARDIAN_APPROVAL_STATEMENTS.join('\n')).digest('hex');
    expect(hash).toBe(TOURNAMENT_STATEMENTS_HASH);
  });
});

describe('recordConsentEvent and the helpers', () => {
  it('hashes the whole token and never stores it; no token is a null hash', () => {
    expect(hashLinkToken('a.b')).toMatch(/^[0-9a-f]{64}$/);
    expect(hashLinkToken('a.b')).not.toContain('a.b');
    expect(hashLinkToken('a.b')).not.toBe(hashLinkToken('a.c'));
    expect(hashLinkToken(null)).toBeNull();
    expect(hashLinkToken('')).toBeNull();
  });

  it('writes kind, subject, event, the wording version and the token hash, on the client it is given', async () => {
    const create = jest.fn().mockResolvedValue({});
    const at = new Date('2026-12-01T10:00:00Z');
    await recordConsentEvent({ guardianConsentEvent: { create } } as never, { kind: 'roster', subjectId: rosterSubjectId('t', 'u'), event: 'declined', token: 'x.y', at });
    expect(create).toHaveBeenCalledWith({
      data: { kind: 'roster', subjectId: 't:u', event: 'declined', wordingVersion: 'roster-v1', tokenHash: hashLinkToken('x.y'), createdAt: at },
    });
  });

  it('guardianSaidNoRecently looks only at a decline or withdrawal inside the last 30 days', async () => {
    const findFirst = jest.fn().mockResolvedValue({ id: 'e' });
    const now = new Date('2026-12-31T00:00:00Z');
    await expect(guardianSaidNoRecently({ guardianConsentEvent: { findFirst } } as never, 'talents', 'p1', now)).resolves.toBe(true);
    const where = findFirst.mock.calls[0][0].where;
    expect(where).toMatchObject({ kind: 'talents', subjectId: 'p1', event: { in: ['declined', 'withdrawn'] } });
    expect(where.createdAt.gt).toEqual(new Date(now.getTime() - NO_ASK_AGAIN_DAYS * 24 * 60 * 60 * 1000));
    findFirst.mockResolvedValue(null);
    await expect(guardianSaidNoRecently({ guardianConsentEvent: { findFirst } } as never, 'talents', 'p1', now)).resolves.toBe(false);
  });

  it('knows the five events and three kinds the table allows', () => {
    expect([...CONSENT_EVENTS]).toEqual(['requested', 'given', 'declined', 'withdrawn', 'cancelled']);
    expect([...CONSENT_KINDS]).toEqual(['tournament_player', 'roster', 'talents']);
  });
});

describe('guardianLinkToken (the header, then ?token=)', () => {
  it('prefers the header, falls back to the query, and is empty for neither', () => {
    expect(guardianLinkToken(' h.t ', 'q.t')).toBe('h.t');
    expect(guardianLinkToken(undefined, 'q.t')).toBe('q.t');
    expect(guardianLinkToken('', 'q.t')).toBe('q.t');
    expect(guardianLinkToken(['h.t'], undefined)).toBe('h.t');
    expect(guardianLinkToken(undefined, undefined)).toBe('');
    expect(guardianLinkToken(undefined, ['a', 'b'])).toBe('');
  });
});
