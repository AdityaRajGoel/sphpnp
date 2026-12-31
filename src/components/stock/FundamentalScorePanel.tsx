import { motion } from "motion/react";
import { Circle, CircleDot, Minus, Sigma } from "lucide-react";
import { Card } from "@/components/ui/card";
import TileGrid from "@/components/ui/tile-grid";
import { Badge } from "@/components/ui/badge";
import { revealSection } from "@/lib/motion";
import { formatNumber, formatPct, type FundamentalScores } from "@/lib/stock-analytics";
import { formatCrore } from "@/lib/fundamentals";
import { AutoTerm } from "@/components/ui/term";

const RUPEES_PER_CRORE = 1e7;

/**
 * Piotroski's F-Score and the balance-sheet quality ratios behind it.
 *
 * THE SCORE IS ALWAYS SHOWN AS "n of m TESTED". Not n of 9. One of Piotroski's
 * nine criteria - that no new equity was issued - cannot be tested from
 * anything collected here, because no share count is stored and financing cash
 * flow mixes equity with debt. Printing "6/9" would assert that this company
 * failed a test that was never run. The untestable criteria are listed with
 * their reason for the same reason.
 *
 * Two substitutions are made against the original definition (total debt where
 * it uses long-term debt; operating margin where it uses gross margin), both
 * because the line item is not collected. They are named in the criteria list
 * rather than hidden behind a familiar score name.
 */

const SOURCE_LABEL = "Computed";

const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(`${iso}T00:00:00Z`));

const outcome = (passed: boolean | null) =>
  passed === null
    ? { icon: Minus, className: "text-muted-foreground", label: "not testable" }
    : passed
      ? { icon: CircleDot, className: "text-foreground", label: "condition met" }
      : { icon: Circle, className: "text-muted-foreground", label: "condition not met" };

type Metric = { label: string; value: string; hint?: string };

/** Lending is a lender's operating cash flow and debt its raw material: these said a growing one had a -48% yield. */
const NOT_FOR_LENDERS = new Set(["Free cash flow", "FCF yield", "Cash conversion", "Accruals ratio", "Net debt", "Net debt / equity", "EV / sales", "Capex intensity"]);

