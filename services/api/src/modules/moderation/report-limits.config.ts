// Report submission limits.
//   REPORT_DAILY_LIMIT  Reports one signed-in person may file, of any target type, in any rolling 24 hours (default 20,
//                       a founder-adjustable default; the same number the picture-and-video report limit starts at).
//                       A positive whole number; anything else falls back to the default.
// Read at call time, not import time. The picture-and-video report has its own limit (POST_MEDIA_REPORT_DAILY_LIMIT).

export const DEFAULT_REPORT_DAILY_LIMIT = 20;

export function resolveReportDailyLimit(raw: string | undefined = process.env.REPORT_DAILY_LIMIT): number {
  const v = raw?.trim();
  if (!v || !/^\d+$/.test(v)) return DEFAULT_REPORT_DAILY_LIMIT;
  const n = Number(v);
  return n >= 1 ? n : DEFAULT_REPORT_DAILY_LIMIT;
}
