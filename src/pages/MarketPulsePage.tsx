import Header from "@/components/Header";
import MobileSection from "@/components/mobile/MobileSection";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import PageTransition from "@/components/PageTransition";
import ScrollProgress from "@/components/ScrollProgress";
import WhatsAppButton from "@/components/WhatsAppButton";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import ValuationSection from "@/components/markets/ValuationSection";
import DerivativesSection from "@/components/markets/DerivativesSection";
import FlowsSection from "@/components/markets/FlowsSection";
import ActivitySection from "@/components/markets/ActivitySection";
import BreadthSection from "@/components/markets/BreadthSection";
import SectorHeatmapSection from "@/components/markets/SectorHeatmapSection";
import MarketHistorySection from "@/components/markets/MarketHistorySection";
import StockTicker from "@/components/StockTicker";
import PageHeader from "@/components/PageHeader";
import WorldCuesLine from "@/components/world/WorldCuesLine";
import MacroRegimeSection from "@/components/markets/MacroRegimeSection";
import WorldMarketsSection from "@/components/markets/WorldMarketsSection";
import FiiDiiCashCard from "@/components/markets/FiiDiiCashCard";
import WeekAhead from "@/components/calendar/WeekAhead";
import WhenNear from "@/components/ui/WhenNear";

const SECTIONS = [
  { id: "regime", label: "Regime" },
  { id: "breadth", label: "Breadth & scans" },
  { id: "world", label: "Sectors & ETFs" },
  { id: "valuation", label: "Valuation" },
  { id: "derivatives", label: "F&O positioning" },
  { id: "flows", label: "Flows & economy" },
  { id: "activity", label: "Activity" },
  { id: "week", label: "Week ahead" },
];

/**
 * The market in one page: index valuations against their history, F&O
 * positioning, FPI flows and macro, and the day's activity - everything
 * sync-market-data collects from NSE, BSE, niftyindices, NSDL and MoSPI.
 */
export default function MarketPulsePage() {
  const breadcrumbs = [{ name: "Home", url: "/" }, { name: "Market Pulse" }];
  return (
    <PageTransition>
      <SEOHead
        title="Market Pulse: Nifty P/E, FII Positions & PCR"
        description="Is the market expensive? Nifty and sector P/E against history, FII and DII F&O positions, option-chain PCR and max pain, FPI flows and bulk deals."
        breadcrumbs={breadcrumbs}
      />
      <ScrollProgress />
      <Header />
      <StockTicker />
      <main id="main-content" className="container mx-auto max-w-7xl px-4 py-8 max-sm:pt-4 md:py-10">
        <VisibleBreadcrumbs items={breadcrumbs} />
        <PageHeader
          className="mt-4 mb-6"
          eyebrow="The whole market, one page"
          title="Market Pulse"
          description="How expensive the indices are against their own history, how institutions are positioned in F&O, where foreign money is flowing, and what traded today. Collected daily from NSE, BSE, NSDL and MoSPI."
        />
        <WorldCuesLine className="mb-6" />
        <nav aria-label="Sections" className="max-md:hidden sticky top-[var(--sticky-top,4rem)] z-20 -mx-4 mb-8 overflow-x-auto border-y bg-background/90 px-4 py-2 ">
          <ul className="flex gap-1 whitespace-nowrap">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="inline-flex min-h-10 items-center rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">{s.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        {/* Phones: the regime stays open and the rest fold into MobileSection rows. */}
        <div className="space-y-14 max-md:space-y-4">
          <MacroRegimeSection />
          <MobileSection id="breadth" title="Breadth, sectors and history" summary="How widely trends spread across stocks, sectors today, and breadth over time">
            <BreadthSection />
            <SectorHeatmapSection />
            <WorldMarketsSection boards={["sectors", "etfs"]} title="Sectors and ETFs" subtitle="NSE sector indices and Indian ETFs at their latest price, over a day to three months." />
            <MarketHistorySection />
          </MobileSection>
          <MobileSection id="valuation" title="Valuation" summary="Index P/E, P/B and dividend yield against each index's own history">
            <ValuationSection />
          </MobileSection>
          <MobileSection id="derivatives" title="F&O positioning" summary="How institutions, prop desks and retail are positioned, and the option chain">
            <DerivativesSection />
          </MobileSection>
          <MobileSection id="flows" title="FII, DII and the economy" summary="FII and DII cash activity, FPI flows from NSDL, inflation and industrial output">
            <div className="space-y-4">
              <FiiDiiCashCard />
              <FlowsSection />
            </div>
          </MobileSection>
          <MobileSection id="activity" title="Market activity" summary="Most traded stocks, bulk and block deals, insider trades and surveillance">
            <ActivitySection />
          </MobileSection>
          <MobileSection id="week" title="The week ahead" summary="Results, dividends, IPOs and releases on the next five trading days">
            <div id="week" className="scroll-mt-28">
              <WhenNear className="min-h-96"><WeekAhead /></WhenNear>
            </div>
          </MobileSection>
        </div>
        <p className="mt-12 text-xs text-muted-foreground">
          Sources: NSE (index file, participant-wise open interest, option chain, bulk/block/short deals, ASM/GSM, F&amp;O ban, event
          calendar), NSE Indices (constituents), BSE (results calendar), NSDL (FPI), MoSPI (CPI, WPI, IIP). Information only, not
          investment advice.
        </p>
      </main>
      <WhatsAppButton />
      <Footer />
    </PageTransition>
  );
}
