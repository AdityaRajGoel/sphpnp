/**
 * Where a US company's sales come from: by product, by business segment and by region, read from
 * the tagged data the SEC publishes beside each yearly report. Pure; sync-sec does the network.
 *
 * A report tags the same sales many ways, subtotals included. A split is kept only when its parts
 * make the reported total and every part left out is itself a subtotal of the parts shown. Parts
 * that together come within 2% of the total are kept too, with the difference on a line of its own.
 */
import { YEARLY, type SecFiling } from "./sec-filings.ts";

export type SalesPart = { name: string; value: number; before: number | null };
type SplitKind = "product" | "segment" | "region";
export type SalesSplit = { end: string; currency: string; total: number; before: number | null } & Partial<Record<SplitKind, SalesPart[]>>;

/** Head office, currency hedges and the like: what the company gives to no part. */
export const REMAINDER = "Not split by the company";
const MOST_REMAINDER = 0.02;

/** The names under US rules, then under international rules, which foreign companies may use. */
const AXES: Record<SplitKind, string[]> = {
  product: ["srt:ProductOrServiceAxis", "ifrs-full:ProductsAndServicesAxis"],
  segment: ["us-gaap:StatementBusinessSegmentsAxis", "ifrs-full:SegmentsAxis"],
  region: ["srt:StatementGeographicalAxis", "ifrs-full:GeographicalAreasAxis"],
};
/** "All reportable segments together": a total, not a part. */
const AGGREGATE = /Aggregat|ReportableSegmentsMember$|^us-gaap:OperatingSegmentsMember$/;
/** Says only that a figure is the segments' own, before what they sell each other is taken out. */
const CONSOLIDATION = ["srt:ConsolidationItemsAxis", "ifrs-full:SegmentConsolidationItemsAxis"], OPERATING = ["us-gaap:OperatingSegmentsMember", "ifrs-full:OperatingSegmentsMember"];
const SALES_TAGS = ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "RevenueFromContractWithCustomerIncludingAssessedTax", "RevenuesNetOfInterestExpense", "SalesRevenueNet", "Revenue", "RevenueFromContractsWithCustomers"];
const YEAR_DAYS = [350, 380] as const;
const DAY_MS = 86_400_000;
const YEAR_GAP_MS = 8 * DAY_MS;
/** Each extra part doubles the combinations; more than this is a list nobody reads anyway. */
const MOST_PARTS = 16;

type Context = { start: string; end: string; dims: [axis: string, member: string][] };
type Fact = Context & { tag: string; value: number; unit: string; /** Half of the last figure given: 500,000 for a report in millions. */ slack: number };
type Part = { member: string; value: number; slack: number };

/** The tagged data and the names it uses, beside a report's own page. */
export function reportFiles(url: string): { data: string; names: string } | null {
  const match = /^(https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d+\/)([^/]+)\.htm$/.exec(url);
  return match ? { data: `${match[1]}${match[2]}_htm.xml`, names: `${match[1]}MetaLinks.json` } : null;
}

type Names = { status: number; body: unknown };
/** What a names file that could not be read counts as. A broken one will not mend itself, so it is as good as none (404). */
export const unreadNames = (err: unknown): Names => ({ status: err instanceof SyntaxError ? 404 : 0, body: null });

type Held = { symbol: string; cik: number; filings: SecFiling[] | null; sales_from: string | null };
/** The companies whose newest yearly report has not been read yet. Filings are held newest first. */
export const salesDue = (rows: readonly Held[]): { symbol: string; cik: number; report: string }[] =>
  rows.flatMap(({ symbol, cik, filings, sales_from }) => {
    const report = filings?.find((f) => YEARLY.test(f.form))?.url;
    return report && report !== sales_from ? [{ symbol, cik, report }] : [];
  });

function yearContexts(xml: string): Map<string, Context> {
  const contexts = new Map<string, Context>();
  for (const [, id, body] of xml.matchAll(/<(?:xbrli:)?context\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:xbrli:)?context>/g)) {
    const start = /<(?:xbrli:)?startDate>\s*(\d{4}-\d{2}-\d{2})/.exec(body)?.[1], end = /<(?:xbrli:)?endDate>\s*(\d{4}-\d{2}-\d{2})/.exec(body)?.[1];
    if (!start || !end || body.includes("typedMember")) continue;
    const days = (Date.parse(end) - Date.parse(start)) / DAY_MS;
    if (days < YEAR_DAYS[0] || days > YEAR_DAYS[1]) continue;
    const dims = [...body.matchAll(/<(?:xbrldi:)?explicitMember\b[^>]*\bdimension="([^"]+)"[^>]*>\s*([^<\s]+)/g)].map((m): [string, string] => [m[1], m[2]]);
    contexts.set(id, { start, end, dims });
  }
  return contexts;
}

