import { deletionStartedByGuardianRefusal, isReinstatable } from './reinstatement.util';

const NOW = new Date('2026-12-18T12:00:00.000Z');
const STARTED = new Date('2026-12-10T09:30:00.000Z');

describe('deletionStartedByGuardianRefusal', () => {
  it('is true only when both dates exist and are the same instant', () => {
    expect(deletionStartedByGuardianRefusal({ refusalDeletionAt: new Date(STARTED) }, { pendingDeletionAt: STARTED })).toBe(true);
  });
  it.each([
    ['a different refusal date', new Date('2026-12-09T09:30:00.000Z'), STARTED],
    ['no refusal date', null, STARTED],
    ['no deletion date', STARTED, null],
    ['neither date', null, null],
  ])('is false with %s', (_label, refusalDeletionAt, pendingDeletionAt) => {
    expect(deletionStartedByGuardianRefusal({ refusalDeletionAt }, { pendingDeletionAt })).toBe(false);
  });
});

describe('isReinstatable (unchanged by the shared comparison)', () => {
  const guardian = { consentStatus: 'declined', consentDeclineSource: 'guardian_explicit', refusalDeletionAt: new Date(STARTED) };
  const user = { accountStatus: 'pending_deletion', pendingDeletionAt: STARTED, isMinor: true };

  it('is true for a refused child inside the 30 days', () => {
    expect(isReinstatable(guardian, user, NOW)).toBe(true);
  });
  it('is false when the clock running is not the one the refusal started', () => {
    expect(isReinstatable({ ...guardian, refusalDeletionAt: new Date('2026-12-01T00:00:00.000Z') }, user, NOW)).toBe(false);
    expect(isReinstatable({ ...guardian, refusalDeletionAt: null }, user, NOW)).toBe(false);
  });
  it('is false after the deadline and when consent is not declined', () => {
    expect(isReinstatable(guardian, user, new Date(STARTED.getTime() + 30 * 24 * 60 * 60 * 1000))).toBe(false);
    expect(isReinstatable({ ...guardian, consentStatus: 'confirmed' }, user, NOW)).toBe(false);
  });
});
