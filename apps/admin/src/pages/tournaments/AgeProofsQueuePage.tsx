// Age proofs queue -- GET /admin/tournaments/age-proofs (TRN-3A; TRN-3C screens). Frames: "Admin — Age proofs queue" populated
// (7827:173898), filtered by tournament (7827:174161), empty (7827:174374), loading (7827:174550), error (8464:281344), and
// the Tournaments tab row for a moderator (7827:174974) and for an editor (7827:175217). Route: /tournaments/age-proofs.
//
// WHO. A moderator or a superadmin. An editor gets no Age proofs tab, no route and this page's own "not allowed" card
// (the same state the other role-gated admin pages show: AddRolePage). The API refuses an editor on every route too, and a
// 403 is handled the same way.
//
// WHAT THE QUEUE SHOWS. Username, tournament, team and when it was submitted, oldest first, and a Review button. No date
// of birth, no age and no file name are in the list (the API does not send them). The queue holds proofs waiting for a
// decision only.
//
// NOT VETTED (TRN-3D3, frame 7843:179173). Every age-proof route needs a child-safety-vetted admin (TRN-3D1). A coded 403
// `child_safety_vetting_required` on the list shows the full-page message under the tab row and the title, with no retry;
// vetting is read from that code, never guessed from the role. Any other 403 is still the role card.
//
// WHERE THE API DIFFERS FROM THE FRAMES. The frames draw a Team filter beside the Tournament filter; the API filters by
// tournament only, so there is no Team filter. "N waiting" counts the rows loaded (the API sends no total), with "so far"
// while more remain. The Submitted column is a date and time, not a relative phrase, which the admin has no helper for.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import SectionTitle from "../../layout/SectionTitle";
import { AdminApiError } from "../../api/adminClient";
import { isChildSafetyVettingRequiredError } from "../../api/moderation";
import { listAgeProofs, listTournaments, type AgeProofListItem, type TournamentListItem } from "../../api/tournaments";
import "../contest/contest.css";
import "./tournaments.css";
import { NotVettedNotice, TournamentTabs, formatWhen, useCanReviewAgeProofs } from "./tournamentShared";

const HEADINGS = ["Username", "Tournament", "Team", "Submitted"];
/** The tournament filter reads at most this many pages of tournaments, so a long list cannot make it load forever. */
const MAX_FILTER_PAGES = 10;

export function NotAllowedCard() {
  return (
    <>
      <AdminPageHeader title="Tournaments" />
      <div className="ct-page">
        <div className="ct-card">
          <h2 className="ct-card__title">Age proofs</h2>
          <p className="ct-note">You aren’t allowed to review age proofs. Only moderators and superadmins can.</p>
        </div>
      </div>
    </>
  );
}

