// Prices for the market pages under /global-markets, from Yahoo's public endpoints.
//
//   {"market":"us"}                    one page's rows, its rupee rate, and the Treasury curve for bonds
//   {"chart":"^GSPC","range":"5y"}     one instrument's or listed company's closes
//   {"rates":true}                     the converter's live currency rates
//
// Only what _shared/market-catalog.ts, _shared/currency-list.ts and the
// world_stocks table name is served, so this cannot be used as an open quote
// proxy. Answers are kept in memory; nothing is stored.
import { createClient } from "npm:@supabase/supabase-js@2";
import { catalogItem, marketBySlug, marketItems, type Market } from "../_shared/market-catalog.ts";
import { EVERY_DAY_SESSIONS, liveRates, marketRow, quotedAt, rupeeRate, treasuryCurve, type FxSeries, type MarketBoard, type TreasuryCurve } from "../_shared/market-board.ts";
import { CURRENCIES } from "../_shared/currency-list.ts";
import { chartPoints, fxSymbol, inOneUnit, withoutSpikes } from "../_shared/world-markets.ts";
import { fetchCharts, YAHOO_UA } from "../_shared/yahoo-batch.ts";
import { readJsonObject } from "../_shared/request-body.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MINUTE = 60_000;
const MARKET_CACHE_MS = 5 * MINUTE;
const CHART_CACHE_MS = 60 * MINUTE;
const RATES_CACHE_MS = MINUTE;
/** A refresh that comes back mostly empty does not replace a fuller answer this recent. */
const KEEP_FULLER_MS = 24 * 60 * MINUTE;
/** Answers held at once; the oldest goes first. Every market plus the charts people open, a few kB each. */
const MAX_KEPT = 300;

/** Chart ranges a page offers, and the bar size for each. */
const CHART_INTERVALS: Record<string, string> = { "1y": "1d", "5y": "1wk", "10y": "1mo" };
const USD_INR = "INR=X";
const treasuryCsvUrl = (year: number) =>
  `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${year}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${year}&page&_format=csv`;

async function fetchTreasuryCsv(year: number): Promise<string> {
  try {
    const res = await fetch(treasuryCsvUrl(year), { headers: { "User-Agent": YAHOO_UA }, signal: AbortSignal.timeout(12_000) });
    if (!res.ok) { await res.body?.cancel(); return ""; }
    return await res.text();
  } catch (err) {
    console.warn(`treasury curve ${year}:`, err instanceof Error ? err.message : String(err));
    return "";
  }
}

/** This year's and last year's par yields: enough for a year-ago comparison, and for early January. */
async function fetchCurve(): Promise<TreasuryCurve | null> {
  const year = new Date().getUTCFullYear();
  return treasuryCurve(await Promise.all([fetchTreasuryCsv(year - 1), fetchTreasuryCsv(year)]));
}

async function buildMarket(market: Market): Promise<MarketBoard> {
  const items = marketItems(market);
  const [charts, curve] = await Promise.all([
    fetchCharts(items.map((i) => i.symbol), "1y"),
    market.slug === "bonds" ? fetchCurve() : Promise.resolve(null),
  ]);

  // Rupee returns need USD/INR and the dollar rate of every currency quoted on
  // the page. Currency and bond pages have no rupee view.
  const withRupees = market.type === "country" || marketItems(market).some((i) => (i.kind ?? "price") === "price");
  const currencyOf = new Map(items.map((i) => [i.symbol, i.currency ?? chartPoints(charts.get(i.symbol)).currency]));
  const quotedIn = [market.currency ?? null, ...currencyOf.values()].map(fxSymbol).filter((s): s is string => s !== null);
  const fxCharts = withRupees ? await fetchCharts([USD_INR, ...quotedIn], "1y") : new Map<string, unknown>();
  const usdInr = chartPoints(fxCharts.get(USD_INR)).points;
  /** Null when the currency or its rate is unknown: a guess would show another currency's return. */
  const fxFor = (currency: string | null): FxSeries | null => {
    if (!currency || usdInr.length === 0) return null;
    const symbol = fxSymbol(currency);
    if (symbol === null) return { unitsPerDollar: null, usdInr };
    const unitsPerDollar = chartPoints(fxCharts.get(symbol)).points;
    return unitsPerDollar.length > 0 ? { unitsPerDollar, usdInr } : null;
  };

  const sessions = market.everyDay ? EVERY_DAY_SESSIONS : undefined;
  const rows = items.map((item) => marketRow(item, charts.get(item.symbol), fxFor(currencyOf.get(item.symbol) ?? null), Date.now(), sessions));
  const home = market.currency ? fxFor(market.currency) : null;
  // Company quotes only: a country fund in New York or a futures contract trades on the exchange's holidays.
  const companies = market.groups.find((g) => g.id === "companies")?.items ?? [];
  const quotes = companies.map((i) => quotedAt(charts.get(i.symbol))).filter((q): q is string => q !== null).sort();
  return {
    slug: market.slug,
    generated_at: new Date().toISOString(),
    quoted_at: quotes[quotes.length - 1] ?? null,
    rows: rows.filter((r) => r !== null),
    currency: market.currency && home ? rupeeRate(market.currency, home.unitsPerDollar, home.usdInr) : null,
    curve,
    failed: items.filter((_, i) => rows[i] === null).map((i) => i.symbol),
  };
}

