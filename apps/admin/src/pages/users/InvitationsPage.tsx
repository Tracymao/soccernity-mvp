// /users/invitations: the invitations that were sent, with Resend and Cancel (sprint-6/user-invitations, Decision Log #865).
import { useState } from "react";
import { Link } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import { AdminApiError } from "../../api/adminClient";
import {
  cancelInvitation,
  listInvitations,
  resendInvitation,
  type InvitationListItem,
} from "../../api/adminInvitations";
import { formatDate, useAsyncData } from "./usersShared";
import "./users.css";
import "./invitations.css";

function Row({ item, onChanged }: { item: InvitationListItem; onChanged: (next: InvitationListItem) => void }) {
  const [busy, setBusy] = useState<"resend" | "cancel" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: "resend" | "cancel") {
    setBusy(kind);
    setError(null);
    try {
      onChanged(await (kind === "resend" ? resendInvitation(item.id) : cancelInvitation(item.id)));
      setConfirming(false);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "That didn't work. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="inv-row">
      <span className="inv-cell--primary" title={item.email}>
        {item.email}
      </span>
      <span data-label="Invited on">{formatDate(item.createdAt)}</span>
      <span data-label="Expires">{formatDate(item.expiresAt)}</span>
      <span>
        <span className={`us-pill ${item.status === "pending" || item.status === "accepted" ? "us-pill--strong" : "us-pill--soft"}`}>
          {item.status}
        </span>
      </span>
      <span className="inv-row__actions">
        {confirming ? (
          <>
            <span className="inv-confirm">Cancel this invitation?</span>
            <button type="button" className="inv-btn inv-btn--primary" disabled={busy !== null} onClick={() => run("cancel")}>
              {busy === "cancel" ? "Cancelling…" : "Cancel invitation"}
            </button>
            <button type="button" className="inv-btn inv-btn--outline" disabled={busy !== null} onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="inv-btn inv-btn--outline"
              disabled={!item.canResend || busy !== null}
              title={item.canResend ? undefined : "Available 24 hours after the last send"}
              onClick={() => run("resend")}
            >
              {busy === "resend" ? "Sending…" : "Resend"}
            </button>
            <button
              type="button"
              className="inv-btn inv-btn--outline"
              disabled={!item.canCancel || busy !== null}
              onClick={() => setConfirming(true)}
            >
              Cancel
            </button>
          </>
        )}
        {error ? (
          <span className="inv-error inv-error--row" role="alert">
            {error}
          </span>
        ) : null}
      </span>
    </div>
  );
}

export default function InvitationsPage() {
  const { data, loading, error, reload } = useAsyncData(() => listInvitations({ limit: 50 }));
  const [extra, setExtra] = useState<InvitationListItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [updated, setUpdated] = useState<Record<string, InvitationListItem>>({});

  const items = (data ? [...data.items, ...extra] : []).map((i) => updated[i.id] ?? i);
  const nextCursor = extra.length > 0 ? cursor : (data?.nextCursor ?? null);

  async function more() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await listInvitations({ cursor: nextCursor, limit: 50 });
      setExtra((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <>
      <AdminPageHeader title="Invitations" />
      <div className="inv-page">
        <div className="rl-back">
          <Link to="/users">← Users</Link>
        </div>
        <div className="inv-actions">
          <Link to="/users/invite" className="inv-btn inv-btn--primary">
            Invite members
          </Link>
        </div>

        {loading ? <p className="inv-note">Loading invitations…</p> : null}
        {error ? (
          <p className="inv-error" role="alert">
            {error}{" "}
            <button type="button" className="inv-link" onClick={reload}>
              Try again
            </button>
          </p>
        ) : null}
        {!loading && !error && items.length === 0 ? (
          <p className="inv-note" data-testid="empty">
            No invitations yet. Invite members to see them here.
          </p>
        ) : null}

        {items.length > 0 ? (
          <div className="inv-table">
            <div className="inv-row inv-row--head">
              <span>Email</span>
              <span>Invited on</span>
              <span>Expires</span>
              <span>Status</span>
              <span>Actions</span>
            </div>
            {items.map((item) => (
              <Row key={item.id} item={item} onChanged={(next) => setUpdated((prev) => ({ ...prev, [next.id]: next }))} />
            ))}
          </div>
        ) : null}
        {nextCursor ? (
          <div className="inv-actions">
            <button type="button" className="inv-btn inv-btn--outline" onClick={more} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Load more"}
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}
