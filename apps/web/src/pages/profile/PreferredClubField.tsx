// Edit Profile's Preferred Club field (Decision Log #904). It replaces the old 80-character free-text
// box with the club catalogue picker sign-up uses (same list, search, paging and retry, through
// useClubCatalogue). It is a private, owner-only preference: not "the club I represent", not joining a
// club, not a fan-club membership. Choosing here changes none of those.
//
// The field only holds the choice; the modal's own Save sends it. States: empty ("Choose a club"),
// chosen (badge and name with Change and Remove), legacy text that matches no catalogue club
// ("Current: <text>" and a prompt to choose from the list), and the picker panel (search, results,
// no match, load more, loading, load failed with "Try again").
import { useEffect, useRef, useState } from "react";
import type { PreferredClubChoice } from "../../api/users";
import type { ClubSummary } from "../../api/clubs";
import { safeImageUrl } from "../../lib/safeImageUrl";
import LoadingState from "../../components/loading/LoadingState";
import searchIcon from "../../assets/icons/club-picker-search.svg";
import { useClubCatalogue } from "../signup/useClubCatalogue";
import "./PreferredClubField.css";

interface PreferredClubFieldProps {
  accessToken: string;
  /** The chosen catalogue club, or null. */
  choice: PreferredClubChoice | null;
  /** Old free text that matched no club; shown only while nothing is chosen. */
  legacyText: string | null;
  /** A club was chosen, or null when the person removed the current one. */
  onChange: (next: PreferredClubChoice | null) => void;
  /**
   * Which screen the field sits on. "edit" (default) is the Edit Profile modal; "create" is the first-run
   * Create Profile form (Decision Log #910), which uses the sign-up form's own label, "(Optional)" mark
   * and hint classes. The picker, its states and its copy are the same in both.
   */
  variant?: "edit" | "create";
}

function Badge({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const safe = safeImageUrl(logoUrl);
  return safe ? (
    <img src={safe} alt="" className="preferred-club__badge" width={40} height={40} />
  ) : (
    <span className="preferred-club__badge preferred-club__badge--placeholder" aria-hidden="true">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

function ClubPicker({
  accessToken,
  onPick,
  onCancel,
}: {
  accessToken: string;
  onPick: (club: ClubSummary) => void;
  onCancel: () => void;
}) {
  const { clubs, nextCursor, loading, loadingMore, loadError, filter, setFilter, search, searching, retry, loadMore } =
    useClubCatalogue(accessToken);
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => searchRef.current?.focus(), []);

  return (
    <div className="preferred-club__picker" role="group" aria-label="Choose a club" data-testid="preferred-club-picker">
      <div className="preferred-club__search-bar">
        <img src={searchIcon} alt="" aria-hidden="true" className="preferred-club__search-icon sn-ink-icon" width={18} height={18} />
        <input
          ref={searchRef}
          type="search"
          className="preferred-club__search"
          placeholder="Search clubs by name"
          aria-label="Search clubs by name"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </div>

      {loading && <LoadingState variant="section" className="preferred-club__status" label="Loading clubs…" />}

      {loadError && (
        <p className="preferred-club__error" role="alert">
          {loadError}{" "}
          <button type="button" className="preferred-club__link" onClick={retry}>
            Try again
          </button>
        </p>
      )}

      {!loading && !searching && !loadError && clubs.length === 0 && (
        <p className="preferred-club__status">{search ? "No clubs match that search." : "No clubs available yet."}</p>
      )}

      {!loading && clubs.length > 0 && (
        <ul className="preferred-club__list">
          {clubs.map((club) => (
            <li key={club.id} className="preferred-club__item">
              <Badge name={club.name} logoUrl={club.logoUrl} />
              <span className="preferred-club__meta">
                <span className="preferred-club__name">{club.name}</span>
                <span className="preferred-club__secondary">
                  {[club.league, club.country].filter(Boolean).join(" • ") || "Independent"}
                </span>
              </span>
              <button
                type="button"
                className="preferred-club__button"
                aria-label={`Choose ${club.name}`}
                onClick={() => onPick(club)}
              >
                Choose
              </button>
            </li>
          ))}
        </ul>
      )}

      {nextCursor && !loading && !searching && (
        <button type="button" className="preferred-club__button" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}

      <button type="button" className="preferred-club__link preferred-club__cancel" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

export default function PreferredClubField({
  accessToken,
  choice,
  legacyText,
  onChange,
  variant = "edit",
}: PreferredClubFieldProps) {
  const create = variant === "create";
  const labelId = create ? "create-profile-club-label" : "edit-profile-club-label";
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Put focus back on the button that opened the picker once it closes.
  useEffect(() => {
    if (wasOpen.current && !open) openerRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  const legacy = !choice && legacyText ? legacyText : null;

  return (
    <div className={`preferred-club${create ? " preferred-club--create" : ""}`} role="group" aria-labelledby={labelId}>
      <span id={labelId} className={create ? "signup-form__label" : "edit-profile-field__label"}>
        Preferred Club{create && <> <span className="create-profile__optional">(Optional)</span></>}
      </span>

      {choice ? (
        <div className="preferred-club__current" data-testid="preferred-club-chosen">
          <Badge name={choice.name} logoUrl={choice.logoUrl} />
          <span className="preferred-club__name">{choice.name}</span>
          <span className="preferred-club__actions">
            <button ref={openerRef} type="button" className="preferred-club__button" onClick={() => setOpen(true)}>
              Change
            </button>
            <button type="button" className="preferred-club__button" onClick={() => onChange(null)}>
              Remove
            </button>
          </span>
        </div>
      ) : (
        <div className="preferred-club__current" data-testid="preferred-club-empty">
          <span className="preferred-club__empty">
            {legacy ? (
              <>
                <span className="preferred-club__legacy">Current: {legacy}</span>
                <span className="preferred-club__prompt">Choose your club from the list instead.</span>
              </>
            ) : (
              "No club chosen yet."
            )}
          </span>
          <span className="preferred-club__actions">
            <button ref={openerRef} type="button" className="preferred-club__button" onClick={() => setOpen(true)}>
              Choose a club
            </button>
            {legacy && (
              <button type="button" className="preferred-club__button" onClick={() => onChange(null)}>
                Remove
              </button>
            )}
          </span>
        </div>
      )}

      {open && (
        <ClubPicker
          accessToken={accessToken}
          onCancel={() => setOpen(false)}
          onPick={(club) => {
            onChange({ id: club.id, name: club.name, logoUrl: club.logoUrl });
            setOpen(false);
          }}
        />
      )}

      <p className={create ? "signup-form__hint" : "edit-profile-field__hint"}>
        Only you can see this. It doesn&rsquo;t make you a member of the club or change the club you represent.
      </p>
    </div>
  );
}
