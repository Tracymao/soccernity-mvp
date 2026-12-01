// A Prediction competition's fixtures: the attached list and, while it is a draft and the admin may
// write, a search of Sports Hub matches by date, league and team. Matches are attached by their public id.
import { useEffect, useState, type FormEvent } from "react";
import {
  attachFixtures,
  detachFixture,
  listSportsFixtures,
  listSportsLeagues,
  type CompetitionDetail,
  type SportsLeague,
  type SportsMatch,
} from "../../api/competitions";
import { AdminApiError } from "../../api/adminClient";
import { ErrorCallout } from "./competitionShared";
import { formatLondon, toLondonInput } from "./londonTime";

const messageOf = (err: unknown) =>
  err instanceof AdminApiError ? err.message : "Something went wrong. Please try again.";

const matchName = (home: string | null, away: string | null) => `${home ?? "Unknown"} v ${away ?? "Unknown"}`;

function sentence(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function FixtureSearch({
  attached,
  busy,
  onAttach,
}: {
  attached: Set<string>;
  busy: boolean;
  onAttach: (matchId: string) => void;
}) {
  const [date, setDate] = useState(() => toLondonInput(Date.now()).slice(0, 10));
  const [league, setLeague] = useState("");
  const [team, setTeam] = useState("");
  const [leagues, setLeagues] = useState<SportsLeague[]>([]);
  // The search the results belong to, so "Load more" never mixes two searches.
  const [searched, setSearched] = useState<{ date: string; league: string } | null>(null);
  const [matches, setMatches] = useState<SportsMatch[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listSportsLeagues()
      .then((res) => {
        if (!cancelled) setLeagues(res.items);
      })
      .catch(() => {
        // The league filter is optional; "All leagues" still works.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function run(search: { date: string; league: string }, cursor?: string) {
    setLoading(true);
    setError(null);
    if (!cursor) {
      setMatches([]);
      setNextCursor(null);
    }
    try {
      const page = await listSportsFixtures({ date: search.date, league: search.league || undefined, cursor });
      setMatches((current) => (cursor ? [...current, ...page.items] : page.items));
      setNextCursor(page.nextCursor);
      setSearched(search);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (date) void run({ date, league });
  }

  const needle = team.trim().toLowerCase();
  const shown = needle
    ? matches.filter((m) => `${m.homeTeam.name} ${m.awayTeam.name}`.toLowerCase().includes(needle))
    : matches;

  return (
    <>
      <div className="ct-divider" />
      <h3 className="ct-week__title">Add a fixture</h3>
      <form className="cp-search" onSubmit={submit}>
        <label className="ct-field">
          <span className="ct-field__label">Match date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="ct-field">
          <span className="ct-field__label">League</span>
          <select value={league} onChange={(e) => setLeague(e.target.value)}>
            <option value="">All leagues</option>
            {leagues.map((l) => (
              <option key={l.id} value={l.id}>
                {l.country ? `${l.name} (${l.country})` : l.name}
              </option>
            ))}
          </select>
        </label>
        <label className="ct-field">
          <span className="ct-field__label">Team</span>
          <input value={team} onChange={(e) => setTeam(e.target.value)} placeholder="Filter by team name" />
        </label>
        <button type="submit" className="ct-btn ct-btn--outline" disabled={loading || !date}>
          Find matches
        </button>
      </form>
      <span className="ct-field__hint">
        The match date is the UTC date. Kickoff times below are UK time. The team box filters the matches loaded so far.
      </span>

      {error ? <ErrorCallout message={error} /> : null}
      {loading ? <p className="ct-loading">Loading matches…</p> : null}
      {searched && !loading && !error && shown.length === 0 ? <p className="ct-note">No matches found.</p> : null}

      {shown.length > 0 ? (
        <div className="ct-table cp-fixtures" role="table" aria-label="Matches found">
          {shown.map((m) => {
            const name = matchName(m.homeTeam.name, m.awayTeam.name);
            return (
              <div className="ct-table__row" role="row" key={m.id}>
                <span className="ct-cell--primary" role="cell">
                  {name}
                </span>
                <span className="ct-cell--secondary" role="cell">
                  {m.league.name ?? m.competition}
                </span>
                <span className="ct-cell--secondary" role="cell">
                  {formatLondon(m.kickoffTime)}
                </span>
                <span className="ct-cell--secondary" role="cell">
                  {sentence(m.status)}
                </span>
                <span role="cell">
                  {attached.has(m.id) ? (
                    <span className="ct-note">Attached</span>
                  ) : (
                    <button
                      type="button"
                      className="ct-link ct-link--button"
                      aria-label={`Attach ${name}`}
                      disabled={busy}
                      onClick={() => onAttach(m.id)}
                    >
                      Attach
                    </button>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      {searched && nextCursor && !loading ? (
        <div className="ct-action-row">
          <button type="button" className="ct-btn ct-btn--outline" onClick={() => void run(searched, nextCursor)}>
            Load more matches
          </button>
        </div>
      ) : null}
    </>
  );
}

export default function CompetitionFixtures({
  competition,
  editable,
  onChanged,
}: {
  competition: CompetitionDetail;
  editable: boolean;
  onChanged: (next: CompetitionDetail) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function write(call: Promise<CompetitionDetail>) {
    setBusy(true);
    setError(null);
    try {
      onChanged(await call);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  const { fixtures } = competition;

  return (
    <section className="ct-card" aria-labelledby="cp-fixtures-title">
      <h2 className="ct-card__title" id="cp-fixtures-title">
        Fixtures ({fixtures.length})
      </h2>
      {error ? <ErrorCallout message={error} /> : null}
      {fixtures.length === 0 ? (
        <p className="ct-note">No fixtures attached. A prediction competition needs 1 to 10 to open.</p>
      ) : (
        <div className="ct-table cp-fixtures" role="table" aria-label="Attached fixtures">
          <div className="ct-table__row ct-table__row--head" role="row">
            {["Match", "League", "Kickoff", "Status"].map((heading) => (
              <span key={heading} role="columnheader">
                {heading}
              </span>
            ))}
            <span aria-hidden />
          </div>
          {fixtures.map((f) => {
            const name = matchName(f.homeTeamName, f.awayTeamName);
            return (
              <div className="ct-table__row" role="row" key={f.matchId}>
                <span className="ct-cell--primary" role="cell">
                  {name}
                </span>
                <span className="ct-cell--secondary" role="cell">
                  {f.leagueName ?? "—"}
                </span>
                <span className="ct-cell--secondary" role="cell">
                  {formatLondon(f.kickoffTime)}
                </span>
                <span className="ct-cell--secondary" role="cell">
                  {f.voidedAt ? "Voided" : sentence(f.status)}
                </span>
                <span role="cell">
                  {editable ? (
                    <button
                      type="button"
                      className="ct-link ct-link--button"
                      aria-label={`Remove ${name}`}
                      disabled={busy}
                      onClick={() => void write(detachFixture(competition.id, f.matchId))}
                    >
                      Remove
                    </button>
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {editable ? (
        <FixtureSearch
          attached={new Set(fixtures.map((f) => f.matchId))}
          busy={busy}
          onAttach={(matchId) => void write(attachFixtures(competition.id, [matchId]))}
        />
      ) : null}
    </section>
  );
}
