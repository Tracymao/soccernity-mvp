// Grassroots — Schedule a fixture. Figma source: "Grassroots — 3 Schedule
// Fixture — Desktop" (6369:16675), "— 4 Schedule Fixture (Opponent TBD) —
// Desktop" (6371:16908) and "— 5 Fixture Scheduled — Desktop"
// (6368:16610) + mobile pairs, "Soccernity-MVP" (weZWWqggy9j13eX8bhFgs6),
// from sprint-5/grassroots-record-keeping-screens (Decision Log #253) +
// sprint-5/grassroots-opponent-name-design (Decision Log #261).
// Route: /grassroots/:teamId/fixtures/new (team-scoped — teamAId = :teamId).
//
// Real data (Build Plan Section 4.5): GET /teams/:id (context) + POST
// /fixtures (api/grassroots.ts). The away side is exactly one of:
//   - a registered Soccernity team  → teamBId
//   - a team not on Soccernity      → opponentName (free text, #260/#261)
//   - decide later                  → neither
// Supplying both teamBId and opponentName is a 400 (grassroots.service.ts);
// the 3-way choice here makes that unreachable.
//
// scheduledAt is ONE ISO DateTime. The Figma reuses the shared "Calendar
// for scheduled task" component (date-only), but that component has no
// React equivalent in this app — native <input type="date"> + <input
// type="time"> are the honest equivalent, combined client-side. Flagged
// in this PR's report.
//
// POST /fixtures is JwtAuthGuard + GuardianConsentGuard, and the caller
// must be teamA's organiser (else 403 — Decision Log #255). We
// client-side guard on team.createdById === the token's `sub` so a
// non-organiser sees a clear message instead of a dead form; the server
// still enforces it.
//
// backend/team-organiser-flag: the client-side organiser guard above ANDs
// in the caller's own User.isTeamOrganiser flag too. In practice this is
// always true whenever team.createdById === the token's sub (the flag
// flips in the same transaction team creation does), so it's mostly
// defense-in-depth here — the meaningful new gating for this flag lives
// on GrassrootsFixturePage.tsx, which has no per-fixture ownership data
// to check at all.
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import {
  getTeamById,
  listTeams,
  createFixture,
  leagueTypeLabel,
  GrassrootsApiError,
  type Fixture,
  type GrassrootsTeam,
  type SensitiveFieldFlag,
} from "../api/grassroots";
import { getStoredAccessToken, decodeAccessToken } from "../lib/session";
import { isAwaitingConsent, sensitiveContentFlags } from "./grassroots/errors";
import SensitiveContentWarning from "./grassroots/SensitiveContentWarning";
import { fetchIsTeamOrganiser } from "./grassroots/organiser";
import "./grassroots/GrassrootsPage.css";
import "../styles/consentStatusLink.css";
import LoadingState from "../components/loading/LoadingState";

type LoadState = "loading" | "loaded" | "error" | "not-found" | "no-session" | "not-organiser";
type OpponentMode = "registered" | "other" | "later";

// The server's own rule (grassroots.service.ts FIXTURE_START_GRACE_MS): a match that has just kicked off can still be added.
const KICK_OFF_GRACE_MS = 2 * 60 * 60 * 1000;

const CONFIRM_DATE = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

// The earliest day the date box offers, in the organiser's own time zone.
function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function monogramFor(name: string): string {
  return name.trim()[0]?.toUpperCase() ?? "?";
}

