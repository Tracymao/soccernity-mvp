// Grassroots — Manage a fixture / log its result. Figma source:
// "Grassroots — 6 Fixture Manage (Scheduled) — Desktop" (6372:17141),
// "— 7 Log Result (Live) — Desktop" (6372:17259) and "— 8 Result
// Confirmed (Full Time) — Desktop" (6373:17321) + mobile pairs,
// "Soccernity-MVP" (weZWWqggy9j13eX8bhFgs6), from
// sprint-5/grassroots-record-keeping-screens (Decision Log #253).
// Route: /grassroots/fixtures/:fixtureId — ONE status-driven route
// (frames 6/7/8 are the same screen at Fixture.status scheduled / live /
// full_time), matching the backend's single status machine.
//
// Real data (Build Plan Section 4.5, api/grassroots.ts):
//   - GET /fixtures/:id
//   - PATCH /fixtures/:id/status  { status: "live" | "full_time" } — only
//     scheduled→live and live→full_time are legal; every other transition
//     is a 409 NAMING the current + requested status (Decision Log #254),
//     surfaced verbatim here rather than hidden behind a disabled button.
//   - POST /fixtures/:id/result   { scoreA, scoreB } — "first write is
//     final": a second submission is a 409, which this page treats as an
//     EXPECTED, explained outcome (the fixture already has its one Result
//     row), not a generic failure (Decision Log #255).
//
// The write endpoints are JwtAuthGuard + GuardianConsentGuard and require
// the caller to manage one of the two teams (Decision Log #255). GET
// /fixtures/:id returns no `createdById` (FIXTURE_TEAM_SELECT is
// id/name/city/verified only), so this page CANNOT client-side guard
// PER-FIXTURE who the manager is — that gap is still real and still
// server-enforced as the last word either way.
//
// backend/team-organiser-flag narrows it, though: the manage actions
// (Start match / Log the result / End match & save result) are now
// gated on the caller's own User.isTeamOrganiser flag — "has this user
// EVER registered a Grassroots team," fetched alongside the fixture. A
// non-organiser (the common case for a random signed-in visitor who
// followed a link) sees a read-only view with a plain note instead of
// live action buttons, rather than a dead-end 403 after clicking. This
// is still UI-visibility only, not per-fixture authorization — a real
// organiser of a DIFFERENT team than either side of this fixture still
// gets the server's own 403 on submit, same as before.
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  cancelFixture,
  getFixtureById,
  getTeamById,
  logResult,
  updateFixtureStatus,
  withdrawFixture,
  GrassrootsApiError,
  type Fixture,
} from "../api/grassroots";
import { getStoredAccessToken, decodeAccessToken } from "../lib/session";
import { isAwaitingConsent } from "./grassroots/errors";
import { fetchIsTeamOrganiser } from "./grassroots/organiser";
import "./grassroots/GrassrootsPage.css";
import "../styles/consentStatusLink.css";
import LoadingState from "../components/loading/LoadingState";

type LoadState = "loading" | "loaded" | "error" | "not-found" | "no-session";
type Mode = "view" | "score";

const WHEN_FMT = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatWhen(iso: string): string {
  // "Saturday, 12 September 2026 at 15:00" -> "Saturday 12 September 2026  ·  15:00"
  const parts = WHEN_FMT.formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")} ${get("year")}  ·  ${get("hour")}:${get("minute")}`;
}

function awayLabel(fixture: Fixture): string {
  return fixture.teamB?.name ?? fixture.opponentName ?? "Opponent TBC";
}

function monogramFor(name: string): string {
  return name.trim()[0]?.toUpperCase() ?? "?";
}

function Stepper({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  disabled: boolean;
}) {
  return (
    <div className="grassroots-scorer">
      <span className="grassroots-scorer__mono" aria-hidden="true">
        {monogramFor(label)}
      </span>
      <span className="grassroots-scorer__name">{label}</span>
      <div className="grassroots-stepper">
        <button
          type="button"
          className="grassroots-stepper__btn"
          aria-label={`Decrease ${label} score`}
          onClick={() => onChange(Math.max(0, value - 1))}
          disabled={disabled || value === 0}
        >
          −
        </button>
        <span className="grassroots-stepper__value" aria-label={`${label} score`}>
          {value}
        </span>
        <button
          type="button"
          className="grassroots-stepper__btn"
          aria-label={`Increase ${label} score`}
          onClick={() => onChange(value + 1)}
          disabled={disabled}
        >
          +
        </button>
      </div>
    </div>
  );
}

