import { THEMES } from "@/data/themes";
import { supabase } from "@/integrations/supabase/client";
import { EVENT_FIELDS, loadYearlySales, type StoredEvent, type YearlySales } from "@/lib/company-events";
import { shortRupees } from "@/lib/stock-disclosures";
import type { CalendarEvent, FpiSector } from "@/lib/market-data";
import { newestSession } from "@/lib/price-session";
import { addDays, dedupeEvents, type CalendarItem } from "@/lib/results-calendar";
import { sectorTiles, type SectorTile } from "@/lib/sector-heatmap";
import { METRIC_BY_ID, type MetricRow } from "@/lib/screener-metrics";
import { median } from "@/lib/stock-peers";
import { themeSymbols } from "@/lib/themes";
import { countedOrders, REPEAT_DAYS } from "../../supabase/functions/_shared/order-rules";
import { allPages } from "../../supabase/functions/_shared/paging";

/**
 * What a sector page (/sectors/:slug) says beyond its list of stocks: the sector added up,
 * NSDL's foreign flows for the same companies, and what its companies filed or have coming.
 * Figures only; nothing here says why a price moved.
 */

export const WINDOW_DAYS = 30;
export const MOVERS_SHOWN = 5;
export const ANNOUNCEMENTS_SHOWN = 6;
export const DATES_SHOWN = 8;
const THEME_MINIMUM = 2;
/** Symbols go in the URL, so a long list is read in parts. */
const SYMBOLS_PER_READ = 80;

// ---- The sector added up -----------------------------------------------------

/** The stored quote carries the time it was refreshed, which the metric rows' type leaves out. */
export type Quote = NonNullable<MetricRow["quote"]> & { updated_at: string };
export const quotesOf = (rows: Iterable<MetricRow>): Quote[] => [...rows].flatMap((r) => (r.quote ? [r.quote as Quote] : []));

export type Mover = { symbol: string; name: string; changePct: number };
export type Middle = { value: number; count: number } | null;
export type SectorFigures = {
  /** The day's change weighted by market value, and how many rose and fell, all from one session. */
  changePct: number | null; rose: number; fell: number; unchanged: number;
  /** "today" or "on 29 Dec". */
  when: string;
  /** The newest price stamp among the sector's stocks. */
  stamp: string | null;
  cap: number | null;
  year: Middle; pe: Middle; growth: Middle;
  rises: Mover[]; falls: Mover[];
};

const values = (rows: MetricRow[], id: string): number[] =>
  rows.map((r) => METRIC_BY_ID.get(id)!.get(r)).filter((v): v is number => v !== null);
const middle = (list: number[]): Middle => (list.length ? { value: median(list)!, count: list.length } : null);

export function sectorFigures(rows: MetricRow[], now: Date = new Date()): SectorFigures {
  const quotes = quotesOf(rows);
  const session = newestSession(quotes, now);
  const moved = session.rows.filter((q) => q.price > 0 && Number.isFinite(q.change_pct));
  const mover = (q: Quote): Mover => ({ symbol: q.symbol, name: q.name, changePct: q.change_pct });
  const byChange = [...moved].sort((a, b) => b.change_pct - a.change_pct || a.name.localeCompare(b.name));
  const caps = values(rows, "market_cap");
  const stamps = quotes.map((q) => q.updated_at).filter((s) => Number.isFinite(Date.parse(s))).sort();
  return {
    changePct: sectorTiles(moved)[0]?.changePct ?? null,
    rose: moved.filter((q) => q.change_pct > 0).length,
    fell: moved.filter((q) => q.change_pct < 0).length,
    unchanged: moved.filter((q) => q.change_pct === 0).length,
    when: session.when,
    stamp: stamps.at(-1) ?? null,
    cap: caps.length ? caps.reduce((sum, c) => sum + c, 0) : null,
    year: middle(values(rows, "return_1y")),
    // Only a positive P/E is a multiple, the same rule as the rest of the page.
    pe: middle(values(rows, "pe").filter((v) => v > 0)),
    growth: middle(values(rows, "sales_growth_yoy")),
    rises: byChange.filter((q) => q.change_pct > 0).slice(0, MOVERS_SHOWN).map(mover),
    falls: byChange.filter((q) => q.change_pct < 0).reverse().slice(0, MOVERS_SHOWN).map(mover),
  };
}

/** Every sector's day, for the links at the foot of the page. */
export function otherSectors(universe: Iterable<MetricRow>, current: string, now: Date = new Date()): SectorTile[] {
  return sectorTiles(newestSession(quotesOf(universe), now).rows).filter((t) => t.name !== current);
}

// ---- Foreign investors -------------------------------------------------------

/**
 * NSDL's sector names against ours, only where NSDL's sector is the same or wholly part of ours.
 * Left out: "Financial Services" (banks, lenders and insurers together), "Capital Goods"
 * (holds the defence makers too), and NSDL's "Diversified", which is a different set of companies.
 */
export const NSDL_SECTORS: Record<string, string[]> = {
  Auto: ["Automobile and Auto Components"],
  Pharma: ["Healthcare"],
  FMCG: ["Fast Moving Consumer Goods"],
  Consumer: ["Consumer Durables", "Consumer Services", "Textiles"],
  Chemicals: ["Chemicals"],
  IT: ["Information Technology"],
  Metals: ["Metals & Mining"],
  Energy: ["Oil, Gas & Consumable Fuels", "Power"],
  Telecom: ["Telecommunication", "Media, Entertainment & Publication"],
  Infra: ["Construction", "Construction Materials", "Realty"],
};