type Answer = { at: number; size: number; body: string };
const kept = new Map<string, Answer>();
const inFlight = new Map<string, Promise<Answer>>();

/** One answer per key for `ttl`, with one refresh at a time however many readers ask. */
async function answerFor(key: string, ttl: number, make: () => Promise<{ size: number; payload: object }>): Promise<Answer> {
  const had = kept.get(key);
  if (had && Date.now() - had.at < ttl) return had;
  const running = inFlight.get(key);
  if (running) return await running;
  const refresh = make().then(({ size, payload }) => {
    if (had && size * 2 < had.size && Date.now() - had.at < KEEP_FULLER_MS) return had;
    const answer = { at: Date.now(), size, body: JSON.stringify({ success: size > 0, ...payload }) };
    if (size > 0) {
      kept.delete(key);
      kept.set(key, answer);
      if (kept.size > MAX_KEPT) kept.delete([...kept.keys()][0]);
    }
    return answer;
  }).finally(() => inFlight.delete(key));
  inFlight.set(key, refresh);
  return await refresh;
}

/** Letters, digits and the marks exchanges use: "BRK-B", "0700.HK", "NOVO-B.CO". */
const SYMBOL = /^[A-Z0-9][A-Z0-9.&-]{0,19}$/;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
/** Symbols already looked up, so a chart's ranges ask the table once. Only the ones it holds, so strangers cannot fill it. */
const listedSymbols = new Set<string>();

/** Whether a symbol is one of the companies on the screener, which have pages of their own. */
async function isListed(symbol: unknown): Promise<boolean> {
  if (typeof symbol !== "string" || !SYMBOL.test(symbol)) return false;
  if (listedSymbols.has(symbol)) return true;
  const { data, error } = await db.from("world_stocks").select("symbol").eq("symbol", symbol).maybeSingle();
  if (error) throw new Error(`world_stocks: ${error.message}`);
  if (data) listedSymbols.add(symbol);
  return data !== null;
}

const respond = (body: string, status: number, maxAge: number) => new Response(body, {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": maxAge > 0 ? `public, max-age=${maxAge}` : "no-store" },
});
const refuse = (error: string, status: number) => respond(JSON.stringify({ success: false, error }), status, 0);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const asked = await readJsonObject<{ market: unknown; chart: unknown; range: unknown; rates: unknown }>(req);

    if (asked.rates === true) {
      const answer = await answerFor("rates", RATES_CACHE_MS, async () => {
        const symbols = CURRENCIES.map((c) => fxSymbol(c.code)).filter((s): s is string => s !== null);
        const rates = liveRates(await fetchCharts(symbols, "1d"));
        // The dollar is always there, so one entry means nothing answered.
        return { size: Object.keys(rates).length - 1, payload: { generated_at: new Date().toISOString(), rates } };
      });
      return respond(answer.body, 200, 30);
    }

    if (asked.chart !== undefined) {
      const symbol = catalogItem(asked.chart)?.symbol ?? ((await isListed(asked.chart)) ? (asked.chart as string) : null);
      if (!symbol) return refuse("Unknown symbol", 400);
      const range = typeof asked.range === "string" && Object.hasOwn(CHART_INTERVALS, asked.range) ? asked.range : "1y";
      const answer = await answerFor(`chart:${symbol}:${range}`, CHART_CACHE_MS, async () => {
        const charts = await fetchCharts([symbol], range, CHART_INTERVALS[range]);
        const points = inOneUnit(chartPoints(charts.get(symbol)).points);
        const closes = (CHART_INTERVALS[range] === "1d" ? withoutSpikes(points) : points).map((p) => [p.date, p.close]);
        return { size: closes.length, payload: { symbol, range, closes } };
      });
      return respond(answer.body, 200, 300);
    }

    const market = marketBySlug(asked.market);
    if (!market) return refuse("Unknown market", 400);
    const answer = await answerFor(`market:${market.slug}`, MARKET_CACHE_MS, async () => {
      const board = await buildMarket(market);
      return { size: board.rows.length, payload: board };
    });
    return respond(answer.body, 200, 60);
  } catch (error) {
    console.error("fetch-market failed:", error);
    return refuse("Market prices are unavailable", 500);
  }
});
