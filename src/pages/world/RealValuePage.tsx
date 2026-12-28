import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import TrendChart from "@/components/economy/TrendChart";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import FactsTable, { ReportNotice, type FactRow } from "@/components/world/FactsTable";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { marketBySlug } from "@/lib/market-pages";
import { INDIA, getRealRates, monthName, realRates, realSeries } from "@/lib/market-reports";
import { plain, signed } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const START_WITH = "USA";

/** /global-markets/currencies/real-value - what each currency is worth against its trading partners once inflation is taken out. */
export default function RealValuePage() {
  const found = useQuery({ queryKey: ["real-rates"], queryFn: getRealRates, staleTime: DAY });
  const points = useMemo(() => found.data ?? [], [found.data]);
  const rates = useMemo(() => realRates(points), [points]);
  const [picked, setPicked] = useState(START_WITH);
  const india = rates.find((r) => r.code === INDIA);
  const other = rates.find((r) => r.code === picked);
  const chart = useMemo(() => {
    const beside = new Map(realSeries(points, picked).map((p) => [p.period, p.value]));
    return realSeries(points, INDIA).map((p) => ({ x: p.period, india: p.value, other: beside.get(p.period) ?? null }));
  }, [points, picked]);
  const rows = [...rates].sort((a, b) => b.average - a.average).map((r): FactRow => ({
    key: r.code, marked: r.code === INDIA,
    name: <Link to={r.href} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{r.label}</Link>,
    cells: [plain(r.value), signed(r.year), signed(r.fiveYears), signed(r.average), monthName(r.period)], values: [r.value, r.year, r.fiveYears, r.average, Date.parse(r.period)],
  }));
  return (
    <WorldPage
      title="What currencies are really worth"
      seoTitle="Real Effective Exchange Rate (REER): Rupee and 24 Others"
      description="The real effective exchange rate of the rupee and other currencies: their value against trading partners after inflation, beside their own ten-year average."
      market={marketBySlug("currencies")}
      crumb="Real value"
      state={found.isLoading ? "loading" : rates.length > 0 ? "ready" : "failed"}
      stats={india && <HeaderStat label={`Rupee, ${monthName(india.period)}`} value={`${plain(india.value)} (2015 = 100)`} />}
      source="Figures from the OECD, Key Short-Term Economic Indicators, CC BY 4.0, once a month."
      faq={[
        { q: "What is a real effective exchange rate?", a: "The value of a currency against all the countries it trades with, weighted by how much, after taking out the difference in inflation. If the rupee falls 4% while Indian prices rise 4% more than abroad, its real value has not changed." },
        { q: "Does a figure above 100 mean a currency is overvalued?", a: "Not by itself. 100 is only its level in 2015. A country whose businesses become more productive can carry a higher real rate for good." },
        { q: "Who gains when it falls?", a: "Exporters, whose goods become cheaper abroad after inflation. People who buy imports, study or travel abroad pay more." },
        { q: "Is this the RBI's figure?", a: "No. The RBI publishes its own, against 40 currencies and with other weights, so its level differs. The direction is usually the same." },
      ]}
    >
      {rates.length > 0 ? (
        <>
          {india && (
            <section aria-labelledby="chart" className="scroll-mt-28">
              <SectionHeading id="chart" title="The rupee beside another currency" subtitle="Value against trading partners after inflation. 2015 = 100." />
              <Card className="mt-4 p-4 sm:p-5">
                <label className="mb-4 flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">Beside</span>
                  <select value={picked} onChange={(e) => setPicked(e.target.value)} className="h-11 rounded-md border border-input bg-background px-2 text-sm font-medium md:h-9">
                    {rates.filter((r) => r.code !== INDIA).sort((a, b) => a.label.localeCompare(b.label)).map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
                  </select>
                </label>
                <TrendChart data={chart} series={[{ key: "india", name: "India" }, { key: "other", name: other?.label ?? picked }]} formatX={monthName} formatY={(v) => plain(v)} formatTick={(v) => plain(v, "", 0)} domain={["auto", "auto"]} height={280} label={`Real exchange rates of India and ${other?.label ?? picked} since ${monthName(chart[0].x)}`} />
              </Card>
            </section>
          )}
          <section aria-labelledby="table" className="mt-12 scroll-mt-28">
            <SectionHeading id="table" title="Each currency against its own past" subtitle="Furthest above its average since 2016 first. Tap a heading to sort." />
            <div className="mt-4"><FactsTable caption="Real effective exchange rates" head="Country" columns={["Index, 2015 = 100", "In a year", "In five years", "Against its average since 2016", "Month"]} rows={rows} /></div>
          </section>
        </>
      ) : <ReportNotice loading={found.isLoading} />}
    </WorldPage>
  );
}
