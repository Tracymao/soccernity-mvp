// Grassroots -- Enter your team. Frames: "4 Enter your team" form (desktop 7779:163838, mobile 7779:163993), success
// (7779:164060 / 7779:164189), team already entered (7779:164230 / 7779:164390), tournament not open (7779:164462 /
// 7779:164586), not signed in (7779:164622 / 7779:164735), no teams yet (7779:164762 / 7779:164886).
// Route: /grassroots/tournaments/:id/enter?area=<areaId>. Signed-in organisers only.
//
// Real data: GET /public/tournaments/:id, GET /users/me/teams (the teams the visitor runs), then
// POST /teams/:teamId/tournament-entries { tournamentId, areaId } (api/tournaments.ts).
//
// The server decides who may enter. Its refusal (403) is one plain sentence for every "not allowed" case (not your
// team, closed, an account that may not enter) and is shown as it comes; so is "already entered" (409). The page
// never guesses an age or a reason. The only person on the page is the signed-in organiser's own teams.
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import LoadingState from "../../../components/loading/LoadingState";
import { getMyTeams, type MyTeam } from "../../../api/grassrootsRoster";
import { submitTournamentEntry, TournamentsApiError } from "../../../api/tournaments";
import { getStoredAccessToken } from "../../../lib/session";
import { GUARDIAN_CONSENT_PENDING_CODE } from "../../community/writeRefusal";
import "../GrassrootsPage.css";
import { NotFound, messageOf, usePublicTournament, withArticle, type LoadState } from "./tournamentShared";

