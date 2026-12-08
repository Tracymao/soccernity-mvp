// The Add a club / Edit club dialog (Figma "Admin — Clubs — Add club (dialog)" 7955:221504 and "Edit club (dialog)" 7955:222346).
// A real dialog: focus moves in (useDialogFocus: first field), Tab stays inside, Escape and Cancel close it, focus returns to
// the button that opened it. The scrim is not a button, so a click on it never throws away typed text.
//
// Name, League and Country are plain text inputs, all required and trimmed. A native datalist of the existing leagues and
// countries is attached to League and Country so staff reuse the existing spelling, and any other value is accepted
// (grassroots leagues). Edit sends only the fields that changed.
import { useId, useRef, useState, type FormEvent } from "react";
import { ClubNameTakenError, GENERIC_CLUB_ERROR, createClub, updateClub, type AdminClub, type ClubFilters, type ClubInput } from "../../api/adminClubs";
import { useDialogFocus } from "../moderation/HoldDialog";
import { formatMembers } from "./clubsShared";

interface Props {
  /** The club being edited; absent for Add. */
  club?: AdminClub;
  filters: ClubFilters;
  onSaved: (club: AdminClub) => void;
  onClose: () => void;
}

export default function ClubDialog({ club, filters, onSaved, onClose }: Props) {
  const editing = !!club;
  const ids = useId();
  const ref = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const [name, setName] = useState(club?.name ?? "");
  const [league, setLeague] = useState(club?.league ?? "");
  const [country, setCountry] = useState(club?.country ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useDialogFocus(ref, () => {
    if (!busyRef.current) onClose();
  });

  const values: ClubInput = { name: name.trim(), league: league.trim(), country: country.trim() };
  const complete = values.name !== "" && values.league !== "" && values.country !== "";
  const saved: ClubInput = { name: club?.name ?? "", league: club?.league ?? "", country: club?.country ?? "" };
  const changed = (Object.keys(values) as (keyof ClubInput)[]).filter((key) => values[key] !== saved[key]);
  const canSubmit = complete && (!editing || changed.length > 0) && !busy;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      let result: AdminClub;
      if (club) {
        const body: Partial<ClubInput> = {};
        for (const key of changed) body[key] = values[key];
        result = await updateClub(club.id, body);
      } else {
        result = await createClub(values);
      }
      onSaved(result);
    } catch (err) {
      setError(err instanceof ClubNameTakenError ? err.message : GENERIC_CLUB_ERROR);
      busyRef.current = false;
      setBusy(false);
    }
  }

  const titleId = `${ids}-title`;
  const leagueNames = [...new Set(filters.leagues.map((l) => l.name))];

  return (
    <div className="cb-scrim" role="presentation">
      <div ref={ref} className="cb-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{editing ? "Edit club" : "Add a club"}</h2>
        <form onSubmit={submit} noValidate>
          <label className="ac-field">
            <span>Name</span>
            <input
              data-autofocus
              value={name}
              required
              maxLength={80}
              autoComplete="off"
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
            />
          </label>
          <p className="cb-helper">Use the club&rsquo;s official name, not a nickname.</p>
          <label className="ac-field">
            <span>League</span>
            <input
              value={league}
              required
              maxLength={80}
              list={`${ids}-leagues`}
              autoComplete="off"
              onChange={(e) => {
                setLeague(e.target.value);
                setError(null);
              }}
            />
          </label>
          <datalist id={`${ids}-leagues`}>
            {leagueNames.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
          <label className="ac-field">
            <span>Country</span>
            <input
              value={country}
              required
              maxLength={60}
              list={`${ids}-countries`}
              autoComplete="off"
              onChange={(e) => {
                setCountry(e.target.value);
                setError(null);
              }}
            />
          </label>
          <datalist id={`${ids}-countries`}>
            {filters.countries.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          {club && (
            <>
              <p className="cb-members">Members: {formatMembers(club.memberCount)}</p>
              <p className="cb-helper">Members can&rsquo;t be changed here.</p>
            </>
          )}
          <div className="cb-callout-slot" aria-live="polite">
            {error && (
              <div className="ac-callout" role="alert">
                <span className="ac-callout__bar" aria-hidden="true" />
                <p>{error}</p>
              </div>
            )}
          </div>
          <div className="cb-dialog__actions">
            <button type="button" className="ac-btn ac-btn--outline" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="ac-btn ac-btn--primary" disabled={!canSubmit}>
              {editing ? "Save changes" : "Add club"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
