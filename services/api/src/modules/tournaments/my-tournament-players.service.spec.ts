import { MyTournamentPlayersService } from './my-tournament-players.service';
import { TournamentConsentService } from './tournament-consent.service';
import { TournamentPlayersService } from './tournament-players.service';
import { CONTACT, playerWorld } from './test-support/player-world';
import { A_PDF, DAMAGED_PNG, GOOD_JPEG, GOOD_PNG, GOOD_WEBP } from './tournament-age-proof.fixtures';
import { AGE_PROOF_FILE_DAMAGED_MESSAGE, AGE_PROOF_FILE_REFUSED_MESSAGE, AGE_PROOF_NOT_ALLOWED_MESSAGE, AGE_PROOF_REASON_SENTENCES, SELF_APPROVAL_STATEMENTS } from './tournament-player.constants';

// TRN-3A, stage 5: the player's own screens and the age-proof upload.

const PDF = GOOD_JPEG; // a real image: the upload decodes it (TRN-4N). Name kept so the rest of this spec is unchanged.
const PNG = GOOD_PNG;

function setup() {
  const w = playerWorld();
  const players = new TournamentPlayersService(w.prisma, w.email as never, w.storage as never, w.clearance, w.world.dobEncryption() as never, w.world.clock, w.budget);
  const consent = new TournamentConsentService(w.prisma, w.email as never, w.storage as never, w.world.clock);
  const mine = new MyTournamentPlayersService(w.prisma, w.storage as never, w.clearance);
  return { ...w, players, consent, mine };
}
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e: any) {
    return { status: e.getStatus(), message: e.message };
  }
  throw new Error('expected a refusal');
};

describe('MyTournamentPlayersService.list', () => {
  it('shows each of the person’s own registrations with the eligibility date, never an age or a date of birth', async () => {
    const s = setup();
    await s.players.add('org', 'team-1', s.e17, { userId: 'edge' });
    const { items } = await s.mine.list('edge');
    expect(items).toEqual([
      expect.objectContaining({
        tournamentName: 'Youth Cup',
        teamName: 'Invented FC',
        areaLabel: 'Area',
        areaName: 'Zone 1',
        bornOnOrAfter: '2009-06-11',
        clearance: 'awaiting_age_proof',
        ageProofStatus: 'none',
        consentNeeded: true,
        consentFrom: 'guardian',
      }),
    ]);
    const text = JSON.stringify(items);
    expect(text).not.toMatch(/2009-06-11.*2009-06-11/);
    expect(text).not.toMatch(/dateOfBirth|"age"|isMinor|emergency|guardianPhone|@example/i);
  });

  it('is a different date for a tournament with a maximum of 30', async () => {
    const s = setup();
    await s.players.add('org', 'team-1', s.e30, { userId: 'thirty' });
    expect((await s.mine.list('thirty')).items[0].bornOnOrAfter).toBe('1996-06-11');
  });

  it('shows the adult the statements to approve, the guardian’s consent as the guardian’s and a plain sentence for a rejected proof', async () => {
    const s = setup();
    const adult = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    const [first] = (await s.mine.list('ad')).items;
    expect(first).toMatchObject({ consentNeeded: true, consentFrom: 'self', consentStatements: SELF_APPROVAL_STATEMENTS });
    await s.consent.selfConsent('ad', adult.id, CONTACT);
    Object.assign(s.world.players[0], { ageProofStatus: 'rejected', ageProofRejectReason: 'dob_mismatch' });
    const [after] = (await s.mine.list('ad')).items;
    expect(after).toMatchObject({
      consentNeeded: false,
      ageProofStatus: 'rejected',
      ageProofRejectReason: 'dob_mismatch',
      ageProofRejectSentence: AGE_PROOF_REASON_SENTENCES.dob_mismatch,
    });
    expect(after).not.toHaveProperty('consentStatements');
  });

  it('asks an adult for consent again once the details behind an earlier consent have been deleted', async () => {
    const s = setup();
    const adult = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    await s.consent.selfConsent('ad', adult.id, CONTACT);
    expect((await s.mine.list('ad')).items[0]).toMatchObject({ consentNeeded: false });
    Object.assign(s.world.players[0], { ageProofStatus: 'approved', emergencyName: null, emergencyRelationship: null, emergencyPhone: null });
    expect((await s.mine.list('ad')).items[0]).toMatchObject({
      consentNeeded: true,
      consentFrom: 'self',
      clearance: 'awaiting_player_consent',
      consentStatements: SELF_APPROVAL_STATEMENTS,
    });
  });

  it('shows nobody else’s registration and not a removed one', async () => {
    const s = setup();
    const kid = await s.players.add('org', 'team-1', s.e17, { userId: 'kid' });
    await s.players.add('org', 'team-1', s.e17, { userId: 'edge' });
    expect((await s.mine.list('kid')).items).toHaveLength(1);
    await s.players.remove('org', 'team-1', s.e17, kid.id);
    expect((await s.mine.list('kid')).items).toEqual([]);
    expect((await s.mine.list('senior')).items).toEqual([]);
  });

  it('does not offer a guardian who said no a new ask from here', async () => {
    const s = setup();
    await s.players.add('org', 'team-1', s.e17, { userId: 'kid' });
    s.world.players[0].consentStatus = 'declined';
    expect((await s.mine.list('kid')).items[0]).toMatchObject({ consentNeeded: false, clearance: 'consent_withdrawn' });
  });
});

