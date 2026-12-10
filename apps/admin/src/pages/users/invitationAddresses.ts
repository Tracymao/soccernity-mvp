// Reading email addresses for an invitation: from typed text, a .csv or an .xlsx. Everything happens in the browser, so the
// server only ever receives an array of addresses (sprint-6/user-invitations, Decision Log #865).
import { INVITATION_BATCH_MAX } from "../../api/adminInvitations";

export const FILE_MAX_BYTES = 1024 * 1024;
export const FILE_MAX_ROWS = 5000;
const EMAIL_SHAPE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const EMAIL_MAX = 254;

export const TOO_MANY_MESSAGE = `That's more than ${INVITATION_BATCH_MAX} addresses. Split it into files of up to ${INVITATION_BATCH_MAX}.`;

export type InvalidReason = "Not an email address" | "Too long";

export interface AddressAnalysis {
  /** Normalised (trimmed, lower-cased), de-duplicated, valid-looking. */
  valid: string[];
  invalid: { value: string; reason: InvalidReason }[];
  duplicatesRemoved: number;
  /** Every non-empty entry read, before any removal. */
  total: number;
}

/** One address per line, or separated by commas or semicolons. */
export function splitAddressText(text: string): string[] {
  return text
    .split(/[\n\r,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function analyseAddresses(raw: string[]): AddressAnalysis {
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: AddressAnalysis["invalid"] = [];
  let duplicatesRemoved = 0;
  for (const entry of raw) {
    const value = entry.trim();
    if (!value) continue;
    const email = value.toLowerCase();
    if (email.length > EMAIL_MAX) invalid.push({ value: value.slice(0, 60), reason: "Too long" });
    else if (!EMAIL_SHAPE.test(email)) invalid.push({ value, reason: "Not an email address" });
    else if (seen.has(email)) duplicatesRemoved += 1;
    else {
      seen.add(email);
      valid.push(email);
    }
  }
  return { valid, invalid, duplicatesRemoved, total: valid.length + invalid.length + duplicatesRemoved };
}

const looksLikeAddress = (cell: unknown): boolean => typeof cell === "string" && EMAIL_SHAPE.test(cell.trim());

/**
 * From a table of rows: the column headed "email" (any case) if there is one, else the first column that holds anything that looks
 * like an address (the header, if any, is then just an entry that fails the check). Scans at most FILE_MAX_ROWS rows.
 */
export function addressesFromRows(rows: unknown[][]): { addresses: string[]; truncated: boolean } {
  const truncated = rows.length > FILE_MAX_ROWS;
  const scanned = rows.slice(0, FILE_MAX_ROWS);
  const header = scanned[0] ?? [];
  const headerCol = header.findIndex((c) => typeof c === "string" && c.trim().toLowerCase() === "email");
  let col = headerCol;
  let start = 1;
  if (col < 0) {
    start = 0;
    const width = Math.max(0, ...scanned.map((r) => r.length));
    for (let c = 0; c < width; c += 1) {
      if (scanned.some((r) => looksLikeAddress(r[c]))) {
        col = c;
        break;
      }
    }
  }
  if (col < 0) return { addresses: [], truncated };
  const addresses: string[] = [];
  for (let i = start; i < scanned.length; i += 1) {
    const cell = scanned[i][col];
    if (cell === null || cell === undefined) continue;
    const s = String(cell).trim();
    if (s) addresses.push(s);
  }
  return { addresses, truncated };
}

/** A small CSV reader: commas, double-quoted cells with "" as an escaped quote, CRLF or LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      if (rows.length > FILE_MAX_ROWS + 1) break;
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

export type FileReadResult = { ok: true; addresses: string[]; truncated: boolean } | { ok: false; message: string };

// File.text() is missing in some older browsers and in jsdom; FileReader is everywhere.
function readText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export async function readAddressFile(file: File): Promise<FileReadResult> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsm") || name.endsWith(".xlsb") || name.endsWith(".xls")) {
    return { ok: false, message: "That file type isn't accepted (files with macros and older Excel files are refused). Save it as .xlsx or .csv." };
  }
  if (!name.endsWith(".csv") && !name.endsWith(".xlsx")) return { ok: false, message: "Use a .csv or .xlsx file." };
  if (file.size > FILE_MAX_BYTES) return { ok: false, message: "That file is bigger than 1 MB. Split it into smaller files." };
  try {
    let rows: unknown[][];
    if (name.endsWith(".csv")) {
      rows = parseCsv(await readText(file));
    } else {
      // Loaded on demand: the parser is only needed for a spreadsheet.
      const { readSheet } = await import("read-excel-file/browser");
      rows = (await readSheet(file)) as unknown[][];
    }
    const { addresses, truncated } = addressesFromRows(rows);
    if (addresses.length === 0) return { ok: false, message: "We couldn't find any email addresses in that file. Put them in a column headed \"email\"." };
    return { ok: true, addresses, truncated };
  } catch {
    return { ok: false, message: "We couldn't read that file. Check that it is a .csv or .xlsx file and try again." };
  }
}

/** The failed and skipped rows as a CSV the admin can download. Cells that could start a formula are prefixed with an apostrophe. */
export function rowsToCsv(rows: { email: string; detail: string }[]): string {
  const cell = (v: string) => {
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return ["email,reason", ...rows.map((r) => `${cell(r.email)},${cell(r.detail)}`)].join("\r\n") + "\r\n";
}
