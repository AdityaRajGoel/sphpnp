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

export type AboutBlock = { kind: "heading" | "text"; text: string } | { kind: "list"; text: ""; items: string[] };

/** "General", "Others", "N/A": a source's placeholder, not a sector worth showing. */
export function realSector(raw: string | null | undefined): string | null {
  const s = raw?.trim();
  return s && !/^(?:general|others?|misc(?:ellaneous)?|n\/?a|na|none|-+|–)$/i.test(s) ? s : null;
}

/** A space a source dropped after a full stop or colon ("IPL.Founded", "Experience:25"). Decimals
 *  (2.5), abbreviations (U.S.) and web addresses (ppfas.com) keep theirs. */
const fixSpacing = (t: string) => t
  .replace(/([a-z]{3})\)(?=[a-z]{3})/g, "$1) ")
  .replace(/([a-z])\.(?=\((?:i{1,3}|iv|vi{0,3}|ix|x)\)\s)/g, "$1. ")
  .replace(/([A-Za-z)%])\.(?=[A-Z][a-z]{2})/g, "$1. ")
  .replace(/([A-Za-z)%]):(?=[A-Z0-9₹])/g, "$1: ");

/**
 * A strengths/risks point as a bold lead-in and its text: "Strong Brand and
 * Reputation:With ₹79,393 Crores AUM…" reads as a heading, not glued words.
 * Only a short capitalised phrase before the colon counts as a lead-in.
 */
export function splitLeadIn(item: string): { lead: string | null; text: string } {
  const t = fixSpacing(item.trim());
  const m = /^([A-Z][^:.!?]{2,70}):\s+(\S[\s\S]*)$/.exec(t);
  if (!m || m[1].trim().split(/\s+/).length > 8) return { lead: null, text: t };
  return { lead: m[1].trim(), text: m[2].trim() };
}

/** A roman point marker, (i) to (x): a paragraph break, not a list (sources split them unevenly). */
const ROMAN = /(?:^|\s)\((?:i{1,3}|iv|v|vi{1,3}|ix|x)\)\s+/g;
/** A letter point marker, a) or (a). */
const LETTER = /(?:^|\s)\(?([a-z])\)\s+/g;

/** One paragraph per (i) (ii) point. */
const splitRoman = (text: string): string[] => text.split(ROMAN).map((t) => t.trim()).filter(Boolean);

/** An a) b) c) run inside a paragraph (three or more, in order from a): lead-in, the points, and
 *  whatever follows the first out-of-order marker ("h) … g) Special editions: …"). */
function inlineList(text: string): { lead: string; items: string[]; tail: string } | null {
  const hits = [...text.matchAll(LETTER)];
  const run: RegExpExecArray[] = [];
  for (const h of hits) {
    if (h[1] === String.fromCharCode(97 + run.length)) run.push(h);
    else if (run.length) break;
  }
  if (run.length < 3) return null;
  const after = hits[hits.indexOf(run[run.length - 1]) + 1];
  const end = after?.index ?? text.length;
  const items = run.map((h, i) => text.slice((h.index ?? 0) + h[0].length, i + 1 < run.length ? run[i + 1].index : end).trim()).filter(Boolean);
  const tail = after ? text.slice((after.index ?? 0) + after[0].length).trim() : "";
  return { lead: text.slice(0, run[0].index).trim(), items, tail };
}

/** A dealer heading glued to its paragraph ("Valuation As of …", "Product and Services If you …"):
 *  one to four title words, then a word that starts a sentence. */
const GLUED_HEADING = /^((?:[A-Z][a-z]+)(?:\s+(?:[A-Z][a-z]+|and|&|of)){0,3})\s+((?:As|If|The|In|We|It|This|Our|With|For|On|At|Since|From|After|Over)\s.*)$/;
/** Words that make the lead a company name or a sentence, not a heading. */
const NOT_HEADING = /\b(?:limited|ltd|india|private|is|was|has|are)\b/i;

/** Longest line read as a section heading rather than a sentence. */
const MAX_HEADING = 70;

/**
 * Dealer about texts arrive as flat paragraphs with their section titles mixed in ("1. What It Does").
 * A short line without closing punctuation, followed by more text, becomes a subheading (numbering
 * dropped); one that only says "About <company>" repeats the section's own title and is dropped.
 */
export function aboutBlocks(paragraphs: readonly string[]): AboutBlock[] {
  const lines = realParagraphs(paragraphs).map(fixSpacing);
  const blocks: AboutBlock[] = [];
  const pushText = (text: string) => {
    const glued = GLUED_HEADING.exec(text);
    if (glued && !NOT_HEADING.test(glued[1]) && glued[2].length > 40) {
      blocks.push({ kind: "heading", text: glued[1] });
      text = glued[2];
    }
    for (const part of splitRoman(text)) {
      const list = inlineList(part);
      if (!list) {
        blocks.push({ kind: "text", text: part });
        continue;
      }
      if (list.lead) blocks.push({ kind: "text", text: list.lead });
      blocks.push({ kind: "list", text: "", items: list.items });
      if (list.tail) blocks.push({ kind: "text", text: list.tail });
    }
  };
  lines.forEach((line, i) => {
    const headingLike = line.length <= MAX_HEADING && !/[.!?:;,]$/.test(line) && i < lines.length - 1;
    if (!headingLike) {
      pushText(line);
      return;
    }
    if (/^about\b/i.test(line)) return;
    blocks.push({ kind: "heading", text: line.replace(/^\(?\d{1,2}[.)]\s*/, "") });
  });
  // A heading left with nothing under it (its text was a table or an image) is dropped.
  return blocks.filter((b, i) => b.kind !== "heading" || (i + 1 < blocks.length && blocks[i + 1].kind !== "heading"));
}
