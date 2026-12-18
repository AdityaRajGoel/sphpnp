/** Small text cleaners for the unlisted company pages: sources send lowercase lists and stray tokens. */

const MIN_STANDALONE = 12;

const upperFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const titleCase = (s: string) => s.replace(/(^|\s)(\S)/g, (_m, sp: string, ch: string) => sp + ch.toUpperCase());

function list(raw: string, max: number, caseItem: (item: string) => string): string | null {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const part of raw.split(/[,;]/)) {
    const item = part.replace(/\s+/g, " ").trim();
    const key = item.toLowerCase();
    if (!item || seen.has(key)) continue;
    seen.add(key);
    // Text that already has capitals is left alone: only an all-lowercase item is a source's shortcut.
    items.push(item === item.toLowerCase() ? caseItem(item) : item);
    if (items.length === max) break;
  }
  return items.length ? items.join(", ") : null;
}

/** "information technology, taxi service" -> "Information technology, Taxi service", at most `max` items. */
export function formatIndustry(raw: string | null | undefined, max = 3): string | null {
  return raw ? list(raw, max, upperFirst) : null;
}

/** "ritesh agarwal, john doe" -> "Ritesh Agarwal, John Doe". */
export function formatFounders(raw: string | null | undefined, max = 4): string | null {
  return raw ? list(raw, max, titleCase) : null;
}

/** About paragraphs that say something: a bare token such as "$16" is a parsing leftover, never shown. */
export function realParagraphs(paragraphs: readonly string[]): string[] {
  return paragraphs.map((p) => p.trim()).filter((p) => p.length >= MIN_STANDALONE || /\s/.test(p));
}
