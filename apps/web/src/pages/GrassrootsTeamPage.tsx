// Grassroots — Public Team Page. Figma source: "Grassroots — 9 Public
// Team Page (Verified) — Desktop" (6373:17444) / "— 10 Public Team Page
// (No Fixtures, Unverified) — Desktop" (6374:17501) and their mobile
// pairs, "Soccernity-MVP" (weZWWqggy9j13eX8bhFgs6), from
// sprint-5/grassroots-record-keeping-screens (Decision Log #253) +
// sprint-5/grassroots-opponent-name-design (Decision Log #261).
// Route: /grassroots/:teamId.
//
// Real data (Build Plan Section 4.5, GrassrootsService):
//   - GET /teams/:id            — monogram, name, city • type, verified
//     badge                                            (api/grassroots.ts)
//   - GET /teams/:id/fixtures   — every fixture the team is in (as teamA
//     or teamB), keyset-paginated; split client-side into Upcoming
//     (no result) and Results (has a result)
//
// Won / Drew / Lost and the "{our} – {their}" score are derived
// client-side from the fixture's single Result row (scoreA / scoreB) and
// which side this team is — there is NO stored outcome, points or
// standings model (Decision Log #253). The away-opponent label falls back
// to "Opponent TBC" only when the fixture has neither a registered teamB
// nor a free-text opponentName (Decision Log #260 / #261) — that fallback
// string is owned here, the API never returns it.
//
// CH-H35 added the "Players" section (grassroots/TeamRoster.tsx): the
// roster, join / leave, and the organiser's controls.
// Deliberately NOT here: no lineups, squad numbers, stats, league table,
// season, club-style feed. No organiser CTA — the token payload is { sub, role }
// only, so the client can't tell if the viewer owns the team, and
// Section 4.5 encodes no permission model (Decision Log #253 §6.7). The
// schedule / manage flows are reached from the register/schedule
// confirmations in the organiser-flow PR, not conditionally shown here.
//
// GET /teams/:id is JwtAuthGuard-only, not public (Decision Log #269),
// despite the "Public Team Page" Figma name — a no-session visit shows a
// "log in" prompt and never calls the API. A missing / 404 team renders
// an honest "Team not found" state with a link back to /grassroots.
//
// backend/team-organiser-flag: the "Schedule a fixture" / per-fixture
// "Manage" affordances are gated on BOTH the existing per-team ownership
// check (team.createdById === the token's sub) AND the caller's own
// User.isTeamOrganiser flag (fetched alongside the team/fixtures). The
// two signals are almost always in lockstep (isTeamOrganiser flips true
// in the same transaction that creates a team), so this is mostly
// defense-in-depth here — real value is that a fresh, never-organised
// user shows manage UI nowhere in Grassroots, immediately after
// registering their first team, without a re-login.
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import {
  acceptFixture,
  declineFixture,
  getTeamById,
  getTeamFixtures,
  getWaitingFixtures,
  leagueTypeLabel,
  opponentLabel,
  GrassrootsApiError,
  type Fixture,
  type GrassrootsTeam,
  type WaitingFixture,
} from "../api/grassroots";
import { getStoredAccessToken, decodeAccessToken } from "../lib/session";
import { fetchIsTeamOrganiser } from "./grassroots/organiser";
import "./grassroots/GrassrootsPage.css";
import TeamRoster from "./grassroots/TeamRoster";
import LoadingState from "../components/loading/LoadingState";

type LoadState = "loading" | "loaded" | "error" | "not-found" | "no-session";
type SectionState = "loading" | "loaded" | "error";

function monogramFor(name: string): string {
  return name.trim()[0]?.toUpperCase() ?? "?";
}

function metaLine(team: GrassrootsTeam): string {
  return `${team.city}  •  ${leagueTypeLabel(team.leagueType)}`;
}

// "v {opponent}": the Figma fixture row, with a single space.
function opponentRowLabel(fixture: Fixture, teamId: string): string {
  return `v ${opponentLabel(fixture, teamId)}`;
}

const DAY_FMT = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short" });
const TIME_FMT = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });

function formatDay(iso: string): string {
  return DAY_FMT.format(new Date(iso)).toUpperCase();
}

function formatTime(iso: string): string {
  return TIME_FMT.format(new Date(iso));
}

