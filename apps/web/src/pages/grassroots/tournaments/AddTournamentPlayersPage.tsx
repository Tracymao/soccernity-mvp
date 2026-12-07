// Grassroots -- Add players. Frames: "Manager — Add players" roster list (desktop 7821:172920, mobile 7821:173121),
// refusal (7821:173234 / 7821:173440), success (7821:173558 / 7821:173755), tournament closed (7821:173864 /
// 7821:174070) and nothing left to add (7821:174188 / 7821:174312). Route:
// /grassroots/tournaments/entries/:entryId/players/add. Signed-in organisers only.
//
// Real data: GET /users/me/tournament-entries (to find the entry and its team), GET /teams/:teamId/members (the active
// roster, paged with "Show more"), GET .../players (who is already added) and POST .../players.
//
// THE GUARDIAN PHONE. The optional field is drawn on EVERY row, exactly the same, whoever the player is: the page does
// not know who is a minor and is never told. The API stores the number for a minor, ignores it for an adult and never
// returns it, so nothing here can reveal which is which.
//
// The server decides who can be added. Its one refusal ("You can't add this player.") covers every reason and is shown
// as it comes; so is every other message. When a player is added but their guardian cannot be asked yet, the
// sentence the API sends back is shown under the row.
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import LoadingState from "../../../components/loading/LoadingState";
import { getRoster, type RosterPlayer } from "../../../api/grassrootsRoster";
import { addTournamentPlayer, listTournamentPlayers } from "../../../api/tournamentPlayers";
import { getMyTournamentEntries, type MyTournamentEntry } from "../../../api/tournaments";
import { getStoredAccessToken } from "../../../lib/session";
import "../GrassrootsPage.css";
import "../Roster.css";
import { Chip, Initial, SignInPrompt } from "./tournamentPlayerShared";
import { ShowMore, messageOf, useShowMore, type LoadState } from "./tournamentShared";

// The two statuses the API lets a player be added in (draft or open). Anything later is shown as closed, in the words the
// API uses for a tournament that no longer takes changes.
const ADD_STATUSES = ["draft", "open"];
const CLOSED_MESSAGE = "This tournament is over, so its players can’t be changed.";

type Note = { kind: "ok" | "error"; text: string };