export default function GrassrootsFixturePage() {
  const { fixtureId } = useParams<{ fixtureId: string }>();
  const token = getStoredAccessToken();
  const navigate = useNavigate();

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [fixture, setFixture] = useState<Fixture | null>(null);
  const [mode, setMode] = useState<Mode>("view");
  const [isTeamOrganiser, setIsTeamOrganiser] = useState(false);

  const [scoreA, setScoreA] = useState(0);
  const [scoreB, setScoreB] = useState(0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [awaitingConsent, setAwaitingConsent] = useState(false);
  const [justActed, setJustActed] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  // A33-A: the person organises the CREATING team (teamA) of this fixture. Only that organiser can withdraw it while it waits for
  // the other team. Read from GET /teams/:id (createdById) like the team page does; the server stays the real gate (403).
  const [isCreatingOrganiser, setIsCreatingOrganiser] = useState(false);
  const [confirmingWithdraw, setConfirmingWithdraw] = useState(false);

  const load = useCallback(async () => {
    if (!token) {
      setLoadState("no-session");
      return;
    }
    if (!fixtureId) {
      setLoadState("not-found");
      return;
    }
    setLoadState("loading");
    let fx: Fixture;
    try {
      fx = await getFixtureById(token, fixtureId);
      setFixture(fx);
      if (fx.result) {
        setScoreA(fx.result.scoreA);
        setScoreB(fx.result.scoreB);
      }
      setLoadState("loaded");
    } catch (err) {
      setLoadState(err instanceof GrassrootsApiError && err.status === 404 ? "not-found" : "error");
      return;
    }

    const myId = decodeAccessToken(token)?.sub;
    if (myId) {
      // Non-blocking — a failed profile fetch just hides manage UI, it
      // never breaks the fixture view itself.
      void fetchIsTeamOrganiser(token, myId).then(setIsTeamOrganiser);
      // Only a fixture still waiting for the other team can be withdrawn, so only then is the creating team looked up.
      if (fx.teamBId !== null && fx.teamBAcceptedAt === null && fx.status === "scheduled") {
        void (async () => {
          try {
            const teamA = await getTeamById(token, fx.teamAId);
            setIsCreatingOrganiser(teamA.createdById === myId);
          } catch {
            setIsCreatingOrganiser(false);
          }
        })();
      } else {
        setIsCreatingOrganiser(false);
      }
    }
  }, [token, fixtureId]);

  useEffect(() => {
    load();
  }, [load]);

  function handleError(err: unknown, fallback: string) {
    if (isAwaitingConsent(err)) {
      setAwaitingConsent(true);
      return;
    }
    setError(err instanceof GrassrootsApiError ? err.message : fallback);
    // A 409 means the fixture's state changed underneath us (another
    // organiser acted, or a stale page) — pull the fresh state so the UI
    // catches up.
    if (err instanceof GrassrootsApiError && err.status === 409) {
      void load();
    }
  }

  async function startMatch() {
    if (!token || !fixtureId || busy || !isTeamOrganiser) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setAwaitingConsent(false);
    try {
      const fx = await updateFixtureStatus(token, fixtureId, "live");
      setFixture(fx);
      setJustActed(false);
    } catch (err) {
      handleError(err, "Couldn't start the match.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelThisFixture() {
    if (!token || !fixtureId || busy || !isTeamOrganiser) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setAwaitingConsent(false);
    try {
      const fx = await cancelFixture(token, fixtureId);
      setFixture(fx);
      setConfirmingCancel(false);
    } catch (err) {
      setConfirmingCancel(false);
      handleError(err, "Couldn't cancel the fixture.");
    } finally {
      setBusy(false);
    }
  }

  // A33-A: the creating organiser takes back a fixture that is still waiting for the other team. On success the fixture is gone for
  // both teams, so the person goes to the creating team's page.
  async function withdrawThisFixture() {
    if (!token || !fixtureId || !fixture || busy || !isCreatingOrganiser) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setAwaitingConsent(false);
    try {
      await withdrawFixture(token, fixtureId);
      navigate(`/grassroots/${fixture.teamAId}`);
    } catch (err) {
      setConfirmingWithdraw(false);
      if (isAwaitingConsent(err)) {
        setAwaitingConsent(true);
      } else if (err instanceof GrassrootsApiError && err.status === 409) {
        // It was answered meanwhile (accepted, or it moved on): say so and pull the fresh state.
        setError("This fixture has already been answered.");
        void load();
      } else {
        setError("Couldn't withdraw it. Try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveResult() {
    if (!token || !fixtureId || busy || !isTeamOrganiser) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setAwaitingConsent(false);
    try {
      const fx = await logResult(token, fixtureId, { scoreA, scoreB });
      setFixture(fx);
      setMode("view");
      setJustActed(true);
    } catch (err) {
      if (err instanceof GrassrootsApiError && err.status === 409) {
        // "First write is final" — expected, not an error. Refetch so the
        // page shows the score that was actually recorded.
        setNotice(err.message);
        void load();
        setMode("view");
      } else {
        handleError(err, "Couldn't save the result.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (loadState === "no-session") {
    return (
      <div className="grassroots-status" role="status">
        Log in to manage this fixture. <Link to="/login">Log in</Link>
      </div>
    );
  }

  if (loadState === "loading") {
    return (
      <LoadingState variant="page" className="grassroots-status" label="Loading fixture…" />
    );
  }

  if (loadState === "not-found") {
    return (
      <div className="grassroots-form">
        <p className="grassroots-status" role="status">
          Fixture not found. <Link to="/grassroots">Back to teams</Link>
        </p>
      </div>
    );
  }

  if (loadState === "error" || !fixture) {
    return (
      <div className="grassroots-form">
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load that fixture. Please try again shortly.
        </p>
      </div>
    );
  }

  const home = fixture.teamA.name;
  const away = awayLabel(fixture);
  // A fixture against a registered team that has not accepted it yet. The server refuses to start it or score it until then.
  const waitingForAcceptance = fixture.teamBId !== null && fixture.teamBAcceptedAt === null;
  const backLink = (
    <Link to={`/grassroots/${fixture.teamAId}`} className="grassroots-linkback">
      ← {home}
    </Link>
  );

  const consentNotice = awaitingConsent && (
    <p className="grassroots-form__error" role="alert">
      Your account is awaiting guardian consent, so you can&rsquo;t update this fixture yet.{" "}
      <Link to="/guardian-consent" className="consent-status-link">Check your consent status</Link>.
    </p>
  );
  const errorNotice = error && (
    <p className="grassroots-form__error" role="alert">
      {error}
    </p>
  );

  // --- Score entry (from "live", or "already played" on a scheduled fixture) ---
  if (mode === "score" && !waitingForAcceptance) {
    return (
      <div className="grassroots-form">
        {backLink}
        <div className="grassroots-form__header">
          <h1 className="grassroots-form__title">Log the result</h1>
          <p className="grassroots-form__lede">
            Set the final score, then end the match to save it. Saving the result is what makes it
            public on your team page.
          </p>
        </div>

        <div className="grassroots-form__card">
          <div className="grassroots-scorers">
            <Stepper label={home} value={scoreA} onChange={setScoreA} disabled={busy} />
            <span className="grassroots-scorers__dash" aria-hidden="true">
              –
            </span>
            <Stepper label={away} value={scoreB} onChange={setScoreB} disabled={busy} />
          </div>
        </div>

        <div className="grassroots-callout">
          <p className="grassroots-callout__title">A fixture can only be scored once</p>
          <p className="grassroots-callout__body">
            Once you end the match the score is saved and published. Check it before you save.
          </p>
        </div>

        {consentNotice}
        {errorNotice}

        <button
          type="button"
          className="grassroots-btn grassroots-btn--primary"
          onClick={saveResult}
          disabled={busy}
        >
          {busy ? "Saving…" : "End match & save result"}
        </button>
        <button
          type="button"
          className="grassroots-btn grassroots-btn--secondary"
          onClick={() => {
            setMode("view");
            setError(null);
          }}
          disabled={busy}
        >
          Cancel
        </button>
      </div>
    );
  }

  // --- cancelled: read-only, terminal --------------------------------
  if (fixture.status === "cancelled") {
    return (
      <div className="grassroots-success">
        <div className="grassroots-form__header">
          <h1 className="grassroots-form__title">Fixture cancelled</h1>
          <p className="grassroots-form__lede">
            This fixture was cancelled. It stays on both team pages, marked Cancelled.
          </p>
        </div>

        {consentNotice}
        {errorNotice}

        <div className="grassroots-fixcard">
          <div className="grassroots-fixcard__top">
            <span className="grassroots-fixcard__when">{formatWhen(fixture.scheduledAt)}</span>
            <span className="grassroots-pill grassroots-pill--full-time">CANCELLED</span>
          </div>
          <div className="grassroots-fixcard__teams">
            <span className="grassroots-fixcard__side">
              <span className="grassroots-fixcard__sidemono" aria-hidden="true">
                {monogramFor(home)}
              </span>
              <span className="grassroots-fixcard__sidename">{home}</span>
            </span>
            <span className="grassroots-fixcard__vs">vs</span>
            <span className="grassroots-fixcard__side">
              <span className="grassroots-fixcard__sidemono" aria-hidden="true">
                {monogramFor(away)}
              </span>
              <span className="grassroots-fixcard__sidename">{away}</span>
            </span>
          </div>
          {fixture.venue && (
            <>
              <hr className="grassroots-team__divider" />
              <div className="grassroots-fixcard__meta">
                <span>Venue · {fixture.venue}</span>
              </div>
            </>
          )}
        </div>

        <Link to={`/grassroots/${fixture.teamAId}`} className="grassroots-btn grassroots-btn--secondary">
          Back to team page
        </Link>
      </div>
    );
  }

  // --- full_time: read-only result (frame 8) ---------------------------
  if (fixture.status === "full_time") {
    const r = fixture.result;
    return (
      <div className="grassroots-success">
        {justActed && (
          <span className="grassroots-success__disc" aria-hidden="true">
            ✓
          </span>
        )}
        <div className="grassroots-form__header">
          <h1 className="grassroots-form__title">{justActed ? "Result saved" : "Full time"}</h1>
          <p className="grassroots-form__lede">
            {justActed
              ? "The final score is live on your team page. Anyone can see it now."
              : "This fixture is over. The score below is on your team page."}
          </p>
        </div>

        {notice && (
          <p className="grassroots-callout__body" role="status">
            {notice}
          </p>
        )}
        {consentNotice}
        {errorNotice}

        <div className="grassroots-fixcard">
          <div className="grassroots-fixcard__top">
            <span className="grassroots-fixcard__when">{formatWhen(fixture.scheduledAt)}</span>
            <span className="grassroots-pill grassroots-pill--full-time">FULL TIME</span>
          </div>
          <div className="grassroots-fixcard__teams">
            <span className="grassroots-fixcard__side">
              <span className="grassroots-fixcard__sidemono" aria-hidden="true">
                {monogramFor(home)}
              </span>
              <span className="grassroots-fixcard__sidename">{home}</span>
            </span>
            {r ? (
              <span className="grassroots-fixcard__bigscore">
                {r.scoreA} - {r.scoreB}
              </span>
            ) : (
              <span className="grassroots-fixcard__vs">ended</span>
            )}
            <span className="grassroots-fixcard__side">
              <span className="grassroots-fixcard__sidemono" aria-hidden="true">
                {monogramFor(away)}
              </span>
              <span className="grassroots-fixcard__sidename">{away}</span>
            </span>
          </div>
          {fixture.venue && (
            <>
              <hr className="grassroots-team__divider" />
              <div className="grassroots-fixcard__meta">
                <span>Venue · {fixture.venue}</span>
              </div>
            </>
          )}
        </div>

        <Link to={`/grassroots/${fixture.teamAId}`} className="grassroots-btn grassroots-btn--primary">
          View on team page
        </Link>
        <Link to={`/grassroots/${fixture.teamAId}`} className="grassroots-btn grassroots-btn--secondary">
          Back to team page
        </Link>
      </div>
    );
  }

  // --- scheduled (frame 6) / live (frame 7 entry) --------------------
  const isLive = fixture.status === "live";
  // Opting out is for an accepted fixture that has not started. One still waiting for the other organiser to
  // accept has nothing to cancel yet (the server answers 409), so the Cancel button is not offered there: the other
  // organiser declines it (team page), and the organiser of the creating team withdraws it (the button below).
  const canCancel = !isLive && !waitingForAcceptance;
  // A33-A: a fixture still waiting for the other team is withdrawn (not cancelled) by the organiser of the creating team.
  const canWithdraw = waitingForAcceptance && !isLive && isCreatingOrganiser && fixture.status === "scheduled";
  return (
    <div className="grassroots-form">
      {backLink}
      <div className="grassroots-form__header">
        <h1 className="grassroots-form__title">{isLive ? "Match in play" : "Match day"}</h1>
        <p className="grassroots-form__lede">
          {isLive
            ? "The match is live. Set the final score and end the match to save it."
            : waitingForAcceptance
              ? `This fixture is waiting for the organiser of ${away} to accept it. You can start it once they have.`
              : "When the match kicks off, start it here. You'll be able to log the score while it's in play."}
        </p>
      </div>

      {notice && (
        <p className="grassroots-callout__body" role="status">
          {notice}
        </p>
      )}

      <div className="grassroots-fixcard">
        <div className="grassroots-fixcard__top">
          <span className="grassroots-fixcard__when">{formatWhen(fixture.scheduledAt)}</span>
          <span className={isLive ? "grassroots-pill grassroots-pill--live" : "grassroots-pill"}>
            {isLive && <span className="grassroots-pill__dot" aria-hidden="true" />}
            {isLive ? "LIVE" : waitingForAcceptance ? "AWAITING REPLY" : "SCHEDULED"}
          </span>
        </div>
        <div className="grassroots-fixcard__teams">
          <span className="grassroots-fixcard__side">
            <span className="grassroots-fixcard__sidemono" aria-hidden="true">
              {monogramFor(home)}
            </span>
            <span className="grassroots-fixcard__sidename">{home}</span>
          </span>
          <span className="grassroots-fixcard__vs">vs</span>
          <span className="grassroots-fixcard__side grassroots-fixcard__side--right">
            <span className="grassroots-fixcard__sidemono" aria-hidden="true">
              {monogramFor(away)}
            </span>
            <span className="grassroots-fixcard__sidename">{away}</span>
          </span>
        </div>
        {fixture.venue && (
          <>
            <hr className="grassroots-team__divider" />
            <div className="grassroots-fixcard__meta">
              <span>Venue · {fixture.venue}</span>
            </div>
          </>
        )}
      </div>

      {consentNotice}
      {errorNotice}

      {!isTeamOrganiser && (
        <div className="grassroots-callout">
          <p className="grassroots-callout__body">
            Only a team organiser can start this match or log its result.
          </p>
        </div>
      )}

      {isTeamOrganiser &&
        (isLive ? (
          <button
            type="button"
            className="grassroots-btn grassroots-btn--primary"
            onClick={() => {
              setMode("score");
              setError(null);
            }}
            disabled={busy}
          >
            Log the result
          </button>
        ) : (
          <>
            {!waitingForAcceptance && (
              <>
                <button
                  type="button"
                  className="grassroots-btn grassroots-btn--primary"
                  onClick={startMatch}
                  disabled={busy}
                >
                  {busy ? "Starting…" : "Start match"}
                </button>
                <button
                  type="button"
                  className="grassroots-btn grassroots-btn--secondary"
                  onClick={() => {
                    setMode("score");
                    setError(null);
                  }}
                  disabled={busy}
                >
                  The match has already been played. Log the result
                </button>
              </>
            )}
            {canWithdraw &&
              (confirmingWithdraw ? (
                <div className="grassroots-callout" role="group" aria-label="Withdraw this fixture">
                  <p className="grassroots-callout__body">
                    {`Withdraw this fixture? It\u2019s removed for both teams, and the organiser of ${fixture.teamB?.name ?? "the other team"} is told.`}
                  </p>
                  <button
                    type="button"
                    className="grassroots-btn grassroots-btn--primary"
                    onClick={withdrawThisFixture}
                    disabled={busy}
                  >
                    {busy ? "Withdrawing…" : "Yes, withdraw it"}
                  </button>
                  <button
                    type="button"
                    className="grassroots-btn grassroots-btn--secondary"
                    onClick={() => setConfirmingWithdraw(false)}
                    disabled={busy}
                  >
                    Keep the fixture
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="grassroots-btn grassroots-btn--secondary"
                  onClick={() => {
                    setConfirmingWithdraw(true);
                    setError(null);
                  }}
                  disabled={busy}
                >
                  Withdraw this fixture
                </button>
              ))}
            {canCancel &&
              (confirmingCancel ? (
                <div className="grassroots-callout" role="group" aria-label="Cancel this fixture">
                  <p className="grassroots-callout__body">
                    Cancel this fixture? It stays on both team pages, marked Cancelled, and the other team&rsquo;s
                    organiser is told. You can&rsquo;t undo this.
                  </p>
                  <button
                    type="button"
                    className="grassroots-btn grassroots-btn--primary"
                    onClick={cancelThisFixture}
                    disabled={busy}
                  >
                    {busy ? "Cancelling…" : "Yes, cancel the fixture"}
                  </button>
                  <button
                    type="button"
                    className="grassroots-btn grassroots-btn--secondary"
                    onClick={() => setConfirmingCancel(false)}
                    disabled={busy}
                  >
                    Keep the fixture
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="grassroots-btn grassroots-btn--secondary"
                  onClick={() => {
                    setConfirmingCancel(true);
                    setError(null);
                  }}
                  disabled={busy}
                >
                  Cancel this fixture
                </button>
              ))}
          </>
        ))}
    </div>
  );
}
