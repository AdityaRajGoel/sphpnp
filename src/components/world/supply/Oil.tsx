import CountryName from "@/components/world/CountryName";
import FactsTable from "@/components/world/FactsTable";
import Figures from "@/components/world/Figures";
import { changeIn, monthName, type OilSupply } from "@/lib/market-reports";
import { plain, signed } from "@/lib/world-instruments";

const inAYear = (now: number, before: number | null) => (before ? `${signed(changeIn(now, before))} in a year` : undefined);
const barrels = (v: number) => `${plain(v, "", 1)} million barrels a day`;
/** Below this a rounded figure would read 0.0. */
const HARDLY_ANY = 0.05;
const stock = (v: number) => `${plain(v, "", 0)} million barrels`;

export function OilFigures({ oil }: { oil: OilSupply }) {
  const [us, rich] = [oil.stocks.find((s) => s.key === "us"), oil.stocks.find((s) => s.key === "rich")];
  const out = oil.outages?.rows.reduce((sum, r) => sum + r.now, 0) ?? 0;
  return (
    <Figures
      label="World oil supply" figures={[
        { label: `World supply in ${monthName(oil.month)}`, value: barrels(oil.world.now), note: inAYear(oil.world.now, oil.world.yearAgo) },
        ...(oil.outages && out > 0 ? [{ label: "Stopped by unplanned outages", value: barrels(out), note: monthName(oil.outages.month) }] : []),
        ...(oil.spare ? [{ label: "What OPEC could add within a month", value: oil.spare.now < HARDLY_ANY ? "Almost nothing" : barrels(oil.spare.now), note: `${monthName(oil.spare.month)}${oil.spare.yearAgo === null ? "" : `, ${plain(oil.spare.yearAgo, "", 1)} million a day a year before`}` }] : []),
        ...(us ? [{ label: "Oil and fuel in US stores", value: stock(us.now), note: `${monthName(us.month)}${us.yearAgo ? `, ${inAYear(us.now, us.yearAgo)}` : ""}` }] : []),
        ...(rich ? [{ label: "In all rich countries' stores", value: stock(rich.now), note: `${monthName(rich.month)}${rich.yearAgo ? `, ${inAYear(rich.now, rich.yearAgo)}` : ""}` }] : []),
      ]}
    />
  );
}

/** Who pumps the most, in millions of barrels a day. */
export function OilProducers({ oil, limit }: { oil: OilSupply; limit: number }) {
  return (
    <FactsTable
      caption={`Oil supply by country, ${monthName(oil.month)}`} head="Country" columns={["Million barrels a day", "Share", "In a year"]} limit={limit}
      rows={oil.producers.map((p) => {
        const share = (p.now / oil.world.now) * 100;
        return { key: p.code, name: <CountryName name={p.name} />, marked: p.code === "IN", share, cells: [plain(p.now, "", 2), plain(share, "%"), signed(changeIn(p.now, p.yearAgo))] };
      })}
    />
  );
}
