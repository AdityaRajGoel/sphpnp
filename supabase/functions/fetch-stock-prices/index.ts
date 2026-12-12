import { nseMarketStatus } from "../_shared/market-holidays.ts";
import { dailyQuote } from "../_shared/yahoo-daily-quote.ts";
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const INDEX_SYMBOLS = [
  { symbol: "^NSEI", name: "NIFTY 50", key: "NIFTY" },
  { symbol: "^BSESN", name: "SENSEX", key: "SENSEX" },
  { symbol: "^NSEBANK", name: "BANK NIFTY", key: "BANKNIFTY" },
  { symbol: "^CNXIT", name: "NIFTY IT", key: "NIFTYIT" },
  { symbol: "^CNXFIN", name: "NIFTY FIN", key: "NIFTYFIN" },
];

const STOCK_SYMBOLS = [
  { symbol: "RELIANCE.NS", name: "RELIANCE" },
  { symbol: "TCS.NS", name: "TCS" },
  { symbol: "HDFCBANK.NS", name: "HDFC BANK" },
  { symbol: "INFY.NS", name: "INFOSYS" },
  { symbol: "ICICIBANK.NS", name: "ICICI BANK" },
  { symbol: "ITC.NS", name: "ITC" },
  { symbol: "BAJFINANCE.NS", name: "BAJAJ FIN" },
  { symbol: "TMPV.NS", name: "TATA MOTORS PV" },
  { symbol: "SBIN.NS", name: "SBI" },
  { symbol: "BHARTIARTL.NS", name: "BHARTI AIRTEL" },
  { symbol: "WIPRO.NS", name: "WIPRO" },
  { symbol: "HCLTECH.NS", name: "HCL TECH" },
  { symbol: "TATASTEEL.NS", name: "TATA STEEL" },
  { symbol: "ADANIENT.NS", name: "ADANI ENT" },
  { symbol: "LT.NS", name: "L&T" },
];

const MARKET_SYMBOLS = [
  { symbol: "TATAPOWER.NS", name: "TATA POWER" },
  { symbol: "ADANIGREEN.NS", name: "ADANI GREEN" },
  { symbol: "ETERNAL.NS", name: "ETERNAL" },
  { symbol: "BAJFINANCE.NS", name: "BAJAJ FIN" },
  { symbol: "HDFCBANK.NS", name: "HDFC BANK" },
  { symbol: "WIPRO.NS", name: "WIPRO" },
  { symbol: "COALINDIA.NS", name: "COAL INDIA" },
  { symbol: "HINDALCO.NS", name: "HINDALCO" },
  { symbol: "TECHM.NS", name: "TECH MAHI" },
  { symbol: "TATASTEEL.NS", name: "TATA STEEL" },
  { symbol: "SBIN.NS", name: "SBIN" },
  { symbol: "ITC.NS", name: "ITC" },
  { symbol: "TMPV.NS", name: "TMPV" },
  { symbol: "ICICIBANK.NS", name: "ICICIBANK" },
  { symbol: "MARUTI.NS", name: "MARUTI" },
  { symbol: "RELIANCE.NS", name: "RELIANCE" },
  { symbol: "HDFCLIFE.NS", name: "HDFCLIFE" },
  { symbol: "INFY.NS", name: "INFOSYS" },
  { symbol: "BHARTIARTL.NS", name: "BHARTI AIRTEL" },
  { symbol: "LT.NS", name: "L&T" },
];

const ET_COMMODITIES = [
  { symbol: "GOLD", name: "GOLD", unit: "₹/10g" }, 
  { symbol: "SILVER", name: "SILVER", unit: "₹/kg" }, 
  { symbol: "CRUDEOIL", name: "CRUDE OIL", unit: "₹/bbl" },
  { symbol: "NATURALGAS", name: "NAT GAS", unit: "₹/MMBtu" },
  { symbol: "COPPER", name: "COPPER", unit: "₹/kg" }, 
  { symbol: "ALUMINIUM", name: "ALUMINIUM", unit: "₹/kg" },
];

const YAHOO_CURRENCIES = [
  { symbol: "USDINR=X", name: "USD/INR", unit: "" },
  { symbol: "EURINR=X", name: "EUR/INR", unit: "" },
  { symbol: "GBPINR=X", name: "GBP/INR", unit: "" },
  { symbol: "^INDIAVIX", name: "INDIA VIX", unit: "" },
];

