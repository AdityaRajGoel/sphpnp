/**
 * Company details from an unlisted dealer's company page (a Next.js app): price history,
 * description, ISIN, share count, annual financials and shareholding. The page ships its
 * data as React Server Component "flight" chunks, so the parser decodes those and reads
 * the JSON values by key rather than scraping rendered markup.
 *
 * Pure (no Deno or DOM APIs) so the site's tests exercise exactly what the sync runs.
 */

import { namesPrivateSource } from "./private-sources.ts";
import { capAtSentence, dropPromoSentences } from "./unlisted-text-clean.ts";

export interface AnnualFinancials {
  year: number;
  /** ₹ crore. */
  revenue: number | null;
  ebitda: number | null;
  pat: number | null;
  /** ₹ per share. */
  eps: number | null;
  /** Share capital plus reserves, ₹ crore. */
  net_worth: number | null;
  borrowings: number | null;
  /** Percent. */
  roe: number | null;
  roce: number | null;
}

export interface CompanyDetails {
  about: string[];
  isin: string | null;
  shares_outstanding: number | null;
  /** [ISO date, price per share], oldest first. */
  price_series: Array<[string, number]>;
  financials: AnnualFinancials[];
  shareholding: { year: number; holders: Array<{ name: string; pct: number }> } | null;
}

/** Most annual rows kept: five years reads as a trend without burying the page. */
const MAX_YEARS = 5;
/** Longest about text kept, in characters per paragraph and paragraphs. */
const MAX_PARAGRAPH = 1200;
const MAX_PARAGRAPHS = 6;
/** Dealers state figures in lakh ("lk") or crore ("cr"); everything is stored in crore. */
const TO_CRORE: Record<string, number> = { lk: 0.01, cr: 1 };

/** Every `self.__next_f.push([1,"..."])` chunk, unescaped and joined in order. */
export function decodeFlight(html: string): string {
  const out: string[] = [];
  const re = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    try {
      out.push(JSON.parse(m[1]) as string);
    } catch {
      /* a malformed chunk is skipped; the rest still parse */
    }
  }
  return out.join("");
}

