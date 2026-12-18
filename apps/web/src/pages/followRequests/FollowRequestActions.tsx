import { useState } from "react";
import { answerFollowRequest, UsersApiError } from "../../api/users";
import "../grassroots/Roster.css";

// The Approve and Decline buttons for one follow request, used on the Follow requests page and on the notification
// row. After an answer the buttons are replaced by a short line saying what happened. Declining tells the person who
// asked nothing; that is the server's rule, not this component's.
export interface FollowRequestActionsProps {
  accessToken: string;
  requestId: string;
  requesterName: string;
  /** Called once the server has taken the answer. */
  onAnswered?: (answer: "approved" | "declined") => void;
}

export default function FollowRequestActions({ accessToken, requestId, requesterName, onAnswered }: FollowRequestActionsProps) {
  const [busy, setBusy] = useState(false);
  const [answered, setAnswered] = useState<"approved" | "declined" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function answer(choice: "approve" | "decline") {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await answerFollowRequest(accessToken, requestId, choice);
      setAnswered(result.status);
      onAnswered?.(result.status);
    } catch (err) {
      // A request that is already gone (404) is not an error worth keeping on screen as a retry.
      if (err instanceof UsersApiError && err.status === 404) {
        setError("This request is no longer there.");
      } else {
        setError(err instanceof UsersApiError ? err.message : "Couldn't save your answer. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (answered) {
    return (
      <p className="follow-request__answered" role="status">
        {answered === "approved" ? `${requesterName} now follows you.` : "Request declined."}
      </p>
    );
  }

  return (
    <span className="follow-request__actions">
      <button
        type="button"
        className="roster-button roster-button--primary"
        disabled={busy}
        aria-label={`Approve follow request from ${requesterName}`}
        onClick={() => void answer("approve")}
      >
        Approve
      </button>
      <button
        type="button"
        className="roster-button"
        disabled={busy}
        aria-label={`Decline follow request from ${requesterName}`}
        onClick={() => void answer("decline")}
      >
        Decline
      </button>
      {error && (
        <span className="follow-request__error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
