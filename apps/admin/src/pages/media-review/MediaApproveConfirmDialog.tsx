// The confirmation shown before a picture or video is approved (founder decision 2026-12-30). It is the shared
// ConfirmStepDialog: Cancel and Escape send nothing and focus goes back to the button that opened it.
//
// Every sentence says what the server does (post-media-decision.service.ts approve and
// profile-image-publish.service.ts publish): an approval notifies nobody (not the uploader, not the guardian, not a
// reporter). A waiting file is published, except where its post or the file has since been removed; approving a
// reported file keeps it online, shows it again if it was hidden and closes the reports. The dialog shows nothing about
// the file or the person that the page does not.
import type { RefObject } from "react";
import ConfirmStepDialog from "../../components/ConfirmStepDialog";
import type { MediaReviewItem } from "../../api/mediaReview";

type ApprovedItem = Pick<MediaReviewItem, "type" | "kind" | "status" | "reportCount">;

export function mediaApproveTitle(item: ApprovedItem): string {
  return item.kind === "video" ? "Approve this video?" : "Approve this picture?";
}

export function mediaApproveText(item: ApprovedItem): string {
  if (item.type === "profile_avatar") return "The profile picture is published on the profile. Nobody is told.";
  if (item.type === "profile_cover") return "The cover photo is published on the profile. Nobody is told.";
  const noun = item.kind === "video" ? "video" : "picture";
  if (item.status === "approved" && item.reportCount > 0) {
    return `The ${noun} stays online, or is shown again if the reports had hidden it, and the reports are closed. Nobody is told.`;
  }
  const reports = item.reportCount > 0 ? " and the reports are closed" : "";
  return `The ${noun} is published${reports}, unless its post or the file has since been removed. Nobody is told.`;
}

export default function MediaApproveConfirmDialog({
  item,
  onConfirm,
  onCancel,
  returnFocusTo,
}: {
  item: ApprovedItem;
  onConfirm: () => void;
  onCancel: () => void;
  /** The Approve button that opened the dialog. */
  returnFocusTo: RefObject<HTMLElement | null>;
}) {
  return (
    <ConfirmStepDialog
      title={mediaApproveTitle(item)}
      confirmLabel="Approve"
      onConfirm={onConfirm}
      onCancel={onCancel}
      returnFocusTo={returnFocusTo}
    >
      {mediaApproveText(item)}
    </ConfirmStepDialog>
  );
}
