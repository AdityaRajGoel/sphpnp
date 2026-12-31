import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { priceEvents } from "@/lib/chart-data";
import { stockMetaDescription, stockPageTitle } from "@/lib/seo-title";
import { stockDataset, stockFaqItems } from "@/lib/stock-structured-data";
import FAQ from "@/components/FAQ";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import { Bot } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import PageTransition from "@/components/PageTransition";
import ScrollProgress from "@/components/ScrollProgress";
import WhatsAppButton from "@/components/WhatsAppButton";
import { COMPANY_MAIN, FOLDED_STACK } from "@/lib/page-layout";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import NotFound from "@/pages/NotFound";
import LiteStockPage from "@/pages/LiteStockPage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { StockForAnalysis } from "@/components/AIAnalysisModal";
import { revealSection } from "@/lib/motion";
import { useStockFundamentals } from "@/hooks/useStockFundamentals";
import { useStockStatements } from "@/hooks/useStockStatements";
import { analyticsAverages, fallbackStats, googleRoe, statementSourceLabel } from "@/lib/statements";
import QuoteMetrics from "@/components/stock/QuoteMetrics";
import StockHeader from "@/components/stock/StockHeader";
import StockPriceChart from "@/components/stock/StockPriceChart";
import IncomeStatementTable from "@/components/stock/IncomeStatementTable";
import RatiosPanel from "@/components/stock/RatiosPanel";
import CorporateActionsList from "@/components/stock/CorporateActionsList";
import SebiActionsList from "@/components/stock/SebiActionsList";
import CompanyProfileCard from "@/components/stock/CompanyProfileCard";
import NewsFilingsTimeline from "@/components/stock/NewsFilingsTimeline";
import PledgeTrend from "@/components/stock/PledgeTrend";
import StockSignals from "@/components/stock/StockSignals";
import StockSectionNav from "@/components/stock/StockSectionNav";
import StockDeals from "@/components/stock/StockDeals";
import WhatHappened from "@/components/stock/WhatHappened";
import CompanyDocuments from "@/components/stock/CompanyDocuments";
import InsiderTrades from "@/components/stock/InsiderTrades";
import StockExchangeFilings from "@/components/stock/StockExchangeFilings";
import BseAnnouncements from "@/components/stock/BseAnnouncements";
import AnalystFundView from "@/components/stock/AnalystFundView";
import { useStockDisclosures } from "@/hooks/useStockDisclosures";
import { useCompanyEvents } from "@/hooks/useCompanyEvents";
import { useFilingFacts } from "@/hooks/useFilingFacts";
import { hasCompanySection, useCompanyProfile } from "@/hooks/use-company-profile";
import StockProvenance from "@/components/stock/StockProvenance";
import SymbolSwitcher from "@/components/stock/SymbolSwitcher";
import { US_DRUG_NAMES } from "../../supabase/functions/_shared/us-drugs";
const BusinessSegments = lazy(() => import("@/components/stock/BusinessSegments"));
const BoardGovernance = lazy(() => import("@/components/stock/BoardGovernance"));
const SustainabilityFacts = lazy(() => import("@/components/stock/SustainabilityFacts"));
const AboutBusiness = lazy(() => import("@/components/stock/AboutBusiness"));
const OrdersAndDeals = lazy(() => import("@/components/stock/OrdersAndDeals"));
const ThemeChips = lazy(() => import("@/components/themes/ThemeChips"));
const StockBonds = lazy(() => import("@/components/stock/StockBonds"));
const ValuationHistory = lazy(() => import("@/components/stock/ValuationHistory"));
const BesideCommodity = lazy(() => import("@/components/stock/BesideCommodity"));
const StockEtfs = lazy(() => import("@/components/stock/StockEtfs"));
const ForeignParent = lazy(() => import("@/components/stock/ForeignParent"));
const LongTermGrowth = lazy(() => import("@/components/stock/LongTermGrowth"));
const IpoOrigin = lazy(() => import("@/components/stock/IpoOrigin"));
const MoneyRaisedReports = lazy(() => import("@/components/stock/MoneyRaisedReports"));
const HolderDetail = lazy(() => import("@/components/stock/HolderDetail"));
const MarginFunding = lazy(() => import("@/components/stock/MarginFunding"));
const ShareLending = lazy(() => import("@/components/stock/ShareLending"));
const MarginRate = lazy(() => import("@/components/stock/MarginRate"));
const ShareIssues = lazy(() => import("@/components/stock/ShareIssues"));
const UsDrugRecords = lazy(() => import("@/components/stock/UsDrugRecords"));
const RelatedPartyDeals = lazy(() => import("@/components/stock/RelatedPartyDeals"));
const GroupCompanies = lazy(() => import("@/components/stock/GroupCompanies"));
const NamedInFilings = lazy(() => import("@/components/stock/NamedInFilings"));
const ClosestCompanies = lazy(() => import("@/components/stock/ClosestCompanies"));
const EarlyNumbers = lazy(() => import("@/components/stock/EarlyNumbers"));
const ResultReactions = lazy(() => import("@/components/stock/ResultReactions"));
const ShareholderVotes = lazy(() => import("@/components/stock/ShareholderVotes"));
const StatementsSection = lazy(() => import("@/components/stock/StatementsSection"));
import KeyMetricsGrid from "@/components/stock/KeyMetricsGrid";
import RiskPanel from "@/components/stock/RiskPanel";
import FundamentalScorePanel from "@/components/stock/FundamentalScorePanel";
import { useStockAnalytics } from "@/hooks/useStockAnalytics";
import ShareholdingTable from "@/components/stock/ShareholdingTable";
import HoldingStreaks from "@/components/stock/HoldingStreaks";
import StockResearchProfile from "@/components/stock/StockResearchProfile";
import KeyRatios from "@/components/stock/KeyRatios";
import ConnectionsLink from "@/components/links/ConnectionsLink";
import ListedAbroad from "@/components/links/ListedAbroad";
import { hasFinancingProfit } from "@/lib/stock-statement-rows";
import WhenNear from "@/components/ui/WhenNear";
import { useCompanyLinks } from "@/hooks/useCompanyLinks";
import { useBusinessPeers, useResultReactions } from "@/hooks/useStockContext";
import { pageFinder, shortCompanyName } from "@/lib/company-links";
import MobileSection from "@/components/mobile/MobileSection";
import PeerComparison from "@/components/stock/PeerComparison";
import EfficiencyDays from "@/components/stock/EfficiencyDays";
import LegalWatch from "@/components/stock/LegalWatch";
import RedFlagsCard from "@/components/stock/RedFlagsCard";
import LatestResults from "@/components/stock/LatestResults";
import StockIndexLinks, { useStockMembership } from "@/components/stock/StockIndexLinks";
import WatchlistButton from "@/components/WatchlistButton";
import { isPrerender, prerenderedHeight } from "@/lib/prerender";