export default function GrassrootsScheduleFixturePage() {
  const { teamId } = useParams<{ teamId: string }>();
  const token = getStoredAccessToken();
  const myId = token ? decodeAccessToken(token)?.sub : null;

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [team, setTeam] = useState<GrassrootsTeam | null>(null);

  const [oppMode, setOppMode] = useState<OpponentMode>("registered");
  const [oppCity, setOppCity] = useState("");
  const [oppResults, setOppResults] = useState<GrassrootsTeam[]>([]);
  const [oppSearching, setOppSearching] = useState(false);
  const [selectedOpp, setSelectedOpp] = useState<GrassrootsTeam | null>(null);
  const [opponentName, setOpponentName] = useState("");

  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [venue, setVenue] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [awaitingConsent, setAwaitingConsent] = useState(false);
  // Pre-publication sensitive-content screen (opponentName / venue): a 422
  // (nothing saved) shows a confirm-or-edit step; editing either screened
  // field withdraws it (see GrassrootsRegisterTeamPage).
  const [sensitiveFlags, setSensitiveFlags] = useState<SensitiveFieldFlag[] | null>(null);
  const [scheduled, setScheduled] = useState<Fixture | null>(null);

  const load = useCallback(async () => {
    if (!token) {
      setLoadState("no-session");
      return;
    }
    if (!teamId) {
      setLoadState("not-found");
      return;
    }
    setLoadState("loading");
    try {
      const t = await getTeamById(token, teamId);
      setTeam(t);
      if (myId && t.createdById === myId) {
        const isTeamOrganiser = await fetchIsTeamOrganiser(token, myId);
        setLoadState(isTeamOrganiser ? "loaded" : "not-organiser");
      } else {
        setLoadState("not-organiser");
      }
    } catch (err) {
      setLoadState(err instanceof GrassrootsApiError && err.status === 404 ? "not-found" : "error");
    }
  }, [token, teamId, myId]);

  useEffect(() => {
    load();
  }, [load]);

  // Debounced opponent search by city (GET /teams?city=), excluding this team.
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (oppMode !== "registered" || !token || oppCity.trim().length < 2) {
      setOppResults([]);
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setOppSearching(true);
      try {
        const page = await listTeams(token, { city: oppCity.trim() });
        setOppResults(page.items.filter((t) => t.id !== teamId));
      } catch {
        setOppResults([]);
      } finally {
        setOppSearching(false);
      }
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [oppCity, oppMode, token, teamId]);

  useEffect(() => {
    setSensitiveFlags(null);
  }, [opponentName, venue, oppMode]);

  const canSubmit =
    loadState === "loaded" &&
    date !== "" &&
    time !== "" &&
    !submitting &&
    (oppMode !== "other" || opponentName.trim().length > 0);

  async function submit(e: FormEvent | null, confirmSensitive = false) {
    e?.preventDefault();
    if (!token || !teamId || !canSubmit) return;
    setSubmitting(true);
    setError(null);
    setAwaitingConsent(false);

    const scheduledAt = new Date(`${date}T${time}`);
    if (Number.isNaN(scheduledAt.getTime())) {
      setError("That date and time don't look right.");
      setSubmitting(false);
      return;
    }
    if (scheduledAt.getTime() < Date.now() - KICK_OFF_GRACE_MS) {
      setError("Choose a date and time that has not passed yet.");
      setSubmitting(false);
      return;
    }

    try {
      const fixture = await createFixture(token, {
        teamAId: teamId,
        ...(oppMode === "registered" && selectedOpp ? { teamBId: selectedOpp.id } : {}),
        ...(oppMode === "other" ? { opponentName: opponentName.trim() } : {}),
        scheduledAt: scheduledAt.toISOString(),
        ...(venue.trim() ? { venue: venue.trim() } : {}),
        ...(confirmSensitive ? { confirmSensitive: true } : {}),
      });
      setScheduled(fixture);
    } catch (err) {
      const flags = sensitiveContentFlags(err);
      if (flags) {
        setSensitiveFlags(flags);
      } else if (isAwaitingConsent(err)) {
        setAwaitingConsent(true);
      } else {
        setError(err instanceof GrassrootsApiError ? err.message : "Couldn't schedule that fixture.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loadState === "no-session") {
    return (
      <div className="grassroots-status" role="status">
        Log in to schedule a fixture. <Link to="/login">Log in</Link>
      </div>
    );
  }

  if (loadState === "loading") {
    return (
      <LoadingState variant="page" className="grassroots-status" label="Loading…" />
    );
  }

  if (loadState === "not-found") {
    return (
      <div className="grassroots-form">
        <p className="grassroots-status" role="status">
          Team not found. <Link to="/grassroots">Back to all teams</Link>
        </p>
      </div>
    );
  }

  if (loadState === "error" || !team) {
    return (
      <div className="grassroots-form">
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load that team. Please try again shortly.
        </p>
      </div>
    );
  }

  if (loadState === "not-organiser") {
    return (
      <div className="grassroots-form">
        <p className="grassroots-status" role="status">
          You can only schedule fixtures for a team you registered.{" "}
          <Link to={`/grassroots/${team.id}`}>Back to {team.name}</Link>
        </p>
      </div>
    );
  }

  // --- Frame 5: confirmation ---------------------------------------
  if (scheduled) {
    const oppLabel =
      scheduled.teamB?.name ?? scheduled.opponentName ?? "an opponent to be confirmed";
    return (
      <div className="grassroots-success">
        <span className="grassroots-success__disc" aria-hidden="true">
          ✓
        </span>
        <div className="grassroots-form__header">
          <h1 className="grassroots-form__title">Fixture scheduled</h1>
          <p className="grassroots-form__lede">
            {team.name} vs {oppLabel} is on your team page. Come back to start the match and log the
            result once it&rsquo;s played.
          </p>
          <p className="grassroots-form__lede">{CONFIRM_DATE.format(new Date(scheduled.scheduledAt))}</p>
          {scheduled.teamB && !scheduled.teamBAcceptedAt && (
            <p className="grassroots-form__lede">{scheduled.teamB.name} needs to accept it first.</p>
          )}
        </div>
        <Link
          to={`/grassroots/fixtures/${scheduled.id}`}
          className="grassroots-btn grassroots-btn--primary"
        >
          Manage this fixture
        </Link>
        <Link to={`/grassroots/${team.id}`} className="grassroots-btn grassroots-btn--secondary">
          Back to team page
        </Link>
      </div>
    );
  }

  // --- Frames 3 / 4: the form -------------------------------------
  return (
    <form className="grassroots-form" onSubmit={submit}>
      <div className="grassroots-form__header">
        <p className="grassroots-form__eyebrow">GRASSROOTS</p>
        <h1 className="grassroots-form__title">Schedule a fixture</h1>
        <p className="grassroots-form__lede">
          Set the date, time and opponent. You can log the result yourself once the match is played.
        </p>
      </div>

      <div className="grassroots-form__card">
        <div className="grassroots-field">
          <span className="grassroots-field__label">Your team</span>
          <div className="grassroots-teamchip">
            <span className="grassroots-card__monogram" aria-hidden="true">
              {monogramFor(team.name)}
            </span>
            <span className="grassroots-card__info">
              <span className="grassroots-card__name">{team.name}</span>
              <span className="grassroots-card__meta">
                {team.city}  •  {leagueTypeLabel(team.leagueType)}
              </span>
            </span>
          </div>
        </div>

        <div className="grassroots-field">
          <span className="grassroots-field__label">Opponent</span>
          <div className="grassroots-segmented" role="radiogroup" aria-label="Opponent type">
            {(
              [
                ["registered", "Registered team"],
                ["other", "Other team"],
                ["later", "Decide later"],
              ] as [OpponentMode, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={oppMode === value}
                className={
                  oppMode === value
                    ? "grassroots-segmented__option grassroots-segmented__option--selected"
                    : "grassroots-segmented__option"
                }
                onClick={() => {
                  setOppMode(value);
                  setError(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {oppMode === "registered" && (
            <div className="grassroots-picker">
              {selectedOpp ? (
                <div className="grassroots-teamchip">
                  <span className="grassroots-card__monogram" aria-hidden="true">
                    {monogramFor(selectedOpp.name)}
                  </span>
                  <span className="grassroots-card__info">
                    <span className="grassroots-card__name">{selectedOpp.name}</span>
                    <span className="grassroots-card__meta">
                      {selectedOpp.city}  •  {leagueTypeLabel(selectedOpp.leagueType)}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="grassroots-linkback"
                    onClick={() => setSelectedOpp(null)}
                  >
                    Change
                  </button>
                </div>
              ) : (
                <>
                  <input
                    className="grassroots-field__input"
                    type="search"
                    placeholder="Search registered teams by city"
                    aria-label="Search registered teams by city"
                    value={oppCity}
                    onChange={(e) => setOppCity(e.target.value)}
                  />
                  {oppSearching && <LoadingState variant="inline" className="grassroots-field__hint" label="Searching…" />}
                  {!oppSearching && oppCity.trim().length >= 2 && oppResults.length === 0 && (
                    <p className="grassroots-field__hint">No registered teams found in that city.</p>
                  )}
                  {oppResults.length > 0 && (
                    <ul className="grassroots-picker__results">
                      {oppResults.map((t) => (
                        <li key={t.id}>
                          <button
                            type="button"
                            className="grassroots-picker__row"
                            onClick={() => setSelectedOpp(t)}
                          >
                            <span className="grassroots-card__monogram" aria-hidden="true">
                              {monogramFor(t.name)}
                            </span>
                            <span className="grassroots-card__info">
                              <span className="grassroots-card__name">{t.name}</span>
                              <span className="grassroots-card__meta">
                                {t.city}  •  {leagueTypeLabel(t.leagueType)}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
              <p className="grassroots-field__hint">
                Only teams already registered on Soccernity. There is no team-name search. Filter by
                city.
              </p>
            </div>
          )}

          {oppMode === "other" && (
            <>
              <input
                className="grassroots-field__input"
                type="text"
                placeholder="e.g. Riverside FC"
                aria-label="Opponent name"
                value={opponentName}
                maxLength={120}
                onChange={(e) => setOpponentName(e.target.value)}
              />
              <p className="grassroots-field__hint">
                A team that isn&rsquo;t on Soccernity. Shown by name on your team page, without a crest.
              </p>
            </>
          )}

          {oppMode === "later" && (
            <p className="grassroots-field__hint">
              The fixture shows as &ldquo;Opponent TBC&rdquo; on your team page until you add one.
            </p>
          )}
        </div>

        <div className="grassroots-field">
          <label className="grassroots-field__label" htmlFor="gr-fx-date">
            Match date
          </label>
          <input
            id="gr-fx-date"
            className="grassroots-field__input"
            type="date"
            min={todayIso()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>

        <div className="grassroots-field">
          <label className="grassroots-field__label" htmlFor="gr-fx-time">
            Kick-off time
          </label>
          <input
            id="gr-fx-time"
            className="grassroots-field__input"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </div>

        <div className="grassroots-field">
          <label className="grassroots-field__label" htmlFor="gr-fx-venue">
            Venue (optional)
          </label>
          <input
            id="gr-fx-venue"
            className="grassroots-field__input"
            type="text"
            placeholder="e.g. Teslim Balogun Stadium"
            value={venue}
            maxLength={200}
            onChange={(e) => setVenue(e.target.value)}
          />
        </div>
      </div>

      {awaitingConsent && (
        <p className="grassroots-form__error" role="alert">
          Your account is awaiting guardian consent, so you can&rsquo;t schedule a fixture yet.{" "}
          <Link to="/guardian-consent" className="consent-status-link">Check your consent status</Link>.
        </p>
      )}
      {error && (
        <p className="grassroots-form__error" role="alert">
          {error}
        </p>
      )}

      {sensitiveFlags ? (
        <SensitiveContentWarning
          flags={sensitiveFlags}
          busy={submitting}
          onEdit={() => setSensitiveFlags(null)}
          onConfirm={() => void submit(null, true)}
        />
      ) : (
        <button type="submit" className="grassroots-btn grassroots-btn--primary" disabled={!canSubmit}>
          {submitting ? "Scheduling…" : "Schedule fixture"}
        </button>
      )}

      <Link to={`/grassroots/${team.id}`} className="grassroots-linkback">
        Cancel
      </Link>
    </form>
  );
}
