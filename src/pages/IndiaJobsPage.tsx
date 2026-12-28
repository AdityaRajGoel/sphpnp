import IndiaPage, { MOSPI, percent } from "@/components/economy/India";
import TrendChart from "@/components/economy/TrendChart";
import { DataCard, Section } from "@/components/economy/parts";
import FactsTable from "@/components/world/FactsTable";
import Figures from "@/components/world/Figures";
import { monthName, quarterName } from "@/lib/market-reports";
import type { JobsReport } from "../../supabase/functions/_shared/india-economy";

const STATES_SHOWN = 12;
const FAQ_ITEMS = [
  { q: "Who counts as unemployed?", a: "Someone who did not work for even one hour in the week before the survey and was looking for work or ready to take it." },
  { q: "Why is the rate lower than people expect?", a: "Working a single hour in the week, or helping unpaid on a family farm or in a shop, counts as work. The rate says nothing about pay or hours." },
  { q: "What is the share working or looking for work?", a: "Everyone aged 15 and over who has a job or wants one, as a part of all people of that age. Students, retired people and those keeping house without looking for a job are not in it." },
  { q: "Where do the figures come from?", a: "The Periodic Labour Force Survey. Since April 2025 the ministry has published it every month." },
];

function Report({ data }: { data: JobsReport }) {
  const [now, before, taking] = [data.unemployment.at(-1)!, data.unemployment.at(-2), data.taking.at(-1)!];
  const month = monthName(data.period);
  const dated = <T extends { period: string }>(rows: T[]) => rows.map((r) => ({ ...r, x: r.period }));
  const quarter = quarterName(data.states.quarter);
  const chart = { formatX: monthName, formatY: (v: number) => percent(v), domain: ["auto", "auto"] as ["auto", "auto"] };
  return (
    <>
      <Figures label="Unemployment in India" figures={[
        { label: `Unemployed, ${month}`, value: percent(now.all), note: "Of those working or looking for work" },
        { label: "The month before", value: percent(before?.all) },
        { label: "In villages", value: percent(now.rural) },
        { label: "In towns and cities", value: percent(now.urban) },
        { label: "Aged 15 to 29", value: percent(now.young) },
      ]} />
      <Section id="months" title="Month by month" subtitle="People aged 15 and over.">
        <div className="grid gap-5 lg:grid-cols-2">
          <DataCard title="Unemployed in villages and towns" source={MOSPI} asOf={month}><TrendChart data={dated(data.unemployment)} series={[{ key: "urban", name: "Towns and cities" }, { key: "all", name: "All India" }, { key: "rural", name: "Villages" }]} label={`Unemployment by month, now ${percent(now.all)}`} {...chart} /></DataCard>
          <DataCard title="Working or looking for work" measure="Share of all people aged 15 and over" source={MOSPI} asOf={month}><TrendChart data={dated(data.taking)} series={[{ key: "men", name: "Men" }, { key: "all", name: "Everyone" }, { key: "women", name: "Women" }]} label={`People working or looking for work, now ${percent(taking.all)}`} {...chart} /></DataCard>
        </div>
      </Section>
      <Section id="people" title="Men, women and the young" subtitle={`${month} beside the first month of the monthly survey.`}>
        <FactsTable
          caption={`Unemployment by group, ${month}`} head="Group" columns={[month, monthName(data.unemployment[0].period)]}
          rows={([["Men", "men"], ["Women", "women"], ["Aged 15 to 29", "young"], ["Everyone aged 15 and over", "all"]] as const).map(([label, key]) => ({ key, name: label, cells: [percent(now[key]), percent(data.unemployment[0][key])] }))}
        />
      </Section>
      <Section id="states" title="State by state" subtitle="States are published once a quarter. The smallest are left out by the ministry because too few people are asked there.">
        <FactsTable
          caption={`Unemployment by state, ${quarter}`} head="State" columns={data.states.before ? [quarter, quarterName(data.states.before)] : [quarter]} limit={STATES_SHOWN}
          rows={data.states.rows.map((s) => ({ key: s.name, name: s.name, cells: data.states.before ? [percent(s.now), percent(s.before)] : [percent(s.now)], values: data.states.before ? [s.now, s.before] : [s.now] }))}
        />
      </Section>
    </>
  );
}

/** /economy/jobs - the monthly labour force survey: unemployment by place, sex, age and state. */
export default function IndiaJobsPage() {
  return (
    <IndiaPage
      report="india-jobs" path="/economy/jobs" crumb="Jobs" title="Unemployment in India"
      seoTitle="India Unemployment Rate This Month, by State and Age" seoDescription="India's monthly unemployment rate from the official labour force survey: villages and towns, men and women, young people, and every large state."
      description="How many people who want work cannot find it, from the ministry's monthly survey."
      faq={FAQ_ITEMS} ours="The figures are shown as published."
    >{(data) => <Report data={data} />}</IndiaPage>
  );
}
