import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";
import type { CalendarEvent } from "@/lib/market-data";

/**
 * /results-calendar: board-meeting and corporate-action dates from
 * corporate_calendar (NSE rows carry the symbol; BSE rows mostly do not and
 * repeat the NSE row, so they are folded into it).
 */

export type EventType = "results" | "dividend" | "bonus" | "split" | "buyback" | "agm" | "fundraising" | "other";
export type TypeFilter = "all" | EventType;

export const TYPE_LABEL: Record<EventType, string> = {
  results: "Results", dividend: "Dividend", bonus: "Bonus", split: "Split", buyback: "Buyback", agm: "AGM", fundraising: "Fund raising", other: "Other",
};
export const TYPE_FILTERS: { id: TypeFilter; label: string }[] = [
  { id: "all", label: "All" },
  ...(["results", "dividend", "bonus", "split", "buyback", "agm", "fundraising", "other"] as EventType[]).map((id) => ({ id, label: TYPE_LABEL[id] })),
];

// Order is display priority: a "Financial Results/Dividend" meeting is a results event first.
const RULES: [EventType, RegExp][] = [
  ["results", /result/i],
  ["dividend", /dividend/i],
  ["bonus", /bonus/i],
  ["split", /split|sub-?division/i],
  ["buyback", /buy-?\s?back/i],
  ["agm", /\bagm\b|annual general|\begm\b/i],
  ["fundraising", /fund\s?rais|preferential|rights issue|\bqip\b/i],
];

/** Every type a purpose string mentions, most important first; "other" only when nothing matched. */
export function classifyPurpose(purpose: string): EventType[] {
  const hits = RULES.filter(([, re]) => re.test(purpose)).map(([t]) => t);
  return hits.length ? hits : ["other"];
}

export const primaryType = (purpose: string): EventType => classifyPurpose(purpose)[0];

export type CalendarItem = CalendarEvent & { types: EventType[] };

const normName = (s: string) => s.toLowerCase().replace(/\b(limited|ltd)\b/g, "").replace(/[^a-z0-9]/g, "");

/** Drops BSE rows that repeat an NSE row for the same company, day and type; keeps BSE-only companies. */
export function dedupeEvents(events: CalendarEvent[]): CalendarItem[] {
  const items = events.map((e) => ({ ...e, types: classifyPurpose(e.purpose) }));
  const seen = new Set(items.filter((e) => e.source === "nse").map((e) => `${normName(e.company)}|${e.event_date}|${e.types[0]}`));
  return items.filter((e) => e.source === "nse" || !seen.has(`${normName(e.company)}|${e.event_date}|${e.types[0]}`));
}

export type EventFilters = { type: TypeFilter; fo: boolean; q: string };

export function filterEvents(items: CalendarItem[], f: EventFilters, foSymbols: Set<string>): CalendarItem[] {
  const q = f.q.trim().toLowerCase();
  return items.filter((e) =>
    (f.type === "all" || e.types.includes(f.type)) &&
    (!f.fo || (e.symbol !== null && foSymbols.has(e.symbol))) &&
    (!q || e.company.toLowerCase().includes(q) || (e.symbol ?? "").toLowerCase().includes(q)));
}

/** Events keyed by their IST calendar day (event_date is already a plain date). */
export function groupByDay(items: CalendarItem[]): Map<string, CalendarItem[]> {
  const out = new Map<string, CalendarItem[]>();
  for (const e of items) out.set(e.event_date, [...(out.get(e.event_date) ?? []), e]);
  return out;
}

const DAY_MS = 86_400_000;
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => toIso(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS);

export const isIsoDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && toIso(Date.parse(`${s}T00:00:00Z`)) === s;

/** Monday of the week containing the date. */
export function weekStart(iso: string): string {
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(iso, -((dow + 6) % 7));
}

/** Monday to Sunday of the week containing the date. */
export const weekDays = (iso: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(weekStart(iso), i));

export function parseFilters(p: URLSearchParams, today: string): EventFilters & { day: string } {
  const type = p.get("type") as TypeFilter | null;
  const day = p.get("day");
  return {
    type: TYPE_FILTERS.some((t) => t.id === type) ? (type as TypeFilter) : "all",
    fo: p.get("fo") === "1",
    q: (p.get("q") ?? "").slice(0, 60),
    day: isIsoDate(day) ? day : today,
  };
}

export function filtersToParams(f: EventFilters & { day: string }, today: string): URLSearchParams {
  const p = new URLSearchParams();
  if (f.type !== "all") p.set("type", f.type);
  if (f.fo) p.set("fo", "1");
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.day !== today) p.set("day", f.day);
  return p;
}

/** All calendar rows from Monday to Sunday of the week containing `day`. */
export function fetchWeekEvents(day: string): Promise<CalendarItem[]> {
  const [from, to] = [weekStart(day), addDays(weekStart(day), 6)];
  return allPages<CalendarEvent>((a, b) =>
    (supabase.from("corporate_calendar" as never) as ReturnType<typeof supabase.from>)
      .select("*").gte("event_date", from).lte("event_date", to).order("event_key").range(a, b) as unknown as PromiseLike<{ data: CalendarEvent[] | null; error: { message: string } | null }>,
  ).then(dedupeEvents);
}

/** Underlyings with stock F&O; fo_lot_sizes also lists index underlyings, which never appear as company events. */
export function fetchFoSymbols(): Promise<Set<string>> {
  return allPages<{ symbol: string }>((a, b) =>
    (supabase.from("fo_lot_sizes" as never) as ReturnType<typeof supabase.from>)
      .select("symbol").order("symbol").range(a, b) as unknown as PromiseLike<{ data: { symbol: string }[] | null; error: { message: string } | null }>,
  ).then((r) => new Set(r.map((x) => x.symbol)));
}

/** Which of these companies have stored results dates, so their page can show the price around past results. */
export async function fetchSymbolsWithPastResults(symbols: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  // In groups, to keep the address short; a company has at most a few dozen quarters.
  for (let i = 0; i < symbols.length; i += 100) {
    const rows = await allPages<{ symbol: string }>((a, b) =>
      (supabase.from("stock_result_dates" as never) as ReturnType<typeof supabase.from>)
        .select("symbol").in("symbol", symbols.slice(i, i + 100)).order("symbol").order("period_end").range(a, b) as unknown as PromiseLike<{ data: { symbol: string }[] | null; error: { message: string } | null }>,
    );
    for (const r of rows) out.add(r.symbol);
  }
  return out;
}
