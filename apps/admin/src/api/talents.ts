// Admin Talents (Decision Log #649). Shapes mirror services/api
// src/modules/public-talents/talents-admin.{controller,service}.ts. Editors and
// superadmins run the slate; a moderator may look, pull a clip and end a week.
import { adminFetch } from "./adminClient";

export type TalentSource = "community" | "contest";
export type TalentStatus = "draft" | "scheduled" | "live" | "ended";
export type SlotType = "organic" | "editor_pick" | "sponsored";

export interface TalentWeekSummary {
  weekStart: string;
  weekEnd: string;
  weekNumber: number;
  source: TalentSource;
  status: TalentStatus;
  published: boolean;
  slots: number;
}

export interface TalentSlot {
  id: string;
  postId: string;
  position: number;
  headline: string;
  slotType: SlotType;
  sponsorName: string | null;
  username: string;
  mediaUrl: string | null;
  qualifies: boolean;
  guardianApproved: boolean;
  contestName: string | null;
}

export type TalentWeek = TalentWeekSummary & { items: TalentSlot[] };

export interface ShortlistEntry {
  postId: string;
  username: string;
  mediaUrl: string;
  score: number | null;
  why: string[];
  suggested: "score" | "rising" | null;
  velocitySpike: boolean;
  guardianApproved: boolean;
  contestName: string | null;
}

const base = (weekStart: string) => `/admin/talents/weeks/${weekStart}`;

export const listTalentWeeks = () =>
  adminFetch<{ weeks: (TalentWeekSummary & { filled: number })[] }>("/admin/talents/weeks");
export const getTalentWeek = (weekStart: string) => adminFetch<TalentWeek>(base(weekStart));
export const getShortlist = (weekStart: string) =>
  adminFetch<{ source: TalentSource; entries: ShortlistEntry[] }>(`${base(weekStart)}/shortlist`);

export const setWeekSource = (weekStart: string, source: TalentSource) =>
  adminFetch<TalentWeek>(`${base(weekStart)}/source`, { method: "PUT", body: { source } });
export const addSlot = (
  weekStart: string,
  body: { postId: string; headline: string; slotType: SlotType; checked?: boolean },
) => adminFetch<TalentWeek>(`${base(weekStart)}/items`, { method: "POST", body });
export const updateSlot = (
  weekStart: string,
  id: string,
  body: { headline?: string; slotType?: SlotType; sponsorName?: string },
) => adminFetch<TalentWeek>(`${base(weekStart)}/items/${id}`, { method: "PATCH", body });
export const moveSlot = (weekStart: string, id: string, direction: "up" | "down") =>
  adminFetch<TalentWeek>(`${base(weekStart)}/items/${id}/move`, { method: "POST", body: { direction } });
export const removeSlot = (weekStart: string, id: string) =>
  adminFetch<TalentWeek>(`${base(weekStart)}/items/${id}`, { method: "DELETE" });
export const pullSlot = (weekStart: string, id: string) =>
  adminFetch<TalentWeek>(`${base(weekStart)}/items/${id}/pull`, { method: "POST", body: {} });
export const publishWeek = (weekStart: string) =>
  adminFetch<TalentWeek>(`${base(weekStart)}/publish`, { method: "POST", body: { checked: true } });
export const endWeek = (weekStart: string) =>
  adminFetch<TalentWeek>(`${base(weekStart)}/end`, { method: "POST", body: {} });
export const discardWeek = (weekStart: string) => adminFetch<{ discarded: boolean }>(base(weekStart), { method: "DELETE" });
export const askPermission = (weekStart: string) =>
  adminFetch<{ asked: number }>(`${base(weekStart)}/ask-permission`, { method: "POST", body: {} });
