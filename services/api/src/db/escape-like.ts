/**
 * Escape LIKE wildcards. Prisma passes the value of `contains` / `startsWith` to Postgres as-is and wraps it in its
 * own '%', so a typed '%' or '_' would otherwise act as a wildcard (verified against the real engine: the generated
 * parameter for startsWith 'a_b%' is 'a_b%%'). Postgres's default LIKE escape character is the backslash, so the
 * backslash is escaped too.
 *
 * Use it on any user-typed text that goes into a Prisma `contains`, `startsWith` or `endsWith`.
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => '\\' + ch);
}
