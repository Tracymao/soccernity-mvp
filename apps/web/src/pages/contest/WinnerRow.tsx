import { Link } from "react-router";
import PersonAvatar from "../../components/DefaultAvatar/PersonAvatar";

// One name in a winners list (names only: no club, no counts). Shared by the Contest page and the past-contests pages.
export default function WinnerRow({
  name,
  label,
  to,
  pictureUrl,
}: {
  name: string;
  label: string;
  to?: string;
  /** Decision Log #933: the winner's approved picture, when the server sent one for this viewer. */
  pictureUrl?: string | null;
}) {
  return (
    <li className="contest-winner">
      <span className="contest-winner__avatar" aria-hidden="true">
        <PersonAvatar url={pictureUrl} />
      </span>
      {to ? (
        <Link to={to} className="contest-winner__name contest-winner__name--link">
          {name}
        </Link>
      ) : (
        <span className="contest-winner__name">{name}</span>
      )}
      <span className="contest-winner__round">{label}</span>
    </li>
  );
}
