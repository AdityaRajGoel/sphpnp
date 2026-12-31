import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import TrendChart from "@/components/economy/TrendChart";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import CountryName from "@/components/world/CountryName";
import FactsTable, { ReportNotice } from "@/components/world/FactsTable";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { OilFigures, OilProducers } from "@/components/world/supply/Oil";
import OilCountries from "@/components/world/supply/OilCountries";
import { marketBySlug } from "@/lib/market-pages";
import { changeIn, getReport, monthName, type OilSupply } from "@/lib/market-reports";
import { plain, signed } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const SHOWN = 15;
const barrels = (v: number) => `${plain(v, "", 1)} million barrels a day`;

function Trends({ oil }: { oil: OilSupply }) {
  const span = `${monthName(oil.trend[0].month)} to ${monthName(oil.month)}`;
  const rows = oil.trend.map((t) => ({ x: t.month, world: t.world, US: t.US, SA: t.SA, RS: t.RS }));
  return (
    <div className="mt-4 grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
      <Card className="p-4 sm:p-5">
        <h3 className="mb-3 text-sm font-semibold">The whole world</h3>
        <TrendChart data={rows} series={[{ key: "world", name: "World" }]} formatX={monthName} formatY={barrels} formatTick={(v) => plain(v, "", 0)} domain={["auto", "auto"]} label={`World oil supply, ${span}, in millions of barrels a day`} />
      </Card>
      <Card className="p-4 sm:p-5">
        <h3 className="mb-3 text-sm font-semibold">The three largest producers</h3>
        <TrendChart data={rows} series={[{ key: "US", name: "United States" }, { key: "SA", name: "Saudi Arabia" }, { key: "RS", name: "Russia" }]} formatX={monthName} formatY={barrels} formatTick={(v) => plain(v, "", 0)} label={`Oil supply of the United States, Saudi Arabia and Russia, ${span}`} />
      </Card>
    </div>
  );
}

function Report({ oil }: { oil: OilSupply }) {
  const { consumers, outages } = oil;
  return (
    <>
      <OilFigures oil={oil} />
      <section aria-labelledby="trend" className="mt-12 scroll-mt-28">
        <SectionHeading id="trend" title="Five years of supply" subtitle="Millions of barrels a day, month by month." />
        <Trends oil={oil} />
      </section>
      <div className="mt-12 grid gap-x-8 gap-y-12 lg:grid-cols-2 [&>*]:min-w-0">
        <section aria-labelledby="producers" className="scroll-mt-28">
          <SectionHeading id="producers" title="Who pumps it" subtitle="Crude oil and the liquids counted with it, such as those from natural gas." />
          <div className="mt-4"><OilProducers oil={oil} limit={SHOWN} /></div>
        </section>
        <div className="space-y-12">
          {consumers && (
            <section aria-labelledby="consumers" className="scroll-mt-28">
              <SectionHeading id="consumers" title="Who uses it" subtitle={`Average use through ${consumers.year}.`} />
              <div className="mt-4">
                <FactsTable
                  caption={`Oil use by country, ${consumers.year}`} head="Country" columns={["Million barrels a day", "Share", "In a year"]}
                  rows={consumers.rows.map((c) => {
                    const share = consumers.world ? (c.now / consumers.world.now) * 100 : null;
                    return { key: c.code, name: <CountryName name={c.name} />, marked: c.name === "India", share, cells: [plain(c.now, "", 2), plain(share, "%"), signed(changeIn(c.now, c.before))] };
                  })}
                />
              </div>
            </section>
          )}
          {outages && outages.rows.length > 0 && (
            <section aria-labelledby="outages" className="scroll-mt-28">
              <SectionHeading id="outages" title="Stopped by unplanned outages" subtitle={`Output lost to war, sanctions, strikes and breakdowns in ${monthName(outages.month)}.`} />
              <div className="mt-4">
                <FactsTable
                  caption={`Oil output lost to outages, ${monthName(outages.month)}`} head="Country" columns={["Million barrels a day", "A year before"]}
                  rows={outages.rows.map((r) => ({ key: r.code, name: <CountryName name={r.name} />, cells: [plain(r.now, "", 2), plain(r.yearAgo, "", 2)] }))}
                />
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

/** /global-markets/commodities/oil-supply - who pumps the world's oil, who uses it, what is out of action and what is in store. */
export default function OilSupplyPage() {
  const report = useQuery({ queryKey: ["market-report", "oil-supply"], queryFn: () => getReport("oil-supply"), staleTime: DAY });
  const oil = report.data;
  return (
    <WorldPage
      title="World oil supply and use"
      seoTitle="World Oil Production by Country, Demand and Stocks"
      description="Which countries pump and use the most oil, how that has changed in a year, what outages have stopped, and how much is in store, from US government figures."
      market={marketBySlug("commodities")}
      crumb="Oil supply"
      state={stateOf(report)}
      updatedAt={oil?.updated ?? undefined}
      stats={oil && <HeaderStat label={`World supply, ${monthName(oil.month)}`} value={barrels(oil.world.now)} />}
      source="Figures from the US Energy Information Administration's Short-Term Energy Outlook, which comes out once a month. Its forecasts are left out: only months it marks as past are shown. The country-by-country crude oil table is from the JODI Oil World Database."
      faq={[
        { q: "Why does this matter in India?", a: "India buys most of its crude oil from abroad and pays for it in dollars. When oil gets dearer, the import bill rises, and that weighs on the rupee, inflation and companies that use a lot of fuel." },
        { q: "Why are the figures a few months old?", a: "Countries report their output late. The page shows the last month the US agency treats as known for every producer, not its forecasts for the months after." },
        { q: "What is spare capacity?", a: "Output that OPEC members could start within 30 days and keep up for at least 90. When it is small, there is less to make up for a sudden loss of supply." },
        { q: "Why is Venezuela missing?", a: "The US agency does not give a past figure for it on its own in this report, only within a total." },
      ]}
    >
      {oil ? <Report oil={oil} /> : <ReportNotice loading={report.isLoading} />}
      <OilCountries />
      <p className="mt-8 text-sm text-muted-foreground">
        Prices: <Link to="/global-markets/commodities/brent-crude" className="underline underline-offset-4 hover:text-secondary">Brent crude</Link> and{" "}
        <Link to="/global-markets/commodities/wti-crude" className="underline underline-offset-4 hover:text-secondary">WTI crude</Link>.
      </p>
    </WorldPage>
  );
}
