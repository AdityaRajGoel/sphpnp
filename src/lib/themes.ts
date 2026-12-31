import { supabase } from "@/integrations/supabase/client";
import { THEMES, type Placement, type Proof, type Theme, type ThemeStep } from "@/data/themes";
import { EVENT_FIELDS, loadYearlySales, type StoredEvent, type YearlySales } from "@/lib/company-events";
import type { EtfOverview } from "@/lib/etf-page";
import { filedDay } from "@/lib/filing-facts";
import { metricValue, type MetricRow } from "@/lib/screener-metrics";
import { shortRupees } from "@/lib/stock-disclosures";
import { trustFrom, type Trust } from "@/lib/trusts";
import { stocksBySymbol, type ListedStock } from "@/lib/world-stocks";
import { countedOrders } from "../../supabase/functions/_shared/order-rules";
import type { PipelineCompany } from "@/lib/ipo-pipeline";

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

// ---- What each company filed ------------------------------------------------

export type FiledLine = { name: string; pct: number };
export type Filing = { lines: FiledLine[]; period_end: string; url: string | null };
/** The yearly report's product list and the latest quarter's segments. */
export type FiledLines = { report: Filing | null; segment: Filing | null };

type Segment = { name: string; revenue: number | null };
/** Segment sales as shares of all segments that sold something. */
export function asFiled(segments: readonly Segment[], period_end: string, url: string | null): Filing | null {
  const sold = segments.filter((s) => (s.revenue ?? 0) > 0);
  const total = sold.reduce((sum, s) => sum + s.revenue!, 0);
  return total > 0 ? { lines: sold.map((s) => ({ name: s.name, pct: (s.revenue! / total) * 100 })), period_end, url } : null;
}

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** The filed lines a name stands for: the line itself, or a long one that begins with it. */
function linesNamed(name: string, lines: readonly FiledLine[]): FiledLine[] {
  const same = lines.filter((l) => plain(l.name) === plain(name));
  return same.length > 0 ? same : lines.filter((l) => plain(l.name).startsWith(plain(name)));
}

/** How much of the company's sales the named lines made, in %. Null if any of them is not in the filing: part of a sum would read as the whole. */
export function filedShare(proof: Proof, filed: FiledLines | undefined): number | null {
  if (proof.from === "notice") return null;
  const lines = filed?.[proof.from]?.lines ?? [];
  const found = proof.lines.map((name) => linesNamed(name, lines));
  if (found.some((f) => f.length === 0)) return null;
  return [...new Set(found.flat())].reduce((sum, l) => sum + l.pct, 0);
}

const MONTHS_READ = 21;
type FiledRow = { symbol: string; kind: "sustainability" | "segments"; period_end: string; source_url: string | null; products: FiledLine[] | null; segments: Segment[] | null };

export async function loadFiledLines(symbols: readonly string[]): Promise<Map<string, FiledLines>> {
  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - MONTHS_READ);
  const { data, error } = await table("stock_filing_facts").select("symbol,kind,period_end,source_url,products:data->products,segments:data->quarter->segments")
    .in("symbol", [...symbols]).in("kind", ["sustainability", "segments"]).gte("period_end", since.toISOString().slice(0, 10))
    .order("period_end", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  const out = new Map<string, FiledLines>();
  for (const r of (data ?? []) as unknown as FiledRow[]) {
    const known = out.get(r.symbol) ?? { report: null, segment: null };
    const report = r.kind === "sustainability" && r.products ? { lines: r.products.filter((p) => p.pct > 0), period_end: r.period_end, url: r.source_url } : null;
    const segment = r.kind === "segments" && r.segments ? asFiled(r.segments, r.period_end, r.source_url) : null;
    // Newest first, so what is already there wins.
    out.set(r.symbol, { report: known.report ?? report, segment: known.segment ?? segment });
  }
  return out;
}

// ---- The tables -------------------------------------------------------------

export type StepRow = {
  symbol: string; name: string; makes: string; proof: Proof;
  /** Share of sales from the lines that place it here, their names, and the filing they came from. */
  share: number | null; line: string | null; filedOn: string | null; filedUrl: string | null;
  cap: number | null; pe: number | null; growth: number | null; year: number | null;
};

export type SmallFigures = { market_cap_cr: number | null; pe: number | null };
/** Market value and P/E of companies the main stock list does not carry. */
export async function loadSmallFigures(symbols: readonly string[]): Promise<Map<string, SmallFigures>> {
  const { data, error } = await table("stock_lite_metrics").select("symbol,market_cap_cr,pe").in("symbol", [...symbols]).limit(1000);
  if (error) throw new Error(error.message);
  return new Map((data as unknown as ({ symbol: string } & SmallFigures)[]).map((r) => [r.symbol, r]));
}

