/**
 * Reading facts out of an exchange filing's XBRL, shared by the segment, governance,
 * related-party and sustainability parsers. Pure: no I/O.
 *
 * A filing repeats its facts (once for the data, once for the printed form), files run to
 * 7 MB, and attribute order varies, so facts are read in one pass and only the wanted
 * names are kept.
 */
import { decodeEntities, stripTags } from "./html-entities.ts";

export type Fact = { name: string; context: string; unit: string | null; value: string };
/** Facts of one table row: context id without its D_/I_ prefix, then fact name to value. */
export type FactGroups = Map<string, Map<string, string>>;

/** A PAN, alone or inside a GST number. Filers type them into any text field; none is ever kept. */
const TAX_NUMBER = /\b(?:\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]|[A-Z]{3}[ABCFGHJKLPT][A-Z]\d{4}[A-Z])\b/gi;

/** Text as filed, to plain text. Filers' text is escaped twice, and "******" marks a withheld value. */
export function decodeFact(raw: string): string {
  const text = stripTags(decodeEntities(decodeEntities(raw))).replace(TAX_NUMBER, "").replace(/\s+/g, " ").trim();
  return /^\*+$/.test(text) ? "" : text;
}

export function readFacts(xml: string, wanted: (name: string) => boolean): Fact[] {
  const facts: Fact[] = [];
  const seen = new Set<string>();
  for (const m of xml.matchAll(/<(?:in-bse-fin|in-capmkt):(\w+)\s([^>]*)>([^<]*)</g)) {
    const [, name, attributes, raw] = m;
    if (!wanted(name)) continue;
    const context = /(?:^|\s)contextRef="([^"]+)"/.exec(attributes)?.[1];
    if (!context) continue;
    const key = `${name}|${context}`;
    if (seen.has(key)) continue;
    seen.add(key);
    facts.push({ name, context, unit: /(?:^|\s)unitRef="([^"]+)"/.exec(attributes)?.[1] ?? null, value: decodeFact(raw) });
  }
  return facts;
}

/** One row's text sits in "D_CompBOD1" and its dates in "CompBOD1": both belong to row CompBOD1. */
export function factGroups(facts: Fact[]): FactGroups {
  const groups: FactGroups = new Map();
  for (const f of facts) {
    const row = f.context.replace(/^[DI]_/, "");
    const group = groups.get(row) ?? new Map<string, string>();
    if (f.value !== "" && !group.has(f.name)) group.set(f.name, f.value);
    groups.set(row, group);
  }
  return groups;
}

/** The groups of one repeated table ("CompBOD1", "CompBOD2", ...) in filing order. */
export function rowsOf(groups: FactGroups, table: string): Map<string, string>[] {
  const pattern = new RegExp(`^${table}(\\d+)$`);
  return [...groups]
    .flatMap(([id, group]) => {
      const m = pattern.exec(id);
      return m ? [{ order: Number(m[1]), group }] : [];
    })
    .sort((a, b) => a.order - b.order)
    .map((r) => r.group);
}

export function toNumber(value: string | null | undefined): number | null {
  if (!value || !/^-?[\d,]*\.?\d+(e-?\d+)?$/i.test(value)) return null;
  const n = Number(value.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** An ISO date, or null for the placeholders filers type into date fields. */
export const toDate = (value: string | null | undefined): string | null =>
  value && /^(19|20)\d{2}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;

/** Cut at a word, with an ellipsis. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max / 2)).trimEnd()}…`;
}

/**
 * Filed percentages are fractions (0.25 is 25%), but some filers type 25. A value above 1
 * can only be the second kind; above 100 it is neither.
 */
export function toPercent(value: number | null): number | null {
  if (value === null || value < 0 || value > 100) return null;
  return round(value <= 1 ? value * 100 : value, 2);
}

export const round = (value: number, digits: number): number => Number(value.toFixed(digits));
