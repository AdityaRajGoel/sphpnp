import { Link } from "react-router-dom";
import { HeaderStat } from "@/components/PageHeader";
import { SectionHeading } from "@/components/markets/chart-kit";
import CountryName from "@/components/world/CountryName";
import FactsTable from "@/components/world/FactsTable";
import WorldPage from "@/components/world/WorldPage";
import { MINING, MetalCountries, tonnes, yearsLeft } from "@/components/world/supply/Metals";
import { instrumentPath, marketBySlug } from "@/lib/market-pages";
import { changeIn } from "@/lib/market-reports";
import { plain, signed } from "@/lib/world-instruments";

const COUNTRIES_SHOWN = 6;
const { metals, year } = MINING;
const india = metals.flatMap((m) => {
  const own = m.countries.find((c) => c.name === "India");
  return own?.now && m.world.now ? [{ ...m, own, share: (own.now / m.world.now) * 100 }] : [];
}).sort((a, b) => b.share - a.share);

/** /global-markets/commodities/mining - where seventeen metals and minerals come from. The figures are a yearly book, kept in the site itself. */
export default function MiningPage() {
  return (
    <WorldPage
      title="Where the world's metals come from"
      seoTitle="Gold, Copper and Lithium Production by Country"
      description={`Mine output of ${metals.length} metals and minerals in ${year} by country, from gold and copper to lithium and rare earths, with known reserves and India's share.`}
      market={marketBySlug("commodities")}
      crumb="Mining"
      state="ready"
      stats={<HeaderStat label="Figures for" value={year} />}
      source="Figures from the US Geological Survey's Mineral Commodity Summaries, a yearly book. The newest year is the survey's own estimate."
      faq={[
        { q: "What are reserves?", a: "Metal in known deposits that could be mined at a profit today. They grow when prices rise or new deposits are found, so the years they would last is a measure of what is known, not a date when a metal runs out." },
        { q: "Why does aluminium count smelters and not mines?", a: "Aluminium is made from bauxite, which is mined and shown on its own. The aluminium figure is what each country's smelters produced." },
        { q: "Why do some countries show Withheld?", a: "Where one or two companies do all the mining, publishing the total would reveal their figures, so the survey leaves it out." },
        { q: "Is recycled metal counted?", a: "No, only new metal from mines or, for aluminium, from smelters. For gold, recycled metal is about a quarter of a year's supply." },
      ]}
    >
      <FactsTable
        caption={`World output of metals and minerals, ${year}`} head="Metal" columns={["World output", "In a year", "Largest producer", "Its share", "Known reserves", "Years they would last"]}
        rows={metals.map((m) => {
          const top = m.countries[0];
          const left = yearsLeft(m.world);
          return {
            key: m.slug, name: <a href={`#${m.slug}`} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{m.name}</a>,
            cells: [tonnes(m.world.now), m.world.now === null ? "—" : signed(changeIn(m.world.now, m.world.before)), <CountryName key="top" name={top.name} />, plain(top.now !== null && m.world.now ? (top.now / m.world.now) * 100 : null, "%", 0), m.smelted ? "—" : tonnes(m.world.reserves), m.smelted || left === null ? "—" : plain(left, "", 0)],
          };
        })}
      />
      {india.length > 0 && (
        <section aria-labelledby="india" className="mt-12 scroll-mt-28">
          <SectionHeading id="india" title="What India mines" subtitle={`Its share of the world's output in ${year}, largest first.`} />
          <div className="mt-4 max-w-3xl">
            <FactsTable caption={`India's output of metals and minerals, ${year}`} head="Metal" columns={["India's output", "Share of the world", "In a year"]} rows={india.map((m) => ({ key: m.slug, name: m.name, share: m.share, cells: [tonnes(m.own.now), plain(m.share, "%"), signed(changeIn(m.own.now!, m.own.before))] }))} />
          </div>
        </section>
      )}
      <section aria-labelledby="by-metal" className="mt-12 scroll-mt-28">
        <SectionHeading id="by-metal" title="Metal by metal" subtitle="The largest producers of each." />
        <div className="mt-4 grid gap-x-6 gap-y-10 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
          {metals.map((m) => {
            const page = m.symbol && instrumentPath(m.symbol);
            return (
              <div key={m.slug} id={m.slug} className="scroll-mt-28">
                <h3 className="mb-3 flex items-baseline justify-between gap-3 text-base font-semibold">
                  {m.name}
                  {page && <Link to={page} className="inline-flex min-h-8 items-center text-sm font-medium text-secondary underline-offset-2 hover:underline">{`${m.name} price`}</Link>}
                </h3>
                <MetalCountries metal={m} limit={COUNTRIES_SHOWN} />
              </div>
            );
          })}
        </div>
      </section>
    </WorldPage>
  );
}
