// The pages an emailed link opens. They show nothing from the signed-in session, and they hold the link's one-time
// token only in memory (lib/useLinkToken.ts takes it out of the address), so RootLayout does not rebuild them when
// the session ends elsewhere: rebuilding would lose the token and show a working link as broken. A new page that
// reads a link token belongs here; a page that shows anything about the signed-in person does not.
export const KEEP_ON_SESSION_RESET: ReadonlySet<string> = new Set([
  "/reset-password",
  "/signup",
  "/invitations/opt-out",
  "/guardian-consent/withdraw",
  "/guardian-consent/reinstate",
  "/guardian-consent/confirm",
  "/guardian-consent/feature",
  "/guardian-consent/team",
  "/guardian-consent/tournament",
  "/guardian-consent/tournament/withdraw",
  "/two-factor-recovery/confirm",
  "/two-factor-recovery/cancel",
  "/two-factor-recovery/guardian",
  "/email-change/confirm",
  "/verify-email",
]);

export function keepsScreenOnSessionReset(pathname: string): boolean {
  return KEEP_ON_SESSION_RESET.has(pathname.replace(/\/+$/, "").toLowerCase());
}
