// Wording of the moderation_decision notification rows (report outcomes). DRAFT until safeguarding review.
//
// The reporter lines follow the outcome email (reportOutcomeCopy in the API's registration-email.service.ts), in the
// past tense so an old row does not claim something is still true. The reported person's lines say only what was
// decided about them: never why they were reported, and nothing about who reported it. No row names anyone. Their
// four action lines also say how to disagree, and those rows open Contact Us (founder decision 2026-12-28).
//
// There is deliberately no line for a dismissed report on the reported side: they are never told about one, and the
// API neither creates nor returns that notification.
import type { ModerationNoticeOutcome, ModerationNoticeSide } from "../../api/notifications";

export interface ModerationRowCopy {
  subject: string;
  rest: string;
  // Where the row goes. Without it the row is not a link.
  to?: string;
}

// The reported person's action rows: the line ends with the way to disagree, and the row opens Contact Us.
function actionAboutYou(subject: string, rest: string): ModerationRowCopy {
  return { subject, rest: `${rest} If you disagree, contact us.`, to: "/contact" };
}

// Used when the report has since been removed, or the API sends something this build does not know.
export const MODERATION_FALLBACK_COPY: ModerationRowCopy = { subject: "There was an update about a report.", rest: "" };

export const MODERATION_ROW_COPY: Record<ModerationNoticeSide, Partial<Record<ModerationNoticeOutcome, ModerationRowCopy>>> = {
  reporter: {
    content_removed: {
      subject: "Content removed.",
      rest: " The content you reported was found to break Soccernity's community guidelines and was removed.",
    },
    warning_issued: {
      subject: "Warning issued.",
      rest: " The account involved was given a warning for breaking Soccernity's community guidelines.",
    },
    user_suspended: {
      subject: "Account suspended.",
      rest: " The account involved was suspended for breaking Soccernity's community guidelines.",
    },
    room_deactivated: {
      subject: "Room deactivated.",
      rest: " The room you reported was found to break Soccernity's community guidelines and was deactivated.",
    },
    dismissed: {
      subject: "No action taken.",
      rest: " We reviewed your report and found it did not breach Soccernity's community guidelines, so no action was taken.",
    },
    under_review: { subject: "Your report is being looked at again.", rest: "" },
  },
  reported: {
    content_removed: actionAboutYou(
      "Content removed.",
      " Your content was found to break Soccernity's community guidelines and was removed.",
    ),
    warning_issued: actionAboutYou(
      "Warning issued.",
      " Your account was given a warning for breaking Soccernity's community guidelines.",
    ),
    user_suspended: actionAboutYou(
      "Account suspended.",
      " Your account was suspended for breaking Soccernity's community guidelines.",
    ),
    room_deactivated: actionAboutYou(
      "Room deactivated.",
      " Your Banter Room was found to break Soccernity's community guidelines and was deactivated.",
    ),
    appeal_upheld: {
      subject: "Appeal reviewed.",
      rest: " The original decision has been upheld, so no change has been made.",
    },
    appeal_overturned: {
      subject: "Appeal reviewed.",
      rest: " The original decision was overturned and the report was sent back to be decided again.",
    },
    under_review: { subject: "A decision about your account is being looked at again.", rest: "" },
  },
};
