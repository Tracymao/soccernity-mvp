// The Leaderboard's CLUB filter (Decision Log #662): a type-ahead over every club (GET /clubs?q=), as an
// accessible combobox. The viewer's own club, when they support one, is listed first under "Your club".
// A failed search shows a retry line inside the list and never touches the board.
// At the compact width (useIsMobile, 820px and below) the same combobox opens in a bottom sheet instead of a
// popover under the field (founder decision 2026-12-01).
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { listClubs } from "../../api/clubs";
import { useIsMobile } from "../../layout/useIsMobile";
import { usePageScrollLock, useSheetHistoryEntry, useVisualViewportSizing } from "./useBottomSheet";

export interface ClubOption {
  id: string;
  name: string;
}

export const CLUB_SEARCH_DEBOUNCE_MS = 250;

// The browser's rejection for a fetch whose AbortController fired ("AbortError: signal is aborted without reason").
function isAbortError(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { name?: unknown }).name === "AbortError";
}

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
  const inputId = `${id}input`;
  const labelId = `${id}label`;
  const titleId = `${id}title`;
  const isMobile = useIsMobile();
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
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
          .catch((error: unknown) => {
            // A request we cancelled (a newer keystroke, the picker closing, the page leaving) is not a failure:
            // no error line, nothing logged. Only a real failure of the current request shows one.
            if (controller.signal.aborted || isAbortError(error)) return;
            setStatus("error");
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

  // Crossing the breakpoint while open starts again closed, rather than turning a popover into a sheet. Only a
  // change counts: a mount effect can run after the field is already on screen and focused, and would close it.
  const previousIsMobile = useRef(isMobile);
  useEffect(() => {
    if (previousIsMobile.current === isMobile) return;
    previousIsMobile.current = isMobile;
    close();
  }, [isMobile]);

  const sheetOpen = isMobile && open;
  // A layout effect, so focus moves within the tap that opened the sheet (a phone keyboard needs that).
  useLayoutEffect(() => {
    if (!sheetOpen) return;
    const trigger = triggerRef.current;
    inputRef.current?.focus({ preventScroll: true });
    return () => trigger?.focus({ preventScroll: true });
  }, [sheetOpen]);
  // The page behind the sheet is pinned (also released when the page unmounts on a route change), the sheet
  // follows the visible viewport above the keyboard, and the Android Back button closes it.
  // Deliberately NO viewport-fit=cover in index.html: without it the browser keeps the page inside the device
  // safe area, so the sheet already clears the home indicator and the inset reading 0 is correct. The
  // env(safe-area-inset-bottom) padding in the CSS is harmless; do not add the flag to "fix" it.
  usePageScrollLock(sheetOpen);
  useVisualViewportSizing(sheetOpen, backdropRef);
  useSheetHistoryEntry(sheetOpen, close);

  // Escape from anywhere in the sheet closes it, and Tab stays inside it.
  function onSheetKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape" && !e.defaultPrevented) {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== "Tab") return;
    const focusable = Array.from(sheetRef.current?.querySelectorAll<HTMLElement>("button, input") ?? []);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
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

  const input = (
    <input
      ref={inputRef}
      id={inputId}
      type="text"
      role="combobox"
      className="lb-dropdown lb-combobox__input"
      autoComplete="off"
      maxLength={50}
      aria-labelledby={isMobile ? titleId : labelId}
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
  );

  const list = (
    <>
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
    </>
  );

  const clearButton = value && (
    <button
      type="button"
      className="lb-combobox__clear"
      aria-label="Clear club"
      onClick={() => {
        choose(null);
        (isMobile ? triggerRef : inputRef).current?.focus();
        close();
      }}
    >
      ×
    </button>
  );

  const label = (
    <label id={labelId} className="lb-filter__label" htmlFor={isMobile ? `${id}trigger` : inputId}>
      CLUB
    </label>
  );

  if (isMobile) {
    return (
      <div className="lb-filter lb-combobox">
        {label}
        <div className="lb-combobox__field">
          <button
            ref={triggerRef}
            id={`${id}trigger`}
            type="button"
            className="lb-dropdown lb-combobox__input lb-combobox__trigger"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-labelledby={`${labelId} ${id}trigger`}
            onClick={() => setOpen(true)}
          >
            {value?.name ?? "All clubs"}
          </button>
          {clearButton}
        </div>
        {open &&
          createPortal(
            <div
              ref={backdropRef}
              className="lb-sheet-backdrop"
              onClick={(e) => {
                if (e.target === e.currentTarget) close();
              }}
            >
              <div
                ref={sheetRef}
                className="lb-sheet"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                onKeyDown={onSheetKeyDown}
              >
                <div className="lb-sheet__head">
                  <h2 id={titleId} className="lb-sheet__title">
                    CLUB
                  </h2>
                  <button type="button" className="lb-sheet__close" aria-label="Close" onClick={close}>
                    ×
                  </button>
                </div>
                {input}
                {/* Pressing a row must not take focus off the field before the click lands. */}
                <div className="lb-sheet__list" onMouseDown={(e) => e.preventDefault()}>
                  {list}
                </div>
              </div>
            </div>,
            document.body,
          )}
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
      {label}
      <div className="lb-combobox__field">
        {input}
        {clearButton}
      </div>
      {/* Pressing inside the popup must not blur the field before the click lands. */}
      <div className="lb-combobox__popup" hidden={!open} onMouseDown={(e) => e.preventDefault()}>
        {list}
      </div>
    </div>
  );
}
