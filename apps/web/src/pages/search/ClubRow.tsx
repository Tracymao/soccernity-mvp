// One club in the search results (For you and Sport use the same row).
import { Link } from "react-router";
import type { SearchClubResult } from "../../api/search";
import { safeImageUrl } from "../../lib/safeImageUrl";

function clubPlace(club: SearchClubResult): string {
  const place = [club.league, club.country].filter(Boolean).join(" • ");
  return place || "Independent";
}

export default function ClubRow({ club }: { club: SearchClubResult }) {
  return (
    <li>
      <Link to={`/clubs/${club.id}`} className="search-page__club-row">
        {safeImageUrl(club.logoUrl) ? (
          <img src={safeImageUrl(club.logoUrl) as string} alt="" className="search-page__club-badge" width={40} height={40} />
        ) : (
          <span className="search-page__club-badge search-page__club-badge--initial" aria-hidden="true">
            {club.name.trim()[0]?.toUpperCase() ?? "?"}
          </span>
        )}
        <span className="search-page__club-meta">
          <span className="search-page__club-name">{club.name}</span>
          <span className="search-page__club-place">{clubPlace(club)}</span>
        </span>
      </Link>
    </li>
  );
}
