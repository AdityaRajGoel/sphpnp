import { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import WhatsAppButton from "@/components/WhatsAppButton";
import PageTransition from "@/components/PageTransition";
import FAQ from "@/components/FAQ";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import NotFound from "@/pages/NotFound";
import IndexOverview from "@/components/markets/IndexOverview";
import IndexPointsSection from "@/components/markets/IndexPointsSection";
import IndexFollowers from "@/components/links/IndexFollowers";
import SectorBlocks, { SectorBlocksLoading } from "@/components/sectors/SectorBlocks";
import SectorNav from "@/components/sectors/SectorNav";
import SectorSeason from "@/components/results/SectorSeason";
import { IndexMonths } from "@/components/world/MonthByMonth";
import { useScreenerUniverse } from "@/hooks/useScreenerUniverse";
import { displayMetric, formatMetric, METRIC_BY_ID, type MetricRow } from "@/lib/screener-metrics";
import { fixed2, marketCapFormatter } from "@/lib/format-market";
import { median } from "@/lib/stock-peers";
import { INDEX_NAMES, indexBySlug, indexTitle, listSlug, loadConstituents, loadIndexHistory, loadIndexValuation, loadIndexWeights, tally, WEIGHTED_INDICES } from "@/lib/market-lists";
import { AutoTerm } from "@/components/ui/term";
import { indexMetaDescription, indexPageTitle } from "@/lib/seo-title";

const COLUMNS = ["price", "market_cap", "pe", "pb", "roe", "sales_growth_yoy"].map((id) => METRIC_BY_ID.get(id)!);
/** Phones keep price and market cap; the rest would push the table off the card. */
const PHONE_COLUMNS = new Set(["price", "market_cap"]);
const columnVisibility = (id: string) => (PHONE_COLUMNS.has(id) ? "" : "hidden sm:table-cell");
const BASE = "https://www.sphpnp.com";

type Row = { symbol: string; name: string; industry: string | null; metrics: MetricRow | undefined };
const TOP = 10;

const fmtDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const cap = (r: Row) => r.metrics?.quote?.market_cap ?? 0;
/** Meta descriptions stop near 160 characters; cut at a word, not mid-word. */
const clip = (text: string, max = 158) => (text.length <= max ? text : `${text.slice(0, text.lastIndexOf(" ", max))}…`);
const listNames = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/**
 * One page per NSE index (/indices/:slug) and per tracked sector
 * (/sectors/:slug): the constituents with their figures, an answer-first
 * summary and FAQ written from those figures. Answers the "nifty 50 stocks
 * list" and "banking stocks in India" searches and links every tracked name to
 * its stock page. Marked data-list-state="ready" for scripts/prerender.js.
 */
export default function MarketListPage({ kind }: { kind: "index" | "sector" }) {
  const navigate = useNavigate();
  const { slug } = useParams<{ slug: string }>();
  const universe = useScreenerUniverse();
  const indexName = kind === "index" ? indexBySlug(slug) : null;

  const constituents = useQuery({
    queryKey: ["index-constituents", indexName],
    queryFn: () => loadConstituents(indexName!),
    enabled: indexName !== null,
    staleTime: 60 * 60_000,
  });
  const valuation = useQuery({
    queryKey: ["index-valuation", indexName],
    queryFn: () => loadIndexValuation(indexName!),
    enabled: indexName !== null,
    staleTime: 60 * 60_000,
  });

  // Same key as IndexOverview's query, so one request; read here only so the
  // page reports "ready" to the prerenderer once the overview has its data.
  const history = useQuery({
    queryKey: ["index-history", indexName],
    queryFn: () => loadIndexHistory(indexName!),
    enabled: indexName !== null,
    staleTime: 60 * 60_000,
  });

  const weighted = useQuery({
    queryKey: ["index-weights", indexName],
    queryFn: () => loadIndexWeights(indexName!),
    enabled: indexName !== null && WEIGHTED_INDICES.includes(indexName),
    staleTime: 60 * 60_000,
    retry: 1,
  });

  const sectorName = useMemo(() => {
    if (kind !== "sector" || !universe.data) return null;
    for (const r of universe.data.values()) {
      const s = r.quote?.sector;
      if (s && s !== "General" && listSlug(s) === slug) return s;
    }
    return null;
  }, [kind, universe.data, slug]);

  const rows: Row[] = useMemo(() => {
    const u = universe.data;
    const list: Row[] = kind === "index"
      ? (constituents.data ?? []).map((c) => ({ symbol: c.symbol, name: u?.get(c.symbol)?.quote?.name ?? c.company ?? c.symbol, industry: c.industry, metrics: u?.get(c.symbol) }))
      : [...(u?.values() ?? [])].filter((r) => r.quote?.sector === sectorName).map((r) => ({ symbol: r.symbol, name: r.quote?.name ?? r.symbol, industry: sectorName, metrics: r }));
    return list.sort((a, b) => cap(b) - cap(a) || a.name.localeCompare(b.name));
  }, [kind, constituents.data, universe.data, sectorName]);

  const loading = universe.isLoading || constituents.isLoading || valuation.isLoading || history.isLoading || weighted.isLoading;
  if (kind === "index" && !indexName) return <NotFound />;
  if (kind === "sector" && !loading && !sectorName) return <NotFound />;

  const title = kind === "index" ? indexTitle(indexName!) : `${sectorName ?? ""} stocks`;
  const heading = kind === "index" ? `${title} stocks: list of all ${rows.length || ""} companies` : `${sectorName} stocks in India: ${rows.length} NSE companies`;
  const asOf = kind === "index" ? constituents.data?.[0]?.as_of : null;
  const leaders = rows.filter((r) => cap(r) > 0).slice(0, 3).map((r) => r.name);
  const industries = kind === "index" ? tally(rows, (r) => r.industry) : [];
  const v = valuation.data;
  const weights = weighted.data ?? null;
  const heaviest = weights ? rows.flatMap((r) => { const w = weights.bySymbol.get(r.symbol); return w === undefined ? [] : [{ name: r.name, weight: w }]; }).sort((a, b) => b.weight - a.weight) : [];
  const topShare = heaviest.slice(0, TOP).reduce((sum, r) => sum + r.weight, 0);
  // Whether to say it at all: a list whose names no longer match the month's file would give a wrong total.
  const weightLine = weights && heaviest.length > TOP
    ? `${heaviest[0].name} has the largest weight, ${heaviest[0].weight.toFixed(2)}%, and the top ${TOP} stocks make up ${topShare.toFixed(1)}% of the index as of ${fmtDate(weights.as_of)}.`
    : "";
  const metricOf = (id: string) => rows.map((r) => (r.metrics ? METRIC_BY_ID.get(id)!.get(r.metrics) : null));
  const formatCap = marketCapFormatter(metricOf("market_cap"));
  // Only a positive P/E is a multiple, the same rule as the peer medians.
  const medPe = median(metricOf("pe").filter((x) => x !== null && x > 0));
  const medRoe = median(metricOf("roe"));

  const answer = kind === "index"
    ? [
        `The ${title} has ${rows.length} stocks${asOf ? ` as of ${fmtDate(asOf)}` : ""}.`,
        v?.close ? `It closed at ${fixed2(v.close)} on ${fmtDate(v.trade_date)}${v.pe ? `, at a P/E of ${v.pe.toFixed(2)}` : ""}${v.pb ? `, P/B of ${v.pb.toFixed(2)}` : ""}${v.div_yield ? ` and a dividend yield of ${v.div_yield.toFixed(2)}%` : ""}.` : "",
        leaders.length ? `The largest by market capitalisation are ${listNames(leaders)}.` : "",
        weightLine,
        industries.length > 1 ? `${industries[0].name} is its biggest industry, with ${industries[0].count} of the ${rows.length} stocks.` : "",
      ].filter(Boolean).join(" ")
    : [
        `We track ${rows.length} ${sectorName} stocks listed on NSE.`,
        leaders.length ? `The largest by market capitalisation are ${listNames(leaders)}.` : "",
        medPe !== null ? `Their median P/E is ${medPe.toFixed(1)}${medRoe !== null ? ` and median return on equity ${medRoe.toFixed(1)}%` : ""}.` : "",
      ].filter(Boolean).join(" ");

  const faq = rows.length === 0 ? [] : [
    kind === "index"
      ? { q: `How many stocks are in the ${title}?`, a: `${rows.length} stocks${asOf ? `, per the constituent list NSE Indices published for ${fmtDate(asOf)}` : ""}. The list is reviewed twice a year, so names change.` }
      : { q: `How many ${sectorName} stocks are listed on NSE?`, a: `This page covers the ${rows.length} ${sectorName} companies in the universe we track, not every listed company in the sector.` },
    ...(leaders.length ? [{ q: `Which are the largest ${kind === "index" ? `${title} stocks` : `${sectorName} companies`}?`, a: `By market capitalisation: ${listNames(leaders)}.` }] : []),
    ...(weightLine ? [{ q: `Which stock has the highest weightage in the ${title}?`, a: `${weightLine} The next are ${listNames(heaviest.slice(1, 5).map((r) => `${r.name} (${r.weight.toFixed(2)}%)`))}. A weight follows the value of the shares open to public trading, so it moves with prices.` }] : []),
    ...(kind === "index" && v?.pe ? [{ q: `What is the P/E ratio of the ${title}?`, a: `${v.pe.toFixed(2)} on ${fmtDate(v.trade_date)}, from NSE's daily index data${v.pb ? `, with a P/B of ${v.pb.toFixed(2)}` : ""}.` }] : []),
    ...(kind === "sector" && medPe !== null ? [{ q: `What is the average P/E of ${sectorName} stocks?`, a: `The median P/E across the ${rows.length} tracked ${sectorName} stocks is ${medPe.toFixed(1)}, counting profitable companies only.` }] : []),
    ...(industries.length > 1 ? [{ q: `Which industries make up the ${title}?`, a: industries.slice(0, 5).map((i) => `${i.name} (${i.count})`).join(", ") + "." }] : []),
  ];

  /** On a phone the weight takes the place of the market cap. */
  const visibility = (id: string) => (weightLine && id === "market_cap" ? "hidden sm:table-cell" : columnVisibility(id));

  const indexFacts = { title, count: rows.length, close: v?.close ?? null, changePct: v?.change_pct ?? null, pe: v?.pe ?? null, tradeDate: v?.trade_date ?? asOf ?? null };
  const crumbs = [{ name: "Home", url: "/" }, { name: "Indices & sectors", url: "/indices" }, { name: title }];

  return (
    <PageTransition>
      <div className="min-h-svh bg-background">
        <SEOHead
          title={kind === "index" ? indexPageTitle(indexFacts) : `${sectorName ?? "Sector"} Stocks in India: List, P/E, Market Cap`}
          description={(kind === "index" ? indexMetaDescription(indexFacts) : null) ?? (clip(answer) || `Constituents of the ${title} with price, market cap, P/E, P/B and ROE.`)}
          breadcrumbs={crumbs}
          faqItems={faq.map((f) => ({ question: f.q, answer: f.a }))}
          dateModified={asOf ?? v?.trade_date ?? undefined}
          jsonLd={rows.length ? {
            "@type": "ItemList",
            name: heading,
            numberOfItems: rows.length,
            itemListElement: rows.slice(0, 50).map((r, i) => ({ "@type": "ListItem", position: i + 1, name: r.name, ...(r.metrics ? { url: `${BASE}/stock/${encodeURIComponent(r.symbol)}` } : {}) })),
          } : undefined}
        />
        <Header />
        <VisibleBreadcrumbs items={crumbs} />
        <main className="container mx-auto px-4 py-8 max-sm:pt-4" data-list-state={loading ? "loading" : rows.length ? "ready" : "empty"}>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">{heading}</h1>
          {/* An index page's loading block runs past the fold: its answer, overview and table all
              land at once, so nothing on screen has to move for them. */}
          {loading ? <Skeleton className={`mt-4 w-full max-w-3xl ${kind === "index" ? "h-[44rem]" : "h-16"}`} /> : <p className="mt-4 max-w-3xl text-lg leading-relaxed">{answer}</p>}
          {!loading && (indexName === "NIFTY 50" || indexName === "NIFTY 500") && (
            <p className="mt-2 text-sm">
              <Link to="/markets/gift-nifty" className="text-primary underline underline-offset-4">GIFT Nifty today</Link>{" "}shows the futures level and its gap to the Nifty 50's last close.
            </p>
          )}

          {kind === "sector" && (loading || !sectorName ? <SectorBlocksLoading /> : (
            <>
              <p className="mt-3 text-sm"><a href="#constituents" className="font-medium underline underline-offset-4">{`Go to the list of ${rows.length} stocks`}</a></p>
              <SectorBlocks sector={sectorName} rows={rows} />
              <SectorSeason sector={sectorName} />
            </>
          ))}

          {kind === "index" && !loading && (
            <IndexOverview
              indexName={indexName!}
              title={title}
              movers={rows.map((r) => ({ symbol: r.symbol, name: r.name, change_pct: r.metrics ? METRIC_BY_ID.get("change_pct")!.get(r.metrics) : null, linked: Boolean(r.metrics) }))}
            />
          )}

          {weights && history.data && <IndexPointsSection title={title} weights={weights} days={history.data} names={new Map(rows.map((r) => [r.symbol, r.name]))} />}

          {kind === "index" && <IndexMonths indexName={indexName!} name={title} />}

          {industries.length > 1 && (
            <section aria-labelledby="industries" className="mt-8">
              <h2 id="industries" className="text-h3">Industry breakdown</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {industries.map((i) => (
                  <li key={i.name} className="rounded-md px-2.5 py-1 text-sm bg-card">{i.name} <span className="tabular-nums text-muted-foreground">{i.count}</span></li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="constituents" className="mt-8">
            <h2 id="constituents" className="scroll-mt-24 text-h3">{kind === "index" ? `${title} constituents` : `All ${sectorName} stocks`}, by market cap</h2>
            <p className="mt-1 text-sm text-muted-foreground">Select a company to open its stock page: price history, financials, shareholding and research profile.</p>
            <Card className="mt-3 overflow-hidden p-0">
              {loading ? <Skeleton className="h-96 w-full" /> : (
                <div className="overflow-x-auto">
                  <table aria-labelledby="constituents" className="w-full text-sm sm:min-w-[760px]">
                    <thead>
                      <tr className="border-b bg-muted/40">
                        <th scope="col" className="hidden p-3 text-left font-medium sm:table-cell">#</th>
                        <th scope="col" className="sticky left-0 z-10 bg-card p-3 text-left font-medium">Company</th>
                        {/* Industry is the widest column and the least needed on a phone. */}
                        {kind === "index" && <th scope="col" className="hidden p-3 text-left font-medium sm:table-cell">Industry</th>}
                        {weightLine && <th scope="col" title="Share of the index at the last month end" className="whitespace-nowrap p-3 text-right font-medium">Weight</th>}
                        {COLUMNS.map((m) => <th key={m.id} scope="col" title={m.title} className={`whitespace-nowrap p-3 text-right font-medium ${visibility(m.id)}`}><AutoTerm>{m.label}</AutoTerm></th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        // The whole row opens the stock page; the name stays a real link for
                        // keyboards, crawlers and opening in a new tab.
                        <tr key={r.symbol} onClick={r.metrics ? (e) => { if (!(e.target as HTMLElement).closest("a")) navigate(`/stock/${encodeURIComponent(r.symbol)}`); } : undefined} className={`group border-b last:border-0 ${r.metrics ? "cursor-pointer hover:bg-muted/40" : ""}`}>
                          <td className="hidden p-3 tabular-nums text-muted-foreground sm:table-cell">{i + 1}</td>
                          <th scope="row" className="sticky left-0 z-10 bg-card p-3 text-left font-normal">
                            {r.metrics
                              ? <Link to={`/stock/${encodeURIComponent(r.symbol)}`} className="font-medium text-foreground underline-offset-4 group-hover:text-secondary group-hover:underline">{r.name}</Link>
                              : <span>{r.name}</span>}
                            <span className="ml-2 tabular-nums text-xs text-muted-foreground">{r.symbol}</span>
                            {r.metrics && <ChevronRight className="ml-1 hidden sm:inline h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-secondary" aria-hidden />}
                          </th>
                          {kind === "index" && <td className="hidden p-3 text-muted-foreground sm:table-cell">{r.industry ?? "—"}</td>}
                          {weightLine && <td className="whitespace-nowrap p-3 text-right tabular-nums">{weights?.bySymbol.has(r.symbol) ? `${weights.bySymbol.get(r.symbol)!.toFixed(2)}%` : "—"}</td>}
                          {COLUMNS.map((m) => <td key={m.id} className={`whitespace-nowrap p-3 text-right tabular-nums ${visibility(m.id)}`}>{m.id === "market_cap" ? formatCap(r.metrics ? m.get(r.metrics) : null) : r.metrics ? displayMetric(m, r.metrics) : formatMetric(null, m.unit)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            <p className="mt-2 text-xs text-muted-foreground">
              {kind === "index" ? `Constituents${weightLine && weights ? ` and weights at ${fmtDate(weights.as_of)}` : ""} from NSE Indices; figures for the stocks we track, updated daily. ` : "Sector as classified in our tracked universe. "}
              Prices are end-of-day snapshots and refresh live on each stock's page. Not investment advice.
            </p>
          </section>

          {kind === "index" && <IndexFollowers indexName={indexName!} title={title} />}

          {kind === "sector" && sectorName && universe.data && <SectorNav sector={sectorName} universe={universe.data} />}

          <nav aria-label="Other indices" className="mt-10">
            <h2 className="text-h3">Other NSE indices</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {INDEX_NAMES.filter((n) => n !== indexName).map((n) => (
                <li key={n}><Link to={`/indices/${listSlug(n)}`} className="inline-block rounded-md border px-2.5 py-1 text-sm hover:border-secondary/50 hover:text-secondary">{indexTitle(n)}</Link></li>
              ))}
            </ul>
          </nav>
        </main>
        {faq.length > 0 && <FAQ title={`${title}: common questions`} subtitle="Answered from the figures on this page." items={faq} />}
        <Footer />
        <WhatsAppButton />
      </div>
    </PageTransition>
  );
}

