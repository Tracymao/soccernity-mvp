import { ageProofFileIdOf, ageProofItemIdOf, ageProofKey, ageProofPlayerIdOf, ageProofProtectionIdsOf, checkAgeProofFile, deleteAgeProofObjects, removeAgeProofFiles, isDecodableAgeProofImage, isLegacyPdfKey, servedTypeOf, sniffAgeProofType } from './tournament-age-proof-file.util';
import { A_PDF, DAMAGED_JPEG, DAMAGED_PNG, GOOD_JPEG, GOOD_PNG, GOOD_WEBP } from './tournament-age-proof.fixtures';
import { AGE_PROOF_MAX_BYTES } from './tournament-player.constants';
import { isPublicPrefix } from '../../storage/storage-prefixes';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WEBPVP8 ')]);
const PDF = A_PDF;

describe('age-proof file type by signature (TRN-3A)', () => {
  it.each([
    ['jpeg', JPEG, 'image/jpeg'],
    ['png', PNG, 'image/png'],
    ['webp', WEBP, 'image/webp'],
  ])('accepts a real %s by its first bytes', (_n, buf, type) => {
    expect(sniffAgeProofType(buf)).toBe(type);
    expect(checkAgeProofFile({ buffer: buf })).toBe(type);
  });

  it('ignores the declared type and the file name entirely', () => {
    expect(checkAgeProofFile({ buffer: Buffer.from('<html>not an image</html>'), mimetype: 'image/jpeg', originalname: 'a.jpg' } as never)).toBeNull();
    expect(checkAgeProofFile({ buffer: PDF, mimetype: 'image/png', originalname: 'a.png' } as never)).toBeNull();
  });

  it.each([
    ['a pdf (TRN-4N)', PDF],
    ['gif', Buffer.from('GIF89a......')],
    ['svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ['zip', Buffer.from([0x50, 0x4b, 3, 4, 0, 0])],
    ['exe', Buffer.from('MZ......')],
    ['a RIFF that is not webp', Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WAVEfmt ')])],
    ['empty', Buffer.alloc(0)],
  ])('refuses %s', (_n, buf) => {
    expect(checkAgeProofFile({ buffer: buf })).toBeNull();
  });

  it('refuses a missing file and a file over 5 MB, and accepts one of exactly 5 MB', () => {
    const exact = Buffer.concat([JPEG, Buffer.alloc(AGE_PROOF_MAX_BYTES - JPEG.length)]);
    expect(checkAgeProofFile(undefined)).toBeNull();
    expect(AGE_PROOF_MAX_BYTES).toBe(5 * 1024 * 1024);
    expect(checkAgeProofFile({ buffer: exact })).toBe('image/jpeg');
    expect(checkAgeProofFile({ buffer: Buffer.concat([exact, Buffer.alloc(1)]) })).toBeNull();
  });
});

describe('age-proof keys (TRN-3A)', () => {
  it('are private, built from the registration id and a random id, and never public', () => {
    const k = ageProofKey('player-1', 'image/png');
    expect(k).toMatch(/^tournament-age-proof\/player-1\/[0-9a-f-]{36}\.png$/);
    expect(isPublicPrefix(k)).toBe(false);
    expect(ageProofKey('player-1', 'image/png')).not.toBe(k);
  });
  it('are served with the type we wrote, from the extension', () => {
    expect(servedTypeOf(ageProofKey('p', 'image/png'))).toBe('image/png');
    expect(servedTypeOf(ageProofKey('p', 'image/jpeg'))).toBe('image/jpeg');
    expect(servedTypeOf('tournament-age-proof/p/x.exe')).toBeNull();
  });
  it('a legacy PDF key is recognised but never served (TRN-4N)', () => {
    expect(isLegacyPdfKey('tournament-age-proof/p/x.pdf')).toBe(true);
    expect(isLegacyPdfKey('tournament-age-proof/p/x.png')).toBe(false);
    expect(servedTypeOf('tournament-age-proof/p/x.pdf')).toBeNull();
  });
});

// TRN-3D1: the evidence rule's two tables, with no record in them (nothing is set aside).
const NO_RECORDS = {
  db: { suspectedIllegalMedia: { findMany: jest.fn().mockResolvedValue([]) }, postMediaDeferredDeletion: { createMany: jest.fn() } } as never,
  now: new Date('2026-12-06T00:00:00Z'),
};

describe('deleteAgeProofObjects (TRN-3A)', () => {
  it('deletes each key, skips empty ones, and logs a failure without the key', async () => {
    const storage = { delete: jest.fn().mockRejectedValueOnce(new Error('tournament-age-proof/secret-key')).mockResolvedValue(undefined) };
    const logger = { warn: jest.fn() };
    await deleteAgeProofObjects(storage, logger, ['tournament-age-proof/a/b.pdf', null, undefined, 'tournament-age-proof/c/d.pdf'], NO_RECORDS);
    expect(storage.delete).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logger.warn.mock.calls)).not.toMatch(/tournament-age-proof|secret-key/);
  });
});

