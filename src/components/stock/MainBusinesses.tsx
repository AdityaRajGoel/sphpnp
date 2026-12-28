import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import AnnualReportSource from "@/components/stock/AnnualReportSource";
import FilingSource from "@/components/stock/FilingSource";
import { fiscalYear, type AnnualFacts } from "@/lib/annual-report";
import { linesOfBusiness } from "@/lib/company-business";
import type { Filed } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";
import { shortRupees } from "@/lib/stock-disclosures";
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

/** What the company does and sells, in its own words, by share of turnover, largest first, and what it spends on research. */
export default function MainBusinesses({ filing, annual }: { filing: Filed<Sustainability> | null; annual: AnnualFacts | null }) {
  const products = filing?.data.products ?? [];
  const activities = filing ? linesOfBusiness(filing.data) : [];
  const research = annual?.research?.[0] ? annual.research : null;
  if (products.length === 0 && activities.length === 0 && !research) return null;
  const both = products.length > 0 && activities.length > 0;
  return (
    <motion.section {...revealSection} aria-labelledby="main-businesses-heading">
      <SectionHeader compact id="main-businesses-heading" title="What the company does" className="mb-4"
        description={filing ? `Its business and main products in FY${filing.period_end.slice(2, 4)} as the company describes them.` : "What it spends on research and development."} />
      <Card className="space-y-5 p-4 sm:p-5">
        {activities.length > 0 && <Lines title={both ? "Lines of business" : null} lines={activities} />}
        {products.length > 0 && <Lines title={both ? "Main products and services" : null} lines={products} />}
        {annual && research && (
          <div className="flex items-baseline justify-between gap-4 border-t border-border pt-4 text-sm first:border-0 first:pt-0">
            <span>{`Spent on research and development, ${fiscalYear(annual.fiscal_year)}`}</span>
            <span className="shrink-0 text-right font-semibold tabular-nums">
              {shortRupees(research[0])}
              {research[1] !== null && <span className="block text-xs font-normal text-muted-foreground">{`${shortRupees(research[1])} the year before`}</span>}
            </span>
          </div>
        )}
      </Card>
      {filing && (products.length > 0 || activities.length > 0) && <FilingSource filing={filing} />}
      {annual && research && <AnnualReportSource report={annual}>Research spending.</AnnualReportSource>}
    </motion.section>
  );
}
