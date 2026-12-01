// /competitions/:id (R119a, B-100 / B-052). Login required. No Figma frame exists; see
// docs/r119a-report.md. The enter, predict and vote screens are R119b and the results state R119c:
// until then the one primary action is drawn disabled (competitionState.ts, LIVE_ACTIONS).
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import {
  CompetitionApiError,
  getCompetition,
  type CompetitionDetail,
  type CompetitionFixture,
} from "../../api/competitions";
import Skeleton from "../../components/loading/Skeleton";
import { getStoredAccessToken } from "../../lib/session";
import { COMPETITION_COPY as copy, entriesCountText, picksMadeText } from "./competitionCopy";
import CompetitionRulesModal from "./CompetitionRulesModal";
import { TypeChip } from "./CompetitionsPage";
import { LIVE_ACTIONS, PILL_LABEL, pillFor, primaryAction } from "./competitionState";
import { CompetitionTime } from "./competitionTime";
import "./Competitions.css";

type LoadState = "loading" | "loaded" | "error" | "not-found";

function howItWorks(c: CompetitionDetail): string {
  if (c.mechanism === "custom") return c.customScoringText || copy.howCustomMissing;
  return c.mechanism === "accuracy" ? copy.howPrediction : copy.howCommentary;
}

function TimeLine({ c }: { c: CompetitionDetail }) {
  const upcoming = c.status === "open" && c.cannotEnterReason === "not_open_yet";
  const [label, iso] = upcoming
    ? [copy.opens, c.opensAt]
    : c.votingOpen && c.votingClosesAt
      ? [copy.votingEnds, c.votingClosesAt]
      : [c.status === "open" ? copy.closes : copy.closed, c.closesAt];
  return (
    <p className="competition-hero__meta">
      {label} <CompetitionTime iso={iso} /> · {entriesCountText(c.entryCount)}
    </p>
  );
}

