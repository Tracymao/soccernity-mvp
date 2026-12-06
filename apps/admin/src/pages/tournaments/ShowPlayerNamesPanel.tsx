// "Show player names" -- the superadmin's switch on a tournament's page (TRN-3C). Frames: "Admin — Detail, Show player
// names" off (7828:176390), confirmation (7828:176604), on (7828:176842) and hidden for a moderator (7828:177056).
//
// Only a superadmin sees this panel at all: for anyone else it is not drawn (not disabled), which is the moderator frame.
// The API refuses anyone else too (POST /admin/tournaments/:id/player-names is superadmin only) and a 403 is shown as the
// API's own words. Off is the default. Turning it ON asks first (what it publishes); turning it OFF does not.
//
// What it changes: when on, the public team lists carry a "Show squad" control that lists each team's cleared players by
// USERNAME. No avatar, age or other detail is ever drawn there.
import { useState } from "react";
import { setPlayerNames, type TournamentDetail } from "../../api/tournaments";
import TwoFactorDialog from "../two-factor/TwoFactorDialog";
import "../two-factor/twoFactor.css";
import { ErrorCallout, messageOf, useIsSuperadmin } from "./tournamentShared";

export default function ShowPlayerNamesPanel({
  tournament,
  onUpdated,
}: {
  tournament: TournamentDetail;
  onUpdated: (next: TournamentDetail) => void;
}) {
  const isSuperadmin = useIsSuperadmin();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isSuperadmin) return null;
  const on = tournament.showPlayerNames;

  async function change(enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      const result = await setPlayerNames(tournament.id, enabled);
      onUpdated({ ...tournament, showPlayerNames: result.showPlayerNames });
    } catch (err) {
      setError(messageOf(err, "We couldn’t save that. Please try again."));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <>
      <section className="ct-card tn-names" aria-labelledby="tn-names-title">
        <div className="tn-names__row">
          <div>
            <h2 className="ct-card__title" id="tn-names-title">
              Show player names
            </h2>
            <p className="ct-note" id="tn-names-state">
              {on
                ? "On. The public team page can show each team’s cleared players by username."
                : "Off. The public pages show teams only. Cleared players are not listed anywhere."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-labelledby="tn-names-title"
            aria-describedby="tn-names-state"
            className={`tn-switch${on ? " tn-switch--on" : ""}`}
            disabled={busy}
            onClick={() => (on ? void change(false) : setConfirming(true))}
          >
            <span className="tn-switch__thumb" aria-hidden="true" />
          </button>
        </div>
        <p className="ct-note">Only a superadmin can change this. Usernames only: no avatar, age or any other detail is shown.</p>
        {error ? <ErrorCallout message={error} /> : null}
      </section>

      {confirming ? (
        <TwoFactorDialog titleId="tn-names-confirm-title" title="Show player names publicly?" onClose={() => setConfirming(false)} locked={busy}>
          <p className="ct-note">
            Anyone can then see the usernames of cleared players on each team of this tournament. No avatars, ages or other details are
            shown. You can turn it off again at any time.
          </p>
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--primary" disabled={busy} onClick={() => void change(true)}>
              {busy ? "Working…" : "Show player names"}
            </button>
            <button type="button" className="tf-btn tf-btn--outline" disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        </TwoFactorDialog>
      ) : null}
    </>
  );
}