// This team's score first, then the opponent's — regardless of home/away.
function scoreFromPerspective(fixture: Fixture, teamId: string): { ours: number; theirs: number } | null {
  if (!fixture.result) return null;
  const isHome = fixture.teamAId === teamId;
  return isHome
    ? { ours: fixture.result.scoreA, theirs: fixture.result.scoreB }
    : { ours: fixture.result.scoreB, theirs: fixture.result.scoreA };
}

function outcomeLabel(score: { ours: number; theirs: number }): string {
  if (score.ours > score.theirs) return "Won";
  if (score.ours < score.theirs) return "Lost";
  return "Drew";
}

// The opponent has a crest (monogram) when it's a registered team; the
// free-text / fully-TBC opponent gets the outlined "?" no-crest tile.
function opponentIsRegistered(fixture: Fixture, teamId: string): boolean {
  return fixture.teamBId === teamId || fixture.teamB != null;
}

function OpponentCrest({ fixture, teamId }: { fixture: Fixture; teamId: string }) {
  const label = opponentLabel(fixture, teamId);
  if (opponentIsRegistered(fixture, teamId)) {
    return (
      <span className="grassroots-fixture__crest" aria-hidden="true">
        {monogramFor(label)}
      </span>
    );
  }
  return (
    <span className="grassroots-fixture__crest grassroots-fixture__crest--none" aria-hidden="true">
      ?
    </span>
  );
}

// A fixture this team created against another registered team that has not accepted it yet (the API always sends
// teamBAcceptedAt; a missing field is treated as accepted so an older response never shows a false "waiting").
function isWaitingForOpponent(fixture: Fixture, teamId: string): boolean {
  return fixture.teamAId === teamId && fixture.teamB != null && fixture.teamBAcceptedAt === null;
}

// A fixture against a registered team that has not accepted it yet, whichever side is looking.
function isAwaitingReply(fixture: Fixture): boolean {
  return fixture.status === "scheduled" && fixture.teamBId != null && fixture.teamBAcceptedAt === null;
}

function StatusPill({ fixture }: { fixture: Fixture }) {
  const { status } = fixture;
  if (status === "live") {
    return (
      <span className="grassroots-pill grassroots-pill--live">
        <span className="grassroots-pill__dot" aria-hidden="true" /> LIVE
      </span>
    );
  }
  if (status === "full_time") {
    return <span className="grassroots-pill grassroots-pill--full-time">FULL TIME</span>;
  }
  if (status === "cancelled") {
    return <span className="grassroots-pill grassroots-pill--full-time">CANCELLED</span>;
  }
  return <span className="grassroots-pill">{isAwaitingReply(fixture) ? "AWAITING REPLY" : "SCHEDULED"}</span>;
}