export default function AgeProofsQueuePage() {
  const canReview = useCanReviewAgeProofs();
  const [search, setSearch] = useSearchParams();
  const tournamentId = search.get("tournament") ?? "";
  const [tournaments, setTournaments] = useState<TournamentListItem[]>([]);
  const [items, setItems] = useState<AgeProofListItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [notVetted, setNotVetted] = useState(false);
  // Only the latest request may write: a slow answer for an old filter is dropped.
  const latest = useRef(0);

  // The tournament filter's options. A failure here only leaves the filter short; the queue still loads.
  useEffect(() => {
    if (!canReview) return;
    let live = true;
    (async () => {
      const all: TournamentListItem[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_FILTER_PAGES; page++) {
        const result = await listTournaments({ cursor });
        all.push(...result.items);
        if (!result.nextCursor) break;
        cursor = result.nextCursor;
      }
      if (live) setTournaments(all);
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [canReview]);

  const load = useCallback(
    async (cursor?: string) => {
      const request = ++latest.current;
      setLoading(true);
      setError(null);
      if (!cursor) {
        setItems([]);
        setNextCursor(null);
      }
      try {
        const page = await listAgeProofs({ tournamentId: tournamentId || undefined, cursor });
        if (request !== latest.current) return;
        setItems((current) => (cursor ? [...current, ...page.items] : page.items));
        setNextCursor(page.nextCursor);
      } catch (err) {
        if (request !== latest.current) return;
        if (isChildSafetyVettingRequiredError(err)) setNotVetted(true);
        else if (err instanceof AdminApiError && err.status === 403) setForbidden(true);
        else setError("We couldn’t load the age proofs.");
      } finally {
        if (request === latest.current) setLoading(false);
      }
    },
    [tournamentId],
  );

  useEffect(() => {
    if (canReview) void load();
  }, [canReview, load]);

  if (!canReview || forbidden) return <NotAllowedCard />;

  if (notVetted) {
    return (
      <>
        <AdminPageHeader title="Tournaments" />
        <div className="ct-page">
          <TournamentTabs active="age-proofs" />
          <div className="tn-proofs-head">
            <SectionTitle>Age proofs</SectionTitle>
          </div>
          <NotVettedNotice />
        </div>
      </>
    );
  }

  function chooseTournament(value: string) {
    const next = new URLSearchParams(search);
    if (value) next.set("tournament", value);
    else next.delete("tournament");
    setSearch(next, { replace: true });
  }

  return (
    <>
      <AdminPageHeader title="Tournaments" />
      <div className="ct-page">
        <TournamentTabs active="age-proofs" />

        <div className="tn-proofs-head">
          <SectionTitle>Age proofs</SectionTitle>
          <span className="ct-note">Oldest first</span>
        </div>

        <div className="tn-filters">
          <label className="ct-field">
            <span className="ct-field__label">Tournament</span>
            <select value={tournamentId} onChange={(e) => chooseTournament(e.target.value)}>
              <option value="">All tournaments</option>
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error ? (
          <div className="ct-callout ct-callout--alert tn-proofs-error" role="alert">
            <span className="ct-callout__bar" aria-hidden />
            <p>{error}</p>
            <button type="button" className="ct-btn ct-btn--outline ct-btn--sm" onClick={() => void load(items.length > 0 ? (nextCursor ?? undefined) : undefined)}>
              Try again
            </button>
          </div>
        ) : null}

        {!loading && !error && items.length === 0 ? (
          <>
            <p className="ct-note">0 waiting</p>
            <div className="ct-card tn-empty">
              <h2 className="ct-card__title">No age proofs to review</h2>
              <p className="ct-note">When a player uploads a document, it appears here.</p>
            </div>
          </>
        ) : null}

        {items.length > 0 ? (
          <>
            <p className="ct-note">
              {items.length} waiting{nextCursor ? " so far" : ""}
            </p>
            <div className="ct-table tn-proofs" role="table" aria-label="Age proofs waiting for review">
              <div className="ct-table__row ct-table__row--head" role="row">
                {HEADINGS.map((heading) => (
                  <span key={heading} role="columnheader">
                    {heading}
                  </span>
                ))}
                <span aria-hidden />
              </div>
              {items.map((item) => {
                const name = item.username ?? item.publicName ?? "Unnamed player";
                return (
                  <div className="ct-table__row" role="row" key={item.playerId}>
                    <span className="ct-cell--primary" role="cell">
                      {name}
                    </span>
                    <span className="ct-cell--secondary" role="cell">
                      {item.tournamentName}
                    </span>
                    <span className="ct-cell--secondary" role="cell">
                      {item.teamName}
                    </span>
                    <span className="ct-cell--secondary" role="cell">
                      {formatWhen(item.submittedAt)}
                    </span>
                    <span role="cell" className="ct-form-actions">
                      {item.removed ? (
                        <span className="ct-note">Removed</span>
                      ) : (
                        <Link
                          className="ct-btn ct-btn--primary ct-btn--sm"
                          to={`/tournaments/age-proofs/${encodeURIComponent(item.playerId)}`}
                          aria-label={`Review the age proof from ${name}`}
                        >
                          Review
                        </Link>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        ) : null}

        {loading ? <p className="ct-loading">Loading age proofs…</p> : null}
        {!loading && !error && nextCursor ? (
          <div className="ct-action-row">
            <button type="button" className="ct-btn ct-btn--outline" onClick={() => void load(nextCursor)}>
              Load more
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}
