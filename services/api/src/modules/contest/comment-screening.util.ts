import { normalisedForms } from '../users/username-rules.util';
import { PROFANITY_CONTAINS, PROFANITY_EXACT } from '../users/username-rules.constants';

// CH-H51 (Decision Log: comment screening v1, docs/contest-spec.md sections 9a, 9b, 14 item 9).
// The pure, silent text rule behind `commentCountsForContest`.
//
// THE RULE. A comment passes unless it contains a blocked WHOLE WORD. The word list is the username
// profanity list (PROFANITY_CONTAINS and PROFANITY_EXACT in users/username-rules.constants.ts), and the
// letter normalisation is the username check's own `normalisedForms` (lower case, digit-for-letter swaps
// such as 5hit, with a trailing or leading digit run also trimmed), after two more steps a handle never
// needs: accents are folded away (shít -> shit) and "@" / "$" are read as "a" / "s".
//
// WHOLE WORDS ONLY. The text is split into words on anything that is not a letter or digit, and each word
// is compared as a whole, so an ordinary word that merely CONTAINS a blocked string passes: Scunthorpe
// (cunt), Penistone (penis), Cockney (cock), Dickson (dick), Nazir (nazi), analysis (anal), class (ass).
// A blocked word still matches with a plain inflection ("shits", "fucking", "wanker", "asshole"), listed
// explicitly in INFLECTIONS / EXTRA_FORMS rather than matched by prefix.
//
// RESERVED HANDLE WORDS ARE NOT APPLIED. They guard handles against impersonating staff or the platform,
// and the list holds everyday words ("me", "you", "all", "team", "help", "info"): applying it to comments
// would drop most ordinary ones. Only the profanity half of the username rules is reused.
//
// WHAT HAPPENS TO A COMMENT THAT FAILS. Nothing visible: it is posted as normal, the commenter sees no
// error, message or notice. It simply does not count toward contest engagement tallies and earns no
// baseline leaderboard points (see commentCountsForContest and hasCountingComment).
//
// KNOWN LIMITS (v1, low precision by design): spaced-out or punctuated spellings ("f u c k", "f.u.c.k"),
// repeated letters ("fuuuck"), non-Latin scripts and multi-word phrases are not caught.

const INFLECTIONS = ['s', 'es', 'ed', 'ing', 'er', 'ers', 'head', 'heads', 'hole', 'holes'];
// Only for the long, distinctive terms (PROFANITY_CONTAINS): "bitchy", "shitty", "slutty".
const LONG_TERM_INFLECTIONS = ['y', 'ty', 'ies'];

// Stems that are not words on their own, so each real form is written out. (Bare "nigg" or "fagg" would
// also hit ordinary words such as "niggle", so they are expanded here instead.)
const EXTRA_FORMS: readonly string[] = [
  'nigga', 'niggas', 'nigger', 'niggers', 'niggah',
  'faggot', 'faggots', 'fagot', 'fagots', 'faggy',
  'masturbate', 'masturbates', 'masturbated', 'masturbating', 'masturbation',
  'paedo', 'paedos', 'paedophiles', 'pedophiles', 'rapists', 'terrorists',
];
const STEM_ONLY_TERMS = new Set(['nigg', 'fagg', 'masturbat', 'paedo']);

function buildBlockedWords(): Set<string> {
  const words = new Set<string>(EXTRA_FORMS);
  for (const term of PROFANITY_EXACT) {
    words.add(term);
    for (const s of INFLECTIONS) words.add(term + s);
  }
  for (const term of PROFANITY_CONTAINS) {
    if (STEM_ONLY_TERMS.has(term)) continue;
    words.add(term);
    for (const s of [...INFLECTIONS, ...LONG_TERM_INFLECTIONS]) words.add(term + s);
  }
  return words;
}

const BLOCKED_WORDS = buildBlockedWords();

/** The words of a comment: accents folded, "@" and "$" read as letters, split on non letter/digit. */
export function commentWords(text: string): string[] {
  const folded = text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's');
  return folded.split(/[^a-z0-9]+/).filter(Boolean);
}

/** True if the comment contains a blocked whole word (after the normalisation above). */
export function commentContainsBlockedWord(text: string): boolean {
  for (const word of commentWords(text)) {
    // A digits-only word has no letter to read, and normalisedForms would turn "5" into "s".
    if (!/[a-z]/.test(word)) continue;
    if (normalisedForms(word).some((form) => BLOCKED_WORDS.has(form))) return true;
  }
  return false;
}

/** True if the comment passes the v1 screen (it contains no blocked whole word). */
export function commentPassesScreening(text: string): boolean {
  return !commentContainsBlockedWord(text);
}
