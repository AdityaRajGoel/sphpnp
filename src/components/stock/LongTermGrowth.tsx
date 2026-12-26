import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import { revealSection } from "@/lib/motion";
import { growthRows, type GrowthRow } from "@/lib/long-term-growth";
import type { ScreenerProfile } from "@/lib/stock-disclosures";

const COLUMNS: { key: keyof Omit<GrowthRow, "label">; label: string }[] = [
  { key: "years10", label: "10 yrs" }, { key: "years5", label: "5 yrs" }, { key: "years3", label: "3 yrs" }, { key: "latest", label: "Latest" },
];
const percent = (n: number | null) => (n === null ? "–" : `${n < 0 ? "−" : ""}${Math.abs(n)}%`);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** Yearly growth in sales, profit and share price over ten, five and three years, with return on equity. */
export default function LongTermGrowth({ growth, asOf }: { growth: ScreenerProfile["growth"] | undefined; asOf: string | null | undefined }) {
  const rows = growthRows(growth);
  if (rows.length === 0) return null;
  return (
    <motion.section {...revealSection} aria-labelledby="long-term-growth-heading">
      <Card className="p-4 sm:p-5">
        <h2 id="long-term-growth-heading" className="text-h3">Growth over the years</h2>
        <p className="mt-1 text-sm text-muted-foreground">Average yearly change over each period. Return on equity is the average level, not a change.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="data-table w-full text-sm">
            <caption className="sr-only">Yearly growth in sales, profit and share price, and return on equity, by period</caption>
            <thead><tr className="text-muted-foreground">
              <th scope="col" className="py-2 pr-3 text-left font-medium">Measure</th>
              {COLUMNS.map((c) => <th key={c.key} scope="col" className="py-2 pl-3 text-right font-medium">{c.label}</th>)}
            </tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.label} className="border-t border-border">
                <th scope="row" className="py-2 pr-3 text-left font-medium">{r.label}</th>
                {COLUMNS.map((c) => <td key={c.key} className="py-2 pl-3 text-right tabular-nums">{percent(r[c.key])}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Latest is the last twelve months for sales and profit, and the last financial year for return on equity. Share price leaves out dividends.{asOf ? ` As of ${day(asOf)}.` : ""} Past growth does not indicate future growth.
        </p>
      </Card>
    </motion.section>
  );
}
