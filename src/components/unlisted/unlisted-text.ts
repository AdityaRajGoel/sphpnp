import { dropPromoSentences } from "../../../supabase/functions/_shared/unlisted-text-clean";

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
/** Text already stored cut mid-word ("enable Pharm…"): end it at its last full sentence. */
function endAtSentence(p: string): string {
  if (!/\w…$/.test(p)) return p;
  const end = Math.max(p.lastIndexOf(". "), p.lastIndexOf("! "), p.lastIndexOf("? "));
  return end > 0 ? p.slice(0, end + 1) : p;
}

/** A dealer page's own heading at the start of a paragraph: "Pharmeasy Share Price Full Details About the Company". */
const PAGE_HEADING = /^(?:[^.]{0,60}?\bshare price(?: full details)?\s+)?about the company\s*[:\-–]?\s*/i;

/** Where page data (Next.js flight rows) starts inside a scraped paragraph. */
const PAGE_DATA = /\s*(?:\.{3}|…)?\s*Read more\s*[0-9a-z]*:\[.*$|\[\s*"\$"\s*,.*$|\$L[0-9a-f]+.*$/is;

export function realParagraphs(paragraphs: readonly string[]): string[] {
  return paragraphs
    .map((p) => p.replace(PAGE_DATA, "").replace(/\s*(?:\.{3}|…)\s*Read more\s*$/i, "").replace(PAGE_HEADING, "").trim())
    .map(dropPromoSentences)
    .map(endAtSentence)
    .filter((p) => p.length >= MIN_STANDALONE || /\s/.test(p));
}

export type AboutBlock = { kind: "heading" | "text"; text: string };

/** Longest line read as a section heading rather than a sentence. */
const MAX_HEADING = 70;

/**
 * Dealer about texts arrive as flat paragraphs with their section titles mixed in ("1. What It Does").
 * A short line without closing punctuation, followed by more text, becomes a subheading (numbering
 * dropped); one that only says "About <company>" repeats the section's own title and is dropped.
 */
export function aboutBlocks(paragraphs: readonly string[]): AboutBlock[] {
  const lines = realParagraphs(paragraphs);
  const blocks: AboutBlock[] = [];
  lines.forEach((line, i) => {
    const headingLike = line.length <= MAX_HEADING && !/[.!?:;,]$/.test(line) && i < lines.length - 1;
    if (!headingLike) {
      blocks.push({ kind: "text", text: line });
      return;
    }
    if (/^about\b/i.test(line)) return;
    blocks.push({ kind: "heading", text: line.replace(/^\(?\d{1,2}[.)]\s*/, "") });
  });
  return blocks;
}