// Same split the screener, comparison and search surfaces make: the modal drags
// in recharts and react-markdown, which is more JS than this whole page ships.
const AIAnalysisModal = lazy(() => import("@/components/AIAnalysisModal"));
// recharts is heavy; only a stock with stored statements downloads it.
const StockCharts = lazy(() => import("@/components/stock/StockCharts"));
const ExchangeHistory = lazy(() => import("@/components/stock/ExchangeHistory"));
const StockFnO = lazy(() => import("@/components/stock/StockFnO"));

export default function StockPage() {
  const { symbol } = useParams<{ symbol: string }>();
  const { pathname } = useLocation();
  const s = useStockFundamentals(symbol);
  const st = useStockStatements(symbol);
  const disclosures = useStockDisclosures(symbol);
  const facts = useFilingFacts(symbol);
  const events = useCompanyEvents(symbol);
  const companyProfile = useCompanyProfile(symbol);
  const showCompany = hasCompanySection(companyProfile, facts);
  const links = useCompanyLinks("stock", symbol);
  const findPage = useMemo(() => pageFinder(links?.named ?? []), [links]);
  const peers = useBusinessPeers(symbol?.toUpperCase(), companyProfile.data?.profile.sub_industry);
  // Shown to visitors only, beside the price moves.
  const reactions = useResultReactions(isPrerender() ? undefined : symbol?.toUpperCase());
  const analytics = useStockAnalytics(symbol);
  // Same query StockIndexLinks runs further down, so the F&O chip costs no request.
  const membership = useStockMembership(symbol?.toUpperCase());
  // Charts, signals, key ratios, F&O, deals and legal watch render for visitors
  // only; the text panels (results, exchange disclosures, profile, peers, news) are baked
  // into the static HTML for search engines (see lib/prerender).
  const interactive = !isPrerender();
  const lender = Boolean(st.statements.quarter_results && hasFinancingProfit(st.statements.quarter_results));
  // ?ai=1 (the home page's AI research links) opens the report on arrival.
  const [searchParams] = useSearchParams();
  const [askingAI, setAskingAI] = useState(() => interactive && searchParams.get("ai") === "1");
  const contentRef = useRef<HTMLDivElement>(null);
  const chartEvents = useMemo(() => priceEvents(s.actions, s.resultDates), [s.actions, s.resultDates]);

  // `synced` and `basis` are set together by selectBasis() inside the hook
  // (basis is non-null exactly when there are income rows), but that link lives
  // in another file. Guarding on both here - instead of asserting `s.basis!` -
  // means a future change that breaks the invariant falls back to the unsynced
  // card rather than silently mislabelling the table's basis badge.
  const basis = s.synced ? s.basis : null;
  // IndianAPI statements (current to the latest quarter) take over from the
  // NSE-filing tables wherever the sync has reached a symbol; the NSE tables
  // remain the fallback. Either one is real financials for the state marker.
  const hasStatements = Object.keys(st.statements).length > 0;
  const hasFinancials = basis !== null || hasStatements;
  // Both sources must have answered before the page declares a state, or the
  // prerender could capture "not yet synced" moments before statements land.
  const loading = s.loading || st.loading;

  // The modal wants a live quote; only the fields this page genuinely holds are
  // handed over. Price is required by StockForAnalysis and anchors everything
  // the report derives from it, so a header without one has nothing to be asked
  // about. The header carries the screener's quote columns (P/E, 52-week and day
  // ranges, volume); they were once missing here, and while they were the chat
  // told readers a stock's 52-week range "was not retrieved". 0 is the ingest's
  // "unknown" sentinel for every one of them. Debt/equity is not on this page and
  // stays absent rather than approximated.
  //
  // That absence is only safe because the modal and the edge function now
  // PROPAGATE it. They used to substitute: 52-week bounds at spot ±15%, ROE at
  // a flat 12%, debt/equity at 0.4, volume at 0 - and those stand-ins were then
  // stated as fact about a named listed company, right down to a
  // support/resistance ladder built entirely out of the invented 52-week range.
  // This page is the first surface that supplies none of them, so it is the one
  // that would have shown it. Absent fields now travel as null, reach the model
  // as "N/A", and render as a withheld state. Anything added to the object below
  // must be a figure this page actually holds.
  //
  // ROE stays absent even though s.derived now carries a trailing-twelve-month
  // figure (alignPeriods sums four consecutive quarters of profit - see
  // period.ts and RatiosPanel's "(TTM)" label). It is withheld from the AI
  // modal anyway, for a narrower reason than before: that TTM sum is null
  // whenever fewer than four consecutive quarters of income history exist for
  // a symbol, which the modal's roe slot has no representation for - it wants
  // a number to bucket at >15% as "excellent capital efficiency" and
  // benchmark server-side against an annual sector average, not a
  // sometimes-present derived figure with its own withholding rules. Handing
  // it partial coverage here would reintroduce the same "wrong number
  // presented as fact" risk this file was written to close.
  const aiStock: StockForAnalysis | null =
    s.header && s.header.price !== null
      ? {
          symbol: s.header.symbol,
          name: s.header.name,
          price: s.header.price,
          change_pct: s.header.change_pct,
          // 0 is the ingest's "unknown" sentinel, same as the display below.
          market_cap: s.header.market_cap || null,
          sector: s.header.sector,
          pe: s.header.pe || null,
          high_52: s.header.high_52 || null,
          low_52: s.header.low_52 || null,
          day_high: s.header.day_high || null,
          day_low: s.header.day_low || null,
          volume: s.header.volume || null,
        }
      : null;

  // Outside the screener universe: the lighter page from NSE's own data, which
  // itself 404s for a symbol NSE does not list - /stock/:symbol is an open
  // namespace and must not become a soft-404 farm.
  if (s.notFound) return symbol ? <LiteStockPage symbol={symbol.toUpperCase()} /> : <NotFound />;

  const title = s.header
    ? `${s.header.name} (${s.header.symbol}) financials`
    : `${symbol?.toUpperCase() ?? "Stock"} financials`;

  // Header may not be loaded yet (loading/error states) - fall back to the
  // route param rather than rendering "undefined" in the breadcrumb trail.
  const breadcrumbLabel = s.header
    ? `${s.header.name} (${s.header.symbol})`
    : symbol?.toUpperCase() ?? "Stock";

  // The same questions go to the markup and to the page: FAQ markup may only
  // describe answers a reader can see.
  const faqItems = stockFaqItems(s.header);

  return (
    <PageTransition>
      <ScrollProgress />
      <SEOHead
        faqItems={faqItems}
        jsonLd={stockDataset(s.header) ?? undefined}
        title={stockPageTitle(s.header?.name ?? null, symbol?.toUpperCase() ?? "")}
        description={
          stockMetaDescription(s.header) ??
          (s.header
            ? `Quarterly results, profit & loss, balance sheet, cash flow, ratios and shareholding for ${s.header.name} (${s.header.symbol}).`
            : `Quarterly financial results and corporate actions.`)
        }
        breadcrumbs={[{ name: "Home", url: "/" }, { name: "Stock Screener", url: "/screener" }, { name: breadcrumbLabel }]}
      />
      <Header />
      <main id="main-content" className={COMPANY_MAIN}>
        <VisibleBreadcrumbs
          inset
          items={[
            { name: "Home", url: "/" },
            { name: "Stock Screener", url: "/screener" },
            { name: breadcrumbLabel },
          ]}
        />

        {loading ? (
          <div className="space-y-4" aria-busy="true" data-stock-state="loading" style={{ minHeight: prerenderedHeight(pathname) }}>
            <LoadingNotice label={`Loading ${breadcrumbLabel}`} slowHint="Pulling prices, financials and shareholding. This can take a few seconds." />
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : s.error ? (
          <Card className="p-6" data-stock-state="error">
            <h1 className="text-xl font-bold mb-2">Could not load financials</h1>
            <p className="text-sm text-muted-foreground">{s.error}</p>
          </Card>
        ) : (
          // One page, one state marker. `ready` used to sit on this wrapper for
          // every non-loading render with `unsynced` nested inside it, which
          // made the unsynced arm unreachable and reduced the prerender
          // assertion to "not a skeleton" - it could not detect the empty-table
          // regression it was written to catch.
          <div
            ref={contentRef}
            className={FOLDED_STACK}
            data-stock-state={hasFinancials ? "ready" : "unsynced"}
          >
            <motion.header {...revealSection}>
              {s.header && (
                <StockHeader
                  header={s.header}
                  isFno={(membership.data?.lotSize ?? null) !== null}
                  actions={
                    <>
                      <WatchlistButton symbol={s.header.symbol} name={s.header.name} withLabel />
                      <SymbolSwitcher />
                      {/* Offered on every stock, as the screener does: fields this
                          page lacks go to the model as absent and are withheld in the
                          report rather than estimated (see ai-analysis-absence.test). */}
                      {aiStock && (
                        <Button
                          size="sm"
                          aria-label={`AI analysis of ${aiStock.name}`}
                          className="h-11 gap-1.5 bg-brand-orange px-3 text-xs font-semibold text-white hover:bg-brand-orange/90 dark:text-brand-charcoal md:h-8"
                          onClick={() => setAskingAI(true)}
                        >
                          <Bot aria-hidden="true" /> AI analysis
                        </Button>
                      )}
                    </>
                  }
                />
              )}
              {s.header && interactive && <div className="mt-4"><StockSignals symbol={s.header.symbol} price={s.header.price} showRange={s.header.low_52 === null || s.header.high_52 === null} /></div>}
            </motion.header>

            {interactive && <StockSectionNav root={contentRef} />}

            {/* The chart is deliberately OUTSIDE the financials gate below: it
                reads live quotes, not filings, so a symbol the fundamentals
                cursor has not reached yet still has a price history worth
                showing. Gating it would have hidden the chart on exactly the
                stocks whose page is otherwise emptiest. */}
            {s.header && (
              <div className="grid gap-5 lg:grid-cols-12 [&>*]:min-w-0">
                {interactive && (
                  <div className="lg:col-span-8">
                    <StockPriceChart symbol={s.header.symbol} name={s.header.name} events={chartEvents} />
                  </div>
                )}
                <div className={interactive ? "lg:col-span-4" : "lg:col-span-12"}><QuoteMetrics header={s.header} /></div>
              </div>
            )}
            {s.header && interactive && (
              <MobileSection id="moves" title="Around recent price moves" summary="Big days in the price, with the filings and deals dated near them">
                <WhatHappened symbol={s.header.symbol} disclosures={disclosures} />
                <Suspense fallback={null}><ResultReactions reactions={reactions} /></Suspense>
              </MobileSection>
            )}

            {/* One group, evenly spaced: each strip had its own mt-6. */}
            {s.header && (
              <div className="space-y-3 empty:hidden">
                <LatestResults symbol={s.header.symbol} />
                <RedFlagsCard symbol={s.header.symbol} />
                <StockIndexLinks symbol={s.header.symbol} />
                <Suspense fallback={null}><ThemeChips symbol={s.header.symbol} /></Suspense>
                <Suspense fallback={null}><ForeignParent symbol={s.header.symbol} /></Suspense>
                <ConnectionsLink symbol={s.header.symbol} name={shortCompanyName(s.header.name)} />
              </div>
            )}
            {s.header && <ListedAbroad symbol={s.header.symbol} />}
            {s.header && interactive && <KeyRatios symbol={s.header.symbol} lender={lender} />}
            {s.header && interactive && (
              <WhenNear className="h-[750px] sm:h-[530px]">
                <Suspense fallback={<Skeleton className="h-[750px] w-full sm:h-[530px]" />}><ValuationHistory symbol={s.header.symbol} pe={s.header.pe || null} /></Suspense>
              </WhenNear>
            )}
            {s.header && (
              <MobileSection id="peers" title="Peers and derived metrics" summary="The sector's largest companies side by side, and figures computed from this one's">
                <StockResearchProfile symbol={s.header.symbol} />
                <PeerComparison symbol={s.header.symbol} />
                <Suspense fallback={null}><ClosestCompanies peers={peers} symbol={s.header.symbol} /></Suspense>
                <Suspense fallback={null}><StockEtfs symbol={s.header.symbol} /></Suspense>
              </MobileSection>
            )}

            {s.header && interactive && (
              <MobileSection id="trading" title="Trading, delivery and F&O" summary="Daily price and delivery history, margin funding, share lending, futures and options">
                <Suspense fallback={null}>
                  <ExchangeHistory symbol={s.header.symbol} />
                  <MarginFunding symbol={s.header.symbol} />
                  <ShareLending symbol={s.header.symbol} />
                  <MarginRate symbol={s.header.symbol} />
                  <BesideCommodity symbol={s.header.symbol} />
                  <StockFnO symbol={s.header.symbol} />
                </Suspense>
              </MobileSection>
            )}

            {s.header && (
              <MobileSection id="news" title="News and filings" summary="Headlines and exchange filings, newest first">
                <NewsFilingsTimeline symbol={s.header.symbol} name={s.header.name} />
              </MobileSection>
            )}
            {s.header && events && events.own.length > 0 && (
              <MobileSection id="orders" title="Orders and deals" summary="Orders won, companies bought and sold, agreements and new plants">
                <Suspense fallback={null}><OrdersAndDeals events={events.own} since={events.since} sales={events.sales} findPage={findPage} /></Suspense>
              </MobileSection>
            )}
            {s.header && <Suspense fallback={null}><StockBonds symbol={s.header.symbol} fold /></Suspense>}
            {s.header && showCompany && (
              <MobileSection id="company" title="Company profile" summary="What it does, its customers and suppliers, its board and its group">
                <Suspense fallback={null}><AboutBusiness symbol={s.header.symbol} facts={facts} events={events} findPage={findPage} /></Suspense>
                <CompanyProfileCard symbol={s.header.symbol} hasBoardCard={Boolean(facts?.governance)} />
                <Suspense fallback={null}><IpoOrigin symbol={s.header.symbol} /></Suspense>
                {facts && (
                  <Suspense fallback={null}>
                    <BoardGovernance filing={facts.governance} members={facts.members} symbol={s.header.symbol} />
                    <GroupCompanies filing={facts.relatedParties} report={facts.sustainability} findPage={findPage} />
                    <SustainabilityFacts filing={facts.sustainability} />
                  </Suspense>
                )}
              </MobileSection>
            )}

            {facts && facts.segments.length > 0 && (
              <MobileSection id="segments" title="Business segments" summary="What each part of the business sold and earned">
                <Suspense fallback={<Skeleton className="h-64 w-full" />}><BusinessSegments segments={facts.segments} /></Suspense>
              </MobileSection>
            )}

            {s.header && <Suspense fallback={null}><EarlyNumbers symbol={s.header.symbol} name={s.header.name} statements={st.statements} /></Suspense>}

            {/* Tracked but unreached by the sync cursor. Ordinary, not broken -
                the backfill covers ~2 symbols an hour. */}
            {hasStatements ? (
              <>
                <MobileSection id="financials" title="Financial statements" summary="Results, profit and loss, balance sheet, cash flow and ratios, with charts">
                {st.profile && (
                  <KeyMetricsGrid
                    keyMetrics={st.profile.key_metrics}
                    roe={st.profile.roe_history}
                    ratios={st.statements.ratios?.rows ?? []}
                    movingAverages={st.profile.moving_averages.length > 0 ? st.profile.moving_averages : analyticsAverages(analytics?.price)}
                    price={s.header?.price ?? null}
                    quotedPe={s.header?.pe ?? null}
                    fallback={fallbackStats(st.profile.screener?.top_ratios, st.profile.google_finance, googleRoe(st.statements), s.header?.price ?? null)}
                  />
                )}
                <Suspense fallback={null}><LongTermGrowth growth={st.profile?.screener?.growth} asOf={st.profile?.screener_fetched_at} /></Suspense>
                <Suspense fallback={<Skeleton className="h-[420px] w-full" />}>
                  <StockCharts
                    statements={st.statements}
                    shareholding={st.profile?.shareholding ?? []}
                    roeHistory={st.profile?.roe_history}
                    actions={s.actions}
                    source={statementSourceLabel(st.statements)}
                  />
                </Suspense>
                <Suspense fallback={<Skeleton className="h-64 w-full" />}>
                  <StatementsSection statements={st.statements} symbol={s.header?.symbol} />
                </Suspense>
                <EfficiencyDays ratios={st.statements.ratios} />
                </MobileSection>
                <MobileSection id="shareholding" title="Shareholding" summary="Promoter, FII, DII and public holding by quarter, and promoter pledges">
                {st.profile && <ShareholdingTable shareholding={st.profile.shareholding} filing={disclosures?.shareholding ?? null} />}
                {s.header && <Suspense fallback={null}><HolderDetail symbol={s.header.symbol} /></Suspense>}
                {st.profile && <HoldingStreaks symbol={s.header.symbol} />}
                {s.header && <PledgeTrend symbol={s.header.symbol} />}
                {st.profile?.tickertape && (
                  <AnalystFundView tickertape={st.profile.tickertape} pe={s.header?.pe ?? st.profile.screener?.top_ratios.pe ?? null} />
                )}
                </MobileSection>
              </>
            ) : basis === null ? (
              <Card className="p-6">
                <h2 className="font-semibold mb-1">Financials not yet synced</h2>
                <p className="text-sm text-muted-foreground">
                  This company is tracked, but its filings have not been processed
                  yet. Results appear here once the next sync reaches it.
                </p>
              </Card>
            ) : (
              <>
                <IncomeStatementTable rows={s.income} basis={basis} />
                {s.bothAvailable && (
                  <p className="text-xs text-muted-foreground">
                    This company files both consolidated and standalone results.
                    Consolidated figures are shown; the two are never combined.
                  </p>
                )}
                {/* Renders nothing until the Yahoo sync has written a derived
                    row, so it stays inside the existing `ready` state rather
                    than earning a data-stock-state value of its own. */}
                <RatiosPanel derived={s.derived} />
              </>
            )}

            {/* Computed from bars and stored statements, not from which
                statement source reached this symbol - so they sit outside that
                branch. Inside it they only ever showed on the NSE-filing
                fallback, i.e. on almost no stock. Each renders nothing when
                its row is absent. */}
            {(analytics?.price || analytics?.fundamentals) && (
              <MobileSection id="risk" title="Risk and statement ratios" summary="Volatility, beta, drawdowns, and ratios computed from the filed statements">
                <RiskPanel analytics={analytics?.price ?? null} />
                <FundamentalScorePanel scores={analytics?.fundamentals ?? null} lender={lender} />
              </MobileSection>
            )}

            <MobileSection id="filings" title="Insider trades, deals and actions" summary="Insider, related-party and bulk deals, shareholder votes, corporate actions and filings">
            {disclosures && <InsiderTrades trades={disclosures.trades} />}
            {facts && (
              <Suspense fallback={null}>
                <RelatedPartyDeals filing={facts.relatedParties} findPage={findPage} />
                <ShareholderVotes votes={facts.votes} />
              </Suspense>
            )}
            {links && s.header && <Suspense fallback={null}><NamedInFilings links={links.namedBy} name={s.header.name.replace(/\s+(limited|ltd\.?)$/i, "")} /></Suspense>}
            {s.header && interactive && <StockExchangeFilings symbol={s.header.symbol} />}
            {/* Each across the page, its own cards side by side. Paired two to a row, a
                three-line list sat beside a twenty-row one and left up to 980px blank. */}
            <CorporateActionsList actions={s.actions} />
            {s.header && interactive && <StockDeals symbol={s.header.symbol} />}
            {disclosures && <BseAnnouncements items={disclosures.announcements} bseCode={st.profile?.bse_code ?? null} />}
            {s.header && interactive && <LegalWatch symbol={s.header.symbol} />}
            {s.header && <Suspense fallback={null}><MoneyRaisedReports symbol={s.header.symbol} /></Suspense>}
            {s.header && <Suspense fallback={null}><ShareIssues symbol={s.header.symbol} /></Suspense>}
            {s.header && US_DRUG_NAMES[s.header.symbol] && <Suspense fallback={null}><UsDrugRecords symbol={s.header.symbol} /></Suspense>}
            {s.header && <SebiActionsList symbol={s.header.symbol} />}
            {st.profile?.screener && <CompanyDocuments documents={st.profile.screener.documents} />}
            </MobileSection>
            <StockProvenance filing={s.filing} />
          </div>
        )}
        {faqItems.length > 0 && (
          <div className="mt-8 max-md:mt-6">
          <FAQ
            embedded
            title={`${s.header?.name ?? symbol?.toUpperCase() ?? "This stock"}: common questions`}
            subtitle="Answered from the figures on this page."
            items={faqItems.map((item) => ({ q: item.question, a: item.answer }))}
          />
          </div>
        )}
      </main>
      <WhatsAppButton />
      <Footer />

      {/* Lazy: recharts only downloads when an analysis is opened */}
      {askingAI && aiStock && (
        <Suspense fallback={null}>
          <AIAnalysisModal isOpen onClose={() => setAskingAI(false)} stock={aiStock} />
        </Suspense>
      )}
    </PageTransition>
  );
}
