// Pure slicing of docs/legal-copy-draft-tos-privacy-policy.md into what the
// public /terms and /privacy pages show. Used at build time by the Vite
// plugin (vite-plugins/legalCopy.ts) so only these four values ship in the
// bundle, never the whole draft (changelog, Part C counsel notes, dispositions).
// Kept free of Node imports so it can be unit-tested in the normal src tree.

export interface LegalCopy {
  IS_NOT_APPROVED: boolean;
  SOURCE_VERSION: string;
  TERMS_MARKDOWN: string;
  PRIVACY_MARKDOWN: string;
}

// The draft carries notes for the people editing it, such as "[v0.18 CHANGED — #479]". The source file
// keeps them; they are taken out here so the public pages do not show them (Decision Log #1054). Only the
// notes go: [PROPOSAL] and [OPEN] markers are still being decided and stay, including an [OPEN] written
// inside a note.
//
// Anything else meant for the team (decision references, notes to the founder or counsel, build status) is
// wrapped in the source file in <!--internal--> ... <!--/internal--> and taken out the same way
// (Decision Log #1056). The text between the markers stays in the source file for counsel.
export function stripInternalNotes(markdown: string): string {
  const REMOVED = "\u0000";
  return (
    markdown
      .replace(/<!--internal-->[\s\S]*?<!--\/internal-->/g, REMOVED)
      // "[v0.18 CHANGED — ...; OPEN: ...]" keeps its open point as "[OPEN: ...]".
      .replace(/\[v0\.[^\]]*?;\s*(OPEN:[^\]]*)\]/g, "[$1]")
      // "****[note]** **[OPEN: ...]****": drop the outer pair that wraps the note and the marker together.
      .replace(/\*\*(\*\*\[v0\.[^\]]*\]\*\*)\s*(\*\*\[(?:OPEN|PROPOSAL)[^\]]*\]\*\*)\*\*/g, "$1 $2")
      // The note with its own bold markers ("**", "****" or none), so no stray "**" is left behind.
      .replace(/(\*\*\*\*|\*\*)?\[v0\.[^\]]*\]\1/g, REMOVED)
      .split("\n")
      .flatMap((line) => {
        if (!line.includes(REMOVED)) return [line];
        const cleaned = line
          // A removal just inside an opening bracket leaves no space behind it.
          .replace(new RegExp(`([(\\[])${REMOVED}[ \\t]*`, "g"), "$1")
          .replace(new RegExp(`(\\S)(?:[ \\t]*${REMOVED})+`, "g"), "$1")
          .replace(new RegExp(`${REMOVED}[ \\t]*`, "g"), "");
        // A line that held only notes is dropped: a blank line would split its paragraph.
        return cleaned.trim() ? [cleaned] : [];
      })
      .join("\n")
  );
}

export function sliceLegalCopy(rawSource: string): LegalCopy {
  // Normalise CRLF (the file is checked out with Windows line endings on some machines).
  const source = rawSource.replace(/\r\n?/g, "\n");

  function between(startMarker: string, endMarker: string): string {
    const start = source.indexOf(startMarker);
    if (start === -1) return "";
    const end = source.indexOf(endMarker, start);
    return (end === -1 ? source.slice(start) : source.slice(start, end))
      .replace(/\n---\s*$/, "")
      .trim();
  }

  return {
    // The source file marks itself "NOT APPROVED" until counsel signs off. The
    // banner is shown for as long as that text is present anywhere in the source.
    IS_NOT_APPROVED: /NOT APPROVED/.test(source),
    // "PART A" holds "# Soccernity Terms of Service"; "PART B" holds
    // "# Soccernity Privacy Policy"; "PART C" (open items for counsel) is not
    // part of either public page.
    TERMS_MARKDOWN: stripInternalNotes(between("# Soccernity Terms of Service", "## PART B")),
    PRIVACY_MARKDOWN: stripInternalNotes(between("# Soccernity Privacy Policy", "## PART C")),
    // The version number only. The rest of that line in the source header is the version history.
    SOURCE_VERSION: /\*\*Version:\*\*\s*v?(\d+(?:\.\d+)*)/.exec(source)?.[1] ?? "",
  };
}
