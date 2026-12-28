import { supabase } from "@/integrations/supabase/client";
import { shortCompanyName } from "@/lib/company-links";
import { filedDay } from "@/lib/filing-facts";
import { istDay } from "@/lib/ist";
import { companyName } from "@/lib/names";
import { cleanTerm } from "@/lib/search-term";
import { shortRupees } from "@/lib/stock-disclosures";
import { memberKey } from "../../supabase/functions/_shared/filing-group";
import type { EventExtra, EventKind } from "../../supabase/functions/_shared/company-events";

/** Orders, deals and operations companies announce to NSE (company_events, written by sync-stock-filings). */
export type StoredEvent = {
  event_key: string; symbol: string; company: string | null; kind: EventKind; event_date: string; filed_at: string;
  party: string | null; party_symbol: string | null; country: string | null; abroad: boolean | null;
  /** Rupees. */
  amount: number | null;
  pct: number | null; title: string | null; detail: string | null; timeline: string | null; is_update: boolean; extra: EventExtra; source_url: string;
};
export type EventTopic = "all" | "orders" | "deals" | "operations";

export const EVENT_LABELS: Record<EventKind, string> = {
  order: "Order won", order_given: "Order placed", order_changed: "Order changed or ended",
  acquisition: "Acquisition", new_company: "New company formed", sale: "Business or stake sold", merger: "Merger", restructuring: "Restructuring", agreement: "Agreement",
  capacity: "New capacity planned", started: "Started operating", new_business: "New line of business", launch: "Product launch",
  licence: "Licence or approval", closure: "Operations closed", disruption: "Operations disrupted",
};
export const TOPIC_KINDS: Record<Exclude<EventTopic, "all">, EventKind[]> = {
  orders: ["order", "order_given", "order_changed"],
  deals: ["acquisition", "new_company", "sale", "merger", "restructuring", "agreement"],
  operations: ["capacity", "started", "new_business", "launch", "licence", "closure", "disruption"],
};
export const TOPICS: { topic: EventTopic; label: string }[] = [
  { topic: "all", label: "Everything" }, { topic: "orders", label: "Orders" }, { topic: "deals", label: "Deals" }, { topic: "operations", label: "Plants and products" },
];
export const inTopic = (event: Pick<StoredEvent, "kind">, topic: EventTopic): boolean => topic === "all" || TOPIC_KINDS[topic].includes(event.kind);

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
export const EVENT_FIELDS = "event_key,symbol,company,kind,event_date,filed_at,party,party_symbol,country,abroad,amount,pct,title,detail,timeline,is_update,extra,source_url";
const MAX_EVENTS = 300;

export type CompanyEvents = {
  /** What this company announced, newest first. */
  own: StoredEvent[];
  /** What other listed companies announced that names this one. */
  naming: StoredEvent[];
  /** The first day of the whole collection, whatever the company. */
  since: string | null;
};

/** The day the oldest announcement we hold was filed, from any company. */
export async function loadEventsSince(): Promise<string | null> {
  const { data, error } = await table("company_events").select("filed_at").order("filed_at", { ascending: true }).limit(1);
  if (error) throw new Error(error.message);
  const first = (data ?? [])[0] as unknown as { filed_at: string } | undefined;
  return first ? istDay(first.filed_at) : null;
}

export async function loadCompanyEvents(symbol: string): Promise<CompanyEvents> {
  const read = async (column: "symbol" | "party_symbol") => {
    const { data, error } = await table("company_events").select(EVENT_FIELDS).eq(column, symbol)
      .order("event_date", { ascending: false }).order("filed_at", { ascending: false }).limit(MAX_EVENTS);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as StoredEvent[];
  };
  const [own, naming, since] = await Promise.all([read("symbol"), read("party_symbol"), loadEventsSince()]);
  return { own, naming, since };
}

export type OrderParty = { name: string; symbol: string | null; orders: number; amount: number | null; latest: string };

const isOrder = (e: StoredEvent) => e.kind === "order" && !e.is_update;
const add = (a: number | null, b: number | null) => (a === null ? b : a + (b ?? 0));

/** Who gave the orders, one line a customer, by the value of what they ordered. */
export function partiesOf(events: readonly StoredEvent[]): OrderParty[] {
  const parties = new Map<string, OrderParty>();
  for (const e of events) {
    if (!isOrder(e) || !e.party) continue;
    const key = e.party_symbol ?? memberKey(e.party.replace(/&/g, " and "));
    const known = parties.get(key);
    parties.set(key, {
      name: known?.name ?? companyName(e.party), symbol: known?.symbol ?? e.party_symbol, orders: (known?.orders ?? 0) + 1,
      amount: add(known?.amount ?? null, e.amount), latest: known && known.latest > e.event_date ? known.latest : e.event_date,
    });
  }
  return [...parties.values()].sort((a, b) => (b.amount ?? -1) - (a.amount ?? -1) || b.orders - a.orders);
}

/** The other side: listed companies that reported an order from this one, so they supply it. */
export function suppliersOf(naming: readonly StoredEvent[]): OrderParty[] {
  return partiesOf(naming.map((e) => ({ ...e, party: e.company ?? e.symbol, party_symbol: e.symbol })));
}

