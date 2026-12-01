// /competitions -- the discovery list (R119a, B-100 / B-052): Open now, Voting, Past. Login required.
// No Figma frame exists; the layout is recorded in docs/r119a-report.md for the Figma sync.
//
// THE LIST ENDPOINT CARRIES NO BRIEF, ENTRY LIMIT OR PLACINGS (docs/r116-report.md section 1), and the
// cards need all three, so the first few cards of each section are filled in from GET /competitions/:id.
// The card renders from the list alone; a failed fill-in leaves those lines out.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  getCompetition,
  listCompetitions,
  listCompetitionSection,
  type CompetitionDetail,
  type CompetitionSection,
  type CompetitionSections,
  type CompetitionSummary,
} from "../../api/competitions";
import Skeleton from "../../components/loading/Skeleton";
import { getStoredAccessToken } from "../../lib/session";
import { COMPETITION_COPY as copy, entriesCountText, myEntriesText } from "./competitionCopy";
import { CompetitionTime } from "./competitionTime";
import "./Competitions.css";

// Bounds the extra reads: the global limit is 120 requests a minute for each person.
export const CARDS_FILLED_PER_PAGE = 6;

const SECTIONS: { key: CompetitionSection; title: string }[] = [
  { key: "open", title: copy.sectionOpen },
  { key: "voting", title: copy.sectionVoting },
  { key: "past", title: copy.sectionPast },
];

export function TypeChip({ type }: { type: CompetitionSummary["type"] }) {
  return (
    <span className={`competition-chip competition-chip--${type}`}>
      {type === "prediction" ? copy.typePrediction : copy.typeCommentary}
    </span>
  );
}

function TimeLine({ section, item }: { section: CompetitionSection; item: CompetitionSummary }) {
  let label: string = copy.closed;
  let iso = item.closesAt;
  if (section === "open") {
    const upcoming = new Date(item.opensAt).getTime() > Date.now();
    label = upcoming ? copy.opens : copy.closes;
    if (upcoming) iso = item.opensAt;
  } else if (section === "voting" && item.votingClosesAt) {
    label = copy.votingEnds;
    iso = item.votingClosesAt;
  }
  return (
    <p className="competition-card__time">
      {label} <CompetitionTime iso={iso} />
    </p>
  );
}

function CompetitionCard({
  section,
  item,
  detail,
}: {
  section: CompetitionSection;
  item: CompetitionSummary;
  detail?: CompetitionDetail;
}) {
  const topThree = section === "past" ? (detail?.results?.items ?? []).slice(0, 3) : [];
  return (
    <li>
      <Link to={`/competitions/${item.id}`} className="competition-card">
        <TypeChip type={item.type} />
        <h3 className="competition-card__name">{item.name}</h3>
        {detail && <p className="competition-card__brief competition-fade">{detail.entryBrief}</p>}
        <TimeLine section={section} item={item} />
        {topThree.length > 0 && (
          <ol className="competition-podium competition-fade" aria-label={copy.topThree}>
            {topThree.map((row) => {
              const place = row.rank ?? 0;
              return (
                <li key={row.entryId} className="competition-podium__row">
                  <span className={`competition-medal competition-medal--${place}`} aria-hidden="true">
                    {place}
                  </span>
                  <span className="sn-visually-hidden">{copy.places[place - 1]}: </span>
                  <span className="competition-podium__name">{row.publicName}</span>
                </li>
              );
            })}
          </ol>
        )}
        <span className="competition-card__foot">
          <span className="competition-card__count">{entriesCountText(item.entryCount)}</span>
          <span
            className={
              item.myEntryCount > 0 ? "competition-mine competition-mine--entered" : "competition-mine"
            }
          >
            {item.myEntryCount > 0 && <span aria-hidden="true">✓ </span>}
            {myEntriesText(item.myEntryCount, detail?.maxEntriesPerUser)}
          </span>
        </span>
      </Link>
    </li>
  );
}