function AddRow({
  person,
  added,
  closed,
  onAdd,
  note,
}: {
  person: RosterPlayer;
  added: boolean;
  closed: boolean;
  onAdd: (person: RosterPlayer, phone: string) => Promise<void>;
  note: Note | null;
}) {
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const name = person.username ?? person.publicName;
  const inputId = `tp-phone-${person.userId}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await onAdd(person, phone);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="tp-row">
      <div className="roster-row tp-add-row">
        <span className="roster-person">
          <Initial name={name} />
          <span className="roster-person__text">
            <span className="roster-person__name">{name}</span>
          </span>
        </span>
        {added ? (
          <Chip kind="added">Added</Chip>
        ) : (
          <form className="tp-add-form" onSubmit={submit}>
            <div className="roster-field">
              <label className="roster-field__label" htmlFor={inputId}>
                Guardian’s phone number (optional)
              </label>
              <span className="tp-add-form__line">
                <input
                  id={inputId}
                  className="roster-field__control tp-add-form__input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  maxLength={30}
                  placeholder="Phone number"
                  value={phone}
                  disabled={closed || busy}
                  aria-describedby={`${inputId}-hint`}
                  onChange={(event) => setPhone(event.target.value)}
                />
                <button type="submit" className="roster-button roster-button--navy" disabled={closed || busy} aria-label={`Add ${name}`}>
                  {busy ? "Adding…" : "Add"}
                </button>
              </span>
              <span className="tn-hint" id={`${inputId}-hint`}>
                Only needed if the player has a guardian.
              </span>
            </div>
          </form>
        )}
      </div>
      {note && (
        <p className={note.kind === "ok" ? "tn-note" : "tn-error"} role={note.kind === "ok" ? "status" : "alert"}>
          {note.text}
        </p>
      )}
    </li>
  );
}

export default function AddTournamentPlayersPage() {
  const { entryId = "" } = useParams();
  const token = getStoredAccessToken();
  const [state, setState] = useState<LoadState>("loading");
  const [entry, setEntry] = useState<MyTournamentEntry | null>(null);
  const [roster, setRoster] = useState<RosterPlayer[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState<Record<string, Note>>({});
  const [banner, setBanner] = useState<Note | null>(null);
  const more = useShowMore();
  const { reset } = more;

  const load = useCallback(async () => {
    if (!token) return;
    reset();
    setState("loading");
    try {
      const mine = (await getMyTournamentEntries(token)).find((e) => e.id === entryId && e.status === "approved");
      if (!mine) {
        setState("not-found");
        return;
      }
      const [page, current] = await Promise.all([
        getRoster(token, mine.teamId),
        listTournamentPlayers(token, mine.teamId, mine.id),
      ]);
      setEntry(mine);
      setRoster(page.items);
      setCursor(page.nextCursor);
      // Everyone listed is registered, whatever their clearance. The roster rows carry a user id and the players list a
      // player id, so a person is matched by username (the only name both carry). A row with no username is never
      // matched, so two people without one cannot be mistaken for each other.
      setAddedIds(new Set(current.flatMap((p) => (p.username ? [p.username] : []))));
      setState("loaded");
    } catch {
      setState("error");
    }
  }, [token, entryId, reset]);

  useEffect(() => {
    void load();
  }, [load]);

  const showMore = () => {
    if (!token || !entry || !cursor) return;
    void more.run(
      () => getRoster(token, entry.teamId, cursor),
      (page) => {
        setRoster((current) => [...current, ...page.items]);
        setCursor(page.nextCursor);
      },
    );
  };

  async function add(person: RosterPlayer, phone: string) {
    if (!token || !entry) return;
    setBanner(null);
    setNotes((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== person.userId)));
    const name = person.username ?? person.publicName;
    try {
      const added = await addTournamentPlayer(token, entry.teamId, entry.id, person.userId, phone);
      if (person.username) setAddedIds((current) => new Set(current).add(person.username as string));
      if (added.notice) setNotes((current) => ({ ...current, [person.userId]: { kind: "error", text: added.notice as string } }));
      setBanner({ kind: "ok", text: `${name} has been added.` });
    } catch (err) {
      setNotes((current) => ({ ...current, [person.userId]: { kind: "error", text: messageOf(err, "Couldn’t add that player.") } }));
    }
  }

  const back = (
    <Link to="/grassroots#my-entries" className="tn-back">
      ← My entries
    </Link>
  );
  const heading = (
    <header className="grassroots-form__header">
      <h1 className="grassroots-form__title">Add players</h1>
      {entry && (
        <p className="grassroots-form__lede">
          {entry.tournamentName} · {entry.teamName}
        </p>
      )}
    </header>
  );
  const shell = (body: ReactNode) => (
    <div className="grassroots-form">
      {back}
      {heading}
      {body}
    </div>
  );

  if (!token) {
    return shell(<SignInPrompt title="Sign in to add players" body="Only a team’s organiser can add its players. Sign in to carry on." />);
  }
  if (state === "loading") return <LoadingState variant="page" label="Loading the roster…" />;
  if (state === "not-found") {
    return shell(
      <div className="tn-panel">
        <h2 className="tn-heading">Entry not found</h2>
        <p className="tn-meta">This entry may not be approved, or the link may be wrong.</p>
        <Link to="/grassroots#my-entries" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline">
          Back to my entries
        </Link>
      </div>,
    );
  }
  if (state === "error" || !entry) {
    return shell(
      <div className="tn-stack">
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load the roster. Please try again shortly.
        </p>
        <button type="button" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline" onClick={() => void load()}>
          Try again
        </button>
      </div>,
    );
  }

  const closed = !ADD_STATUSES.includes(entry.tournamentStatus);
  const isAdded = (p: RosterPlayer) => p.username !== null && addedIds.has(p.username);
  // "Nobody left to add" replaces the list only when there is no note to read: the API's notice for the player just added
  // (and any refusal) sits on that player's row, so the row stays until the page is left or loaded again.
  const everyoneAdded = roster.length > 0 && !cursor && roster.every(isAdded) && Object.keys(notes).length === 0;

  return shell(
    <div className="tn-stack">
      <p className="tn-meta">
        Choose players from your team’s roster. Players who are registered already show as added. Only active players on the roster are
        listed.
      </p>

      {closed && (
        <p className="tn-error" role="alert">
          {CLOSED_MESSAGE}
        </p>
      )}
      {banner && (
        <p className={banner.kind === "ok" ? "tn-note" : "tn-error"} role={banner.kind === "ok" ? "status" : "alert"}>
          {banner.text}
        </p>
      )}

      {roster.length === 0 || everyoneAdded ? (
        <div className="tn-panel">
          <h2 className="tn-heading">Nobody left to add</h2>
          <p className="tn-meta">Everyone on your team’s roster is already registered for this tournament.</p>
          <Link to="/grassroots#my-entries" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline">
            Back to players
          </Link>
        </div>
      ) : (
        <ul className="roster-list">
          {roster.map((person) => (
            <AddRow
              key={person.userId}
              person={person}
              added={isAdded(person)}
              closed={closed}
              onAdd={add}
              note={notes[person.userId] ?? null}
            />
          ))}
        </ul>
      )}

      <ShowMore
        hasMore={cursor !== null}
        state={more.state}
        shownMore={more.shownMore}
        onShowMore={showMore}
        errorText="We couldn’t load more of the roster."
        endText="That’s everyone on the roster."
      />
    </div>,
  );
}
