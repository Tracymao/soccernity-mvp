// The frame and the shared states of the predict, enter and vote screens (R119b): logged out, loading,
// not found, error with Retry, and a "you can't do this" message, each with a way back.
import type { ReactNode } from "react";
import { Link } from "react-router";
import Skeleton from "../../components/loading/Skeleton";
import { COMPETITION_COPY as base, COMPETITION_PLAY_COPY as copy } from "./competitionCopy";
import "./Competitions.css";
import "./CompetitionPlay.css";

export function CompetitionShell({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div className="competition-page">
      <p className="competition-back">
        <Link to={`/competitions/${id}`} className="competition-link">
          <span aria-hidden="true">‹ </span>
          {copy.backToCompetition}
        </Link>
      </p>
      {children}
    </div>
  );
}

export function CompetitionLoggedOut() {
  return (
    <div className="competition-status" role="status">
      {base.loggedOut} <Link to="/login">{base.logIn}</Link>
    </div>
  );
}

/** Closed, not eligible or nothing to show: one sentence and the way back. */
export function CompetitionMessage({ id, message }: { id: string; message: string }) {
  return (
    <div className="competition-status competition-fade" role="status">
      <p>{message}</p>
      <Link to={`/competitions/${id}`} className="competition-button">
        {copy.backToCompetition}
      </Link>
    </div>
  );
}

export function CompetitionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="competition-status" role="alert">
      <p>{message}</p>
      <button type="button" className="competition-button" onClick={onRetry}>
        {base.retry}
      </button>
    </div>
  );
}

export function CompetitionSkeletons({ label, count = 3 }: { label: string; count?: number }) {
  return (
    <div role="status" className="competition-list__skeletons">
      <span className="sn-visually-hidden">{label}</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="competition-card competition-card--skeleton" aria-hidden="true">
          <Skeleton width="55%" height={24} />
          <Skeleton width="90%" />
          <Skeleton width="40%" height={44} />
        </div>
      ))}
    </div>
  );
}