function ListSkeleton() {
  return (
    <div role="status" className="competition-list__skeletons">
      <span className="sn-visually-hidden">{copy.loadingList}</span>
      {[0, 1, 2].map((i) => (
        <div className="competition-card competition-card--skeleton" key={i} aria-hidden="true">
          <Skeleton width={96} height={24} />
          <Skeleton width="60%" height={20} />
          <Skeleton width="95%" />
          <Skeleton width="40%" />
        </div>
      ))}
    </div>
  );
}

export default function CompetitionsPage() {
  const token = getStoredAccessToken();
  const [sections, setSections] = useState<CompetitionSections | null>(null);
  const [failed, setFailed] = useState(false);
  const [details, setDetails] = useState<Record<string, CompetitionDetail>>({});
  const [loadingMore, setLoadingMore] = useState<CompetitionSection | null>(null);
  const [moreFailed, setMoreFailed] = useState<CompetitionSection | null>(null);
  const alive = useRef(true);

  const fillIn = useCallback(
    (items: CompetitionSummary[]) => {
      if (!token) return;
      for (const item of items.slice(0, CARDS_FILLED_PER_PAGE)) {
        getCompetition(token, item.id)
          .then((detail) => {
            if (alive.current) setDetails((prev) => ({ ...prev, [item.id]: detail }));
          })
          .catch(() => undefined);
      }
    },
    [token],
  );

  const load = useCallback(async () => {
    if (!token) return;
    setFailed(false);
    setSections(null);
    try {
      const result = await listCompetitions(token);
      if (!alive.current) return;
      setSections(result);
      for (const { key } of SECTIONS) fillIn(result[key].items);
    } catch {
      if (alive.current) setFailed(true);
    }
  }, [token, fillIn]);

  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  async function showMore(section: CompetitionSection, cursor: string) {
    if (!token) return;
    setLoadingMore(section);
    setMoreFailed(null);
    try {
      const page = await listCompetitionSection(token, section, cursor);
      if (!alive.current) return;
      setSections((prev) =>
        prev
          ? { ...prev, [section]: { items: [...prev[section].items, ...page.items], nextCursor: page.nextCursor } }
          : prev,
      );
      fillIn(page.items);
    } catch {
      if (alive.current) setMoreFailed(section);
    } finally {
      if (alive.current) setLoadingMore(null);
    }
  }

  if (!token) {
    return (
      <div className="competition-status" role="status">
        {copy.loggedOut} <Link to="/login">{copy.logIn}</Link>
      </div>
    );
  }

  const shown = sections ? SECTIONS.filter(({ key }) => sections[key].items.length > 0) : [];

  return (
    <div className="competition-page">
      <header className="competition-header">
        <p className="competition-eyebrow">{copy.eyebrow}</p>
        <h1 className="competition-title">{copy.listTitle}</h1>
      </header>

      {failed ? (
        <div className="competition-status" role="alert">
          <p>{copy.listError}</p>
          <button type="button" className="competition-button" onClick={() => load()}>
            {copy.retry}
          </button>
        </div>
      ) : !sections ? (
        <ListSkeleton />
      ) : shown.length === 0 ? (
        <p className="competition-status competition-fade" role="status">
          {copy.emptyList}
        </p>
      ) : (
        shown.map(({ key, title }) => {
          const { items, nextCursor } = sections[key];
          return (
            <section key={key} className="competition-section competition-stagger" aria-labelledby={`competition-${key}`}>
              <h2 className="competition-section__title" id={`competition-${key}`}>
                {title}
              </h2>
              <ul className="competition-cards">
                {items.map((item) => (
                  <CompetitionCard key={item.id} section={key} item={item} detail={details[item.id]} />
                ))}
              </ul>
              {moreFailed === key && (
                <p className="competition-note" role="alert">
                  {copy.showMoreError}
                </p>
              )}
              {nextCursor && (
                <button
                  type="button"
                  className="competition-button competition-button--quiet"
                  disabled={loadingMore === key}
                  onClick={() => showMore(key, nextCursor)}
                >
                  {copy.showMore}
                </button>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
