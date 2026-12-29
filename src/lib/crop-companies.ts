/**
 * Listed companies that work with a crop: by BSE's classification where it names the crop,
 * else by the company's own yearly report. A list of who is in the line, never an effect of a price.
 */
import { supabase } from "@/integrations/supabase/client";
import { COTTON, RICE, type Reviewed } from "@/data/crop-reviewed";
import { istDay } from "@/lib/ist";
import { priceSession } from "@/lib/price-session";
import { instrumentPath } from "@/lib/market-pages";

export type Crop = {
  id: string; title: string; how: string;
  /** BSE sub-industry, or a reviewed list. */
  line?: string; reviewed?: Reviewed[];
  futures: { symbol: string; label: string }[];
  /** Covered by the world crops page. */
  world?: true;
};

export const CROPS: Crop[] = [
  { id: "sugarcane", title: "Sugarcane: sugar companies", how: "Companies BSE classifies under Sugar.", line: "Sugar", futures: [{ symbol: "SB=F", label: "World sugar futures" }] },
  { id: "cotton", title: "Cotton: spinners and textile makers", how: "Companies whose own yearly report names cotton. Some also use other fibres. This is not every cotton company.", reviewed: COTTON, futures: [{ symbol: "CT=F", label: "World cotton futures" }], world: true },
  { id: "rice", title: "Rice: millers and rice sellers", how: "Companies whose own yearly report names rice. This is not every rice company.", reviewed: RICE, futures: [{ symbol: "ZR=F", label: "US rice futures" }], world: true },
  { id: "oilseeds", title: "Oilseeds: edible oil companies", how: "Companies BSE classifies under Edible Oil.", line: "Edible Oil", futures: [{ symbol: "ZS=F", label: "World soybean futures" }], world: true },
  { id: "tea-coffee", title: "Tea and coffee companies", how: "Companies BSE classifies under Tea & Coffee.", line: "Tea & Coffee", futures: [{ symbol: "KC=F", label: "World coffee futures" }] },
];

export const futuresLinks = (crop: Crop) => crop.futures.flatMap((f) => {
  const href = instrumentPath(f.symbol);
  return href ? [{ href, label: f.label }] : [];
});

/** `cap` in ₹ crore, `price` in ₹. */
export type CropCompany = { symbol: string; name: string; cap: number | null; capDay: string | null; price: number | null; priceDay: string | null; says: string | null; report: string | null; year: string | null };
export type CropGroup = Crop & { companies: CropCompany[] };

type Row = Record<string, unknown>;
export type CropRows = { profiles: Row[]; lite: Row[]; screener: Row[]; names: Row[] };

const positive = (v: unknown): number | null => (Number(v) > 0 ? Number(v) : null);
const day = (v: unknown): string | null => (typeof v === "string" && v ? istDay(v) : null);
/** A market value is worked out from a price, so it carries that price's trading day, not the day it was fetched. */
const session = (v: unknown): string | null => (typeof v === "string" && v ? priceSession(v) : null);
const bySymbol = (rows: Row[]) => new Map(rows.map((r) => [String(r.symbol), r]));
const FEWEST = 2;

export function cropGroups({ profiles, lite, screener, names }: CropRows): CropGroup[] {
  const [liteBy, screenerBy, nameBy] = [bySymbol(lite), bySymbol(screener), bySymbol(names)];
  const company = (symbol: string, from?: Reviewed): CropCompany => {
    const l = liteBy.get(symbol), s = screenerBy.get(symbol);
    // The share page shows the screener's market value, so it comes first here too.
    const screenerCap = positive(s?.market_cap), liteCap = positive(l?.market_cap_cr);
    const price = positive(l?.close);
    return {
      symbol, // The exchange's list has the current name; the screener can still carry an old one.
      name: String(nameBy.get(symbol)?.name ?? s?.name ?? symbol),
      cap: screenerCap ?? liteCap, capDay: screenerCap !== null ? session(s?.updated_at) : liteCap !== null ? session(l?.fundamentals_as_of) : null,
      price, priceDay: price === null ? null : day(l?.trade_date),
      says: from?.says ?? null, report: from?.report ?? null, year: from?.year ?? null,
    };
  };
  return CROPS.flatMap((crop) => {
    const members = crop.line
      ? profiles.filter((p) => p.sub_industry === crop.line).map((p) => company(String(p.symbol)))
      : (crop.reviewed ?? []).filter((r) => nameBy.has(r.symbol) || screenerBy.has(r.symbol)).map((r) => company(r.symbol, r));
    if (members.length < FEWEST) return [];
    return [{ ...crop, companies: [...members].sort((a, b) => (b.cap ?? -1) - (a.cap ?? -1) || a.symbol.localeCompare(b.symbol)) }];
  });
}

type Answer = PromiseLike<{ data: Row[] | null; error: { message: string } | null }>;
const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
async function rows(query: unknown): Promise<Row[]> {
  const { data, error } = await (query as Answer);
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** A few lines of a few dozen companies each, far under PostgREST's 1,000 rows. */
export async function loadCropGroups(): Promise<CropGroup[]> {
  const profiles = await rows(table("company_profiles").select("symbol,sub_industry").in("sub_industry", CROPS.flatMap((c) => c.line ?? [])).order("symbol"));
  const symbols = [...new Set([...profiles.map((p) => String(p.symbol)), ...CROPS.flatMap((c) => c.reviewed?.map((r) => r.symbol) ?? [])])];
  const [lite, screener, names] = await Promise.all([
    rows(table("stock_lite_metrics").select("symbol,close,trade_date,market_cap_cr,fundamentals_as_of").in("symbol", symbols)),
    rows(table("screener_stocks").select("symbol,name,market_cap,updated_at").in("symbol", symbols)),
    rows(table("nse_securities").select("symbol,name").in("symbol", symbols)),
  ]);
  return cropGroups({ profiles, lite, screener, names });
}