// Global market indices
const GLOBAL_SYMBOLS = [
  { symbol: "^GSPC", name: "S&P 500" },
  { symbol: "^IXIC", name: "NASDAQ" },
  { symbol: "^DJI", name: "DOW JONES" },
  { symbol: "^HSI", name: "HANG SENG" },
  { symbol: "^N225", name: "NIKKEI 225" },
  { symbol: "^FTSE", name: "FTSE 100" },
];

// Sector index symbols for live sector data
const SECTOR_SYMBOLS = [
  { symbol: "^CNXIT", name: "IT", weight: 18 },
  { symbol: "^NSEBANK", name: "Banks", weight: 25 },
  { symbol: "^CNXPHARMA", name: "Pharma", weight: 10 },
  { symbol: "^CNXAUTO", name: "Auto", weight: 12 },
  { symbol: "^CNXENERGY", name: "Energy", weight: 15 },
  { symbol: "^CNXFMCG", name: "FMCG", weight: 8 },
  { symbol: "^CNXREALTY", name: "Realty", weight: 5 },
  { symbol: "^CNXMETAL", name: "Metal", weight: 7 },
];

interface QuoteResult {
  price: number;
  change: number;
  changePercent: number;
  open?: number;
  high?: number;
  low?: number;
  prevClose?: number;
  volume?: number;
}

// MCX's own quotes (mcx_futures_daily, written by sync-mcx from MCX's market watch):
// each commodity's most-held contract on the latest trading day. Used while that day
// is recent; Economic Times stays the fallback for a stopped job.
const MCX_MAX_AGE_MS = 4 * 24 * 60 * 60 * 1000; // a weekend plus a holiday
type McxRow = { trade_date: string; symbol: string; expiry: string; close: number; change_pct: number | null; oi: number; ltt: string };

// deno-lint-ignore no-explicit-any
async function mcxCommodities(sb: any): Promise<Map<string, McxRow>> {
  if (!sb) return new Map();
  const { data, error } = await sb
    .from("mcx_futures_daily")
    .select("trade_date,symbol,expiry,close,change_pct,oi,ltt")
    .in("symbol", ET_COMMODITIES.map((c) => c.symbol))
    .order("trade_date", { ascending: false })
    .limit(200);
  if (error || !data?.length) {
    if (error) console.error("mcx_futures_daily read failed:", error.message);
    return new Map();
  }
  const latest = (data as McxRow[]).filter((r) => r.trade_date === data[0].trade_date);
  if (Date.now() - Date.parse(latest[0].ltt) > MCX_MAX_AGE_MS) return new Map();
  return activeContracts(latest);
}

// India VIX from NSE (market_status, written by sync-market-data every 15 minutes
// in market hours) in place of Yahoo's ^INDIAVIX, whose last print stops short of
// NSE's close. Used while market hours keep it within 20 minutes, or after hours
// within a long weekend; otherwise Yahoo stays the fallback for a stopped job.
const NSE_VIX_LIVE_MAX_AGE_MS = 20 * 60 * 1000;
// deno-lint-ignore no-explicit-any
async function nseVix(sb: any, marketOpen: boolean) {
  if (!sb) return null;
  const { data, error } = await sb.from("market_snapshots").select("payload").eq("kind", "market_status").maybeSingle();
  if (error) console.error("market_status read failed:", error.message);
  const v = data?.payload?.vix as { last: number; change_pct: number | null; as_of: string | null } | null | undefined;
  if (!v || typeof v.last !== "number" || v.change_pct === null || !v.as_of) return null;
  const age = Date.now() - Date.parse(v.as_of);
  if (!(age <= (marketOpen ? NSE_VIX_LIVE_MAX_AGE_MS : MCX_MAX_AGE_MS))) return null;
  return { name: "INDIA VIX", price: formatPrice(v.last, false), change: `${v.change_pct >= 0 ? "+" : ""}${v.change_pct.toFixed(2)}%`, up: v.change_pct >= 0, unit: "" };
}

