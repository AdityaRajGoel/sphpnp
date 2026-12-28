import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import FilingSource from "@/components/stock/FilingSource";
import { linesOfBusiness } from "@/lib/company-business";
import type { Filed } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";
import type { Sustainability } from "../../../supabase/functions/_shared/filing-sustainability";

type Line = { name: string; detail?: string | null; pct: number | null };

const share = (n: number) => `${n.toLocaleString("en-IN", { maximumFractionDigits: 1 })}% of turnover`;

function Lines({ title, lines }: { title: string | null; lines: Line[] }) {
  const ordered = [...lines].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
  return (
    <div className="border-t border-border pt-4 first:border-0 first:pt-0">
      {title && <h3 className="mb-3 text-sm font-semibold">{title}</h3>}
      <ul className="space-y-3 text-sm">
        {ordered.map((p) => (
          <li key={`${p.name}|${p.detail ?? ""}`}>
            <div className="flex flex-col gap-x-6 gap-y-0.5 sm:flex-row sm:justify-between">
              <span className="min-w-0 break-words font-medium">{p.name}</span>
              {p.pct !== null && <span className="shrink-0 tabular-nums text-muted-foreground">{share(p.pct)}</span>}
            </div>
            {p.detail && <p className="mt-0.5 max-w-prose break-words text-muted-foreground">{p.detail}</p>}
            {p.pct !== null && ordered.length > 1 && (
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(p.pct, 100)}%` }} /></div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What the company does and sells, in its own words, by share of turnover. Largest first. */
export default function MainBusinesses({ filing }: { filing: Filed<Sustainability> | null }) {
  if (!filing) return null;
  const products = filing.data.products;
  const activities = linesOfBusiness(filing.data);
  if (products.length === 0 && activities.length === 0) return null;
  const both = products.length > 0 && activities.length > 0;
  return (
    <motion.section {...revealSection} aria-labelledby="main-businesses-heading">
      <SectionHeader compact id="main-businesses-heading" title="What the company does" className="mb-4"
        description={`Its business and main products in FY${filing.period_end.slice(2, 4)}, as the company describes them.`} />
      <Card className="space-y-5 p-4 sm:p-5">
        {activities.length > 0 && <Lines title={both ? "Lines of business" : null} lines={activities} />}
        {products.length > 0 && <Lines title={both ? "Main products and services" : null} lines={products} />}
      </Card>
      <FilingSource filing={filing} />
    </motion.section>
  );
}
