// Invented tournaments for the specs: a small one (3 areas, label "Area") and a larger one (20 areas, label
// "County", 2 stages), so no spec passes by relying on one place name, one count or one label.
import type { TournamentArea, TournamentDetail, TournamentEntry, TournamentListItem } from "../../api/tournaments";

const counts = (submitted = 0, approved = 0) => ({ submitted, approved, rejected: 0, withdrawn: 0 });

const record = {
  country: "GB",
  regionName: "Riverside State",
  timezone: "Europe/London",
  maxAgeYears: 17,
  registrationClosedAt: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  cancelledAt: null,
  showPlayerNames: false,
};

export const SMALL: TournamentDetail = {
  ...record,
  id: "t1",
  name: "Riverside Community Cup",
  areaLabel: "Area",
  status: "open",
  startDate: "2999-03-14",
  registrationOpen: true,
  areas: [
    { id: "a-n", name: "North", position: 0, entryCounts: counts(2, 5) },
    { id: "a-c", name: "Central", position: 1, entryCounts: counts(1, 4) },
    { id: "a-s", name: "South", position: 2, entryCounts: counts(0, 3) },
  ],
  stages: [{ id: "s1", name: "Area knockout", scope: "per_area", format: "knockout", status: "pending", position: 0 }],
  entryCounts: counts(3, 12),
};

const COUNTIES: TournamentArea[] = Array.from({ length: 20 }, (_, i) => ({
  id: `c-${i}`,
  name: `County ${String.fromCharCode(65 + i)}`,
  position: i,
  entryCounts: counts(0, i),
}));

export const LARGE: TournamentDetail = {
  ...record,
  id: "t2",
  name: "Highland Grassroots Cup",
  country: "KE",
  regionName: "Highland Province",
  timezone: "Africa/Nairobi",
  areaLabel: "County",
  status: "draft",
  startDate: null,
  registrationOpen: false,
  areas: COUNTIES,
  stages: [
    { id: "s1", name: "County knockout", scope: "per_area", format: "knockout", status: "pending", position: 0 },
    { id: "s2", name: "Final stage", scope: "overall", format: "groups_knockout", status: "pending", position: 1 },
  ],
  entryCounts: counts(0, 190),
};

export const asItem = (t: TournamentDetail): TournamentListItem => ({
  id: t.id,
  name: t.name,
  country: t.country,
  regionName: t.regionName,
  timezone: t.timezone,
  areaLabel: t.areaLabel,
  maxAgeYears: t.maxAgeYears,
  status: t.status,
  startDate: t.startDate,
  registrationClosedAt: t.registrationClosedAt,
  registrationOpen: t.registrationOpen,
  showPlayerNames: t.showPlayerNames,
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
  cancelledAt: t.cancelledAt,
  areaCount: t.areas.length,
  stageCount: t.stages.length,
  entryCount: 12,
});

export const entry = (over: Partial<TournamentEntry> = {}): TournamentEntry => ({
  id: "e1",
  status: "submitted",
  teamId: "team-1",
  teamName: "Northgate Rovers",
  city: "Wexley",
  organiserPublicName: "Dana Whitfield",
  organiserUsername: "dana_w",
  areaId: "a-n",
  areaName: "North",
  decisionNote: null,
  decidedAt: null,
  createdAt: "2026-12-02T10:00:00.000Z",
  ...over,
});
