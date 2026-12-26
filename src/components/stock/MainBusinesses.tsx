import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import FilingSource from "@/components/stock/FilingSource";
import type { Filed } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";
import type { Sustainability } from "../../../supabase/functions/_shared/filing-sustainability";

const share = (n: number) => `${n.toLocaleString("en-IN", { maximumFractionDigits: 1 })}% of turnover`;

/** What the company sells, in its own words, by share of turnover. Largest first. */
export default function MainBusinesses({ filing }: { filing: Filed<Sustainability> | null }) {
  const products = filing?.data.products ?? [];
  if (!filing || products.length === 0) return null;
  const ordered = [...products].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
  return (
    <motion.section {...revealSection} aria-labelledby="main-businesses-heading">
      <SectionHeader compact id="main-businesses-heading" title="What the company sells" className="mb-4"
        description={<>Its main products and services in FY{filing.period_end.slice(2, 4)}, as the company describes them.</>} />
      <Card className="p-4 sm:p-5">
        <ul className="space-y-3 text-sm">
          {ordered.map((p) => (
            <li key={p.name}>
              <div className="flex flex-col gap-x-6 gap-y-0.5 sm:flex-row sm:justify-between">
                <span className="min-w-0 break-words font-medium">{p.name}</span>
                {p.pct !== null && <span className="shrink-0 tabular-nums text-muted-foreground">{share(p.pct)}</span>}
              </div>
              {p.pct !== null && ordered.length > 1 && (
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(p.pct, 100)}%` }} /></div>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <FilingSource filing={filing} />
    </motion.section>
  );
}
