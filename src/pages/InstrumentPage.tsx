import { useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Globe2 } from "lucide-react";
import Header from "@/components/Header";
import PageHeader, { HeaderStat } from "@/components/PageHeader";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import WhatsAppButton from "@/components/WhatsAppButton";
import FAQ from "@/components/FAQ";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import LiveIndicator from "@/components/ui/live-indicator";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { SectionHeading } from "@/components/markets/chart-kit";
import StockSectionNav from "@/components/stock/StockSectionNav";
import AssetRatios from "@/components/markets/AssetRatios";
import ListedInMumbai from "@/components/links/ListedInMumbai";
import MovedWith from "@/components/world/MovedWith";
import MonthByMonth from "@/components/world/MonthByMonth";
import CompanyAccounts from "@/components/world/CompanyAccounts";
import CompanyPayouts from "@/components/world/CompanyPayouts";
import CryptoDerivatives from "@/components/world/CryptoDerivatives";
import RupeeOffshore from "@/components/world/RupeeOffshore";
import { ChiefExecutivePay, Insiders, LargeHolders } from "@/components/world/SecPeople";
import { LongRecord, SecFilings } from "@/components/world/SecRecord";
import { About, Filings, InsiderDealing, Ownership } from "@/components/world/CompanyProfile";
import CryptoMood from "@/components/world/CryptoMood";
import { CryptoNotice } from "@/components/world/CryptoRules";
import CurrencyConverter from "@/components/world/CurrencyConverter";
import FundDetails from "@/components/world/FundDetails";
import FundReport from "@/components/world/FundReport";
import Figures, { riskFigures } from "@/components/world/Figures";
import WhereFrom from "@/components/world/WhereFrom";
import FuturesPositions, { GasInStorage } from "@/components/world/FuturesPositions";
import InstrumentLinks from "@/components/world/InstrumentLinks";
import KeyFigures from "@/components/world/KeyFigures";
import MarketChart from "@/components/world/MarketChart";
import CompaniesInLine from "@/components/links/CompaniesInLine";
import ListedInIndia from "@/components/links/ListedInIndia";
import { MarketStatusLine } from "@/components/world/MarketHours";
import Peers from "@/components/world/Peers";
import Performance from "@/components/world/Performance";
import SalesBreakdown from "@/components/world/SalesBreakdown";
import { MonthlySales } from "@/components/world/MonthlySales";
import ReportHighlights from "@/components/world/ReportHighlights";
import WorldNav from "@/components/world/WorldNav";
import { useLiveRates } from "@/hooks/use-live-rates";
import { inIndianUnits } from "@/lib/commodity-units";
import { currencyPairOf, figureLabel, headingOf, instrumentDescription, instrumentFaq, instrumentTitle, kindOf, spokenName, tickerOf } from "@/lib/instrument-copy";
import { shortDate } from "@/lib/market-data";
import { LOCAL, changeText, changeTone, convert, getMarketBoard, instrumentAt, instrumentOf, marketHref, money, rowFigure, wholeUnits, type Instrument, type MarketRow } from "@/lib/market-pages";
import { isPrerender } from "@/lib/prerender";
import { getSecCompany, salesFit, type SecCompany } from "@/lib/sec-company";
import { NIFTY, getBenchmarks, getInstrument, nextDividend, type Profile, type StoredInstrument } from "@/lib/world-instruments";
import { hasStocks, instrumentFor, rowOf, sectorName, stockAt, stockOf, type WorldStock } from "@/lib/world-stocks";
import { WORLD_NOTES } from "@/lib/world-notes";
import { FUTURES_NAMES } from "../../supabase/functions/_shared/world-reports";
import NotFound from "@/pages/NotFound";

const REFRESH_MS = 5 * 60_000;
const HOUR = 60 * 60_000;

