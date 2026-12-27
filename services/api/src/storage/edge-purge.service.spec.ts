import { PrismaService } from '../prisma/prisma.service';
import { edgePurgeProblem, edgePurgeSettings, publicMediaBase, realValue } from './edge-purge.config';
import { EdgePurgeService } from './edge-purge.service';

// Decision Log #945. The queue writer, and the settings every part reads the same way.
describe('EdgePurgeService.record', () => {
  // A table that honours "skipDuplicates" the way INSERT ... ON CONFLICT DO NOTHING does on the unique url.
  function fakePrisma() {
    const rows = new Map<string, { url: string }>();
    const createMany = jest.fn(async ({ data, skipDuplicates }: { data: { url: string }[]; skipDuplicates?: boolean }) => {
      let count = 0;
      for (const d of data) {
        if (rows.has(d.url)) {
          if (!skipDuplicates) throw Object.assign(new Error('unique'), { code: 'P2002' });
          continue;
        }
        rows.set(d.url, d);
        count++;
      }
      return { count };
    });
    return { rows, createMany, prisma: { edgePurgeRequest: { createMany } } as unknown as PrismaService };
  }

  it('stores the address', async () => {
    const { rows, prisma } = fakePrisma();
    await new EdgePurgeService(prisma).record('https://media.soccernity.com/post-media/u1/a.jpg');
    expect([...rows.keys()]).toEqual(['https://media.soccernity.com/post-media/u1/a.jpg']);
  });

  it('records the same address twice as one row, without an error', async () => {
    const { rows, createMany, prisma } = fakePrisma();
    const q = new EdgePurgeService(prisma);
    await q.record('https://media.soccernity.com/post-media/u1/a.jpg');
    await expect(q.record('https://media.soccernity.com/post-media/u1/a.jpg')).resolves.toBeUndefined();
    expect(rows.size).toBe(1);
    expect(createMany).toHaveBeenCalledWith({ data: [{ url: 'https://media.soccernity.com/post-media/u1/a.jpg' }], skipDuplicates: true });
  });

  it('keeps different addresses as different rows', async () => {
    const { rows, prisma } = fakePrisma();
    const q = new EdgePurgeService(prisma);
    await q.record('https://media.soccernity.com/post-media/u1/a.jpg');
    await q.record('https://media.soccernity.com/post-media/u1/b.jpg');
    expect(rows.size).toBe(2);
  });

  it('lets a database error out (S3StorageService is what catches it)', async () => {
    const prisma = { edgePurgeRequest: { createMany: jest.fn().mockRejectedValue(new Error('down')) } } as unknown as PrismaService;
    await expect(new EdgePurgeService(prisma).record('https://media.soccernity.com/post-media/u1/a.jpg')).rejects.toThrow('down');
  });
});

describe('edge purge settings', () => {
  const good = { S3_PUBLIC_BASE_URL: 'https://media.soccernity.com', EDGE_PURGE_ZONE_ID: 'zone-1', EDGE_PURGE_API_TOKEN: 'token-1' };

  it('realValue trims, and refuses blank and placeholders', () => {
    expect(realValue(' abc ')).toBe('abc');
    for (const v of [undefined, '', '   ', 'replace-me', 'Replace-Me', 'replace-me-please', 'changeme', 'change-me', 'your-token', 'example', 'secret']) expect(realValue(v)).toBeNull();
  });

  it('publicMediaBase is the address without trailing slashes, or null', () => {
    expect(publicMediaBase(good)).toBe('https://media.soccernity.com');
    expect(publicMediaBase({ S3_PUBLIC_BASE_URL: ' https://media.soccernity.com/// ' })).toBe('https://media.soccernity.com');
    for (const v of [undefined, '', '  ', 'replace-me']) expect(publicMediaBase({ S3_PUBLIC_BASE_URL: v })).toBeNull();
  });

  it('edgePurgeSettings needs BOTH values (either one missing means off)', () => {
    expect(edgePurgeSettings(good)).toEqual({ zoneId: 'zone-1', apiToken: 'token-1' });
    expect(edgePurgeSettings({ ...good, EDGE_PURGE_ZONE_ID: undefined })).toBeNull();
    expect(edgePurgeSettings({ ...good, EDGE_PURGE_API_TOKEN: undefined })).toBeNull();
    expect(edgePurgeSettings({ ...good, EDGE_PURGE_API_TOKEN: 'replace-me' })).toBeNull();
    expect(edgePurgeSettings({})).toBeNull();
  });

  it('edgePurgeProblem: a sentence only when a real media address has no purge settings, and never a value in it', () => {
    expect(edgePurgeProblem(good)).toBeNull();
    expect(edgePurgeProblem({})).toBeNull();
    expect(edgePurgeProblem({ S3_PUBLIC_BASE_URL: 'replace-me' })).toBeNull();
    expect(edgePurgeProblem({ S3_PUBLIC_BASE_URL: '' })).toBeNull();
    const problem = edgePurgeProblem({ ...good, EDGE_PURGE_API_TOKEN: undefined });
    expect(problem).toMatch(/EDGE_PURGE_ZONE_ID and EDGE_PURGE_API_TOKEN must be set/);
    expect(problem).not.toContain('media.soccernity.com');
    expect(problem).not.toContain('zone-1');
  });
});
