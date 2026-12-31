/** The watchlist's "what is coming and what was filed": the site's own readers, narrowed to the watched symbols. */
import { supabase } from "@/integrations/supabase/client";
import { EVENT_FIELDS, TOPIC_KINDS, eventHeadline, eventLabel, inBrief, type StoredEvent } from "@/lib/company-events";
import { filedDay } from "@/lib/filing-facts";
import { istDay } from "@/lib/ist";
import { SIDE_TEXT, holderLabel, stake, type Change } from "@/lib/large-holders";
import { actionEntries, companyEntries, WINDOW, type ActionRow, type PayoutDate } from "@/lib/market-calendar";
import type { CalendarEvent } from "@/lib/market-data";
import { addDays, classifyPurpose } from "@/lib/results-calendar";
import { shortRupees } from "@/lib/stock-disclosures";
import { countedOrders, isLowestBid, REPEAT_DAYS } from "../../supabase/functions/_shared/order-rules";
import { allPages } from "../../supabase/functions/_shared/paging";

export const MAX_SYMBOLS = 60;

export type Line = {
  id: string; date: string; symbol: string; name: string; text: string;
  /** Words from the filing or about it, under the main line. */
  more: string | null;
  href: string | null;
  holder?: { label: string; named: boolean };
};
export type Part = { lines: Line[]; failed: boolean };
type Names = ReadonlyMap<string, string>;

export function watched(list: readonly { symbol: string; name: string }[]): { symbols: string[]; names: Names; more: number } {
  const kept = list.slice(0, MAX_SYMBOLS);
  return { symbols: kept.map((w) => w.symbol), names: new Map(kept.map((w) => [w.symbol, w.name])), more: list.length - kept.length };
}

const named = (names: Names, symbol: string) => names.get(symbol) ?? symbol;
export const newestFirst = (lines: readonly Line[]): Line[] => [...lines].sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));

const MEETING_TYPES = ["results", "dividend", "bonus", "split", "buyback"];