/** The figure in rupees at the live rate, or at the stored close's own rate until that arrives. */
function RupeeStat({ row, stored }: { row: MarketRow; stored: number | null }) {
  const rates = useLiveRates().data?.rates;
  if (row.kind !== "price" || !row.currency || row.currency === "INR") return null;
  const local = wholeUnits(row.last, row.currency);
  const rupees = convert(local.value, local.currency, "INR", rates) ?? stored;
  if (rupees === null) return null;
  const indian = inIndianUnits(row.symbol, rupees);
  return (
    <>
      <HeaderStat label={row.unit ? `In rupees, per ${row.unit}` : "In rupees"} value={money(rupees, "INR")} />
      {indian && <HeaderStat label={`Per ${indian.unit}, before duty and tax`} value={money(indian.value, "INR")} />}
    </>
  );
}

/** "Lasertec is a semiconductor equipment and materials company based in Yokohama, Japan." For companies without a written note. */
function introOf(name: string, ticker: string, profile: Profile | null | undefined): string {
  if (!profile?.industry) return "";
  const place = [profile.city, profile.country].filter(Boolean).join(", ");
  return `Line of business: ${profile.industry.toLowerCase()}.${place ? ` ${name} (${ticker}) is run from ${place}` : ""}${place && profile.employees ? ` and employs ${profile.employees.toLocaleString("en-IN")} people` : ""}${place ? "." : ""}`;
}

type CompanyProps = { name: string; symbol: string; market: string; stock: WorldStock | null; stored: StoredInstrument | null; sec: SecCompany | null };
function CompanySections({ name, symbol, market, stock, stored, sec }: CompanyProps) {
  const company = stored?.company;
  const profile = stored?.profile;
  const hasAccounts = !!company && company.annual.length + company.quarterly.length > 0;
  const fit = sec?.sales ? salesFit(sec.sales, company ?? null) : null;
  const next = market === "us" ? nextDividend(profile) : null;
  const hasPayouts = !!company && (!!next || (company.dividends.length > 0 && !!company.dividend_currency) || company.splits.length > 0);
  return (
    <>
      {profile && <About name={name} sector={stock ? sectorName(stock.sector) : null} profile={profile} />}
      {market === "taiwan" && <MonthlySales name={name} symbol={symbol} />}
      {sec?.sales && fit?.isShown && (
        <section aria-labelledby="sales" className="mt-12 scroll-mt-28">
          <SectionHeading id="sales" title="Where the sales come from" subtitle="What it sells and where, from its newest yearly report." />
          <div className="mt-4"><SalesBreakdown name={name} sales={sec.sales} revenue={fit.revenue} /></div>
        </section>
      )}
      {sec?.facts && (
        <section aria-labelledby="yearly-report" className="mt-12 scroll-mt-28">
          <SectionHeading id="yearly-report" title="More from its yearly report" subtitle="Its large customers, the work it has in hand, and what it spends and owes, as far as the report says." />
          <div className="mt-4"><ReportHighlights name={name} facts={sec.facts} /></div>
        </section>
      )}
      {hasAccounts && (
        <section aria-labelledby="accounts" className="mt-12 scroll-mt-28">
          <SectionHeading id="accounts" title="Accounts" subtitle="Profit, margins, balance sheet and cash flow, newest first." />
          <div className="mt-4"><CompanyAccounts name={name} company={company} /></div>
        </section>
      )}
      {sec?.years && (
        <section aria-labelledby="record" className="mt-12 scroll-mt-28">
          <SectionHeading id="record" title="The long record" subtitle={`${sec.years.length} years of yearly reports, from the company's own filings.`} />
          <div className="mt-4"><LongRecord name={name} years={sec.years} /></div>
        </section>
      )}
      {hasPayouts && (
        <section aria-labelledby="payouts" className="mt-12 scroll-mt-28">
          <SectionHeading id="payouts" title="Dividends and splits" />
          <div className="mt-4"><CompanyPayouts company={company} next={next} /></div>
        </section>
      )}
      {profile && <Ownership name={name} profile={profile} />}
      {sec?.stakes?.length ? <LargeHolders name={name} stakes={sec.stakes} /> : null}
      {market === "us" && sec?.filings?.length ? <Insiders name={name} cik={sec.cik} profile={profile ?? null} /> : profile && <InsiderDealing profile={profile} inDollars={market === "us"} />}
      {sec?.pay && <ChiefExecutivePay name={name} years={sec.pay} />}
      {stock && <Peers stock={stock} />}
      {sec?.filings?.length ? (
        <section aria-labelledby="filings" className="mt-12 scroll-mt-28">
          <SectionHeading id="filings" title="Reports to the regulator" subtitle="The originals, at the US Securities and Exchange Commission." />
          <div className="mt-4"><SecFilings name={name} filings={sec.filings} /></div>
        </section>
      ) : profile && <Filings profile={profile} />}
    </>
  );
}

