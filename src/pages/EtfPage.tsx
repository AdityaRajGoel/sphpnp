import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import GapChart from "@/components/etf/GapChart";
import FollowsIndex from "@/components/links/FollowsIndex";
import SameIndexTable from "@/components/etf/SameIndexTable";
import { SectionHeading } from "@/components/markets/chart-kit";
import FundNavChart from "@/components/mutual-funds/FundNavChart";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Skeleton } from "@/components/ui/skeleton";
import CalendarYears from "@/components/world/CalendarYears";
import Figures from "@/components/world/Figures";
import { rupees } from "@/lib/bonds";
import { maxDrawdown, volatility } from "@/lib/commodity-research";
import { isCrawler } from "@/lib/crawler";
import { CLOSE_PCT, etfDescription, etfFacts, etfName, etfPath, etfTitle, gapFromNav, gapSummary, liquidity, loadEtf, loadEtfBars, navDay, paysOut, unitPrices, usablePremium, type EtfOverview } from "@/lib/etf-page";
import { plainNumber, signedPercent } from "@/lib/format-market";
import { calendarYearReturns, navCloses, navText } from "@/lib/fund-page";
import { indexForTracks } from "@/lib/index-followers";
import { istDay } from "@/lib/ist";
import { shortDate } from "@/lib/market-data";
import { getFundHistory } from "@/lib/mutual-funds";
import { isPrerender } from "@/lib/prerender";
import NotFound from "@/pages/NotFound";

const STALE_MS = 60 * 60_000;
const MIN_GAP_DAYS = 20;
const TRAIL = [{ name: "ETFs", url: "/etfs" }];
const price = (v: number) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const FAQ = [
  { q: "What is the difference between an ETF's price and its NAV?", a: "The NAV is what one unit's share of the fund's holdings is worth. The price is what buyers and sellers agreed on the exchange. A buyer who pays more than the NAV pays for the same holdings at a higher price." },
  { q: "Why do two ETFs on the same index have different returns?", a: "Each fund house takes its own yearly charge out of the NAV and follows the index more or less closely. Funds that hold the same index usually end a year within a few tenths of a percent of one another." },
  { q: "Why does the traded value matter?", a: "An ETF that hardly trades can be difficult to buy or sell near its NAV, because few orders stand on the other side. The value traded shows how busy the counter was." },
  { q: "How are unit splits handled?", a: "Fund houses sometimes split one unit into ten or a hundred. The older prices and NAVs here are divided to match today's unit, so a split does not look like a fall." },
];

const Loading = ({ height = "h-72" }: { height?: string }) => <Skeleton className={`w-full ${height}`} />;

