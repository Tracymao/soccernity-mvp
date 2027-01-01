import { buildTestDobEncryption } from '../../crypto/test-dob-encryption';
import { BadRequestException, ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { policyStub } from './test-username-policy';
import { DirectUploadStorageService } from '../../storage/direct-upload-storage.service';
import { ProfileImageViewService } from './profile-image-view.service';
import { UsersService } from './users.service';
import { visibleAuthorWhere } from './visible-author';

// backend/w5-profile-block: profile content (bio, preferred club, the optional
// profile country, avatar), the other-user public profile, and Block's effect on
// follow and the follower lists. Real-database proof lives in
// test/profile-block.e2e-spec.ts.

const dobEnc = buildTestDobEncryption();

function buildPrisma() {
  // The follow routes look the other person up with ONE findFirst; tests set the row through findUnique.
  const userLookup = jest.fn();
  const prisma = {
    user: { findUnique: userLookup, findFirst: userLookup, update: jest.fn(), updateMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    follow: { create: jest.fn(), delete: jest.fn(), findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0), findUnique: jest.fn().mockResolvedValue(null) },
    block: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn().mockResolvedValue(null) },
    // B-062: the notification triggers read the recipient's notification preferences (none = all off).
    notificationPreference: { findUnique: jest.fn().mockResolvedValue(null) },
    mute: { findUnique: jest.fn().mockResolvedValue(null) },
    followRequest: { findUnique: jest.fn().mockResolvedValue(null) },
    guardian: { findUnique: jest.fn() },
    clubPage: { findFirst: jest.fn() },
    notification: { create: jest.fn(), findFirst: jest.fn().mockResolvedValue(null) },
    pointsLedgerEntry: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
  } as unknown as PrismaService;
  (prisma as unknown as { $transaction: jest.Mock }).$transaction = jest.fn((fn: (tx: unknown) => unknown) => fn(prisma));
  return prisma;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const p = (prisma: PrismaService) => prisma as any;

const OWN_ROW = {
  id: 'u1',
  email: 'a@example.com',
  phone: null,
  displayName: 'Real Name',
  username: 'goalie_9',
  dateOfBirth: null,
  isMinor: false,
  isUnder16: false,
  role: 'fan',
  verificationStatus: 'verified',
  createdAt: new Date('2026-01-01'),
  clubAffiliationId: null,
  isTeamOrganiser: false,
  guardian: null,
  representedClub: null,
  bio: null,
  preferredClub: null,
  preferredClubId: null,
  preferredClubPage: null,
  profileCountry: null,
  avatarUrl: null,
  avatarKey: null,
  avatarStatus: null,
};

// B-036: the owner's URL for a picture that is not approved is a signed link to the PRIVATE file.
const SIGN = jest.fn(async (key: string) => `https://signed.example/${key}`);
const imageView = () => new ProfileImageViewService({ createDownloadUrl: SIGN } as unknown as DirectUploadStorageService);

function service(prisma: PrismaService) {
  // The two brakes on a guardian contact have their own spec (guardian-contact-gate.service.spec.ts); here they allow.
  return new UsersService(prisma, dobEnc, policyStub(), imageView(), undefined, { mayShow: jest.fn().mockResolvedValue(true) } as never);
}

describe('UsersService — profile content (B-038, B-081)', () => {
  // B-214: the owner's own GET /users/:id is the one place the reason is returned.
  it('the owner profile carries the rejection reason of a REJECTED avatar and cover, and null otherwise', async () => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue({
      ...OWN_ROW,
      avatarUrl: 'https://cdn/a.jpg', avatarKey: 'private-profile/u1/a.jpg', avatarStatus: 'rejected', avatarRejectionReason: 'Not a clear photo of you',
      coverUrl: 'https://cdn/c.jpg', coverKey: 'private-profile/u1/c.jpg', coverStatus: 'pending', coverRejectionReason: null,
    });
    const me = await service(prisma).getOwnProfile('u1');
    expect(me.avatar).toEqual({ url: 'https://signed.example/private-profile/u1/a.jpg', status: 'rejected', rejectionReason: 'Not a clear photo of you' });
    expect(me.cover).toEqual({ url: 'https://signed.example/private-profile/u1/c.jpg', status: 'pending', rejectionReason: null });
    expect(p(prisma).user.findUnique.mock.calls[0][0].select).toMatchObject({ avatarRejectionReason: true, coverRejectionReason: true });
    // The flat columns are folded into avatar/cover, not returned beside them.
    expect(me).not.toHaveProperty('avatarRejectionReason');
    expect(me).not.toHaveProperty('coverRejectionReason');
  });

  it('a reason on a row that is not rejected is never returned (the API does not trust a stale column)', async () => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue({
      ...OWN_ROW,
      avatarUrl: 'https://cdn/a.jpg', avatarKey: 'k', avatarStatus: 'pending', avatarRejectionReason: 'stale',
    });
    expect((await service(prisma).getOwnProfile('u1')).avatar?.rejectionReason).toBeNull();
  });

  it('the owner profile carries bio, preferredClub, profileCountry and the avatar WITHOUT its storage key', async () => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue({
      ...OWN_ROW,
      bio: 'Left back',
      preferredClub: 'Ikoyi Rovers',
      profileCountry: 'NG',
      avatarUrl: 'https://cdn/x.jpg',
      avatarKey: 'private-profile/u1/x.jpg',
      avatarStatus: 'pending',
    });
    const me = await service(prisma).getOwnProfile('u1');
    expect(me).toMatchObject({ bio: 'Left back', preferredClub: 'Ikoyi Rovers', profileCountry: 'NG' });
    expect(me.avatar).toEqual({ url: 'https://signed.example/private-profile/u1/x.jpg', status: 'pending', rejectionReason: null });
    // The public address of a pending picture is never used (only the short-lived signed link to the private file).
    expect(JSON.stringify(me)).not.toContain('https://cdn/x.jpg');
    expect(me).not.toHaveProperty('avatarKey');
    // The select asks for the safeguarding country NOWHERE.
    const select = p(prisma).user.findUnique.mock.calls[0][0].select;
    expect(select).not.toHaveProperty('declaredCountry');
    expect(select).not.toHaveProperty('derivedCountry');
  });

  // backend/b036-avatar-cover-check: the owner's URL for a picture.
  describe('the owner URL of a profile picture (B-036)', () => {
    const own = (over: Record<string, unknown>) => {
      const prisma = buildPrisma();
      p(prisma).user.findUnique.mockResolvedValue({ ...OWN_ROW, ...over });
      return service(prisma).getOwnProfile('u1');
    };

    it('an APPROVED picture gets its public URL (the file is in the public prefix)', async () => {
      SIGN.mockClear();
      const me = await own({ avatarUrl: 'https://cdn/profile-media/u1/a.jpg', avatarKey: 'profile-media/u1/a.jpg', avatarStatus: 'approved' });
      expect(me.avatar).toEqual({ url: 'https://cdn/profile-media/u1/a.jpg', status: 'approved', rejectionReason: null });
      expect(SIGN).not.toHaveBeenCalled();
    });

    it.each(['pending', 'rejected'])('a %s picture gets a SIGNED link to the private file, never the public address', async (status) => {
      SIGN.mockClear();
      const me = await own({
        avatarUrl: 'https://cdn/profile-media/u1/a.jpg',
        avatarKey: 'private-profile/u1/a.jpg',
        avatarStatus: status,
        avatarRejectionReason: status === 'rejected' ? 'Not a clear photo of you' : null,
      });
      expect(me.avatar?.url).toBe('https://signed.example/private-profile/u1/a.jpg');
      expect(SIGN).toHaveBeenCalledWith('private-profile/u1/a.jpg', 300);
      expect(JSON.stringify(me)).not.toContain('profile-media');
    });

    it('a link that cannot be made gives url null and keeps the status (the request does not fail)', async () => {
      const prisma = buildPrisma();
      p(prisma).user.findUnique.mockResolvedValue({
        ...OWN_ROW,
        avatarUrl: 'https://cdn/profile-media/u1/a.jpg',
        avatarKey: 'private-profile/u1/a.jpg',
        avatarStatus: 'pending',
      });
      const down = new ProfileImageViewService({ createDownloadUrl: jest.fn().mockRejectedValue(new Error('r2 down')) } as unknown as DirectUploadStorageService);
      const me = await new UsersService(prisma, dobEnc, policyStub(), down).getOwnProfile('u1');
      expect(me.avatar).toEqual({ url: null, status: 'pending', rejectionReason: null });
    });

    it('without a view service a picture that is not approved has url null (nothing public is ever handed out)', async () => {
      const prisma = buildPrisma();
      p(prisma).user.findUnique.mockResolvedValue({ ...OWN_ROW, avatarUrl: 'https://cdn/x.jpg', avatarKey: 'private-profile/u1/x.jpg', avatarStatus: 'pending' });
      const me = await new UsersService(prisma, dobEnc, policyStub()).getOwnProfile('u1');
      expect(me.avatar).toEqual({ url: null, status: 'pending', rejectionReason: null });
    });
  });

  it('avatar is null when none is stored', async () => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue(OWN_ROW);
    expect((await service(prisma).getOwnProfile('u1')).avatar).toBeNull();
  });

  describe('updateOwnProfile', () => {
    function setup() {
      const prisma = buildPrisma();
      p(prisma).user.update.mockResolvedValue(OWN_ROW);
      return prisma;
    }
    const written = (prisma: PrismaService) => p(prisma).user.update.mock.calls[0][0].data;

    it('writes bio and the profile country trimmed / upper-cased, and never the legacy preferredClub text (#910)', async () => {
      const prisma = setup();
      await service(prisma).updateOwnProfile('u1', { bio: '  Left back, Lagos  ', profileCountry: 'ng' });
      expect(written(prisma)).toEqual({ bio: 'Left back, Lagos', profileCountry: 'NG' });
    });

    it('null or blank CLEARS each field (they may be removed, unlike the username)', async () => {
      const prisma = setup();
      await service(prisma).updateOwnProfile('u1', { bio: null, profileCountry: null });
      expect(written(prisma)).toEqual({ bio: null, profileCountry: null });
    });

    describe('Preferred Club is a catalogue pick (Decision Log #904)', () => {
      it('sets a catalogue club and clears the legacy free text in the same write', async () => {
        const prisma = setup();
        p(prisma).clubPage.findFirst.mockResolvedValue({ id: 'c1' });
        await service(prisma).updateOwnProfile('u1', { preferredClubId: ' c1 ' });
        expect(p(prisma).clubPage.findFirst).toHaveBeenCalledWith({
          where: { id: 'c1', OR: [{ disabledAt: null }, { preferredBy: { some: { id: 'u1' } } }] },
          select: { id: true },
        });
        expect(written(prisma)).toEqual({ preferredClubId: 'c1', preferredClub: null });
      });

      it('null (or blank) removes the club and clears the legacy text, without a catalogue lookup', async () => {
        const prisma = setup();
        await service(prisma).updateOwnProfile('u1', { preferredClubId: null });
        expect(written(prisma)).toEqual({ preferredClubId: null, preferredClub: null });
        expect(p(prisma).clubPage.findFirst).not.toHaveBeenCalled();
      });

      it('refuses an id that is not in the catalogue (400, coded) and writes nothing', async () => {
        const prisma = setup();
        p(prisma).clubPage.findFirst.mockResolvedValue(null);
        const err = await service(prisma).updateOwnProfile('u1', { displayName: 'Fine', preferredClubId: 'nope' }).catch((e) => e);
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.getResponse()).toMatchObject({ code: 'preferred_club_unknown' });
        expect(p(prisma).user.update).not.toHaveBeenCalled();
      });

      it('CH-H57: a disabled club is refused as a new pick with the same coded 400 (the lookup only lets it through for the person who already has it)', async () => {
        const prisma = setup();
        p(prisma).clubPage.findFirst.mockResolvedValue(null);
        const err = await service(prisma).updateOwnProfile('u1', { preferredClubId: 'c-disabled' }).catch((e) => e);
        expect(err).toBeInstanceOf(BadRequestException);
        expect(err.getResponse()).toMatchObject({ code: 'preferred_club_unknown' });
        expect(p(prisma).user.update).not.toHaveBeenCalled();
      });

      it('a request that does not mention it leaves both the club and the legacy text alone', async () => {
        const prisma = setup();
        await service(prisma).updateOwnProfile('u1', { bio: 'Hi' });
        expect(written(prisma)).not.toHaveProperty('preferredClubId');
        expect(written(prisma)).not.toHaveProperty('preferredClub');
      });

      it('a club pick is not free text and is not screened', async () => {
        const prisma = setup();
        p(prisma).clubPage.findFirst.mockResolvedValue({ id: 'c1' });
        await service(prisma).updateOwnProfile('u1', { preferredClubId: 'c1' });
        expect(p(prisma).user.update).toHaveBeenCalledTimes(1);
      });

      it('the owner response returns the club (id, name, badge) and hides the legacy text once one is chosen', async () => {
        const prisma = buildPrisma();
        const club = { id: 'c1', name: 'Ikoyi Rovers', logoUrl: 'https://cdn/c1.png' };
        p(prisma).user.findUnique.mockResolvedValue({ ...OWN_ROW, preferredClub: 'old text', preferredClubId: 'c1', preferredClubPage: club });
        const me = await service(prisma).getOwnProfile('u1');
        expect(me.preferredClubPage).toEqual(club);
        expect(me.preferredClub).toBeNull();
        expect(me).not.toHaveProperty('preferredClubId');
      });

      it('with no club chosen the legacy text is still returned so the person can act on it', async () => {
        const prisma = buildPrisma();
        p(prisma).user.findUnique.mockResolvedValue({ ...OWN_ROW, preferredClub: 'Some Local Side' });
        const me = await service(prisma).getOwnProfile('u1');
        expect(me.preferredClub).toBe('Some Local Side');
        expect(me.preferredClubPage).toBeNull();
      });
    });

    it('never writes the safeguarding country from this endpoint', async () => {
      const prisma = setup();
      await service(prisma).updateOwnProfile('u1', { profileCountry: 'FR' });
      const data = written(prisma);
      expect(data).toEqual({ profileCountry: 'FR' });
      expect(data).not.toHaveProperty('declaredCountry');
      expect(data).not.toHaveProperty('derivedCountry');
    });

    it('refuses a code that is not on the ISO list (400, coded) and writes nothing', async () => {
      const prisma = setup();
      await expect(service(prisma).updateOwnProfile('u1', { profileCountry: 'ZZ' })).rejects.toBeInstanceOf(BadRequestException);
      expect(p(prisma).user.update).not.toHaveBeenCalled();
    });

    it('a field that is not in the request is not touched', async () => {
      const prisma = setup();
      await service(prisma).updateOwnProfile('u1', { displayName: 'New Name' });
      expect(written(prisma)).toEqual({ displayName: 'New Name' });
    });

    describe('sensitive-content screen (#394 A3): "please rephrase", nothing saved', () => {
      it.each([
        ['bio', { bio: 'I am a Muslim and I have diabetes' }, 'bio'],
      ])('refuses a flagged %s with a coded 422 naming the field, never the text', async (_n, dto, field) => {
        const prisma = setup();
        const err = await service(prisma).updateOwnProfile('u1', dto).catch((e) => e);
        expect(err).toBeInstanceOf(UnprocessableEntityException);
        const body = err.getResponse();
        expect(body).toMatchObject({ code: 'sensitive_content_rephrase_required' });
        expect(body.flaggedFields.map((f: { field: string }) => f.field)).toEqual([field]);
        expect(JSON.stringify(body)).not.toMatch(/Muslim|diabetes/);
        expect(p(prisma).user.update).not.toHaveBeenCalled();
      });

      it('a flagged field blocks the WHOLE request, including the other fields', async () => {
        const prisma = setup();
        await expect(
          service(prisma).updateOwnProfile('u1', { displayName: 'Fine Name', bio: 'I have cancer' }),
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
        expect(p(prisma).user.update).not.toHaveBeenCalled();
      });

      it('has NO confirm path: confirmSensitive is not part of the request and nothing is logged for moderation', async () => {
        const prisma = setup();
        await expect(service(prisma).updateOwnProfile('u1', { bio: 'I have cancer' })).rejects.toBeInstanceOf(UnprocessableEntityException);
        expect(p(prisma).$transaction).not.toHaveBeenCalled();
      });

      it('a clean bio passes', async () => {
        const prisma = setup();
        await expect(service(prisma).updateOwnProfile('u1', { bio: 'Striker. Love a good tackle.' })).resolves.toBeDefined();
      });
    });
  });
});

