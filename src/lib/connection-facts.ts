/** The sentences under each linked company, one builder for each kind of record. Pure. */
import { companyRef, isOrganisation, type ConnectionInput, type Found, type LinkType } from "@/lib/connections";
import type { StoredEvent } from "@/lib/company-events";
import { dealtAmount, linkHref } from "@/lib/company-links";
import { partyPath, normalizePartyName } from "@/lib/deal-parties";
import { directorPath } from "@/lib/directors";
import { filedDay } from "@/lib/filing-facts";
import { shortRupees } from "@/lib/stock-disclosures";
import type { RelatedPartyLink } from "../../supabase/functions/_shared/filing-links";
import { groupRole, type GroupRole } from "../../supabase/functions/_shared/filing-group";
import { countedOrders } from "../../supabase/functions/_shared/order-rules";

const ORDERS_SHOWN = 3;
const FIRMS_SHOWN = 6;

const ROLE_WORDS: Record<GroupRole, string> = { parent: "parent company", subsidiary: "subsidiary", associate: "associate", joint_venture: "joint venture" };
/** What the filer is to us, read the other way: whoever calls this company its parent is its subsidiary. */
const TURNED: Partial<Record<GroupRole, GroupRole>> = { parent: "subsidiary", subsidiary: "parent", joint_venture: "joint_venture" };
const filing = (url: string | null) => ({ label: "The filing at NSE", url });

/** One sentence for the money, one link type for the group role the filing states. */
function fromLink(input: ConnectionInput, link: RelatedPartyLink, byOther: boolean): Found[] {
  const who = byOther
    ? companyRef(input.names, link.filer_name, link.filer)
    : companyRef(input.names, link.target_name, link.target_kind === "stock" ? link.target : null, link.target_kind === "stock" ? null : linkHref("unlisted", link.target));
  const weight = dealtAmount(link);
  const money = link.deals.map((d) => `${d.type} ${shortRupees(d.amount)}`).join("; ");
  const day = filedDay(link.period_end);
  const text = byOther ? `In its filing for the half-year to ${day}:` : `In this company's filing for the half-year to ${day}:`;
  const subsidiary = link.by_subsidiary ? [byOther ? "A subsidiary of that company made these dealings." : "A subsidiary of this company made these dealings."] : [];
  const stated = link.by_subsidiary ? null : groupRole(link.relationship);
  const role = stated && (byOther ? TURNED[stated] : stated);
  const roleFact: Found[] = role
    ? [{ who, weight, fact: { type: role, source: filing(link.source_url), text: byOther ? `Its filing for the half-year to ${day} shows it as this company's ${ROLE_WORDS[role]}.` : `This company's filing for the half-year to ${day} names it as its ${ROLE_WORDS[role]}.` } }]
    : [];
  return [...roleFact, { who, weight, fact: { type: "dealing", source: filing(link.source_url), text, more: [`${money}.`, ...subsidiary] } }];
}

function fromGroup(input: ConnectionInput): Found[] {
  return input.group.map((m) => {
    const pct = m.pct?.toLocaleString("en-IN", { maximumFractionDigits: 2 });
    // For a parent the report gives its stake in this company; for the rest, this company's stake in them.
    const stake = pct === undefined ? "" : m.role === "parent" ? ` (it holds ${pct}% of this company)` : ` (${pct}% held)`;
    return {
      who: companyRef(input.names, m.name, null), weight: m.pct ?? 0,
      fact: { type: m.role, source: m.source, text: `Named as its ${ROLE_WORDS[m.role]}${stake} for the period to ${filedDay(m.period_end)}.` },
    };
  });
}

function fromForeignParent({ foreignParent: p }: ConnectionInput): Found[] {
  if (!p) return [];
  return [{
    who: { name: p.filedAs, symbol: null, href: p.href }, weight: Number.MAX_SAFE_INTEGER,
    fact: { type: "parent", source: filing(p.filing), text: `Parent company listed abroad, named in the filing for the half-year to ${filedDay(p.periodEnd)}.` },
  }];
}

type Notice = { event: StoredEvent; name: string; symbol: string | null; type: LinkType };

