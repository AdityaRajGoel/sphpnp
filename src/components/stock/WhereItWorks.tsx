import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import TileGrid from "@/components/ui/tile-grid";
import AnnualReportSource from "@/components/stock/AnnualReportSource";
import { ForeignExchange, SalesByRegion } from "@/components/stock/SalesByRegion";
import FilingSource from "@/components/stock/FilingSource";
import { regionShares, type AnnualFacts } from "@/lib/annual-report";
import { reachOf } from "@/lib/company-business";
import { countriesOf, type StoredEvent } from "@/lib/company-events";
import type { Filed } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";
import type { Sustainability } from "../../../supabase/functions/_shared/filing-sustainability";

const COUNTRIES_SHOWN = 12;
const number = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 1 });

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** Where the company sells and how much, what it earns and spends abroad, where its plants and offices are, and which countries its orders came from. */
export default function WhereItWorks({ filing, annual, events }: { filing: Filed<Sustainability> | null; annual: AnnualFacts | null; events: StoredEvent[] }) {
  const reach = reachOf(filing?.data);
  const countries = countriesOf(events);
  const told = annual !== null && (regionShares(annual.regions).length > 1 || annual.foreign_exchange !== null);
  if (!reach && !told && countries.length === 0) return null;
  const standalone = Boolean(filing?.data.boundary && /standalone/i.test(filing.data.boundary));
  return (
    <motion.section {...revealSection} aria-labelledby="reach-heading">
      <SectionHeader compact id="reach-heading" title="Where it does business" className="mb-4"
        description="Its markets, exports, plants and offices." />
      <Card className="space-y-5 p-4 sm:p-5">
        {reach && (
          <TileGrid as="dl" plain>
            {reach.exports !== null && <Figure label="Turnover from exports" value={`${number(reach.exports)}%`} />}
            {reach.countries !== null && <Figure label="Countries served" value={number(reach.countries)} />}
            {reach.states !== null && <Figure label="Indian states served" value={number(reach.states)} />}
            {reach.sites.flatMap((s) => [
              s.plants !== null && <Figure key={`${s.place}-plants`} label={s.place === "india" ? "Plants in India" : "Plants abroad"} value={number(s.plants)} />,
              s.offices !== null && <Figure key={`${s.place}-offices`} label={s.place === "india" ? "Offices in India" : "Offices abroad"} value={number(s.offices)} />,
            ])}
          </TileGrid>
        )}
        {annual && <SalesByRegion report={annual} />}
        {annual && <ForeignExchange report={annual} />}
        {countries.length > 0 && (
          <div className="border-t border-border pt-4 first:border-0 first:pt-0">
            <h3 className="text-sm font-semibold">Countries its orders came from</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">Orders from outside India it has announced since mid-2025.</p>
            <ul className="mt-2 flex flex-wrap gap-1.5 text-sm">
              {countries.slice(0, COUNTRIES_SHOWN).map((c) => (
                <li key={c.country} className="rounded-lg border px-2.5 py-1.5"><span>{c.country}</span> <span className="tabular-nums text-muted-foreground">{c.orders}</span></li>
              ))}
            </ul>
          </div>
        )}
      </Card>
      {filing && reach && <FilingSource filing={filing}>{standalone ? "Covers the parent company only, not its subsidiaries." : null}</FilingSource>}
      {annual && told && <AnnualReportSource report={annual}>Sales by region and foreign exchange.</AnnualReportSource>}
    </motion.section>
  );
}
