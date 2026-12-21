import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Header from "@/components/Header";
import StockTicker from "@/components/StockTicker";
import SEOHead from "@/components/SEOHead";
import BannerMessage from "@/components/BannerMessage";
import FloatingActions from "@/components/FloatingActions";
import PageTransition from "@/components/PageTransition";
import HomeHero from "@/components/home/HomeHero";
import MarketSheet from "@/components/home/MarketSheet";
import { AccountSteps, ClosingCall, HomeFaq, HoursTable, IndexPanel, ReviewBlock, WovenYearSection } from "@/components/home/HomeSections";
import { ArrowUpRight, Globe2, Rocket } from "lucide-react";
import { getIpos } from "@/lib/ipo";
import { fpiDaily, fpiEquityNet, shortDate } from "@/lib/market-data";

const Footer = lazy(() => import("@/components/Footer"));
// Below the fold: split out of the entry chunk so first paint ships less JS (11 Dec 2026: +35 KB gzip otherwise).
const BeforeTheBell = lazy(() => import("@/components/home/BeforeTheBell"));
const ToolsHighlight = lazy(() => import("@/components/home/ToolsHighlight"));
const MarketMovers = lazy(() => import("@/components/home/MarketMovers"));
const MarketGlance = lazy(() => import("@/components/home/MarketGlance"));
const IpoBoard = lazy(() => import("@/components/home/IpoBoard"));

/** The two cards beside the close table: the newest things after the main action. */
function NextCards() {
  const ipos = useQuery({ queryKey: ["home-ipo-board"], queryFn: () => getIpos(), staleTime: 5 * 60_000 });
  const flows = useQuery({ queryKey: ["home-fpi"], queryFn: () => fpiDaily(10), staleTime: 30 * 60_000 });
  const open = (ipos.data ?? []).filter((i) => i.status === "open").length;
  const last = fpiEquityNet(flows.data ?? []).at(-1);
  const cards = [
    { to: "/ipo", icon: Rocket, title: "IPOs taking bids", note: "Companies selling shares to the public for the first time.", figure: ipos.isLoading ? "…" : `${open} open now` },
    {
      to: "/fii-dii-data",
      icon: Globe2,
      title: "Foreign investors",
      note: "Whether big overseas funds were net buyers or sellers.",
      figure: last ? `${last.net_cr >= 0 ? "Bought" : "Sold"} ₹${Math.abs(Math.round(last.net_cr)).toLocaleString("en-IN")} cr, ${shortDate(last.date)}` : "…",
    },
  ];
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:h-full lg:grid-cols-1 lg:grid-rows-2">
      {cards.map((c) => (
        <Link key={c.to} to={c.to} className="group surface surface-interactive flex flex-col rounded-surface border bg-card p-6">
          <span className="grid size-10 place-items-center rounded-xl bg-secondary/10 text-secondary"><c.icon className="size-5" aria-hidden /></span>
          <span className="mt-4 block text-[0.9375rem] font-medium text-muted-foreground">{c.title}</span>
          <span className="mt-1 block text-[1.5rem] font-semibold leading-tight tracking-[-0.025em] text-foreground group-hover:text-secondary">{c.figure}</span>
          <span className="mt-2 block text-sm text-muted-foreground">{c.note}</span>
          <span className="mt-auto flex justify-end pt-3"><ArrowUpRight className="size-5 text-muted-foreground group-hover:text-secondary" aria-hidden /></span>
        </Link>
      ))}
    </div>
  );
}

/**
 * Home: the day's market as a printed report. The masthead is the evening's closing
 * sheet, the IPO board is the one thing to try, and the rest says what the site holds
 * and how an account gets opened. Direction "the printed annual" (design-taste-frontend),
 * with live data in place of photographs.
 */
const Index = () => (
  <PageTransition>
    <div className="min-h-svh bg-background">
      <SEOHead
        title="Best Stock Broker in Panipat | Rajat Finance"
        description="Live NSE prices, IPO dates and subscription, a stock screener, F&O and FII/DII data, plus an office in Panipat to open your trading account with."
        breadcrumbs={[{ name: "Home", url: "/" }]}
      />
      <BannerMessage />
      <Header />
      <StockTicker />
      <main id="main">
        <HomeHero />
        <section aria-label="Index closing levels" className="container mx-auto grid grid-cols-1 gap-5 px-4 pt-6 lg:grid-cols-12 lg:pt-10">
          <div className="lg:col-span-8"><MarketSheet /></div>
          <div className="lg:col-span-4"><NextCards /></div>
        </section>

        <Suspense fallback={<div className="min-h-[100vh]" aria-hidden="true" />}>
          <BeforeTheBell />
          <ToolsHighlight />
          <MarketMovers />
          <MarketGlance />
          <IpoBoard />
        </Suspense>
        <IndexPanel />
        <HoursTable />
        <WovenYearSection />
        <AccountSteps />
        <ReviewBlock />
        <HomeFaq />
        <ClosingCall />
      </main>
      <Suspense fallback={null}>
        <Footer />
      </Suspense>
      <FloatingActions />
    </div>
  </PageTransition>
);

export default Index;