export function comingUp(calendar: readonly CalendarEvent[], actions: readonly ActionRow[], payouts: readonly PayoutDate[], names: Names, today: string): Line[] {
  const to = addDays(today, WINDOW);
  const meetings = companyEntries(calendar, today, to)
    .filter((e) => classifyPurpose(e.text).some((t) => MEETING_TYPES.includes(t)))
    .map((e) => ({ ...e, text: `Board meeting: ${e.text}` }));
  return [...meetings, ...actionEntries(actions, payouts, today, to)]
    .map((e) => ({ id: e.id, date: e.date, symbol: e.symbol!, name: named(names, e.symbol!), text: e.text, more: null, href: null }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

const SHOWN_KINDS = [...TOPIC_KINDS.orders, ...TOPIC_KINDS.deals];

/** `events` reaches back past the window, so an order told twice is known by its first notice. */
export function eventLines(events: readonly StoredEvent[], names: Names, since: string): Line[] {
  const orders = events.filter((e) => e.kind === "order");
  const counted = new Set(countedOrders(orders));
  return events
    .filter((e) => SHOWN_KINDS.includes(e.kind) && istDay(e.filed_at) >= since)
    .filter((e) => e.kind !== "order" || counted.has(e) || isLowestBid(e))
    .map((e) => {
      const { name: party, text } = eventHeadline(e);
      const amount = e.amount === null ? "" : `: ${shortRupees(e.amount)}`;
      const words = [party, text && inBrief(text)].filter(Boolean).join(". ");
      return { id: `event|${e.event_key}`, date: istDay(e.filed_at), symbol: e.symbol, name: named(names, e.symbol), text: `${eventLabel(e)}${amount}`, more: words || null, href: e.source_url };
    });
}

export type RatingRow = {
  app_id: string; isin: string; symbol: string; agency: string | null; rating: string; outlook: string | null; action: string;
  rating_date: string | null; broadcast_at: string; xbrl_url: string | null;
};

/** One filing rates many instruments; the same grade and action is one line. */
export function ratingLines(rows: readonly RatingRow[], names: Names): Line[] {
  const lines = rows.map((r): Line => {
    const outlook = r.outlook && r.outlook !== "NA" ? `, outlook ${r.outlook}` : "";
    const dated = r.rating_date ? `rating dated ${filedDay(r.rating_date)}` : null;
    return {
      id: `rating|${r.app_id}|${r.symbol}|${r.action}|${r.rating}|${r.outlook}`, date: istDay(r.broadcast_at), symbol: r.symbol, name: named(names, r.symbol),
      text: `Credit rating ${r.action}: ${r.rating}${outlook}`, more: [r.agency, dated].filter(Boolean).join(", ") || null, href: r.xbrl_url,
    };
  });
  return [...new Map(lines.map((l) => [l.id, l])).values()];
}

export function holderLines(rows: readonly Change[], names: Names): Line[] {
  return rows.map((c) => {
    const size = c.pct === null ? "" : ` ${stake(c.pct)} of the company`;
    const after = c.pct_after === null ? "" : `, holds ${stake(c.pct_after)} after`;
    return {
      id: `holder|${c.application_no}`, date: istDay(c.filed_at), symbol: c.symbol, name: named(names, c.symbol),
      text: `${SIDE_TEXT[c.side]}${size}${after}`, more: null, href: c.document_url,
      holder: { label: holderLabel(c), named: !!c.holder },
    };
  });
}

export type ResultRow = { symbol: string; period_end: string; filed_at: string };

export function resultLines(rows: readonly ResultRow[], names: Names): Line[] {
  return rows.map((r) => ({
    id: `result|${r.symbol}|${r.period_end}`, date: istDay(r.filed_at), symbol: r.symbol, name: named(names, r.symbol),
    text: `Results filed for the period ended ${filedDay(r.period_end)}`, more: null, href: null,
  }));
}

export const isMissingTable = (error: unknown): boolean => error instanceof Error && /could not find the table|relation .* does not exist/i.test(error.message);

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;

/** Every row of `name` for these symbols. `order` must end on something unique so pages do not overlap. */
function read<T>(name: string, columns: string, symbols: readonly string[], dated: string, from: string, order: string[], to?: string): Promise<T[]> {
  return allPages<T>((a, b) => {
    let query = table(name).select(columns).in("symbol", symbols as string[]).gte(dated, from);
    if (to) query = query.lte(dated, to);
    for (const column of order) query = query.order(column);
    return query.range(a, b) as unknown as Page<T>;
  });
}

/** What the sources that answered gave; `failed` when any did not. */
async function gather(reads: Promise<Line[]>[]): Promise<Part> {
  const got = await Promise.allSettled(reads);
  return { lines: got.flatMap((r) => (r.status === "fulfilled" ? r.value : [])), failed: got.some((r) => r.status === "rejected") };
}

export async function loadComing(symbols: string[], names: Names, today: string): Promise<Part> {
  const to = addDays(today, WINDOW);
  const part = await gather([
    read<CalendarEvent>("corporate_calendar", "*", symbols, "event_date", today, ["event_key"], to).then((rows) => comingUp(rows, [], [], names, today)),
    read<ActionRow>("fundamentals_corporate_actions", "symbol,ex_date,action_type,value,description", symbols, "ex_date", today, ["id"], to).then((rows) => comingUp([], rows, [], names, today)),
    read<PayoutDate>("nse_trust_payouts", "symbol,ex_date,amount", symbols, "ex_date", today, ["symbol", "ex_date", "subject"], to).then((rows) => comingUp([], [], rows, names, today)),
  ]);
  // A trust's payout is also in the corporate actions; the payout line says it better.
  const paid = new Set(part.lines.filter((l) => l.id.startsWith("trust|")).map((l) => `${l.symbol}|${l.date}`));
  const lines = part.lines.filter((l) => l.id.startsWith("trust|") || !l.id.startsWith("action|") || !paid.has(`${l.symbol}|${l.date}`));
  return { ...part, lines: [...lines].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)) };
}

export async function loadLately(symbols: string[], names: Names, today: string): Promise<Part> {
  const since = addDays(today, -WINDOW);
  const start = (day: string) => `${day}T00:00:00+05:30`;
  const part = await gather([
    read<StoredEvent>("company_events", EVENT_FIELDS, symbols, "filed_at", start(addDays(since, -REPEAT_DAYS)), ["filed_at", "event_key"]).then((rows) => eventLines(rows, names, since)),
    read<RatingRow>("nse_credit_ratings", "app_id,isin,symbol,agency,rating,outlook,action,rating_date,broadcast_at,xbrl_url", symbols, "broadcast_at", start(since), ["app_id", "isin"]).then((rows) => ratingLines(rows, names)),
    read<Change>("large_holder_changes", "application_no,symbol,company,holder,holder_kind,promoter,side,mode,shares,pct,shares_after,pct_after,from_date,to_date,filed_at,regulation,document_url", symbols, "filed_at", start(since), ["application_no"])
      .then((rows) => holderLines(rows, names))
      // Not on every API yet: without the table this part is left out.
      .catch((error: unknown) => { if (isMissingTable(error)) return []; throw error; }),
    read<ResultRow>("stock_result_dates", "symbol,period_end,filed_at", symbols, "filed_at", start(since), ["symbol", "period_end"]).then((rows) => resultLines(rows, names)),
  ]);
  return { ...part, lines: newestFirst(part.lines) };
}
