// Figma week editor 7501:101776 (community), 7501:102170 (contest), states
// 7501:102568 to 7501:103400 and dialogs 7501:103519 to 7501:103780. The server
// enforces every rule; its message is shown as it is.
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link, useNavigate, useParams } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import { AdminApiError } from "../../api/adminClient";
import { useAdminAuth } from "../../auth/AdminAuthContext";
import { EDITOR_ROLE, SUPERADMIN_ROLE, roleMeetsGate } from "../../auth/adminRoles";
import {
  addSlot,
  askPermission,
  discardWeek,
  endWeek,
  getShortlist,
  getTalentWeek,
  moveSlot,
  publishWeek,
  pullSlot,
  removeSlot,
  setWeekSource,
  updateSlot,
  type ShortlistEntry,
  type SlotType,
  type TalentSlot,
  type TalentSource,
  type TalentWeek,
} from "../../api/talents";
import { SOURCE_LABELS, STATUS_LABELS, statusPill, weekLabel } from "./talentsShared";
import { useDialogFocus } from "../moderation/HoldDialog";
import "../content/content.css";
import "./talents.css";

const LOAD_ERROR = "Couldn't load this right now. Please try again.";
const messageOf = (err: unknown) => (err instanceof AdminApiError ? err.message : "Something went wrong. Please try again.");

// The sentence after the fixed opener names only what this viewer can do on this week:
// an editor adds a replacement from the Shortlist (not shown once the week has ended),
// and a moderator has no Shortlist, so on a published week they can only pull the clip.
function qualifiesCallout({ published, canEdit, ended }: { published: boolean; canEdit: boolean; ended: boolean }): string {
  const lead = "This clip no longer qualifies and is hidden from the homepage.";
  if (!published) return canEdit ? `${lead} Remove it and add a replacement.` : lead;
  return canEdit && !ended ? `${lead} Pull it and add a replacement.` : `${lead} Pull it.`;
}

type Dialog = { kind: "publish" } | { kind: "discard" } | { kind: "end" } | { kind: "pull"; slot: TalentSlot } | null;

