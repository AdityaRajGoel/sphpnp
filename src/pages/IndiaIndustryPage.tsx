import IndiaPage, { MOSPI, percent } from "@/components/economy/India";
import TrendChart from "@/components/economy/TrendChart";
import { DataCard, Section } from "@/components/economy/parts";
import { CHART } from "@/components/markets/chart-kit";
import FactsTable from "@/components/world/FactsTable";
import Figures from "@/components/world/Figures";
import { monthName } from "@/lib/market-reports";
import type { IndustryReport } from "../../supabase/functions/_shared/india-economy";

const MONTHS_SHOWN = 24;
const FAQ_ITEMS = [
  { q: "What is the index of industrial production?", a: "A monthly count of how much factories, mines and power stations produce, by quantity. The average of 2022-23 is set at 100, so 118 means 18% more than then." },
  { q: "Why do some months jump?", a: "Festivals move between October and November, and factories close for them. Reading two or three months together gives a steadier picture." },
  { q: "What are capital goods?", a: "Machines and equipment bought to make other things. Rising output usually means companies are investing." },
];

function Output({ caption, head, rows, month }: { caption: string; head: string; rows: IndustryReport["sectors"]; month: string }) {
  return <FactsTable caption={`${caption}, ${month}`} head={head} columns={[month, "The month before", "Index"]} rows={rows.map((r) => ({ key: r.name, name: r.name, cells: [percent(r.now), percent(r.before), r.index.toFixed(1)], values: [r.now, r.before, r.index] }))} />;
}

function Report({ data }: { data: IndustryReport }) {
  const month = monthName(data.period);
  const chart = data.history.slice(-MONTHS_SHOWN).map((h) => ({ x: h.period, general: h.general, manufacturing: h.manufacturing, mining: h.mining, power: h.power }));
  const formats = { formatX: monthName, formatY: (v: number) => percent(v), zeroLine: true };
  return (
    <>
      <Figures label="Industrial output" figures={[
        { label: `All industry, ${month}`, value: percent(data.general.now), note: "Against a year earlier" },
        { label: "The month before", value: percent(data.general.before) },
        ...data.sectors.slice(0, 3).map((s) => ({ label: s.name, value: percent(s.now) })),
      ]} />
      <Section id="months" title="Month by month" subtitle="Each month against the same one a year before.">
        <div className="grid gap-5 lg:grid-cols-2">
          <DataCard title="All industry" source={MOSPI} asOf={month}><TrendChart kind="bar" data={chart} series={[{ key: "general", name: "All industry", color: CHART.primary }]} label={`Growth in industrial output by month, now ${percent(data.general.now)}`} {...formats} /></DataCard>
          <DataCard title="Factories, mines and power" source={MOSPI} asOf={month}><TrendChart data={chart} series={[{ key: "manufacturing", name: "Factories" }, { key: "mining", name: "Mines" }, { key: "power", name: "Electricity and gas" }]} label="Growth in the output of factories, mines and power stations by month" {...formats} /></DataCard>
        </div>
      </Section>
      <Section id="goods" title="What kind of goods" subtitle="The same output, sorted by what it is used for.">
        <Output caption="Output by kind of goods" head="Goods" rows={data.uses} month={month} />
      </Section>
      <Section id="industries" title="Factories, industry by industry" subtitle={`Fastest growing first, ${month} against a year earlier.`}>
        <Output caption="Factory output by industry" head="Industry" rows={data.industries} month={month} />
      </Section>
    </>
  );
}

/** /economy/industry - the index of industrial production by month, kind of goods and industry. */
export default function IndiaIndustryPage() {
  return (
    <IndiaPage
      report="india-industry" path="/economy/industry" crumb="Industry" title="India's industrial output"
      seoTitle="India Industrial Production (IIP) by Month and Industry" seoDescription="India's index of industrial production from the statistics ministry: growth in factories, mining and power each month, by kind of goods and for 23 industries."
      description="How much factories, mines and power stations produce each month, and which industries are growing."
      faq={FAQ_ITEMS} ours="The figures are shown as published; the order is ours."
    >{(data) => <Report data={data} />}</IndiaPage>
  );
}