export default function EnterTeamPage() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const token = getStoredAccessToken();
  const { state, tournament, reload } = usePublicTournament(id);

  const [teamsState, setTeamsState] = useState<LoadState>("loading");
  const [teams, setTeams] = useState<MyTeam[]>([]);
  const [teamId, setTeamId] = useState("");
  const [areaId, setAreaId] = useState(search.get("area") ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [awaitingConsent, setAwaitingConsent] = useState(false);
  const [done, setDone] = useState<{ team: string; area: string } | null>(null);

  useEffect(() => {
    if (!token) return;
    let live = true;
    getMyTeams(token)
      .then((mine) => {
        if (!live) return;
        setTeams(mine.running);
        setTeamId((current) => current || mine.running[0]?.id || "");
        setTeamsState("loaded");
      })
      .catch(() => live && setTeamsState("error"));
    return () => {
      live = false;
    };
  }, [token]);

  const areaName = tournament?.areas.find((a) => a.id === areaId)?.name;
  const backTo =
    tournament && areaName
      ? `/grassroots/tournaments/${tournament.id}/areas/${areaId}`
      : tournament
        ? `/grassroots/tournaments/${tournament.id}`
        : "/grassroots/tournaments";
  const backLabel = areaName ?? tournament?.name ?? "Tournaments";

  const heading = (
    <>
      <Link to={backTo} className="tn-back">
        ← {backLabel}
      </Link>
      <header className="grassroots-form__header">
        <h1 className="grassroots-form__title">Enter your team</h1>
        {tournament && (
          <p className="grassroots-form__lede">
            {tournament.name}
            {areaName ? ` · ${tournament.areaLabel}: ${areaName}` : ""}
          </p>
        )}
      </header>
    </>
  );
  const shell = (body: ReactNode) => (
    <div className="grassroots-form">
      {heading}
      {body}
    </div>
  );

  if (state === "loading") return <LoadingState variant="page" label="Loading tournament…" />;
  if (state === "not-found") {
    // CH-H49: no tournament to name, so the back link goes to the list.
    return (
      <div className="grassroots-form">
        <Link to="/grassroots/tournaments" className="tn-back">
          ← Tournaments
        </Link>
        <NotFound back={null} />
      </div>
    );
  }
  if (state === "error" || !tournament) {
    return shell(
      <div className="tn-stack">
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load this tournament. Please try again shortly.
        </p>
        <button type="button" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline" onClick={reload}>
          Try again
        </button>
      </div>,
    );
  }

  if (!token) {
    return shell(
      <div className="tn-panel">
        <h2 className="tn-heading">Sign in to enter a team</h2>
        <p className="tn-meta">Only a team&rsquo;s organiser can enter it. Sign in to carry on.</p>
        <Link to="/login" className="grassroots-btn grassroots-btn--primary grassroots-btn--inline">
          Sign in
        </Link>
      </div>,
    );
  }

  if (!tournament.registrationOpen) {
    return shell(
      <div className="tn-panel">
        <h2 className="tn-heading">Entries are closed</h2>
        <p className="tn-meta">{tournament.name} is not taking entries right now.</p>
        <Link to={`/grassroots/tournaments/${tournament.id}`} className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline">
          Back to {tournament.name}
        </Link>
      </div>,
    );
  }

  if (teamsState === "loading") return <LoadingState variant="page" label="Loading your teams…" />;
  if (teamsState === "error") {
    return shell(
      <p className="grassroots-status grassroots-status--error" role="alert">
        Couldn&rsquo;t load your teams. Please try again shortly.
      </p>,
    );
  }

  if (teams.length === 0) {
    return shell(
      <div className="tn-panel">
        <h2 className="tn-heading">You have no teams yet</h2>
        <p className="tn-meta">Register your team first, then come back and enter it.</p>
        <Link to="/grassroots/register" className="grassroots-btn grassroots-btn--primary grassroots-btn--inline">
          Register your team
        </Link>
      </div>,
    );
  }

  if (done) {
    return shell(
      <div className="tn-panel">
        <span className="grassroots-success__disc" aria-hidden="true">
          ✓
        </span>
        <h2 className="tn-heading">Entry submitted</h2>
        <p className="tn-meta" role="status">
          {done.team} is entered in {done.area} and is waiting for approval. You can follow it under My entries.
        </p>
        <div className="tn-actions">
          <Link to="/grassroots#my-entries" className="grassroots-btn grassroots-btn--primary">
            View my entries
          </Link>
          <Link to={`/grassroots/tournaments/${tournament.id}`} className="grassroots-btn grassroots-btn--secondary">
            Back to {tournament.name}
          </Link>
        </div>
      </div>,
    );
  }

  const team = teams.find((t) => t.id === teamId);
  const canSubmit = Boolean(team && areaName && !submitting);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!token || !team || !areaName || submitting) return;
    setSubmitting(true);
    setError(null);
    setAwaitingConsent(false);
    try {
      await submitTournamentEntry(token, team.id, tournament!.id, areaId);
      setDone({ team: team.name, area: areaName });
    } catch (err) {
      if (err instanceof TournamentsApiError && err.status === 403 && err.code === GUARDIAN_CONSENT_PENDING_CODE) {
        setAwaitingConsent(true);
      }
      setError(messageOf(err, "Couldn't send that entry."));
    } finally {
      setSubmitting(false);
    }
  }

  return shell(
    <form className="grassroots-form__card" onSubmit={submit}>
      <fieldset className="tn-choices">
        <legend className="grassroots-field__label">Your team</legend>
        {teams.map((t) => (
          <label key={t.id} className={`tn-choice${t.id === teamId ? " tn-choice--on" : ""}`}>
            <input
              type="radio"
              name="tn-team"
              value={t.id}
              checked={t.id === teamId}
              onChange={() => {
                setTeamId(t.id);
                setError(null);
              }}
            />
            <span className="grassroots-card__monogram" aria-hidden="true">
              {t.name.trim()[0]?.toUpperCase() ?? "?"}
            </span>
            <span className="grassroots-card__info">
              <span className="grassroots-card__name">{t.name}</span>
              <span className="grassroots-card__meta">{t.city}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="grassroots-field">
        <label className="grassroots-field__label" htmlFor="tn-area">
          {tournament.areaLabel}
        </label>
        <select
          id="tn-area"
          className="grassroots-field__select"
          value={areaId}
          onChange={(e) => {
            setAreaId(e.target.value);
            setError(null);
          }}
        >
          <option value="" disabled>
            Choose {withArticle(tournament.areaLabel)}
          </option>
          {tournament.areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <p className="grassroots-field__hint">
          {team && areaName
            ? `You are entering ${team.name} in ${areaName}. An admin will check the entry before it appears.`
            : "An admin will check the entry before it appears."}
        </p>
      </div>

      {error && (
        <p className="tn-error" role="alert">
          <span>
            {error}
            {awaitingConsent && (
              <>
                {" "}
                <Link to="/guardian-consent">Check consent status</Link>
              </>
            )}
          </span>
        </p>
      )}

      <div className="tn-actions">
        <button type="submit" className="grassroots-btn grassroots-btn--primary" disabled={!canSubmit}>
          {submitting ? "Sending…" : "Submit entry"}
        </button>
        <Link to={backTo} className="grassroots-btn grassroots-btn--secondary">
          Cancel
        </Link>
      </div>
    </form>,
  );
}