export default function FundamentalScorePanel({ scores, lender = false }: { scores: FundamentalScores | null; lender?: boolean }) {
  if (!scores) return null;

  const hasScore = scores.piotroski_score !== null && scores.piotroski_testable !== null;
  const metrics: Metric[] = [
    // Stored in rupees; shown in crore - "₹6,91,97,00,00,000" was unreadable.
    { label: "Free cash flow", value: scores.free_cash_flow === null ? "—" : formatCrore(scores.free_cash_flow / RUPEES_PER_CRORE) },
    { label: "FCF yield", value: scores.fcf_yield === null ? "—" : formatPct(scores.fcf_yield * 100), hint: "Free cash flow against market capitalisation." },
    { label: "Cash conversion", value: formatNumber(scores.cash_conversion), hint: "Operating cash flow per rupee of reported profit. Below 1 means profit is not arriving as cash." },
    { label: "Accruals ratio", value: formatNumber(scores.accruals_ratio, 3), hint: "(Profit − operating cash flow) / assets: the share of profit not received as cash." },
    { label: "Net debt", value: scores.net_debt === null ? "—" : formatCrore(scores.net_debt / RUPEES_PER_CRORE), hint: "Debt less cash. Negative means more cash than debt." },
    { label: "Net debt / equity", value: formatNumber(scores.net_debt_to_equity) },
    { label: "EV / sales", value: formatNumber(scores.ev_to_sales), hint: "Enterprise value over revenue. EV/EBITDA is not shown - depreciation is not collected, so EBITDA cannot be built honestly." },
    { label: "PEG", value: formatNumber(scores.peg), hint: "P/E over profit growth. Withheld when profit is flat or falling, where the ratio is meaningless." },
    { label: "Payout ratio", value: scores.payout_ratio === null ? "—" : formatPct(scores.payout_ratio * 100) },
    { label: "Capex intensity", value: scores.capex_intensity === null ? "—" : formatPct(scores.capex_intensity * 100), hint: "Capital spending as a share of revenue." },
    { label: "Revenue CAGR", value: formatPct(scores.revenue_cagr_3y) },
    { label: "Profit CAGR", value: formatPct(scores.profit_cagr_3y) },
  ];

  const shown = metrics.filter((metric) => metric.value !== "—" && !(lender && NOT_FOR_LENDERS.has(metric.label)));

  return (
    <motion.section {...revealSection} aria-labelledby="statement-ratios-heading">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <Sigma className="mt-0.5 w-5 h-5 text-secondary shrink-0" aria-hidden="true" />
            <div>
              <h2 id="statement-ratios-heading" className="text-h3">Financial statement ratios</h2>
              <p className="text-xs text-muted-foreground">
                From {scores.basis} statements to {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(scores.period_end))}.
              </p>
              {lender && <p className="mt-1 text-xs text-muted-foreground">Cash-flow and net-debt ratios are left out for a bank or finance company, where giving loans is the business itself.</p>}
            </div>
          </div>
          <Badge variant="outline">{SOURCE_LABEL}</Badge>
        </div>

        {hasScore && (
          <div className="mt-5 border-t border-border pt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Piotroski F-Score conditions</h3>
                {/* The score's periods are usually NOT the ratios' period above,
                    so they are stated rather than left to be assumed. */}
                {scores.piotroski_period_end && (
                  <p className="text-xs text-muted-foreground">
                    {fmtDate(scores.piotroski_period_end)}
                    {scores.piotroski_compared_with && ` against ${fmtDate(scores.piotroski_compared_with)}`}
                  </p>
                )}
              </div>
              <p className="font-heading text-2xl font-bold tabular-nums">
                {scores.piotroski_score}
                <span className="text-base font-normal text-muted-foreground"> of {scores.piotroski_testable} met</span>
              </p>
            </div>
            {scores.piotroski_criteria && (
              <ul className="mt-3 gap-x-8 sm:columns-2">
                {scores.piotroski_criteria.map((criterion) => {
                  const { icon: Icon, className, label } = outcome(criterion.passed);
                  return (
                    <li key={criterion.name} className="mb-1.5 flex break-inside-avoid items-start gap-2 text-sm">
                      <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${className}`} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className={criterion.passed === null ? "text-muted-foreground" : ""}>{criterion.name}</span>
                        <span className="sr-only"> — {label}</span>
                        {criterion.unavailable && (
                          <span className="block text-xs text-muted-foreground">{criterion.unavailable}</span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {!hasScore && shown.length > 0 && (
          <p className="mt-5 text-xs text-muted-foreground">
            No F-Score: it needs two reporting periods a year apart that carry both an income statement and a
            balance sheet, and this company's filings do not yet line up that way. The ratios below need only
            the one period and are unaffected.
          </p>
        )}

        {shown.length > 0 && (
          <TileGrid as="dl" plain phone={1} tablet={2} desktop={3} className="mt-5 !gap-y-0">
            {shown.map((metric) => (
              <div key={metric.label} className="flex items-baseline justify-between gap-3 py-1.5 border-b border-border/70">
                <dt className="text-sm text-muted-foreground" title={metric.hint}><AutoTerm>{metric.label}</AutoTerm></dt>
                <dd className="text-sm font-semibold tabular-nums">{metric.value}</dd>
              </div>
            ))}
          </TileGrid>
        )}

        <p className="mt-5 text-xs text-muted-foreground leading-relaxed">
          Computed from filed statements, not filed themselves. The F-Score counts which of Piotroski's year-on-year
          conditions the figures meet, out of those that could be tested; it describes the statements, not the stock.
        </p>
      </Card>
    </motion.section>
  );
}