describe('UsersService — other-user public profile (B-082 backend leg, B-039)', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id: 't1',
    username: 'ada_9',
    displayName: 'Ada Obi',
    dateOfBirth: null,
    isMinor: false,
    accountStatus: 'active',
    guardian: null,
    bio: 'Winger',
    profileCountry: 'NG',
    avatarUrl: 'https://cdn/a.jpg',
    avatarKey: 'profile-media/t1/a.jpg',
    avatarStatus: 'approved',
    ...over,
  });
  const get = async (prisma: PrismaService, target = 't1', viewer = 'v1') => service(prisma).getPublicProfile(target, viewer);

  it('returns bio, the profile country and an APPROVED avatar, never the real name, the preferred club or a safeguarding field', async () => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue(row());
    const res = await get(prisma);
    expect(res).toMatchObject({ publicName: 'ada_9', bio: 'Winger', country: 'NG', avatarUrl: 'https://cdn/a.jpg', isFollowing: false, viewerHasBlocked: false });
    expect(JSON.stringify(res)).not.toContain('Ada Obi');
    for (const k of ['preferredClub', 'preferredClubId', 'preferredClubPage', 'declaredCountry', 'derivedCountry', 'avatarKey', 'avatarStatus']) expect(res).not.toHaveProperty(k);
    const select = p(prisma).user.findUnique.mock.calls[0][0].select;
    // avatarKey / coverKey ARE selected, only to check the file is published; they are never returned (asserted above).
    for (const k of ['preferredClub', 'preferredClubId', 'preferredClubPage', 'declaredCountry', 'derivedCountry']) expect(select).not.toHaveProperty(k);
  });

  // B-214 (Decision Log #412 item 2): the moderator's reason is shown to the owner alone.
  it('never selects either rejection reason for another user, and never returns one', async () => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue(
      row({ avatarStatus: 'rejected', avatarRejectionReason: 'Not a clear photo of you', coverUrl: 'https://cdn/c.jpg', coverStatus: 'rejected', coverRejectionReason: 'Contains text' }),
    );
    const res = await get(prisma);
    const select = p(prisma).user.findUnique.mock.calls[0][0].select;
    expect(select).not.toHaveProperty('avatarRejectionReason');
    expect(select).not.toHaveProperty('coverRejectionReason');
    expect(JSON.stringify(res)).not.toContain('Not a clear photo of you');
    expect(JSON.stringify(res)).not.toContain('Contains text');
    expect(JSON.stringify(res)).not.toContain('RejectionReason');
  });

  it.each(['pending', 'rejected'])('never serves an avatar whose status is %s (nothing sets approved yet, B-036)', async (status) => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue(row({ avatarStatus: status }));
    expect((await get(prisma)).avatarUrl).toBeNull();
  });

  it('country is null when the user did not fill it in -- a minor included: the safeguarding country is never a fallback', async () => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue(
      row({ profileCountry: null, isMinor: true, guardian: { email: 'g@example.com', consentStatus: 'confirmed' }, dateOfBirth: dobEnc.encrypt(new Date(Date.now() - 14 * 365.25 * 86400000)) }),
    );
    p(prisma).follow.findUnique.mockResolvedValue({ id: 'f1' }); // only a follower is shown the contact (Decision Log #1063)
    const res = await get(prisma);
    expect(res.country).toBeNull();
    expect(res.guardianContact).not.toBeNull();
  });

  it('a minor who DID enter a country shows it', async () => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue(row({ profileCountry: 'GB', isMinor: true, guardian: { email: 'g@example.com', consentStatus: 'confirmed' } }));
    expect((await get(prisma)).country).toBe('GB');
  });

  it('reports isFollowing and viewerHasBlocked for the viewer', async () => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue(row());
    p(prisma).follow.findUnique.mockResolvedValue({ id: 'f' });
    p(prisma).block.findMany.mockResolvedValue([{ blockerId: 'v1', blockedId: 't1' }]);
    expect(await get(prisma)).toMatchObject({ isFollowing: true, viewerHasBlocked: true });
  });

  it('own profile skips the block and follow reads', async () => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue(row({ id: 'v1' }));
    expect(await get(prisma, 'v1', 'v1')).toMatchObject({ isFollowing: false, viewerHasBlocked: false });
    expect(p(prisma).block.findMany).not.toHaveBeenCalled();
    expect(p(prisma).follow.findUnique).not.toHaveBeenCalled();
  });

  describe('Block: "not found", identical to a profile that does not exist (#404 item 8, #406 item 12)', () => {
    it('a user the target has blocked gets the SAME 404 (class, status, body) as a missing profile', async () => {
      const blocked = buildPrisma();
      p(blocked).user.findUnique.mockResolvedValue(row());
      p(blocked).block.findMany.mockResolvedValue([{ blockerId: 't1', blockedId: 'v1' }]);
      const a = await get(blocked).catch((e) => e);

      const missing = buildPrisma();
      p(missing).user.findUnique.mockResolvedValue(null);
      const b = await get(missing).catch((e) => e);

      expect(a).toBeInstanceOf(NotFoundException);
      expect(a.getStatus()).toBe(b.getStatus());
      expect(a.getResponse()).toEqual(b.getResponse());
    });

    it('does the same reads for a blocked profile as for a missing one (block read is unconditional for another user)', async () => {
      const prisma = buildPrisma();
      p(prisma).user.findUnique.mockResolvedValue(null);
      await get(prisma).catch(() => undefined);
      expect(p(prisma).block.findMany).toHaveBeenCalledTimes(1);
      expect(p(prisma).user.findUnique).toHaveBeenCalledTimes(1);
    });

    it('applies on top of the age rules: a restricted-pending target is still the plain 404 whatever the block says', async () => {
      const prisma = buildPrisma();
      p(prisma).user.findUnique.mockResolvedValue(row({ isMinor: true, guardian: { email: 'g@x.com', consentStatus: 'pending' } }));
      p(prisma).block.findMany.mockResolvedValue([{ blockerId: 'v1', blockedId: 't1' }]);
      await expect(get(prisma)).rejects.toBeInstanceOf(NotFoundException);
    });

    it("the viewer's OWN block does not hide the profile (they must reach it to unblock)", async () => {
      const prisma = buildPrisma();
      p(prisma).user.findUnique.mockResolvedValue(row());
      p(prisma).block.findMany.mockResolvedValue([{ blockerId: 'v1', blockedId: 't1' }]);
      await expect(get(prisma)).resolves.toMatchObject({ viewerHasBlocked: true });
    });
  });
});