function ReportSections({ name, extra }: { name: string; extra: StoredInstrument["extra"] }) {
  return (
    <>
      {extra?.positions && (
        <section aria-labelledby="positions" className="mt-12 scroll-mt-28">
          <SectionHeading id="positions" title="Who holds the futures" subtitle="How large traders are placed, from the US regulator's weekly report. A record of positions, not a forecast." />
          <div className="mt-4"><FuturesPositions name={name} weeks={extra.positions} /></div>
        </section>
      )}
      {extra?.gas && (
        <section aria-labelledby="storage" className="mt-12 scroll-mt-28">
          <SectionHeading id="storage" title="Gas in storage" />
          <div className="mt-4"><GasInStorage gas={extra.gas} /></div>
        </section>
      )}
      {extra?.mood && (
        <section aria-labelledby="mood" className="mt-12 scroll-mt-28">
          <SectionHeading id="mood" title="Fear and greed" subtitle="The mood of the crypto market, from 0 (extreme fear) to 100 (extreme greed)." />
          <div className="mt-4"><CryptoMood mood={extra.mood} /></div>
        </section>
      )}
    </>
  );
}

/** `listed` is the company's row in world_stocks when the address was found there; the catalog's own companies look theirs up. */
function InstrumentView({ instrument, listed }: { instrument: Instrument; listed?: WorldStock }) {
  const { item, market } = instrument;
  const main = useRef<HTMLElement>(null);
  const stored = useQuery({ queryKey: ["world-instrument", item.symbol], queryFn: () => getInstrument(item.symbol), staleTime: HOUR, retry: 1 });
  // The live price comes from the market's own board, which the server keeps for a few minutes. Static HTML carries last night's close instead.
  const board = useQuery({ queryKey: ["market-board", market.slug], queryFn: () => getMarketBoard(market.slug), enabled: !isPrerender() && !listed, staleTime: REFRESH_MS, refetchInterval: REFRESH_MS, retry: 1 });
  const stats = stored.data?.stats ?? null;
  const beside = [...(stats?.risk.home ? [stats.risk.home.symbol] : []), NIFTY];
  const benchmarks = useQuery({ queryKey: ["world-benchmarks", ...beside], queryFn: () => getBenchmarks(beside), enabled: !!stats, staleTime: HOUR });

  const kind = kindOf(instrument);
  const own = useQuery({ queryKey: ["world-stock", item.symbol], queryFn: () => stockOf(item.symbol), enabled: kind === "company" && !listed, staleTime: HOUR, retry: 1 });
  const stock = listed ?? own.data ?? null;
  const sec = useQuery({ queryKey: ["sec-company", item.symbol], queryFn: () => getSecCompany(item.symbol), enabled: kind === "company", staleTime: HOUR, retry: 1 });
  const name = headingOf(instrument);
  const note = WORLD_NOTES[item.symbol] ?? introOf(name, item.symbol, stored.data?.profile);
  const ticker = tickerOf(instrument);
  const live = board.data?.rows.find((r) => r.symbol === item.symbol) ?? null;
  // The nightly history of a listed company can be days old; its price in world_stocks is not.
  const listedRow = stock ? rowOf(stock) : null;
  const row = live ?? (listedRow && (!stats || listedRow.as_of > stats.as_of) ? { ...stats?.row, ...listedRow, inr: stats?.row?.inr ?? null } : stats?.row ?? null);
  const loading = !row && (stored.isLoading || board.isLoading);
  const crypto = kind === "coin" || kind === "stablecoin";
  const pair = currencyPairOf(item.symbol);
  const homeName = stats?.risk.home ? instrumentOf(stats.risk.home.symbol)?.item.name ?? null : null;
  const risk = stats && item.kind !== "yield" ? riskFigures(stats.risk, homeName) : [];
  const niftyY5 = benchmarks.data?.find((b) => b.symbol === NIFTY)?.returns?.y5 ?? null;
  const faq = instrumentFaq(instrument, stored.data, niftyY5);
  const crumbs = [{ name: "Home", url: "/" }, { name: "Global markets", url: "/global-markets" }, { name: market.label, url: marketHref(market.slug) }, { name }];

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title={instrumentTitle(instrument)}
        description={instrumentDescription(instrument, note)}
        dateModified={stats?.as_of}
        breadcrumbs={crumbs}
        faqItems={faq.map((f) => ({ question: f.q, answer: f.a }))}
      />
      <Header />
      <VisibleBreadcrumbs items={crumbs} />
      <main ref={main} className="container mx-auto px-4 py-8 max-sm:pt-4" data-list-state={loading ? "loading" : stats || listed ? "ready" : "failed"}>
        <PageHeader
          className="mb-2"
          eyebrow={<><Globe2 className="h-3.5 w-3.5" aria-hidden /> <Link to={marketHref(market.slug)} className="underline-offset-4 hover:underline">{market.label}</Link>{(item.sector ?? (stock && sectorName(stock.sector))) && <> · <span>{item.sector ?? sectorName(stock!.sector)}</span></>}</>}
          title={<>{name}{ticker && kind === "company" && <span className="ml-3 text-lg font-medium text-muted-foreground">{ticker}</span>}</>}
          description={note}
        >
          {row && (
            <>
              <HeaderStat label={live ? figureLabel(instrument) : `Close on ${shortDate(row.as_of)}`} value={<>{rowFigure(row, LOCAL, undefined).main}{row.unit && <span className="ml-1 font-normal text-muted-foreground">/ {row.unit}</span>}<span className={`ml-2 font-normal ${changeTone(row.day, row.kind)}`}>{row.day !== null && changeText(row.day, row.kind)}</span></>} />
              <RupeeStat row={row} stored={stock?.price_inr ?? stats?.last_inr ?? null} />
            </>
          )}
          {market.hours && <HeaderStat label="Market" value={<MarketStatusLine hours={market.hours} quotedAt={board.data?.quoted_at ?? null} />} />}
        </PageHeader>
        {live && board.data && <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground"><LiveIndicator updatedAt={board.data.generated_at} /><span>Quotes can be fifteen minutes late or more.</span></p>}
        {crypto && <div className="mt-4"><CryptoNotice /></div>}

        <div className="mt-4"><WorldNav market={market} /></div>
        <StockSectionNav root={main} />

        {loading ? (
          <div className="mt-8 space-y-4" aria-busy="true"><LoadingNotice label={`Loading ${name}`} /><Skeleton className="h-40 w-full" /><Skeleton className="h-96 w-full" /></div>
        ) : !row ? (
          <Card className="mt-8 p-8 text-center text-sm text-muted-foreground">Prices for {name} could not be loaded. Please try again in a few minutes.</Card>
        ) : (
          <>
            {pair && (
              <section aria-labelledby="converter" className="mt-8 scroll-mt-28">
                <SectionHeading id="converter" title={`Convert ${pair.from} to ${pair.to}`} subtitle="Rates refresh every minute while this page is open." />
                <div className="mt-4"><CurrencyConverter from={pair.from} to={pair.to} /></div>
              </section>
            )}
            <KeyFigures name={name} row={row} facts={stored.data?.facts ?? null} valuation={stored.data?.company?.valuation ?? null} stock={stock} />
            {kind === "company" && <ListedInMumbai symbol={item.symbol} />}
            <ListedInIndia symbol={item.symbol} />
            <section aria-labelledby="chart" className="mt-12 scroll-mt-28">
              <SectionHeading id="chart" title={item.kind === "yield" ? "Yield history" : "Price history"} />
              <div className="mt-4"><MarketChart rows={[row]} /></div>
            </section>
            {stats && <Performance instrument={instrument} stats={stats} benchmarks={benchmarks.data ?? []} />}
            {risk.length > 0 && (
              <section aria-labelledby="risk" className="mt-12 scroll-mt-28">
                <SectionHeading id="risk" title="Risk" subtitle="How far it has swung and fallen, and how closely it follows other markets. All in its own currency." />
                <div className="mt-4"><Figures label={`Risk of ${name}`} figures={risk} /></div>
              </section>
            )}
            {(item.symbol === "GC=F" || item.symbol === "SI=F") && <AssetRatios symbol={item.symbol} />}
            {kind !== "company" && <MovedWith symbol={item.symbol} />}
            <MonthByMonth symbol={item.symbol} name={name} stats={stats} />
            {stored.data?.extra?.fund && <><FundDetails name={name} fund={stored.data.extra.fund} /><FundReport name={name} symbol={item.symbol} /></>}
            <WhereFrom symbol={instrument.item.symbol} />
            <CompaniesInLine symbol={item.symbol} />
            <ReportSections name={FUTURES_NAMES[instrument.item.symbol] ?? name} extra={stored.data?.extra ?? null} />
            <CryptoDerivatives symbol={item.symbol} />
            <RupeeOffshore symbol={item.symbol} />
            {kind === "company" && <CompanySections name={name} symbol={item.symbol} market={instrument.market.slug} stock={stock} stored={stored.data ?? null} sec={sec.data ?? null} />}
          </>
        )}

        <InstrumentLinks instrument={instrument} />

        <p className="mt-10 text-xs text-muted-foreground">
          Prices{stored.data?.company ? ", accounts and dividends" : ""} from Yahoo Finance. Long-run figures are worked out once a night{stats ? `, last to ${shortDate(stats.as_of)}` : ""}. Market data, not investment advice. See also{" "}
          <Link to="/global-markets/compare" className="underline underline-offset-4 hover:text-secondary">world markets compared</Link> and{" "}
          <Link to="/global-markets/invest" className="underline underline-offset-4 hover:text-secondary">how to invest abroad from India</Link>.
        </p>
      </main>
      {faq.length > 0 && <FAQ title="Common questions" subtitle={`About ${spokenName(instrument)}.`} items={faq} />}
      <Footer />
      <WhatsAppButton />
    </div>
  );
}

