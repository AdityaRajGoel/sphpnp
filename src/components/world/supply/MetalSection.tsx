import { SupplySection } from "@/components/world/WhereFrom";
import { MINING, MetalCountries, metalOf } from "@/components/world/supply/Metals";

const SHOWN = 8;

/** The countries a metal comes from, on its own page. */
export default function MetalSection({ symbol }: { symbol: string }) {
  const metal = metalOf(symbol);
  if (!metal) return null;
  return (
    <SupplySection title={metal.smelted ? "Where it is made" : "Where it is mined"} subtitle={`The largest producers in ${MINING.year}. Source: US Geological Survey.`} link={{ to: `/global-markets/commodities/mining#${metal.slug}`, label: "All metals" }}>
      <div className="max-w-3xl"><MetalCountries metal={metal} limit={SHOWN} /></div>
    </SupplySection>
  );
}
