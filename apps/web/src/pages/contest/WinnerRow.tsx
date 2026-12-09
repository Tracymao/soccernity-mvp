import { Link } from "react-router";

// One name in a winners list (names only: no club, no counts). Shared by the Contest page and the past-contests pages.
function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0][0]?.toUpperCase() ?? "?";
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export default function WinnerRow({ name, label, to }: { name: string; label: string; to?: string }) {
  return (
    <li className="contest-winner">
      <span className="contest-winner__avatar" aria-hidden="true">
        {initialsFor(name)}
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
