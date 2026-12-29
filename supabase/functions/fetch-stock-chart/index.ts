import { readJsonObject } from "../_shared/request-body.ts";
import { fetchYahooChart, readChartRequest, toYahoo, type ChartRange } from "../_shared/stock-chart-request.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const INTERVAL_MAP: Record<ChartRange, string> = {
  "1d": "5m",
  "5d": "15m",
  "1mo": "1d",
  "3mo": "1d",
  "6mo": "1d",
  "1y": "1wk",
  "5y": "1mo",
  "5yw": "1wk",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const request = readChartRequest(await readJsonObject(req));
    if (!request) {
      return new Response(JSON.stringify({ success: false, error: "A valid symbol is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { symbol, range: timeRange } = request;
    const interval = INTERVAL_MAP[timeRange];
    const yahooSymbol = toYahoo(symbol);

    let sym = yahooSymbol;
    let res = await fetchYahooChart(sym, timeRange, interval);
    // A BSE-only company (NSDL) has no NSE listing; when the symbol was
    // given bare and NSE's is not found, its BSE listing is the chart.
    if (res.status === 404 && yahooSymbol.endsWith(".NS") && !/\.NS$/i.test(symbol)) {
      await res.body?.cancel();
      sym = yahooSymbol.replace(/\.NS$/, ".BO");
      res = await fetchYahooChart(sym, timeRange, interval);
    }

    if (!res.ok) {
      return new Response(JSON.stringify({ success: false, error: `Yahoo API returned ${res.status}` }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result) {
      return new Response(JSON.stringify({ success: false, error: "No data returned" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let source = result;
    // A 1d request on an exchange holiday or before the open returns no bars,
    // and the homepage read that as the feed being down (2 Oct 2026). Show the
    // last session instead: five days at the same 5-minute grain, cut to the
    // last date that traded. `session` tells the page which day it is.
    if (timeRange === "1d" && !(result.indicators?.quote?.[0]?.close ?? []).some((c: number | null) => c != null)) {
      const back = await fetchYahooChart(sym, "5d", "5m");
      const fallback = back.ok ? (await back.json())?.chart?.result?.[0] : null;
      if (fallback) source = fallback;
    }

    const timestamps = source.timestamp || [];
    const quotes = source.indicators?.quote?.[0] || {};
    const closes = quotes.close || [];
    const highs = quotes.high || [];
    const lows = quotes.low || [];
    const opens = quotes.open || [];
    const volumes = quotes.volume || [];

    // Build clean data points, filtering out nulls
    const dataPoints: { t: number; o: number; h: number; l: number; c: number; v: number }[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      if (closes[i] != null && timestamps[i] != null) {
        dataPoints.push({
          t: timestamps[i] * 1000, // ms
          o: opens[i] ?? closes[i],
          h: highs[i] ?? closes[i],
          l: lows[i] ?? closes[i],
          c: closes[i],
          v: volumes[i] ?? 0,
        });
      }
    }

    const istDay = (ms: number) => new Date(ms + 5.5 * 3_600_000).toISOString().slice(0, 10);
    const session = dataPoints.length ? istDay(dataPoints[dataPoints.length - 1].t) : null;
    const points = timeRange === "1d" && session ? dataPoints.filter((p) => istDay(p.t) === session) : dataPoints;
    const meta = source.meta;

    return new Response(JSON.stringify({
      success: true,
      symbol,
      range: timeRange,
      interval,
      currency: meta?.currency || "INR",
      dataPoints: points,
      session,
      previousClose: meta?.chartPreviousClose ?? meta?.previousClose ?? 0,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Error:", e);
    return new Response(JSON.stringify({ success: false, error: "Chart data is temporarily unavailable" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
