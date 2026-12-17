// Talents (Decision Log #649). Shapes mirror services/api src/modules/public-talents.
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

export interface WeekendClip {
  position: number;
  mediaUrl: string;
  durationSeconds: number | null;
  headline: string;
  username: string;
  slotType: "organic" | "editor_pick" | "sponsored";
  sponsorName: string | null;
  sourceLabel: string | null;
}

export interface WeekendSlate {
  source: "community" | "contest" | null;
  items: WeekendClip[];
}

export interface FeatureOnHomeState {
  available: boolean;
  enabled: boolean;
  guardian: "not_needed" | "needed" | "pending" | "approved" | "declined";
}

export interface GuardianFeatureView {
  name: string;
  status: "pending" | "approved" | "declined" | null;
  expired: boolean;
  withdrawnByAuthor: boolean;
  mediaUrl: string | null;
}

type FetchOptions = Parameters<typeof fetch>[1];

async function request<T>(path: string, fallback: string, init?: FetchOptions): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, init);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: unknown } | null;
    throw new Error(typeof body?.message === "string" ? body.message : fallback);
  }
  return (await res.json()) as T;
}

const send = (method: string, body: unknown, accessToken?: string): FetchOptions => ({
  method,
  body: JSON.stringify(body),
  headers: {
    "Content-Type": "application/json",
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
  },
});

// Public, so no Authorization header.
export async function getWeekendSlate(): Promise<WeekendSlate> {
  const body = await request<WeekendSlate>("/public/talents/weekend-clips", "weekend clips request failed");
  if (!Array.isArray(body.items)) throw new Error("weekend clips response was not a list");
  return body;
}

export function getFeatureOnHome(accessToken: string, postId: string): Promise<FeatureOnHomeState> {
  return request(`/posts/${postId}/feature-on-home`, "Couldn't load this right now. Please try again.", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

// Switching off uses its own route, which needs only a sign-in.
export function setFeatureOnHome(accessToken: string, postId: string, enabled: boolean): Promise<FeatureOnHomeState> {
  return enabled
    ? request(`/posts/${postId}/feature-on-home`, "Couldn't save that.", send("PUT", { enabled }, accessToken))
    : request(`/posts/${postId}/feature-on-home/withdraw`, "Couldn't save that.", send("POST", {}, accessToken));
}

// The token is read from the link's fragment (or ?token= for links already sent) and sent in the X-Consent-Token header,
// so it is never in a request URL.
export function getGuardianFeature(token: string): Promise<GuardianFeatureView> {
  return request("/public/talents/guardian-feature", "This link is not valid.", { headers: { "X-Consent-Token": token } });
}

export function decideGuardianFeature(token: string, decision: "approve" | "decline") {
  return request<{ status: "approved" | "declined" }>(
    "/public/talents/guardian-feature",
    "Couldn't save your answer.",
    send("POST", { token, decision }),
  );
}
