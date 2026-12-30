import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import CountryEconomy from "@/components/world/CountryEconomy";
import CurrencyConverter from "@/components/world/CurrencyConverter";
import MonthlyEconomy from "@/components/world/MonthlyEconomy";
import { CountryRates } from "@/components/world/InterestRates";
import UsDebt from "@/components/world/UsDebt";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { SectionHeading } from "@/components/markets/chart-kit";
import MarketChart from "@/components/world/MarketChart";
import { getInstrument } from "@/lib/world-instruments";
import { countryFigures, instrumentOf, marketBySlug } from "@/lib/market-pages";
import NotFound from "@/pages/NotFound";

const DAY = 24 * 60 * 60_000;

/** /global-markets/:market/economy - growth, prices, interest rates and the currency, each beside India's. */
export default function MarketEconomyPage() {
  const market = marketBySlug(useParams().market);
  const code = market?.worldBank;
  const figures = useQuery({ queryKey: ["country-figures", code], queryFn: () => countryFigures(code!), enabled: !!code, staleTime: DAY });
  const pair = market?.currency ? instrumentOf(`${market.currency}INR=X`) ?? (market.currency === "USD" ? instrumentOf("INR=X") : null) : null;
  const rate = useQuery({ queryKey: ["world-instrument", pair?.item.symbol], queryFn: () => getInstrument(pair!.item.symbol), enabled: !!pair, staleTime: DAY });
  if (!market || !code) return <NotFound />;
  const place = market.slug === "europe" ? "the euro area" : market.name;
  const row = rate.data?.stats?.row;
  return (
    <WorldPage
      title={`The economy of ${place}`}
      seoTitle={`${market.label} Economy: GDP, Inflation and Interest Rates`}
      description={`Growth, inflation, unemployment, trade and interest rates in ${place} beside India's, and what its currency did against the rupee over ten years.`}
      market={market}
      crumb="Economy"
      state={stateOf(figures)}
    >
      <div className="[&>section:first-child]:mt-0">
        <CountryEconomy market={market} />
        <MonthlyEconomy key={code} code={code} place={market.slug === "europe" ? "Euro area" : market.label} />
        <CountryRates market={market} />
        {code === "USA" && <UsDebt />}
      </div>
      {market.currency && (
        <div className="mt-12 grid gap-8 lg:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
          {row && (
            <section aria-labelledby="currency" className="scroll-mt-28">
              <SectionHeading id="currency" title={`${market.currency} in rupees`} subtitle="A dearer currency adds to what an Indian investor earned there; a cheaper one takes away." />
              <div className="mt-4"><MarketChart key={row.symbol} rows={[row]} /></div>
            </section>
          )}
          <section aria-labelledby="converter" className="scroll-mt-28">
            <SectionHeading id="converter" title={`Convert ${market.currency} to rupees`} subtitle="Or any other pair, at live rates." />
            <div className="mt-4"><CurrencyConverter key={market.currency} from={market.currency} /></div>
          </section>
        </div>
      )}
    </WorldPage>
  );
}
