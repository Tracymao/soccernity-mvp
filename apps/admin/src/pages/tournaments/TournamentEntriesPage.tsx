// A tournament's entries -- GET /admin/tournaments/:id/entries, approve and reject (TRN-2A). Frames: "8 Entries"
// populated (7787:169658), filtered (7787:169866), Reject dialog (7787:170188), empty (7787:170349), empty after
// filtering (7787:170511), error (7787:170674), moderator read-only (7787:170957). Editor and superadmin see Approve
// and Reject on a submitted entry while the tournament is a draft or open (the API refuses later); a moderator only
// reads, and the buttons are not rendered.
//
// Organiser column (TRN-2D3; frames 8 above and 11, "Organiser missing and long names", 7807:168828): the organiser's
// public name over their @username, as the API returns them (`organiserPublicName`, `organiserUsername`), and nothing
// else about the person. Both are nullable: a team with no organiser reads "Not available" over "No organiser on
// this team". Long values are cut with an ellipsis, and the full text is the cell's title. This replaces the TRN-2C
// omission (Decision Log #739, superseded by #745).
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import SectionTitle from "../../layout/SectionTitle";
import {
  approveEntry,
  DECISION_NOTE_MAX,
  ENTRY_STATUSES,
  getTournament,
  listTournamentEntries,
  rejectEntry,
  type EntryStatus,
  type TournamentDetail,
  type TournamentEntry,
} from "../../api/tournaments";
import TwoFactorDialog from "../two-factor/TwoFactorDialog";
import "../two-factor/twoFactor.css";
import { ENTRY_LABELS, ErrorCallout, OrganiserCell, StatusPill, lowerLabel, messageOf, useCanManageTournaments, useSeesFullTournamentShape } from "./tournamentShared";
import { can, useCan } from "../../auth/adminRoles";
import { TournamentTabsBar } from "./matches/matchShared";