function History({ etf }: { etf: EtfOverview }) {
  // The NAV history comes from outside, so only a reader's own visit asks for it: never a crawler or the site build.
  const wanted = !isPrerender() && !isCrawler();
  const bars = useQuery({ queryKey: ["etf-bars", etf.symbol], queryFn: () => loadEtfBars(etf.symbol), enabled: wanted, staleTime: STALE_MS });
  const history = useQuery({ queryKey: ["mf-history", etf.scheme_code], queryFn: () => getFundHistory(etf.scheme_code!), enabled: wanted && etf.scheme_code !== null, staleTime: 6 * STALE_MS, retry: 1 });
  const days = useMemo(() => unitPrices(bars.data ?? []), [bars.data]);
  const navs = useMemo(() => history.data?.navs ?? [], [history.data]);
  const closes = useMemo(() => navCloses(navs), [navs]);
  const gaps = useMemo(() => gapFromNav(days, navs), [days, navs]);
  const years = useMemo(() => calendarYearReturns(navs), [navs]);
  const name = etfName(etf);
  const summary = gapSummary(gaps);
  const trading = liquidity(days);
  const fall = maxDrawdown(closes);
  const still = paysOut(etf);
  const waiting = bars.isPending || (etf.scheme_code !== null && history.isPending);
  const record = navs.length > 1 ? navs : days.map((d) => ({ date: d.trade_date, nav: d.close }));

  return (
    <>
      <section aria-labelledby="gap" className="mt-10">
        <SectionHeading id="gap" title="Price against NAV" subtitle={`Each day's closing price beside the NAV of the same day. The shaded band is ${CLOSE_PCT}% either way.`} />
        <div className="mt-4">
          {waiting ? <Loading height="h-64" /> : !summary || summary.days < MIN_GAP_DAYS
            ? <Card className="p-6 text-sm text-muted-foreground">There are not enough days with both a price and a NAV to compare yet.</Card>
            : <>
              <GapChart gaps={gaps} name={name} />
              <div className="mt-3"><Figures label="Price against NAV" figures={[
                { label: "Usual gap", value: plainNumber(summary.usual, 2, "%"), note: "The middle day, above or below" },
                { label: `Within ${CLOSE_PCT}% of NAV`, value: `${summary.close} of ${summary.days} days` },
                { label: "Furthest above", value: signedPercent(summary.high.pct), note: shortDate(summary.high.date) },
                { label: "Furthest below", value: signedPercent(summary.low.pct), note: shortDate(summary.low.date) },
              ]} /></div>
            </>}
        </div>
      </section>

      {!still && (
        <section aria-labelledby="record" className="mt-10">
          <SectionHeading id="record" title={navs.length > 1 ? "NAV history" : "Price history"} subtitle={navs.length > 1 ? "The fund's own worth per unit, after its costs." : "Closing prices on NSE."} />
          <div className="mt-4">{waiting ? <Loading height="h-[22.5rem]" /> : record.length > 1 && <FundNavChart navs={record} name={name} label={navs.length > 1 ? "NAV" : "Price"} />}</div>
          {closes.length > 1 && (
            <div className="mt-3"><Figures label="Risk" figures={[
              { label: "Yearly swing, past year", value: plainNumber(volatility(closes, 1), 1, "%"), note: "Volatility of daily NAV changes" },
              { label: "Yearly swing, three years", value: plainNumber(volatility(closes, 3), 1, "%"), note: "Volatility of daily NAV changes" },
              { label: "Deepest fall", value: fall && fall.pct < 0 ? signedPercent(fall.pct, 1) : null, note: fall ? `${shortDate(fall.peakDate)} to ${shortDate(fall.troughDate)}` : undefined },
              { label: "NAV record starts", value: shortDate(closes[0].trade_date) },
            ]} /></div>
          )}
          {years.size > 0 && <><h3 className="mb-3 mt-6 text-base font-semibold">Year by year</h3><CalendarYears caption={`${name}, calendar year returns`} columns={[{ name, values: years }]} neutral /></>}
        </section>
      )}

      {trading && (
        <section aria-labelledby="trading" className="mt-10">
          <SectionHeading id="trading" title="How much it trades" subtitle="On NSE, over the last three months." />
          <div className="mt-4"><Figures label="Trading" figures={[
            { label: "Usual day's trading", value: rupees(trading.value), note: "The middle day by value" },
            { label: "Taken into delivery", value: plainNumber(trading.delivery, 1, "%"), note: "The middle day's share of units" },
            { label: "Days with a trade", value: String(trading.days) },
          ]} /></div>
        </section>
      )}
    </>
  );
}

/**
 * /etfs/:symbol: one ETF as both things it is, a fund with a NAV and a share with a price,
 * and beside every other ETF on the same index. Research only: no order, no rating.
 */
