// Kickoff-alert control -- build-register B-070, Decision Log #472.
// Figma: component set "Kickoff Alert Button" (6991:57977), states Off / On / Loading / Error /
// Started, styles Icon (match card, 36px) and Labelled (match details header, 40px); frames
// C1 6992:58498 / C2 6992:59734 (match card, desktop / mobile) and C3 6992:59845 / C4 6992:61086
// (match details header). Bell glyphs are the Figma assets in assets/kickoff-alert/.
//
// What it talks to: PUT / DELETE /sports/matches/:id/subscription (api/sports.ts setKickoffAlert).
// The initial On/Off comes from the per-caller `kickoffAlert` flag the three list/detail reads now
// carry (those reads send the access token when a session exists), so the state survives a refresh.
//
// Who sees it: a signed-in person, for a match that has not started. A logged-out visitor gets NO
// control (adopted default, B-070; the frames do not draw it and the Figma note leaves it open) --
// the callers decide that, this file never renders for a signed-out visitor.
//
// States: off -> (click) loading -> on, and back. A failed save shows Error: the control reads
// "Try again" and a line under it says "Couldn't update the alert. Try again."; the next click
// repeats the SAME change. A match that is live or finished (or whose kickoff has passed), or a
// 409 `match_already_started` from the server, shows Started: aria-disabled, with the label "Match started"
// -- or "Match finished" when the caller says the match is finished (status `finished`, the only finished
// status the API has). Still one Started state (same glyph, styling, tap); only its text differs.
// Explaining the control (Decision Log: small-fixes, kickoff-alert bell): the icon variant has no text, so on hover
// AND keyboard focus it shows a small tooltip with the state's label (the LABELS text), plus "Click to turn off"
// under "Alert on". Started is aria-disabled, not disabled, so it can take focus and a tap: a tap shows its label
// for about 2.5s (STARTED_TIP_MS), never calls the API and never toggles. The labelled variant already prints its
// label and is unchanged. The tooltip is not in the Figma component set 6991:57977 (a Figma follow-up).
// No colour outside the brand tokens: the Error border/line uses semantic/alert (#408 item 4,
// error callouts only); the white label on the navy "On" pill is plain #fff (apps/web has no
// text-on-navy token, same disclosed exception as accountActions.css).
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from "react";
import { MATCH_ALREADY_STARTED_CODE, SportsApiError, setKickoffAlert } from "../../api/sports";
import bellIcon from "../../assets/kickoff-alert/bell.svg";
import bellOnIcon from "../../assets/kickoff-alert/bell-on.svg";
import bellOnDarkIcon from "../../assets/icons/dark/bell-on.svg";
import ThemedImg from "../../components/ThemedImg/ThemedImg";
import bellOffIcon from "../../assets/kickoff-alert/bell-off.svg";
import spinIcon from "../../assets/kickoff-alert/spin.svg";
import "./KickoffAlertButton.css";

export type KickoffAlertState = "off" | "on" | "loading" | "error" | "started";
export type KickoffAlertStyle = "icon" | "labelled";

export const STARTED_LABEL = "Match started";
export const FINISHED_LABEL = "Match finished";

const LABELS: Record<KickoffAlertState, string> = {
  off: "Alert me at kickoff",
  on: "Alert on",
  loading: "Saving…",
  error: "Try again",
  started: STARTED_LABEL,
};

/** The text for a state; the Started state reads "Match finished" for a finished match. One source for the
 *  tooltip, the aria-label, the labelled variant's text and the tap label. */
export function kickoffAlertLabel(state: KickoffAlertState, finished: boolean | undefined): string {
  return state === "started" && finished ? FINISHED_LABEL : LABELS[state];
}

/** The second tooltip line under "Alert on". */
export const TURN_OFF_HINT = "Click to turn off";
/** How long a tap on the Started bell shows its label. */
export const STARTED_TIP_MS = 2500;

// The Figma frame draws a curly apostrophe.
export const KICKOFF_ALERT_ERROR_TEXT = "Couldn’t update the alert. Try again.";

type SavePhase = "idle" | "saving" | "error";

export interface KickoffAlertController {
  state: KickoffAlertState;
  toggle: () => void;
  /** True for about STARTED_TIP_MS after a tap on the Started bell: the label shows, nothing is saved. */
  tipOpen?: boolean;
  /** The match is finished (only meaningful with state "started"): the label reads "Match finished". */
  finished?: boolean;
}

