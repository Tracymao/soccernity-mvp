// W1-C: a name that came from a sign-up form (the child's display name, the guardian's name) is untrusted text. Before
// it goes into a guardian email (subject, plain-text body or HTML body) it is cleaned here:
//   - line breaks (CR, LF, NEL, the Unicode line and paragraph separators) and tabs become a single space, so a name
//     can never end a Subject header line and start another (header injection), or fake a new paragraph in the body;
//   - every other control character is removed (C0, DEL, C1), as are the invisible direction controls (left-to-right
//     and right-to-left marks, embeddings, overrides and isolates) that can make a name read as something else;
//   - runs of spaces collapse to one and the ends are trimmed;
//   - the result is at most MAX_EMAIL_NAME_LENGTH characters (counted as whole characters, so an emoji is never cut in
//     half). It is cut, not abbreviated: there is no ellipsis.
// What is left is plain text. The HTML part still passes it through escapeHtml (renderHtmlBody), which is where
// angle brackets and quotes are neutralised; the plain-text part needs no further escaping.
//
// Written with code points, not a regular expression, so the invisible characters it removes are listed by number and
// cannot be lost or mangled by an editor.
export const MAX_EMAIL_NAME_LENGTH = 60;

// Said when nothing usable is left (a name that was only control characters).
const EMPTY_NAME_FALLBACK = 'the account holder';

const SPACE = 0x20;

// CR, LF, tab, NEL, line separator, paragraph separator.
function isLineBreakOrTab(cp: number): boolean {
  return cp === 0x0a || cp === 0x0d || cp === 0x09 || cp === 0x85 || cp === 0x2028 || cp === 0x2029;
}

// C0 controls, DEL and C1 controls; LRM and RLM; LRE, RLE, PDF, LRO, RLO; LRI, RLI, FSI, PDI.
function isRemovedCharacter(cp: number): boolean {
  return (
    cp <= 0x1f ||
    (cp >= 0x7f && cp <= 0x9f) ||
    cp === 0x200e ||
    cp === 0x200f ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2066 && cp <= 0x2069)
  );
}

export function sanitizeEmailName(value: string | null | undefined, fallback: string = EMPTY_NAME_FALLBACK): string {
  const kept: string[] = [];
  for (const character of String(value ?? '')) {
    const cp = character.codePointAt(0) ?? SPACE;
    if (isLineBreakOrTab(cp)) {
      kept.push(' ');
    } else if (!isRemovedCharacter(cp)) {
      kept.push(character);
    }
  }
  const cleaned = kept.join('').replace(/ {2,}/g, ' ').trim();
  const capped = Array.from(cleaned).slice(0, MAX_EMAIL_NAME_LENGTH).join('').trim();
  return capped || fallback;
}