export default function EtfPage() {
  const { symbol: raw = "" } = useParams();
  const symbol = raw.toUpperCase();
  const query = useQuery({ queryKey: ["etf", symbol], queryFn: () => loadEtf(symbol), staleTime: STALE_MS });
  if (query.data === null) return <NotFound />;
  if (!query.data) {
    return (
      <DataPageShell path={etfPath(symbol)} seoTitle={`${symbol} ETF: Price, NAV and Returns`} seoDescription="An exchange-traded fund's price, NAV, returns and trading on NSE." title={symbol} description="Price, NAV and returns." crumb={symbol} trail={TRAIL}>
        <div data-list-state={query.isError ? "error" : "loading"}>
          {query.isError ? <Card className="p-8 text-center text-sm text-muted-foreground">This ETF could not be loaded. Please try again shortly.</Card>
            : <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading the ETF" /><Skeleton className="h-96 w-full" /></div>}
        </div>
      </DataPageShell>
    );
  }
  const { etf, peers } = query.data;
  const name = etfName(etf);
  const still = paysOut(etf);
  const gap = usablePremium(etf.premium_pct, etf.nav);
  const navDate = navDay(etf);
  return (
    <DataPageShell
      path={etfPath(etf.symbol)} seoTitle={etfTitle(etf)} seoDescription={etfDescription(etf)} title={name} crumb={etf.symbol} trail={TRAIL} faq={FAQ}
      description={`${[etf.symbol, etf.tracks && `follows ${etf.underlying ?? etf.tracks}`].filter(Boolean).join(" · ")}. Its price on NSE beside its NAV, its record, and the other funds that follow the same thing.`}
    >
      <div data-list-state="ready">
        <Figures label="Key figures" figures={[
          { label: "Price on NSE", value: price(etf.price), note: etf.change_pct === null ? undefined : `${signedPercent(etf.change_pct)} on the day` },
          { label: "NAV", value: etf.nav === null ? null : navText(etf.nav), note: navDate ? shortDate(navDate) : undefined },
          { label: "Price against NAV", value: gap === null ? null : signedPercent(gap), note: etf.as_of && navDate === istDay(etf.as_of) ? "Both from the same day" : "Includes the day's move since that NAV" },
          { label: "Traded in the day", value: rupees(etf.value) },
        ]} />
        <FollowsIndex indexName={indexForTracks(etf.tracks)} />

        {!still && etf.ret_1m !== null && (
          <section aria-labelledby="returns" className="mt-10">
            <SectionHeading id="returns" title="Returns" subtitle={`From NAVs${etf.fund_nav_date ? ` to ${shortDate(etf.fund_nav_date)}` : ""}, after the fund's costs and before tax.`} />
            <div className="mt-4"><Figures label="Returns" figures={[
              { label: "1 month", value: signedPercent(etf.ret_1m) }, { label: "3 months", value: signedPercent(etf.ret_3m) }, { label: "6 months", value: signedPercent(etf.ret_6m) },
              { label: "1 year", value: signedPercent(etf.ret_1y) }, { label: "3 years p.a.", value: signedPercent(etf.ret_3y) }, { label: "5 years p.a.", value: signedPercent(etf.ret_5y) },
            ]} /></div>
          </section>
        )}
        {still && <Card className="mt-6 p-4 text-sm text-muted-foreground">This fund pays its income out, so its NAV stays at one figure and shows no return. What it earned came to holders as payouts.</Card>}

        {peers.length > 1 && (
          <section aria-labelledby="same" className="mt-10">
            <SectionHeading id="same" title={`${etf.tracks} ETFs`} subtitle="Every one on NSE, the most traded in the day first." />
            <div className="mt-4"><SameIndexTable rows={peers} own={etf} /></div>
          </section>
        )}

        <History etf={etf} />

        <section aria-labelledby="facts" className="mt-10">
          <SectionHeading id="facts" title="About this ETF" />
          <div className="mt-4"><Figures label="About this ETF" figures={etfFacts(etf)} /></div>
        </section>

        <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
          Prices and trading from NSE; NAVs from AMFI, and their history from mfapi.in, which republishes AMFI's. What each fund follows is taken from NSE's list of ETFs.
          Past performance is not a guarantee of future returns. For information only, not investment advice.
        </p>
      </div>
    </DataPageShell>
  );
}
