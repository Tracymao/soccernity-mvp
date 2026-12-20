import { Injectable } from '@nestjs/common';
import { isEmailVerified } from '../auth/guards/email-verified.guard';
import { isProfileComplete } from '../auth/onboarding-state.util';
import { MinorsSeenGate } from './minors-seen-gate.service';

// Two brakes on showing ANOTHER person's guardian contact (GET /users/:id/public-profile -> guardianContact). Neither
// changes who may see a contact in principle; they slow down someone collecting them.
//
//   (a) The viewer's email must be verified AND their profile complete: the same two tests as EmailVerifiedGuard and
//       ProfileCompleteGuard (isEmailVerified, isProfileComplete).
//   (b) The shared daily count of DIFFERENT under-18 people shown to one viewer in a rolling 24 hours (50 for an
//       account under 28 days old, 200 after). The count is kept by MinorsSeenGate (minors-seen-gate.service.ts) and is
//       shared with the member lists, people search and follower/following lists, so a viewer who has been shown that
//       many different under-18 people through lists stops being shown guardian contacts that day, and the other way
//       round. The same person shown again is not counted twice.
//
// When either says no, the caller returns guardianContact: null and the rest of the body is unchanged: nothing in the
// response says why. The log line, the Sentry message and the Redis-down behaviour (nothing is shown) are in
// MinorsSeenGate.
//
// The viewer's own profile and staff routes do not come through here.

export interface GuardianContactViewer {
  id: string;
  verificationStatus: string | null;
  username: string | null;
  createdAt: Date;
  /** Read fresh by the caller. A viewer under 18 is never counted (MinorsSeenGate). */
  isMinor: boolean;
}

@Injectable()
export class GuardianContactGate {
  constructor(private readonly minorsSeen: MinorsSeenGate) {}

  /** True when this viewer may be shown this minor's guardian contact now. Counts the minor against the shared ceiling. */
  async mayShow(viewer: GuardianContactViewer, minorId: string, now: Date = new Date()): Promise<boolean> {
    if (!isEmailVerified(viewer) || !isProfileComplete(viewer)) return false;
    const allowed = await this.minorsSeen.allowedAmong(viewer, [minorId], now);
    return allowed.has(minorId);
  }
}
