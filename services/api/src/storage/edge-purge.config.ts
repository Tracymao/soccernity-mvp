// Edge purge settings (Decision Log #945). A leaf file (no imports) so the storage service, the purge worker and the
// start-up check read the settings the same way.
//
// Published media is served from S3_PUBLIC_BASE_URL through a cache. Purge is ON only when that address is a real one AND
// both EDGE_PURGE_ZONE_ID and EDGE_PURGE_API_TOKEN are real values. Nothing here ever returns a value inside a message.

// What counts as "not a real value": blank, or one of the usual placeholders (the .env.example placeholder is `replace-me`).
const PLACEHOLDER = /^(replace[-_ ]?me.*|change[-_ ]?me|your[-_ ].*|secret|example|none|null|undefined|todo|tbd)$/i;

type Env = Record<string, string | undefined>;

/** The trimmed value, or null when it is unset, blank or a placeholder. */
export function realValue(raw: string | undefined): string | null {
  const v = raw?.trim() ?? '';
  return v === '' || PLACEHOLDER.test(v) ? null : v;
}

/**
 * The address published media is served from (S3_PUBLIC_BASE_URL, without a trailing slash), or null when it is unset, blank
 * or a placeholder. This is the same base `S3StorageService.upload()` puts in front of a key.
 */
export function publicMediaBase(env: Env): string | null {
  const v = realValue(env.S3_PUBLIC_BASE_URL);
  return v === null ? null : v.replace(/\/+$/, '');
}

export interface EdgePurgeSettings {
  zoneId: string;
  apiToken: string;
}

/** The zone id and token, or null unless BOTH are real values. */
export function edgePurgeSettings(env: Env): EdgePurgeSettings | null {
  const zoneId = realValue(env.EDGE_PURGE_ZONE_ID);
  const apiToken = realValue(env.EDGE_PURGE_API_TOKEN);
  return zoneId !== null && apiToken !== null ? { zoneId, apiToken } : null;
}

/** The sentence for the start-up refusal, or null. It names the variables and never a value. */
export function edgePurgeProblem(env: Env): string | null {
  if (publicMediaBase(env) === null) return null;
  if (edgePurgeSettings(env) !== null) return null;
  return 'Media is served from a cached address (S3_PUBLIC_BASE_URL is set), so EDGE_PURGE_ZONE_ID and EDGE_PURGE_API_TOKEN must be set to real values (one or both is unset, blank or a placeholder).';
}
