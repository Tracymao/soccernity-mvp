import { HttpException } from '@nestjs/common';

// backend/w14-post-media-pipeline. A coded HTTP error, the same { statusCode, error, code, message } body
// shape the contest and consent guards use, so a client can branch on `code` and show `message`.

const STATUS_NAMES: Record<number, string> = {
  400: 'Bad Request',
  404: 'Not Found',
  409: 'Conflict',
  429: 'Too Many Requests',
  503: 'Service Unavailable',
};

export function postMediaError(status: number, code: string, message: string): HttpException {
  return new HttpException({ statusCode: status, error: STATUS_NAMES[status] ?? 'Error', code, message }, status);
}

export const POST_MEDIA_CODES = {
  fileTooLarge: 'file_too_large',
  unsupportedFile: 'unsupported_file',
  videoTooLong: 'video_too_long',
  uploadNotReceived: 'upload_not_received',
  uploadInProgress: 'upload_in_progress',
  uploadRateLimited: 'upload_rate_limited',
  mediaNotAttachable: 'media_not_attachable',
  tooManyVideos: 'too_many_videos',
  finalEntryNeedsVideo: 'final_entry_needs_one_video',
  mediaInContestEntry: 'media_in_contest_entry',
  mediaInCompetitionEntry: 'media_in_competition_entry',
  heicNotSupported: 'heic_not_supported',
  // 409. The SAME uploader chose a file matching one of their OWN media records that is held (pending) or
  // rejected. Never matched across users (B-206).
  duplicateHeld: 'duplicate_media_held',
  duplicateRejected: 'duplicate_media_rejected',
  // 429. The account already has the allowed number of confirms running, or has started the allowed number of
  // videos in the last hour. 400. A video was stopped at the processing time limit.
  confirmBusy: 'media_confirm_busy',
  videoConfirmLimit: 'video_confirm_limit',
  videoProcessingTimeout: 'video_processing_timeout',
} as const;

export const DUPLICATE_HELD_MESSAGE = 'This file is already under review. Choose a different one or wait for the decision.';
export const DUPLICATE_REJECTED_MESSAGE = "This file wasn't approved before. Choose a different one.";

export const UPLOADS_UNAVAILABLE_MESSAGE = "Uploads aren't available right now. Please try again later.";

// backend/w15-media-review-queue (B-037).
export const MEDIA_REVIEW_CODES = {
  alreadyDecided: 'already_decided',
  notInQueue: 'not_in_review_queue',
  cannotReportOwn: 'cannot_report_own_media',
  publishFailed: 'media_publish_failed',
  reportDailyLimit: 'media_report_daily_limit',
} as const;

// backend/media-privacy-vetting-followups (B-259). HEIC/HEIF (the default photo format on many iPhones) is
// refused with this message, not a generic one. There is no conversion (OPEN, needs a real-device QA run).
export const HEIC_NOT_SUPPORTED_MESSAGE =
  "HEIC photos (the default on many iPhones) aren't supported yet. Please change the picture to JPEG or PNG, or choose a different one, and try again.";
