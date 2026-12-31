/** Reads that join the bonds listed on NSE to the companies and trusts that issued them. */
import { supabase } from "@/integrations/supabase/client";
import { bondsOf, tradedFirst, issuerListings, issuerPrefix, latestRatings, type ListingIndex, type Rating, type Security, type Sources } from "@/lib/bond-issuers";
import { withNumbers, type BondRow } from "@/lib/bonds";
import { allPages } from "../../supabase/functions/_shared/paging";
import { nameKey } from "../../supabase/functions/_shared/site-index";

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
/** Keeps a filter list short enough for a URL. */
const CHUNK = 80;
const chunks = <T,>(list: readonly T[]): T[][] => Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK));

async function rows<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

export type Issued = { isin: string; issuer: string; matures_on: string | null; traded_on: string | null };

/** Every company bond's issuer: a few hundred names over some 1,700 bonds, so it is read in pages. */
export const loadIssuers = (): Promise<Issued[]> =>
  allPages<Issued>((from, to) => table("nse_bonds").select("isin,issuer,matures_on,traded_on").eq("kind", "company").order("isin").range(from, to) as never);

/** The listed names behind these issuers, counting every bond that carries each name. */
export async function loadListings(all: readonly Issued[], issuers: readonly string[]): Promise<ListingIndex> {
  const wanted = new Set(issuers.map(nameKey));
  const bonds = all.filter((b) => wanted.has(nameKey(b.issuer)));
  const prefixes = [...new Set(bonds.flatMap((b) => issuerPrefix(b.isin) ?? []))];
  const matching = async (name: string, columns: string) =>
    (await Promise.all(chunks(prefixes).map((some) => rows<Security>(table(name).select(columns).or(some.map((p) => `isin.like.${p}*`).join(",")))))).flat();
  const [securities, profiles, trusts] = await Promise.all([
    matching("nse_securities", "symbol,isin,updated_at"), matching("company_profiles", "symbol,isin"), rows<Sources["trusts"][number]>(table("nse_trusts").select("symbol,isin")),
  ]);
  return issuerListings(bonds, { securities, profiles, trusts });
}

export async function loadRatings(isins: readonly string[]): Promise<Map<string, Rating[]>> {
  const found = await Promise.all(chunks(isins).map((some) => rows<Rating>(table("nse_credit_ratings").select("isin,agency,rating,rating_date,action").in("isin", some))));
  return latestRatings(found.flat());
}

/** The ISIN of a share or a trust's unit, from whichever list has the symbol. */
async function isinOf(symbol: string): Promise<string | null> {
  for (const name of ["nse_securities", "nse_trusts", "company_profiles"]) {
    const [row] = await rows<{ isin: string | null }>(table(name).select("isin").eq("symbol", symbol).limit(1));
    if (row?.isin) return row.isin;
  }
  return null;
}

export type OwnBonds = {
  /** All still to be repaid. */
  total: number;
  /** The most recently traded, then the latest to mature. */
  shown: BondRow[];
  ratings: Map<string, Rating[]>;
  /** The names NSE files them under. */
  issuers: string[];
  /** Other listed names the same issuer names also match: the list does not say which of them owes which bond. */
  shared: string[];
  isTrust: boolean;
};

const COLUMNS = "isin,symbol,kind,issuer,coupon,face_value,paid_up,listed_on,matures_on,outstanding,price,prev_close,change_pct,volume,value,traded_on";

/** A company's or trust's own listed bonds, or null when it has none. Most have none, which two or three reads settle. */
export async function loadOwnBonds(symbol: string, today: string, limit: number): Promise<OwnBonds | null> {
  const prefix = issuerPrefix(await isinOf(symbol));
  if (!prefix) return null;
  const first = await rows<{ issuer: string }>(table("nse_bonds").select("issuer").eq("kind", "company").like("isin", `${prefix}%`));
  if (first.length === 0) return null;
  const all = await loadIssuers();
  const index = await loadListings(all, first.map((b) => b.issuer));
  const own = bondsOf(all, index, symbol, today);
  if (own.length === 0) return null;
  const isins = tradedFirst(own).slice(0, limit).map((b) => b.isin);
  const [details, ratings] = await Promise.all([rows<object>(table("nse_bonds").select(COLUMNS).in("isin", isins)), loadRatings(isins)]);
  const byIsin = new Map(details.map((r) => withNumbers<BondRow>(r)).map((b) => [b.isin, b]));
  const listings = own.flatMap((b) => index.get(nameKey(b.issuer)) ?? []);
  return {
    total: own.length,
    shown: isins.flatMap((isin) => byIsin.get(isin) ?? []),
    ratings,
    issuers: [...new Map(own.map((b) => [nameKey(b.issuer), b.issuer])).values()],
    shared: [...new Set(listings.map((l) => l.symbol))].filter((s) => s !== symbol),
    isTrust: listings.some((l) => l.symbol === symbol && l.kind === "trust"),
  };
}
