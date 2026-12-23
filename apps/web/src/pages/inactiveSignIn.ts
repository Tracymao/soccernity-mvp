// The password of the sign-in attempt that found a deactivated account, on its
// way from LoginPage to InactiveAccountPage. It is held here, in this module's
// variable only: not in the address, browser history or storage, so a reload
// loses it. InactiveAccountPage takes it into its own state and empties this.

let held: string | null = null;

export function holdSignInPassword(password: string): void {
  held = password;
}

export function readSignInPassword(): string {
  return held ?? "";
}

export function dropSignInPassword(): void {
  held = null;
}

// Router state InactiveAccountPage sends back to LoginPage when it has no
// password to act with, so the sign-in page can say what to do.
export const SIGN_IN_TO_REACTIVATE = { signInToReactivate: true } as const;
