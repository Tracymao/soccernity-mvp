// GET /public/talents/weekend-clips: public, so no Authorization header.
// Shape mirrors services/api src/modules/public-talents/public-talents.service.ts.
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

export interface WeekendClip {
  postId: string;
  mediaUrl: string;
  // Always null for now: no poster image is stored for uploaded video.
  poster: string | null;
  durationSeconds: number | null;
  displayName: string;
  caption: string;
}

export async function listWeekendClips(): Promise<WeekendClip[]> {
  const res = await fetch(`${API_BASE_URL}/public/talents/weekend-clips`);
  if (!res.ok) throw new Error(`weekend clips request failed (${res.status})`);
  const body = (await res.json()) as { items?: unknown };
  if (!Array.isArray(body.items)) throw new Error("weekend clips response was not a list");
  return body.items as WeekendClip[];
}
