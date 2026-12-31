import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import TrendChart from "@/components/economy/TrendChart";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import CountryName from "@/components/world/CountryName";
import FactsTable from "@/components/world/FactsTable";
import { monthName } from "@/lib/market-reports";
import { getProducerReport, type CropCountries } from "@/lib/producers";
import { plain } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const COUNTRIES_SHOWN = 8;
const MEASURES = [
  { key: "production", label: "Grown" }, { key: "use", label: "Used" }, { key: "imports", label: "Imported" }, { key: "exports", label: "Exported" }, { key: "stocks", label: "Left at the season's end" },
] as const;
const amount = (v: number | null | undefined) => plain(v, "", 2);
const place = (rank: number | null) => (rank === null ? "—" : `No. ${rank}`);

/** Every crop on one line, with India's place among countries in the newest season. */
function Places({ crops }: { crops: CropCountries[] }) {
  return (
    <FactsTable
      caption="India's place in each crop" head="Crop" columns={["India grows", "As a grower", "As a user", "As a buyer", "As a seller"]}
      rows={crops.map((c) => ({
        key: c.slug,
        name: <>{c.name}<span className="block text-xs font-normal text-muted-foreground">{`${c.seasons.at(-1)}, ${c.unit}`}</span></>,
        cells: [amount(c.india?.production.at(-1)), place(c.ranks.production), place(c.ranks.use), place(c.ranks.imports), place(c.ranks.exports)],
      }))}
    />
  );
}

function Seasons({ crop }: { crop: CropCountries }) {
  const sides = [{ head: "World", figures: crop.world }, ...(crop.india ? [{ head: "India", figures: crop.india }] : [])];
  return (
    <div className="space-y-4">
      {sides.map(({ head, figures }) => (
        <FactsTable
          key={head} caption={`${crop.name} in ${head === "World" ? "the world" : head}, ${crop.unit}`} captionShown head="Season" columns={crop.seasons} stack
          rows={MEASURES.map((m) => ({ key: m.key, name: m.label, cells: figures[m.key].map(amount) }))}
        />
      ))}
    </div>
  );
}

function Crop({ crop }: { crop: CropCountries }) {
  const rows = crop.seasons.map((season, i) => ({ x: season, grown: crop.india?.production[i] ?? null, used: crop.india?.use[i] ?? null }));
  return (
    <div className="mt-4 grid gap-5 xl:grid-cols-2 [&>*]:min-w-0">
      <Seasons crop={crop} />
      <div className="space-y-4">
        {crop.india && rows.length > 1 && (
          <Card className="p-4 sm:p-5">
            <h3 className="mb-3 text-sm font-semibold">{`${crop.name} in India, ${crop.unit}`}</h3>
            <TrendChart data={rows} kind="bar" series={[{ key: "grown", name: "Grown" }, { key: "used", name: "Used" }]} formatX={(x) => x} formatY={amount} label={`${crop.name} grown and used in India, ${crop.seasons[0]} to ${crop.seasons.at(-1)}, in ${crop.unit}`} />
          </Card>
        )}
        <FactsTable
          caption={`${crop.name} by country, ${crop.seasons.at(-1)}, ${crop.unit}`} captionShown head="Country" columns={["Grown", "Used", "Exported", "Imported", "Left over"]} limit={COUNTRIES_SHOWN}
          rows={crop.countries.map((c) => ({ key: c.name, name: <CountryName name={c.name} />, marked: c.name === "India", cells: [c.production, c.use, c.exports, c.imports, c.stocks].map(amount) }))}
        />
      </div>
    </div>
  );
}

/** Crops India grows or buys that the report above leaves out. Not shown at all until there are figures. */
export default function IndiaCrops() {
  const { data } = useQuery({ queryKey: ["market-report", "crops-by-country"], queryFn: () => getProducerReport("crops-by-country"), staleTime: DAY });
  const [chosen, setChosen] = useState<string | null>(null);
  if (!data) return null;
  const crop = data.crops.find((c) => c.slug === chosen) ?? data.crops[0];
  return (
    <section aria-labelledby="india-crops" className="mt-12 scroll-mt-28">
      <SectionHeading id="india-crops" title="More crops that matter to India" subtitle="The newest season is a forecast that changes as the harvest comes in." />
      <div className="mt-4"><Places crops={data.crops} /></div>
      <div role="group" aria-label="Choose a crop" className="mt-6 flex flex-wrap gap-2">
        {data.crops.map((c) => (
          <button key={c.slug} type="button" aria-pressed={c.slug === crop.slug} onClick={() => setChosen(c.slug)}
            className={`inline-flex min-h-11 items-center rounded-md border px-3 text-sm md:min-h-9 ${c.slug === crop.slug ? "border-secondary bg-muted font-semibold" : "hover:border-secondary/50"}`}>
            {c.name}
          </button>
        ))}
      </div>
      <Crop crop={crop} />
      <p className="mt-2 text-xs text-muted-foreground">
        {`USDA Foreign Agricultural Service, PSD, as of ${monthName(data.released)}. World figures add up every country listed; the European Union counts as one. Each country's season starts with its own harvest.`}
      </p>
    </section>
  );
}
