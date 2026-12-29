import { SectionHeading } from "@/components/markets/chart-kit";
import CalendarYears, { ownYears, rupeeYears } from "@/components/world/CalendarYears";
import LakhGrowth from "@/components/world/LakhGrowth";
import LongReturns, { type ReturnsLine } from "@/components/world/LongReturns";
import type { Instrument } from "@/lib/market-pages";
import { headingOf } from "@/lib/instrument-copy";
import { shortDate } from "@/lib/market-data";
import { NIFTY, type Benchmark, type GrowthLine, type LongStats } from "@/lib/world-instruments";

/** What Yahoo calls hundredths of a currency, in words. */
const HUNDREDTHS: Record<string, string> = { GBp: "GBP", USX: "US cents" };
const inWords = (currency: string | null) => (currency && currency !== "INR" ? ` in ${HUNDREDTHS[currency] ?? currency.toUpperCase()}` : "");

/** Returns, calendar years and what ₹1 lakh became, beside the market's own index and the Nifty 50. */
export default function Performance({ instrument, stats, benchmarks }: { instrument: Instrument; stats: LongStats; benchmarks: Benchmark[] }) {
  const name = headingOf(instrument);
  const kind = instrument.item.kind ?? "price";
  const points = kind === "yield";
  const neutral = kind !== "price" && kind !== "index";
  const nifty = benchmarks.find((b) => b.symbol === NIFTY);
  const home = benchmarks.find((b) => b.symbol !== NIFTY && b.symbol === stats.risk.home?.symbol);
  const hasRupees = stats.inr !== null;

  const lines: ReturnsLine[] = neutral
    ? [{ name, returns: stats.returns, own: true }]
    : [
        { name: hasRupees ? `${name}${inWords(stats.currency)}` : name, returns: stats.returns, own: true },
        ...(hasRupees ? [{ name: `${name} in rupees`, returns: stats.inr, own: true }] : []),
        ...(home ? [{ name: home.name, returns: home.returns }] : []),
        ...(nifty ? [{ name: "Nifty 50", returns: nifty.returns }] : []),
      ];
  const columns = [
    { name: hasRupees ? "Own currency" : name, values: ownYears(stats.years) },
    ...(hasRupees ? [{ name: "In rupees", values: rupeeYears(stats.years) }] : []),
    ...(!neutral && nifty ? [{ name: "Nifty 50", values: ownYears(nifty.years) }] : []),
  ];
  // Markets close at different hours and on different holidays, so the newest prices are not of one day.
  const others = neutral ? [] : [home, nifty].filter((b): b is Benchmark => Boolean(b?.as_of));
  // A currency has the series too, for comparing assets, but holding cash is not an investment to chart here.
  const growth: GrowthLine[] = stats.growth && stats.inr ? [{ name, growth: stats.growth }, ...(nifty?.growth ? [{ name: "Nifty 50", growth: nifty.growth }] : [])] : [];

  return (
    <>
      <section aria-labelledby="returns" className="mt-12 scroll-mt-28">
        <SectionHeading id="returns" title={points || neutral ? "How it has moved" : "Returns"} subtitle={hasRupees ? "In rupees, the currency's own move is counted too." : undefined} />
        <div className="mt-4"><LongReturns caption={`${name}, change over one month to ten years`} lines={lines} points={points} neutral={neutral} /></div>
        <p className="mt-2 text-xs text-muted-foreground">{`Prices to ${shortDate(stats.as_of)}.`}{others.map((b) => <span key={b.symbol}> {`${b.name} to ${shortDate(b.as_of!)}.`}</span>)}</p>
      </section>
      {stats.years.length > 1 && (
        <div className={`mt-12 grid gap-x-8 gap-y-12 [&>*]:min-w-0 ${growth.length > 0 ? "lg:grid-cols-[1fr_1.35fr]" : ""}`}>
          <section aria-labelledby="years" className="scroll-mt-28">
            <SectionHeading id="years" title="Year by year" />
            <div className="mt-4"><CalendarYears caption={`${name}, change in each calendar year`} columns={columns} points={points} neutral={neutral} /></div>
          </section>
          {growth.length > 0 && (
            <section aria-labelledby="growth" className="scroll-mt-28">
              <SectionHeading id="growth" title="What ₹1 lakh became" />
              <div className="mt-4"><LakhGrowth lines={growth} /></div>
            </section>
          )}
        </div>
      )}
    </>
  );
}