// Focus goes into the dialog, Tab stays inside it, Escape closes it and focus goes back to the button that opened it
// (`returnFocusTo`, because some browsers do not focus a button when it is clicked).
function Modal({
  title,
  onClose,
  returnFocusTo,
  children,
}: {
  title: string;
  onClose: () => void;
  returnFocusTo: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, onClose);

  // Declared after useDialogFocus so it runs last on close and wins over the opener it remembered.
  useEffect(() => {
    return () => {
      const target = returnFocusTo.current;
      if (target && document.contains(target)) target.focus();
    };
  }, [returnFocusTo]);

  return (
    <div className="tl-scrim">
      <div ref={dialogRef} className="tl-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

function SlotRow({
  slot,
  count,
  canEdit,
  readOnly,
  busy,
  onSave,
  onMove,
  onRemove,
  onPull,
  published,
}: {
  slot: TalentSlot;
  count: number;
  canEdit: boolean;
  readOnly: boolean;
  busy: boolean;
  published: boolean;
  onSave: (body: { headline?: string; slotType?: SlotType; sponsorName?: string }) => void;
  onMove: (direction: "up" | "down") => void;
  onRemove: () => void;
  onPull: (opener: HTMLElement) => void;
}) {
  const [headline, setHeadline] = useState(slot.headline);
  const [slotType, setSlotType] = useState<SlotType>(slot.slotType);
  const [sponsor, setSponsor] = useState(slot.sponsorName ?? "");
  const changed =
    headline !== slot.headline || slotType !== slot.slotType || (slotType === "sponsored" && sponsor !== (slot.sponsorName ?? ""));
  const locked = readOnly || !canEdit || busy;

  return (
    <li className="tl-slot">
      <span className="tl-slot__position">{slot.position}</span>
      {slot.mediaUrl ? (
        <video className="tl-thumb" src={`${slot.mediaUrl}#t=0.1`} preload="metadata" controls />
      ) : (
        <span className="tl-thumb" />
      )}
      <div className="tl-slot__body">
        <p>
          <strong>@{slot.username}</strong>{" "}
          {slot.guardianApproved && <span className="ac-pill ac-pill--strong ac-pill--plain">Guardian approved</span>}{" "}
          {slot.slotType === "sponsored" && <span className="ac-pill ac-pill--soft ac-pill--plain">Sponsored</span>}{" "}
          {slot.contestName && <span>From the {slot.contestName}</span>}
        </p>
        {!slot.qualifies && (
          <p className="tl-callout" role="alert">
            {qualifiesCallout({ published, canEdit, ended: readOnly })}
          </p>
        )}
        <label>
          Headline
          <input value={headline} maxLength={80} disabled={locked} onChange={(e) => setHeadline(e.target.value)} />
        </label>
        {slotType === "sponsored" && (
          <label>
            Sponsor name
            <input value={sponsor} maxLength={60} disabled={locked} onChange={(e) => setSponsor(e.target.value)} />
          </label>
        )}
        <div className="tl-controls">
          <select
            aria-label={`Slot type for slot ${slot.position}`}
            value={slotType}
            disabled={locked}
            onChange={(e) => setSlotType(e.target.value as SlotType)}
          >
            <option value="organic">Organic</option>
            <option value="editor_pick">Editor pick</option>
            <option value="sponsored" disabled={slot.position < 4}>
              Sponsored
            </option>
          </select>
          {changed && (
            <button
              type="button"
              className="ac-btn ac-btn--primary ac-btn--sm"
              disabled={locked}
              onClick={() => onSave({ headline, slotType, sponsorName: sponsor })}
            >
              Save
            </button>
          )}
          <button
            type="button"
            className="ac-btn ac-btn--outline ac-btn--sm"
            disabled={locked || slot.position === 1}
            onClick={() => onMove("up")}
          >
            Move up
          </button>
          <button
            type="button"
            className="ac-btn ac-btn--outline ac-btn--sm"
            disabled={locked || slot.position === count}
            onClick={() => onMove("down")}
          >
            Move down
          </button>
          {published ? (
            // A moderator may pull; so may anyone on an ended week still on show.
            <button type="button" className="ac-btn ac-btn--outline ac-btn--sm" disabled={busy} onClick={(e) => onPull(e.currentTarget)}>
              Pull clip
            </button>
          ) : (
            <button type="button" className="ac-btn ac-btn--outline ac-btn--sm" disabled={locked} onClick={onRemove}>
              Remove
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

// The editor writes the headline before a clip can be added, so nothing reaches the
// homepage with a placeholder.
function Suggestion({ entry, disabled, onAdd }: { entry: ShortlistEntry; disabled: boolean; onAdd: (headline: string) => void }) {
  const [headline, setHeadline] = useState("");
  return (
    <li className="tl-suggestion">
      <video className="tl-thumb" src={`${entry.mediaUrl}#t=0.1`} preload="metadata" controls />
      <p>
        <strong>@{entry.username}</strong>
        {entry.score !== null ? ` · score ${entry.score}` : ""}
      </p>
      <p className="tl-chips">
        {entry.suggested && (
          <span className="ac-pill ac-pill--strong ac-pill--plain">{entry.suggested === "rising" ? "Rising" : "Suggested"}</span>
        )}
        {entry.why.map((why) => (
          <span className="ac-pill ac-pill--soft ac-pill--plain" key={why}>
            {why}
          </span>
        ))}
        {entry.velocitySpike && <span className="ac-pill ac-pill--soft ac-pill--plain">Sudden spike: check first</span>}
        {entry.guardianApproved && <span className="ac-pill ac-pill--strong ac-pill--plain">Guardian approved</span>}
      </p>
      <label>
        Headline for @{entry.username}
        <input value={headline} maxLength={80} onChange={(e) => setHeadline(e.target.value)} />
      </label>
      <button
        type="button"
        className="ac-btn ac-btn--outline ac-btn--sm"
        disabled={disabled || !headline.trim()}
        onClick={() => onAdd(headline)}
      >
        Add
      </button>
    </li>
  );
}

export default function TalentWeekPage() {
  const { weekStart = "" } = useParams();
  const navigate = useNavigate();
  const { admin } = useAdminAuth();
  // Editor and superadmin gate on the API; the admin passes a gate that names superadmin (auth/adminRoles.ts).
  const canEdit = roleMeetsGate(admin?.role, [EDITOR_ROLE, SUPERADMIN_ROLE]);

  const [week, setWeek] = useState<TalentWeek | null>(null);
  const [shortlist, setShortlist] = useState<ShortlistEntry[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [checked, setChecked] = useState(false);
  const openerRef = useRef<HTMLElement | null>(null);

  function openDialog(next: Dialog, opener: HTMLElement) {
    openerRef.current = opener;
    setDialog(next);
  }

  // Escape does nothing while the action is being sent.
  function closeDialog() {
    if (!busy) setDialog(null);
  }

  const loadShortlist = useCallback(async () => {
    if (!canEdit) return;
    try {
      setShortlist((await getShortlist(weekStart)).entries);
    } catch (err) {
      setError(messageOf(err));
    }
  }, [weekStart, canEdit]);

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      setWeek(await getTalentWeek(weekStart));
      await loadShortlist();
    } catch {
      setLoadError(true);
    }
  }, [weekStart, loadShortlist]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<TalentWeek>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setWeek(await action());
      setDialog(null);
      await loadShortlist();
    } catch (err) {
      setDialog(null);
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <>
        <AdminPageHeader title="Week" />
        <div className="ac-page">
          <div className="ac-back">
            <Link to="/talents">← Talents</Link>
          </div>
          <div className="tl-callout" role="alert">
            <p>{LOAD_ERROR}</p>
            <button type="button" className="ac-btn ac-btn--outline ac-btn--sm" onClick={() => void load()}>
              Try again
            </button>
          </div>
        </div>
      </>
    );
  }
  if (!week) {
    return (
      <>
        <AdminPageHeader title="Week" />
        <div className="ac-page">
          <div className="ac-back">
            <Link to="/talents">← Talents</Link>
          </div>
          <p className="ac-loading">Loading…</p>
        </div>
      </>
    );
  }

  const ended = week.status === "ended";
  const count = week.items.length;

  function add(entry: ShortlistEntry, headline: string) {
    if (!week) return;
    // A published week is public at once, so the editor confirms first.
    if (week.published && !window.confirm(`I have checked this clip by @${entry.username}. Add it to the homepage?`)) return;
    void run(() =>
      addSlot(weekStart, {
        postId: entry.postId,
        headline,
        slotType: "organic",
        ...(week.published ? { checked: true } : {}),
      }),
    );
  }

  return (
    <>
      <AdminPageHeader title={weekLabel(week)} />
      <div className="ac-page">
        <div className="ac-back">
          <Link to="/talents">← Talents</Link>
        </div>
        <div className="tl-meta">
          <select
            aria-label="Source"
            value={week.source}
            disabled={!canEdit || ended || count > 0 || busy}
            onChange={(e) => void run(() => setWeekSource(weekStart, e.target.value as TalentSource))}
          >
            <option value="community">{SOURCE_LABELS.community}</option>
            <option value="contest">{SOURCE_LABELS.contest}</option>
          </select>
          <span className={statusPill(week.status)}>{STATUS_LABELS[week.status]}</span>
          <span className="tl-meta__actions">
            {canEdit && !week.published && count > 0 && (
              <button type="button" className="ac-btn ac-btn--outline" onClick={(e) => openDialog({ kind: "discard" }, e.currentTarget)}>
                Discard draft
              </button>
            )}
            {canEdit && !week.published && !ended && (
              <button
                type="button"
                className="ac-btn ac-btn--primary"
                disabled={count === 0 || busy}
                onClick={(e) => {
                  setChecked(false);
                  openDialog({ kind: "publish" }, e.currentTarget);
                }}
              >
                Publish week
              </button>
            )}
            {week.published && !ended && (
              <button type="button" className="ac-btn ac-btn--outline" onClick={(e) => openDialog({ kind: "end" }, e.currentTarget)}>
                End week
              </button>
            )}
          </span>
        </div>

        {error && (
          <p className="tl-callout" role="alert">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {!ended && count < week.slots && (
          <p className="tl-callout">
            Only {count} of {week.slots} slots are filled. You can publish with fewer, but the homepage will show {count}{" "}
            clips.
          </p>
        )}

        <div className="tl-columns">
          <section className="ac-card">
            <h2 className="ac-card__title">
              {count} of {week.slots} slots filled
            </h2>
            <ol className="tl-slots">
              {week.items.map((slot) => (
                <SlotRow
                  key={`${slot.id}:${slot.headline}:${slot.slotType}:${slot.position}`}
                  slot={slot}
                  count={count}
                  canEdit={canEdit}
                  readOnly={ended}
                  busy={busy}
                  published={week.published}
                  onSave={(body) => void run(() => updateSlot(weekStart, slot.id, body))}
                  onMove={(direction) => void run(() => moveSlot(weekStart, slot.id, direction))}
                  onRemove={() => void run(() => removeSlot(weekStart, slot.id))}
                  onPull={(opener) => openDialog({ kind: "pull", slot }, opener)}
                />
              ))}
            </ol>
          </section>

          {canEdit && !ended && (
            <section className="ac-card">
              <h2 className="ac-card__title">Shortlist</h2>
              <p>
                {week.source === "contest"
                  ? "Stage 2 entries from past contests. Suggestions only."
                  : "Clips from the last 7 days. Suggestions only."}
              </p>
              {week.source === "contest" && (
                <button
                  type="button"
                  className="ac-btn ac-btn--outline ac-btn--sm"
                  disabled={busy}
                  onClick={() =>
                    void askPermission(weekStart)
                      .then(({ asked }) => setNotice(`Asked ${asked} entrants for permission.`))
                      .catch((err) => setError(messageOf(err)))
                  }
                >
                  Ask entrants for permission
                </button>
              )}
              {shortlist?.length === 0 && <p>No clips qualify this week yet.</p>}
              <ul className="tl-slots">
                {shortlist?.map((entry) => (
                  <Suggestion
                    key={entry.postId}
                    entry={entry}
                    disabled={busy || count >= week.slots}
                    onAdd={(headline) => add(entry, headline)}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {dialog?.kind === "publish" && (
        <Modal title={`Publish week ${week.weekNumber}?`} onClose={closeDialog} returnFocusTo={openerRef}>
          <ol>
            {week.items.map((slot) => (
              <li key={slot.id}>
                {slot.headline}
                {slot.slotType === "sponsored" ? " (Sponsored)" : ""}
              </li>
            ))}
          </ol>
          <label>
            <input type="checkbox" data-autofocus checked={checked} onChange={(e) => setChecked(e.target.checked)} /> I have checked every
            clip
          </label>
          <div className="tl-controls">
            <button type="button" className="ac-btn ac-btn--outline" onClick={() => setDialog(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="ac-btn ac-btn--primary"
              disabled={!checked || busy}
              onClick={() => void run(() => publishWeek(weekStart))}
            >
              Publish week
            </button>
          </div>
        </Modal>
      )}
      {dialog?.kind === "pull" && (
        <Modal title="Pull this clip?" onClose={closeDialog} returnFocusTo={openerRef}>
          <p>It leaves the homepage within seconds. A pulled clip cannot be added to this week again.</p>
          <div className="tl-controls">
            <button type="button" className="ac-btn ac-btn--outline" data-autofocus onClick={() => setDialog(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="ac-btn ac-btn--primary"
              disabled={busy}
              onClick={() => void run(() => pullSlot(weekStart, dialog.slot.id))}
            >
              Pull clip
            </button>
          </div>
        </Modal>
      )}
      {dialog?.kind === "end" && (
        <Modal title="End this week?" onClose={closeDialog} returnFocusTo={openerRef}>
          <p>It stays on the homepage until the next week is published. To take a clip down, pull it.</p>
          <div className="tl-controls">
            <button type="button" className="ac-btn ac-btn--outline" data-autofocus onClick={() => setDialog(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="ac-btn ac-btn--primary"
              disabled={busy}
              onClick={() => void run(() => endWeek(weekStart))}
            >
              End week
            </button>
          </div>
        </Modal>
      )}
      {dialog?.kind === "discard" && (
        <Modal title="Discard this draft?" onClose={closeDialog} returnFocusTo={openerRef}>
          <p>The slots and headlines in this draft will be removed. Published weeks are not affected.</p>
          <div className="tl-controls">
            <button type="button" className="ac-btn ac-btn--outline" data-autofocus onClick={() => setDialog(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="ac-btn ac-btn--primary"
              disabled={busy}
              onClick={() =>
                void discardWeek(weekStart)
                  .then(() => navigate("/talents"))
                  .catch((err) => {
                    setDialog(null);
                    setError(messageOf(err));
                  })
              }
            >
              Discard draft
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