async function fetchETCommodity(symbol: string) {
  try {
    const res = await fetch(`https://economictimes.indiatimes.com/commoditysummary/symbol-${symbol}.cms`, {
      headers: { "User-Agent": "Mozilla/5.0" }
    });
    if (!res.ok) {
      console.error(`ET commodity fetch non-OK for ${symbol}: HTTP ${res.status}`);
      return null;
    }
    const html = await res.text();
    const priceMatch = html.match(/class="commodityPrice"[^>]*>([^<]+)<\//i);
    const changeMatch = html.match(/class="data perChng"[^>]*>([^<]+)<\//i);

    if (!priceMatch) {
      console.error(`ET commodity parse error for ${symbol}: price element not found`);
      return null;
    }

    const price = parseFloat(priceMatch[1].replace(/,/g, ''));
    let changePercent = 0;
    if (changeMatch) {
      const pMatch = changeMatch[1].match(/\(([^)]+)\)/);
      if (pMatch) {
        changePercent = parseFloat(pMatch[1].replace('%',''));
      }
    }

    return {
      price,
      changePercent,
      up: changePercent >= 0
    };
  } catch (e) {
    console.error(`ET commodity fetch error for ${symbol}:`, e);
    return null;
  }
}

async function fetchYahooQuote(symbol: string): Promise<QuoteResult | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`;
    const get = () => fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    });
    let res = await get();
    if (res.status >= 500) {  // Yahoo answers the odd 500/502 for a single symbol; one retry after a short pause
      await res.body?.cancel();
      await new Promise((r) => setTimeout(r, 600));
      res = await get();
    }
    if (!res.ok) {
      console.error(`Yahoo quote fetch non-OK for ${symbol}: HTTP ${res.status}`);
      return null;
    }
    const data = await res.json();
    const result = data?.chart?.result?.[0];
    if (!result) {
      console.error(`Yahoo quote parse error for ${symbol}: no chart result in response`);
      return null;
    }

    const q = dailyQuote(result);
    if (!q) {
      console.error(`Yahoo quote parse error for ${symbol}: no session to compare with`);
      return null;
    }
    const meta = result.meta;
    return {
      ...q,
      open: q.open ?? meta.regularMarketOpen ?? undefined,
      high: q.high ?? meta.regularMarketDayHigh ?? undefined,
      low: q.low ?? meta.regularMarketDayLow ?? undefined,
      volume: q.volume ?? meta.regularMarketVolume ?? undefined,
    };
  } catch (e) {
    console.error(`Yahoo quote fetch error for ${symbol}:`, e);
    return null;
  }
}

function formatPrice(price: number, isINR = true): string {
  if (isINR) return price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatVolume(vol?: number): string {
  if (!vol) return "-";
  if (vol >= 10000000) return `${(vol / 10000000).toFixed(1)}Cr`;
  if (vol >= 100000) return `${(vol / 100000).toFixed(1)}L`;
  if (vol >= 1000) return `${(vol / 1000).toFixed(1)}K`;
  return vol.toString();
}

// Weekday and clock alone said "Market Open" all through Gandhi Jayanti (2 Oct
// 2026); the shared helper also reads the exchange holiday list.
function getIndianMarketStatus() {
  const s = nseMarketStatus();
  return { isOpen: s.isOpen, lastTradingDate: s.lastTradingDate, statusText: s.statusText, holiday: s.holiday, nextMarketOpenISO: s.nextMarketOpenISO, marketCloseISO: s.marketCloseISO };
}

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { activeContracts } from "../_shared/mcx.ts";

const CACHE_KEY = "stock_prices";
const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes when market open, check below

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const marketStatus = getIndianMarketStatus();

    // Try to return cached data first
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    let sb: any = null;
    // Hoisted out of the block below so it's still available further down as
    // a last-resort stale fallback if every live source fails this request.
    let cachedRow: { data: any; updated_at: string } | null = null;
    if (supabaseUrl && serviceKey) {
      sb = createClient(supabaseUrl, serviceKey);
      const { data: cached, error: cacheReadError } = await sb
        .from("market_cache")
        .select("data, updated_at")
        .eq("id", CACHE_KEY)
        .single();

      // PGRST116 ("no rows") is expected on a cold cache and isn't an error
      // worth logging; anything else (permissions, connectivity) is.
      if (cacheReadError && cacheReadError.code !== "PGRST116") {
        console.error("market_cache read failed:", cacheReadError);
      }

      if (cached) {
        cachedRow = cached;
        const age = Date.now() - new Date(cached.updated_at).getTime();
        const ttl = marketStatus.isOpen ? CACHE_TTL_MS : 10 * 60 * 1000; // 10 min when closed
        if (age < ttl) {
          return new Response(
            JSON.stringify({ ...cached.data, cached: true, stale: false }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }
    }
    const [indexResults, stockResults, marketResults, commodityResults, globalResults, sectorResults] = await Promise.all([
      Promise.all(INDEX_SYMBOLS.map(async (idx) => {
        const q = await fetchYahooQuote(idx.symbol);
        if (!q) return null;
        return {
          key: idx.key,
          name: idx.name,
          price: formatPrice(q.price),
          change: `${q.changePercent >= 0 ? '+' : ''}${q.changePercent.toFixed(2)}%`,
          changeValue: `${q.change >= 0 ? '+' : ''}${formatPrice(Math.abs(q.change))}`,
          up: q.changePercent >= 0,
          open: q.open ? formatPrice(q.open) : undefined,
          high: q.high ? formatPrice(q.high) : undefined,
          low: q.low ? formatPrice(q.low) : undefined,
          prevClose: q.prevClose ? formatPrice(q.prevClose) : undefined,
          volume: formatVolume(q.volume),
        };
      })),
      Promise.all(STOCK_SYMBOLS.map(async (stock) => {
        const q = await fetchYahooQuote(stock.symbol);
        if (!q) return null;
        return {
          name: stock.name,
          // The NSE symbol, so the ticker can open the stock's own page.
          symbol: stock.symbol.replace(/\.NS$/, ""),
          price: formatPrice(q.price),
          change: `${q.changePercent >= 0 ? '+' : ''}${q.changePercent.toFixed(2)}%`,
          up: q.changePercent >= 0,
        };
      })),
      Promise.all(MARKET_SYMBOLS.map(async (stock) => {
        const q = await fetchYahooQuote(stock.symbol);
        if (!q) return null;
        return {
          // The Yahoo symbol is carried through so the client can fetch a real
          // chart for this scrip. Without it MarketOverview had no way to ask
          // for history and drew a generated series instead.
          symbol: stock.symbol,
          name: stock.name,
          price: `₹${formatPrice(q.price)}`,
          change: `${q.changePercent >= 0 ? '+' : ''}${q.changePercent.toFixed(2)}%`,
          changePercent: q.changePercent,
          up: q.changePercent >= 0,
          volume: formatVolume(q.volume),
          high: q.high ? `₹${formatPrice(q.high)}` : undefined,
          low: q.low ? `₹${formatPrice(q.low)}` : undefined,
        };
      })),
      // Fetch ET Commodities and Yahoo Currencies independently
      (async () => {
        const mcx = await mcxCommodities(sb);
        const etResults = await Promise.all(ET_COMMODITIES.map(async (item) => {
          const m = mcx.get(item.symbol);
          if (m) {
            const pct = m.change_pct ?? 0;
            return {
              name: item.name,
              price: `₹${formatPrice(Number(m.close))}`,
              change: `${pct >= 0 ? '+' : ''}${Number(pct).toFixed(2)}%`,
              up: pct >= 0,
              unit: item.unit,
              expiry: m.expiry,
              source: "MCX",
            };
          }
          const q = await fetchETCommodity(item.symbol);
          if (!q) return null;
          return {
            name: item.name,
            price: `₹${formatPrice(q.price)}`,
            change: `${q.changePercent >= 0 ? '+' : ''}${q.changePercent.toFixed(2)}%`,
            up: q.changePercent >= 0,
            unit: item.unit,
          };
        }));
        
        const currencyResults = await Promise.all(YAHOO_CURRENCIES.map(async (item) => {
          const q = await fetchYahooQuote(item.symbol);
          if (!q) return null;
          return {
            name: item.name,
            price: formatPrice(q.price, false),
            change: `${q.changePercent >= 0 ? '+' : ''}${q.changePercent.toFixed(2)}%`,
            up: q.changePercent >= 0,
            unit: item.unit,
          };
        }));
        
        return [...etResults, ...currencyResults];
      })(),
      // Global markets
      Promise.all(GLOBAL_SYMBOLS.map(async (g) => {
        const q = await fetchYahooQuote(g.symbol);
        if (!q) return null;
        return {
          name: g.name,
          price: formatPrice(q.price, false),
          change: `${q.changePercent >= 0 ? '+' : ''}${q.changePercent.toFixed(2)}%`,
          up: q.changePercent >= 0,
        };
      })),
      // Sector performance
      Promise.all(SECTOR_SYMBOLS.map(async (s) => {
        const q = await fetchYahooQuote(s.symbol);
        if (!q) return null;
        return {
          name: s.name,
          change: `${q.changePercent >= 0 ? '+' : ''}${q.changePercent.toFixed(2)}%`,
          changePercent: q.changePercent,
          up: q.changePercent >= 0,
          weight: s.weight,
        };
      })),
    ]);

    const validMarket = marketResults.filter(Boolean) as any[];
    // A 0.00% move is unchanged, not a gain: counted as up, a holiday read 20 advances, 0 declines.
    const gainers = validMarket.filter(s => s.changePercent > 0).sort((a: any, b: any) => b.changePercent - a.changePercent).slice(0, 7);
    const losers = validMarket.filter(s => s.changePercent < 0).sort((a: any, b: any) => a.changePercent - b.changePercent).slice(0, 7);
    const mostActive = [...validMarket].sort((a: any, b: any) => {
      const volA = parseFloat(a.volume?.replace(/[CLK]/g, '') || '0');
      const volB = parseFloat(b.volume?.replace(/[CLK]/g, '') || '0');
      return volB - volA;
    }).slice(0, 7);

    const advances = validMarket.filter(s => s.changePercent > 0).length;
    const declines = validMarket.filter(s => s.changePercent < 0).length;

    // VIX: NSE's own figure when the sync has a recent one, else Yahoo's.
    const vixNse = await nseVix(sb, marketStatus.isOpen).catch(() => null);
    const vixResult = vixNse ?? commodityResults.find(c => c?.name === "INDIA VIX");

    const indices = indexResults.filter(Boolean);
    const stocksData = stockResults.filter(Boolean);
    const commodities = commodityResults.map(c => (c?.name === "INDIA VIX" && vixNse ? vixNse : c)).filter(Boolean);
    const globalMarkets = globalResults.filter(Boolean);
    const sectors = sectorResults.filter(Boolean);

    // Every per-symbol fetch already fails soft to null so one blocked quote
    // never breaks the whole response. But if literally everything came back
    // null - every index, stock, commodity, global index and sector - that's
    // not a handful of quiet symbols, it's the upstream (Yahoo/ET) being
    // unreachable entirely. Previously this still built and cached a
    // `success: true` response full of empty arrays, so a total outage was
    // indistinguishable from a market with nothing to report, AND that empty
    // snapshot got written into market_cache and kept being served as "fresh"
    // for the next 2-10 minutes.
    const allEmpty = indices.length === 0
      && stocksData.length === 0
      && validMarket.length === 0
      && commodities.length === 0
      && globalMarkets.length === 0
      && sectors.length === 0;

    if (allEmpty) {
      console.error('Live stock price fetch returned zero results across every source (indices, stocks, market movers, commodities, global markets, sectors) - treating as a total upstream outage.');

      if (cachedRow) {
        // Serve the last known-good snapshot instead of an empty page, but
        // mark it stale so this is distinguishable from a normal cache hit.
        return new Response(
          JSON.stringify({ ...cachedRow.data, cached: true, stale: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // No live data and nothing cached to fall back to - there is genuinely
      // nothing to serve, so this must not report success.
      return new Response(
        JSON.stringify({ success: false, error: 'Live market data is temporarily unavailable' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const responseData = {
      success: true,
      indices,
      data: stocksData,
      commodities,
      globalMarkets,
      sectors,
      vix: vixResult || null,
      marketOverview: {
        gainers,
        losers,
        mostActive,
        advances,
        declines,
        unchanged: Math.max(0, validMarket.length - advances - declines),
      },
      marketOpen: marketStatus.isOpen,
      marketStatusText: marketStatus.statusText,
      marketHoliday: marketStatus.holiday,
      lastTradingDate: marketStatus.lastTradingDate,
      nextMarketOpen: marketStatus.nextMarketOpenISO,
      marketClose: marketStatus.marketCloseISO,
      fetchedAt: new Date().toISOString(),
    };

    // Cache the result. postgrest-js resolves with an { error } object on
    // failure instead of throwing, so a bare try/catch here would never see
    // a rejected write - it has to be checked explicitly.
    if (sb) {
      try {
        const { error: cacheWriteError } = await sb.from("market_cache").upsert({
          id: CACHE_KEY,
          data: responseData,
          updated_at: new Date().toISOString(),
        });
        if (cacheWriteError) {
          console.error("Cache write failed:", cacheWriteError);
        }
      } catch (e) {
        console.error("Cache write failed:", e);
      }
    }

    return new Response(
      JSON.stringify(responseData),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error fetching stock prices:', error);
    return new Response(
      JSON.stringify({ success: false, error: 'Failed to fetch stock prices' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
