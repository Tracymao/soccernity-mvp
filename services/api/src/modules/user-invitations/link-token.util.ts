// An invitation link's code reaches a GET route either in the X-Invitation-Token header (what the pages send now) or as
// ?token=. Both are read; the header wins when both are present.
// TODO(2027-02-15): ?token= is read only for pages loaded before the pages moved to the header.
export function invitationLinkToken(header: string | string[] | undefined, query: unknown): string {
  const fromHeader = Array.isArray(header) ? header[0] : header;
  if (typeof fromHeader === 'string' && fromHeader.trim()) return fromHeader.trim();
  return typeof query === 'string' ? query : '';
}

export const INVITATION_LINK_TOKEN_HEADER = 'x-invitation-token';
