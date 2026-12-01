// The Competition form's values, rules and payloads (pure). The rules mirror the API's
// (competition.rules.ts and competition.dto.ts); the server has the final say.
import {
  ENTRIES_MAX,
  ENTRIES_MIN,
  NAME_MAX,
  TEXT_MAX,
  type CompetitionInput,
  type CompetitionMechanism,
  type CompetitionPatch,
  type CompetitionRecord,
  type CompetitionType,
} from "../../api/competitions";
import { londonInputToMs, toLondonInput, toLondonIso } from "./londonTime";

/** The API's default voting window: 72 hours of real time after closing. */
export const DEFAULT_VOTING_MS = 72 * 3_600_000;

export interface CompetitionFormValues {
  name: string;
  type: CompetitionType;
  mechanism: CompetitionMechanism;
  customScoringText: string;
  entryBrief: string;
  /** London wall clock, "YYYY-MM-DDTHH:mm". */
  opensAt: string;
  closesAt: string;
  /** null = still the default (closing + 72 hours), and follows the closing date. */
  votingClosesAt: string | null;
  maxEntriesPerUser: string;
  leaderboardVisible: boolean;
}

export function mechanismsFor(type: CompetitionType): CompetitionMechanism[] {
  return type === "prediction" ? ["accuracy", "custom"] : ["community_vote", "custom"];
}

export function emptyForm(): CompetitionFormValues {
  return {
    name: "",
    type: "prediction",
    mechanism: "accuracy",
    customScoringText: "",
    entryBrief: "",
    opensAt: "",
    closesAt: "",
    votingClosesAt: null,
    maxEntriesPerUser: "1",
    leaderboardVisible: true,
  };
}

export function formFromCompetition(c: CompetitionRecord): CompetitionFormValues {
  const onDefault =
    !c.votingClosesAt || Date.parse(c.votingClosesAt) === Date.parse(c.closesAt) + DEFAULT_VOTING_MS;
  return {
    name: c.name,
    type: c.type,
    mechanism: c.mechanism,
    customScoringText: c.customScoringText ?? "",
    entryBrief: c.entryBrief,
    opensAt: toLondonInput(c.opensAt),
    closesAt: toLondonInput(c.closesAt),
    votingClosesAt: onDefault ? null : toLondonInput(c.votingClosesAt as string),
    maxEntriesPerUser: String(c.maxEntriesPerUser),
    leaderboardVisible: c.leaderboardVisible,
  };
}

/** The instant voting closes, from what was typed or from the default; null when neither is known. */
export function votingMs(values: CompetitionFormValues): number | null {
  if (values.votingClosesAt !== null) return londonInputToMs(values.votingClosesAt);
  const closes = londonInputToMs(values.closesAt);
  return closes === null ? null : closes + DEFAULT_VOTING_MS;
}

export type CompetitionFormErrors = Partial<Record<keyof CompetitionFormValues, string>>;

const NOT_A_TIME = "That time does not exist in London on that date (the clocks go forward).";

function timeError(value: string): string | undefined {
  if (!value) return "Enter a date and time.";
  return londonInputToMs(value) === null ? NOT_A_TIME : undefined;
}

export function validate(values: CompetitionFormValues): CompetitionFormErrors {
  const errors: CompetitionFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = "Enter a name.";
  else if (name.length > NAME_MAX) errors.name = `Use ${NAME_MAX} characters or fewer.`;

  const brief = values.entryBrief.trim();
  if (!brief) errors.entryBrief = "Enter the entry brief.";
  else if (brief.length > TEXT_MAX) errors.entryBrief = `Use ${TEXT_MAX} characters or fewer.`;

  if (values.mechanism === "custom") {
    const text = values.customScoringText.trim();
    if (!text) errors.customScoringText = "Describe the custom scoring method.";
    else if (text.length > TEXT_MAX) errors.customScoringText = `Use ${TEXT_MAX} characters or fewer.`;
  }

  errors.opensAt = timeError(values.opensAt);
  errors.closesAt = timeError(values.closesAt);
  const opens = londonInputToMs(values.opensAt);
  const closes = londonInputToMs(values.closesAt);
  if (opens !== null && closes !== null && closes <= opens) errors.closesAt = "Closing must be after opening.";

  if (values.mechanism === "community_vote") {
    if (values.votingClosesAt !== null) errors.votingClosesAt = timeError(values.votingClosesAt);
    const voting = votingMs(values);
    if (voting !== null && closes !== null && voting <= closes) {
      errors.votingClosesAt = "Voting must close after entries close.";
    }
  }

  const max = values.maxEntriesPerUser.trim();
  if (!/^\d+$/.test(max) || Number(max) < ENTRIES_MIN || Number(max) > ENTRIES_MAX) {
    errors.maxEntriesPerUser = `Enter a whole number from ${ENTRIES_MIN} to ${ENTRIES_MAX}.`;
  }

  for (const key of Object.keys(errors) as (keyof CompetitionFormErrors)[]) {
    if (!errors[key]) delete errors[key];
  }
  return errors;
}

const iso = (value: string) => toLondonIso(londonInputToMs(value) as number);

/** The create body. Call only when `validate` found nothing. */
export function toCreateInput(values: CompetitionFormValues): CompetitionInput {
  return {
    name: values.name.trim(),
    type: values.type,
    mechanism: values.mechanism,
    ...(values.mechanism === "custom" && { customScoringText: values.customScoringText.trim() }),
    entryBrief: values.entryBrief.trim(),
    opensAt: iso(values.opensAt),
    closesAt: iso(values.closesAt),
    ...(values.mechanism === "community_vote" && { votingClosesAt: toLondonIso(votingMs(values) as number) }),
    maxEntriesPerUser: Number(values.maxEntriesPerUser),
    leaderboardVisible: values.leaderboardVisible,
  };
}

/** The draft edit body: only what changed, so an untouched time is never rewritten. */
export function toPatch(values: CompetitionFormValues, original: CompetitionFormValues): CompetitionPatch {
  const next = toCreateInput(values);
  const patch: Record<string, unknown> = {};
  const changed = (key: keyof CompetitionFormValues) => values[key] !== original[key];
  if (next.name !== original.name) patch.name = next.name;
  if (changed("type")) patch.type = next.type;
  if (changed("mechanism") || changed("type")) patch.mechanism = next.mechanism;
  if (values.mechanism === "custom" && (changed("customScoringText") || changed("mechanism"))) {
    patch.customScoringText = next.customScoringText;
  }
  if (next.entryBrief !== original.entryBrief) patch.entryBrief = next.entryBrief;
  if (changed("opensAt")) patch.opensAt = next.opensAt;
  if (changed("closesAt")) patch.closesAt = next.closesAt;
  // A default voting date follows closesAt on the server too, so only a chosen date (or a newly voted
  // competition, or going back to the default) is sent.
  if (
    values.mechanism === "community_vote" &&
    (changed("votingClosesAt") || original.mechanism !== "community_vote")
  ) {
    patch.votingClosesAt = next.votingClosesAt;
  }
  if (changed("maxEntriesPerUser")) patch.maxEntriesPerUser = next.maxEntriesPerUser;
  if (changed("leaderboardVisible")) patch.leaderboardVisible = next.leaderboardVisible;
  return patch as CompetitionPatch;
}
