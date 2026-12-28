import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useT } from "@/i18n/LanguageContext";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead, { ogImageFor } from "@/components/SEOHead";
import WhatsAppButton from "@/components/WhatsAppButton";
import ScrollProgress from "@/components/ScrollProgress";
import { useState, useMemo, useEffect, useRef, lazy, Suspense } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, Filter, TrendingUp, TrendingDown, ArrowUpDown, RefreshCw, Loader2, BarChart3, Bot, LayoutGrid, List, Landmark, Cpu, Car, Building2, ShoppingCart, Activity, Radar, X, Download, LineChart, ChevronRight, ChevronDown, Gauge, Sigma, SlidersHorizontal } from "lucide-react";
import { Input } from "@/components/ui/input";
import { isPrerender } from "@/lib/prerender";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { useScreenerStocks, type ScreenerStock } from "@/hooks/useScreenerStocks";
import { useBhavcopy, buildDeliveryMap } from "@/hooks/useBhavcopy";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { useFundamentalsSummaries } from "@/hooks/useFundamentalsSummaries";
import DownloadCsv, { type CsvColumn } from "@/components/DownloadCsv";
import { FUNDAMENTAL_COLUMNS, type FundamentalsSummary } from "@/lib/screener-fundamentals";
import FundamentalsTable from "@/components/screener/FundamentalsTable";
import RiskTable from "@/components/screener/RiskTable";
import MetricTable from "@/components/screener/MetricTable";
import ScannerLibrary from "@/components/screener/ScannerLibrary";
import CustomFilterBuilder from "@/components/screener/CustomFilterBuilder";
import WatchlistButton from "@/components/WatchlistButton";
import PageHeader, { HeaderStat } from "@/components/PageHeader";

const BANNER_BUTTON = "h-9";
import { useRiskSummaries } from "@/hooks/useRiskSummaries";
import { useScoreSummaries } from "@/hooks/useScoreSummaries";
import { buildMetricRows, parseRules, passesRules, serializeRules, METRIC_BY_ID, type Metric, type Rule } from "@/lib/screener-metrics";
import { evaluateQuery, parseQuery } from "@/lib/screener-query";
import { parseScanIds, passesScans, scanCounts, SCAN_GROUPS, type ScanGroup } from "@/lib/screener-scans";
import StockHeatmap from "@/components/StockHeatmap";
import { openSiteSearch } from "@/components/search/site-search-events";
import IpoSearchMatches from "@/components/ipo/IpoSearchMatches";
import MarketMovers from "@/components/MarketMovers";
import BulkBlockDeals from "@/components/BulkBlockDeals";
import CircuitWatch from "@/components/CircuitWatch";
import PageTransition from "@/components/PageTransition";
import StockTicker from "@/components/StockTicker";
import { EASE_IN_OUT, EASE_OUT } from "@/lib/motion";
import { pressable } from "@/lib/pressable";
import { formatCrore } from "@/lib/fundamentals";
import { useQuery } from "@tanstack/react-query";
import { loadIndexMembership, SCREENER_INDICES } from "@/lib/market-lists";
import { Term, TermInfo } from "@/components/ui/term";
import { signedPercent } from "@/lib/format-market";
const AIAnalysisModal = lazy(() => import("@/components/AIAnalysisModal"));
const ChartCompare = lazy(() => import("@/components/ChartCompare"));

const MAX_COMPARE = 4;

// The static HTML carries the first rows only: all ~500 made the page 3 MB, past
// what search engines read of one file. The browser renders the full list, and
// every stock page is in the sitemap.
const PRERENDER_ROWS = 120;
/** Rows drawn at a time: with the end-of-day stocks the screener holds ~2,300. */
const PAGE_ROWS = 200;

const THEMATIC_BASKETS = [
  { id: "banking", name: "Banking & Finance", desc: "Top private & PSU banks", icon: Landmark, filter: (s: ScreenerStock) => s.sector === "Banking" || s.sector === "NBFC" || s.sector === "Insurance" },
  { id: "it", name: "IT Leaders", desc: "India's tech giants", icon: Cpu, filter: (s: ScreenerStock) => s.sector === "IT" },
  { id: "auto", name: "Auto & EV", desc: "Automobile stocks", icon: Car, filter: (s: ScreenerStock) => s.sector === "Auto" },
  { id: "psu", name: "PSU Momentum", desc: "Public sector entities", icon: Building2, filter: (s: ScreenerStock) => ["SBIN", "BANKBARODA", "PNB", "CANBK", "UNIONBANK", "COALINDIA", "NTPC", "POWERGRID", "ONGC", "IOC", "BPCL", "GAIL", "NHPC", "HAL", "BEL", "BHEL", "IRFC", "RECLTD", "PFC", "CONCOR", "NMDC", "SAIL", "NATIONALUM"].includes(s.symbol) },
  { id: "fmcg", name: "FMCG Staples", desc: "Everyday consumer goods", icon: ShoppingCart, filter: (s: ScreenerStock) => s.sector === "FMCG" },
];

type ViewMode = "list" | "fundamentals" | "technicals" | "risk" | "scores" | "custom" | "heatmap" | "chart";

const VIEW_TABS: { id: ViewMode; label: string; icon: typeof List }[] = [
  { id: "list", label: "List", icon: List },
  { id: "fundamentals", label: "Fundamentals", icon: Gauge },
  { id: "technicals", label: "Technicals", icon: Radar },
  { id: "risk", label: "Risk", icon: Activity },
  { id: "scores", label: "Scores", icon: Sigma },
  { id: "custom", label: "Custom", icon: SlidersHorizontal },
  { id: "heatmap", label: "Heatmap", icon: LayoutGrid },
  { id: "chart", label: "Chart", icon: LineChart },
];