/** A company the catalog does not name: found by its address in world_stocks. */
function ListedCompany({ market, slug }: { market: string; slug: string }) {
  const { data, isLoading, isError } = useQuery({ queryKey: ["world-stock-at", market, slug], queryFn: () => stockAt(market, slug), staleTime: HOUR, retry: 1 });
  const instrument = data ? instrumentFor(data) : null;
  if (instrument && data) return <InstrumentView key={data.symbol} instrument={instrument} listed={data} />;
  if (!isLoading && !isError) return <NotFound />;
  return (
    <div className="min-h-svh bg-background">
      <SEOHead title="Share Price in Rupees, Results and Returns" description="A foreign company's share price in rupees, accounts, dividends and returns." noindex />
      <Header />
      <main className="container mx-auto px-4 py-8" data-list-state={isLoading ? "loading" : "failed"}>
        {isLoading ? <div aria-busy="true" className="space-y-4"><LoadingNotice label="Loading the company" /><Skeleton className="h-24 w-full max-w-xl" /><Skeleton className="h-96 w-full" /></div> : (
          <Card className="mt-8 p-8 text-center text-sm text-muted-foreground">This page could not be loaded. Please try again in a few minutes.</Card>
        )}
      </main>
      <Footer />
    </div>
  );
}

/** /global-markets/:market/:item - one foreign index, company, commodity, currency, bond or coin in depth. */
export default function InstrumentPage() {
  const { market, item } = useParams();
  const instrument = instrumentAt(market, item);
  // Keyed, so that a chart range or a table's sorting does not carry over to the next company.
  if (instrument) return <InstrumentView key={instrument.item.symbol} instrument={instrument} />;
  return market && item && hasStocks(market) ? <ListedCompany key={`${market}/${item}`} market={market} slug={item} /> : <NotFound />;
}