function rowOf(c: Placement, filed: FiledLines | undefined, metrics: MetricRow | undefined, small: SmallFigures | undefined): StepRow {
  const { proof } = c;
  const filing = proof.from === "notice" ? null : filed?.[proof.from] ?? null;
  const pe = metricValue(metrics, "pe") ?? small?.pe ?? null;
  return {
    symbol: c.symbol, name: c.name, makes: c.makes, proof, share: filedShare(proof, filed),
    line: proof.from === "notice" ? null : proof.lines.join(", "),
    filedOn: proof.from === "notice" ? proof.date : filing?.period_end ?? null, filedUrl: proof.from === "notice" ? proof.url : filing?.url ?? null,
    cap: metricValue(metrics, "market_cap") ?? small?.market_cap_cr ?? null, pe: pe !== null && pe > 0 ? pe : null, growth: metricValue(metrics, "sales_growth_yoy"), year: metricValue(metrics, "return_1y"),
  };
}

/** One step's companies: the most dependent on it first, then those placed by a notice, larger first. */
export function stepRows(
  step: ThemeStep, filed: Map<string, FiledLines> | undefined, universe: Map<string, MetricRow> | undefined, small?: Map<string, SmallFigures>,
): StepRow[] {
  return step.companies.map((c) => rowOf(c, filed?.get(c.symbol), universe?.get(c.symbol), small?.get(c.symbol)))
    .sort((a, b) => (b.share ?? -1) - (a.share ?? -1) || (b.cap ?? 0) - (a.cap ?? 0));
}

export const themeSymbols = (theme: Theme): string[] => theme.steps.flatMap((s) => s.companies.map((c) => c.symbol));

export type Membership = { theme: Theme; step: ThemeStep; placement: Placement };
/** The themes a company is in, each with its step. */
export const themesOf = (symbol: string): Membership[] =>
  THEMES.flatMap((theme) => theme.steps.flatMap((step) => step.companies.filter((c) => c.symbol === symbol).map((placement) => ({ theme, step, placement }))));

// ---- Announcements ----------------------------------------------------------

/** A long description lists everything a company does; only its opening says what this notice is about. */
const OPENING = 200;
export function touchesTheme(theme: Theme, e: Pick<StoredEvent, "title" | "detail" | "party">): boolean {
  const { exact, not } = theme.words;
  const texts = [e.title, e.detail?.slice(0, OPENING) ?? null, e.party].filter((t): t is string => t !== null);
  return texts.some((t) => exact.test(t)) && !texts.some((t) => not?.test(t));
}

const CRORE = 10_000_000;
/** A company set up or bought for less than a crore holds no business yet, and one group can file dozens. */
export const isShell = (e: Pick<StoredEvent, "kind" | "amount">): boolean =>
  (e.kind === "new_company" && (e.amount ?? 0) < CRORE) || (e.kind === "acquisition" && e.amount !== null && e.amount < CRORE);

export type ThemeNews = { orders: StoredEvent[]; other: StoredEvent[]; sales: Map<string, YearlySales> };
const NEWS_ROWS = 1000;

/** What any listed company announced in this field: orders won, counted once each, and everything else. */
export async function loadThemeNews(theme: Theme): Promise<ThemeNews> {
  const any = theme.words.stems.flatMap((w) => ["title", "detail", "party"].map((column) => `${column}.ilike."*${w}*"`)).join(",");
  const { data, error } = await table("company_events").select(EVENT_FIELDS).eq("is_update", false).or(any)
    .order("event_date", { ascending: false }).order("filed_at", { ascending: false }).limit(NEWS_ROWS);
  if (error) throw new Error(error.message);
  const events = ((data ?? []) as unknown as StoredEvent[]).filter((e) => touchesTheme(theme, e));
  const orders = countedOrders(events.filter((e) => e.kind === "order"));
  return { orders, other: events.filter((e) => !e.kind.startsWith("order") && !isShell(e)), sales: await loadYearlySales(orders.map((e) => e.symbol)) };
}

