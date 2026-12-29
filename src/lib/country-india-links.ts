/** What ties a country's page to India: parents of Indian listed companies, and orders its buyers placed. */
import { supabase } from "@/integrations/supabase/client";
import { EVENT_FIELDS, loadEventsSince, type StoredEvent } from "@/lib/company-events";
import { FOREIGN_PARENTS } from "@/data/foreign-parents";
import { allPages } from "../../supabase/functions/_shared/paging";
import { countedOrders } from "../../supabase/functions/_shared/order-rules";

/**
 * Country names as filed, lower case, to our page. Exact names only: a region, a list of
 * places or a country without a page stays unmapped. Checked against company_events on 30 Dec 2026.
 */
const SLUGS: Record<string, string> = Object.fromEntries(
  Object.entries({
    us: ["united states", "united states of america", "united states of america (usa)", "usa"],
    uk: ["united kingdom", "great britain"], uae: ["united arab emirates", "uae", "dubai", "abu dhabi"],
    "saudi-arabia": ["saudi arabia"], singapore: ["singapore"], japan: ["japan"], "hong-kong": ["hong kong"], china: ["china"],
    "south-korea": ["south korea"], taiwan: ["taiwan"], australia: ["australia"], canada: ["canada"], germany: ["germany"], france: ["france"],
    europe: ["europe"], switzerland: ["switzerland"], italy: ["italy"], spain: ["spain"], netherlands: ["netherlands"], sweden: ["sweden"],
    denmark: ["denmark"], norway: ["norway"], turkey: ["turkey", "türkiye"], brazil: ["brazil"], mexico: ["mexico"], indonesia: ["indonesia"],
    malaysia: ["malaysia"], thailand: ["thailand"], "new-zealand": ["new zealand"], israel: ["israel"], "south-africa": ["south africa"],
  }).flatMap(([slug, names]) => names.map((name) => [name, slug])),
);

export const slugOfCountry = (country: string | null): string | null => {
  const key = country?.trim().toLowerCase() ?? "";
  return Object.hasOwn(SLUGS, key) ? SLUGS[key] : null;
};

export const parentsIn = (slug: string) => FOREIGN_PARENTS.filter((p) => p.href.startsWith(`/global-markets/${slug}/`));

/** Orders from buyers in a country, each at its first notice. Pass every order of the companies concerned. */
export function countryOrders(orders: readonly StoredEvent[], slug: string): StoredEvent[] {
  return countedOrders(orders.filter((o) => o.kind === "order" && !o.is_update))
    .filter((o) => o.abroad === true && slugOfCountry(o.country) === slug)
    .sort((a, b) => b.filed_at.localeCompare(a.filed_at) || a.event_key.localeCompare(b.event_key));
}

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
const orderPages = (narrow: (q: ReturnType<typeof baseOrders>) => ReturnType<typeof baseOrders>) =>
  allPages<StoredEvent>((from, to) => narrow(baseOrders()).order("event_key").range(from, to) as unknown as Page<StoredEvent>);
const baseOrders = () => table("company_events").select(EVENT_FIELDS).eq("kind", "order").eq("is_update", false);

export type CountryOrders = { orders: StoredEvent[]; since: string | null };

/** Read from company_events itself, so it needs no view. */
export async function loadCountryOrders(slug: string): Promise<CountryOrders> {
  const abroad = await orderPages((q) => q.eq("abroad", true));
  const symbols = [...new Set(abroad.filter((o) => slugOfCountry(o.country) === slug).map((o) => o.symbol))];
  if (symbols.length === 0) return { orders: [], since: null };
  // Every order of those companies: a repeat is only seen beside the first notice, which may name no country.
  const [all, since] = await Promise.all([orderPages((q) => q.in("symbol", symbols)), loadEventsSince()]);
  return { orders: countryOrders(all, slug), since };
}

export type Holding = { pct: number; quarterEnd: string; filing: string | null };
type HoldingRow = { symbol: string; quarter_end: string; promoter_pct: number | null; xbrl_url: string | null };

/** The latest promoter holding each company filed. The parent is one of the promoters, perhaps not the only one. */
export async function loadHoldings(symbols: readonly string[]): Promise<Map<string, Holding>> {
  const rows = await allPages<HoldingRow>((from, to) => table("nse_shareholding_filings").select("symbol,quarter_end,promoter_pct,xbrl_url")
    .in("symbol", [...symbols]).order("quarter_end", { ascending: false }).order("symbol").range(from, to) as unknown as Page<HoldingRow>);
  // Oldest first into the map, so the newest quarter wins.
  return new Map([...rows].reverse().flatMap((r) => (r.promoter_pct === null ? [] : [[r.symbol, { pct: Number(r.promoter_pct), quarterEnd: r.quarter_end, filing: r.xbrl_url }] as const])));
}