/** The JSON value that follows `"key":` (an array or object), parsed; null when absent or malformed. */
export function valueAfter(text: string, key: string, from = 0): unknown {
  const marker = `"${key}":`;
  const at = text.indexOf(marker, from);
  if (at < 0) return null;
  const start = at + marker.length;
  const open = text[start];
  const close = open === "[" ? "]" : open === "{" ? "}" : null;
  if (!close) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) {
      try {
        return JSON.parse(text.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const round2 = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);

function priceSeries(text: string): Array<[string, number]> {
  const raw = valueAfter(text, "series");
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is [string, number] => Array.isArray(p) && /^\d{4}-\d{2}-\d{2}$/.test(String(p[0])) && num(p[1]) !== null && p[1] > 0)
    .map(([d, v]) => [d, v] as [string, number])
    .sort((a, b) => a[0].localeCompare(b[0]));
}

function isin(text: string): string | null {
  const m = text.match(/"children":"ISIN"\}\],\["\$","\$L[0-9a-f]+",null,\{"value":"(IN[A-Z0-9]{10})"/);
  return m ? m[1] : null;
}

function sharesOutstanding(text: string): number | null {
  const breakdown = valueAfter(text, "breakdown") as { effective?: unknown } | undefined;
  const n = Number(breakdown?.effective);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Text the site never shows, besides the price services' names: any word on stock availability. */
const OFF_LIMITS = /in stock|out of stock|availab/i;

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

/**
 * A Next.js text row, "<id>:T<hex byte length>,<text>": long HTML is shipped on its own row and the
 * prop that uses it holds "$<id>". The length counts UTF-8 bytes, so the text is cut by bytes.
 * 19 of 28 company pages sent their about text this way, and "$16" was shown as the text (Dec 2026).
 */
export function flightTextRow(text: string, id: string): string | null {
  const m = new RegExp(`(?:^|[\\n\\]}])${id}:T([0-9a-f]+),`, "i").exec(text);
  if (!m) return null;
  const length = parseInt(m[1], 16);
  const start = m.index + m[0].length;
  const encoder = new TextEncoder();
  let bytes = 0;
  let end = start;
  while (end < text.length && bytes < length) {
    const cp = text.codePointAt(end)!;
    const ch = String.fromCodePoint(cp);
    bytes += encoder.encode(ch).length;
    end += ch.length;
  }
  return bytes === length ? text.slice(start, end) : null;
}

/** The about HTML as plain paragraphs: no markup reaches the site, so nothing can inject into it. */
function about(text: string): string[] {
  // The description is the first "html" prop after the "About the company" heading.
  const from = text.indexOf("About the company");
  if (from < 0) return [];
  const m = text.slice(from).match(/"html":("(?:[^"\\]|\\.)*")/);
  let decoded = "";
  try {
    decoded = m ? (JSON.parse(m[1]) as string) : "";
  } catch {
    decoded = "";
  }
  const ref = /^\$([0-9a-f]+)$/i.exec(decoded.trim());
  if (ref) decoded = flightTextRow(text, ref[1]) ?? "";
  return decoded
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .split(/<\/p>|<br\s*\/?>|<\/li>|<\/h\d>/i)
    .map((p) => p.replace(/<[^>]+>/g, "").replace(/&[a-z#0-9]+;/gi, (e) => ENTITIES[e] ?? " ").replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 1 && !OFF_LIMITS.test(p) && !namesPrivateSource(p))
    .map(dropPromoSentences)
    .filter((p) => p.length > 1)
    .slice(0, MAX_PARAGRAPHS)
    .map((p) => capAtSentence(p, MAX_PARAGRAPH));
}

function financials(text: string): AnnualFinancials[] {
  const rows = valueAfter(text, "rows");
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null && num((r as Record<string, unknown>).financial_year) !== null)
    .map((r) => {
      const scale = TO_CRORE[String(r.value_in_rupees ?? "lk")] ?? TO_CRORE.lk;
      const cr = (k: string) => round2(num(r[k]) === null ? null : (num(r[k]) as number) * scale);
      const capital = num(r.share_capital);
      const reserves = num(r.reserves);
      return {
        year: r.financial_year as number,
        revenue: cr("revenue"),
        ebitda: cr("ebitda"),
        pat: cr("pat"),
        eps: num(r.eps),
        net_worth: capital === null || reserves === null ? null : round2((capital + reserves) * scale),
        borrowings: cr("borrowings"),
        roe: num(r.return_on_equity),
        roce: num(r.return_on_capital_employed),
      };
    })
    .sort((a, b) => b.year - a.year)
    .slice(0, MAX_YEARS);
}

function shareholding(text: string): CompanyDetails["shareholding"] {
  // "equity" appears elsewhere too; the shareholding is the object keyed by year.
  const at = text.search(/"equity":\{"\d{4}":\[/);
  const equity = at < 0 ? null : valueAfter(text, "equity", at);
  if (!equity || typeof equity !== "object" || Array.isArray(equity)) return null;
  const years = Object.keys(equity).filter((y) => /^\d{4}$/.test(y)).sort();
  const latest = years[years.length - 1];
  if (!latest) return null;
  const rows = (equity as Record<string, unknown>)[latest];
  if (!Array.isArray(rows)) return null;
  const holders = rows
    .map((h) => ({ name: String((h as Record<string, unknown>).category ?? "").trim(), pct: num((h as Record<string, unknown>).holding_per) }))
    .filter((h): h is { name: string; pct: number } => h.name !== "" && h.pct !== null);
  return holders.length ? { year: Number(latest), holders } : null;
}

export function parseCompanyPage(html: string): CompanyDetails {
  const text = decodeFlight(html);
  return {
    about: about(text),
    isin: isin(text),
    shares_outstanding: sharesOutstanding(text),
    price_series: priceSeries(text),
    financials: financials(text),
    shareholding: shareholding(text),
  };
}
