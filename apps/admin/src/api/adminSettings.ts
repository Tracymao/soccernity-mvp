// Admin platform settings client -- services/api `/admin/settings/*` (CH-H53, Decision Log #862). Today: the two daily
// point caps. Both routes name `superadmin` (the admin role passes that gate; an editor, moderator or coordinator gets a
// real 403). Shapes mirror services/api admin-platform-settings.service.ts's `PointsCapsSettingView`.
import { adminFetch } from "./adminClient";

export interface PointsCapsSetting {
  /** What applies now, whole points per day. */
  given: number;
  received: number;
  /** What applies if nothing is saved (the environment value, then the built-in default). */
  defaultGiven: number;
  defaultReceived: number;
  min: number;
  max: number;
}

export function getPointsCaps(): Promise<PointsCapsSetting> {
  return adminFetch<PointsCapsSetting>("/admin/settings/points-caps");
}

// PUT /admin/settings/points-caps -- both caps at once. Applies from the next award; past awards are never rewritten.
export function savePointsCaps(input: { given: number; received: number }): Promise<PointsCapsSetting> {
  return adminFetch<PointsCapsSetting>("/admin/settings/points-caps", { method: "PUT", body: input });
}