describe('UsersService — Block and follow (B-039)', () => {
  it('a follower the followee has blocked gets the SAME 404 as a non-existent user, nothing written', async () => {
    const blocked = buildPrisma();
    p(blocked).user.findUnique.mockResolvedValue({ id: 'e' });
    p(blocked).block.findMany.mockResolvedValue([{ blockerId: 'e', blockedId: 'f' }]);
    const a = await service(blocked).followUser('f', 'e').catch((x) => x);

    const missing = buildPrisma();
    p(missing).user.findUnique.mockResolvedValue(null);
    const b = await service(missing).followUser('f', 'ghost').catch((x) => x);

    expect(a).toBeInstanceOf(NotFoundException);
    expect(a.getStatus()).toBe(b.getStatus());
    expect(a.getResponse()).toEqual(b.getResponse());
    expect(p(blocked).follow.create).not.toHaveBeenCalled();
    expect(p(blocked).notification.create).not.toHaveBeenCalled();
  });

  it('the BLOCKER following the person they blocked gets an explicit 403 with a code, nothing written', async () => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue({ id: 'e' });
    p(prisma).block.findMany.mockResolvedValue([{ blockerId: 'f', blockedId: 'e' }]);
    const err = await service(prisma).followUser('f', 'e').catch((x) => x);
    expect(err).toBeInstanceOf(ForbiddenException);
    expect(err.getResponse()).toMatchObject({ code: 'you_blocked_this_user' });
    expect(p(prisma).follow.create).not.toHaveBeenCalled();
  });

  it('with no block, follow works as before', async () => {
    const prisma = buildPrisma();
    p(prisma).user.findUnique.mockResolvedValue({ id: 'e' });
    await expect(service(prisma).followUser('f', 'e')).resolves.toEqual({ following: true });
    expect(p(prisma).follow.create).toHaveBeenCalled();
  });

  describe('follower / following lists', () => {
    const target = { id: 'tgt', isMinor: false, accountStatus: 'active' };

    it("a viewer the TARGET has blocked gets the same 404 as a missing user for the target's followers and following", async () => {
      const prisma = buildPrisma();
      p(prisma).user.findUnique.mockResolvedValue(target);
      p(prisma).block.findFirst.mockResolvedValue({ id: 'b' });
      await expect(service(prisma).getFollowers('tgt', {}, 'viewer')).rejects.toBeInstanceOf(NotFoundException);
      await expect(service(prisma).getFollowing('tgt', {}, 'viewer')).rejects.toBeInstanceOf(NotFoundException);
      expect(p(prisma).block.findFirst).toHaveBeenCalledWith({ where: { blockerId: 'tgt', blockedId: 'viewer' }, select: { id: true } });
      expect(p(prisma).follow.findMany).not.toHaveBeenCalled();
    });

    it('entries blocked in either direction with the viewer are filtered out of the list', async () => {
      const prisma = buildPrisma();
      p(prisma).user.findUnique.mockResolvedValue(target);
      await service(prisma).getFollowers('tgt', {}, 'viewer');
      await service(prisma).getFollowing('tgt', {}, 'viewer');
      const notBlocked = { blockedBy: { none: { blockerId: 'viewer' } }, blocksMade: { none: { blockedId: 'viewer' } } };
      const [f1, f2] = p(prisma).follow.findMany.mock.calls.map((c: unknown[]) => (c[0] as { where: Record<string, unknown> }).where);
      expect(f1.follower).toEqual({ is: { AND: [visibleAuthorWhere(), notBlocked] } });
      expect(f2.followee).toEqual({ is: { AND: [visibleAuthorWhere(), notBlocked] } });
    });

    it('viewing your OWN graph does not read the block table for the target check', async () => {
      const prisma = buildPrisma();
      p(prisma).user.findUnique.mockResolvedValue(target);
      await service(prisma).getFollowers('viewer', {}, 'viewer');
      expect(p(prisma).block.findFirst).not.toHaveBeenCalled();
    });
  });
});