/** Countries outside India that orders came from, most orders first. */
export function countriesOf(events: readonly StoredEvent[]): { country: string; orders: number }[] {
  const counts = new Map<string, number>();
  for (const e of events) if (isOrder(e) && e.abroad && e.country) counts.set(e.country, (counts.get(e.country) ?? 0) + 1);
  return [...counts].map(([country, orders]) => ({ country, orders })).sort((a, b) => b.orders - a.orders || a.country.localeCompare(b.country));
}

const yearBefore = (iso: string) => `${Number(iso.slice(0, 4)) - 1}${iso.slice(4, 10)}`;

/** The last twelve months of orders. `valued` says how many of them gave an amount. */
export function orderYear(events: readonly StoredEvent[], today: string): { orders: number; valued: number; amount: number | null; abroad: number } | null {
  const year = events.filter((e) => isOrder(e) && e.event_date > yearBefore(today));
  if (year.length === 0) return null;
  const valued = year.filter((e) => e.amount !== null);
  return { orders: year.length, valued: valued.length, amount: valued.length > 0 ? valued.reduce((sum, e) => sum + e.amount!, 0) : null, abroad: year.filter((e) => e.abroad).length };
}

/** The name to lead with and the words under it. A merger's title already names both companies. */
export function eventHeadline(e: StoredEvent): { name: string | null; text: string | null } {
  if (e.kind === "merger" && e.title && !e.is_update) return { name: e.title, text: e.detail };
  const name = e.party && companyName(e.party);
  const text = e.kind === "agreement" || e.is_update ? e.detail : e.title === e.detail || !e.detail ? e.title : e.kind === "acquisition" || e.kind === "new_company" ? e.detail : e.title ?? e.detail;
  return { name, text };
}

/** What the row is called: the agreement's own name, "Transaction completed" for news on an earlier deal, else its kind. */
export const eventLabel = (e: StoredEvent): string => ((e.kind === "agreement" || e.is_update) && e.title ? e.title : EVENT_LABELS[e.kind]);

const BRIEF = 240;
/** The first sentence or two for the market's list; the whole text is on the company's page and in the filing. */
export const inBrief = (text: string): string => (text.length <= BRIEF ? text : `${text.slice(0, BRIEF).replace(/\s+\S*$/, "").replace(/[,;:.\s]+$/, "")}…`);

export type EventFact = { label: string; value: string };
const percent = (n: number) => `${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`;
const isDay = (text: string | null) => /^\d{4}-\d\d-\d\d$/.test(text ?? "");

/** The figures under an announcement, only those the filing gave. */
export function eventFacts(e: StoredEvent): EventFact[] {
  const x = e.extra;
  const text = (label: string, value: string | null | undefined): EventFact[] => (value ? [{ label, value }] : []);
  const money = (label: string, n: number | undefined) => text(label, n ? shortRupees(n) : null);
  const share = (label: string, n: number | null | undefined) => text(label, n ? percent(n) : null);
  // Sales and profit filed as the same figure is one number typed twice.
  const profit = x.target_profit === x.target_turnover ? undefined : x.target_profit;
  return [
    ...share(e.kind === "new_company" ? "Share held" : "Stake bought", e.pct),
    ...share("Held before", x.existing_pct),
    ...text(e.kind === "sale" ? "Expected to finish" : "Time to complete", isDay(e.timeline) ? filedDay(e.timeline!) : e.timeline),
    ...money("Its yearly sales", x.target_turnover), ...money("Its yearly profit", profit),
    ...share("Share of turnover", x.turnover_pct),
    ...text("Buyer", x.buyer), ...text("Done by", x.by && shortCompanyName(x.by)), ...text("Share exchange ratio", x.ratio),
    ...text("Capacity today", x.capacity_now), ...text("In use", x.utilisation), ...text("Paid for with", x.funding),
    ...text("Country", e.abroad ? e.country : null),
  ];
}

export type EventSort = "newest" | "largest";
export type EventFilters = { topic: EventTopic; sort: EventSort; q: string; rows: number };
export type OrderTotal = { symbol: string; company: string | null; orders: number; valued: number; amount: number | null; abroad: number; latest: string };

/** The whole market's announcements. News on an earlier deal is left to the company's own page. */
export async function loadMarketEvents({ topic, sort, q, rows }: EventFilters): Promise<{ events: StoredEvent[]; total: number }> {
  let query = table("company_events").select(EVENT_FIELDS, { count: "exact" }).eq("is_update", false);
  if (topic !== "all") query = query.in("kind", TOPIC_KINDS[topic]);
  const term = cleanTerm(q);
  if (term) query = query.or(`symbol.eq.${term.toUpperCase().replace(/ /g, "")},company.ilike.*${term}*,party.ilike.*${term}*`);
  if (sort === "largest") query = query.not("amount", "is", null).gt("event_date", yearBefore(new Date().toISOString())).order("amount", { ascending: false });
  const { data, error, count } = await query.order("event_date", { ascending: false }).order("filed_at", { ascending: false }).limit(rows);
  if (error) throw new Error(error.message);
  return { events: (data ?? []) as unknown as StoredEvent[], total: count ?? 0 };
}

export async function loadOrderTotals(limit: number): Promise<OrderTotal[]> {
  const { data, error } = await table("company_order_totals").select("symbol,company,orders,valued,amount,abroad,latest").not("amount", "is", null).order("amount", { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as OrderTotal[];
}
