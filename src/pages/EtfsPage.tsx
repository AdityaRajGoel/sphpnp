import { useMemo, useState } from "react";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { useStackTable } from "@/hooks/use-stack-table";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Header from "@/components/Header";
import PageHeader from "@/components/PageHeader";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import StockTicker from "@/components/StockTicker";
import WhatsAppButton from "@/components/WhatsAppButton";
import FAQ from "@/components/FAQ";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { EmptyState } from "@/components/markets/chart-kit";
import { shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";
import { arrangeEtfs, ETF_SORTS, etfName, etfPath, loadEtfs, navDay, paysOut, usablePremium, type EtfOverview, type EtfSort } from "@/lib/etf-page";
import { Term } from "@/components/ui/term";
import { signedPercent } from "@/lib/format-market";
import { usualNavDate } from "../../supabase/functions/_shared/mf-funds";

const STALE_MS = 10 * 60_000;
const CRORE = 1e7;
const NO_ROWS: EtfOverview[] = [];
const PAGE = 50;
const signed = (v: number | null) => (v === null ? "—" : <span className="whitespace-nowrap">{signedPercent(v)}</span>);

const FAQ_ITEMS = [
  { q: "What is an ETF's NAV?", a: "The net asset value is what one unit of the fund is worth, from the fund's holdings, as the fund house calculates it. NSE's board shows the previous day's NAV beside today's traded price." },
  { q: "Why does an ETF trade above or below its NAV?", a: "The price is set by buyers and sellers on the exchange while the NAV is calculated from the holdings. The two usually stay close because authorised participants can create and redeem units, but a thinly traded fund, or a fund tracking a market that is closed, can sit further away. The NAV shown is yesterday's, so a gap can also be a day's market move." },
  { q: "Is a discount to NAV a buying opportunity?", a: "This page records the gap; it does not say what to do about it. Look at how much of the gap is a market move since the NAV date, and at the fund's trading volume, before reading anything into it." },
];

/** /etfs: every exchange-traded fund on NSE's board with its price against NAV. */
export default function EtfsPage() {
  const stackRef = useStackTable();
  const live = !isPrerender();
  const [term, setTerm] = useState("");
  const [sort, setSort] = useState<EtfSort>("value");
  const [shown, setShown] = useState(PAGE);
  const etfs = useQuery({ queryKey: ["nse-etfs"], queryFn: loadEtfs, staleTime: STALE_MS, enabled: live });
  const rows = useMemo(() => arrangeEtfs(etfs.data ?? NO_ROWS, term, sort), [etfs.data, term, sort]);
  const loading = !live || etfs.isPending;
  const navDate = usualNavDate((etfs.data ?? NO_ROWS).flatMap((e) => { const day = navDay(e); return day ? [{ nav_date: day }] : []; }));
  const crumbs = [{ name: "Home", url: "/" }, { name: "Market Pulse", url: "/market-pulse" }, { name: "ETFs" }];

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title="ETFs on NSE: Price, NAV and Premium or Discount"
        description="Every exchange-traded fund on NSE with its price against NAV, the premium or discount, the day's trading and returns over one and three years."
        breadcrumbs={crumbs}
        faqItems={FAQ_ITEMS.map((f) => ({ question: f.q, answer: f.a }))}
      />
      <Header />
      <StockTicker />
      <VisibleBreadcrumbs items={crumbs} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4" data-list-state={loading ? "loading" : "ready"}>
        <PageHeader eyebrow="Funds" title="ETFs on NSE" description="Each fund's traded price against its NAV, so a premium or discount is visible at a glance." />

        <div className="mt-6 flex flex-wrap items-end gap-x-5 gap-y-3">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground" aria-hidden="true">Sort by</span>
            <div role="group" aria-label="Sort by" className={`${segmentTrack} max-w-full overflow-x-auto`}>
              {ETF_SORTS.map((s) => (
                <button key={s.id} type="button" aria-pressed={sort === s.id} onClick={() => { setSort(s.id); setShown(PAGE); }} className={segmentItem(sort === s.id)}>{s.label}</button>
              ))}
            </div>
          </div>
          <div className="flex w-full flex-col gap-1 sm:w-64">
            <label htmlFor="etf-search" className="text-xs font-medium text-muted-foreground">Fund or index</label>
            <Input id="etf-search" type="search" value={term} onChange={(e) => { setTerm(e.target.value); setShown(PAGE); }} placeholder="e.g. GOLDBEES or Nifty 50" maxLength={60} autoComplete="off" className="h-11 md:h-10" />
          </div>
        </div>

        <section aria-labelledby="etf-heading" className="mt-6" aria-live="polite">
          <h2 id="etf-heading" className="mb-2 font-heading text-base font-semibold">
            {loading ? "Loading funds" : `${rows.length.toLocaleString("en-IN")} fund${rows.length === 1 ? "" : "s"}`}
            {navDate && <span className="ml-2 text-sm font-normal text-muted-foreground">NAV of {shortDate(navDate)}</span>}
          </h2>
          {loading ? (
            <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading ETFs" /><Skeleton className="h-96 w-full" /></div>
          ) : etfs.isError ? (
            <Card className="p-6 text-center text-sm text-muted-foreground">The ETF board could not be loaded right now. Try again shortly.</Card>
          ) : rows.length === 0 ? (
            <EmptyState text="No fund matches that search." />
          ) : (
            <Card className="overflow-auto p-0 [contain:paint] sm:max-h-[70vh]">
              <table ref={stackRef} className="stack-table data-table w-full min-w-[56rem] text-sm tabular-nums">
                <caption className="sr-only">ETFs on NSE with price, NAV and premium or discount</caption>
                <thead className="sticky top-0 z-[2]">
                  <tr>
                    <th scope="col" className="sticky left-0 z-[3] bg-muted px-3 text-left text-xs">Fund</th>
                    <th scope="col" className="bg-muted px-3 text-left text-xs">Tracks</th>
                    <th scope="col" className="bg-muted px-3 text-right text-xs">Price (₹)</th>
                    <th scope="col" className="bg-muted px-3 text-right text-xs">Day</th>
                    <th scope="col" className="bg-muted px-3 text-right text-xs"><Term id="nav">NAV</Term> (₹)</th>
                    <th scope="col" className="bg-muted px-3 text-right text-xs"><Term id="etf-premium">Against NAV</Term></th>
                    <th scope="col" className="bg-muted px-3 text-right text-xs">Traded (₹ cr)</th>
                    <th scope="col" className="bg-muted px-3 text-right text-xs">1 year</th>
                    <th scope="col" className="bg-muted px-3 text-right text-xs">3 years p.a.</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, shown).map((e) => (
                    <tr key={e.symbol}>
                      <th scope="row" className="sticky left-0 z-[1] bg-card px-3 text-left font-normal">
                        <Link to={etfPath(e.symbol)} className="block max-w-[20rem] font-semibold underline-offset-2 hover:text-secondary hover:underline">{etfName(e)}</Link>
                        {e.name && <span className="block text-xs text-muted-foreground">{e.symbol}</span>}
                      </th>
                      <td className="stack-wide max-w-[18rem] truncate px-3 text-muted-foreground" title={e.underlying ?? undefined}>{e.tracks ?? e.underlying ?? "—"}</td>
                      <td className="px-3 text-right">{e.price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-3 text-right">{signed(e.change_pct)}</td>
                      <td className="px-3 text-right">{e.nav === null ? "—" : e.nav.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-3 text-right font-medium">{signed(usablePremium(e.premium_pct, e.nav))}</td>
                      <td className="px-3 text-right">{e.value === null ? "—" : (e.value / CRORE).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-3 text-right">{signed(paysOut(e) ? null : e.ret_1y)}</td>
                      <td className="px-3 text-right">{signed(paysOut(e) ? null : e.ret_3y)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
          {rows.length > shown && (
            <Button variant="outline" className="mt-3" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, rows.length - shown)} more of {rows.length}</Button>
          )}
        </section>

        <p className="mt-8 text-xs text-muted-foreground">
          From NSE&apos;s ETF board. Premium or discount is the traded price against the previous day&apos;s NAV, so it also contains the day&apos;s market move; funds without a published NAV show a dash. Information only, not investment advice or a recommendation to buy or sell any security.
          See also <Link to="/mutual-funds" className="underline underline-offset-4 hover:text-secondary">mutual funds</Link> and <Link to="/market-pulse" className="underline underline-offset-4 hover:text-secondary">Market Pulse</Link>.
        </p>
      </main>
      <FAQ title="ETFs: common questions" subtitle="About NAV and premium or discount." items={FAQ_ITEMS} />
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