const metricsById = (ids: string[]): Metric[] => ids.map((id) => METRIC_BY_ID.get(id)).filter((m): m is Metric => !!m);

const TECHNICAL_COLUMNS = metricsById([
  "rsi_14", "macd_histogram", "adx", "di_spread", "stochastic_k", "money_flow_index", "bollinger_percent_b", "bollinger_bandwidth",
  "price_vs_sma50", "distance_from_200", "return_1m", "return_6m", "return_1y", "momentum_12_1", "atr_pct_14", "obv_trend_20",
]);

const SCORE_COLUMNS = metricsById([
  "composite_score", "value_score", "quality_score", "momentum_score", "low_vol_score", "magic_formula_rank", "piotroski_score",
  "earnings_yield", "graham_upside", "fcf_yield", "peg", "ev_to_sales", "net_debt_to_equity", "cash_conversion", "revenue_cagr_3y", "profit_cagr_3y",
]);

const DEFAULT_CUSTOM_COLUMNS = ["composite_score", "earnings_yield", "roce", "revenue_cagr_3y", "return_6m", "rsi_14", "volatility_1y"];

const formatMarketCap = (cr: number) => (cr > 0 ? formatCrore(cr) : "-");

type SortKey = "symbol" | "price" | "change_pct" | "market_cap" | "pe";

const csvNumber = (value: number | null) => (value === null ? null : Number(value.toFixed(2)));

// Columns of the CSV download: the filtered view, fundamentals included where known
const csvColumns = (summaries: Map<string, FundamentalsSummary>): CsvColumn<ScreenerStock>[] => [
  { header: "Symbol", value: (s) => s.symbol }, { header: "Name", value: (s) => s.name }, { header: "Sector", value: (s) => s.sector },
  { header: "Price", value: (s) => s.price }, { header: "Change %", value: (s) => s.change_pct }, { header: "Market Cap (Cr)", value: (s) => s.market_cap },
  { header: "P/E", value: (s) => s.pe }, { header: "52W High", value: (s) => s.high_52 }, { header: "52W Low", value: (s) => s.low_52 }, { header: "Volume", value: (s) => s.volume },
  ...FUNDAMENTAL_COLUMNS.map((c): CsvColumn<ScreenerStock> => ({ header: c.kind === "pct" ? `${c.label} %` : c.label, value: (s) => csvNumber(summaries.get(s.symbol)?.[c.key] ?? null) })),
  { header: "Latest Quarter", value: (s) => summaries.get(s.symbol)?.latest_quarter }, { header: "Fundamentals Source", value: (s) => summaries.get(s.symbol)?.source },
];

/** Animated candlestick loading skeleton */
const StockLoadingAnimation = () => {
  const bars = Array.from({ length: 12 });
  return (
    <div className="flex flex-col items-center justify-center py-10 md:py-20 gap-6">
      <div className="flex items-end gap-1.5 h-24">
        {bars.map((_, i) => {
          const h = 30 + Math.random() * 60;
          const isGreen = Math.random() > 0.4;
          return (
            <motion.div
              key={i}
              className={`w-3 rounded-sm ${isGreen ? "bg-gain/70" : "bg-destructive/70"}`}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: h, opacity: [0, 1, 0.7, 1] }}
              transition={{
                height: { duration: 0.6, delay: i * 0.08, ease: EASE_OUT },
                opacity: { duration: 1.5, delay: i * 0.08, repeat: Infinity, repeatType: "reverse" },
              }}
            />
          );
        })}
      </div>
      <div className="flex flex-col items-center gap-2">
        <motion.div
          className="flex items-center gap-2 text-muted-foreground"
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          <BarChart3 className="w-5 h-5" />
          <span className="text-sm font-medium">Loading market data...</span>
        </motion.div>
        <div className="w-48 h-1 bg-muted rounded-full overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-secondary"
            initial={{ x: "-100%" }}
            animate={{ x: "100%" }}
            transition={{ duration: 1.5, repeat: Infinity, ease: EASE_IN_OUT }}
            style={{ width: "60%" }}
          />
        </div>
      </div>
    </div>
  );
};

/** Row skeleton for table */
const TableRowSkeleton = ({ index }: { index: number }) => (
  <motion.tr
    initial={{ opacity: 0, x: -20 }}
    animate={{ opacity: 1, x: 0 }}
    transition={{ delay: index * 0.05 }}
    className="border-b border-border/50"
  >
    {[32, 20, 16, 20, 12, 40, 16, 14].map((w, j) => (
      <td key={j} className="px-4 py-3">
        <motion.div
          className={`h-5 bg-muted rounded ${j === 6 ? "ml-auto" : ""}`}
          style={{ width: `${w * 4}px`, maxWidth: "100%" }}
          animate={{ opacity: [0.3, 0.7, 0.3] }}
          transition={{ duration: 1.5, repeat: Infinity, delay: j * 0.1 }}
        />
      </td>
    ))}
  </motion.tr>
);

