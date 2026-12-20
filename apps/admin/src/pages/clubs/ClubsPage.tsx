// Admin Clubs (R134; Figma "Admin — Clubs — List" 7955:218821 and its state and dialog frames, R132 report).
// The club catalogue fans pick from: list with Country and League filters, Add club and Edit for editor, admin and
// superadmin, and Disable / Enable (never delete: CH-H57). A moderator and a tournament coordinator only view. What a role may do comes from auth/adminRoles.ts
// (`can.viewClubs`, `can.manageClubs`), never from a comparison with a role name.
import { useCallback, useEffect, useRef, useState } from "react";
import AdminPageHeader from "../../layout/AdminPageHeader";
import { CLUBS_PAGE_SIZE, enableClub, getClubFilters, listClubs, type AdminClub, type ClubFilters, type ClubStatusFilter } from "../../api/adminClubs";
import { can, useCan } from "../../auth/adminRoles";
import NoAccessPage from "../NoAccessPage";
import ClubDialog from "./ClubDialog";
import DisableClubDialog from "./DisableClubDialog";
import { formatMembers, leagueOptions } from "./clubsShared";
import "../content/content.css";
import "./clubs.css";

const LOAD_ERROR = "Couldn't load this right now. Please try again.";
const NO_FILTERS: ClubFilters = { countries: [], leagues: [] };

type Load = "loading" | "ready" | "error";
type DialogState = { club?: AdminClub } | null;

const STATUS_OPTIONS: { value: ClubStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "disabled", label: "Disabled" },
];

export default function ClubsPage() {
  const mayView = useCan(can.viewClubs);
  const mayManage = useCan(can.manageClubs);
  const [country, setCountry] = useState("");
  const [league, setLeague] = useState("");
  const [clubStatus, setClubStatus] = useState<ClubStatusFilter>("all");
  const [items, setItems] = useState<AdminClub[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [load, setLoad] = useState<Load>("loading");
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [filters, setFilters] = useState<ClubFilters>(NO_FILTERS);
  const [status, setStatus] = useState("");
  const [dialog, setDialog] = useState<DialogState>(null);
  const [disabling, setDisabling] = useState<AdminClub | null>(null);
  const [enablingId, setEnablingId] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const silentRef = useRef(false);
  const refreshRef = useRef(false);
  const requestRef = useRef(0);

  // "All" is the server's default, so it is not sent.
  const statusParam = clubStatus === "all" ? undefined : clubStatus;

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
    const refresh = refreshRef.current;
    silentRef.current = false;
    refreshRef.current = false;
    // Any newer request (a filter change, an add, Try again) ends a Refresh that is still waiting.
    setRefreshing(refresh);
    if (!silent) setLoad("loading");
    setMoreError(false);
    listClubs({ country: country || undefined, league: league || undefined, status: statusParam, limit: CLUBS_PAGE_SIZE })
      .then((page) => {
        if (request !== requestRef.current) return;
        setItems(page.items);
        setNextCursor(page.nextCursor);
        setLoad("ready");
        setLoadedOnce(true);
        if (refresh) {
          setRefreshing(false);
          setStatus("Updated.");
        }
      })
      .catch(() => {
        if (request !== requestRef.current) return;
        if (refresh) {
          // A failed Refresh leaves the rows as they were.
          setRefreshing(false);
          setStatus(LOAD_ERROR);
        } else {
          setLoad("error");
        }
      });
  }, [country, league, statusParam, nonce]);

  async function loadMore() {
    if (!nextCursor || moreBusy) return;
    const request = requestRef.current;
    setMoreBusy(true);
    setMoreError(false);
    try {
      const page = await listClubs({ country: country || undefined, league: league || undefined, status: statusParam, cursor: nextCursor, limit: CLUBS_PAGE_SIZE });
      if (request !== requestRef.current) return;
      setItems((rows) => [...rows, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch {
      if (request === requestRef.current) setMoreError(true);
    } finally {
      setMoreBusy(false);
    }
  }

  // The same silent first-page reload as after an add: the rows stay while it runs. A second press while one runs is ignored.
  function refresh() {
    if (refreshing) return;
    setStatus("");
    silentRef.current = true;
    refreshRef.current = true;
    setRefreshing(true);
    setNonce((n) => n + 1);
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

  function chooseStatus(next: ClubStatusFilter) {
    setStatus("");
    setClubStatus(next);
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

  // A disable or enable updates the row where it stands, with no reload. Under the Active or Disabled filter the row stays
  // until the filter is changed, so the button the person just used keeps its place and its focus.
  function replaceRow(club: AdminClub) {
    setItems((rows) => rows.map((row) => (row.id === club.id ? club : row)));
  }

  function disabled(club: AdminClub) {
    setDisabling(null);
    replaceRow(club);
    setStatus("Club disabled.");
  }

  async function enable(club: AdminClub) {
    if (enablingId) return;
    setStatus("");
    setEnablingId(club.id);
    try {
      replaceRow(await enableClub(club.id));
      setStatus("Club enabled.");
    } catch {
      setStatus(LOAD_ERROR);
    } finally {
      setEnablingId(null);
    }
  }

  // The list's API gate names all five roles, so this only catches an unknown role.
  if (!mayView) return <NoAccessPage homePath="/dashboard" homeLabel="Go to the Dashboard" />;

  const leagues = leagueOptions(filters, country);
  const filtered = country !== "" || league !== "" || clubStatus !== "all";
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
            <label className="cb-filter">
              <span>Status</span>
              <span className="cb-select">
                <select value={clubStatus} onChange={(e) => chooseStatus(e.target.value as ClubStatusFilter)}>
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </span>
            </label>
            <button
              type="button"
              className="ac-btn ac-btn--outline ac-btn--sm cb-refresh"
              aria-busy={refreshing}
              aria-disabled={refreshing || undefined}
              onClick={refresh}
            >
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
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
                    <span>{club.name}</span>
                    {club.disabledAt && <span className="cb-tag">Disabled</span>}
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
                    {mayManage && (
                      <button
                        type="button"
                        className="ac-btn ac-btn--outline ac-btn--sm"
                        aria-label={`${club.disabledAt ? "Enable" : "Disable"} ${club.name}`}
                        aria-disabled={enablingId === club.id || undefined}
                        onClick={() => (club.disabledAt ? void enable(club) : (setStatus(""), setDisabling(club)))}
                      >
                        {club.disabledAt ? "Enable" : "Disable"}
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
      {disabling && <DisableClubDialog club={disabling} errorText={LOAD_ERROR} onDisabled={disabled} onClose={() => setDisabling(null)} />}
      {dialog && <ClubDialog club={dialog.club} filters={filters} onSaved={saved} onClose={() => setDialog(null)} />}
    </>
  );
}
