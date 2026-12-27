// "Send me a new withdraw link" (W3-G, over the W3-A2 route). Shown on the guardian pages only where a link could not be used:
// the consent page for a link already used or no longer valid, and the withdraw page for a link that can't be used.
//
// THE REGISTRATION ID is the part of the link token before the dot. It comes from the link (read with `useLinkToken`, by the
// page), never typed by the guardian. With no id in the link (no token, or one that is not "{id}.{secret}") the button is not drawn.
//
// THE ANSWER is one fixed sentence, the same whatever the server does (sent, refused, limited, unreachable): the page says nothing
// about who is registered or whether an email went out, because the API says nothing either. The id is sent in the request body and
// is not kept in storage or put in the page text.
import { useState } from "react";
import { requestWithdrawLink } from "../../../api/tournamentPlayers";

export const WITHDRAW_LINK_SENTENCE =
  "If we hold an email address for this registration, a new link is on its way. It can take a few minutes, and the earlier link no longer works.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The registration id of a guardian link token "{registrationId}.{secret}", or null when the token carries none. */
export function registrationIdOf(token: string): string | null {
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const id = token.slice(0, dot);
  return UUID.test(id) ? id : null;
}

export default function ResendWithdrawLink({ token }: { token: string }) {
  const registrationId = registrationIdOf(token);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  if (registrationId === null) return null;

  async function send() {
    if (registrationId === null) return;
    setBusy(true);
    try {
      await requestWithdrawLink(registrationId);
    } catch {
      // Nothing is told apart: the sentence below is the only answer there is.
    } finally {
      setBusy(false);
      setDone(true);
    }
  }

  return done ? (
    <p className="consent-page__subheading" role="status">
      {WITHDRAW_LINK_SENTENCE}
    </p>
  ) : (
    <div className="tp-actions">
      <button type="button" className="tp-btn tp-btn--secondary" disabled={busy} onClick={() => void send()}>
        Send me a new withdraw link
      </button>
    </div>
  );
}