// Exchange-homepage-style market snapshot: index strip + market breadth + status.
const MarketSnapshot = () => {
  const { indices, marketOverview, marketOpen, marketStatusText } = useLiveMarket();
  const adv = marketOverview?.advances ?? 0;
  const dec = marketOverview?.declines ?? 0;
  const advPct = adv + dec > 0 ? (adv / (adv + dec)) * 100 : 50;

  return (
    <div className="mb-6 rounded-surface border bg-card p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${marketOpen ? "bg-secondary animate-pulse" : "bg-muted-foreground"}`} />
          <span className="text-xs font-semibold text-foreground">
            {marketStatusText || (marketOpen ? "Market Open" : "Market Closed")}
          </span>
        </div>
        {adv + dec > 0 && (
          <div className="hidden sm:flex items-center gap-2 text-xs" title="Advances vs Declines">
            <span className="text-secondary font-semibold">{adv} Adv</span>
            <div className="w-24 h-1.5 rounded-full bg-destructive/40 overflow-hidden">
              <div className="h-full bg-secondary/70" style={{ width: `${advPct}%` }} />
            </div>
            <span className="text-destructive font-semibold">{dec} Dec</span>
          </div>
        )}
      </div>
      {/* Scrolls on a phone, shares the full width evenly from sm up. */}
      <div tabIndex={0} role="region" aria-label="Index levels" className="flex gap-2 overflow-x-auto pb-1 -mb-1 sm:grid sm:grid-flow-col sm:auto-cols-fr sm:overflow-visible">
        {indices.map((idx) => (
          <div key={idx.key ?? idx.name} className="shrink-0 rounded-lg bg-muted/40 px-3 py-2 min-w-[118px]">
            <div className="text-xs text-muted-foreground font-medium truncate">{idx.name}</div>
            <div className="text-sm font-bold tabular-nums text-foreground">{idx.price}</div>
            <div className={`text-xs font-semibold ${idx.up ? "text-gain" : "text-destructive"}`}>{idx.change}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

const StockScreenerPage = () => {
  const { t } = useT();
  const { stocks, loading, refreshing: bgRefreshing, updatedAt, error, refresh } = useScreenerStocks({ includeEod: true });
  const { summaries } = useFundamentalsSummaries();
  const { summaries: riskSummaries } = useRiskSummaries();
  const { summaries: scoreSummaries } = useScoreSummaries();
  // Every source joined per stock, plus the cross-sectional factors - what the
  // scanners, custom rules and the technicals/scores/custom views all read.
  const metricRows = useMemo(
    () => buildMetricRows(stocks, summaries, riskSummaries, scoreSummaries),
    [stocks, summaries, riskSummaries, scoreSummaries],
  );
  const counts = useMemo(() => scanCounts(metricRows.values()), [metricRows]);
  const navigate = useNavigate();
  /** A row opens its stock page wherever it is clicked, except on its own buttons and links. */
  const openRow = (symbol: string) => (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, input, [role='checkbox']")) return;
    navigate(`/stock/${encodeURIComponent(symbol)}`);
  };
  // Delivery % per symbol from the daily EOD bhavcopy (empty until the pipeline is deployed).
  const { rows: bhavRows, asOf: bhavAsOf, loading: bhavLoading } = useBhavcopy();
  const deliveryMap = useMemo(() => buildDeliveryMap(bhavRows), [bhavRows]);
  // Filters live in the URL so a configured screen can be shared/bookmarked.
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const [sector, setSector] = useState(searchParams.get("sector") ?? "all");
  const [peRange, setPeRange] = useState(searchParams.get("pe") ?? "all");
  const [capRange, setCapRange] = useState(searchParams.get("cap") ?? "all");
  const [indexFilter, setIndexFilter] = useState(searchParams.get("idx") ?? "all");
  const [moveFilter, setMoveFilter] = useState(searchParams.get("move") ?? "all");
  const membership = useQuery({ queryKey: ["index-membership"], queryFn: loadIndexMembership, staleTime: 6 * 60 * 60_000, enabled: indexFilter !== "all" });
  const [sortKey, setSortKey] = useState<SortKey>((searchParams.get("sort") as SortKey) || "market_cap");
  const [sortDir, setSortDir] = useState<"asc" | "desc">(searchParams.get("dir") === "asc" ? "asc" : "desc");
  const [refreshing, setRefreshing] = useState(false);
  const [analyzingStock, setAnalyzingStock] = useState<ScreenerStock | null>(null);
  const [activeBasket, setActiveBasket] = useState<string | null>(searchParams.get("basket"));
  // `screen` is the fundamental-screen param from before scans were unified; old links still land.
  const [activeScans, setActiveScans] = useState<string[]>(() => parseScanIds(searchParams.get("scan"), searchParams.get("screen")));
  const [rules, setRules] = useState<Rule[]>(() => parseRules(searchParams.get("f")));
  const [query, setQuery] = useState(searchParams.get("fx") ?? "");
  const advancedActive = (activeBasket ? 1 : 0) + activeScans.length + rules.length + (query.trim() ? 1 : 0);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(advancedActive > 0);
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    searchParams.get("f") || searchParams.get("fx") ? "custom" : searchParams.get("screen") ? "fundamentals" : "list",
  );
  const [compareSymbols, setCompareSymbols] = useState<string[]>([]);

  // Seed the chart comparison with the two largest-cap stocks the first time
  // data arrives, so the Chart tab is never empty on first open.
  const seededCompare = useRef(false);
  useEffect(() => {
    if (seededCompare.current || stocks.length === 0) return;
    seededCompare.current = true;
    const topByCap = [...stocks].sort((a, b) => b.market_cap - a.market_cap).slice(0, 2).map(s => s.symbol);
    setCompareSymbols(topByCap);
  }, [stocks]);

  // Universe for the chart's search box (symbol + name), largest-cap first.
  const compareUniverse = useMemo(
    () => [...stocks].sort((a, b) => b.market_cap - a.market_cap).map(s => ({ symbol: s.symbol, name: s.name })),
    [stocks],
  );

  const addToChart = (symbol: string) => {
    setCompareSymbols(prev => (prev.includes(symbol) ? prev : [...prev, symbol].slice(0, MAX_COMPARE)));
    setViewMode("chart");
  };

  // Reflect filters into the URL (replace - no history spam)
  useEffect(() => {
    const p = new URLSearchParams();
    if (search) p.set("q", search);
    if (sector !== "all") p.set("sector", sector);
    if (peRange !== "all") p.set("pe", peRange);
    if (capRange !== "all") p.set("cap", capRange);
    if (indexFilter !== "all") p.set("idx", indexFilter);
    if (moveFilter !== "all") p.set("move", moveFilter);
    if (sortKey !== "market_cap") p.set("sort", sortKey);
    if (sortDir !== "desc") p.set("dir", sortDir);
    if (activeBasket) p.set("basket", activeBasket);
    if (activeScans.length > 0) p.set("scan", activeScans.join(","));
    if (rules.length > 0) p.set("f", serializeRules(rules));
    if (query) p.set("fx", query);
    setSearchParams(p, { replace: true });
  }, [search, sector, peRange, capRange, indexFilter, moveFilter, sortKey, sortDir, activeBasket, activeScans, rules, query, setSearchParams]);

  const parsedQuery = useMemo(() => {
    const p = query ? parseQuery(query) : null;
    return p?.ok ? p : null;
  }, [query]);

  const activeFilterCount =
    (search ? 1 : 0) + (sector !== "all" ? 1 : 0) + (peRange !== "all" ? 1 : 0) +
    (capRange !== "all" ? 1 : 0) + (indexFilter !== "all" ? 1 : 0) + (moveFilter !== "all" ? 1 : 0) + (activeBasket ? 1 : 0) + activeScans.length + rules.length + (parsedQuery ? 1 : 0);

  const clearAllFilters = () => {
    setSearch(""); setSector("all"); setPeRange("all"); setCapRange("all"); setIndexFilter("all"); setMoveFilter("all");
    setActiveBasket(null); setActiveScans([]); setRules([]); setQuery("");
  };

  const changeQuery = (next: string) => {
    if (next) setViewMode("custom");
    setQuery(next);
  };

  /** Turning a scan on also opens the view whose columns explain it. */
  const toggleScan = (id: string, group: ScanGroup) => {
    const adding = !activeScans.includes(id);
    setActiveScans((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    if (adding && viewMode !== "custom") setViewMode(SCAN_GROUPS.find((g) => g.id === group)?.view ?? "list");
  };

  const changeRules = (next: Rule[]) => {
    if (next.length > rules.length) setViewMode("custom");
    setRules(next);
  };

  const ruleMatches = useMemo(() => [...metricRows.values()].filter((row) => passesRules(row, rules)).length, [metricRows, rules]);
  const queryMatches = useMemo(
    () => (parsedQuery ? [...metricRows.values()].filter((row) => evaluateQuery(parsedQuery.cond, row)).length : null),
    [metricRows, parsedQuery],
  );

  const customColumns = useMemo(() => {
    const ids = [...rules.map((r) => r.metric), ...(parsedQuery?.metrics.map((m) => m.id) ?? [])];
    return metricsById(ids.length > 0 ? [...new Set([...ids, "composite_score"])] : DEFAULT_CUSTOM_COLUMNS);
  }, [rules, parsedQuery]);

  const sectors = useMemo(() => [...new Set(stocks.map(s => s.sector))].sort(), [stocks]);
  const [visibleRows, setVisibleRows] = useState(PAGE_ROWS);
  // Back to the first page when the screen changes - not on the 5-minute price refresh.
  useEffect(() => setVisibleRows(PAGE_ROWS), [search, sector, peRange, capRange, indexFilter, moveFilter, activeBasket, activeScans, rules, query, sortKey, sortDir, viewMode]);

  const analyseSymbol = (symbol: string) => setAnalyzingStock(stocks.find((x) => x.symbol === symbol) ?? null);
  const filtered = useMemo(() => {
    let list = [...stocks];
    if (search) list = list.filter(s => s.symbol.toLowerCase().includes(search.toLowerCase()) || s.name.toLowerCase().includes(search.toLowerCase()));
    if (sector !== "all") list = list.filter(s => s.sector === sector);
    if (peRange === "low") list = list.filter(s => s.pe > 0 && s.pe < 20);
    else if (peRange === "mid") list = list.filter(s => s.pe >= 20 && s.pe <= 40);
    else if (peRange === "high") list = list.filter(s => s.pe > 40);
    if (capRange === "large") list = list.filter(s => s.market_cap >= 50000);
    else if (capRange === "mid") list = list.filter(s => s.market_cap >= 10000 && s.market_cap < 50000);
    else if (capRange === "small") list = list.filter(s => s.market_cap > 0 && s.market_cap < 10000);
    if (indexFilter !== "all") {
      const members = membership.data?.get(indexFilter);
      if (members) list = list.filter(s => members.has(s.symbol));
    }
    if (moveFilter === "up") list = list.filter(s => s.change_pct > 0);
    else if (moveFilter === "down") list = list.filter(s => s.change_pct < 0);
    else if (moveFilter === "up2") list = list.filter(s => s.change_pct >= 2);
    else if (moveFilter === "down2") list = list.filter(s => s.change_pct <= -2);

    if (activeBasket) {
      const basket = THEMATIC_BASKETS.find(b => b.id === activeBasket);
      if (basket) list = list.filter(basket.filter);
    }
    if (activeScans.length > 0) list = list.filter(s => passesScans(metricRows.get(s.symbol), activeScans));
    if (rules.length > 0) list = list.filter(s => passesRules(metricRows.get(s.symbol), rules));
    if (parsedQuery) list = list.filter(s => evaluateQuery(parsedQuery.cond, metricRows.get(s.symbol)));

    list.sort((a, b) => {
      const av = a[sortKey], bv = b[sortKey];
      return sortDir === "asc" ? (av > bv ? 1 : -1) : (av < bv ? 1 : -1);
    });
    return list;
  }, [stocks, search, sector, peRange, capRange, indexFilter, moveFilter, membership.data, sortKey, sortDir, activeBasket, activeScans, rules, parsedQuery, metricRows]);
  const rowLimit = isPrerender() ? PRERENDER_ROWS : visibleRows;
  const shown = filtered.slice(0, rowLimit);

  const SORT_TERMS: Partial<Record<SortKey, string>> = { market_cap: "market-cap", pe: "pe" };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("desc"); }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  return (
    <PageTransition>
    <div className="min-h-svh bg-background">
      <SEOHead ogImage={ogImageFor("screener")} 
        title="Stock Screener: Live NSE &amp; BSE Stocks"
        description="Screen and filter live Indian stocks by sector, market cap, P/E ratio, 52-week high/low range. Free real-time stock screener by Rajat Finance."
        breadcrumbs={[
          { name: "Home", url: "/" },
          { name: "Stock Screener" },
        ]}
        jsonLd={{
          "@type": "WebApplication",
          "name": "Stock Screener - Rajat Finance",
          "description": "Free live Indian stock screener. Filter NSE/BSE stocks by sector, market cap, P/E ratio, and 52-week range with live prices.",
          "applicationCategory": "FinanceApplication",
          "operatingSystem": "Web Browser",
          "url": "https://www.sphpnp.com/screener",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "INR" },
          "provider": {
            "@type": "Organization",
            "name": "Rajat Finance",
            "url": "https://www.sphpnp.com"
          },
          "featureList": [
            "Live NSE/BSE stock prices",
            "Filter by sector, market cap, P/E ratio",
            "52-week high/low range display",
            "Thematic baskets - Banking, IT, Auto, PSU, FMCG",
            "50+ combinable scanners - trend, RSI, MACD, ADX, Bollinger, stochastic, MFI, volume, delivery, risk, fundamentals and scores",
            "Custom screens on 60+ metrics, shareable by URL",
            "Technical indicators view - RSI, MACD, ADX, Bollinger %B, stochastic, money flow, returns and ATR",
            "Value, quality, momentum and low-volatility factor percentiles, Magic Formula rank, Piotroski F-Score, Graham number",
            "Fundamental screens - ROE, ROCE, margins, growth, debt and dividend yield",
            "Stock heatmap view",
            "Multi-stock chart comparison with SMA & RSI indicators",
            "AI-powered stock analysis"
          ]
        }}
      />
      <ScrollProgress />
      <Header />
      <StockTicker />
      <VisibleBreadcrumbs items={[{ name: "Home", url: "/" }, { name: "Stock Screener" }]} />
      {/* pt-2: the breadcrumb row and PageHeader's own padding already space the title. */}
      <main id="main-content" className="container mx-auto px-4 pb-8 pt-2">
        <PageHeader
          className="mb-6"
          eyebrow="Research terminal"
          title={t("page.screener")}
          description={<>Live prices for {stocks.length}+ NSE stocks. Scan, filter and type your own queries across more than sixty metrics.</>}
        >
          <HeaderStat label="Stocks" value={stocks.length || "—"} />
          <HeaderStat label="Matching" value={filtered.length} />
          {updatedAt && <HeaderStat label="Updated" value={new Date(updatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} />}
          {activeFilterCount > 0 && (
            <Button variant="ghost" size="sm" onClick={clearAllFilters} className={BANNER_BUTTON}>
              <X className="w-3.5 h-3.5 mr-1" /> Clear filters ({activeFilterCount})
            </Button>
          )}
          <DownloadCsv rows={filtered} columns={csvColumns(summaries)} filename="rajat-finance-screener" className={BANNER_BUTTON} />
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={refreshing} className={BANNER_BUTTON}>
            {refreshing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            <span className="ml-1.5">Refresh</span>
          </Button>
        </PageHeader>

        {/* Market context first: any-stock search, snapshot, movers, deals and circuits.
            The screen (filters, then the list) follows it; movers and deals come after the list. */}
        <button type="button" onClick={openSiteSearch} aria-haspopup="dialog" className="mb-6 flex h-11 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-left text-sm text-muted-foreground transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Search className="h-4 w-4 shrink-0" aria-hidden /> Search any stock, fund or index <kbd aria-hidden="true" className="ml-auto hidden font-mono text-xs sm:inline">⌘K</kbd>
        </button>

        {/* Exchange-style market snapshot */}
        <MarketSnapshot />

        {/* The screen: every filter, then the list it narrows. */}
        <h2 id="screen" className="mb-3 mt-2 scroll-mt-24 text-h3">Screen {stocks.length > 0 ? stocks.length.toLocaleString("en-IN") : ""} stocks</h2>
        <Card className="p-4 mb-6">
          <div className="flex items-center gap-2 mb-3 text-sm font-medium text-muted-foreground">
            <Filter className="w-4 h-4" /> Filters
          </div>
          {/* Two filters to a row on a phone (search spans both) so all six fit in about half a screen. */}
          <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
            <div className="relative col-span-2 sm:col-span-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input aria-label="Search stock" placeholder="Search stocks and IPOs..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Select value={sector} onValueChange={setSector}>
              <SelectTrigger aria-label="Select Sector"><SelectValue placeholder="Sector" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sectors</SelectItem>
                {sectors.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={peRange} onValueChange={setPeRange}>
              <SelectTrigger aria-label="Select P/E Ratio"><SelectValue placeholder="P/E Ratio" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All P/E</SelectItem>
                <SelectItem value="low">Low (&lt;20)</SelectItem>
                <SelectItem value="mid">Mid (20-40)</SelectItem>
                <SelectItem value="high">High (&gt;40)</SelectItem>
              </SelectContent>
            </Select>
            <Select value={capRange} onValueChange={setCapRange}>
              <SelectTrigger aria-label="Select Market Cap"><SelectValue placeholder="Market Cap" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Caps</SelectItem>
                <SelectItem value="large">Large Cap (₹50,000 Cr+)</SelectItem>
                <SelectItem value="mid">Mid Cap (₹10,000–50,000 Cr)</SelectItem>
                <SelectItem value="small">Small Cap (under ₹10,000 Cr)</SelectItem>
              </SelectContent>
            </Select>
            <Select value={indexFilter} onValueChange={setIndexFilter}>
              <SelectTrigger aria-label="Select Index"><SelectValue placeholder="Index" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Indices</SelectItem>
                {SCREENER_INDICES.map((i) => <SelectItem key={i.key} value={i.key}>{i.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={moveFilter} onValueChange={setMoveFilter}>
              <SelectTrigger aria-label="Select today's move"><SelectValue placeholder="Today's move" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any Move Today</SelectItem>
                <SelectItem value="up">Up today</SelectItem>
                <SelectItem value="down">Down today</SelectItem>
                <SelectItem value="up2">Up 2% or more</SelectItem>
                <SelectItem value="down2">Down 2% or more</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </Card>

        {/* Baskets, scanners and custom rules narrow the same list, so they sit
            above it. Collapsed by default so the results stay near the top on a
            phone; open whenever one of them is in use. */}
        <details
          className="group mb-6 rounded-lg bg-card"
          open={moreFiltersOpen}
          onToggle={(e) => setMoreFiltersOpen(e.currentTarget.open)}
        >
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-muted-foreground" aria-hidden />
              More filters: baskets, scanners and custom rules
              {advancedActive > 0 && <span className="rounded-full bg-brand-orange/10 px-2 py-0.5 text-xs font-semibold text-brand-orange">{advancedActive} active</span>}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="border-t border-border px-4 pt-5">
            <div className="mb-8">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-h3 font-heading font-bold flex items-center gap-2">
                  <LayoutGrid className="w-5 h-5 text-brand-orange" />
                  Thematic Baskets
                </h2>
                {activeBasket && (
                  <Button variant="ghost" size="sm" onClick={() => setActiveBasket(null)} className="h-8 text-muted-foreground hover:text-foreground">
                    Clear Selection
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                {THEMATIC_BASKETS.map(b => {
                  const Icon = b.icon;
                  const isActive = activeBasket === b.id;
                  return (
                    <Card 
                      key={b.id} 
                      className={`p-4 flex flex-col cursor-pointer transition-transform ease-out active:scale-[0.97] ${isActive ? "ring-2 ring-brand-orange bg-brand-orange/5 border-brand-orange/50" : "hover:border-primary/50"}`}
                      onClick={() => setActiveBasket(isActive ? null : b.id)}
                      aria-pressed={isActive}
                      {...pressable(() => setActiveBasket(isActive ? null : b.id))}
                    >
                      <Icon className={`w-6 h-6 mb-3 ${isActive ? "text-brand-orange" : "text-muted-foreground"}`} />
                      <h3 className="font-semibold text-sm mb-1 text-foreground">{b.name}</h3>
                      <p className="text-xs text-muted-foreground line-clamp-2">{b.desc}</p>
                    </Card>
                  );
                })}
              </div>
            </div>

            <ScannerLibrary active={activeScans} counts={counts} onToggle={toggleScan} onClear={() => setActiveScans([])} />

            <CustomFilterBuilder rules={rules} onChange={changeRules} matches={ruleMatches} query={query} onQueryChange={changeQuery} queryMatches={queryMatches} />
          </div>
        </details>

        {error && (
          <Card className="p-4 mb-4 border-destructive/50 bg-destructive/5">
            <p className="text-sm text-destructive">⚠️ {error}. Showing cached data if available.</p>
          </Card>
        )}

        <IpoSearchMatches query={search} />

        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <StockLoadingAnimation />
            </motion.div>
          ) : (
            <motion.div key="content" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                <p className="text-sm text-muted-foreground flex items-center gap-2">
                  {filtered.length > 0
                    ? `${filtered.length} stocks matching criteria`
                    : "No stocks match your filters - try clearing search or changing the sector"}
                  {bgRefreshing && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-orange animate-pulse">
                      <Loader2 className="w-3 h-3 animate-spin" /> Refreshing prices...
                    </span>
                  )}
                </p>
                
                {/* View Toggles */}
                <div role="tablist" aria-label="Screener view" className="flex bg-muted rounded-lg p-1 self-start sm:self-auto max-w-full overflow-x-auto">
                  {VIEW_TABS.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={viewMode === id}
                      onClick={() => setViewMode(id)}
                      className={`shrink-0 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1.5 ${viewMode === id ? "bg-background text-foreground " : "text-muted-foreground hover:text-foreground"}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" /> {label}
                    </button>
                  ))}
                </div>
              </div>

              {viewMode === "chart" ? (
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="min-h-[50vh]">
                  <Suspense fallback={<StockLoadingAnimation />}>
                    <ChartCompare stocks={compareUniverse} selected={compareSymbols} onChange={setCompareSymbols} />
                  </Suspense>
                </motion.div>
              ) : viewMode === "fundamentals" ? (
                <FundamentalsTable rows={filtered} limit={rowLimit} summaries={summaries} onOpen={(symbol) => navigate(`/stock/${encodeURIComponent(symbol)}`)} onAnalyse={analyseSymbol} />
              ) : viewMode === "technicals" ? (
                <MetricTable
                  rows={filtered} limit={rowLimit}
                  metricRows={metricRows}
                  columns={TECHNICAL_COLUMNS}
                  note="Indicators computed daily from each stock's own split-adjusted bars. Readings describe where an indicator sits, not what to do."
                  onOpen={(symbol) => navigate(`/stock/${encodeURIComponent(symbol)}`)} onAnalyse={analyseSymbol}
                />
              ) : viewMode === "scores" ? (
                <MetricTable
                  rows={filtered} limit={rowLimit}
                  metricRows={metricRows}
                  columns={SCORE_COLUMNS}
                  note="Factor scores are percentiles (0-100) among the tracked stocks and move as the others do. Magic Formula excludes financials. Piotroski shows passed/testable."
                  onOpen={(symbol) => navigate(`/stock/${encodeURIComponent(symbol)}`)} onAnalyse={analyseSymbol}
                />
              ) : viewMode === "custom" ? (
                <MetricTable
                  rows={filtered} limit={rowLimit}
                  metricRows={metricRows}
                  columns={customColumns}
                  note={rules.length > 0 ? "Columns follow the metrics in your custom screen." : "Add a rule below to screen on any metric; its column appears here."}
                  onOpen={(symbol) => navigate(`/stock/${encodeURIComponent(symbol)}`)} onAnalyse={analyseSymbol}
                />
              ) : viewMode === "risk" ? (
                <RiskTable rows={filtered} limit={rowLimit} summaries={riskSummaries} onOpen={(symbol) => navigate(`/stock/${encodeURIComponent(symbol)}`)} onAnalyse={analyseSymbol} />
              ) : viewMode === "heatmap" ? (
                <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="min-h-[50vh]">
                  <StockHeatmap stocks={filtered} maxItems={150} />
                </motion.div>
              ) : (
              <>
              {/* Phones: one card per stock, sorted with a native picker. The table below is tablet and desktop only. */}
              <div className="md:hidden">
                <label className="mb-3 flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted-foreground">Sort by</span>
                  <select
                    value={`${sortKey}:${sortDir}`}
                    onChange={(e) => { const [k, d] = e.target.value.split(":"); setSortKey(k as SortKey); setSortDir(d as "asc" | "desc"); }}
                    className="h-11 rounded-md border border-input bg-background px-3 text-sm font-medium"
                  >
                    <option value="market_cap:desc">Market cap, largest</option>
                    <option value="change_pct:desc">Today's change, highest</option>
                    <option value="change_pct:asc">Today's change, lowest</option>
                    <option value="price:desc">Price, highest</option>
                    <option value="pe:asc">P/E, lowest</option>
                    <option value="symbol:asc">Name, A to Z</option>
                  </select>
                </label>
                <ul className="divide-y divide-border/60 overflow-hidden rounded-surface border border-border bg-card">
                  {shown.map((s) => {
                    const range = s.high_52 - s.low_52;
                    const pct52 = range > 0 ? Math.min(100, Math.max(0, ((s.price - s.low_52) / range) * 100)) : null;
                    return (
                      <li key={s.symbol} className="flex items-center gap-2 pl-2">
                        <WatchlistButton symbol={s.symbol} name={s.name} />
                        <Link to={`/stock/${encodeURIComponent(s.symbol)}`} className="flex min-h-[64px] min-w-0 flex-1 items-center justify-between gap-3 py-3 pr-4 active:bg-muted/50">
                          <span className="min-w-0">
                            <span className="block font-semibold text-foreground">{s.symbol}</span>
                            <span className="block truncate text-[13px] text-muted-foreground">{s.name}</span>
                            <span className="mt-1 block text-xs text-muted-foreground">
                              {formatMarketCap(s.market_cap)}{s.pe > 0 ? ` · P/E ${s.pe.toFixed(1)}` : ""}{pct52 !== null ? ` · 52W at ${Math.round(pct52)}%` : ""}
                            </span>
                          </span>
                          <span className="shrink-0 text-right tabular-nums">
                            <span className="block font-semibold text-foreground">₹{s.price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            <span className={`block text-sm font-medium ${s.change_pct >= 0 ? "text-gain" : "text-destructive"}`}>{signedPercent(s.change_pct)}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <Card className="max-h-[75vh] overflow-auto max-md:hidden">
                {/* The card scrolls both ways, so the header row sticks inside it;
                    with overflow-x only it clipped the sticky header and never stuck. */}
                <table aria-label="Stock screener" className="w-full text-sm tabular-nums">
                  <thead className="sticky top-0 z-10 bg-card">
                    <tr className="border-b border-border bg-muted/50">
                      {([["symbol", "Stock"], ["price", "Price"], ["change_pct", "Change"], ["market_cap", "Market Cap"], ["pe", "P/E"]] as [SortKey, string][]).map(([key, label]) => (
                        <th key={key} className={`${key === "symbol" ? "text-left" : "text-right"} whitespace-nowrap px-4 py-3 font-medium text-muted-foreground`}>
                          <button type="button" onClick={() => toggleSort(key)} className="inline-flex items-center gap-1 rounded-sm transition-colors hover:text-foreground">
                            {label} <ArrowUpDown className="w-3 h-3" aria-hidden />
                          </button>
                          {SORT_TERMS[key] && <> <TermInfo id={SORT_TERMS[key]} /></>}
                        </th>
                      ))}
                      <th className="text-left px-4 py-3 font-medium text-muted-foreground"><Term id="week-52">52W Range</Term></th>
                      <th className="text-right px-4 py-3 font-medium text-muted-foreground"><Term id="volume">Volume</Term></th>
                      <th className="whitespace-nowrap text-right px-4 py-3 font-medium text-muted-foreground"><Term id="delivery-pct">Deliv %</Term></th>
                      <th className="text-right px-4 py-3 font-medium text-muted-foreground">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((s, i) => {
                      const range = s.high_52 - s.low_52;
                      const pct52 = range > 0 ? ((s.price - s.low_52) / range) * 100 : 50;
                      return (
                        <tr key={s.symbol} onClick={openRow(s.symbol)} title={`Open ${s.name}`} className="border-b border-border/50 hover:bg-muted/40 transition-colors cursor-pointer group/row">
                          <td className="px-4 py-3">
                            <div className="flex items-start gap-1.5">
                            <WatchlistButton symbol={s.symbol} name={s.name} className="-ml-1.5 mt-0.5" />
                            {/* The 159 prerendered /stock/:symbol pages had no inbound
                                link from anywhere in the app - reachable only by typing
                                the URL or arriving from search. The screener lists the
                                same screener_stocks universe those routes are derived
                                from, so every row here is the natural way in. */}
                            <Link
                              to={`/stock/${encodeURIComponent(s.symbol)}`}
                              className="group inline-block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                              aria-label={`${s.symbol} ${s.name}: view financials`}
                            >
                              <div className="font-semibold text-foreground group-hover:text-primary group-focus-visible:text-primary transition-colors">
                                {s.symbol}
                              </div>
                              <div className="text-xs text-muted-foreground">{s.name}</div>
                            </Link>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-foreground">
                            ₹{s.price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            {s.eod && <span className="ml-1 align-middle text-xs font-semibold text-muted-foreground" title="Last NSE close (end of day)">EOD</span>}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className={`inline-flex items-center gap-1 font-medium ${s.change_pct >= 0 ? "text-gain" : "text-destructive"}`}>
                              {s.change_pct >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                              {signedPercent(s.change_pct)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right text-foreground">{formatMarketCap(s.market_cap)}</td>
                          {/* Plain figure: badge colours by P/E band read as cheap / expensive. */}
                          <td className="px-4 py-3 text-right">
                            {s.pe > 0 ? s.pe.toFixed(1) : <span className="text-muted-foreground text-xs">-</span>}
                          </td>
                          <td className="px-4 py-3 min-w-[148px] sm:min-w-[180px]">
                            {s.high_52 > 0 ? (
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <span>₹{s.low_52.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>
                                <div className="flex-1 h-1.5 bg-muted rounded-full relative">
                                  <div className="absolute left-0 top-0 h-full bg-muted-foreground/50 rounded-full" style={{ width: `${Math.min(100, Math.max(0, pct52))}%` }} />
                                </div>
                                <span>₹{s.high_52.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>
                              </div>
                            ) : <span className="text-muted-foreground text-xs">-</span>}
                          </td>
                          <td className="px-4 py-3 text-right text-muted-foreground">
                            {s.volume > 0 ? `${(s.volume / 1000000).toFixed(1)}M` : "-"}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {deliveryMap[s.symbol] != null
                              ? <span className={deliveryMap[s.symbol] >= 60 ? "text-secondary font-semibold" : "text-muted-foreground"}>{deliveryMap[s.symbol].toFixed(1)}%</span>
                              : <span className="text-muted-foreground text-xs">-</span>}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                title={compareSymbols.includes(s.symbol) ? "In chart comparison" : "Add to chart comparison"}
                                aria-label={`Add ${s.symbol} to chart comparison`}
                                className={`border-primary/30 bg-transparent min-h-[44px] md:min-h-0 md:h-8 w-9 p-0 ${compareSymbols.includes(s.symbol) ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-primary hover:bg-primary/10"}`}
                                onClick={(e) => { e.stopPropagation(); addToChart(s.symbol); }}
                              >
                                <LineChart className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-foreground border-border hover:bg-muted bg-transparent text-xs min-h-[44px] md:min-h-0 md:h-8 px-3"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setAnalyzingStock(s);
                                }}
                              >
                                <Bot className="w-3.5 h-3.5 mr-1" /> AI analysis
                              </Button>
                              <Link
                                to={`/stock/${encodeURIComponent(s.symbol)}`}
                                aria-label={`Open ${s.name} stock page`}
                                className="inline-flex items-center gap-0.5 rounded-md px-2.5 min-h-[44px] md:min-h-0 md:h-8 text-xs font-semibold text-muted-foreground hover:text-primary hover:border-primary/50 transition-colors bg-card"
                              >
                                Open <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover/row:translate-x-0.5" />
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>
              </>
              )}

              {viewMode !== "chart" && viewMode !== "heatmap" && filtered.length > shown.length && !isPrerender() && (
                <div className="mt-4 flex justify-center">
                  <Button variant="outline" size="sm" onClick={() => setVisibleRows((n) => n + PAGE_ROWS)}>
                    Show {Math.min(PAGE_ROWS, filtered.length - shown.length)} more of {filtered.length - shown.length}
                  </Button>
                </div>
              )}

              <p className="text-xs text-muted-foreground mt-4 text-center">
                Prices may be delayed up to 15 minutes and refresh every 5. Fundamentals from company filings, rebuilt daily.
                Delivery % from NSE's end-of-day bhavcopy. Stocks marked EOD are outside the live universe and show their last NSE close.
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Movers and the EOD smart-money boards follow the screen rather than
            preceding it: above it they pushed the results table ~2,000px down,
            below the first screen on a desktop. */}
        <div className="mt-10 space-y-8">
          {!loading && stocks.length > 0 && (
            <MarketMovers stocks={stocks} onPick={addToChart} />
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 empty:hidden">
            <BulkBlockDeals />
            <CircuitWatch rows={bhavRows} asOf={bhavAsOf} loading={bhavLoading} />
          </div>
        </div>

        {/* Lazy: recharts only downloads when an analysis is opened */}
        {analyzingStock && (
          <Suspense fallback={null}>
            <AIAnalysisModal
              isOpen
              onClose={() => setAnalyzingStock(null)}
              stock={{
                name: analyzingStock.name,
                symbol: analyzingStock.symbol,
                price: analyzingStock.price,
                change_pct: analyzingStock.change_pct,
                pe: analyzingStock.pe,
                high_52: analyzingStock.high_52,
                low_52: analyzingStock.low_52,
                day_high: analyzingStock.day_high,
                day_low: analyzingStock.day_low,
                volume: analyzingStock.volume,
                market_cap: analyzingStock.market_cap,
                sector: analyzingStock.sector,
              }}
            />
          </Suspense>
        )}
      </main>
      <Footer />
      <WhatsAppButton />
    </div>
  </PageTransition>
  );
};

export default StockScreenerPage;
