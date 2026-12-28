import CountryName from "@/components/world/CountryName";
import FactsTable from "@/components/world/FactsTable";
import { changeIn } from "@/lib/market-reports";
import { plain, signed } from "@/lib/world-instruments";
import mining from "@/data/world-mining.json";

type Mined = { now: number | null; before: number | null; reserves: number | null };
export type Metal = { slug: string; name: string; symbol: string | null; smelted?: boolean; world: Mined; countries: ({ name: string } & Mined)[] };
export const MINING = mining as { year: number; metals: Metal[] };
export const metalOf = (symbol: string): Metal | null => MINING.metals.find((m) => m.symbol === symbol) ?? null;

/** "3,300 tonnes", "23 million tonnes". */
export function tonnes(value: number | null): string {
  if (value === null) return "—";
  const short = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: v >= 100 ? 0 : 1 });
  if (value >= 1e9) return `${short(value / 1e9)} billion tonnes`;
  return value >= 1e6 ? `${short(value / 1e6)} million tonnes` : `${short(value)} tonnes`;
}
/** Years the known deposits would last at last year's pace. */
export const yearsLeft = ({ now, reserves }: Mined): number | null => (now && reserves ? reserves / now : null);

/** Where one metal comes from, the largest producers first. */
export function MetalCountries({ metal, limit }: { metal: Metal; limit: number }) {
  const total = metal.world.now;
  return (
    <FactsTable
      caption={`${metal.name} by country, ${MINING.year}`} head="Country" columns={["Tonnes", "Share", "In a year"]} limit={limit}
      rows={metal.countries.map((c) => {
        const share = c.now !== null && total ? (c.now / total) * 100 : null;
        return { key: c.name, name: <CountryName name={c.name} />, marked: c.name === "India", share, cells: [c.now === null ? "Withheld" : plain(c.now, "", 0), plain(share, "%"), c.now === null ? "—" : signed(changeIn(c.now, c.before))] };
      })}
    />
  );
}