export function useKickoffAlert(options: {
  matchId: string;
  /** The server's `kickoffAlert` flag for the signed-in caller. */
  initialOn: boolean;
  /** The match is live, finished or past its kickoff time. */
  started: boolean;
  /** The match's status is `finished`. Only changes the Started label; it never affects behaviour. */
  finished?: boolean;
}): KickoffAlertController {
  const { matchId, initialOn, started, finished = false } = options;
  // What this visit has saved, over the server's flag; dropped when a fresh read brings a new flag.
  const [saved, setSaved] = useState<boolean | null>(null);
  const [phase, setPhase] = useState<SavePhase>("idle");
  const [startedByServer, setStartedByServer] = useState(false);
  // The change a failed save was trying to make, so "Try again" repeats it.
  const intended = useRef<boolean | null>(null);
  const mounted = useRef(true);
  const [tipOpen, setTipOpen] = useState(false);
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (tipTimer.current) clearTimeout(tipTimer.current);
    };
  }, []);

  useEffect(() => {
    setSaved(null);
  }, [initialOn]);

  const on = saved ?? initialOn;
  const isStarted = started || startedByServer;

  let state: KickoffAlertState;
  if (isStarted) state = "started";
  else if (phase === "saving") state = "loading";
  else if (phase === "error") state = "error";
  else state = on ? "on" : "off";

  function toggle() {
    if (isStarted) {
      // A tap on the Started bell explains itself instead of doing nothing; no request, no state change.
      setTipOpen(true);
      if (tipTimer.current) clearTimeout(tipTimer.current);
      tipTimer.current = setTimeout(() => setTipOpen(false), STARTED_TIP_MS);
      return;
    }
    if (phase === "saving") return;
    const target = phase === "error" && intended.current !== null ? intended.current : !on;
    intended.current = target;
    setPhase("saving");
    setKickoffAlert(matchId, target)
      .then((subscribed) => {
        if (!mounted.current) return;
        setSaved(subscribed);
        setPhase("idle");
      })
      .catch((err: unknown) => {
        if (!mounted.current) return;
        if (err instanceof SportsApiError && err.code === MATCH_ALREADY_STARTED_CODE) {
          setStartedByServer(true);
          setPhase("idle");
          return;
        }
        setPhase("error");
      });
  }

  return { state, toggle, tipOpen, finished };
}

const GLYPH: Record<KickoffAlertState, string> = {
  off: bellIcon,
  on: bellOnIcon,
  loading: spinIcon,
  error: bellIcon,
  started: bellOffIcon,
};

export function KickoffAlertButton({
  alert,
  variant,
}: {
  alert: KickoffAlertController;
  variant: KickoffAlertStyle;
}) {
  const { state } = alert;
  const label = kickoffAlertLabel(state, alert.finished);
  // Pointer hover (a mouse; a touch tap is not a hover) and keyboard focus show the tooltip; Escape hides it.
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const showTip = variant === "icon" && !dismissed && (hover || focus || alert.tipOpen === true);
  const classes = ["ka", `ka--${variant}`, `ka--${state}`].join(" ");
  return (
    <span className="ka-wrap">
      <button
        type="button"
        className={classes}
        aria-label={label}
        // Off and On are a toggle; Loading, Error and Started are not.
        aria-pressed={state === "off" || state === "on" ? state === "on" : undefined}
        aria-busy={state === "loading" ? true : undefined}
        // Loading stays focusable (aria-disabled) so focus is not dropped mid-save.
        // Started is aria-disabled (not disabled) so it keeps focus and can take a tap; toggle() ignores it.
        aria-disabled={state === "loading" || state === "started" ? true : undefined}
        onClick={alert.toggle}
        onPointerEnter={(e: PointerEvent<HTMLButtonElement>) => {
          if (e.pointerType === "touch" || e.pointerType === "pen") return;
          setDismissed(false);
          setHover(true);
        }}
        onPointerLeave={() => setHover(false)}
        onFocus={(e: FocusEvent<HTMLButtonElement>) => {
          let visible = true;
          try {
            visible = e.currentTarget.matches(":focus-visible");
          } catch {
            // No :focus-visible support: treat every focus as keyboard focus.
          }
          setDismissed(false);
          setFocus(visible);
        }}
        onBlur={() => setFocus(false)}
        onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => {
          if (e.key === "Escape") setDismissed(true);
        }}
      >
        {/* On is filled like the main button, so in dark its bell is navy (its own file, not the ink filter). */}
        <ThemedImg
          className={`ka__glyph${state === "loading" ? " ka__glyph--spin" : ""}${state === "on" ? "" : " sn-ink-icon"}`}
          src={GLYPH[state]}
          darkSrc={state === "on" ? bellOnDarkIcon : undefined}
          aria-hidden="true"
        />
        {variant === "labelled" && <span className="ka__label">{label}</span>}
      </button>
      {showTip && (
        // The button's own aria-label already carries the text, so the tooltip is hidden from assistive tech.
        <span className="ka__tip" aria-hidden="true" data-testid="ka-tip">
          <span className="ka__tip-line">{label}</span>
          {state === "on" && <span className="ka__tip-line ka__tip-line--hint">{TURN_OFF_HINT}</span>}
        </span>
      )}
    </span>
  );
}

export function KickoffAlertError({ alert, className }: { alert: KickoffAlertController; className?: string }) {
  if (alert.state !== "error") return null;
  return (
    <p className={className ? `ka-error ${className}` : "ka-error"} role="alert">
      {KICKOFF_ALERT_ERROR_TEXT}
    </p>
  );
}
