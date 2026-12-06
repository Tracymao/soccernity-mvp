// Fetch wrapper for the Admin Console API (services/api `/admin/*`
// routes). Mirrors apps/web/src/api/*'s conventions -- a thin typed
// wrapper, an explicit error class, VITE_API_BASE_URL with the same
// localhost fallback -- but adds the one thing the admin side needs that
// apps/web's per-page clients do not carry themselves: transparent
// access-token refresh on 401 against the isolated admin auth path
// (POST /admin/auth/refresh, Decision Log #54).
//
// B-247: the access token is read from the in-memory session
// (lib/adminSession.ts) and the refresh runs through the httpOnly admin cookie
// (lib/adminRefresh.ts) -- there is no refresh token in JavaScript any more, so
// nothing here touches browser storage. Only the three admin auth routes
// (login, refresh, logout) send `credentials: "include"`; every other call
// authenticates with the Bearer header alone.
//
// AdminAuthContext installs a bridge (installAdminAuthBridge) so this module can
// signal a terminal auth failure (the refresh was rejected -> the session is
// dead -> route back to /login).
import { clearAdminSession, getAdminAccessToken, type AdminAuthLostReason } from "../lib/adminSession";
import { refreshAdminToken } from "../lib/adminRefresh";

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

export class AdminApiError extends Error {
  readonly status: number;
  readonly body: unknown;
  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.name = "AdminApiError";
    this.status = status;
    this.body = body;
  }
}

/** Why the session ended, when the login screen should say so (B-271). Defined in lib/adminSession.ts (it travels on the cross-tab broadcast). */
export type { AdminAuthLostReason };

export interface AdminAuthBridge {
  /**
   * The refresh was rejected (401) -- the session is over. `reason` is passed ONLY for the
   * two-factor refresh gate (a coded 401), so an ordinary sign-out is still `onAuthLost()`.
   */
  onAuthLost(reason?: AdminAuthLostReason): void;
}

let bridge: AdminAuthBridge | null = null;

export function installAdminAuthBridge(next: AdminAuthBridge | null): void {
  bridge = next;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  /**
   * A plain JSON-serializable body, OR a real `FormData` (sprint-5/admin-media-storage-frontend
   * — the multipart upload `POST /admin/media/upload` needs) — a
   * FormData body skips both the `Content-Type: application/json`
   * header (the browser sets its own multipart boundary automatically)
   * and `JSON.stringify`, see `rawRequest` below.
   */
  body?: unknown;
  /** Attach the admin bearer token and refresh-retry on 401. Default true. */
  auth?: boolean;
  /** Extra headers (e.g. an explicit bearer for logout-everywhere). */
  headers?: Record<string, string>;
  /**
   * fetch credentials. Only the calls that read or set the httpOnly refresh cookie need "include"
   * (change-password, B-310); every other call authenticates with the bearer header alone.
   */
  credentials?: "include" | "omit" | "same-origin";
  /** fetch cache mode. The age-proof file read passes "no-store". */
  cache?: "default" | "no-store" | "reload" | "no-cache" | "force-cache" | "only-if-cached";
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function messageFromBody(body: unknown, fallback: string): string {
  if (body && typeof body === "object" && "message" in body) {
    const m = (body as { message: unknown }).message;
    if (typeof m === "string") return m;
    if (Array.isArray(m) && typeof m[0] === "string") return m[0];
  }
  return fallback;
}

async function rawRequest(path: string, options: RequestOptions, accessToken: string | null): Promise<Response> {
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  // A FormData body must NOT set Content-Type itself — fetch/the browser
  // computes the real multipart boundary and sets the header for us;
  // overriding it here would break the boundary the server expects.
  if (options.body !== undefined && !isFormData) headers["Content-Type"] = "application/json";
  if (options.auth !== false && accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

  return fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? (options.body !== undefined ? "POST" : "GET"),
    headers,
    credentials: options.credentials,
    cache: options.cache,
    body: options.body !== undefined ? (isFormData ? (options.body as FormData) : JSON.stringify(options.body)) : undefined,
  });
}

/** The request, with the one refresh-and-replay on a 401. Shared by the JSON and the file reads. */
async function requestWithRefresh(path: string, options: RequestOptions): Promise<Response> {
  const token = getAdminAccessToken();
  let res = await rawRequest(path, options, token);

  if (res.status === 401 && options.auth !== false) {
    // At most ONE refresh per rejected token (shared by parallel 401s and across
    // tabs, see lib/adminRefresh.ts) and the request is replayed at most once.
    const outcome = await refreshAdminToken(token);
    if (outcome === "enrolment-required") {
      // The two-factor refresh gate: the server ended every session of this admin. Same as a sign-out, plus the
      // reason, so /login can explain it.
      clearAdminSession("two-factor-enrolment-required");
      bridge?.onAuthLost("two-factor-enrolment-required");
    } else if (outcome === "signed-out") {
      // The cookie is gone, expired, revoked or reused: the session is over in
      // every tab. A 403 (Origin refused) or a network / 5xx failure leaves it
      // alone -- a configuration or transient error must not sign the operator out.
      clearAdminSession();
      bridge?.onAuthLost();
    } else if (outcome === "ok") {
      const refreshed = getAdminAccessToken();
      if (refreshed && refreshed !== token) {
        res = await rawRequest(path, options, refreshed);
      }
    }
  }

  return res;
}

export async function adminFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const res = await requestWithRefresh(path, options);

  if (res.status === 204) return undefined as T;

  const body = await parseBody(res);
  if (!res.ok) {
    throw new AdminApiError(res.status, messageFromBody(body, `Request failed (${res.status})`), body);
  }
  return body as T;
}

/**
 * A file the API streams (an age-proof document, TRN-3C). Authenticated like every other admin call (the bearer header,
 * so the file cannot be opened by a link), asked for with `cache: "no-store"` so the browser keeps no copy, and read as
 * a Blob. The caller owns the Blob and any object URL made from it, and revokes the URL when it is done.
 */
export async function adminFetchBlob(path: string): Promise<{ blob: Blob; contentType: string }> {
  const res = await requestWithRefresh(path, { cache: "no-store" });
  if (!res.ok) {
    const body = await parseBody(res);
    throw new AdminApiError(res.status, messageFromBody(body, `Request failed (${res.status})`), body);
  }
  return { blob: await res.blob(), contentType: res.headers.get("Content-Type") ?? "" };
}
