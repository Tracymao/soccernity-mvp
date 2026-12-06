// Small pieces the Suspected illegal imagery screens share (B-206). The screens are drawn (list L1 to L7, detail D1 to D14).
import type { ReactNode } from "react";
import { statusLabel } from "../../api/suspectedIllegal";
import { TOURNAMENT_AGE_PROOF_KIND } from "../../api/tournaments";

/** Not filed (still needs a decision) is the strong pill, Filed the soft green one, Decided-not-to-file the neutral one. */
export function RecordStatusPill({ status }: { status: string }) {
  const tone = status === "set_aside" ? "mod-pill--strong" : status === "filed" ? "mod-pill--soft" : "si-pill--neutral";
  return <span className={`mod-pill mod-pill--plain ${tone}`}>{statusLabel(status)}</span>;
}

export function kindLabel(kind: string): string {
  if (kind === "image") return "Picture";
  if (kind === "video") return "Video";
  if (kind === "profile_avatar") return "Profile picture";
  if (kind === "profile_cover") return "Cover photo";
  // TRN-3D3: a tournament age-proof document (TOURNAMENT_AGE_PROOF_KIND). Any other unknown kind is shown as it comes.
  if (kind === TOURNAMENT_AGE_PROOF_KIND) return "Tournament age proof";
  return kind;
}

/** "Record #1a2b3c4d": the first 8 characters of the id, as the other moderation screens number theirs. */
export function recordNumber(id: string): string {
  return `#${id.slice(0, 8)}`;
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ce-kv">
      <span className="ce-kv__label">{label}</span>
      <span className="ce-kv__value">{children}</span>
    </div>
  );
}