export default function TournamentEntriesPage() {
  const { id = "" } = useParams();
  const [search, setSearch] = useSearchParams();
  const canManage = useCanManageTournaments();
  // The organiser, the decision note and the players of an entry are for everyone but the coordinator (the API leaves them out of the
  // coordinator's answer and refuses the players route).
  const fullShape = useSeesFullTournamentShape();
  const seesPlayers = useCan(can.seeEntryPlayers);
  const areaId = search.get("area") ?? "";
  const [status, setStatus] = useState<EntryStatus | "">("");
  const [tournament, setTournament] = useState<TournamentDetail | null>(null);
  const [items, setItems] = useState<TournamentEntry[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<TournamentEntry | null>(null);
  const [note, setNote] = useState("");
  const latest = useRef(0);

  useEffect(() => {
    let live = true;
    getTournament(id)
      .then((t) => live && setTournament(t))
      .catch((err) => live && setError(messageOf(err, "Couldn’t load the tournament.")));
    return () => {
      live = false;
    };
  }, [id]);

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
        const page = await listTournamentEntries(id, { areaId: areaId || undefined, status, cursor });
        if (request !== latest.current) return;
        setItems((current) => (cursor ? [...current, ...page.items] : page.items));
        setNextCursor(page.nextCursor);
      } catch (err) {
        if (request !== latest.current) return;
        setError(messageOf(err, "Couldn’t load entries."));
      } finally {
        if (request === latest.current) setLoading(false);
      }
    },
    [id, areaId, status],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const decidable = canManage && (tournament?.status === "draft" || tournament?.status === "open");
  const label = tournament ? lowerLabel(tournament.areaLabel) : "area";
  const filtered = areaId !== "" || status !== "";

  async function decide(entry: TournamentEntry, to: "approved" | "rejected", decisionNote?: string) {
    setBusyId(entry.id);
    setActionError(null);
    try {
      if (to === "approved") await approveEntry(id, entry.id);
      else await rejectEntry(id, entry.id, decisionNote?.trim() || undefined);
      setRejecting(null);
      setNote("");
      await load();
    } catch (err) {
      setActionError(messageOf(err));
      setRejecting(null);
      await load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <AdminPageHeader title="Tournaments" />
      <div className="ct-page">
        <div className="ct-back">
          <Link to={`/tournaments/${id}`}>← {tournament?.name ?? "Tournament"}</Link>
        </div>
        <div className="tn-head__title">
          <SectionTitle>Entries</SectionTitle>
          {tournament ? (
            <>
              <span className="ct-note">{tournament.name}</span>
              <StatusPill tournament={tournament} />
            </>
          ) : null}
        </div>

        <TournamentTabsBar id={id} active="entries" />

        <div className="tn-filters">
          <label className="ct-field">
            <span className="ct-field__label">{tournament?.areaLabel ?? "Area"}</span>
            <select
              value={areaId}
              onChange={(e) => {
                const next = new URLSearchParams(search);
                if (e.target.value) next.set("area", e.target.value);
                else next.delete("area");
                setSearch(next, { replace: true });
              }}
            >
              <option value="">{`Any ${label}`}</option>
              {tournament?.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="ct-field">
            <span className="ct-field__label">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as EntryStatus | "")}>
              <option value="">All statuses</option>
              {ENTRY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {ENTRY_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          {filtered ? (
            <button
              type="button"
              className="ct-link ct-link--button"
              onClick={() => {
                setStatus("");
                setSearch(new URLSearchParams(), { replace: true });
              }}
            >
              Clear filters
            </button>
          ) : null}
        </div>

        {error ? (
          <div>
            <ErrorCallout message={error} />
            <button type="button" className="ct-link ct-link--button" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : null}
        {actionError ? <ErrorCallout message={actionError} /> : null}

        {!loading && !error && items.length === 0 ? (
          <div className="ct-card">
            <h2 className="ct-card__title">{filtered ? "No entries match" : "No entries yet"}</h2>
            <p className="ct-note">
              {filtered ? "Try different filters, or clear them." : "Entries appear here when a team organiser enters a team."}
            </p>
          </div>
        ) : null}

        {items.length > 0 ? (
          <>
            <p className="ct-note">
              {items.length} {items.length === 1 ? "entry" : "entries"}
              {nextCursor ? " so far" : ""}
            </p>
            <div className={`ct-table tn-entries${fullShape ? "" : " tn-entries--lean"}`} role="table" aria-label="Entries">
              <div className="ct-table__row ct-table__row--head" role="row">
                {["Team", "City", ...(fullShape ? ["Organiser"] : []), tournament?.areaLabel ?? "Area", "Status"].map((heading) => (
                  <span key={heading} role="columnheader">
                    {heading}
                  </span>
                ))}
                <span aria-hidden />
              </div>
              {items.map((entry) => (
                <div className="ct-table__row" role="row" key={entry.id}>
                  <span className="ct-cell--primary" role="cell">
                    {entry.teamName}
                  </span>
                  <span className="ct-cell--secondary" role="cell">
                    {entry.city}
                  </span>
                  {fullShape ? (
                    <span role="cell">
                      <OrganiserCell name={entry.organiserPublicName} username={entry.organiserUsername} />
                    </span>
                  ) : null}
                  <span className="ct-cell--secondary" role="cell">
                    {entry.areaName}
                  </span>
                  <span role="cell">
                    <span className={`ct-pill ${entry.status === "approved" ? "ct-pill--strong" : "ct-pill--soft"}`}>
                      {ENTRY_LABELS[entry.status]}
                    </span>
                    {fullShape && entry.status === "rejected" && entry.decisionNote ? (
                      <span className="tn-note-text">Note: {entry.decisionNote}</span>
                    ) : null}
                  </span>
                  <span role="cell" className="ct-form-actions">
                    {decidable && entry.status === "submitted" ? (
                      <>
                        <button
                          type="button"
                          className="ct-btn ct-btn--outline ct-btn--sm"
                          disabled={busyId !== null}
                          aria-label={`Reject ${entry.teamName}`}
                          onClick={() => {
                            setRejecting(entry);
                            setNote("");
                            setActionError(null);
                          }}
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          className="ct-btn ct-btn--primary ct-btn--sm"
                          disabled={busyId !== null}
                          aria-label={`Approve ${entry.teamName}`}
                          onClick={() => void decide(entry, "approved")}
                        >
                          Approve
                        </button>
                      </>
                    ) : null}
                    {seesPlayers && entry.status === "approved" ? (
                      <Link
                        className="ct-btn ct-btn--outline ct-btn--sm"
                        to={`/tournaments/${encodeURIComponent(id)}/entries/${encodeURIComponent(entry.id)}/players`}
                        state={{ teamName: entry.teamName }}
                        aria-label={`Players on the ${entry.teamName} entry`}
                      >
                        Players
                      </Link>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : null}

        {loading ? <p className="ct-loading">Loading entries…</p> : null}
        {!loading && !error && nextCursor ? (
          <div className="ct-action-row">
            <button type="button" className="ct-btn ct-btn--outline" onClick={() => void load(nextCursor)}>
              Load more
            </button>
          </div>
        ) : null}
      </div>

      {rejecting ? (
        <TwoFactorDialog titleId="tn-reject-title" title="Reject this entry?" onClose={() => setRejecting(null)} locked={busyId !== null}>
          <p className="ct-note">
            {rejecting.teamName}, {rejecting.city}, {rejecting.areaName}. The organiser will see your note next to the entry. The
            note is optional.
          </p>
          <label className="ct-field">
            <span className="ct-field__label">Note (optional)</span>
            <textarea
              className="tn-paste"
              value={note}
              maxLength={DECISION_NOTE_MAX}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <p className="tn-counter">
            {note.length} / {DECISION_NOTE_MAX}
          </p>
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" disabled={busyId !== null} onClick={() => setRejecting(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="tf-btn tf-btn--primary"
              disabled={busyId !== null}
              onClick={() => void decide(rejecting, "rejected", note)}
            >
              {busyId ? "Working…" : "Reject entry"}
            </button>
          </div>
        </TwoFactorDialog>
      ) : null}
    </>
  );
}
