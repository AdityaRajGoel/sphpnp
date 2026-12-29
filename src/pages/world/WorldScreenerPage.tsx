import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import StockScreener from "@/components/world/StockScreener";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import MarketDepth from "@/components/world/MarketDepth";
import { useCountryMarket } from "@/hooks/use-country-market";
import { shortDate } from "@/lib/market-data";
import { bigDollars } from "@/lib/world-instruments";
import { breadthOf, sectorBreadths, type Breadth } from "@/lib/world-stocks";
import NotFound from "@/pages/NotFound";

const HOUR = 60 * 60_000;

/** /global-markets/screener for the world, /global-markets/:market/stocks for one country. */
export default function WorldScreenerPage() {
  const { market, missing } = useCountryMarket();
  const country = useQuery({ queryKey: ["world-breadth", market?.slug], queryFn: () => breadthOf({ market: market!.slug }), enabled: !!market, staleTime: HOUR });
  // Worldwide by sector, where a company listed in two countries counts once, as it does in the table.
  const world = useQuery({ queryKey: ["world-sector-totals"], queryFn: sectorBreadths, enabled: !missing && !market, staleTime: HOUR });
  if (missing) return <NotFound />;

  const totals = market ? country : world;
  const lines: Breadth[] = market ? (country.data ?? []).filter((l) => l.sector === null) : world.data ?? [];
  const count = lines.reduce((sum, l) => sum + l.companies, 0);
  const name = market?.label;
  const faq = [
    { q: "Which companies are on the screener?", a: `${market ? `The largest listed in ${market.name}` : "The largest listed companies of 29 countries: 1,000 in the United States, 200 in each other large market and up to 100 in the rest"}, by market value. Very thinly traded shares and overseas copies of a company listed elsewhere are left out.` },
    { q: "Where do the figures come from?", a: "Prices, market values and valuations are from Yahoo Finance, collected after each country's exchange has closed. Return on equity, margins, debt and growth are worked out from each company's latest yearly accounts, and are blank until those have been read." },
    { q: "Why is a figure missing?", a: "A company that made a loss has no P/E, one that pays no dividend has no yield, and price to book is left out where the accounts are in a different currency from the share. A filter on a figure leaves out companies without it." },
    { q: "Are the results a recommendation?", a: "No. The screener only shows which companies fit the numbers you choose. It says nothing about whether a share suits you." },
  ];
  return (
    <WorldPage
      title={market ? `${name} stocks` : "Global stock screener"}
      seoTitle={market ? `${name} Stocks: Screener, Prices and P/E in Rupees` : "Global Stock Screener: Filter Companies in 29 Countries"}
      description={market
        ? `Filter and sort the largest companies listed in ${market.name} by size, P/E, dividend yield, return on equity, growth and debt, with prices in rupees.`
        : "Filter thousands of companies outside India by country, sector, size, P/E, dividend yield, return on equity, growth and debt. Free, with prices in rupees."}
      market={market}
      crumb={market ? "Companies" : "Screener"}
      state={stateOf(totals)}
      updatedAt={lines[0]?.as_of}
      stats={count > 0 && (
        <>
          <HeaderStat label="Companies" value={count.toLocaleString("en-IN")} />
          {market && <HeaderStat label="Worth together" value={bigDollars(lines[0].cap_usd)} />}
          <HeaderStat label="Prices to" value={shortDate(lines.map((l) => l.as_of).sort().at(-1)!)} />
        </>
      )}
      faq={faq}
    >
      <StockScreener key={market?.slug ?? "world"} market={market} />
      {market && <MarketDepth key={`${market.slug}-depth`} market={market} />}
    </WorldPage>
  );
}