export type ForeignLine = { sector: string; net: number; held: number | null };
export type ForeignFlows = { fortnightEnd: string; lines: ForeignLine[]; net: number; held: number | null };

/** The newest fortnight NSDL has published, for the sectors mapped to ours. */
export function foreignFlows(rows: readonly FpiSector[], sector: string): ForeignFlows | null {
  const names = NSDL_SECTORS[sector] ?? [];
  const latest = rows.reduce((max, r) => (r.fortnight_end > max ? r.fortnight_end : max), "");
  const lines = names.flatMap((name) => {
    const row = rows.find((r) => r.fortnight_end === latest && r.sector === name);
    return row && row.equity_net_cr !== null ? [{ sector: name, net: Number(row.equity_net_cr), held: row.equity_auc_cr === null ? null : Number(row.equity_auc_cr) }] : [];
  });
  if (lines.length === 0) return null;
  return {
    fortnightEnd: latest,
    lines,
    net: lines.reduce((sum, l) => sum + l.net, 0),
    // A total with a part missing would read as the whole.
    held: lines.every((l) => l.held !== null) ? lines.reduce((sum, l) => sum + l.held!, 0) : null,
  };
}

export const flowText = (netCr: number): string =>
  netCr === 0 ? "No net buying or selling" : `${netCr > 0 ? "Bought" : "Sold"} ${shortRupees(Math.abs(netCr) * 1e7)}`;

// ---- What the companies filed ------------------------------------------------

const ANNOUNCED_KINDS = ["order", "acquisition", "capacity", "started"];

/** Orders, acquisitions and plants filed in the past 30 days, newest first. An order told of again is left out. */
export function recentAnnouncements(events: readonly StoredEvent[], today: string): StoredEvent[] {
  const since = addDays(today, -WINDOW_DAYS);
  const orders = new Set(countedOrders(events.filter((e) => e.kind === "order" && !e.is_update)));
  return events
    .filter((e) => ANNOUNCED_KINDS.includes(e.kind) && !e.is_update && (e.kind !== "order" || orders.has(e)) && e.filed_at.slice(0, 10) >= since)
    .sort((a, b) => b.filed_at.localeCompare(a.filed_at));
}

/** Board meetings and company actions from today to `days` on, soonest first. */
export function datesAhead(events: readonly CalendarEvent[], today: string, days = WINDOW_DAYS): CalendarItem[] {
  const until = addDays(today, days);
  // The two exchanges spell some names differently ("India Cements Ltd", "The India Cements Limited"), so the symbol decides too.
  const once = new Map(dedupeEvents(events.filter((e) => e.event_date >= today && e.event_date <= until))
    .sort((a, b) => a.source.localeCompare(b.source))
    .map((e) => [e.symbol ? `${e.symbol}|${e.event_date}|${e.types[0]}` : e.event_key, e] as const));
  return [...once.values()].sort((a, b) => a.event_date.localeCompare(b.event_date) || a.company.localeCompare(b.company));
}

export type ThemeLink = { slug: string; title: string; count: number };
/** Themes that hold at least two of the sector's stocks. */
export function sectorThemes(symbols: readonly string[]): ThemeLink[] {
  const mine = new Set(symbols);
  return THEMES
    .map((t) => ({ slug: t.slug, title: t.title, count: new Set(themeSymbols(t).filter((s) => mine.has(s))).size }))
    .filter((t) => t.count >= THEME_MINIMUM)
    .sort((a, b) => b.count - a.count);
}

// ---- Reading -----------------------------------------------------------------

export const chunks = <T,>(list: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

type Query = ReturnType<typeof supabase.from>;
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
const table = (name: string) => supabase.from(name as never) as Query;

async function inParts<T>(symbols: readonly string[], read: (part: string[], from: number, to: number) => Page<T>): Promise<T[]> {
  const parts = await Promise.all(chunks(symbols, SYMBOLS_PER_READ).map((part) => allPages<T>((from, to) => read(part, from, to))));
  return parts.flat();
}

export type Announced = { events: StoredEvent[]; total: number; sales: Map<string, YearlySales> };

export async function loadAnnounced(symbols: readonly string[], today: string): Promise<Announced> {
  // Orders are read from far enough back to know a signed contract from the award already announced.
  const since = addDays(today, -(WINDOW_DAYS + REPEAT_DAYS));
  const rows = await inParts<StoredEvent>(symbols, (part, from, to) =>
    table("company_events").select(EVENT_FIELDS).in("symbol", part).in("kind", ANNOUNCED_KINDS).gte("filed_at", since)
      .order("event_key").range(from, to) as unknown as Page<StoredEvent>);
  const all = recentAnnouncements(rows, today);
  const events = all.slice(0, ANNOUNCEMENTS_SHOWN);
  return { events, total: all.length, sales: await loadYearlySales(events.filter((e) => e.kind === "order").map((e) => e.symbol)) };
}

export async function loadDatesAhead(symbols: readonly string[], today: string, days = WINDOW_DAYS): Promise<CalendarItem[]> {
  const rows = await inParts<CalendarEvent>(symbols, (part, from, to) =>
    table("corporate_calendar").select("*").in("symbol", part).gte("event_date", today).lte("event_date", addDays(today, days))
      .order("event_key").range(from, to) as unknown as Page<CalendarEvent>);
  return datesAhead(rows, today, days);
}
