// Admin Clubs (R134; Figma "Admin — Clubs — List" 7955:218821 and its state and dialog frames, R132 report).
// The club catalogue fans pick from: list with Country and League filters, Add club and Edit for editor, admin and
// superadmin. A moderator and a tournament coordinator only view. What a role may do comes from auth/adminRoles.ts
// (`can.viewClubs`, `can.manageClubs`), never from a comparison with a role name.
import { useCallback, useEffect, useRef, useState } from "react";
import AdminPageHeader from "../../layout/AdminPageHeader";
import { CLUBS_PAGE_SIZE, getClubFilters, listClubs, type AdminClub, type ClubFilters } from "../../api/adminClubs";
import { can, useCan } from "../../auth/adminRoles";
import NoAccessPage from "../NoAccessPage";
import ClubDialog from "./ClubDialog";
import { formatMembers, leagueOptions } from "./clubsShared";
import "../content/content.css";
import "./clubs.css";

const LOAD_ERROR = "Couldn't load this right now. Please try again.";
const NO_FILTERS: ClubFilters = { countries: [], leagues: [] };

type Load = "loading" | "ready" | "error";
type DialogState = { club?: AdminClub } | null;

export default function ClubsPage() {
  const mayView = useCan(can.viewClubs);
  const mayManage = useCan(can.manageClubs);
  const [country, setCountry] = useState("");
  const [league, setLeague] = useState("");
  const [items, setItems] = useState<AdminClub[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [load, setLoad] = useState<Load>("loading");
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [filters, setFilters] = useState<ClubFilters>(NO_FILTERS);
  const [status, setStatus] = useState("");
  const [dialog, setDialog] = useState<DialogState>(null);
  const [nonce, setNonce] = useState(0);
  const silentRef = useRef(false);
  const requestRef = useRef(0);

  const refreshFilters = useCallback(() => {
    getClubFilters()
      .then(setFilters)
      .catch(() => undefined); // The selects keep their "All" choice; the list itself still works.
  }, []);
  useEffect(refreshFilters, [refreshFilters]);

  // The first page, again, whenever a filter changes (or a save asks for a reload).
  useEffect(() => {
    const request = ++requestRef.current;
    const silent = silentRef.current;
    silentRef.current = false;
    if (!silent) setLoad("loading");
    setMoreError(false);
    listClubs({ country: country || undefined, league: league || undefined, limit: CLUBS_PAGE_SIZE })
      .then((page) => {
        if (request !== requestRef.current) return;
        setItems(page.items);
        setNextCursor(page.nextCursor);
        setLoad("ready");
        setLoadedOnce(true);
      })
      .catch(() => {
        if (request === requestRef.current) setLoad("error");
      });
  }, [country, league, nonce]);

  async function loadMore() {
    if (!nextCursor || moreBusy) return;
    const request = requestRef.current;
    setMoreBusy(true);
    setMoreError(false);
    try {
      const page = await listClubs({ country: country || undefined, league: league || undefined, cursor: nextCursor, limit: CLUBS_PAGE_SIZE });
      if (request !== requestRef.current) return;
      setItems((rows) => [...rows, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch {
      if (request === requestRef.current) setMoreError(true);
    } finally {
      setMoreBusy(false);
    }
  }

  function chooseCountry(next: string) {
    setStatus("");
    setCountry(next);
    // A chosen league that is not one of this country's leagues goes back to "All leagues".
    if (league && next && !leagueOptions(filters, next).some((l) => l.toLowerCase() === league.toLowerCase())) setLeague("");
  }

  function chooseLeague(next: string) {
    setStatus("");
    setLeague(next);
  }

  function openDialog(next: DialogState) {
    setStatus("");
    setDialog(next);
  }

  function saved(club: AdminClub) {
    const adding = !dialog?.club;
    setDialog(null);
    setStatus(adding ? "Club added." : "Club saved.");
    refreshFilters();
    if (adding) {
      silentRef.current = true;
      setNonce((n) => n + 1);
    } else {
      setItems((rows) => rows.map((row) => (row.id === club.id ? club : row)));
    }
  }

  // The list's API gate names all five roles, so this only catches an unknown role.
  if (!mayView) return <NoAccessPage homePath="/dashboard" homeLabel="Go to the Dashboard" />;

  const leagues = leagueOptions(filters, country);
  const filtered = country !== "" || league !== "";
  const showToolbar = loadedOnce;

  return (
    <>
      <AdminPageHeader title="Clubs" />
      <div className="ac-page ac-list-page cb-page">
        <p>The clubs fans can pick. Add a club that is missing, or fix a name or league.</p>

        {showToolbar && (
          <div className="cb-toolbar">
            <label className="cb-filter">
              <span>Country</span>
              <span className="cb-select">
                <select value={country} onChange={(e) => chooseCountry(e.target.value)}>
                  <option value="">All countries</option>
                  {filters.countries.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </span>
            </label>
            <label className="cb-filter">
              <span>League</span>
              <span className="cb-select">
                <select value={league} onChange={(e) => chooseLeague(e.target.value)}>
                  <option value="">All leagues</option>
                  {leagues.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </span>
            </label>
            {mayManage && (
              <button type="button" className="ac-btn ac-btn--primary cb-add" onClick={() => openDialog({})}>
                Add club
              </button>
            )}
          </div>
        )}

        <p className="cb-status" role="status">
          {status}
        </p>

        {load === "loading" && <p className="ac-loading">Loading…</p>}
        {load === "error" && (
          <div className="cb-error" role="alert">
            <p>{LOAD_ERROR}</p>
            <button type="button" className="ac-btn ac-btn--outline ac-btn--sm" onClick={() => setNonce((n) => n + 1)}>
              Try again
            </button>
          </div>
        )}
        {load === "ready" && items.length === 0 && <p className="ac-loading">{filtered ? "No clubs match those filters." : "No clubs yet. Add the first club."}</p>}
        {load === "ready" && items.length > 0 && (
          <>
            <div className="ac-table cb-table" role="table" aria-label="Clubs">
              <div className="ac-table__row ac-table__row--head cb-row" role="row">
                <span role="columnheader">Name</span>
                <span role="columnheader">League</span>
                <span role="columnheader">Country</span>
                <span role="columnheader">Members</span>
                <span role="columnheader" aria-label="Actions" />
              </div>
              {items.map((club) => (
                <div className="ac-table__row cb-row" role="row" key={club.id}>
                  <span role="cell" className="cb-name">
                    {club.name}
                  </span>
                  <span role="cell">{club.league ?? ""}</span>
                  <span role="cell">{club.country ?? ""}</span>
                  <span role="cell">{formatMembers(club.memberCount)}</span>
                  <span role="cell" className="cb-actions">
                    {mayManage && (
                      <button type="button" className="ac-btn ac-btn--outline ac-btn--sm" aria-label={`Edit ${club.name}`} onClick={() => openDialog({ club })}>
                        Edit
                      </button>
                    )}
                  </span>
                </div>
              ))}
            </div>
            {moreError && (
              <div className="cb-error" role="alert">
                <p>{LOAD_ERROR}</p>
                <button type="button" className="ac-btn ac-btn--outline ac-btn--sm" onClick={loadMore}>
                  Try again
                </button>
              </div>
            )}
            {nextCursor && (
              <div className="cb-more">
                <button type="button" className="ac-btn ac-btn--outline ac-btn--sm" onClick={loadMore} disabled={moreBusy}>
                  {moreBusy ? "Loading…" : "Load more"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
      {dialog && <ClubDialog club={dialog.club} filters={filters} onSaved={saved} onClose={() => setDialog(null)} />}
    </>
  );
}
