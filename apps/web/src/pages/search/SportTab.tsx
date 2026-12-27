// The Sport tab (desktop): clubs that match the search (GET /search?scope=clubs) and today's fixtures
// (GET /sports/fixtures), narrowed to the teams or competitions that match it.
import { useCallback, useState } from "react";
import { Link } from "react-router";
import { searchClubs, SearchApiError, type SearchClubResult, type SearchResultPage } from "../../api/search";
import { listFixtures, SportsApiError, type MatchSummary } from "../../api/sports";
import LoadingState from "../../components/loading/LoadingState";
import { todayIso } from "../sports-hub/format";
import ClubRow from "./ClubRow";
import { FixtureRow } from "./FixturesPanel";
import TabError from "./TabError";
import { useTabData } from "./useTabData";

// How many of today's matches are listed with nothing searched, and how far a search reads through them.
const FIXTURES_SHOWN = 20;
const FIXTURE_PAGE_SIZE = 50;
const FIXTURE_PAGES = 6;

async function todaysFixtures(): Promise<MatchSummary[]> {
  const all: MatchSummary[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < FIXTURE_PAGES; page += 1) {
    const result = await listFixtures(todayIso(), { limit: FIXTURE_PAGE_SIZE, cursor });
    all.push(...result.items);
    if (!result.nextCursor) break;
    cursor = result.nextCursor;
  }
  return all;
}

// Case and accents do not matter: "sao" finds "São Paulo".
function fold(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function matchesFixture(match: MatchSummary, query: string): boolean {
  const needle = fold(query);
  return [match.homeTeam.name, match.awayTeam.name, match.competition, match.league?.name ?? ""].some((value) =>
    fold(value ?? "").includes(needle),
  );
}

function describeFixturesError(err: unknown): string {
  return err instanceof SportsApiError ? err.message : "Couldn't load fixtures right now.";
}

function describeClubsError(err: unknown): string {
  return err instanceof SearchApiError ? err.message : "Couldn't search right now.";
}

function Clubs({ query }: { query: string }) {
  const load = useCallback(() => searchClubs(query), [query]);
  const feed = useTabData<SearchResultPage<SearchClubResult>>(load, describeClubsError);
  const [more, setMore] = useState<SearchResultPage<SearchClubResult> | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const items = [...(feed.data?.items ?? []), ...(more?.items ?? [])];
  const nextCursor = more ? more.nextCursor : (feed.data?.nextCursor ?? null);

  async function loadMore(cursor: string) {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await searchClubs(query, cursor);
      setMore((prev) => ({ items: [...(prev?.items ?? []), ...page.items], nextCursor: page.nextCursor }));
    } catch {
      /* keep what we have; the button stays and can be retried */
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section className="search-page__group">
      <h2 className="search-page__group-title">Clubs</h2>
      {feed.status === "loading" && <LoadingState variant="section" className="search-page__status" label="Searching…" />}
      {feed.status === "error" && <TabError message={feed.error ?? ""} retrying={feed.retrying} onRetry={feed.retry} />}
      {feed.status === "loaded" && items.length === 0 && <p className="search-page__group-empty">No clubs found.</p>}
      {items.length > 0 && (
        <ul className="search-page__club-list">
          {items.map((club) => (
            <ClubRow key={club.id} club={club} />
          ))}
        </ul>
      )}
      {nextCursor && (
        <button type="button" className="search-page__load-more" onClick={() => void loadMore(nextCursor)} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more clubs"}
        </button>
      )}
    </section>
  );
}

function Fixtures({ query }: { query: string }) {
  const feed = useTabData<MatchSummary[]>(todaysFixtures, describeFixturesError);
  const all = feed.data ?? [];
  const items = query ? all.filter((match) => matchesFixture(match, query)) : all.slice(0, FIXTURES_SHOWN);

  return (
    <section className="search-page__group">
      <h2 className="search-page__group-title">Today&rsquo;s fixtures</h2>
      {feed.status === "loading" && <LoadingState variant="section" className="search-page__status" label="Loading fixtures…" />}
      {feed.status === "error" && <TabError message={feed.error ?? ""} retrying={feed.retrying} onRetry={feed.retry} />}
      {feed.status === "loaded" && items.length === 0 && (
        <p className="search-page__group-empty">{query ? `No fixtures today match “${query}”.` : "No fixtures today."}</p>
      )}
      {items.length > 0 && (
        <ul className="search-page__fixture-list">
          {items.map((match) => (
            <FixtureRow key={match.id} match={match} />
          ))}
        </ul>
      )}
      <Link to="/sports-hub" className="search-page__more-link">
        See all on Sports Hub
      </Link>
    </section>
  );
}

export default function SportTab({ query }: { query: string }) {
  return (
    <div className="search-page__results">
      {query && <Clubs key={query} query={query} />}
      <Fixtures query={query} />
    </div>
  );
}
