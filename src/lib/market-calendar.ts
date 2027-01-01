/** /calendar: every dated event the site holds, as one kind of entry. Pure; reading is in market-calendar-load. */
import { abroadByUs } from "@/data/shares-abroad";
import { bondName } from "@/lib/bonds";
import { BOND_SECTIONS } from "@/lib/bond-sections";
import { decisionsBetween } from "@/lib/central-banks";
import { buildCalendar } from "@/lib/economy-calendar";
import { HOLIDAYS, expiryCalendar, isTradingDay } from "@/lib/market-holidays";
import { mcxName } from "@/lib/mcx-data";
import { addDays, isIsoDate } from "@/lib/results-calendar";
import { datesAhead } from "@/lib/sector-page";
import { marketHref } from "@/lib/market-pages";
import { marketLabel, stockHref } from "@/lib/world-stocks";
import type { CalendarEvent } from "@/lib/market-data";

export const WINDOW = 30;

/** In the order the groups show inside a day. */
export const KINDS = ["holidays", "results", "dividends", "actions", "ipos", "meetings", "economy", "expiries", "bonds", "world"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_LABEL: Record<Kind, string> = {
  holidays: "Market holidays", results: "Company results", dividends: "Dividends and payouts", actions: "Bonus, splits, rights and buybacks",
  ipos: "IPOs", meetings: "Other board meetings", economy: "Economy and RBI", expiries: "F&O and commodity expiries", bonds: "Government bonds repaid", world: "Foreign company results",
};

const COUNT_WORDS: Record<Kind, [string, string]> = {
  holidays: ["holiday", "holidays"], results: ["company result", "company results"], dividends: ["dividend or payout", "dividends and payouts"],
  actions: ["bonus, split or similar", "bonus, splits and similar"], ipos: ["IPO date", "IPO dates"], meetings: ["board meeting", "board meetings"],
  economy: ["economy date", "economy dates"], expiries: ["expiry", "expiries"], bonds: ["bond repayment", "bond repayments"], world: ["foreign result", "foreign results"],
};

export type Entry = {
  id: string; date: string; kind: Kind; name: string; text: string; href: string | null;
  /** Set for Indian listed companies, so their name and size can be filled in. */
  symbol: string | null;
  /** Orders a group, largest first: market value (IPOs: issue size). Null when not known. */
  rank: number | null;
  estimated: boolean;
};

const inWindow = (date: string | null, from: string, to: string): date is string => isIsoDate(date) && date >= from && date <= to;
const stockPage = (symbol: string) => `/stock/${encodeURIComponent(symbol)}`;
const plainEntry = { symbol: null, rank: null, estimated: false };

export function companyEntries(events: readonly CalendarEvent[], from: string, to: string): Entry[] {
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
  return datesAhead(events, from, days).map((e) => ({
    ...plainEntry, id: e.event_key, date: e.event_date, kind: e.types[0] === "results" ? "results" : "meetings",
    name: e.company, text: e.purpose, symbol: e.symbol, href: e.symbol ? stockPage(e.symbol) : null,
  }));
}

export type ActionRow = { symbol: string; ex_date: string; action_type: string; value: number | null; description: string | null };
export type PayoutDate = { symbol: string; ex_date: string; amount: number };

/** The rupees a share a dividend line names: nothing when it names two, so a total is never guessed. */
export function dividendAmount(description: string, value: number | null): number | null {
  const found = [...description.matchAll(/(?:\bRs?e?\b|₹)\.?\s*(\d+(?:\.\d+)?)/gi)].map((m) => Number(m[1]));
  if (found.length > 1) return null;
  const amount = found[0] ?? Number(value);
  return amount > 0 ? amount : null;
}

const ACTION_KINDS = ["dividend", "bonus", "split", "rights", "buyback"];

function actionText(row: ActionRow): string {
  const description = row.description?.trim() || row.action_type;
  if (row.action_type !== "dividend") return `Ex-date: ${description}`;
  const amount = dividendAmount(description, row.value);
  return amount === null ? `Ex-dividend: ${description}` : `Ex-dividend: ₹${amount.toLocaleString("en-IN")} a share`;
}

export function actionEntries(rows: readonly ActionRow[], payouts: readonly PayoutDate[], from: string, to: string): Entry[] {
  const trusts: Entry[] = payouts.filter((p) => inWindow(p.ex_date, from, to)).map((p) => ({
    ...plainEntry, id: `trust|${p.symbol}|${p.ex_date}|${p.amount}`, date: p.ex_date, kind: "dividends", name: p.symbol,
    text: `Payout: ₹${Number(p.amount).toLocaleString("en-IN")} a unit`, symbol: p.symbol, href: `/reits/${encodeURIComponent(p.symbol)}`,
  }));
  const paid = new Set(payouts.map((p) => `${p.symbol}|${p.ex_date}`));
  const others: Entry[] = rows
    .filter((r) => ACTION_KINDS.includes(r.action_type) && inWindow(r.ex_date, from, to) && !paid.has(`${r.symbol}|${r.ex_date}`))
    .map((r) => ({
      ...plainEntry, id: `action|${r.symbol}|${r.ex_date}|${r.action_type}|${actionText(r).toLowerCase()}`, date: r.ex_date,
      kind: r.action_type === "dividend" ? "dividends" : "actions", name: r.symbol, text: actionText(r), symbol: r.symbol, href: stockPage(r.symbol),
    }));
  return [...new Map([...trusts, ...others].map((e) => [e.id, e])).values()];
}

export type IpoDates = { slug: string; name: string; board: string; status: string; open_date: string | null; close_date: string | null; allotment_date: string | null; listing_date: string | null; issue_size_crore: number | null };

const IPO_STEPS = [
  { key: "open_date", text: "IPO opens for applications", expected: false },
  { key: "close_date", text: "Last day to apply for the IPO", expected: false },
  { key: "allotment_date", text: "IPO shares are allotted", expected: true },
  { key: "listing_date", text: "Shares start trading", expected: true },
] as const;

export function ipoEntries(ipos: readonly IpoDates[], from: string, to: string): Entry[] {
  return ipos.filter((i) => !/withdrawn|cancel|postpon/i.test(i.status)).flatMap((ipo) => IPO_STEPS.flatMap((step) => {
    const date = ipo[step.key];
    if (!inWindow(date, from, to)) return [];
    return [{ id: `ipo|${ipo.slug}|${step.key}`, date, kind: "ipos" as const, name: ipo.name, text: step.text, symbol: null, rank: ipo.issue_size_crore, estimated: step.expected, href: `/ipo/${encodeURIComponent(ipo.slug)}` }];
  })).sort((a, b) => a.date.localeCompare(b.date));
}

export type LockIn = { slug: string; name: string; issue_size_crore: number | null; half_free_on: string | null; rest_free_on: string | null };

/** Anchor investors buy before an IPO opens and must hold: half their shares for 30 days, the rest for 90. */
export function lockInEntries(rows: readonly LockIn[], from: string, to: string): Entry[] {
  return rows.flatMap((r) => ([["half", r.half_free_on, "Lock-in ends for half of the anchor investors' shares"], ["rest", r.rest_free_on, "Lock-in ends for the rest of the anchor investors' shares"]] as const)
    .flatMap(([part, date, text]) => (inWindow(date, from, to) ? [{ ...plainEntry, id: `lockin|${r.slug}|${part}`, date, kind: "ipos" as const, name: r.name, text, rank: r.issue_size_crore, href: `/ipo/${encodeURIComponent(r.slug)}` }] : [])));
}

export type MaturingBond = { symbol: string; kind: "government" | "state" | "treasury_bill"; issuer: string; coupon: number | null; matures_on: string };

export function bondEntries(bonds: readonly MaturingBond[], from: string, to: string): Entry[] {
  return bonds.filter((b) => inWindow(b.matures_on, from, to)).map((b) => ({
    ...plainEntry, id: `bond|${b.symbol}`, date: b.matures_on, kind: "bonds", name: `${bondName(b)} (${b.symbol})`, text: "Repaid on maturity",
    href: `/bonds/${BOND_SECTIONS.find((s) => s.kind === b.kind)?.slug ?? "government"}`,
  }));
}

export type ForeignResult = { symbol: string; market: string; slug: string; name: string; next_results: string | null; results_estimated: boolean | null; cap_usd: number };

export function worldEntries(stocks: readonly ForeignResult[], from: string, to: string): Entry[] {
  // An Indian company's New York line has its results under "Results" already, with the date the board gave.
  return stocks.filter((s) => !abroadByUs(s.symbol)).flatMap((s) => (inWindow(s.next_results, from, to) ? [{
    id: `world|${s.symbol}`, date: s.next_results, kind: "world" as const, name: s.name, text: `Results, ${marketLabel(s.market)}`,
    symbol: null, rank: s.cap_usd, estimated: s.results_estimated === true, href: stockHref(s),
  }] : []));
}

export function mcxEntries(contracts: readonly { symbol: string; expiry: string }[], from: string, to: string): Entry[] {
  return contracts.filter((c) => inWindow(c.expiry, from, to)).map((c) => ({
    ...plainEntry, id: `mcx|${c.symbol}|${c.expiry}`, date: c.expiry, kind: "expiries", name: mcxName(c.symbol), text: "MCX futures contract expires", href: "/commodities",
  }));
}

export function expiryEntries(from: string, to: string): Entry[] {
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
  return expiryCalendar(from, days).map((e) => ({
    ...plainEntry, id: `fo|${e.exchange}|${e.date}`, date: e.date, kind: "expiries", href: "/fno", rank: 1,
    name: `${e.exchange} ${e.kind} expiry`, text: `Futures and options: ${e.contracts}`,
  }));
}

function centralBankEntries(from: string, to: string): Entry[] {
  return decisionsBetween(from, to).map((d) => ({
    ...plainEntry, id: `eco|bank|${d.date}|${d.bank.short}`, date: d.date, kind: "economy", name: d.bank.bank, text: "Interest rate decision",
    href: `${marketHref(d.bank.slug)}/economy`, estimated: d.tentative === true,
  }));
}

export function economyEntries(from: string, to: string): Entry[] {
  const india: Entry[] = buildCalendar(from, to).filter((e) => e.category === "rbi" || e.category === "mospi" || e.category === "amfi").map((e) => ({
    ...plainEntry, id: `eco|${e.category}|${e.date}|${e.title}`, date: e.date, kind: "economy", href: "/economy/calendar",
    name: e.category === "amfi" ? "AMFI mutual fund monthly data" : e.title,
    text: e.category === "rbi" ? "Interest rate decision" : e.category === "amfi" ? "Published between the 8th and 10th" : e.note ?? "Government statistics release",
    estimated: e.category === "amfi",
  }));
  return [...india, ...centralBankEntries(from, to)];
}

export function holidayEntries(from: string, to: string): Entry[] {
  return HOLIDAYS.filter((h) => inWindow(h.date, from, to)).map((h) => ({
    ...plainEntry, id: `holiday|${h.date}`, date: h.date, kind: "holidays", name: h.name, href: "/holidays",
    text: h.exchanges.includes("MCX") ? `Closed: ${h.exchanges.join(", ")}` : `Closed: ${h.exchanges.join(", ")}. MCX trades in the evening`,
  }));
}

export type CompanyFact = { name: string; cap: number | null };

/** New entries carrying each Indian company's name and market value, where the screener knows it. */
export function withCompanies(entries: readonly Entry[], companies: ReadonlyMap<string, CompanyFact>): Entry[] {
  return entries.map((e) => {
    const fact = e.symbol ? companies.get(e.symbol) : undefined;
    return fact ? { ...e, name: fact.name || e.name, rank: fact.cap && fact.cap > 0 ? fact.cap : null } : e;
  });
}

const bySize = (a: Entry, b: Entry) => (b.rank ?? -1) - (a.rank ?? -1) || a.name.localeCompare(b.name, "en", { numeric: true });

export type Group = { kind: Kind; entries: Entry[] };
export function groupDay(entries: readonly Entry[]): Group[] {
  return KINDS.map((kind) => ({ kind, entries: entries.filter((e) => e.kind === kind).sort(bySize) })).filter((g) => g.entries.length > 0);
}

export function byDate(entries: readonly Entry[]): Map<string, Entry[]> {
  const out = new Map<string, Entry[]>();
  for (const e of [...entries].sort((a, b) => a.date.localeCompare(b.date))) out.set(e.date, [...(out.get(e.date) ?? []), e]);
  return out;
}

export const countLines = (entries: readonly Entry[]): string[] =>
  groupDay(entries).map((g) => `${g.entries.length.toLocaleString("en-IN")} ${COUNT_WORDS[g.kind][g.entries.length === 1 ? 0 : 1]}`);

/** The largest Indian companies with something on, one entry each, for the week-ahead block. */
export const largestNames = (entries: readonly Entry[], count: number): Entry[] =>
  [...new Map(entries.filter((e) => e.symbol && e.rank !== null).sort(bySize).map((e) => [e.symbol, e])).values()].slice(0, count);

export const filterKinds = (entries: readonly Entry[], show: readonly Kind[]): Entry[] =>
  entries.filter((e) => show.length === 0 || show.includes(e.kind));

export const parseShow = (raw: string | null): Kind[] => {
  const asked = (raw ?? "").split(",");
  return KINDS.filter((k) => asked.includes(k));
};
export const showParam = (show: readonly Kind[]): string => show.join(",");

export const closed = (date: string): boolean => !isTradingDay(date);

export function tradingDaysFrom(from: string, count: number): string[] {
  const out: string[] = [];
  for (let d = from; out.length < count; d = addDays(d, 1)) if (isTradingDay(d)) out.push(d);
  return out;
}