export default function GrassrootsTeamPage() {
  const { teamId } = useParams<{ teamId: string }>();
  const token = getStoredAccessToken();
  // Display-convenience only (never a trust boundary — the server enforces
  // the organiser check on every write). GET /teams/:id returns
  // createdById, and the access token's `sub` IS the user id, so we can
  // show the organiser their own schedule/manage affordances.
  const myId = token ? decodeAccessToken(token)?.sub : null;

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [team, setTeam] = useState<GrassrootsTeam | null>(null);
  const [isTeamOrganiser, setIsTeamOrganiser] = useState(false);

  const [fixturesState, setFixturesState] = useState<SectionState>("loading");
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [fixturesCursor, setFixturesCursor] = useState<string | null>(null);
  const [fixturesLoadingMore, setFixturesLoadingMore] = useState(false);

  // Fixtures another organiser created against this team, waiting for this team's organiser to accept. Only fetched
  // for the team's own organiser (the server returns just the caller's own, so this is display convenience only).
  const [waiting, setWaiting] = useState<WaitingFixture[]>([]);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  // The fixture whose "Decline this fixture?" question is open, and the one being declined right now.
  const [confirmingDeclineId, setConfirmingDeclineId] = useState<string | null>(null);
  const [decliningId, setDecliningId] = useState<string | null>(null);
  const [acceptError, setAcceptError] = useState<string | null>(null);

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

    let teamResult: GrassrootsTeam;
    try {
      teamResult = await getTeamById(token, teamId);
    } catch (err) {
      setLoadState(err instanceof GrassrootsApiError && err.status === 404 ? "not-found" : "error");
      return;
    }
    setTeam(teamResult);
    setLoadState("loaded");

    if (myId) {
      // Non-blocking — a failed profile fetch just hides manage UI, it
      // never breaks the team/fixtures view.
      void fetchIsTeamOrganiser(token, myId).then(setIsTeamOrganiser);
    }

    setFixturesState("loading");
    try {
      const page = await getTeamFixtures(token, teamId);
      setFixtures(page.items);
      setFixturesCursor(page.nextCursor);
      setFixturesState("loaded");
    } catch {
      setFixturesState("error");
    }
  }, [token, teamId, myId]);

  useEffect(() => {
    load();
  }, [load]);

  const teamOwnerId = team?.createdById ?? null;
  const loadedTeamId = team?.id ?? null;
  useEffect(() => {
    // Non-blocking, like the profile fetch: a failure just means no waiting list, never a broken page.
    if (!token || !myId || !loadedTeamId || teamOwnerId !== myId) {
      setWaiting([]);
      return;
    }
    let cancelled = false;
    void getWaitingFixtures(token)
      .then((page) => {
        if (!cancelled) setWaiting(page.items.filter((f) => f.teamB.id === loadedTeamId));
      })
      .catch(() => {
        if (!cancelled) setWaiting([]);
      });
    return () => {
      cancelled = true;
    };
  }, [token, myId, loadedTeamId, teamOwnerId]);

  async function accept(fixtureId: string) {
    if (!token || acceptingId) return;
    setAcceptingId(fixtureId);
    setAcceptError(null);
    try {
      const accepted = await acceptFixture(token, fixtureId);
      // It now counts: leave the waiting list and show up with the team's other fixtures.
      setWaiting((prev) => prev.filter((f) => f.id !== fixtureId));
      setFixtures((prev) => (prev.some((f) => f.id === accepted.id) ? prev : [...prev, accepted]));
    } catch {
      setAcceptError("Couldn't accept that fixture. Please try again.");
    } finally {
      setAcceptingId(null);
    }
  }

  async function decline(fixtureId: string) {
    if (!token || acceptingId || decliningId) return;
    setDecliningId(fixtureId);
    setAcceptError(null);
    try {
      await declineFixture(token, fixtureId);
      // It is removed for both teams: leave the waiting list.
      setWaiting((prev) => prev.filter((f) => f.id !== fixtureId));
      setConfirmingDeclineId(null);
    } catch {
      setAcceptError("Couldn't decline that fixture. Please try again.");
    } finally {
      setDecliningId(null);
    }
  }

  async function loadMoreFixtures() {
    if (!token || !teamId || !fixturesCursor || fixturesLoadingMore) return;
    setFixturesLoadingMore(true);
    try {
      const page = await getTeamFixtures(token, teamId, fixturesCursor);
      setFixtures((prev) => [...prev, ...page.items]);
      setFixturesCursor(page.nextCursor);
    } catch {
      /* keep what we have; the button stays and can be retried */
    } finally {
      setFixturesLoadingMore(false);
    }
  }

  if (loadState === "no-session") {
    return (
      <div className="grassroots-status" role="status">
        Log in to view this team. <Link to="/login">Log in</Link>
      </div>
    );
  }

  if (loadState === "loading") {
    return (
      <LoadingState variant="page" className="grassroots-status" label="Loading team…" />
    );
  }

  if (loadState === "not-found") {
    return (
      <div className="grassroots-team">
        <Link to="/grassroots" className="grassroots-back">
          ← Teams
        </Link>
        <p className="grassroots-status" role="status">
          Team not found. <Link to="/grassroots">Back to all teams</Link>
        </p>
      </div>
    );
  }

  if (loadState === "error" || !team) {
    return (
      <div className="grassroots-team">
        <Link to="/grassroots" className="grassroots-back">
          ← Teams
        </Link>
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load this team. Please try again shortly.
        </p>
      </div>
    );
  }

  const results = fixtures
    .filter((f) => f.result != null)
    .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
  const upcoming = fixtures
    .filter((f) => f.result == null)
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

  // The organiser (the person who registered this team) gets the
  // schedule / manage affordances the Figma team page deliberately did
  // NOT design conditionally (Decision Log #253 §6.7 — "nothing tells the
  // client whether the viewer is the organiser"). In code we DO know:
  // GET /teams/:id returns createdById and the token's `sub` is the user
  // id. Still display-only — every write is server-enforced (#255).
  //
  // canManage additionally requires isTeamOrganiser (backend/team-organiser-flag)
  // — the create/manage-action visibility split this app now honors
  // everywhere in Grassroots, not just per-team ownership.
  const isOrganiser = myId != null && team.createdById === myId;
  const canManage = isOrganiser && isTeamOrganiser;

  return (
    <div className="grassroots-team">
      <Link to="/grassroots" className="grassroots-back">
        ← Teams
      </Link>

      <div className="grassroots-team__identity">
        <span className="grassroots-team__monogram" aria-hidden="true">
          {monogramFor(team.name)}
        </span>
        <div className="grassroots-team__text">
          <h1 className="grassroots-team__name">{team.name}</h1>
          <p className="grassroots-team__meta">{metaLine(team)}</p>
          {team.verified ? (
            <span className="grassroots-badge grassroots-badge--verified">
              <span aria-hidden="true">✓</span> VERIFIED TEAM
            </span>
          ) : (
            <span className="grassroots-badge grassroots-badge--unverified">COMMUNITY TEAM · UNVERIFIED</span>
          )}
        </div>
      </div>

      {canManage && (
        <div className="grassroots-team__organiser">
          <Link
            to={`/grassroots/${team.id}/fixtures/new`}
            className="grassroots-btn grassroots-btn--primary grassroots-btn--inline"
          >
            Schedule a fixture
          </Link>
        </div>
      )}

      <hr className="grassroots-team__divider" />

      {token && (
        <TeamRoster
          key={team.id}
          token={token}
          teamId={team.id}
          teamName={team.name}
          myId={myId ?? null}
          isOrganiser={isOrganiser}
          hasOrganiser={Boolean(team.createdById)}
        />
      )}

      <hr className="grassroots-team__divider" />

      {canManage && waiting.length > 0 && (
        <section className="grassroots-section" aria-labelledby="grassroots-waiting">
          <div className="grassroots-section__head">
            <h2 id="grassroots-waiting" className="grassroots-section__title">
              Fixtures waiting for you
            </h2>
            <span className="grassroots-section__count">
              {waiting.length} {waiting.length === 1 ? "fixture" : "fixtures"}
            </span>
          </div>
          {acceptError && (
            <p className="grassroots-status grassroots-status--error" role="alert">
              {acceptError}
            </p>
          )}
          <ul className="grassroots-fixtures">
            {waiting.map((fixture) => (
              <li key={fixture.id} className={confirmingDeclineId === fixture.id ? "grassroots-fixture grassroots-fixture--confirming" : "grassroots-fixture"}>
                <span className="grassroots-fixture__date">
                  <span className="grassroots-fixture__day">{formatDay(fixture.scheduledAt)}</span>
                  <span className="grassroots-fixture__time">{formatTime(fixture.scheduledAt)}</span>
                </span>
                <span className="grassroots-fixture__opponent">
                  <span className="grassroots-fixture__crest" aria-hidden="true">
                    {monogramFor(fixture.teamA.name)}
                  </span>
                  <span className="grassroots-fixture__text">
                    <span className="grassroots-fixture__name">{`v ${fixture.teamA.name}`}</span>
                    {fixture.venue && <span className="grassroots-fixture__venue">{fixture.venue}</span>}
                  </span>
                </span>
                {confirmingDeclineId === fixture.id ? (
                  <>
                    <span className="grassroots-fixture__name">
                      {`Decline this fixture? It will be removed for both teams, and the organiser of ${fixture.teamA.name} is told.`}
                    </span>
                    <button
                      type="button"
                      className="grassroots-btn grassroots-btn--primary grassroots-btn--inline"
                      onClick={() => decline(fixture.id)}
                      disabled={decliningId !== null}
                    >
                      {decliningId === fixture.id ? "Declining…" : "Yes, decline it"}
                    </button>
                    <button
                      type="button"
                      className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline"
                      onClick={() => setConfirmingDeclineId(null)}
                      disabled={decliningId !== null}
                    >
                      Keep the fixture
                    </button>
                  </>
                ) : (
                  <span className="grassroots-fixture__actions">
                    <button
                      type="button"
                      className="grassroots-btn grassroots-btn--primary grassroots-btn--inline"
                      onClick={() => accept(fixture.id)}
                      disabled={acceptingId !== null || decliningId !== null}
                    >
                      {acceptingId === fixture.id ? "Accepting…" : "Accept"}
                    </button>
                    <button
                      type="button"
                      className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline"
                      onClick={() => {
                        setAcceptError(null);
                        setConfirmingDeclineId(fixture.id);
                      }}
                      disabled={acceptingId !== null || decliningId !== null}
                    >
                      Decline
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {fixturesState === "loading" && (
        <LoadingState variant="section" className="grassroots-status" label="Loading fixtures…" />
      )}

      {fixturesState === "error" && (
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load this team&rsquo;s fixtures.
        </p>
      )}

      {fixturesState === "loaded" && fixtures.length === 0 && (
        <div className="grassroots-empty">
          <p className="grassroots-empty__title">No fixtures yet</p>
          <p className="grassroots-empty__body">
            {canManage
              ? `${team.name} has no matches yet. Schedule one to start logging fixtures and results.`
              : `${team.name} has not scheduled any matches. Fixtures and results appear here as soon as the team's organiser adds them.`}
          </p>
          {canManage && (
            <Link
              to={`/grassroots/${team.id}/fixtures/new`}
              className="grassroots-btn grassroots-btn--primary grassroots-btn--inline"
            >
              Schedule a fixture
            </Link>
          )}
        </div>
      )}

      {fixturesState === "loaded" && upcoming.length > 0 && (
        <section className="grassroots-section" aria-labelledby="grassroots-upcoming">
          <div className="grassroots-section__head">
            <h2 id="grassroots-upcoming" className="grassroots-section__title">
              Upcoming fixtures
            </h2>
            <span className="grassroots-section__count">
              {upcoming.length} {upcoming.length === 1 ? "fixture" : "fixtures"}
            </span>
          </div>
          <ul className="grassroots-fixtures">
            {upcoming.map((fixture) => (
              <li
                key={fixture.id}
                className={isAwaitingReply(fixture) ? "grassroots-fixture grassroots-fixture--waiting" : "grassroots-fixture"}
              >
                <span className="grassroots-fixture__date">
                  <span className="grassroots-fixture__day">{formatDay(fixture.scheduledAt)}</span>
                  <span className="grassroots-fixture__time">{formatTime(fixture.scheduledAt)}</span>
                </span>
                <span className="grassroots-fixture__opponent">
                  <OpponentCrest fixture={fixture} teamId={team.id} />
                  <span className="grassroots-fixture__text">
                    <span className="grassroots-fixture__name">{opponentRowLabel(fixture, team.id)}</span>
                    {fixture.venue && <span className="grassroots-fixture__venue">{fixture.venue}</span>}
                    {canManage && isWaitingForOpponent(fixture, team.id) && (
                      <span className="grassroots-fixture__venue">Waiting for {fixture.teamB?.name} to accept</span>
                    )}
                  </span>
                </span>
                <StatusPill fixture={fixture} />
                {canManage && fixture.status !== "cancelled" && (
                  <Link to={`/grassroots/fixtures/${fixture.id}`} className="grassroots-fixture__manage">
                    Manage
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {fixturesState === "loaded" && upcoming.length > 0 && results.length > 0 && (
        <hr className="grassroots-team__divider" />
      )}

      {fixturesState === "loaded" && results.length > 0 && (
        <section className="grassroots-section" aria-labelledby="grassroots-results">
          <div className="grassroots-section__head">
            <h2 id="grassroots-results" className="grassroots-section__title">
              Results
            </h2>
            <span className="grassroots-section__count">{results.length} played</span>
          </div>
          <ul className="grassroots-fixtures">
            {results.map((fixture) => {
              const score = scoreFromPerspective(fixture, team.id)!;
              return (
                <li key={fixture.id} className="grassroots-fixture">
                  <span className="grassroots-fixture__date">
                    <span className="grassroots-fixture__day">{formatDay(fixture.scheduledAt)}</span>
                    <span className="grassroots-fixture__time">{outcomeLabel(score)}</span>
                  </span>
                  <span className="grassroots-fixture__opponent">
                    <OpponentCrest fixture={fixture} teamId={team.id} />
                    <span className="grassroots-fixture__name">{opponentRowLabel(fixture, team.id)}</span>
                  </span>
                  <span className="grassroots-fixture__score">
                    {score.ours} - {score.theirs}
                  </span>
                  <StatusPill fixture={fixture} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {fixturesCursor && fixturesState === "loaded" && (
        <button
          type="button"
          className="grassroots-load-more"
          onClick={loadMoreFixtures}
          disabled={fixturesLoadingMore}
        >
          {fixturesLoadingMore ? "Loading…" : "Load more fixtures"}
        </button>
      )}
    </div>
  );
}
