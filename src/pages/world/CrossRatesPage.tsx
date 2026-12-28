import { Link } from "react-router-dom";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import CurrencyConverter from "@/components/world/CurrencyConverter";
import FactsTable, { ReportNotice, type FactRow } from "@/components/world/FactsTable";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { useLiveRates } from "@/hooks/use-live-rates";
import { CURRENCIES, convert, instrumentPath, marketBySlug, type LiveRates } from "@/lib/market-pages";
import { changeIn } from "@/lib/market-reports";
import { isPrerender } from "@/lib/prerender";
import { signed } from "@/lib/world-instruments";

const GRID = ["INR", "USD", "EUR", "GBP", "JPY", "AED", "SGD", "CNY", "AUD", "CAD", "CHF"];
const INR = "INR";
/** Four figures that mean something, whatever the size of the rate. */
const rate = (v: number | null): string => {
  if (v === null) return "—";
  const digits = v >= 100 ? 2 : v >= 1 ? 4 : v >= 0.01 ? 5 : 7;
  return v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
};
type Rates = LiveRates["rates"];
/** The day's change in what one unit costs in rupees. */
function dayChange(rates: Rates, code: string): number | null {
  const [now, rupee] = [rates[code], rates[INR]];
  if (!now?.previous || !rupee?.previous) return null;
  return changeIn(rupee.per_usd / now.per_usd, rupee.previous / now.previous);
}

function Grid({ rates }: { rates: Rates }) {
  return (
    <Card tabIndex={0} role="region" aria-label="Cross rates" className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <caption className="sr-only">What one unit of each currency on the left buys of each currency along the top</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr><th scope="col" className="sticky left-0 z-10 bg-card px-4 py-2.5 text-left font-medium sm:whitespace-nowrap">One unit of</th>{GRID.map((c) => <th key={c} scope="col" className="px-3 py-2.5 text-right font-medium">{c}</th>)}</tr>
        </thead>
        <tbody>
          {GRID.map((from) => (
            <tr key={from} className="border-t">
              <th scope="row" className="sticky left-0 z-10 bg-card px-4 py-2 text-left font-semibold">{from}</th>
              {GRID.map((to) => <td key={to} className={`whitespace-nowrap px-3 py-2 text-right tabular-nums ${from === to ? "text-muted-foreground" : ""}`}>{from === to ? "1" : rate(convert(1, from, to, rates))}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** /global-markets/currencies/cross-rates - every major currency in every other, and 39 currencies in rupees, at live rates. */
export default function CrossRatesPage() {
  const live = useLiveRates();
  const rates = live.data?.rates;
  const rows = !rates ? [] : CURRENCIES.filter((c) => c.code !== INR).map((c): FactRow => {
    const page = instrumentPath(c.code === "USD" ? "INR=X" : `${c.code}INR=X`);
    const [one, back, day] = [convert(1, c.code, INR, rates), convert(100, INR, c.code, rates), dayChange(rates, c.code)];
    return {
      key: c.code,
      name: <>{page ? <Link to={page} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{c.name}</Link> : c.name}<span className="ml-1.5 text-xs text-muted-foreground">{c.code}</span></>,
      cells: [one === null ? "—" : `₹${rate(one)}`, rate(back), signed(day, "%", 2)], values: [one, back, day],
    };
  });
  return (
    <WorldPage
      title="Currency cross rates"
      seoTitle="Currency Cross Rates: 39 Currencies in Rupees, Live"
      description="Eleven major currencies priced in each other, and 39 currencies in rupees with the day's change, at live rates."
      market={marketBySlug("currencies")}
      crumb="Cross rates"
      state={isPrerender() ? "ready" : stateOf(live)}
      source="Rates from Yahoo Finance, refreshed every minute while the page is open."
      faq={[
        { q: "Will my bank give me these rates?", a: "No. These are the middle of the market, where banks deal with each other. A bank, card or money changer adds its margin, which can be from under 1% to over 5%, and sometimes a fee." },
        { q: "What is a cross rate?", a: "The price of one currency in another worked out from what each costs in US dollars, because most currency trading goes through the dollar." },
        { q: "What does a plus in the day's change mean?", a: "The currency costs more rupees than at the last close, so the rupee has weakened against it." },
      ]}
    >
      {rates ? (
        <>
          <section aria-labelledby="grid" className="scroll-mt-28">
            <SectionHeading id="grid" title="Major currencies in each other" subtitle="Read across: what one unit of the currency on the left buys." />
            <div className="mt-4"><Grid rates={rates} /></div>
          </section>
          <section aria-labelledby="rupees" className="mt-12 scroll-mt-28">
            <SectionHeading id="rupees" title="39 currencies in rupees" subtitle="Tap a heading to sort." />
            <div className="mt-4 max-w-4xl"><FactsTable caption="Currencies in rupees" head="Currency" columns={["One unit costs", "₹100 buys", "Today"]} rows={rows} /></div>
          </section>
        </>
      ) : <ReportNotice loading={live.isLoading || isPrerender()} />}
      <section aria-labelledby="converter" className="mt-12 scroll-mt-28">
        <SectionHeading id="converter" title="Convert an amount" />
        <div className="mt-4 max-w-3xl"><CurrencyConverter /></div>
      </section>
    </WorldPage>
  );
}