function Fixtures({ c }: { c: CompetitionDetail }) {
  const entries = c.myEntries.filter((e) => !e.removed);
  const picksFor = (fixture: CompetitionFixture) =>
    entries.map((e) => {
      const p = e.predictions.find((x) => x.matchId === fixture.matchId);
      const prefix = entries.length > 1 ? `${copy.entry} ${e.sequence}` : copy.yourPick;
      const missing = entries.length > 1 ? `${prefix}: ${copy.noPick}` : copy.noPick;
      return { key: e.entryId, text: p ? `${prefix}: ${p.homeGoals}–${p.awayGoals}` : missing };
    });

  return (
    <section className="competition-section competition-stagger" aria-labelledby="competition-fixtures">
      <h2 className="competition-section__title" id="competition-fixtures">
        {copy.fixtures}
      </h2>
      <ul className="competition-fixtures">
        {c.fixtures.map((f) => (
          <li key={f.matchId} className="competition-fixture">
            <span className="competition-fixture__teams">
              {f.homeTeamName ?? copy.teamTbc} {copy.versus} {f.awayTeamName ?? copy.teamTbc}
            </span>
            <span className="competition-fixture__meta">
              <CompetitionTime iso={f.kickoffTime} />
              {f.leagueName ? ` · ${f.leagueName}` : ""}
            </span>
            <span className="competition-fixture__picks">
              {picksFor(f).map((pick) => (
                <span key={pick.key} className="competition-fixture__pick">
                  {pick.text}
                </span>
              ))}
              {(f.voided || f.locked) && (
                <span className="competition-chip competition-chip--neutral">{f.voided ? copy.voided : copy.locked}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OwnEntries({ c }: { c: CompetitionDetail }) {
  return (
    <section className="competition-section competition-stagger" aria-labelledby="competition-entries">
      <h2 className="competition-section__title" id="competition-entries">
        {copy.yourEntries}
      </h2>
      {c.myEntries.length === 0 ? (
        <p className="competition-body">{copy.noEntries}</p>
      ) : (
        <ul className="competition-entries">
          {c.myEntries.map((e) => (
            <li key={e.entryId} className="competition-entry">
              <span className="competition-entry__name">
                {copy.entry} {e.sequence}
              </span>
              <span className="competition-entry__meta">
                {copy.submitted} <CompetitionTime iso={e.submittedAt} />
                {c.type === "prediction" ? ` · ${picksMadeText(e.predictions.length, c.fixtures.length)}` : ""}
              </span>
              {e.removed ? (
                <span className="competition-chip competition-chip--neutral">{copy.removed}</span>
              ) : e.postId ? (
                <Link to={`/posts/${e.postId}`} className="competition-link">
                  {copy.viewPost}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PrimaryAction({ c }: { c: CompetitionDetail }) {
  const action = primaryAction(c);
  const live = LIVE_ACTIONS[action.kind] && !action.reason;
  return (
    <div className="competition-action competition-stagger">
      {live ? (
        <Link to={action.to} className="competition-button competition-button--primary">
          {action.label}
        </Link>
      ) : (
        <button
          type="button"
          className="competition-button competition-button--primary"
          disabled
          aria-describedby={action.reason ? "competition-action-reason" : undefined}
        >
          {action.label}
        </button>
      )}
      {action.reason && (
        <p className="competition-note" id="competition-action-reason">
          {action.reason}
        </p>
      )}
    </div>
  );
}

export default function CompetitionDetailPage() {
  const { id = "" } = useParams();
  const token = getStoredAccessToken();
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [data, setData] = useState<CompetitionDetail | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [rulesOpen, setRulesOpen] = useState(false);
  const closeRules = useCallback(() => setRulesOpen(false), []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setLoadState("loading");
    setData(null);
    getCompetition(token, id)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setLoadState("loaded");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoadState(error instanceof CompetitionApiError && error.status === 404 ? "not-found" : "error");
      });
    return () => {
      cancelled = true;
    };
  }, [token, id, attempt]);

  if (!token) {
    return (
      <div className="competition-status" role="status">
        {copy.loggedOut} <Link to="/login">{copy.logIn}</Link>
      </div>
    );
  }

  const back = (
    <p className="competition-back">
      <Link to="/competitions" className="competition-link">
        <span aria-hidden="true">‹ </span>
        {copy.backToList}
      </Link>
    </p>
  );

  if (loadState !== "loaded" || !data) {
    return (
      <div className="competition-page">
        {back}
        {loadState === "not-found" ? (
          <p className="competition-status" role="status">
            {copy.notFound}
          </p>
        ) : loadState === "error" ? (
          <div className="competition-status" role="alert">
            <p>{copy.detailError}</p>
            <button type="button" className="competition-button" onClick={() => setAttempt((n) => n + 1)}>
              {copy.retry}
            </button>
          </div>
        ) : (
          <div role="status" className="competition-list__skeletons">
            <span className="sn-visually-hidden">{copy.loadingDetail}</span>
            <div className="competition-card competition-card--skeleton" aria-hidden="true">
              <Skeleton width={96} height={24} />
              <Skeleton width="70%" height={32} />
              <Skeleton width="95%" />
              <Skeleton width="80%" />
            </div>
            <div className="competition-card competition-card--skeleton" aria-hidden="true">
              <Skeleton width="35%" height={20} />
              <Skeleton width="90%" />
            </div>
          </div>
        )}
      </div>
    );
  }

  const pill = pillFor(data);

  return (
    <div className="competition-page">
      {back}
      <header className="competition-hero competition-stagger">
        <div className="competition-hero__chips">
          <TypeChip type={data.type} />
          <span className={`competition-pill competition-pill--${pill}`}>{PILL_LABEL[pill]}</span>
        </div>
        <h1 className="competition-title">{data.name}</h1>
        <TimeLine c={data} />
        <p className="competition-brief">{data.entryBrief}</p>
      </header>

      {/* The results state is R119c: until then a published competition adds only its status pill. */}
      <PrimaryAction c={data} />

      <section className="competition-section competition-stagger competition-panel" aria-labelledby="competition-how">
        <h2 className="competition-section__title" id="competition-how">
          {copy.howItWorks}
        </h2>
        <p className="competition-body">{howItWorks(data)}</p>
        <button type="button" className="competition-link competition-link--button" onClick={() => setRulesOpen(true)}>
          {copy.rulesLink} <span aria-hidden="true">›</span>
        </button>
      </section>

      {data.type === "prediction" && data.fixtures.length > 0 && <Fixtures c={data} />}
      <OwnEntries c={data} />

      {rulesOpen && <CompetitionRulesModal onClose={closeRules} />}
    </div>
  );
}
