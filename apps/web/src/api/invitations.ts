// sprint-6/user-invitations (Decision Log #865). Public calls behind the invitation email's two links.
// Every wrong, expired, used or cancelled token gets the same 404 from the API, so there is one failure to handle.
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:3000";

// The two GET calls send the code in this header; the POST sends it in the body.
const TOKEN_HEADER = "X-Invitation-Token";

// A header can only carry printable ASCII. A code holding anything else is not one of ours, so it is treated as a
// link that is not valid rather than as a server that could not be reached.
const isHeaderSafe = (token: string) => /^[\x20-\x7e]*$/.test(token);

/** The invited address, or null when the link is not valid (or the server could not be reached). */
export async function previewInvitation(token: string): Promise<{ email: string } | null> {
  if (!isHeaderSafe(token)) return null;
  try {
    const response = await fetch(`${API_BASE_URL}/auth/invitations/preview`, { headers: { [TOKEN_HEADER]: token } });
    if (!response.ok) return null;
    const body = (await response.json()) as { email?: string };
    return typeof body.email === "string" ? { email: body.email } : null;
  } catch {
    return null;
  }
}

export type OptOutLinkState = "valid" | "invalid" | "unreachable";

/** GET only checks the link; it changes nothing. */
export async function checkOptOutLink(token: string): Promise<OptOutLinkState> {
  if (!isHeaderSafe(token)) return "invalid";
  try {
    const response = await fetch(`${API_BASE_URL}/auth/invitations/opt-out`, { headers: { [TOKEN_HEADER]: token } });
    return response.ok ? "valid" : response.status === 404 ? "invalid" : "unreachable";
  } catch {
    return "unreachable";
  }
}

/** POST is what opts the address out. Resolves true when it is recorded. */
export async function confirmOptOut(token: string): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/invitations/opt-out`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
