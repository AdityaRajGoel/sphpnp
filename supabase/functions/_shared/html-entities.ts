/**
 * HTML entities decoded in ONE pass. Chained replaces that turned "&amp;" into
 * "&" first decoded "&amp;lt;" twice, into "<" instead of the "&lt;" the page
 * actually showed (code scanning js/double-escaping, 3 Oct 2026).
 */
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

const fromCode = (n: number) => (Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "");

export function decodeEntities(value: string): string {
  return value.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (whole, dec?: string, hex?: string, name?: string) => {
    if (dec) return fromCode(Number(dec));
    if (hex) return fromCode(parseInt(hex, 16));
    return NAMED[(name ?? "").toLowerCase()] ?? whole;
  });
}

/**
 * Markup tags removed, text kept: RBI's RSS sends "171&lt;sup&gt;st&lt;/sup&gt;", which
 * decodes to "171<sup>st</sup>" and was shown as typed (21 Dec 2026). Only well-formed
 * tags go, so a title such as "repo < 5%" keeps its "<".
 */
export function stripTags(value: string): string {
  return value.replace(/<\/?[a-z][a-z0-9]*\b[^<>]*>/gi, "");
}
