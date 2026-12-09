// "a" or "an" for a short lower-case noun phrase such as a staff role label ("editor", "super admin",
// "tournament coordinator"). Chosen from the first letter's sound, never hard-coded per template.
// Covers the role labels shipped in ADMIN_ROLE_EMAIL_DETAILS; "an" before a vowel letter is the rule used.
export function indefiniteArticle(phrase: string): 'a' | 'an' {
  return /^[aeiou]/i.test(phrase.trim()) ? 'an' : 'a';
}
