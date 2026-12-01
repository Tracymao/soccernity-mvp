import { featurePostWhere } from '../public-talents/talent-eligibility.util';
import { COMPETITION_LIVE_ENTRY, COMPETITION_POST_RELEASED } from './competition-visibility.filters';

// R116: the two shared filters. The community feed's use of the first is pinned in feed.service.spec.ts.

describe('competition visibility filters', () => {
  it('releases a post that is no entry, or whose competition is published or cancelled', () => {
    expect(COMPETITION_POST_RELEASED).toEqual({
      OR: [
        { competitionEntry: { is: null } },
        { competitionEntry: { is: { competition: { is: { status: { in: ['published', 'cancelled'] } } } } } },
      ],
    });
  });

  it('holds an unreleased entry off the public Talents page too', () => {
    expect(featurePostWhere(new Date()).AND).toContainEqual(COMPETITION_POST_RELEASED);
  });

  it('counts an entry unless a moderator removed its post', () => {
    expect(COMPETITION_LIVE_ENTRY).toEqual({ OR: [{ postId: null }, { post: { is: { removedByModerationAt: null } } }] });
  });
});
