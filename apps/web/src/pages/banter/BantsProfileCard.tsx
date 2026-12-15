// The Bants left-rail profile card (Decision Log #902). The signed-in person's own card: their picture (the
// header's avatar face, so the default avatar when there is no approved picture), their public name, @username,
// their real Followers and Following numbers, and a link to /profile.
//
// The numbers are the followerCount / followingCount the page's own GET /users/:id response carries (the same
// response ProfilePage loads), so no list is paged to count it. Posts is not shown: the API gives no post count
// for a profile, and counting posts is not cheap enough for a side card (see bantsProfileStats).
//
// States: loading (a quiet skeleton, never a placeholder name), loaded, load failed (one line + "Try again";
// never a half-empty card). The card never says "You" as a name.
import { Link } from "react-router";
import type { UserProfile } from "../../api/users";
import HeaderAvatarFace from "../../layout/HeaderAvatarFace";
import Skeleton from "../../components/loading/Skeleton";

export type ProfileCardState = "loading" | "loaded" | "error";

export interface ProfileStat {
  label: "Followers" | "Following";
  value: string;
}

/** The stats the card shows: Followers and Following when the API sent both real numbers, otherwise none.
 *  Never a dash and never a Posts stat (no post count exists on the profile response). */
export function bantsProfileStats(profile: Pick<UserProfile, "followerCount" | "followingCount">): ProfileStat[] {
  const { followerCount, followingCount } = profile;
  if (typeof followerCount !== "number" || typeof followingCount !== "number") return [];
  const format = new Intl.NumberFormat("en-GB");
  return [
    { label: "Followers", value: format.format(followerCount) },
    { label: "Following", value: format.format(followingCount) },
  ];
}

interface Props {
  state: ProfileCardState;
  profile: UserProfile | null;
  onReload: () => void;
}

export default function BantsProfileCard({ state, profile, onReload }: Props) {
  if (state === "loading" || (state === "loaded" && !profile)) {
    return (
      <div className="banter-card banter-profile" role="status" aria-busy="true">
        <span className="sn-visually-hidden">Loading your profile</span>
        <span className="banter-profile__avatar banter-profile__avatar--skeleton" aria-hidden="true" />
        <div className="banter-profile__skeleton" aria-hidden="true">
          <Skeleton width="55%" height={16} />
          <Skeleton width="35%" height={12} />
          <Skeleton width="80%" height={28} />
        </div>
      </div>
    );
  }

  if (state === "error" || !profile) {
    return (
      <div className="banter-card banter-profile">
        <p className="banter-profile__error" role="alert">
          We couldn&rsquo;t load your profile.
        </p>
        <button type="button" className="banter-retry banter-retry--panel" onClick={onReload}>
          Try again
        </button>
      </div>
    );
  }

  const stats = bantsProfileStats(profile);
  return (
    <div className="banter-card banter-profile">
      <span className="banter-profile__avatar" aria-hidden="true">
        <HeaderAvatarFace profile={profile} />
      </span>
      <p className="banter-profile__name">{profile.publicName}</p>
      {profile.username && <p className="banter-profile__handle">@{profile.username}</p>}
      {stats.length > 0 && (
        <div className="banter-profile__stats">
          {stats.map((stat) => (
            <span key={stat.label}>
              <strong>{stat.value}</strong> {stat.label}
            </span>
          ))}
        </div>
      )}
      <Link to="/profile" className="banter-profile__link">
        View profile
      </Link>
    </div>
  );
}
