import CountryName from "@/components/world/CountryName";
import FactsTable from "@/components/world/FactsTable";
import type { FarmCrop } from "@/lib/market-reports";
import { plain } from "@/lib/world-instruments";

const KIND: Record<string, string> = { "Est.": "estimate", "Proj.": "projection" };
export const seasonName = (crop: FarmCrop, at: number): string => { const kind = KIND[crop.flags[at]]; return kind ? `${crop.seasons[at]}, ${kind}` : crop.seasons[at]; };
const LINES = [{ key: "production", label: "Grown" }, { key: "use", label: "Used" }, { key: "exports", label: "Traded between countries" }, { key: "stocks", label: "Left at the season's end" }] as const;
const amount = (v: number | null | undefined) => plain(v);

/** The world's crop, season by season: what was grown, used, traded and left over. */
export function CropBalance({ crop }: { crop: FarmCrop }) {
  const { stocks, use } = crop.world;
  return (
    <FactsTable
      caption={`${crop.name} in the world, ${crop.unit}`} captionShown head="Season" columns={crop.seasons.map((_, i) => seasonName(crop, i))}
      rows={[
        ...LINES.map((l) => ({ key: l.key, name: l.label, cells: crop.seasons.map((_, i) => amount(crop.world[l.key][i])) })),
        { key: "cover", name: "Left over, as a share of use", cells: crop.seasons.map((_, i) => { const [left, used] = [stocks[i], use[i]]; return plain(left !== null && used ? (left / used) * 100 : null, "%"); }) },
      ]}
    />
  );
}

/** The countries that grow, use and trade the most of it. */
export function CropCountries({ crop, limit }: { crop: FarmCrop; limit: number }) {
  const at = crop.seasons.length - 1;
  return (
    <FactsTable
      caption={`${crop.name} by country, ${seasonName(crop, at)}, ${crop.unit}`} captionShown head="Country" columns={["Grown", "Used", "Exported", "Imported", "Left over"]} limit={limit}
      rows={crop.countries.map((c) => ({ key: c.name, name: <CountryName name={c.name} />, marked: c.name === "India", cells: [c.production, c.use, c.exports, c.imports, c.stocks].map((s) => amount(s[at])) }))}
    />
  );
}
