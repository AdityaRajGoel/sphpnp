import { lazy, Suspense, useMemo } from "react";
import { CompanyLogo } from "@/components/CompanyLogo";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import WhatsAppButton from "@/components/WhatsAppButton";
import { COMPANY_MAIN, FOLDED_STACK } from "@/lib/page-layout";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import FAQ from "@/components/FAQ";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { onTodaysShares } from "../../supabase/functions/_shared/price-adjust";
import { loadCorporateActions, loadEodHistory, loadSecurity, summarise } from "@/lib/lite-stock";
import { trailingReturns } from "@/lib/index-performance";
import { useStockStatements } from "@/hooks/useStockStatements";
import type { CorporateAction } from "@/hooks/useStockFundamentals";
import { useStockDisclosures } from "@/hooks/useStockDisclosures";
import { useCompanyEvents } from "@/hooks/useCompanyEvents";
import { useFilingFacts } from "@/hooks/useFilingFacts";
import { hasCompanySection, useCompanyProfile } from "@/hooks/use-company-profile";
import { fallbackStats, googleRoe } from "@/lib/statements";
import { shortDate } from "@/lib/market-data";
import SectionHeader from "@/components/ui/section-header";
import { Term, AutoTerm } from "@/components/ui/term";
import RangeBar from "@/components/stock/RangeBar";
import { useCompanyLinks } from "@/hooks/useCompanyLinks";
import { useBusinessPeers, useResultReactions } from "@/hooks/useStockContext";
import { pageFinder, shortCompanyName } from "@/lib/company-links";
import MobileSection from "@/components/mobile/MobileSection";
import BseAnnouncements from "@/components/stock/BseAnnouncements";
import CompanyDocuments from "@/components/stock/CompanyDocuments";
import CorporateActionsList from "@/components/stock/CorporateActionsList";
import CompanyProfileCard from "@/components/stock/CompanyProfileCard";
import EfficiencyDays from "@/components/stock/EfficiencyDays";
import InsiderTrades from "@/components/stock/InsiderTrades";
import KeyMetricsGrid from "@/components/stock/KeyMetricsGrid";
import LatestResults from "@/components/stock/LatestResults";
import LegalWatch from "@/components/stock/LegalWatch";
import NewsFilingsTimeline from "@/components/stock/NewsFilingsTimeline";
import OffListStock from "@/components/stock/OffListStock";
import PledgeTrend from "@/components/stock/PledgeTrend";
import RedFlagsCard from "@/components/stock/RedFlagsCard";
import SebiActionsList from "@/components/stock/SebiActionsList";
import ShareholdingTable from "@/components/stock/ShareholdingTable";
import HoldingStreaks from "@/components/stock/HoldingStreaks";
import ConnectionsLink from "@/components/links/ConnectionsLink";
import StockDeals from "@/components/stock/StockDeals";
import StockExchangeFilings from "@/components/stock/StockExchangeFilings";
import StockIndexLinks from "@/components/stock/StockIndexLinks";
import { signedPercent, signedNumber } from "@/lib/format-market";

// recharts only for visitors who reach the chart; the page itself is small.
const LiteStockChart = lazy(() => import("@/components/stock/LiteStockChart"));
const BusinessSegments = lazy(() => import("@/components/stock/BusinessSegments"));
const BoardGovernance = lazy(() => import("@/components/stock/BoardGovernance"));
const SustainabilityFacts = lazy(() => import("@/components/stock/SustainabilityFacts"));
const AboutBusiness = lazy(() => import("@/components/stock/AboutBusiness"));
const OrdersAndDeals = lazy(() => import("@/components/stock/OrdersAndDeals"));
const ThemeChips = lazy(() => import("@/components/themes/ThemeChips"));
const StockBonds = lazy(() => import("@/components/stock/StockBonds"));
const StockEtfs = lazy(() => import("@/components/stock/StockEtfs"));
const ForeignParent = lazy(() => import("@/components/stock/ForeignParent"));
const LongTermGrowth = lazy(() => import("@/components/stock/LongTermGrowth"));
const IpoOrigin = lazy(() => import("@/components/stock/IpoOrigin"));
const MoneyRaisedReports = lazy(() => import("@/components/stock/MoneyRaisedReports"));
const RelatedPartyDeals = lazy(() => import("@/components/stock/RelatedPartyDeals"));
const GroupCompanies = lazy(() => import("@/components/stock/GroupCompanies"));
const NamedInFilings = lazy(() => import("@/components/stock/NamedInFilings"));
const ClosestCompanies = lazy(() => import("@/components/stock/ClosestCompanies"));
const EarlyNumbers = lazy(() => import("@/components/stock/EarlyNumbers"));
const ResultReactions = lazy(() => import("@/components/stock/ResultReactions"));
const RiskPanel = lazy(() => import("@/components/stock/RiskPanel"));
const ShareholderVotes = lazy(() => import("@/components/stock/ShareholderVotes"));
const StatementsSection = lazy(() => import("@/components/stock/StatementsSection"));
const StockCharts = lazy(() => import("@/components/stock/StockCharts"));

