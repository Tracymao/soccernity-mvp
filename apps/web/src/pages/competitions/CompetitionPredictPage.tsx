// /competitions/:id/predict and /competitions/:id/entries/:entryId (R119b, B-100 / B-052). The player's
// own picks only: everything here comes from `myEntries` of GET /competitions/:id, and the entry list of
// other players is never requested. A pick saves itself; the server decides whether it is still in time.
import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import {
  createCompetitionEntry,
  type CompetitionFixture,
  type CompetitionOwnEntry,
} from "../../api/competitions";
import { getStoredAccessToken } from "../../lib/session";
import {
  COMPETITION_COPY as base,
  COMPETITION_PLAY_COPY as copy,
  NOT_ELIGIBLE_COPY,
  entryPositionText,
  goalsLabel,
  picksHeaderText,
  savedAnnouncement,
} from "./competitionCopy";
import { refusalText } from "./competitionRefusal";
import {
  CompetitionError,
  CompetitionLoggedOut,
  CompetitionMessage,
  CompetitionShell,
  CompetitionSkeletons,
} from "./CompetitionScreen";
import { CompetitionTime } from "./competitionTime";
import ScoreStepper from "./ScoreStepper";
import { useCompetition } from "./useCompetition";
import { pickKey, usePredictionAutosave, type Draft, type Goals, type PickState } from "./usePredictionAutosave";

const systemNow = () => Date.now();

interface RowProps {
  fixture: CompetitionFixture;
  server: Goals | undefined;
  pick: PickState | undefined;
  now: number;
  onChange: (draft: Draft) => void;
  onRetry: () => void;
}

function LockIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <path
        d="M4.5 7V5a3.5 3.5 0 017 0v2M3.5 7h9v7h-9z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MatchRow({ fixture, server, pick, now, onChange, onRetry }: RowProps) {
  const home = fixture.homeTeamName ?? base.teamTbc;
  const away = fixture.awayTeamName ?? base.teamTbc;
  const pastKickoff = now >= new Date(fixture.kickoffTime).getTime();
  const locked = fixture.voided || fixture.locked || pastKickoff;
  // A locked row shows what the server holds, never an unsent change.
  const saved = pick?.saved ?? server;
  const draft = pick?.draft ?? { home: saved?.homeGoals ?? null, away: saved?.awayGoals ?? null };
  const status = pick?.status ?? (saved ? "saved" : undefined);

  const side = (team: string, value: number | null, shown: number | undefined, set: (v: number | null) => void) => (
    <div className="competition-match__side">
      <span className="competition-match__team">{team}</span>
      {locked ? (
        <span className="competition-match__score">{shown ?? "–"}</span>
      ) : (
        <ScoreStepper team={team} label={goalsLabel(team)} value={value} onChange={set} />
      )}
    </div>
  );

  let state;
  if (fixture.voided) {
    state = (
      <>
        <span className="competition-chip competition-chip--neutral">{copy.voided}</span>
        <span>{copy.voidedNote}</span>
      </>
    );
  } else if (locked) {
    state = (
      <>
        <span className="competition-mark">
          <LockIcon />
          {/* A match the provider shows as postponed or live is locked before its kickoff time. */}
          {pastKickoff ? copy.lockedAtKickoff : copy.locked}
        </span>
        {!saved && <span>{copy.noPick}</span>}
      </>
    );
  } else if (status === "saving") {
    state = <span>{copy.saving}</span>;
  } else if (status === "failed") {
    state = (
      <>
        <span className="competition-error-line" role="alert">
          {copy.failed} {pick?.error}
        </span>
        <button type="button" className="competition-button competition-button--small" onClick={onRetry}>
          {copy.retry}
        </button>
      </>
    );
  } else if (status === "incomplete") {
    state = <span>{copy.needBoth}</span>;
  } else if (status === "saved") {
    state = (
      <span className="competition-mark competition-mark--saved competition-fade">
        <span aria-hidden="true">✓</span>
        {copy.saved}
      </span>
    );
  } else {
    state = <span>{copy.noPick}</span>;
  }

  return (
    <li
      className={`competition-match${locked ? " competition-match--locked" : ""}`}
      aria-label={`${home} ${base.versus} ${away}`}
    >
      <p className="competition-match__kickoff">
        <CompetitionTime iso={fixture.kickoffTime} />
        {fixture.leagueName ? ` · ${fixture.leagueName}` : ""}
      </p>
      <div className="competition-match__sides">
        {side(home, draft.home, saved?.homeGoals, (value) => onChange({ home: value, away: draft.away }))}
        {side(away, draft.away, saved?.awayGoals, (value) => onChange({ home: draft.home, away: value }))}
      </div>
      <div className="competition-match__state">{state}</div>
    </li>
  );
}

