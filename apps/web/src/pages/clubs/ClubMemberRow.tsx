// A single club-roster row: avatar (the default avatar) + display name + a
// Follow / Following toggle. Figma source: the "Member Row" pattern on
// frames 5841:9365 / 5841:9431 (sprint-2/club-fan-page-design), adapted
// from the Community post-card author block.
//
// The Follow / Following state seeds from the server's per-caller
// `isFollowing` flag on the roster entry (Decision Log #224), and then
// follows POST/DELETE /users/:id/follow's own response for in-session
// actions. The current user's own row renders without a Follow button
// (self-follow is a 400 -- users.service.ts), matching PostCard's
// isOwnPost handling.
import { followButtonLabel, followStateFrom, useFollowToggle } from "../../lib/useFollowToggle";
import type { ClubMember } from "../../api/clubs";
import PersonAvatar from "../../components/DefaultAvatar/PersonAvatar";

interface ClubMemberRowProps {
  member: ClubMember;
  accessToken: string;
  /** Omit / null when there is no signed-in user id to compare against. */
  currentUserId?: string | null;
}

export default function ClubMemberRow({ member, accessToken, currentUserId }: ClubMemberRowProps) {
  const { state, pending, error, toggle } = useFollowToggle(
    accessToken,
    member.id,
    followStateFrom({ following: member.isFollowing === true, requested: member.followRequested === true }),
  );

  const isSelf = currentUserId != null && member.id === currentUserId;

  return (
    <li className="clubs-roster__row">
      <div className="clubs-roster__identity">
        <span className="clubs-roster__avatar" aria-hidden="true">
          <PersonAvatar url={member.picture?.url} />
        </span>
        <span className="clubs-roster__name">{member.publicName}</span>
      </div>
      {!isSelf && (
        <button
          type="button"
          className={
            state === "following" ? "clubs-roster__follow clubs-roster__follow--following" : "clubs-roster__follow"
          }
          onClick={() => void toggle()}
          disabled={pending}
          aria-pressed={state !== "none"}
        >
          {pending ? "…" : followButtonLabel(state)}
        </button>
      )}
      {error && (
        <p className="clubs-join__error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
