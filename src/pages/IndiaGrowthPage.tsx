import IndiaPage, { MOSPI, percent } from "@/components/economy/India";
import TrendChart from "@/components/economy/TrendChart";
import { DataCard, Section } from "@/components/economy/parts";
import { CHART } from "@/components/markets/chart-kit";
import FactsTable from "@/components/world/FactsTable";
import Figures from "@/components/world/Figures";
import { quarterName } from "@/lib/market-reports";
import type { GrowthReport, SpendingKey } from "../../supabase/functions/_shared/india-economy";

const CRORE_IN_LAKH_CRORE = 1e5;
const lakhCrore = (crore: number): string => `₹${(crore / CRORE_IN_LAKH_CRORE).toLocaleString("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} lakh crore`;
const SPENDING: Record<SpendingKey, string> = { households: "Households", investment: "Buildings, machinery and other investment", government: "Government services", exports: "Exports", imports: "Imports" };
const FAQ_ITEMS = [
  { q: "What is GDP?", a: "The value of everything produced in the country in a period: goods, services and government work, each counted once." },
  { q: "Why are there two growth figures?", a: "One removes price rises and shows how much more was produced. The other, called nominal growth, includes them, so it is higher when prices rise." },
  { q: "Why does a quarter get compared with the same quarter a year before?", a: "Harvests, festivals and the monsoon fall in the same months each year. Comparing with the quarter just before would mostly show the season." },
  { q: "Why do the figures change later?", a: "The first estimate uses the data available after about two months. The ministry revises it as company accounts, tax records and surveys come in." },
];

function Report({ data }: { data: GrowthReport }) {
  const [now, before, yearAgo] = [data.quarters.at(-1)!, data.quarters.at(-2), data.quarters.at(-5)];
  const name = quarterName(data.period);
  const chart = data.quarters.map((q) => ({ x: q.period, real: q.real, size: q.size / CRORE_IN_LAKH_CRORE }));
  return (
    <>
      <Figures label="India's GDP growth" figures={[
        { label: `Growth, ${name}`, value: percent(now.real), note: "After removing price rises" },
        { label: "The quarter before", value: percent(before?.real) },
        { label: "The same quarter last year", value: percent(yearAgo?.real) },
        { label: "Growth with price rises", value: percent(now.nominal) },
        { label: "Produced in the quarter", value: lakhCrore(now.size) },
      ]} />
      <Section id="quarters" title="Quarter by quarter" subtitle="Each quarter against the same one a year before.">
        <div className="grid gap-5 lg:grid-cols-2">
          <DataCard title="Growth, price rises removed" source={MOSPI} asOf={name}><TrendChart kind="bar" data={chart.filter((q) => q.real !== null)} series={[{ key: "real", name: "Growth", color: CHART.primary }]} formatX={quarterName} formatY={(v) => percent(v)} label={`GDP growth by quarter, now ${percent(now.real)}`} zeroLine /></DataCard>
          <DataCard title="Size of the economy" measure="₹ lakh crore a quarter, at the prices of the day" source={MOSPI} asOf={name}><TrendChart data={chart} series={[{ key: "size", name: "GDP" }]} formatX={quarterName} formatY={(v) => lakhCrore(v * CRORE_IN_LAKH_CRORE)} formatTick={(v) => v.toFixed(0)} domain={["auto", "auto"]} label={`GDP by quarter, now ${lakhCrore(now.size)}`} /></DataCard>
        </div>
      </Section>
      <Section id="industries" title="Which industries grew" subtitle={`Growth in ${name}, price rises removed. The bar shows each one's share of all output.`}>
        <FactsTable
          caption={`Growth by industry, ${name}`} head="Industry" columns={["Share of output", "Growth", "The quarter before", "A year earlier"]}
          rows={data.industries.map((i) => ({ key: i.name, name: i.name, share: i.share, cells: [percent(i.share), percent(i.now), percent(i.before), percent(i.yearAgo)], values: [i.share, i.now, i.before, i.yearAgo] }))}
        />
      </Section>
      <Section id="spending" title="Who spent it" subtitle="Imports are taken away from the rest, so the shares do not add up to 100%.">
        <FactsTable
          caption={`Spending in ${name}`} head="Spending by" columns={["Amount", "Share of GDP", "Growth", "The quarter before"]}
          rows={data.spending.map((s) => ({ key: s.key, name: SPENDING[s.key], cells: [lakhCrore(s.size), percent(s.share), percent(s.now), percent(s.before)] }))}
        />
      </Section>
      {data.years.length > 0 && (
        <Section id="years" title="Full years" subtitle="Financial years run from April to March.">
          <FactsTable caption="GDP growth by financial year" head="Year" columns={["Growth", "With price rises"]} rows={data.years.map((y) => ({ key: y.year, name: <><span className="block">{y.year}</span><span className="block text-xs text-muted-foreground">{y.estimate}</span></>, cells: [percent(y.real), percent(y.nominal)] }))} />
        </Section>
      )}
    </>
  );
}

/** /economy/growth - GDP by quarter, industry and kind of spending. */
export default function IndiaGrowthPage() {
  return (
    <IndiaPage
      report="india-growth" path="/economy/growth" crumb="Growth" title="India's GDP growth"
      seoTitle="India GDP Growth by Quarter, Industry and Spending" seoDescription="India's latest quarterly GDP growth from the statistics ministry, with growth by industry, household, government and investment spending, exports and imports."
      description="How fast the economy is growing each quarter, which industries drive it and who is spending."
      faq={FAQ_ITEMS} ours="Shares and growth in spending are worked out by Rajat Finance from its figures and are not official statistics."
    >{(data) => <Report data={data} />}</IndiaPage>
  );
}
