import IndiaPage, { percent } from "@/components/economy/India";
import { Section } from "@/components/economy/parts";
import FactsTable, { type FactRow } from "@/components/world/FactsTable";
import Figures from "@/components/world/Figures";
import { monthName } from "@/lib/market-reports";
import type { PricesReport } from "../../supabase/functions/_shared/india-economy";

const STATES_SHOWN = 12;
const DIGITS = 2;
const pct = (value: number | null) => percent(value, DIGITS);
const FAQ_ITEMS = [
  { q: "What does 6% inflation mean?", a: "The same basket of goods and services costs 6% more than in the same month a year earlier." },
  { q: "What is the difference between retail and wholesale inflation?", a: "Retail inflation follows what households pay, services included. Wholesale inflation follows prices between businesses, with more weight on fuel, metals and chemicals, so it moves more." },
  { q: "Which one does the RBI follow?", a: "Retail inflation. Its target is 4%, with room from 2% to 6%." },
  { q: "Why does my own spending feel dearer than the figure?", a: "The basket is an average household's. If more of your money goes on food, rent or school fees than the average, your own rise is different." },
];
const changes = (items: PricesReport["rises"]): FactRow[] => items.map((i) => ({ key: i.name, name: i.name, cells: [pct(i.change)] }));

function Extremes({ rises, falls, where }: { rises: PricesReport["rises"]; falls: PricesReport["falls"]; where: string }) {
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      {rises.length > 0 && <FactsTable caption={`Dearer ${where}`} captionShown head="Item" columns={["In a year"]} rows={changes(rises)} />}
      {falls.length > 0 && <FactsTable caption={`Cheaper ${where}`} captionShown head="Item" columns={["In a year"]} rows={changes(falls)} />}
    </div>
  );
}

function Report({ data }: { data: PricesReport }) {
  const { headline, wholesale } = data;
  const [name, wholesaleName] = [monthName(data.period), monthName(wholesale.period)];
  const majors = wholesale.groups.filter((g) => g.parent === null);
  const groups = majors.flatMap((m) => [m, ...wholesale.groups.filter((g) => g.parent === m.name).sort((a, b) => b.change - a.change)]);
  return (
    <>
      <Figures label="Inflation in India" figures={[
        { label: `Retail prices, ${name}`, value: pct(headline.all), note: "Against a year earlier" },
        { label: "The month before", value: pct(headline.before) },
        { label: "In villages", value: pct(headline.rural) },
        { label: "In towns and cities", value: pct(headline.urban) },
        { label: `Wholesale prices, ${wholesaleName}`, value: pct(wholesale.all) },
      ]} />
      <Section id="kinds" title="By kind of spending" subtitle={`Retail prices in ${name} against a year earlier.`}>
        <FactsTable caption={`Retail inflation by kind of spending, ${name}`} head="Kind of spending" columns={[name, "The month before"]} rows={data.divisions.map((d) => ({ key: d.name, name: d.name, cells: [pct(d.now), pct(d.before)], values: [d.now, d.before] }))} />
      </Section>
      <Section id="items" title="What changed most" subtitle={`The largest rises and falls among about 350 things households buy, ${name} against a year earlier.`}>
        <Extremes rises={data.rises} falls={data.falls} where="for households" />
      </Section>
      <Section id="states" title="State by state" subtitle="Retail inflation, villages and towns together.">
        <FactsTable caption={`Retail inflation by state, ${name}`} head="State" columns={[name, "The month before"]} limit={STATES_SHOWN} rows={data.states.map((s) => ({ key: s.name, name: s.name, cells: [pct(s.now), pct(s.before)], values: [s.now, s.before] }))} />
      </Section>
      <Section id="wholesale" title="Wholesale prices" subtitle={`Prices between businesses, ${wholesaleName} against a year earlier. Shaded rows are the three main groups.`}>
        <div className="space-y-5">
          <FactsTable caption={`Wholesale inflation by group, ${wholesaleName}`} head="Group" columns={["In a year"]} rows={groups.map((g) => ({ key: g.name, name: g.name, marked: g.parent === null, cells: [pct(g.change)] }))} />
          <Extremes rises={wholesale.rises} falls={wholesale.falls} where="at wholesale" />
        </div>
      </Section>
    </>
  );
}

/** /economy/inflation - retail prices by kind, item and state, and wholesale prices by group and item. */
export default function IndiaInflationPage() {
  return (
    <IndiaPage
      report="india-prices" path="/economy/inflation" crumb="Inflation" title="Inflation in India"
      seoTitle="India Inflation This Month: Food, Items, States, Wholesale" seoDescription="India's retail and wholesale inflation from the statistics ministry: food, fuel, housing and transport, the items that rose and fell most, and every state."
      description="What is getting dearer and what is getting cheaper: by kind of spending, by item and by state."
      faq={FAQ_ITEMS} ours="Changes in wholesale prices are worked out by Rajat Finance from its index and are not official statistics."
    >{(data) => <Report data={data} />}</IndiaPage>
  );
}