export default function CompetitionPredictPage({ now: clock = systemNow }: { now?: () => number }) {
  const { id = "", entryId } = useParams();
  const token = getStoredAccessToken();
  const navigate = useNavigate();
  const { state, data, retry, refresh } = useCompetition(token, id);
  const [now, setNow] = useState(clock);
  const [announcement, setAnnouncement] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Rows lock at their kickoff while the page is open.
  useEffect(() => {
    const timer = setInterval(() => setNow(clock()), 1000);
    return () => clearInterval(timer);
  }, [clock]);

  const onSaved = useCallback(
    (matchId: string, goals: Goals) => {
      const fixture = data?.fixtures.find((f) => f.matchId === matchId);
      const home = fixture?.homeTeamName ?? base.teamTbc;
      const away = fixture?.awayTeamName ?? base.teamTbc;
      setAnnouncement(savedAnnouncement(home, away, goals.homeGoals, goals.awayGoals));
    },
    [data],
  );
  const onLocked = useCallback(() => {
    setAnnouncement(copy.locked);
    void refresh().catch(() => undefined);
  }, [refresh]);
  const { picks, change, retry: retryPick } = usePredictionAutosave({ token, competitionId: id, onSaved, onLocked });

  if (!token) return <CompetitionLoggedOut />;
  if (state !== "loaded" || !data) {
    return (
      <CompetitionShell id={id}>
        {state === "not-found" ? (
          <CompetitionMessage id={id} message={base.notFound} />
        ) : state === "error" ? (
          <CompetitionError message={copy.loadError} onRetry={retry} />
        ) : (
          <CompetitionSkeletons label={copy.loading} />
        )}
      </CompetitionShell>
    );
  }
  if (data.type !== "prediction") return <Navigate to={`/competitions/${id}`} replace />;

  const message = (text: string) => (
    <CompetitionShell id={id}>
      <h1 className="competition-title">{data.name}</h1>
      <CompetitionMessage id={id} message={text} />
    </CompetitionShell>
  );

  if (data.notEligibleBecause) return message(NOT_ELIGIBLE_COPY[data.notEligibleBecause]);
  if (data.cannotEnterReason === "not_open_yet") return message(copy.notOpenYet);
  // Picks are taken while Open or Closed (entries closed), never once results exist.
  if (data.status !== "open" && data.status !== "closed") return message(copy.predictClosed);

  async function addEntry() {
    setAdding(true);
    setAddError(null);
    try {
      const created = await createCompetitionEntry(token as string, id);
      await refresh();
      navigate(`/competitions/${id}/entries/${created.entryId}`);
    } catch (error) {
      setAddError(refusalText(error));
    } finally {
      setAdding(false);
    }
  }

  const addFailed = addError && (
    <p className="competition-error-line" role="alert">
      {addError}
    </p>
  );
  const entries = data.myEntries.filter((e) => !e.removed);

  if (entries.length === 0) {
    if (!data.canEnter) return message(copy.predictClosed);
    return (
      <CompetitionShell id={id}>
        <header className="competition-header">
          <h1 className="competition-title">{data.name}</h1>
          <p className="competition-note">{copy.predictScoring}</p>
        </header>
        <div className="competition-status">
          <p>{copy.startTitle}</p>
          <button
            type="button"
            className="competition-button competition-button--primary"
            disabled={adding}
            onClick={() => void addEntry()}
          >
            {adding ? copy.adding : copy.startAction}
          </button>
          {addFailed}
        </div>
      </CompetitionShell>
    );
  }

  const index = entryId ? entries.findIndex((e) => e.entryId === entryId) : 0;
  const entry: CompetitionOwnEntry | undefined = entries[index];
  if (!entry) return message(copy.entryUnavailable);

  const serverPick = (matchId: string): Goals | undefined => {
    const p = entry.predictions.find((x) => x.matchId === matchId);
    return p ? { homeGoals: p.homeGoals, awayGoals: p.awayGoals } : undefined;
  };
  const savedPick = (matchId: string) => picks[pickKey(entry.entryId, matchId)]?.saved ?? serverPick(matchId);
  const counted = data.fixtures.filter((f) => !f.voided);
  const made = counted.filter((f) => savedPick(f.matchId)).length;

  const arrow = (target: CompetitionOwnEntry | undefined, label: string, glyph: string) =>
    target ? (
      <Link to={`/competitions/${id}/entries/${target.entryId}`} className="competition-switcher__arrow" aria-label={label}>
        <span aria-hidden="true">{glyph}</span>
      </Link>
    ) : (
      <span className="competition-switcher__arrow competition-switcher__arrow--off" aria-hidden="true">
        {glyph}
      </span>
    );

  return (
    <CompetitionShell id={id}>
      <header className="competition-header">
        <p className="competition-eyebrow">{copy.predictTitle}</p>
        <h1 className="competition-title">{data.name}</h1>
        <p className="competition-play__count">{picksHeaderText(made, counted.length)}</p>
        <p className="competition-note">{copy.predictScoring}</p>
      </header>

      {(entries.length > 1 || data.canEnter) && (
        <div className="competition-play__bar">
          {entries.length > 1 && (
            <nav className="competition-switcher" aria-label={copy.switcherLabel}>
              {arrow(entries[index - 1], copy.previousEntry, "‹")}
              <span className="competition-switcher__label">{entryPositionText(index + 1, entries.length)}</span>
              {arrow(entries[index + 1], copy.nextEntry, "›")}
            </nav>
          )}
          {data.canEnter && (
            <button type="button" className="competition-button" disabled={adding} onClick={() => void addEntry()}>
              {adding ? copy.adding : copy.addEntry}
            </button>
          )}
        </div>
      )}
      {data.maxEntriesPerUser > 1 && data.cannotEnterReason === "limit_reached" && (
        <p className="competition-note">{copy.allEntriesUsed}</p>
      )}
      {addFailed}

      <ul className="competition-matches competition-fade" key={entry.entryId}>
        {data.fixtures.map((fixture) => {
          const key = pickKey(entry.entryId, fixture.matchId);
          return (
            <MatchRow
              key={fixture.matchId}
              fixture={fixture}
              server={serverPick(fixture.matchId)}
              pick={picks[key]}
              now={now}
              onChange={(draft) => change(entry.entryId, fixture.matchId, draft, savedPick(fixture.matchId))}
              onRetry={() => retryPick(key)}
            />
          );
        })}
      </ul>

      <p className="sn-visually-hidden" aria-live="polite" data-testid="pick-announcement">
        {announcement}
      </p>
    </CompetitionShell>
  );
}
