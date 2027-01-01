/**
 * Test helper: program and author names that must never appear in shown text (GL-8). Only their hashes are kept
 * here, so the names themselves stay out of this public repo. To add one, add `nameHash("thename")`.
 */
const BLOCKED = new Set([1286518621, 2546894207, 718639622, 2040460753, 1777609929, 3426293730, 3785188693, 3358491706, 756208663, 1792186964, 616972351, 2688391267]);

/** FNV-1a over the lowercase letters, so "Two Words", "two-words" and "twowords" match. */
export function nameHash(s: string): number {
  let h = 0x811c9dc5;
  for (const c of s.toLowerCase().replace(/[^a-z]/g, "")) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h;
}

/** Runs of one to three words that match a blocked name, a possessive s included. */
export function blockedNames(text: string): string[] {
  const words = text.toLowerCase().replace(/['’]s\b/g, "").split(/[^a-z]+/).filter(Boolean);
  return words.flatMap((_, i) => [1, 2, 3].map((n) => words.slice(i, i + n).join(" "))).filter((w) => BLOCKED.has(nameHash(w)));
}
