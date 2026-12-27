// The shortest password a staff account may be given (new, changed or reset). Mirrors the server's ADMIN_PASSWORD_MIN_LENGTH.
// Its own file so it is plain data: it does not move with the network calls in adminAuth.ts.
export const ADMIN_PASSWORD_MIN = 12;