// TRN-3D1: the evidence rule. A file with a live set-aside record is kept and its deletion deferred; everything else is
// deleted as before; and if the rule cannot be read, nothing is deleted.
describe('deleteAgeProofObjects and the set-aside hold (TRN-3D1)', () => {
  const NOW = new Date('2026-12-06T00:00:00Z');
  const HELD = 'tournament-age-proof/held-player/a.pdf';
  const FREE = 'tournament-age-proof/free-player/b.pdf';
  function build(findMany: jest.Mock) {
    const createMany = jest.fn();
    const storage = { delete: jest.fn().mockResolvedValue(undefined) };
    const logger = { warn: jest.fn() };
    const db = { suspectedIllegalMedia: { findMany }, postMediaDeferredDeletion: { createMany } } as never;
    return { storage, logger, createMany, evidence: { db, now: NOW } };
  }
  // Answers like the real rule: the lookup is by registration id, and protects while set_aside or before preserveUntil.
  const protectedBy = (ids: string[]) =>
    jest.fn(async ({ where }: any) => (where.mediaId?.in ?? []).filter((id: string) => ids.includes(id)).map((id: string) => ({ mediaId: id, uploaderId: 'u-held' })));

  it('keeps a protected file, records a deferral for it, and deletes the unprotected one', async () => {
    const t = build(protectedBy(['held-player']));
    await deleteAgeProofObjects(t.storage, t.logger, [HELD, FREE], t.evidence);
    expect(t.storage.delete.mock.calls.map((c) => c[0])).toEqual([FREE]);
    expect(t.createMany).toHaveBeenCalledWith({
      data: [{ objectKey: HELD, mediaId: 'held-player', uploaderId: 'u-held', postId: null }],
      skipDuplicates: true,
    });
  });

  it('asks the existing rule by the document id and the registration id, with the clock it was given', async () => {
    const findMany = protectedBy([]);
    const t = build(findMany);
    await deleteAgeProofObjects(t.storage, t.logger, [HELD], t.evidence);
    expect(findMany).toHaveBeenCalledWith({
      where: { mediaId: { in: ['held-player:a', 'held-player'] }, OR: [{ status: 'set_aside' }, { preserveUntil: { gt: NOW } }] },
      select: { mediaId: true },
    });
    expect(t.createMany).not.toHaveBeenCalled();
    expect(t.storage.delete).toHaveBeenCalledWith(HELD);
  });

  it('fails closed: if the rule cannot be read nothing is deleted, and the log carries no key', async () => {
    const t = build(jest.fn().mockRejectedValue(new Error('read failed tournament-age-proof/secret')));
    await deleteAgeProofObjects(t.storage, t.logger, [HELD, FREE], t.evidence);
    expect(t.storage.delete).not.toHaveBeenCalled();
    expect(JSON.stringify(t.logger.warn.mock.calls)).not.toMatch(/tournament-age-proof|secret/);
  });

  it('asks nothing for no keys, and does not touch the store without one', async () => {
    const findMany = protectedBy([]);
    const t = build(findMany);
    await deleteAgeProofObjects(t.storage, t.logger, [null, undefined], t.evidence);
    await deleteAgeProofObjects(undefined, t.logger, [HELD], t.evidence);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('a record kept under the document id holds that document only, and its deferral names that id', async () => {
    const SECOND = 'tournament-age-proof/held-player/z.jpg';
    const t = build(protectedBy(['held-player:a']));
    const out = await deleteAgeProofObjects(t.storage, t.logger, [HELD, SECOND], t.evidence);
    expect(out).toEqual({ removed: [SECOND], deferred: [HELD], failed: [] });
    expect(t.createMany).toHaveBeenCalledWith({
      data: [{ objectKey: HELD, mediaId: 'held-player:a', uploaderId: 'u-held', postId: null }],
      skipDuplicates: true,
    });
  });

  it('a record kept under the registration id (the older form) holds every file of that registration', async () => {
    const SECOND = 'tournament-age-proof/held-player/z.jpg';
    const t = build(protectedBy(['held-player']));
    const out = await deleteAgeProofObjects(t.storage, t.logger, [HELD, SECOND, FREE], t.evidence);
    expect(out).toEqual({ removed: [FREE], deferred: [HELD, SECOND], failed: [] });
    expect(t.storage.delete.mock.calls.map((c) => c[0])).toEqual([FREE]);
  });

  it('reports each key as removed, deferred or failed; a failed delete is the only one a caller must keep a pointer for', async () => {
    const t = build(protectedBy(['held-player']));
    t.storage.delete.mockRejectedValueOnce(new Error('down'));
    const out = await deleteAgeProofObjects(t.storage, t.logger, [HELD, FREE], t.evidence);
    expect(out).toEqual({ removed: [], deferred: [HELD], failed: [FREE] });
  });

  it('with no store, or an unreadable rule, every key is reported failed', async () => {
    const t = build(protectedBy([]));
    expect(await deleteAgeProofObjects(undefined, t.logger, [HELD], t.evidence)).toEqual({ removed: [], deferred: [], failed: [HELD] });
    const broken = build(jest.fn().mockRejectedValue(new Error('x')));
    expect(await deleteAgeProofObjects(broken.storage, broken.logger, [HELD, FREE], broken.evidence)).toEqual({
      removed: [],
      deferred: [],
      failed: [HELD, FREE],
    });
  });

  it('reads the registration id from a key of the shape this code writes, and from nothing else', () => {
    expect(ageProofPlayerIdOf(ageProofKey('player-1', 'image/png'))).toBe('player-1');
    for (const k of ['private-media/u/m.jpg', 'tournament-age-proof/only-two', 'tournament-age-proof/a/b/c.pdf', 'tournament-age-proof//x.pdf', '']) {
      expect(ageProofPlayerIdOf(k)).toBeNull();
    }
  });
});

describe('age-proof document ids', () => {
  it('the document id is the file name without its extension, and the item id adds the registration id', () => {
    expect(ageProofFileIdOf('tournament-age-proof/p1/abc-123.jpg')).toBe('abc-123');
    expect(ageProofItemIdOf('tournament-age-proof/p1/abc-123.jpg')).toBe('p1:abc-123');
    expect(ageProofProtectionIdsOf('tournament-age-proof/p1/abc-123.jpg')).toEqual(['p1:abc-123', 'p1']);
  });
  it('two documents of one registration get different ids, so a second one is never blocked by the first', () => {
    expect(ageProofItemIdOf('tournament-age-proof/p1/a.jpg')).not.toBe(ageProofItemIdOf('tournament-age-proof/p1/b.jpg'));
  });
  it('a key of any other shape has no id', () => {
    for (const k of ['private-media/u/m.jpg', 'tournament-age-proof/only-two', 'tournament-age-proof/a/b/c.pdf', '']) {
      expect(ageProofFileIdOf(k)).toBeNull();
      expect(ageProofItemIdOf(k)).toBeNull();
      expect(ageProofProtectionIdsOf(k)).toEqual([]);
    }
  });
});

describe('removeAgeProofFiles: the file first, the pointer after', () => {
  const GONE = 'tournament-age-proof/p1/gone.jpg';
  const STUCK = 'tournament-age-proof/p2/stuck.jpg';
  const HOLD = 'tournament-age-proof/p3/hold.jpg';
  function build(updateMany = jest.fn().mockResolvedValue({ count: 1 })) {
    const storage = {
      delete: jest.fn(async (k: string) => {
        if (k === STUCK) throw new Error('down');
      }),
    };
    const logger = { warn: jest.fn() };
    const findMany = jest.fn(async ({ where }: any) => (where.mediaId?.in ?? []).filter((id: string) => id === 'p3:hold').map((id: string) => ({ mediaId: id, uploaderId: 'u' })));
    const db = {
      suspectedIllegalMedia: { findMany },
      postMediaDeferredDeletion: { createMany: jest.fn() },
      tournamentPlayer: { updateMany },
    } as never;
    return { storage, logger, updateMany, evidence: { db, now: new Date('2026-12-06T00:00:00Z') } };
  }

  it('clears the pointer only for files that are gone or handed to the deferred job, never for one that failed', async () => {
    const t = build();
    const out = await removeAgeProofFiles(t.storage, t.logger, [GONE, STUCK, HOLD], t.evidence);
    expect(out).toEqual({ removed: [GONE], deferred: [HOLD], failed: [STUCK] });
    expect(t.updateMany).toHaveBeenCalledTimes(1);
    expect(t.updateMany).toHaveBeenCalledWith({ where: { ageProofKey: { in: [GONE, HOLD] } }, data: { ageProofKey: null } });
  });

  it('writes nothing when every delete failed', async () => {
    const t = build();
    await removeAgeProofFiles(t.storage, t.logger, [STUCK], t.evidence);
    expect(t.updateMany).not.toHaveBeenCalled();
  });

  it('deletes before it clears, in that order', async () => {
    const t = build();
    const order: string[] = [];
    t.storage.delete.mockImplementation(async () => {
      order.push('delete');
    });
    t.updateMany.mockImplementation(async () => {
      order.push('clear');
      return { count: 1 };
    });
    await removeAgeProofFiles(t.storage, t.logger, [GONE], t.evidence);
    expect(order).toEqual(['delete', 'clear']);
  });

  it('a pointer that cannot be cleared is logged without the key and does not fail the caller', async () => {
    const t = build(jest.fn().mockRejectedValue(new Error('db down tournament-age-proof/p1')));
    await expect(removeAgeProofFiles(t.storage, t.logger, [GONE], t.evidence)).resolves.toMatchObject({ removed: [GONE] });
    expect(t.logger.warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(t.logger.warn.mock.calls)).not.toMatch(/tournament-age-proof|p1/);
  });

  it('with no store nothing is deleted and no pointer is cleared', async () => {
    const t = build();
    const out = await removeAgeProofFiles(undefined, t.logger, [GONE], t.evidence);
    expect(out.failed).toEqual([GONE]);
    expect(t.updateMany).not.toHaveBeenCalled();
  });
});

describe('age-proof image must decode (TRN-4N)', () => {
  it.each([
    ['jpeg', GOOD_JPEG],
    ['png', GOOD_PNG],
    ['webp', GOOD_WEBP],
  ])('accepts a good %s', async (_n, buf) => {
    expect(sniffAgeProofType(buf)).not.toBeNull();
    expect(await isDecodableAgeProofImage(buf)).toBe(true);
  });
  it.each([
    ['png', DAMAGED_PNG],
    ['jpeg', DAMAGED_JPEG],
    ['a bare signature', JPEG],
  ])('refuses a damaged %s that has a good signature', async (_n, buf) => {
    expect(sniffAgeProofType(buf)).not.toBeNull();
    expect(await isDecodableAgeProofImage(buf)).toBe(false);
  });
});
