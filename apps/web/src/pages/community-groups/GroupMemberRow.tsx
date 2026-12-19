// A single Community Group roster row: avatar (the default avatar) + display name +
// a Follow / Following toggle. Figma source: the "Member Row" pattern on
// frames 6453:18580 / 6454:18580 (sprint-3/community-groups-design),
// adapted from ClubMemberRow.tsx (identical roster shape).
//
// GET /community-groups/:id/members returns, per entry, the caller's own
// follow state for the member (services/api CommunityGroupMemberView):
// `isFollowing`, and `followRequested` for a waiting (or recently declined,
// which looks the same) follow request to an under-18 member -- no @handle
// (no such `User` column, Decision Log #58). The button starts from
// followStateFrom of those two (so "Following", "Requested" or "Follow",
// the same as the profile page), and then follows POST/DELETE
// /users/:id/follow's own response for in-session actions. An older response
// without the fields starts as "Follow".
//
// The current user's own row renders without a Follow button (self-follow
// is a 400 -- users.service.ts), matching ClubMemberRow / PostCard.
import { followButtonLabel, followStateFrom, useFollowToggle } from "../../lib/useFollowToggle";
import type { CommunityGroupMember } from "../../api/community-groups";
import PersonAvatar from "../../components/DefaultAvatar/PersonAvatar";

interface GroupMemberRowProps {
  member: CommunityGroupMember;
  accessToken: string;
  /** Omit / null when there is no signed-in user id to compare against. */
  currentUserId?: string | null;
}

export default function GroupMemberRow({ member, accessToken, currentUserId }: GroupMemberRowProps) {
  const { state, pending, error, toggle } = useFollowToggle(
    accessToken,
    member.id,
    followStateFrom({ following: member.isFollowing === true, requested: member.followRequested === true }),
  );

  const isSelf = currentUserId != null && member.id === currentUserId;

  return (
    <li className="groups-roster__row">
      <div className="groups-roster__identity">
        <span className="groups-roster__avatar" aria-hidden="true">
          <PersonAvatar url={member.picture?.url} />
        </span>
        <span className="groups-roster__name">{member.publicName}</span>
      </div>
      {!isSelf && (
        <button
          type="button"
          className={state === "following" ? "groups-roster__follow groups-roster__follow--following" : "groups-roster__follow"}
          onClick={() => void toggle()}
          disabled={pending}
          aria-pressed={state !== "none"}
        >
          {pending ? "…" : followButtonLabel(state)}
        </button>
      )}
      {error && (
        <p className="groups-join__error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
