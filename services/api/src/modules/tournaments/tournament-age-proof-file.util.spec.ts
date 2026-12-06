import { ageProofKey, checkAgeProofFile, deleteAgeProofObjects, servedTypeOf, sniffAgeProofType } from './tournament-age-proof-file.util';
import { AGE_PROOF_MAX_BYTES } from './tournament-player.constants';
import { isPublicPrefix } from '../../storage/storage-prefixes';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WEBPVP8 ')]);
const PDF = Buffer.from('%PDF-1.7\n');

describe('age-proof file type by signature (TRN-3A)', () => {
  it.each([
    ['jpeg', JPEG, 'image/jpeg'],
    ['png', PNG, 'image/png'],
    ['webp', WEBP, 'image/webp'],
    ['pdf', PDF, 'application/pdf'],
  ])('accepts a real %s by its first bytes', (_n, buf, type) => {
    expect(sniffAgeProofType(buf)).toBe(type);
    expect(checkAgeProofFile({ buffer: buf })).toBe(type);
  });

  it('ignores the declared type and the file name entirely', () => {
    expect(checkAgeProofFile({ buffer: Buffer.from('<html>not an image</html>'), mimetype: 'image/jpeg', originalname: 'a.jpg' } as never)).toBeNull();
    expect(checkAgeProofFile({ buffer: PDF, mimetype: 'image/png', originalname: 'a.png' } as never)).toBe('application/pdf');
  });

  it.each([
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
    expect(checkAgeProofFile(undefined)).toBeNull();
    expect(AGE_PROOF_MAX_BYTES).toBe(5 * 1024 * 1024);
    expect(checkAgeProofFile({ buffer: Buffer.concat([PDF, Buffer.alloc(AGE_PROOF_MAX_BYTES - PDF.length)]) })).toBe('application/pdf');
    expect(checkAgeProofFile({ buffer: Buffer.concat([PDF, Buffer.alloc(AGE_PROOF_MAX_BYTES - PDF.length + 1)]) })).toBeNull();
  });
});

describe('age-proof keys (TRN-3A)', () => {
  it('are private, built from the registration id and a random id, and never public', () => {
    const k = ageProofKey('player-1', 'application/pdf');
    expect(k).toMatch(/^tournament-age-proof\/player-1\/[0-9a-f-]{36}\.pdf$/);
    expect(isPublicPrefix(k)).toBe(false);
    expect(ageProofKey('player-1', 'application/pdf')).not.toBe(k);
  });
  it('are served with the type we wrote, from the extension', () => {
    expect(servedTypeOf(ageProofKey('p', 'image/png'))).toBe('image/png');
    expect(servedTypeOf(ageProofKey('p', 'image/jpeg'))).toBe('image/jpeg');
    expect(servedTypeOf('tournament-age-proof/p/x.exe')).toBeNull();
  });
});

describe('deleteAgeProofObjects (TRN-3A)', () => {
  it('deletes each key, skips empty ones, and logs a failure without the key', async () => {
    const storage = { delete: jest.fn().mockRejectedValueOnce(new Error('tournament-age-proof/secret-key')).mockResolvedValue(undefined) };
    const logger = { warn: jest.fn() };
    await deleteAgeProofObjects(storage, logger, ['tournament-age-proof/a/b.pdf', null, undefined, 'tournament-age-proof/c/d.pdf']);
    expect(storage.delete).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logger.warn.mock.calls)).not.toMatch(/tournament-age-proof|secret-key/);
  });
});