const NO_ACTIONS: CorporateAction[] = [];
const rupees = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : signedPercent(v));
const tone = (v: number | null | undefined) => (!v ? "text-muted-foreground" : v > 0 ? "text-gain" : "text-destructive");
const count = (v: number | null | undefined) => (v === null || v === undefined ? "—" : Math.round(v).toLocaleString("en-IN"));

/**
 * /stock/:symbol for NSE stocks outside the screener universe: the price,
 * the day, the year's range and returns, delivery and volume, and the listing
 * facts from NSE's own files; then the full page's own panels for everything we
 * hold on the company - results, statements, shareholding, documents, filings,
 * deals and news. Each panel shows nothing when it has no data. What stays with
 * the screener's stocks is what needs its live quote: scores and AI reports.
 */
export default function LiteStockPage({ symbol }: { symbol: string }) {
  const security = useQuery({ queryKey: ["nse-security", symbol], queryFn: () => loadSecurity(symbol), staleTime: 24 * 60 * 60_000 });
  const history = useQuery({ queryKey: ["eod-history", symbol], queryFn: () => loadEodHistory(symbol), staleTime: 60 * 60_000 });
  const actionsQuery = useQuery({ queryKey: ["corporate-actions", symbol], queryFn: () => loadCorporateActions(symbol), staleTime: 60 * 60_000 });
  const actions = actionsQuery.data ?? NO_ACTIONS;
  const bars = useMemo(() => onTodaysShares(history.data ?? [], actions), [history.data, actions]);
  const s = useMemo(() => summarise(bars), [bars]);
  const returns = useMemo(() => trailingReturns(bars), [bars]);
  // Financials arrive as the screener.in pass reaches this stock; shown when they exist.
  const st = useStockStatements(symbol);
  const hasStatements = Object.keys(st.statements).length > 0;
  const disclosures = useStockDisclosures(symbol);
  const facts = useFilingFacts(symbol);
  const events = useCompanyEvents(symbol);
  const companyProfile = useCompanyProfile(symbol);
  const showCompany = hasCompanySection(companyProfile, facts);
  const links = useCompanyLinks("stock", symbol);
  const findPage = useMemo(() => pageFinder(links?.named ?? []), [links]);
  const peers = useBusinessPeers(symbol, companyProfile.data?.profile.sub_industry);
  const reactions = useResultReactions(symbol);
  const { data: risk } = useQuery({
    queryKey: ["risk-from-bars", symbol, history.data?.at(-1)?.trade_date],
    queryFn: async () => (await import("@/lib/risk-from-bars")).loadRisk(history.data ?? [], actions),
    enabled: Boolean(history.data?.length && actionsQuery.data),
    staleTime: 60 * 60_000,
    retry: 1,
  });

  const loading = security.isLoading || history.isLoading || actionsQuery.isLoading || st.loading;
  if (!loading && (!security.data || !s)) return <OffListStock symbol={symbol} last={bars.at(-1) ?? null} />;

  const sec = security.data;
  const name = sec?.name ?? symbol;
  // "Limited" adds nine characters to every title and no meaning; the page keeps the full name.
  const shortName = name.replace(/\s+(limited|ltd\.?)$/i, "");
  const crumbs = [{ name: "Home", url: "/" }, { name: "Stocks", url: "/screener" }, { name: `${name} (${symbol})` }];
  const faq = s ? [
    { q: `What is the ${name} share price today?`, a: `${name} (NSE: ${symbol}) closed at ${rupees(s.last.close)} on ${shortDate(s.last.trade_date)}, ${pct(s.changePct)} on the day, from NSE's daily bhavcopy.` },
    { q: `What is the 52-week high and low of ${symbol}?`, a: `Over the last year ${symbol} traded between ${rupees(s.low52)} and ${rupees(s.high52)} on NSE.` },
    { q: `How do I buy ${name} shares?`, a: `Open a Demat and trading account through Rajat Finance and buy ${symbol} on NSE through the trading app, the web terminal or by calling our Panipat office.` },
  ] : [];

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title={`${shortName} (${symbol}) Share Price Today`}
        description={`${name} (NSE: ${symbol}) share price, 52-week high and low, returns and delivery % from NSE's daily data.`}
        breadcrumbs={crumbs}
        faqItems={faq.map((f) => ({ question: f.q, answer: f.a }))}
      />
      <Header />
      <main className={COMPANY_MAIN}>
        <VisibleBreadcrumbs inset items={crumbs} />
        {loading || !s || !sec ? <div className="space-y-4" aria-busy="true"><LoadingNotice label={`Loading ${name}`} /><Skeleton className="h-96 w-full" /></div> : (
          <div className={FOLDED_STACK} data-stock-state="lite">
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-4 max-[359px]:flex-col max-[359px]:gap-3">
                <CompanyLogo name={name} symbol={symbol} size="lg" />
                <div className="min-w-0">
                <h1 className="text-h1 break-words">{name}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{symbol}</Badge>
                  <Badge variant="outline">{sec.board === "sme" ? "NSE Emerge (SME)" : "NSE"} · {sec.series}</Badge>
                </div>
              </div>
              </div>
              <div className="sm:text-right">
                <div className="font-mono text-[2rem] font-medium leading-none tracking-[-0.03em] tabular-nums">{rupees(s.last.close)}</div>
                <div className={`text-sm font-semibold tabular-nums ${tone(s.changePct)}`}>{s.change !== null ? `${signedNumber(s.change)} ` : ""}({pct(s.changePct)})</div>
                <div className="text-xs text-muted-foreground">Close, {shortDate(s.last.trade_date)}</div>
              </div>
            </header>

            <section aria-labelledby="day" className="grid gap-4 md:grid-cols-3">
              <h2 id="day" className="sr-only">The day and the year</h2>
              <Card className="p-5 md:col-span-2">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
                  <div><dt className="text-xs text-muted-foreground">Open</dt><dd className="font-semibold tabular-nums">{rupees(s.last.open)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Day range</dt><dd className="font-semibold tabular-nums">{rupees(s.last.low)} – {rupees(s.last.high)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground"><Term id="previous-close">Previous close</Term></dt><dd className="font-semibold tabular-nums">{rupees(s.last.prev_close)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground"><Term id="volume">Volume</Term></dt><dd className="font-semibold tabular-nums">{count(s.last.volume)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground"><Term id="delivery-pct">Delivery</Term></dt><dd className="font-semibold tabular-nums">{s.last.deliv_pct !== null ? `${s.last.deliv_pct.toFixed(1)}%` : "—"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Turnover</dt><dd className="font-semibold tabular-nums">{s.last.turnover_lacs !== null ? `₹${(s.last.turnover_lacs / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr` : "—"}</dd></div>
                </dl>
                <div className="mt-5 border-t pt-4">
                  <div className="flex justify-between text-xs text-muted-foreground"><span><Term id="week-52">52-week</Term> low {rupees(s.low52)}</span><span>52-week high {rupees(s.high52)}</span></div>
                  <div className="mt-2"><RangeBar low={s.low52} high={s.high52} value={s.last.close} label="52-week range" thick /></div>
                  <div className="mt-1.5 flex justify-between text-xs tabular-nums text-muted-foreground"><span>{shortDate(s.low52On)}</span><span>{shortDate(s.high52On)}</span></div>
                </div>
              </Card>
              <Card className="p-5">
                <h2 className="font-sans text-sm font-semibold tracking-normal">Trading pattern, 20 sessions</h2>
                <dl className="mt-3 space-y-2.5 text-sm">
                  <div className="flex justify-between"><dt className="text-muted-foreground">Average delivery</dt><dd className="font-semibold tabular-nums">{s.avgDelivery20 !== null ? `${s.avgDelivery20.toFixed(1)}%` : "—"}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted-foreground">Average volume</dt><dd className="font-semibold tabular-nums">{count(s.avgVolume20)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted-foreground">Today vs average</dt><dd className="font-semibold tabular-nums">{s.volumeVsAvg !== null ? `${s.volumeVsAvg.toFixed(1)}×` : "—"}</dd></div>
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">Delivery is the share of traded quantity settled by delivery rather than squared off the same day.</p>
              </Card>
            </section>

            <section aria-labelledby="chart" className="space-y-3">
              <SectionHeader compact as="h2" id="chart" title="Price over the last year" description="Closing price for each trading day, with the return over each period above." className="mb-1" />
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {returns.map((r) => (
                  <div key={r.key} className="surface rounded-xl border bg-card px-3 py-2.5 text-center">
                    <div className="text-xs text-muted-foreground">{r.label}</div>
                    <div className={`font-mono text-sm font-medium tabular-nums ${tone(r.pct)}`}>{pct(r.pct)}</div>
                  </div>
                ))}
              </div>
              <Card className="min-w-0 p-4">
                <Suspense fallback={<Skeleton className="h-64 w-full" />}><LiteStockChart bars={bars} /></Suspense>
              </Card>
            </section>

            <div className="space-y-3 empty:hidden">
              <LatestResults symbol={symbol} />
              <RedFlagsCard symbol={symbol} />
              <StockIndexLinks symbol={symbol} />
              <Suspense fallback={null}><ThemeChips symbol={symbol} /></Suspense>
              <Suspense fallback={null}><ForeignParent symbol={symbol} /></Suspense>
              <ConnectionsLink symbol={symbol} name={shortCompanyName(name)} />
            </div>

            {events && events.own.length > 0 && (
              <MobileSection id="orders" title="Orders and deals" summary="Orders won, companies bought and sold, agreements and new plants">
                <Suspense fallback={null}><OrdersAndDeals events={events.own} since={events.since} sales={events.sales} findPage={findPage} /></Suspense>
              </MobileSection>
            )}
            <Suspense fallback={null}><StockBonds symbol={symbol} fold /></Suspense>
            {showCompany && <MobileSection id="company" title="Company profile" summary="What it does, its customers and suppliers, its board and its group">
              <Suspense fallback={null}><AboutBusiness symbol={symbol} facts={facts} events={events} findPage={findPage} /></Suspense>
              <CompanyProfileCard symbol={symbol} hasBoardCard={Boolean(facts?.governance)} />
              {facts && (
                <Suspense fallback={null}>
                  <BoardGovernance filing={facts.governance} members={facts.members} symbol={symbol} />
                  <GroupCompanies filing={facts.relatedParties} report={facts.sustainability} findPage={findPage} />
                  <SustainabilityFacts filing={facts.sustainability} />
                </Suspense>
              )}
            </MobileSection>}

            {peers && (
              <MobileSection id="peers" title="Companies in the same business" summary="Price, size and P/E side by side">
                <Suspense fallback={null}><ClosestCompanies peers={peers} symbol={symbol} /></Suspense>
              </MobileSection>
            )}
            <Suspense fallback={null}><StockEtfs symbol={symbol} /></Suspense>

            <MobileSection id="news" title="News and filings" summary="Headlines and exchange filings, newest first">
              <NewsFilingsTimeline symbol={symbol} name={name} />
            </MobileSection>
            <Suspense fallback={null}><EarlyNumbers symbol={symbol} name={shortName} statements={st.statements} /></Suspense>

            {facts && facts.segments.length > 0 && (
              <MobileSection id="segments" title="Business segments" summary="What each part of the business sold and earned">
                <Suspense fallback={<Skeleton className="h-64 w-full" />}><BusinessSegments segments={facts.segments} /></Suspense>
              </MobileSection>
            )}

            {hasStatements && (
              <MobileSection id="financials" title="Financial statements" summary="Results, profit and loss, balance sheet, cash flow and ratios, with charts">
                {st.profile && (
                  <KeyMetricsGrid
                    keyMetrics={st.profile.key_metrics}
                    roe={st.profile.roe_history}
                    ratios={st.statements.ratios?.rows ?? []}
                    movingAverages={st.profile.moving_averages}
                    price={s.last.close}
                    fallback={fallbackStats(st.profile.screener?.top_ratios, st.profile.google_finance, googleRoe(st.statements), s.last.close)}
                  />
                )}
                <Suspense fallback={null}><LongTermGrowth growth={st.profile?.screener?.growth} asOf={st.profile?.screener_fetched_at} /></Suspense>
                <Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
                  <StockCharts statements={st.statements} shareholding={st.profile?.shareholding ?? []} roeHistory={st.profile?.roe_history} actions={actions} source="company filings" />
                </Suspense>
                <Suspense fallback={<Skeleton className="h-64 w-full" />}><StatementsSection statements={st.statements} symbol={symbol} /></Suspense>
                <EfficiencyDays ratios={st.statements.ratios} />
              </MobileSection>
            )}

            {st.profile && st.profile.shareholding.length > 0 && (
              <MobileSection id="shareholding" title="Shareholding" summary="Promoter, FII, DII and public holding by quarter, and promoter pledges">
                <ShareholdingTable shareholding={st.profile.shareholding} filing={disclosures?.shareholding ?? null} />
                <HoldingStreaks symbol={symbol} />
                <PledgeTrend symbol={symbol} />
              </MobileSection>
            )}

            {(risk || reactions.length > 0) && (
              <MobileSection id="risk" title="Risk and past results days" summary="Volatility, beta, drawdowns, and the price around each quarter's results">
                <Suspense fallback={<Skeleton className="h-64 w-full" />}>
                  <RiskPanel analytics={risk ?? null} />
                  <ResultReactions reactions={reactions} />
                </Suspense>
              </MobileSection>
            )}

            <MobileSection id="filings" title="Documents, insider trades and deals" summary="Annual reports and concalls, insider, related-party and bulk deals, shareholder votes and filings">
              {st.profile?.screener && <CompanyDocuments documents={st.profile.screener.documents} />}
              {disclosures && <InsiderTrades trades={disclosures.trades} />}
              {facts && (
                <Suspense fallback={null}>
                  <RelatedPartyDeals filing={facts.relatedParties} findPage={findPage} />
                  <ShareholderVotes votes={facts.votes} />
                </Suspense>
              )}
              {links && <Suspense fallback={null}><NamedInFilings links={links.namedBy} name={shortName} /></Suspense>}
              <StockExchangeFilings symbol={symbol} />
              {/* Its empty state says none are recorded, which is untrue before the sync reaches a stock. */}
              {actions.length > 0 && <CorporateActionsList actions={actions} />}
              <StockDeals symbol={symbol} />
              {disclosures && <BseAnnouncements items={disclosures.announcements} bseCode={st.profile?.bse_code ?? null} />}
              <LegalWatch symbol={symbol} />
              <Suspense fallback={null}><MoneyRaisedReports symbol={symbol} /></Suspense>
              <SebiActionsList symbol={symbol} />
            </MobileSection>

            <Suspense fallback={null}><IpoOrigin symbol={symbol} /></Suspense>

            <section aria-labelledby="listing" className="grid gap-4 md:grid-cols-2">
              <Card className="p-5">
                <h2 id="listing" className="text-h3">Listing details</h2>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-xs text-muted-foreground">Listed on NSE</dt><dd className="font-medium">{sec.listing_date ? shortDate(sec.listing_date) : "—"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground"><AutoTerm>ISIN</AutoTerm></dt><dd className="tabular-nums text-xs font-medium">{sec.isin ?? "—"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground"><AutoTerm>Face value</AutoTerm></dt><dd className="font-medium">{sec.face_value !== null ? `₹${sec.face_value}` : "—"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Board and series</dt><dd className="font-medium">{sec.board === "sme" ? "SME" : "Main board"} · {sec.series}</dd></div>
                </dl>
                <a href={`https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(symbol)}`} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-secondary hover:underline underline-offset-4">Live quote on NSE <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /></a>
              </Card>
              <Card className="p-5">
                <h2 className="text-h3">Trade {symbol} through Rajat Finance</h2>
                <p className="mt-2 text-sm text-muted-foreground">Buy and sell {name} on NSE from one Demat account, with an office in Panipat to call.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link to="/open-account" className="inline-flex min-h-[44px] items-center rounded-lg bg-secondary px-4 text-sm font-semibold text-secondary-foreground hover:bg-secondary/90">Open a Demat account</Link>
                  <Link to="/screener" className="inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-semibold hover:text-secondary bg-card">Open the stock screener</Link>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">{hasStatements ? "Financials come from the company's own filings." : "Financials appear here once we have read this company's filings."} Scores and AI reports cover the 750 stocks in the screener.</p>
              </Card>
            </section>

            <p className="text-xs text-muted-foreground">Prices are end-of-day figures from NSE's bhavcopy with delivery data; company data comes from exchange filings. Market data, not investment advice.</p>
            {faq.length > 0 && <FAQ embedded title={`${name}: common questions`} subtitle="Answered from the figures on this page." items={faq} />}
          </div>
        )}
      </main>
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
