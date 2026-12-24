import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import FilingSource from "@/components/stock/FilingSource";
import { crore, filedMonth, segmentHeadline, segmentView, signed, type FilingFacts, type SegmentLine } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";

/** On phones the share, growth and margin columns become a second line under the figure they belong to. */
const NOTE = "block text-xs font-normal text-muted-foreground tabular-nums sm:hidden";

/** Revenue by quarter as small bars, the latest one solid. */
function Trend({ line, periods }: { line: SegmentLine; periods: string[] }) {
  const max = Math.max(...line.history.map((v) => v ?? 0), 1);
  const label = periods.map((p, i) => `${filedMonth(p)} ${line.history[i] === null ? "not reported" : crore(line.history[i]!)}`).join(", ");
  return (
    <div className="ml-auto flex h-8 w-20 items-end gap-1" role="img" aria-label={`${line.name} revenue: ${label}`}>
      {line.history.map((v, i) => (
        <span
          key={periods[i]}
          title={`${filedMonth(periods[i])}: ${v === null ? "not reported" : crore(v)}`}
          style={{ height: `${v === null ? 4 : Math.max(8, (v / max) * 100)}%` }}
          className={`flex-1 rounded-sm ${v === null ? "bg-muted" : i === line.history.length - 1 ? "bg-secondary" : "bg-secondary/35"}`}
        />
      ))}
    </div>
  );
}

/** What each part of the business sold and earned in the latest quarter. */
export default function BusinessSegments({ segments }: { segments: FilingFacts["segments"] }) {
  const view = segmentView(segments);
  if (!view || view.lines.length < 2) return null;
  const latest = segments[0];
  const headline = segmentHeadline(view);
  const hasResult = view.lines.some((l) => l.result !== null);
  const hasYear = view.lines.some((l) => l.yoy !== null);
  const hasTrend = view.periods.length > 2;

  return (
    <motion.section {...revealSection} aria-labelledby="segments-heading">
      <SectionHeader compact id="segments-heading" title="Business segments" className="mb-4"
        description={<>What each part of the business sold and earned in the quarter to {filedMonth(latest.period_end)}{latest.basis === "consolidated" ? ", subsidiaries included" : ""}.</>} />
      <Card tabIndex={0} className="overflow-x-auto p-0">
        {headline && <p className="sticky left-0 border-b border-border p-4 text-sm font-medium">{headline}</p>}
        <table className="data-table w-full text-sm sm:min-w-[640px]">
          <caption className="sr-only">Revenue and profit by business segment, quarter to {filedMonth(latest.period_end)}</caption>
          <thead>
            <tr className="border-b text-left">
              <th scope="col" className="p-3 font-medium">Segment</th>
              <th scope="col" className="p-3 text-right font-medium">Revenue</th>
              <th scope="col" className="hidden w-40 p-3 font-medium sm:table-cell">Share</th>
              {hasYear && <th scope="col" className="hidden p-3 text-right sm:table-cell font-medium">Vs a year ago</th>}
              {hasResult && <th scope="col" className="p-3 text-right font-medium">Profit</th>}
              {hasResult && <th scope="col" className="hidden p-3 text-right font-medium sm:table-cell">Margin</th>}
              {hasTrend && <th scope="col" className="hidden p-3 sm:table-cell text-right font-medium">Revenue trend</th>}
            </tr>
          </thead>
          <tbody>
            {view.lines.map((l) => (
              <tr key={l.name} className="border-b last:border-0 hover:bg-muted/30">
                <th scope="row" className="p-3 text-left font-medium">
                  {l.name}
                  <span className={`${NOTE} mt-0.5`}>{Math.round(l.share)}% of revenue</span>
                </th>
                <td className="whitespace-nowrap p-3 text-right tabular-nums">
                  {crore(l.revenue)}
                  {l.yoy !== null && <span className={NOTE}>{signed(l.yoy)} in a year</span>}
                </td>
                <td className="hidden p-3 sm:table-cell">
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full bg-secondary" style={{ width: `${l.share}%` }} /></div>
                    <span className="w-9 text-right tabular-nums">{Math.round(l.share)}%</span>
                  </div>
                </td>
                {hasYear && <td className="hidden p-3 sm:table-cell text-right tabular-nums">{l.yoy === null ? "—" : signed(l.yoy)}</td>}
                {hasResult && <td className="whitespace-nowrap p-3 text-right tabular-nums">
                  {l.result === null ? "—" : crore(l.result)}
                  {l.margin !== null && <span className={NOTE}>{l.margin.toFixed(1)}% margin</span>}
                </td>}
                {hasResult && <td className="hidden p-3 sm:table-cell text-right tabular-nums">{l.margin === null ? "—" : `${l.margin.toFixed(1)}%`}</td>}
                {hasTrend && <td className="hidden p-3 sm:table-cell"><Trend line={l} periods={view.periods} /></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <FilingSource filing={latest}>
        {hasResult && "Profit is before finance costs and tax. "}
        {view.inter ? `Segment revenue includes ${crore(view.inter)} the segments sold to each other, so it adds up to more than the company's revenue.` : null}
      </FilingSource>
    </motion.section>
  );
}
