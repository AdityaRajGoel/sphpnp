import { useState } from "react";
import { Button } from "@/components/ui/button";
import { fiscalYear, regionShares, type AnnualFacts } from "@/lib/annual-report";
import { shortRupees } from "@/lib/stock-disclosures";
import type { Years } from "../../../supabase/functions/_shared/annual-report";

/** A longer list opens with this many places, unless the button would hide only one or two. */
const SHOWN = 8;
const share = (pct: number) => `${pct.toLocaleString("en-IN", { maximumFractionDigits: pct > 0 && pct < 1 ? 1 : 0 })}%`;

/** Sales in India and abroad, or country by country where the company gives them, as shares of the total. */
export function SalesByRegion({ report }: { report: AnnualFacts }) {
  const [all, setAll] = useState(false);
  const regions = regionShares(report.regions);
  if (regions.length < 2) return null;
  const long = regions.length > SHOWN + 2;
  return (
    <div className="border-t border-border pt-4 first:border-0 first:pt-0">
      <h3 className="mb-3 text-sm font-semibold">{`Sales by region, ${fiscalYear(report.fiscal_year)}`}</h3>
      <ul className="grid gap-x-8 gap-y-3 text-sm lg:grid-cols-2">
        {regions.map((r, i) => (
          <li key={r.name} hidden={long && !all && i >= SHOWN}>
            <div className="flex items-baseline justify-between gap-4">
              <span className="min-w-0 break-words font-medium">{r.name}</span>
              <span className="shrink-0 tabular-nums"><span className="font-semibold">{share(r.pct)}</span> <span className="text-muted-foreground">{shortRupees(r.now)}</span></span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(Math.max(r.pct, 0), 100)}%` }} /></div>
            {r.before !== null && <p className="mt-1 text-xs tabular-nums text-muted-foreground">{`${shortRupees(r.before)} the year before`}</p>}
          </li>
        ))}
      </ul>
      {long && !all && <Button variant="outline" size="sm" className="mt-4" onClick={() => setAll(true)}>{`Show all ${regions.length}`}</Button>}
    </div>
  );
}

function Flow({ label, years }: { label: string; years: Years | null }) {
  if (!years) return null;
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums">{years[0] === 0 ? "None" : shortRupees(years[0])}</dd>
      {years[1] !== null && <dd className="text-xs tabular-nums text-muted-foreground">{years[1] === 0 ? "None the year before" : `${shortRupees(years[1])} the year before`}</dd>}
    </div>
  );
}

/** Foreign exchange earned and spent: the nearest thing to exports and imports that every company must report. */
export function ForeignExchange({ report }: { report: AnnualFacts }) {
  const foreign = report.foreign_exchange;
  if (!foreign?.earned && !foreign?.spent) return null;
  return (
    <div className="border-t border-border pt-4 first:border-0 first:pt-0">
      <h3 className="text-sm font-semibold">{`Foreign exchange, ${fiscalYear(report.fiscal_year)}`}</h3>
      <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">What the parent company was paid from abroad and what it paid abroad. The closest official figures to its exports and imports.</p>
      <dl className="mt-3 grid grid-cols-2 gap-4 sm:max-w-md">
        <Flow label="Earned" years={foreign.earned} />
        <Flow label="Spent" years={foreign.spent} />
      </dl>
    </div>
  );
}
