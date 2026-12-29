/**
 * The /markets/<slug> mover lists. Each reads one market_snapshots kind written by
 * sync-market-data's "movers" dataset. scripts/lib/market-list-routes.mjs lists the
 * same slugs for the sitemap and prerender (src/test/market-movers.test.ts checks).
 */
export type MoverColumn = "volume" | "value" | "volume_vs_week";

import { firstInWindow, istDay, signedPct } from "@/lib/seo-title";

export type MoverListConfig = {
  slug: string;
  kind: string;
  /** Short name for the list switcher. */
  label: string;
  title: string;
  /** The page <title>: what a searcher types, under 60 characters. */
  seoTitle: string;
  /** Opens the meta description: "Top NSE gainers on 19 Dec: ...". */
  lead: string;
  description: string;
  columns: MoverColumn[];
};

export const MOVER_LISTS: MoverListConfig[] = [
  {
    slug: "top-gainers", kind: "gainers", label: "Top gainers", title: "Top gainers on NSE today",
    seoTitle: "Top Gainers Today: NSE Stocks Rising the Most", lead: "Top NSE gainers",
    description: "The 20 NSE stocks with the largest percentage rise today, with price, volume and traded value.",
    columns: ["volume", "value"],
  },
  {
    slug: "top-losers", kind: "losers", label: "Top losers", title: "Top losers on NSE today",
    seoTitle: "Top Losers Today: NSE Stocks Falling the Most", lead: "Top NSE losers",
    description: "The 20 NSE stocks with the largest percentage fall today, with price, volume and traded value.",
    columns: ["volume", "value"],
  },
  {
    slug: "most-active", kind: "most_active_value", label: "Most active", title: "Most active stocks on NSE by value",
    seoTitle: "Most Active Stocks Today: NSE by Traded Value", lead: "Most active NSE stocks by value",
    description: "The NSE stocks with the highest traded value today, the rupee amount that changed hands.",
    columns: ["volume", "value"],
  },
  {
    slug: "volume-shockers", kind: "volume_gainers", label: "Volume shockers", title: "Volume shockers on NSE today",
    seoTitle: "Volume Shockers Today: NSE Stocks With Volume Spikes", lead: "NSE volume shockers",
    description: "NSE stocks trading far more shares than usual today, measured against NSE's one-week average. That average counts the day itself, so the figure stays below 5 times.",
    columns: ["volume", "volume_vs_week", "value"],
  },
  {
    slug: "52-week-high", kind: "week52_high", label: "New 52-week highs", title: "Stocks at a new 52-week high today",
    seoTitle: "52-Week High Stocks Today: NSE Stocks at New Highs", lead: "NSE stocks at a 52-week high",
    description: "NSE stocks that traded above their highest price of the past year today.",
    columns: [],
  },
  {
    slug: "52-week-low", kind: "week52_low", label: "New 52-week lows", title: "Stocks at a new 52-week low today",
    seoTitle: "52-Week Low Stocks Today: NSE Stocks at New Lows", lead: "NSE stocks at a 52-week low",
    description: "NSE stocks that traded below their lowest price of the past year today.",
    columns: [],
  },
  {
    slug: "upper-circuit", kind: "upper_circuit", label: "Upper circuit", title: "Stocks that hit the upper circuit today",
    seoTitle: "Upper Circuit Stocks Today: NSE Stocks at the Limit", lead: "NSE stocks at the upper circuit",
    description: "NSE stocks that touched the top of their daily price band today, where the exchange stops the price rising further.",
    columns: ["volume", "value"],
  },
  {
    slug: "lower-circuit", kind: "lower_circuit", label: "Lower circuit", title: "Stocks that hit the lower circuit today",
    seoTitle: "Lower Circuit Stocks Today: NSE Stocks at the Limit", lead: "NSE stocks at the lower circuit",
    description: "NSE stocks that touched the bottom of their daily price band today, where the exchange stops the price falling further.",
    columns: ["volume", "value"],
  },
];

export const moverList = (slug: string | undefined): MoverListConfig | undefined =>
  MOVER_LISTS.find((list) => list.slug === slug);

type MoverFigures = { volume?: number | null; value_cr?: number | null; volume_vs_week?: number | null };
const FIGURE: Record<MoverColumn, keyof MoverFigures> = { volume: "volume", value: "value_cr", volume_vs_week: "volume_vs_week" };

/** The configured columns minus any that fewer than half the rows have a figure for, so a table never shows a column of dashes. */
export const columnsWithData = (columns: MoverColumn[], movers: MoverFigures[]): MoverColumn[] =>
  columns.filter((c) => {
    const filled = movers.filter((m) => m[FIGURE[c]] != null).length;
    return filled > 0 && filled * 2 >= movers.length;
  });

/** The list's intro, without the volume and value promise when the data carries none. */
export const moverDescription = (list: Pick<MoverListConfig, "description" | "columns">, movers: MoverFigures[]): string =>
  movers.length > 0 && columnsWithData(list.columns, movers).length === 0
    ? list.description.replace(/ and traded value\./, ".").replace(/price, volume/, "price and change")
    : list.description;

/** "28 Sep 2026, 4:00 pm" in IST, whatever the visitor's clock. */
export const istDateTime = (iso: string | null): string | null =>
  iso
    ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
    : null;

/**
 * Meta description from the list's first three rows, so each day's page says
 * what moved. Null (keep the static description) unless three rows carry a
 * change and the result sits in the 110-160 window.
 */
export function moverMetaDescription(
  list: Pick<MoverListConfig, "lead" | "columns" | "slug">,
  movers: ({ symbol: string; change_pct: number | null } & MoverFigures)[],
  asOf: string | null,
): string | null {
  const day = istDay(asOf);
  const top = movers.filter((m) => m.change_pct !== null).slice(0, 3);
  if (!day || top.length < 3) return null;
  const rows = top.map((m) => `${m.symbol} ${signedPct(m.change_pct!)}`).join(", ");
  const withFigures = columnsWithData(list.columns, movers).includes("value");
  const tail = !withFigures ? "Price and change for each stock."
    : list.slug === "top-gainers" || list.slug === "top-losers"
    ? "Price, volume and traded value for the top 20."
    : list.columns.includes("value") ? "Price, volume and traded value for each stock." : "Price and change for each stock.";
  return firstInWindow([`${list.lead} on ${day}: ${rows}. ${tail}`, `${list.lead} on ${day}: ${rows}. Price, change and the full list.`]);
}
