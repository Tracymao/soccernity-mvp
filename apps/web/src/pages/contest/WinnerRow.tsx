import { Link } from "react-router";
import DefaultAvatar from "../../components/DefaultAvatar/DefaultAvatar";

// One name in a winners list (names only: no club, no counts). Shared by the Contest page and the past-contests pages.
export default function WinnerRow({ name, label, to }: { name: string; label: string; to?: string }) {
  return (
    <li className="contest-winner">
      <span className="contest-winner__avatar" aria-hidden="true">
        <DefaultAvatar />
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
