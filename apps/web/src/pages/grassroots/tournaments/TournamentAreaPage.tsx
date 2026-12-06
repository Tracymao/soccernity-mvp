// Grassroots -- Area page. Frames: "3 Area page" public (desktop 7778:163233, mobile 7778:163382), signed-in organiser
// with "Enter your team" (7778:163445 / 7778:163607), empty public and organiser (7778:163681 and 7778:163827, with
// their mobile twins), registration closed (7778:163997 / 7778:164160). Route:
// /grassroots/tournaments/:id/areas/:areaId. PUBLIC.
//
// Real data: GET /public/tournaments/:id (the tournament's name, status and area label) and GET
// /public/tournaments/:id/areas/:areaId/teams (the approved teams: a name and a city, nothing about any person, so
// a team is not a link: the API gives no team id).
//
// "Show more" (TRN-2D3, frames: more 7809:169183 / 7809:169370, loading 7809:169471 / 7809:169658, error 7809:169759 /
// 7809:169947, end 7809:170049 / 7809:170235): the list asks for 50 teams and reads the next 50 with the `nextCursor`
// the API answered (TRN-2D1). Rows already shown stay while more load or a read fails; the end line shows only after
// at least one Show more. The count beside the heading is the tournament page's approved count for this area while
// more remain (the teams endpoint has no total), and the number of rows once all are shown.
//
// "Enter your team" is shown to a signed-in visitor while registration is open. Whether the visitor runs a team,
// and whether they may enter at all, is the server's call on the next page, not guessed here.
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import LoadingState from "../../../components/loading/LoadingState";
import { getPublicAreaTeams, TournamentsApiError, type PublicAreaTeams } from "../../../api/tournaments";
import { getStoredAccessToken } from "../../../lib/session";
import "../GrassrootsPage.css";
import {
  AREA_TEAMS_PAGE_SIZE,
  NotFound,
  ShowMore,
  StatusPill,
  teamCountLabel,
  usePublicTournament,
  useShowMore,
  type LoadState,
} from "./tournamentShared";

export default function TournamentAreaPage() {
  const { id, areaId } = useParams();
  const token = getStoredAccessToken();
  const { state: tournamentState, tournament, reload: reloadTournament } = usePublicTournament(id);
  const [teamsState, setTeamsState] = useState<LoadState>("loading");
  const [teams, setTeams] = useState<PublicAreaTeams | null>(null);
  const more = useShowMore();
  const { reset } = more;

  const loadTeams = useCallback(async () => {
    reset();
    if (!id || !areaId) {
      setTeamsState("not-found");
      return;
    }
    setTeamsState("loading");
    try {
      setTeams(await getPublicAreaTeams(id, areaId, { limit: AREA_TEAMS_PAGE_SIZE }));
      setTeamsState("loaded");
    } catch (err) {
      setTeamsState(err instanceof TournamentsApiError && err.status === 404 ? "not-found" : "error");
    }
  }, [id, areaId, reset]);

  const showMore = () => {
    if (!id || !areaId || !teams?.nextCursor || more.state === "loading") return;
    void more.run(
      () => getPublicAreaTeams(id, areaId, { limit: AREA_TEAMS_PAGE_SIZE, cursor: teams.nextCursor }),
      (page) => setTeams((current) => (current ? { ...current, teams: [...current.teams, ...page.teams], nextCursor: page.nextCursor } : current)),
    );
  };

  useEffect(() => {
    void loadTeams();
  }, [loadTeams]);

  const backTo = tournament ? `/grassroots/tournaments/${tournament.id}` : "/grassroots/tournaments";
  const back = (
    <Link to={backTo} className="tn-back">
      ← {tournament?.name ?? "Tournaments"}
    </Link>
  );

  if (tournamentState === "loading" || (tournamentState === "loaded" && teamsState === "loading")) {
    return <LoadingState variant="page" label="Loading…" />;
  }
  if (tournamentState === "not-found" || teamsState === "not-found") {
    return (
      <div className="grassroots-page">
        {back}
        <NotFound back={null} />
      </div>
    );
  }
  if (tournamentState === "error" || teamsState === "error" || !tournament || !teams) {
    return (
      <div className="grassroots-page">
        {back}
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load this page. Please try again shortly.
        </p>
        <button
          type="button"
          className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline"
          onClick={() => {
            void reloadTournament();
            void loadTeams();
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  const canEnter = Boolean(token) && tournament.registrationOpen;
  const hasMore = teams.nextCursor !== null;
  const approved = tournament.areas.find((a) => a.id === areaId)?.approvedTeamCount ?? 0;
  const shownCount = hasMore ? Math.max(approved, teams.teams.length) : teams.teams.length;

  return (
    <div className="grassroots-page">
      {back}
      <header className="tn-head">
        <h1 className="tn-title">{teams.areaName}</h1>
        <p className="tn-meta">
          {tournament.areaLabel} in {tournament.name}
        </p>
        <StatusPill tournament={tournament} />
        {canEnter && (
          <div>
            <Link
              to={`/grassroots/tournaments/${tournament.id}/enter?area=${encodeURIComponent(areaId ?? "")}`}
              className="grassroots-btn grassroots-btn--primary grassroots-btn--inline"
            >
              Enter your team
            </Link>
          </div>
        )}
      </header>

      <section className="tn-stack" aria-labelledby="tn-teams-title">
        <div className="tn-heading-row">
          <h2 className="tn-heading" id="tn-teams-title">
            Approved teams
          </h2>
          <span className="tn-count">{teamCountLabel(shownCount)}</span>
        </div>
        {teams.teams.length === 0 ? (
          <div className="grassroots-empty">
            <p className="grassroots-empty__title">No approved teams yet</p>
            <p className="grassroots-empty__body">A team shows here once an admin has approved its entry.</p>
          </div>
        ) : (
          <ul className="grassroots-list">
            {teams.teams.map((team, index) => (
              <li key={`${index}-${team.name}`}>
                <div className="grassroots-card">
                  <div className="grassroots-card__row">
                    <span className="grassroots-card__monogram" aria-hidden="true">
                      {team.name.trim()[0]?.toUpperCase() ?? "?"}
                    </span>
                    <span className="grassroots-card__info">
                      <span className="grassroots-card__name">{team.name}</span>
                      <span className="grassroots-card__meta">{team.city}</span>
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        <ShowMore
          hasMore={hasMore}
          state={more.state}
          shownMore={more.shownMore}
          onShowMore={showMore}
          errorText="We couldn’t load more teams in this area."
          endText="That’s all the teams in this area."
        />
      </section>
    </div>
  );
}
