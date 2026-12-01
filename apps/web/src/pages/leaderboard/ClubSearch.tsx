// The Leaderboard's CLUB filter (Decision Log #662): a type-ahead over every club (GET /clubs?q=), as an
// accessible combobox. The viewer's own club, when they support one, is listed first under "Your club".
// A failed search shows a retry line inside the list and never touches the board.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { listClubs } from "../../api/clubs";

export interface ClubOption {
  id: string;
  name: string;
}

export const CLUB_SEARCH_DEBOUNCE_MS = 250;

// Mirrors services/api clubs/club-name-search.ts, to decide whether "Your club" matches what was typed.
function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[øđłıħŧ]/g, (ch) => "odliht"["øđłıħŧ".indexOf(ch)])
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function clubNameMatches(name: string, query: string): boolean {
  const needle = fold(query);
  return needle !== "" && ` ${fold(name)}`.includes(` ${needle}`);
}

type Status = "loading" | "ready" | "error";

export default function ClubSearch({
  token,
  value,
  yourClub,
  onChange,
}: {
  token: string;
  value: ClubOption | null;
  yourClub: ClubOption | null;
  onChange: (club: ClubOption | null) => void;
}) {
  const id = useId();
  const listId = `${id}list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ClubOption[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [active, setActive] = useState(-1);
  const [attempt, setAttempt] = useState(0);
  const search = query.trim();

  useEffect(() => {
    if (!open) return;
    // Aborting on every change is what keeps an older answer from replacing a newer one.
    const controller = new AbortController();
    setStatus("loading");
    setActive(-1);
    const timer = setTimeout(
      () => {
        listClubs(token, undefined, { q: search || undefined, signal: controller.signal })
          .then((page) => {
            if (controller.signal.aborted) return;
            setResults(page.items.map((c) => ({ id: c.id, name: c.name })));
            setStatus("ready");
          })
          .catch(() => {
            if (!controller.signal.aborted) setStatus("error");
          });
      },
      search ? CLUB_SEARCH_DEBOUNCE_MS : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [token, open, search, attempt]);

  const yours = yourClub && (!search || clubNameMatches(yourClub.name, search)) ? yourClub : null;
  const others = status === "ready" ? results.filter((c) => c.id !== yourClub?.id) : [];
  const options = yours ? [yours, ...others] : others;
  const optionId = (index: number) => `${id}option-${index}`;

  useEffect(() => {
    if (active >= 0) document.getElementById(`${id}option-${active}`)?.scrollIntoView?.({ block: "nearest" });
  }, [id, active]);

  function close() {
    setOpen(false);
    setQuery("");
    setActive(-1);
  }

  function choose(club: ClubOption | null) {
    onChange(club);
    close();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (options.length === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i < 0 && step < 0 ? options.length - 1 : (i + step + options.length) % options.length));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (options[active]) choose(options[active]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      close();
    }
  }

  function renderOption(club: ClubOption, index: number) {
    return (
      <div
        key={club.id}
        id={optionId(index)}
        role="option"
        aria-selected={index === active}
        className={index === active ? "lb-option lb-option--active" : "lb-option"}
        onClick={() => choose(club)}
      >
        {club.name}
      </div>
    );
  }

  return (
    <div
      className="lb-filter lb-combobox"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) close();
      }}
    >
      <label className="lb-filter__label" htmlFor={id}>
        CLUB
      </label>
      <div className="lb-combobox__field">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          className="lb-dropdown lb-combobox__input"
          autoComplete="off"
          maxLength={50}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && options[active] ? optionId(active) : undefined}
          placeholder="Search clubs"
          value={open ? query : (value?.name ?? "All clubs")}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            // The closed field shows the choice, so the first keystroke starts a new search, not an edit of it.
            setQuery(open ? e.target.value : ((e.nativeEvent as InputEvent).data ?? ""));
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
        />
        {value && (
          <button
            type="button"
            className="lb-combobox__clear"
            aria-label="Clear club"
            onClick={() => {
              choose(null);
              inputRef.current?.focus();
              close();
            }}
          >
            ×
          </button>
        )}
      </div>
      {/* Pressing inside the popup must not blur the field before the click lands. */}
      <div className="lb-combobox__popup" hidden={!open} onMouseDown={(e) => e.preventDefault()}>
        <div id={listId} role="listbox" aria-label="Clubs">
          {open && yours && (
            <div role="group" aria-labelledby={`${id}yours`}>
              <div id={`${id}yours`} role="presentation" className="lb-combobox__group">
                Your club
              </div>
              {renderOption(yours, 0)}
            </div>
          )}
          {open && others.length > 0 && (
            <div role="group" aria-labelledby={`${id}clubs`}>
              <div id={`${id}clubs`} role="presentation" className="lb-combobox__group">
                Clubs
              </div>
              {others.map((club, i) => renderOption(club, i + (yours ? 1 : 0)))}
            </div>
          )}
        </div>
        {open && status === "loading" && (
          <p className="lb-combobox__message" role="status">
            Loading clubs…
          </p>
        )}
        {open && status === "ready" && options.length === 0 && (
          <p className="lb-combobox__message" role="status">
            No clubs match that search.
          </p>
        )}
        {open && status === "error" && (
          <p className="lb-combobox__message" role="alert">
            Couldn&rsquo;t load clubs.{" "}
            <button type="button" className="lb-combobox__retry" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