function salesFacts(xml: string): Fact[] {
  const contexts = yearContexts(xml);
  const units = new Map([...xml.matchAll(/<(?:xbrli:)?unit\b[^>]*\bid="([^"]+)"[^>]*>\s*<(?:xbrli:)?measure>\s*iso4217:([A-Z]{3})\s*</g)].map((m) => [m[1], m[2]]));
  const figures = new RegExp(`<(?:us-gaap|ifrs-full):(${SALES_TAGS.join("|")})\\b([^>]*)>\\s*(-?[\\d.]+)\\s*</`, "g");
  return [...xml.matchAll(figures)].flatMap(([, tag, attributes, text]): Fact[] => {
    const attribute = (name: string): string => new RegExp(`\\b${name}="([^"]+)"`).exec(attributes)?.[1] ?? "";
    const context = contexts.get(attribute("contextRef")), unit = units.get(attribute("unitRef")), value = Number(text);
    if (!context || !unit || !Number.isFinite(value)) return [];
    const decimals = Number(attribute("decimals"));
    return [{ ...context, tag, value, unit, slack: Number.isFinite(decimals) ? 0.5 * 10 ** -decimals : 0 }];
  });
}

const sum = (parts: readonly Part[]): number => parts.reduce((t, p) => t + p.value, 0);
/** Equal, but for the rounding of each figure in the sum. */
const makes = (parts: readonly Part[], whole: { value: number; slack: number }): boolean => Math.abs(sum(parts) - whole.value) <= whole.slack + parts.reduce((t, p) => t + p.slack, 0);

/** Every combination of two parts or more that makes the whole. */
function combinations(parts: readonly Part[], whole: { value: number; slack: number }): Part[][] {
  const found: Part[][] = [];
  for (let mask = 1; mask < 1 << parts.length; mask++) {
    const chosen = parts.filter((_, i) => (mask >> i) & 1);
    if (chosen.length > 1 && makes(chosen, whole)) found.push(chosen);
  }
  return found;
}

/** Everything the company tagged, when it comes near the total and no part repeats another: head office or currency hedges make up the rest. */
function nearly(parts: readonly Part[], total: { value: number; slack: number }): Part[] | null {
  const rest = { member: REMAINDER, value: total.value - sum(parts), slack: 0 };
  if (Math.abs(rest.value) > total.value * MOST_REMAINDER) return null;
  const repeats = parts.some((p) => makes([rest], { value: -p.value, slack: p.slack + total.slack }) || combinations(parts.filter((o) => o !== p), p).length > 0);
  return repeats ? null : [...parts, rest];
}

/** The finest set of parts that makes the total. Null when none does, when two do equally well, or when a part left out is not a subtotal. */
function finest(parts: readonly Part[], total: { value: number; slack: number }): Part[] | null {
  if (parts.length < 2) return null;
  if (makes(parts, total)) return [...parts];
  if (parts.length > MOST_PARTS) return null;
  const sets = combinations(parts, total);
  const most = Math.max(0, ...sets.map((s) => s.length));
  const best = sets.filter((s) => s.length === most);
  if (best.length > 1) return null;
  if (best.length === 0) return nearly(parts, total);
  const [shown] = best;
  return parts.every((p) => shown.includes(p) || combinations(shown, p).length > 0) ? shown : null;
}

/** One tag's figures along one axis in one year, by member. The segments' own figure gives way to one that says nothing about consolidation. */
function partsOf(facts: readonly Fact[], tag: string, axes: readonly string[], end: string): Part[] {
  const parts = new Map<string, Part & { plain: boolean }>();
  for (const f of facts) {
    if (f.tag !== tag || f.end !== end || f.value === 0) continue;
    const consolidation = f.dims.find(([a]) => CONSOLIDATION.includes(a))?.[1];
    const own = f.dims.filter(([a]) => !CONSOLIDATION.includes(a));
    if (own.length !== 1 || !axes.includes(own[0][0]) || (consolidation && !OPERATING.includes(consolidation))) continue;
    const [[, member]] = own;
    if (!parts.get(member)?.plain) parts.set(member, { member, value: f.value, slack: f.slack, plain: !consolidation });
  }
  return [...parts.values()];
}

const COUNTRIES = /* @__PURE__ */ new Intl.DisplayNames(["en"], { type: "region" });
const ENTITIES: Record<string, string> = { amp: "&", quot: "\"", apos: "'", lt: "<", gt: ">" };
type Labels = { instance?: Record<string, { tag?: Record<string, { lang?: Record<string, { role?: Record<string, unknown> }> }> }> };

/** The company's own name for a part, without the tagging words around it. */
export function memberName(member: string, labels: unknown): string | null {
  if (member === REMAINDER) return REMAINDER;
  if (AGGREGATE.test(member)) return null;
  const [prefix, local] = member.split(":");
  if (prefix === "country" && /^[A-Z]{2}$/.test(local)) return COUNTRIES.of(local) ?? null;
  const [report] = Object.values((labels as Labels | null)?.instance ?? {});
  const role = report?.tag?.[`${prefix}_${local}`]?.lang?.["en-us"]?.role;
  const label = [role?.terseLabel, role?.label].find((l): l is string => typeof l === "string" && l.trim() !== "");
  const tidy = label?.replace(/&(amp|quot|apos|lt|gt);/g, (_, e: string) => ENTITIES[e]).replace(/\s*[[(](?:Member|Segments?|Domain)[\])]/gi, "").replace(/\s+/g, " ").trim().replace(/(\S)\s+segment$/i, "$1").replace(/:$/, "")
    // Names made from a tag come in capitals throughout: "Country Of China".
    .replace(/^country of\s+/i, "").replace(/(?<=\S )(?:Of|And|The)(?= )/g, (w) => w.toLowerCase());
  return tidy || null;
}

/** One way of splitting the year's sales, with the year before beside it when that adds up as well. */
function splitBy(kind: SplitKind, facts: readonly Fact[], total: Fact, before: Fact | undefined, labels: unknown): SalesPart[] | null {
  for (const tag of SALES_TAGS) {
    const parts = finest(partsOf(facts, tag, AXES[kind], total.end), total);
    const named = parts?.flatMap((p) => { const name = memberName(p.member, labels); return name ? [{ ...p, name }] : []; }) ?? [];
    if (!parts || named.length < parts.length || new Set(named.map((p) => p.name)).size < named.length) continue;
    const old = before ? finest(partsOf(facts, tag, AXES[kind], before.end).filter((p) => named.some((n) => n.member === p.member)), before) : null;
    const rows = named.map((p): SalesPart => ({ name: p.name, value: p.value, before: old?.find((o) => o.member === p.member)?.value ?? null }));
    // Largest first, with what belongs to no part last.
    return rows.sort((a, b) => Number(a.name === REMAINDER) - Number(b.name === REMAINDER) || b.value - a.value);
  }
  return null;
}

const same = (a: readonly SalesPart[] | null, b: readonly SalesPart[] | null): boolean => !!a && !!b && a.length === b.length && a.every((p, i) => p.value === b[i].value);

export function salesSplit(xml: string, labels: unknown): SalesSplit | null {
  const facts = salesFacts(xml);
  const totals = facts.filter((f) => f.dims.length === 0 && f.value > 0);
  const end = totals.map((f) => f.end).sort().at(-1);
  // Largest first: some companies also tag a smaller "from contracts with customers" as their sales.
  for (const total of totals.filter((f) => f.end === end).sort((a, b) => b.value - a.value)) {
    // The year before ends the day before this one starts, give or take a week for 52-week years.
    const before = totals.find((f) => f.tag === total.tag && Math.abs(Date.parse(total.start) - Date.parse(f.end)) <= YEAR_GAP_MS);
    const [product, segment, region] = (["product", "segment", "region"] as const).map((kind) => splitBy(kind, facts, total, before, labels));
    if (!product && !segment && !region) continue;
    return {
      end: total.end, currency: total.unit, total: total.value, before: before?.value ?? null,
      ...(product && !same(product, segment) && { product }), ...(segment && !same(segment, region) && { segment }), ...(region && { region }),
    };
  }
  return null;
}
