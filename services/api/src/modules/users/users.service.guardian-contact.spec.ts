import { buildTestDobEncryption } from '../../crypto/test-dob-encryption';
import { PrismaService } from '../../prisma/prisma.service';
import { policyStub } from './test-username-policy';
import { UsersService } from './users.service';

// W2-D: how UsersService.getPublicProfile uses GuardianContactGate. The rules inside the gate are in
// guardian-contact-gate.service.spec.ts; the counting against real Redis is test/guardian-contact-gate.e2e-spec.ts.
const dobEnc = buildTestDobEncryption();
const yearsAgo = (n: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  return d;
};

const CONTACT = { label: 'Guardian contact', email: 'parent@example.com' };
const VIEWER_ROW = { id: 'viewer-1', verificationStatus: 'verified', username: 'viewer_one', createdAt: new Date('2025-01-01'), isMinor: false };

function minorRow(over: Record<string, unknown> = {}) {
  return {
    id: 'minor-1',
    username: 'young_9',
    displayName: 'Young Player',
    dateOfBirth: dobEnc.encrypt(yearsAgo(14)),
    isMinor: true,
    accountStatus: 'active',
    isProfilePublic: true,
    guardian: { email: 'parent@example.com', consentStatus: 'confirmed' },
    bio: 'Winger',
    profileCountry: 'GB',
    avatarUrl: null,
    avatarKey: null,
    avatarStatus: null,
    coverUrl: null,
    coverKey: null,
    coverStatus: null,
    ...over,
  };
}

function setup(opts: { target?: unknown; viewer?: unknown; mayShow?: boolean; withGate?: boolean; follow?: unknown; request?: unknown } = {}) {
  const findUnique = jest.fn(async (args: { where: { id: string } }) => {
    if (args.where.id === 'viewer-1') return 'viewer' in opts ? opts.viewer : VIEWER_ROW;
    return 'target' in opts ? opts.target : minorRow();
  });
  const prisma = {
    user: { findUnique },
    follow: { findUnique: jest.fn().mockResolvedValue('follow' in opts ? opts.follow : { id: 'f1' }) },
    followRequest: { findUnique: jest.fn().mockResolvedValue(opts.request ?? null) },
    block: { findMany: jest.fn().mockResolvedValue([]) },
    mute: { findUnique: jest.fn().mockResolvedValue(null) },
  } as unknown as PrismaService;
  const gate = { mayShow: jest.fn().mockResolvedValue(opts.mayShow ?? true) };
  const service = new UsersService(prisma, dobEnc, policyStub(), undefined, undefined, opts.withGate === false ? undefined : (gate as never));
  return { service, gate, findUnique };
}

describe('UsersService.getPublicProfile: guardian contact brakes', () => {
  it('shows the contact when the gate allows it, and passes the viewer row and the minor id to the gate', async () => {
    const { service, gate } = setup({ mayShow: true });
    const res = await service.getPublicProfile('minor-1', 'viewer-1');
    expect(res.guardianContact).toEqual(CONTACT);
    expect(gate.mayShow).toHaveBeenCalledTimes(1);
    expect(gate.mayShow).toHaveBeenCalledWith(VIEWER_ROW, 'minor-1');
  });

  it('returns guardianContact null and an otherwise identical body when the gate says no, with no new field', async () => {
    const allowed = await setup({ mayShow: true }).service.getPublicProfile('minor-1', 'viewer-1');
    const refused = await setup({ mayShow: false }).service.getPublicProfile('minor-1', 'viewer-1');
    expect(refused.guardianContact).toBeNull();
    expect(Object.keys(refused).sort()).toEqual(Object.keys(allowed).sort());
    expect({ ...refused, guardianContact: CONTACT }).toEqual(allowed);
  });

  // Decision Log #1063 (founder, 2027-01-01): following, or having asked to, comes before the two brakes.
  it('shows a stranger nothing and never reaches the gate, so the visit does not use up their daily limit', async () => {
    const { service, gate } = setup({ follow: null, mayShow: true });
    expect((await service.getPublicProfile('minor-1', 'viewer-1')).guardianContact).toBeNull();
    expect(gate.mayShow).not.toHaveBeenCalled();
  });

  it('shows it to someone whose follow request is waiting', async () => {
    const { service } = setup({ follow: null, request: { status: 'pending', createdAt: new Date(), decidedAt: null } });
    const res = await service.getPublicProfile('minor-1', 'viewer-1');
    expect(res.followRequested).toBe(true);
    expect(res.guardianContact).toEqual(CONTACT);
  });

  it('keeps showing it just after a decline, so the change can never reveal the decline', async () => {
    const { service } = setup({ follow: null, request: { status: 'declined', createdAt: new Date(), decidedAt: new Date() } });
    const res = await service.getPublicProfile('minor-1', 'viewer-1');
    expect(res.followRequested).toBe(true);
    expect(res.guardianContact).toEqual(CONTACT);
  });

  it('never asks the gate for the owner: a minor sees their own guardian contact whatever the gate would say', async () => {
    const { service, gate } = setup({ mayShow: false });
    const res = await service.getPublicProfile('minor-1', 'minor-1');
    expect(res.guardianContact).toEqual(CONTACT);
    expect(gate.mayShow).not.toHaveBeenCalled();
  });

  it('does not ask the gate, or read the viewer, when there is no contact to show (an adult, or a private profile)', async () => {
    const adult = setup({ target: minorRow({ isMinor: false, guardian: null }) });
    expect((await adult.service.getPublicProfile('minor-1', 'viewer-1')).guardianContact).toBeNull();
    expect(adult.gate.mayShow).not.toHaveBeenCalled();
    expect(adult.findUnique).toHaveBeenCalledTimes(1);

    const isPrivate = setup({ target: minorRow({ isMinor: false, isProfilePublic: false, guardian: null }) });
    await isPrivate.service.getPublicProfile('minor-1', 'viewer-1');
    expect(isPrivate.gate.mayShow).not.toHaveBeenCalled();
  });

  it('shows nothing when the viewer row cannot be read', async () => {
    const { service, gate } = setup({ viewer: null });
    expect((await service.getPublicProfile('minor-1', 'viewer-1')).guardianContact).toBeNull();
    expect(gate.mayShow).not.toHaveBeenCalled();
  });

  it('shows nothing to another viewer when no gate is wired in', async () => {
    const { service } = setup({ withGate: false });
    expect((await service.getPublicProfile('minor-1', 'viewer-1')).guardianContact).toBeNull();
  });

  it('still shows nothing once the minor turns 18, whatever the gate says', async () => {
    const { service, gate } = setup({ target: minorRow({ dateOfBirth: dobEnc.encrypt(yearsAgo(18)) }), mayShow: true });
    expect((await service.getPublicProfile('minor-1', 'viewer-1')).guardianContact).toBeNull();
    expect(gate.mayShow).not.toHaveBeenCalled();
  });
});