describe('MyTournamentPlayersService.submitAgeProof', () => {
  it('stores the file privately under tournament-age-proof/, marks it submitted and returns nothing else', async () => {
    const s = setup();
    const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    const result = await s.mine.submitAgeProof('ad', added.id, { buffer: PDF, mimetype: 'text/plain', originalname: 'passport-of-real-name.pdf', size: PDF.length });
    expect(result).toEqual({ ageProofStatus: 'submitted' });
    const [buf, key, type] = s.storage.upload.mock.calls[0];
    expect(buf).toBe(PDF);
    expect(key).toMatch(new RegExp(`^tournament-age-proof/${added.id}/[0-9a-f-]{36}\\.jpg$`));
    expect(type).toBe('image/jpeg');
    expect(JSON.stringify(s.world.players[0])).not.toContain('passport-of-real-name');
    expect(s.world.players[0]).toMatchObject({ ageProofStatus: 'submitted', ageProofKey: key, ageProofSubmittedAt: expect.any(Date) });
  });

  it('refuses a file whose signature is not an allowed type, however it is named or declared, and stores nothing', async () => {
    const s = setup();
    const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    const refused = await refusal(s.mine.submitAgeProof('ad', added.id, { buffer: Buffer.from('<html></html>'), mimetype: 'image/jpeg', originalname: 'a.jpg' }));
    expect(refused).toEqual({ status: 400, message: AGE_PROOF_FILE_REFUSED_MESSAGE });
    expect((await refusal(s.mine.submitAgeProof('ad', added.id, undefined))).status).toBe(400);
    expect(s.storage.upload).not.toHaveBeenCalled();
    expect(s.world.players[0].ageProofStatus).toBe('none');
  });

  it('refuses a PDF with the plain sentence, and stores nothing (TRN-4N)', async () => {
    const s = setup();
    const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    const refused = await refusal(s.mine.submitAgeProof('ad', added.id, { buffer: A_PDF, mimetype: 'application/pdf', originalname: 'id.pdf' }));
    expect(refused).toEqual({ status: 400, message: AGE_PROOF_FILE_REFUSED_MESSAGE });
    expect(AGE_PROOF_FILE_REFUSED_MESSAGE).toBe('Please send a photo of the document (JPG, PNG or WEBP, up to 5 MB). If it is a PDF, take a screenshot or a photo of it.');
    expect(s.storage.upload).not.toHaveBeenCalled();
  });

  it('refuses an image that cannot be decoded, with a plain sentence, and stores nothing (TRN-4N)', async () => {
    const s = setup();
    const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    const refused = await refusal(s.mine.submitAgeProof('ad', added.id, { buffer: DAMAGED_PNG }));
    expect(refused).toEqual({ status: 400, message: AGE_PROOF_FILE_DAMAGED_MESSAGE });
    expect(s.storage.upload).not.toHaveBeenCalled();
    expect(s.world.players[0].ageProofStatus).toBe('none');
  });

  it('accepts a good JPEG, PNG and WebP (TRN-4N)', async () => {
    for (const [buffer, type] of [[GOOD_JPEG, 'image/jpeg'], [GOOD_PNG, 'image/png'], [GOOD_WEBP, 'image/webp']] as const) {
      const s = setup();
      const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
      await expect(s.mine.submitAgeProof('ad', added.id, { buffer })).resolves.toEqual({ ageProofStatus: 'submitted' });
      expect(s.storage.upload.mock.calls[0][2]).toBe(type);
    }
  });

  it('refuses a file over 5 MB', async () => {
    const s = setup();
    const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    const big = Buffer.concat([GOOD_JPEG, Buffer.alloc(5 * 1024 * 1024)]);
    expect((await refusal(s.mine.submitAgeProof('ad', added.id, { buffer: big }))).status).toBe(400);
    expect(s.storage.upload).not.toHaveBeenCalled();
  });

  it('replacing a submitted or rejected proof stores the new file and deletes the old one', async () => {
    const s = setup();
    const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    await s.mine.submitAgeProof('ad', added.id, { buffer: PDF });
    const first = s.world.players[0].ageProofKey;
    await s.mine.submitAgeProof('ad', added.id, { buffer: PNG });
    const second = s.world.players[0].ageProofKey;
    expect(second).not.toBe(first);
    expect(second).toMatch(/\.png$/);
    expect(s.storage.delete).toHaveBeenCalledWith(first);
    Object.assign(s.world.players[0], { ageProofStatus: 'rejected', ageProofRejectReason: 'unreadable' });
    await s.mine.submitAgeProof('ad', added.id, { buffer: PDF });
    expect(s.world.players[0]).toMatchObject({ ageProofStatus: 'submitted', ageProofRejectReason: null });
    expect(s.storage.delete).toHaveBeenCalledWith(second);
  });

  it('is refused once approved, and the file is left alone', async () => {
    const s = setup();
    const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    s.world.players[0].ageProofStatus = 'approved';
    expect(await refusal(s.mine.submitAgeProof('ad', added.id, { buffer: PDF }))).toEqual({ status: 409, message: AGE_PROOF_NOT_ALLOWED_MESSAGE });
    expect(s.storage.upload).not.toHaveBeenCalled();
  });

  it('is a 404 for someone else’s registration, and refused when the person is no longer in play', async () => {
    const s = setup();
    const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    expect((await refusal(s.mine.submitAgeProof('senior', added.id, { buffer: PDF }))).status).toBe(404);
    s.world.tournaments.find((t) => t.id === 't30')!.status = 'cancelled';
    expect((await refusal(s.mine.submitAgeProof('ad', added.id, { buffer: PDF }))).status).toBe(403);
  });

  it('does not leave the new file behind when the row was decided in the meantime', async () => {
    const s = setup();
    const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    s.prisma.tournamentPlayer.updateMany.mockImplementationOnce(async () => ({ count: 0 }));
    expect((await refusal(s.mine.submitAgeProof('ad', added.id, { buffer: PDF }))).status).toBe(409);
    const [, key] = s.storage.upload.mock.calls[0];
    expect(s.storage.delete).toHaveBeenCalledWith(key);
  });

  it('two uploads at the same moment on one registration: one wins, the other gets the 409 and its own new file is deleted', async () => {
    const s = setup();
    const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    await s.mine.submitAgeProof('ad', added.id, { buffer: PDF });
    const old = s.world.players[0].ageProofKey;
    s.storage.delete.mockClear();
    s.storage.upload.mockClear();
    const results = await Promise.allSettled([s.mine.submitAgeProof('ad', added.id, { buffer: PNG }), s.mine.submitAgeProof('ad', added.id, { buffer: PDF })]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const lost = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(lost.reason.getStatus()).toBe(409);
    const uploaded = s.storage.upload.mock.calls.map((c) => c[1]);
    const winner = s.world.players[0].ageProofKey;
    expect(uploaded).toContain(winner);
    const loserKey = uploaded.find((k) => k !== winner);
    // The loser's file is removed; the winner's file and the pointer stay.
    expect(s.storage.delete).toHaveBeenCalledWith(loserKey);
    expect(s.storage.delete).not.toHaveBeenCalledWith(winner);
    expect(old).not.toBe(winner);
  });

  it('an upload that read the proof as submitted while it was approved a moment later changes nothing and is refused', async () => {
    const s = setup();
    const added = await s.players.add('org', 'team-1', s.e30, { userId: 'ad' });
    await s.mine.submitAgeProof('ad', added.id, { buffer: PDF });
    const key = s.world.players[0].ageProofKey;
    // The decision lands between this upload's read and its write.
    s.storage.upload.mockImplementationOnce(async () => {
      s.world.players[0].ageProofStatus = 'approved';
    });
    expect((await refusal(s.mine.submitAgeProof('ad', added.id, { buffer: PNG }))).status).toBe(409);
    expect(s.world.players[0]).toMatchObject({ ageProofStatus: 'approved', ageProofKey: key });
  });

  it('a guardian can use the same route on the child’s own signed-in device: nothing in the service distinguishes the caller', async () => {
    const s = setup();
    const added = await s.players.add('org', 'team-1', s.e17, { userId: 'kid' });
    await expect(s.mine.submitAgeProof('kid', added.id, { buffer: PDF })).resolves.toEqual({ ageProofStatus: 'submitted' });
  });
});
