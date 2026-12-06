// Invented tournaments for the specs. Two shapes on purpose: a small one (3 areas, label "Area") and a larger one
// (20 areas, label "County"), so no spec can pass by relying on one place name, one count or one label.
import type { PublicTournamentDetail } from "../../../api/tournaments";

const base = {
  country: "GB",
  regionName: "Riverside State",
  maxAgeYears: 17,
  status: "open" as const,
  registrationOpen: true,
  startDate: "2027-03-14",
};

export const SMALL: PublicTournamentDetail = {
  ...base,
  id: "t-small",
  name: "Riverside Community Cup",
  areaLabel: "Area",
  stages: [{ name: "Area knockout", status: "pending" }],
  areas: [
    { id: "a-n", name: "North", approvedTeamCount: 5 },
    { id: "a-c", name: "Central", approvedTeamCount: 1 },
    { id: "a-s", name: "South", approvedTeamCount: 0 },
  ],
};

const COUNTY_NAMES = Array.from({ length: 20 }, (_, i) => `County ${String.fromCharCode(65 + i)}`);

export const LARGE: PublicTournamentDetail = {
  ...base,
  id: "t-large",
  name: "Highland Grassroots Cup",
  country: "KE",
  regionName: "Highland Province",
  areaLabel: "County",
  startDate: null,
  stages: [
    { name: "County knockout", status: "pending" },
    { name: "Final stage", status: "pending" },
  ],
  areas: COUNTY_NAMES.map((name, i) => ({ id: `c-${i}`, name, approvedTeamCount: i })),
};

export function withAreas(count: number): PublicTournamentDetail {
  return {
    ...LARGE,
    areaLabel: "Local government",
    areas: Array.from({ length: count }, (_, i) => ({ id: `g-${i}`, name: `Place ${i + 1}`, approvedTeamCount: 0 })),
  };
}
