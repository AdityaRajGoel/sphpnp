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
import { LoadingNotice } from "@/components/ui/loading-notice";
import { SectionHeading } from "@/components/markets/chart-kit";
import CountryIndiaLinks from "@/components/world/CountryIndiaLinks";
import CryptoMood from "@/components/world/CryptoMood";
import CryptoRules, { CryptoNotice } from "@/components/world/CryptoRules";
import CurrencyConverter from "@/components/world/CurrencyConverter";
import FundCosts from "@/components/world/FundCosts";
import FundsAbroad from "@/components/world/FundsAbroad";
import MarketChart from "@/components/world/MarketChart";
import MarketDepth from "@/components/world/MarketDepth";
import MarketHours, { MarketStatusLine } from "@/components/world/MarketHours";
import MarketPrices from "@/components/world/MarketPrices";
import MarketSummary from "@/components/world/MarketSummary";
import { MarketSales } from "@/components/world/MonthlySales";
import Shipping from "@/components/world/Shipping";
import TreasuryCurve from "@/components/world/TreasuryCurve";
import UsListings from "@/components/world/UsListings";
import WorldNav from "@/components/world/WorldNav";
import { useLiveRates } from "@/hooks/use-live-rates";
import { marketDescription, marketFaq } from "@/lib/market-page-copy";
import { changeText, convert, getMarketBoard, marketBySlug, marketItems, money, type Market, type MarketBoard } from "@/lib/market-pages";
import { getInstrument } from "@/lib/world-instruments";
import { hasStocks } from "@/lib/world-stocks";
import NotFound from "@/pages/NotFound";

const REFRESH_MS = 5 * 60_000;
/** Groups a country with its own Companies and Sectors pages leaves to them; its overview lists the largest companies further down. */
const HAVE_THEIR_OWN_PAGE = ["companies", "sectors"];
const overviewGroups = (market: Market): Market["groups"] =>
  hasStocks(market.slug)
    ? market.groups.filter((g) => !HAVE_THEIR_OWN_PAGE.includes(g.id))
    : market.groups;

/** "Of 20 companies, 12 rose and 7 fell in the last session." Counts, so a market can be read before its table is. */
function Breadth({ market, board }: { market: Market; board: MarketBoard }) {
  const listed = new Set(marketItems(market).filter((i) => i.sector).map((i) => i.symbol));
  const rows = board.rows.filter((r) => listed.has(r.symbol) && r.day !== null);
  if (rows.length < 5) return null;
  const count = (test: (r: MarketBoard["rows"][number]) => boolean) => rows.filter(test).length;
  const yearly = rows.filter((r) => r.year !== null);
  return (
    <p className="mt-6 text-sm text-muted-foreground">
      Of the {rows.length} companies below, <strong className="font-semibold text-foreground">{count((r) => r.day! > 0)} rose</strong> and <strong className="font-semibold text-foreground">{count((r) => r.day! < 0)} fell</strong> in their last session
      {yearly.length > 0 && <>; {yearly.filter((r) => r.year! > 0).length} of {yearly.length} are higher than a year ago</>}.
    </p>
  );
}

/** The crypto page's own sections: the market's mood, and how India treats it. */
function CryptoSections() {
  const { data } = useQuery({ queryKey: ["world-instrument", "BTC-USD"], queryFn: () => getInstrument("BTC-USD"), staleTime: 60 * 60_000, retry: 1 });
  const mood = data?.extra?.mood;
  return (
    <>
      {mood && (
        <section aria-labelledby="mood" className="mt-12 scroll-mt-28">
          <SectionHeading id="mood" title="Fear and greed" subtitle="The mood of the crypto market, from 0 (extreme fear) to 100 (extreme greed)." />
          <div className="mt-4"><CryptoMood mood={mood} /></div>
        </section>
      )}
      <section aria-labelledby="rules" className="mt-12 scroll-mt-28">
        <SectionHeading id="rules" title="Tax and rules in India" />
        <div className="mt-4"><CryptoRules /></div>
      </section>
    </>
  );
}

/** What one unit of the market's currency costs in rupees now, and how that has moved in a year. */
function RupeeStat({ code, year }: { code: string; year: number | null }) {
  const rates = useLiveRates();
  const rate = convert(1, code, "INR", rates.data?.rates);
  const label = `1 ${code} in rupees`;
  // The card keeps one width while the rate and the year's change load, or it wraps late and pushes the page down.
  if (rates.isLoading) return <HeaderStat label={label} value={<span className="inline-block min-w-44">—</span>} />;
  if (rate === null) return null;
  return <HeaderStat label={label} value={<span className="inline-block min-w-44">{money(rate, "INR")}{year !== null && <span className="ml-1.5 font-normal text-muted-foreground">{changeText(year, "rate")} in a year</span>}</span>} />;
}

