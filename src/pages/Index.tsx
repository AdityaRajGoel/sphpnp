import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Header from "@/components/Header";
import StockTicker from "@/components/StockTicker";
import SEOHead from "@/components/SEOHead";
import BannerMessage from "@/components/BannerMessage";
import FloatingActions from "@/components/FloatingActions";
import PageTransition from "@/components/PageTransition";
import MarketSheet from "@/components/home/MarketSheet";
import IpoBoard from "@/components/home/IpoBoard";
import { AccountSteps, ClosingCall, HomeFaq, HoursTable, IndexPanel, ReviewBlock, WovenYearSection } from "@/components/home/HomeSections";
import { motion } from "motion/react";
import { EASE_OUT } from "@/lib/motion";
import { getIpos } from "@/lib/ipo";
import { fpiDaily, fpiEquityNet, shortDate } from "@/lib/market-data";

const Footer = lazy(() => import("@/components/Footer"));

/** The two cards under the masthead's sheet: the newest things after the main action. */
function NextCards() {
  const ipos = useQuery({ queryKey: ["home-ipo-board"], queryFn: () => getIpos(), staleTime: 5 * 60_000 });
  const flows = useQuery({ queryKey: ["home-fpi"], queryFn: () => fpiDaily(10), staleTime: 30 * 60_000 });
  const open = (ipos.data ?? []).filter((i) => i.status === "open").length;
  const last = fpiEquityNet(flows.data ?? []).at(-1);
  const cards = [
    { to: "/ipo", title: "IPOs taking bids", figure: ipos.isLoading ? "…" : `${open} open now` },
    {
      to: "/fii-dii-data",
      title: "Foreign investors",
      figure: last ? `${last.net_cr >= 0 ? "Bought" : "Sold"} ₹${Math.abs(Math.round(last.net_cr)).toLocaleString("en-IN")} cr, ${shortDate(last.date)}` : "…",
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-1">
      {cards.map((c) => (
        <Link key={c.to} to={c.to} className="group bg-card border border-border/60 p-5 transition-colors hover:bg-muted/80">
          <span className="block font-sans text-base text-muted-foreground">{c.title}</span>
          <span className="mt-2 block font-heading text-[1.5rem] leading-tight text-foreground group-hover:text-secondary">{c.figure}</span>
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
        <section aria-labelledby="home-h" className="grid lg:min-h-[calc(100svh-var(--site-chrome))] lg:grid-cols-12">
          <div className="flex flex-col justify-center px-4 py-16 md:px-8 lg:col-span-5 lg:py-20">
            <motion.h1
              id="home-h"
              className="font-heading text-[clamp(3rem,4.6vw,4.5rem)] leading-[1.02] tracking-[-0.01em] text-foreground"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE_OUT }}
            >
              The market,
              <br />
              read plainly
            </motion.h1>
            <motion.p
              className="mt-8 max-w-[40ch] font-sans text-xl leading-relaxed text-foreground"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.08, ease: EASE_OUT }}
            >
              NSE prices, IPOs with subscription and financials, F&amp;O and foreign-investor flows, free to read. When you want an account, our
              office in Palika Bazaar, Panipat opens it with you.
            </motion.p>
            <motion.div
              className="mt-10 flex flex-wrap items-center gap-6"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.16, ease: EASE_OUT }}
            >
              <Link to="/open-account" className="pressable inline-flex min-h-[52px] items-center bg-secondary px-6 font-sans text-base font-semibold text-secondary-foreground hover:bg-secondary/90">
                Open an account
              </Link>
              <Link to="/screener" className="font-sans text-base font-semibold text-foreground underline underline-offset-4 hover:text-secondary">
                Screen 500 NSE stocks
              </Link>
            </motion.div>
          </div>
          <div className="flex flex-col gap-1 bg-silver p-1 lg:col-span-7">
            <div className="flex-1"><MarketSheet /></div>
            <NextCards />
          </div>
        </section>

        <IpoBoard />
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