/** An order won names the customer. A notice of an order placed is filed both ways round, so it gets no direction. */
function notices({ self, events }: ConnectionInput): Notice[] {
  const counted = (list: StoredEvent[]) => countedOrders(list.filter((e) => (e.kind === "order" || e.kind === "order_given") && !e.is_update));
  const own = counted(events.own).flatMap((e): Notice[] =>
    e.party && e.party_symbol !== self.symbol ? [{ event: e, name: e.party, symbol: e.party_symbol, type: e.kind === "order" ? "customer" : "order" }] : []);
  const naming = counted(events.naming).flatMap((e): Notice[] =>
    e.symbol !== self.symbol ? [{ event: e, name: e.company ?? e.symbol, symbol: e.symbol, type: e.kind === "order" ? "supplier" : "order" }] : []);
  return [...own, ...naming].sort((a, b) => b.event.event_date.localeCompare(a.event.event_date));
}

function noticeText({ event, type }: Notice): string {
  const day = filedDay(event.event_date);
  if (type === "customer") return `Customer: this company announced an order from it on ${day}.`;
  if (type === "supplier") return `Supplier: it announced an order from this company on ${day}.`;
  return `An order notice dated ${day} names both companies.`;
}

function fromEvents(input: ConnectionInput): Found[] {
  const seen = new Map<string, number>();
  return notices(input).flatMap((n): Found[] => {
    const who = companyRef(input.names, n.name, n.symbol);
    if (!who.symbol && !isOrganisation(n.name)) return [];
    const key = `${who.symbol ?? who.name}|${n.type}`;
    const times = (seen.get(key) ?? 0) + 1;
    seen.set(key, times);
    if (times > ORDERS_SHOWN) return [];
    return [{ who, weight: n.event.amount ?? 0, fact: { type: n.type, text: noticeText(n), more: n.event.amount === null ? [] : [shortRupees(n.event.amount)], source: { label: "The notice", url: n.event.source_url } } }];
  });
}

function fromBoard(input: ConnectionInput): Found[] {
  return input.board.flatMap((d) => d.symbols.flatMap((symbol): Found[] => {
    const name = input.names.bySymbol.get(symbol);
    if (!name) return [];
    const person = { name: d.name, href: d.slug ? directorPath(d.slug) : "/directors" };
    return [{ who: companyRef(input.names, name, symbol), weight: 0, fact: { type: "director", text: "Director on both boards:", person, source: d.source } }];
  }));
}

/** Firms only, newest first: one entry each with its latest buy and latest sale. */
function fromDeals(input: ConnectionInput): Found[] {
  const newest = [...input.deals].sort((a, b) => b.trade_date.localeCompare(a.trade_date));
  const firms = new Map<string, typeof newest>();
  for (const d of newest) {
    if (!d.client || !d.side || d.quantity === null || d.kind === "short" || !isOrganisation(d.client)) continue;
    const key = normalizePartyName(d.client);
    const known = firms.get(key) ?? [];
    if (known.some((k) => k.side === d.side)) continue;
    if (known.length === 0 && firms.size >= FIRMS_SHOWN) continue;
    firms.set(key, [...known, d]);
  }
  return [...firms.values()].flatMap((deals) => deals.map((d): Found => ({
    who: { name: d.client!, symbol: null, href: partyPath(d.client!) }, weight: Date.parse(d.trade_date),
    fact: {
      type: "investor", source: { label: "NSE bulk and block deals", url: null },
      text: `${d.side === "buy" ? "Bought" : "Sold"} ${d.quantity!.toLocaleString("en-IN")} shares in a ${d.kind} deal on ${filedDay(d.trade_date)}.`,
    },
  })));
}

export const factsFor = (input: ConnectionInput): Found[] => [
  ...fromForeignParent(input),
  // Before the filings' own wording, so a role stated twice keeps the line with the share held.
  ...fromGroup(input),
  ...input.links.named.flatMap((l) => fromLink(input, l, false)),
  ...input.links.namedBy.flatMap((l) => fromLink(input, l, true)),
  ...fromEvents(input),
  ...fromBoard(input),
  ...fromDeals(input),
];
