/** "1 member", "2 members", "5,230 members". */
export function memberLine(count: number): string {
  return `${count.toLocaleString("en-GB")} ${count === 1 ? "member" : "members"}`;
}
