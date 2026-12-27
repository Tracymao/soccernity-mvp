// A guardian link's token reaches a GET route either in the X-Consent-Token header (what the pages send now, so it is
// never in a URL a server or proxy logs) or, for links already sent in emails, as ?token=. Both are read; the header
// wins when both are present.
export function guardianLinkToken(header: string | string[] | undefined, query: unknown): string {
  const fromHeader = Array.isArray(header) ? header[0] : header;
  if (typeof fromHeader === 'string' && fromHeader.trim()) return fromHeader.trim();
  return typeof query === 'string' ? query : '';
}

// The same header the account-level guardian summary route reads (auth/guardian-consent/guardian-consent-summary.service.ts).
export const GUARDIAN_LINK_TOKEN_HEADER = 'x-consent-token';