const HALF = 50;
/** The page's opening lines, from the figures on it. */
export function themeFacts(theme: Theme, rows: readonly StepRow[], orders: readonly StoredEvent[], since: string | null): string[] {
  const shares = rows.flatMap((r) => (r.share === null ? [] : [r.share]));
  const most = shares.filter((s) => s > HALF).length;
  const valued = orders.filter((o) => o.amount !== null);
  const worth = valued.reduce((sum, o) => sum + o.amount!, 0);
  const from = since ? `Since ${filedDay(since)}, companies` : "Companies";
  const value = valued.length === 0 ? "" : valued.length === orders.length ? `, worth ${shortRupees(worth)} in all` : `; the ${valued.length} with a value ${valued.length === 1 ? "comes" : "come"} to ${shortRupees(worth)}`;
  return [
    ...(shares.length > 0 ? [`${most} of the ${shares.length} companies with a filed share ${most === 1 ? "makes" : "make"} more than half of ${most === 1 ? "its" : "their"} sales from the products listed here.`] : []),
    ...(orders.length > 0 ? [`${from} have announced ${orders.length} ${orders.length === 1 ? "order" : "orders"} in this field${value}.`] : []),
  ];
}

// ---- The index beside the Nifty 50 ------------------------------------------

const TICK_STEPS = [5, 10, 20, 50, 100];
const MOST_TICKS = 7;
/** Round levels that cover the lines: 70, 80, 90 rather than 66, 77, 88. */
export function levelTicks(values: readonly number[]): number[] {
  const low = Math.min(...values), high = Math.max(...values);
  const step = TICK_STEPS.find((s) => Math.ceil(high / s) - Math.floor(low / s) < MOST_TICKS) ?? TICK_STEPS.at(-1)!;
  const first = Math.floor(low / step), last = Math.ceil(high / step);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}

type Close = { trade_date: string; close: number | null };
export type RebasedDay = { date: string; theme: number; nifty: number };
/** Both series at 100 on the first day they share. */
export function rebased(theme: readonly Close[], nifty: readonly Close[], since: string): RebasedDay[] {
  const other = new Map(nifty.flatMap((d) => (d.close ? [[d.trade_date, d.close] as const] : [])));
  const both = theme.flatMap((d) => (d.close && d.trade_date >= since && other.has(d.trade_date) ? [{ date: d.trade_date, theme: d.close, nifty: other.get(d.trade_date)! }] : []));
  const first = both[0];
  return first ? both.map((d) => ({ date: d.date, theme: (d.theme / first.theme) * 100, nifty: (d.nifty / first.nifty) * 100 })) : [];
}

// ---- The rest of the site ---------------------------------------------------

export type ThemeFund = { slug: string; scheme_name: string; ret_1y: number | null };
export type BondCount = { issuer: string; bonds: number };
export type ThemeAssets = { etfs: EtfOverview[]; funds: ThemeFund[]; trusts: Trust[]; bonds: BondCount[]; ipos: PipelineCompany[]; abroad: ListedStock[] };

async function pick<T>(name: string, columns: string, column: string, keys: readonly string[]): Promise<T[]> {
  if (keys.length === 0) return [];
  const { data, error } = await table(name).select(columns).in(column, [...keys]).limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as T[];
}
/** Rows in the order the theme lists their keys; a key that no longer exists is left out. */
const inOrder = <T,>(keys: readonly string[], rows: readonly T[], keyOf: (row: T) => string): T[] =>
  keys.flatMap((k) => rows.filter((r) => keyOf(r) === k));

export async function loadThemeAssets({ links }: Theme): Promise<ThemeAssets> {
  const [etfs, funds, trusts, bonds, ipos, abroad] = await Promise.all([
    pick<EtfOverview>("etf_overview", "*", "symbol", links.etfs),
    pick<ThemeFund & { plan: string }>("mf_schemes", "slug,scheme_name,ret_1y,plan", "slug", links.funds),
    pick<Record<string, unknown>>("trust_overview", "*", "symbol", links.trusts),
    pick<{ issuer: string }>("nse_bonds", "issuer", "issuer", links.bondIssuers),
    pick<PipelineCompany>("ipo_pipeline", "*", "key", links.ipos),
    stocksBySymbol(links.abroad),
  ]);
  return {
    etfs: inOrder(links.etfs, etfs, (e) => e.symbol),
    funds: inOrder(links.funds, funds.filter((f) => f.plan === "direct"), (f) => f.slug).map((f) => ({ ...f, ret_1y: f.ret_1y === null ? null : Number(f.ret_1y) })),
    trusts: inOrder(links.trusts, trusts.map(trustFrom), (t) => t.symbol),
    bonds: links.bondIssuers.map((issuer) => ({ issuer, bonds: bonds.filter((b) => b.issuer === issuer).length })).filter((b) => b.bonds > 0),
    ipos: inOrder(links.ipos, ipos, (c) => c.key),
    abroad,
  };
}
