// Parsers for the economy feeds sync-economy stores: RBI's press-release and notification
// RSS, SEBI's RSS, NSE's circulars API and RBI's reference-rate archive (the FBIL rates).
// Pure functions over text the host job fetched, so they are tested on saved samples
// (src/test/fixtures/economy).

import { stripTags } from "./html-entities.ts";

export type RegulatoryUpdate = {
  source: "rbi" | "sebi" | "nse";
  url: string;
  title: string;
  category: string;
  published_at: string;
};

export type ReferenceRate = { rate_date: string; currency: "USD" | "EUR" | "GBP" | "JPY"; per_units: number; rate: number };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s: string) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);

const tag = (xml: string, name: string) => {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "i").exec(xml);
  return m ? decode(m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1").trim()) : "";
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number | string) => String(n).padStart(2, "0");

/** "Fri, 11 Dec 2026 19:10:00" (RBI, India time, no zone) or "11 Dec, 2026 +0530" (SEBI, a date only) as an ISO instant. */
export function parseFeedInstant(raw: string): string | null {
  const m = /(\d{1,2})\s+([A-Za-z]{3})[a-z]*,?\s+(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(raw);
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1;
  if (!m || month < 0) return null;
  return `${m[3]}-${pad(month + 1)}-${pad(m[1])}T${pad(m[4] ?? 0)}:${pad(m[5] ?? 0)}:${pad(m[6] ?? 0)}+05:30`;
}

const rbiCategory = (title: string, kind: "press" | "notification") =>
  kind === "notification" ? "Notification"
    : /monetary policy|policy repo|MPC/i.test(title) ? "Monetary policy"
    : /monetary penalty|penalty on|cancel|licen[cs]e/i.test(title) ? "Supervision and penalties"
    : /auction|treasury|securities|T-bill|repo|reverse repo|liquidity/i.test(title) ? "Markets and liquidity"
    : "Press release";

/** RBI's pressreleases_rss.xml (kind "press") or notifications_rss.xml (kind "notification"). Items without a link or a date are dropped. */
export function parseRbiRss(xml: string, kind: "press" | "notification"): RegulatoryUpdate[] {
  const out: RegulatoryUpdate[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const title = stripTags(tag(m[1], "title")).replace(/\s+/g, " ").trim();
    const url = tag(m[1], "link");
    const published_at = parseFeedInstant(tag(m[1], "pubDate"));
    if (title && /^https?:\/\//.test(url) && published_at) out.push({ source: "rbi", url, title, category: rbiCategory(title, kind), published_at });
  }
  return out;
}

/** True for the release of an MPC decision: the one RBI press release that means the policy-rate table is due an update. */
export const isMonetaryPolicyStatement = (u: Pick<RegulatoryUpdate, "title">) => /^monetary policy statement/i.test(u.title);

const SEBI_SECTIONS: [RegExp, string][] = [
  [/\/enforcement\/orders\//, "Orders"],
  [/\/enforcement\/recovery-proceedings\//, "Recovery proceedings"],
  [/\/enforcement\//, "Enforcement"],
  [/\/legal\/circulars\//, "Circulars"],
  [/\/legal\/(regulations|rules|guidelines|master-circulars)\//, "Regulations and guidelines"],
  [/\/media-and-notifications\/press-releases\//, "Press releases"],
  [/\/sebi_data\//, "Reports and data"],
];

/** SEBI's sebirss.xml. The section comes from the URL path: the feed carries no category. */
export function parseSebiRss(xml: string): RegulatoryUpdate[] {
  const out: RegulatoryUpdate[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const title = stripTags(tag(m[1], "title")).replace(/\s+/g, " ").trim();
    const url = tag(m[1], "link");
    const published_at = parseFeedInstant(tag(m[1], "pubDate"));
    if (!title || !/^https?:\/\//.test(url) || !published_at) continue;
    const category = SEBI_SECTIONS.find(([re]) => re.test(url))?.[1] ?? "Other";
    out.push({ source: "sebi", url, title, category, published_at });
  }
  return out;
}

type NseCircular = { cirDate?: string; circCategory?: string; circFilelink?: string; circDisplayNo?: string; sub?: string };

/** NSE's /api/circulars: newest first, each with a yyyymmdd date (no time) and a link to the PDF or zip. */
export function parseNseCirculars(json: unknown): RegulatoryUpdate[] {
  const data = (json as { data?: NseCircular[] } | null)?.data;
  if (!Array.isArray(data)) return [];
  const out: RegulatoryUpdate[] = [];
  for (const c of data) {
    const d = /^(\d{4})(\d{2})(\d{2})$/.exec(c.cirDate ?? "");
    const title = stripTags(c.sub ?? "").replace(/\s+/g, " ").trim();
    if (!d || !title || !c.circFilelink?.startsWith("http")) continue;
    out.push({
      source: "nse", url: c.circFilelink, category: c.circCategory?.trim() || "Circular",
      title: c.circDisplayNo ? `${title} (${c.circDisplayNo})` : title,
      published_at: `${d[1]}-${d[2]}-${d[3]}T00:00:00+05:30`,
    });
  }
  return out;
}

// RBI's archive columns, in page order, each with the number of units its INR figure is quoted per.
const CURRENCY_COLUMN = /^(USD|GBP|EUR|JPY)\s*\(INR\s*\/\s*(\d+)\s*\w+\)/;
const WANTED = new Set(["USD", "GBP", "EUR", "JPY"]);

/** RBI's ReferenceRateArchive result table (rates FBIL fixes, published by RBI): a row per day, a column per currency. */
export function parseReferenceRates(html: string): ReferenceRate[] {
  const rows = [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/gi)].map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => decode(c[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()));
  const header = rows.find((r) => r[0] === "Date");
  if (!header) return [];
  const columns = header.map((h) => CURRENCY_COLUMN.exec(h));
  const out: ReferenceRate[] = [];
  for (const r of rows) {
    const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(r[0] ?? "");
    if (!d) continue;
    columns.forEach((c, i) => {
      const rate = Number(r[i]);
      if (c && WANTED.has(c[1]) && r[i] && Number.isFinite(rate) && rate > 0) {
        out.push({ rate_date: `${d[3]}-${d[2]}-${d[1]}`, currency: c[1] as ReferenceRate["currency"], per_units: Number(c[2]), rate });
      }
    });
  }
  return out;
}

export type TbillPoint = { as_of: string; tenor: string; tenor_days: number; rate: number };
export type MiborPoint = { benchmark: "overnight" | "1m" | "3m"; rate_date: string; rate: number };

/** "7 Days", "14 Days", "3 Months" as a number of days (a month is 30), for ordering a curve. */
const tenorDays = (tenor: string) => {
  const m = /^(\d+)\s*(day|month)/i.exec(tenor);
  return m ? Number(m[1]) * (m[2].toLowerCase() === "day" ? 1 : 30) : null;
};

/** FBIL's /wasdm/tbill/fetch: the latest two publication days, a rate per tenor each. */
export function parseFbilTbill(json: unknown): TbillPoint[] {
  if (!Array.isArray(json)) return [];
  const out: TbillPoint[] = [];
  for (const r of json as { processRunDate?: string; tenorName?: string; rate?: number }[]) {
    const days = tenorDays(r.tenorName ?? "");
    const date = /^\d{4}-\d{2}-\d{2}/.exec(r.processRunDate ?? "")?.[0];
    if (days !== null && date && typeof r.rate === "number" && r.rate > 0) out.push({ as_of: date, tenor: r.tenorName!.trim(), tenor_days: days, rate: r.rate });
  }
  return out;
};

type Trend = { productName?: string; benchMarkTrend?: { publishDate?: string; rate?: number }[] };
const miborBenchmark = (name: string): MiborPoint["benchmark"] | null =>
  /overnight/i.test(name) ? "overnight" : /1 month/i.test(name) ? "1m" : /3 months?/i.test(name) ? "3m" : null;

/** FBIL's MIBOR history: the overnight route answers one product, the term route a benchMarkTrendData list of them. */
export function parseFbilMibor(json: unknown): MiborPoint[] {
  const body = json as (Trend & { benchMarkTrendData?: Trend[] }) | null;
  const products = body?.benchMarkTrendData ?? (body?.benchMarkTrend ? [body] : []);
  const out: MiborPoint[] = [];
  for (const p of products) {
    const benchmark = miborBenchmark(p.productName ?? "");
    if (!benchmark) continue;
    for (const t of p.benchMarkTrend ?? []) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(t.publishDate ?? "") && typeof t.rate === "number" && t.rate > 0) out.push({ benchmark, rate_date: t.publishDate!, rate: t.rate });
    }
  }
  return out;
}
