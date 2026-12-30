import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import CountryName from "@/components/world/CountryName";
import FactsTable, { ReportNotice } from "@/components/world/FactsTable";
import { monthName } from "@/lib/market-reports";
import { getProducerReport, type OilCountry } from "@/lib/producers";
import { plain } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const SHOWN = 15;
const FLOWS = ["produced", "imported", "exported", "refined", "stocks"] as const;
type Flow = (typeof FLOWS)[number];

/** Flows are thousand barrels a day; stocks are a level, shown in millions of barrels. */
const figure = (flow: Flow, value: number | null) => (value === null ? "—" : flow === "stocks" ? plain(value / 1000, "", 1) : plain(value, "", 0));

function Cell({ country, flow }: { country: OilCountry; flow: Flow }) {
  const before = country.yearAgo[flow];
  return (
    <>
      {figure(flow, country.now[flow])}
      {before !== null && <span className="block text-xs font-normal text-muted-foreground">{`${figure(flow, before)} a year before`}</span>}
    </>
  );
}

const row = (c: OilCountry) => ({
  key: c.code,
  name: <><CountryName name={c.name} /><span className="block text-xs font-normal text-muted-foreground">{monthName(c.month)}</span></>,
  marked: c.code === "IN",
  values: FLOWS.map((f) => c.now[f]),
  cells: FLOWS.map((f) => <Cell key={f} country={c} flow={f} />),
});

/** Crude oil country by country, each in the newest month it has reported. Renders nothing until stored. */
export default function OilCountries() {
  const { data, isError } = useQuery({ queryKey: ["market-report", "oil-by-country"], queryFn: () => getProducerReport("oil-by-country"), staleTime: DAY });
  if (isError) return <div className="mt-12"><ReportNotice loading={false} /></div>;
  if (!data) return null;
  return (
    <section aria-labelledby="crude-by-country" className="mt-12 scroll-mt-28">
      <SectionHeading id="crude-by-country" title="Crude oil, country by country" subtitle="Thousand barrels a day; what is in store is in million barrels. Each country's newest month, with the same month a year before." />
      <div className="mt-4">
        <FactsTable caption="Crude oil by country" head="Country" columns={["Produced", "Imported", "Exported", "Refined", "In store"]} rows={data.countries.map(row)} limit={SHOWN} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        JODI Oil World Database: what each country reports about itself. Crude oil only, so these figures do not match the wider liquids above. A country with nothing sent for over 12 months is left out, so some large producers are missing. A dash means no figure.
      </p>
    </section>
  );
}
