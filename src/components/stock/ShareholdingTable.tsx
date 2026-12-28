import { signedNumber } from "@/lib/format-market";
import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import Donut from "@/components/ui/donut";
import SectionHeader from "@/components/ui/section-header";
import { Term } from "@/components/ui/term";
import { revealSection } from "@/lib/motion";
import { latestHolding, type HolderSeries } from "@/lib/statements";
import { webHref, type ShareholdingFiling } from "@/lib/stock-disclosures";

const SLICE_COLORS = ["hsl(var(--chart-3))", "hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-4))", "hsl(var(--muted-foreground))"];
const TERMS: Record<string, string> = { promoter: "promoter-holding", fii: "fii-dii", fpi: "fpi", dii: "fii-dii" };
const termFor = (category: string) => TERMS[Object.keys(TERMS).find((k) => category.toLowerCase().includes(k)) ?? ""];

const quarter = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Last four quarterly filings per holder category, with the latest change,
 * and the promoter share as the company's own filing with NSE states it.
 */
export default function ShareholdingTable({ shareholding, filing = null }: { shareholding: HolderSeries[]; filing?: ShareholdingFiling | null }) {
  if (shareholding.length === 0) return null;
  const slices = shareholding.flatMap((series, i) => {
    const l = latestHolding(series);
    return l ? [{ label: series.category, value: l.pct, color: SLICE_COLORS[i % SLICE_COLORS.length] }] : [];
  });
  const dates = [...new Set(shareholding.flatMap((s) => s.points.map((p) => p.date)))].sort().slice(-4);

  return (
    <motion.section {...revealSection} aria-labelledby="shareholding-heading">
      <SectionHeader compact as="h2" id="shareholding-heading" title="Shareholding pattern" description="Who owns the company's shares, as a percentage, at each quarter end." className="mb-4" />
      <div className={`grid gap-4 ${slices.length > 1 ? "lg:grid-cols-[auto_1fr]" : ""}`}>
      {slices.length > 1 && (
        <Card className="flex flex-col items-center justify-center gap-4 p-5 sm:flex-row">
          <Donut slices={slices} label={`Latest shareholding split: ${slices.map((s) => `${s.label} ${s.value.toFixed(1)}%`).join(", ")}`}>
            <span className="text-xs text-muted-foreground">Latest</span>
            <span className="font-mono text-sm font-medium">{quarter(dates[dates.length - 1])}</span>
          </Donut>
          {/* Beside the table the coloured dots there are the key; the list would only repeat its figures. */}
          <ul className="space-y-1.5 text-sm lg:hidden">
            {slices.map((s) => (
              <li key={s.label} className="flex items-center gap-2">
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="text-muted-foreground">{s.label}</span>
                <span className="ml-auto pl-4 font-mono tabular-nums">{s.value.toFixed(2)}%</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card tabIndex={0} className="min-w-0 p-0 overflow-x-auto">
        <table className="data-table w-full text-sm min-w-[520px]">
          <caption className="sr-only">Percentage of shares held by each category at each quarter end</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className="text-left p-3 font-medium">Holder</th>
              {dates.map((d) => (
                <th key={d} scope="col" className="text-right p-3 font-medium whitespace-nowrap">{quarter(d)}</th>
              ))}
              <th scope="col" className="text-right p-3 font-medium whitespace-nowrap">Change</th>
            </tr>
          </thead>
          <tbody>
            {shareholding.map((series) => {
              const latest = latestHolding(series);
              const byDate = new Map(series.points.map((p) => [p.date, p.pct]));
              return (
                <tr key={series.category} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                  <th scope="row" className="text-left p-3 font-normal text-muted-foreground">
                    {slices.length > 1 && <span aria-hidden className="mr-2 inline-block size-2.5 rounded-full" style={{ background: slices.find((s) => s.label === series.category)?.color }} />}
                    {termFor(series.category) ? <Term id={termFor(series.category)}>{series.category}</Term> : series.category}
                  </th>
                  {dates.map((d) => (
                    <td key={d} className="text-right p-3 tabular-nums">
                      {byDate.has(d) ? `${byDate.get(d)!.toFixed(2)}%` : <span className="text-muted-foreground">—</span>}
                    </td>
                  ))}
                  <td className={`text-right p-3 tabular-nums ${latest?.change ? (latest.change > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-destructive") : "text-muted-foreground"}`}>
                    {latest?.change === null || latest?.change === undefined
                      ? "—"
                      : signedNumber(latest.change, 2, " pp")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      </div>
      {filing && filing.promoter_pct !== null && (
        <p className="mt-3 text-xs text-muted-foreground">
          Filed with NSE for {quarter(filing.quarter_end)}: promoters {filing.promoter_pct.toFixed(2)}%
          {filing.public_pct !== null && <>, public {filing.public_pct.toFixed(2)}%</>}
          {webHref(filing.xbrl_url) && <> · <a href={webHref(filing.xbrl_url)} target="_blank" rel="noopener noreferrer nofollow" className="underline hover:text-primary">XBRL filing</a></>}
        </p>
      )}
    </motion.section>
  );
}