/** /global-markets/:market - one country's or asset class's prices, hours, currency and economy, with a switch to the others. */
export default function MarketPage() {
  const { market: slug } = useParams();
  const market = marketBySlug(slug);
  const board = useQuery({
    queryKey: ["market-board", market?.slug],
    queryFn: () => getMarketBoard(market!.slug),
    enabled: !!market,
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS,
    retry: 1,
  });
  if (!market) return <NotFound />;

  const crumbs = [{ name: "Home", url: "/" }, { name: "Global markets", url: "/global-markets" }, { name: market.label }];
  const faq = marketFaq(market, new Date().getUTCFullYear());
  const currency = market.currency;
  const wide = hasStocks(market.slug);

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title={market.seoTitle}
        description={marketDescription(market)}
        dateModified={board.data?.generated_at}
        breadcrumbs={crumbs}
        faqItems={faq.map((f) => ({ question: f.q, answer: f.a }))}
      />
      <Header />
      <VisibleBreadcrumbs items={crumbs} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4" data-list-state={board.isLoading ? "loading" : board.data ? "ready" : "failed"}>
        <PageHeader className="mb-4" eyebrow={<><Globe2 className="h-3.5 w-3.5" aria-hidden /> Global markets</>} title={market.heading} description={market.lead}>
          {market.hours && <HeaderStat label="Market" value={<MarketStatusLine hours={market.hours} quotedAt={board.data?.quoted_at ?? null} />} />}
          {currency && <RupeeStat code={currency} year={board.data?.currency?.year ?? null} />}
        </PageHeader>

        <WorldNav market={market} />
        {market.slug === "crypto" && <div className="mt-4"><CryptoNotice /></div>}

        {market.slug === "currencies" && (
          <section aria-labelledby="converter" className="mt-8 scroll-mt-28">
            <SectionHeading id="converter" title="Currency converter" subtitle="Rates refresh every minute while this page is open." />
            <div className="mt-4"><CurrencyConverter /></div>
          </section>
        )}

        {board.isLoading ? (
          <div className="mt-8 space-y-4" aria-busy="true"><LoadingNotice label="Loading prices" /><Skeleton className="w-full" style={{ height: `${Math.min(marketItems(market).length * 3.25 + 4, 60)}rem` }} /></div>
        ) : !board.data ? (
          <Card className="mt-8 p-8 text-center text-sm text-muted-foreground">Prices for this market could not be loaded. Please try again in a few minutes.</Card>
        ) : (
          <>
            {!wide && <Breadth market={market} board={board.data} />}
            <div className="mt-6"><MarketPrices key={`tables-${market.slug}`} market={market} board={board.data} groups={overviewGroups(market)} /></div>
          </>
        )}

        {board.data?.curve && (
          <section aria-labelledby="curve" className="mt-12 scroll-mt-28">
            <SectionHeading id="curve" title="The yield curve" subtitle="What the US Treasury pays at each maturity, against a month and a year ago." />
            <div className="mt-4"><TreasuryCurve curve={board.data.curve} /></div>
          </section>
        )}

        {board.data && (
          <section aria-labelledby="chart" className="mt-12 scroll-mt-28">
            <SectionHeading id="chart" title={market.slug === "bonds" ? "Yield history" : "Price history"} subtitle="Up to ten years for anything listed above." />
            <div className="mt-4"><MarketChart key={market.slug} rows={board.data.rows} /></div>
          </section>
        )}

        {market.slug === "etfs" && <FundCosts market={market} />}
        {market.slug === "taiwan" && <MarketSales />}
        {market.slug === "us" && <UsListings />}
        {wide ? <MarketSummary key={`summary-${market.slug}`} market={market} /> : <MarketDepth key={`depth-${market.slug}`} market={market} />}

        {market.type === "country" && <CountryIndiaLinks key={`india-${market.slug}`} slug={market.slug} />}

        {market.hours && (
          <div className="mt-12 grid gap-8 lg:grid-cols-2 [&>*]:min-w-0">
            <section aria-labelledby="hours" className="scroll-mt-28">
              <SectionHeading id="hours" title="Trading hours" subtitle={`${market.hours.exchange}.`} />
              <div className="mt-4"><MarketHours hours={market.hours} /></div>
            </section>
            {currency && (
              <section aria-labelledby="converter" className="scroll-mt-28">
                <SectionHeading id="converter" title={`Convert ${currency} to rupees`} subtitle="Or any other pair, at live rates." />
                <div className="mt-4"><CurrencyConverter key={market.slug} from={currency} /></div>
              </section>
            )}
          </div>
        )}

        <FundsAbroad market={market} />
        {market.slug === "crypto" && <CryptoSections />}
        {market.slug === "commodities" && <Shipping />}

        <p className="mt-10 text-xs text-muted-foreground">
          Prices and rates from Yahoo Finance{market.slug === "bonds" ? "; the yield curve from the US Department of the Treasury" : ""}. Market data, not investment advice. See also{" "}
          <Link to="/global-markets" className="underline underline-offset-4 hover:text-secondary">all world markets</Link>,{" "}
          <Link to="/global-markets/compare" className="underline underline-offset-4 hover:text-secondary">markets compared</Link> and{" "}
          <Link to="/global-markets/invest" className="underline underline-offset-4 hover:text-secondary">how to invest abroad from India</Link>.
        </p>
      </main>
      <FAQ title="Common questions" subtitle={`About this page and ${market.name}.`} items={faq} />
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
