import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import TileGrid from "@/components/ui/tile-grid";
import SectionHeader from "@/components/ui/section-header";
import FilingSource from "@/components/stock/FilingSource";
import type { Filed } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";
import type { Sustainability, SustainabilityYear } from "../../../supabase/functions/_shared/filing-sustainability";

type Item = { label: string; value: string; note?: string | null };

const whole = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: n < 100 ? 1 : 0 });
const present = (items: (Item | null)[]): Item[] => items.filter((i): i is Item => i !== null);
const plain = (label: string, value: number | null, unit = "", note?: string | null): Item | null =>
  value === null ? null : { label, value: `${whole(value)}${unit}`, note };

function Group({ title, items }: { title: string; items: Item[] }) {
  if (items.length === 0) return null;
  return (
    <div className="border-t border-border pt-4 first:border-0 first:pt-0">
      <h3 className="text-sm font-semibold">{title}</h3>
      <TileGrid as="dl" plain className="mt-3">
        {items.map((i) => (
          <div key={i.label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{i.label}</dt>
            <dd className="mt-0.5 font-semibold tabular-nums">{i.value}</dd>
            {i.note && <dd className="text-xs text-muted-foreground">{i.note}</dd>}
          </div>
        ))}
      </TileGrid>
    </div>
  );
}

/** People, reach and footprint, from the yearly sustainability report. */
export default function SustainabilityFacts({ filing }: { filing: Filed<Sustainability> | null }) {
  if (!filing) return null;
  const { current, previous, people, reach, products, boundary } = filing.data;
  const year = `FY${filing.period_end.slice(2, 4)}`;
  /** A yearly figure with last year's under it. */
  const yearly = (label: string, field: keyof SustainabilityYear, unit = ""): Item | null =>
    plain(label, current[field], unit, previous[field] === null ? null : `${whole(previous[field])}${unit} the year before`);
  const women = (part: number | null, all: number | null) => (part !== null && all ? `${Math.round((part / all) * 100)}% women` : null);
  // Some companies file 0 for a question they skipped: a zero reach says nothing.
  const some = (n: number | null) => n || null;
  /** The same for what every business uses: "0 GJ of energy" is a skipped question. */
  const used = (label: string, field: "energy_gj" | "water_kl" | "waste_t", unit: string) =>
    plain(label, some(current[field]), unit, previous[field] ? `${whole(previous[field])}${unit} the year before` : null);

  const groups = [
    { title: "People", items: present([
      plain("Employees", some(people.employees), "", women(people.employees_women, people.employees)),
      plain("Workers", some(people.workers), "", women(people.workers_women, people.workers)),
      yearly("Employees who left in the year", "attrition_pct", "%"),
      yearly("Workers who left in the year", "worker_attrition_pct", "%"),
      plain("Women on the board", current.board_women_pct, "%"),
      yearly("Pay that went to women", "women_wages_pct", "%"),
      yearly("Sexual-harassment complaints", "harassment_complaints"),
    ]) },
    { title: "Reach", items: present([
      plain("Countries served", some(reach.countries)),
      plain("Indian states served", some(reach.states)),
      plain("Turnover from exports", reach.exports_pct, "%"),
      plain("Plants in India", some(reach.plants_india)),
      plain("Offices in India", some(reach.offices_india)),
      plain("Plants abroad", some(reach.plants_abroad)),
      plain("Offices abroad", some(reach.offices_abroad)),
      yearly("Customer data breaches", "data_breaches"),
    ]) },
    { title: "Energy and environment", items: present([
      used("Energy used", "energy_gj", " GJ"),
      current.energy_gj ? yearly("From renewable sources", "renewable_pct", "%") : null,
      yearly("Direct emissions (scope 1)", "scope1_t", " t CO₂e"),
      yearly("Emissions from power bought (scope 2)", "scope2_t", " t CO₂e"),
      yearly("Emissions in the supply chain (scope 3)", "scope3_t", " t CO₂e"),
      used("Water used", "water_kl", " kL"),
      used("Waste produced", "waste_t", " t"),
    ]) },
  ].filter((g) => g.items.length > 0);
  if (groups.length === 0) return null;

  return (
    <motion.section {...revealSection} aria-labelledby="sustainability-heading">
      <SectionHeader compact id="sustainability-heading" title="People, reach and footprint" className="mb-4"
        description={<>What the company reported about its workforce, markets and environment for {year}.</>} />
      <Card className="space-y-5 p-4 sm:p-5">
        {groups.map((g) => <Group key={g.title} {...g} />)}
        {products.length > 1 && (
          <div className="border-t border-border pt-4">
            <h3 className="text-sm font-semibold">Main products and services</h3>
            <ul className="mt-2 grid gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2">
              {products.map((p) => (
                <li key={p.name} className="flex justify-between gap-3"><span className="min-w-0 break-words">{p.name}</span>{p.pct !== null && <span className="shrink-0 tabular-nums text-muted-foreground">{whole(p.pct)}% of turnover</span>}</li>
              ))}
            </ul>
          </div>
        )}
      </Card>
      <FilingSource filing={filing}>{boundary && /standalone/i.test(boundary) ? "Covers the parent company only, not its subsidiaries." : null}</FilingSource>
    </motion.section>
  );
}
