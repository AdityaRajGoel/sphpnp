import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { downloadText, statementFileName, statementToCsv } from "@/lib/statement-csv";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatStatementCell } from "@/lib/stock-statement-rows";
import { revealSection } from "@/lib/motion";
import { statementSourceLabel,
  ABSENT, statementTabs, visibleColumns, type StatementGrid, type StatementKind,
} from "@/lib/statements";
import { AutoTerm } from "@/components/ui/term";
import { hasFinancingProfit, withComputedGrowth } from "@/lib/stock-statement-rows";


/** Twelve columns keeps three years of quarters or a decade of years on screen. */
const MAX_COLUMNS = 12;

/** Rows that are subtotals read in bold, the way a printed statement sets them. */
const EMPHASISED = /^(Sales|Revenue|Operating Profit|Financing Profit|Net Profit|Total Liabilities|Total Assets|Net Cash Flow|Free Cash Flow)$/;

function StatementTable({ grid: rawGrid, caption }: { grid: StatementGrid; caption: string }) {
  const grid = useMemo(() => withComputedGrowth(rawGrid), [rawGrid]);
  const columns = visibleColumns(grid, MAX_COLUMNS);
  const scroller = useRef<HTMLDivElement>(null);
  // Newest periods sit on the right, and when the grid is wider than the
  // screen they were the columns cut off - the latest quarter is the one a
  // reader came for. Open scrolled to the right edge; the older periods are a
  // scroll to the left. Layout effect so the first paint is already there.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [grid]);
  return (
    <Card className="p-0 overflow-hidden">
      {/* A focusable scroll region (keyboard users scroll it with arrows); the ring is inset
          because the card's overflow-hidden clipped an outside outline completely. */}
      <div ref={scroller} tabIndex={0} role="region" aria-label={caption} className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <table className="data-table w-full text-sm min-w-[640px]">
        <caption className="sr-only">{caption}, oldest period first, figures in rupees crore</caption>
        <thead>
          <tr className="border-b">
            <th scope="col" className="sticky left-0 bg-card text-left p-3 font-medium">
              <span className="sr-only">Line item</span>
            </th>
            {columns.map((i) => (
              <th key={grid.periods[i]} scope="col" className="text-right p-3 font-medium whitespace-nowrap">
                {grid.periods[i]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.rows.map((row) => {
            const strong = EMPHASISED.test(row.label);
            return (
              <tr key={row.label} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                <th
                  scope="row"
                  className={`sticky left-0 bg-card text-left p-3 whitespace-nowrap ${strong ? "font-semibold" : "font-normal text-muted-foreground"}`}
                >
                  <AutoTerm>{row.label}</AutoTerm>
                </th>
                {columns.map((i) => {
                  const value = row.values[i];
                  const text = formatStatementCell(row.label, value);
                  return (
                    <td
                      key={`${row.label}-${grid.periods[i]}`}
                      className={`text-right p-3 tabular-nums whitespace-nowrap ${strong ? "font-semibold" : ""} ${value !== null && value < 0 ? "text-destructive" : ""}`}
                    >
                      {text === ABSENT ? <span className="text-muted-foreground" aria-label="Not reported">{ABSENT}</span> : text}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      {hasFinancingProfit(grid) && (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
          For banks, Financing Profit is revenue less interest paid and operating expenses. Other income is reported separately, so it can be negative even when net profit is positive.
        </p>
      )}
    </Card>
  );
}

const asOf = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/**
 * The company's statements as Screener.in lays them out - one tab per
 * statement, most recent columns on the right. Renders nothing until the sync
 * has stored at least one statement for the symbol.
 */
export default function StatementsSection({ statements, symbol }: { statements: Partial<Record<StatementKind, StatementGrid>>; symbol?: string }) {
  const { source, tabs: available } = statementTabs(statements);
  const [active, setActive] = useState<string | null>(null);
  if (available.length === 0) return null;
  const fetchedAt = available.map((tab) => statements[tab.kind]!.fetched_at).sort().reverse()[0];
  const current = available.find((t) => t.kind === active) ?? available[0];

  const exportCsv = () => {
    const grid = statements[current.kind];
    if (grid) downloadText(statementToCsv(grid), statementFileName(symbol ?? "company", current.kind));
  };

  return (
    <motion.section {...revealSection} aria-labelledby="statements-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
        <h2 id="statements-heading" className="text-h3">Financial statements</h2>
        <div className="flex items-center gap-2">
          <Badge variant="outline">₹ Crore</Badge>
          <Button type="button" variant="outline" size="sm" onClick={exportCsv} aria-label={`Download ${current.label} as CSV`}>
            <Download aria-hidden="true" /> CSV
          </Button>
        </div>
      </div>
      <Tabs value={current.kind} onValueChange={setActive}>
        <TabsList className="mb-3 h-auto flex-wrap justify-start">
          {available.map((tab) => (
            <TabsTrigger key={tab.kind} value={tab.kind}>{tab.label}</TabsTrigger>
          ))}
        </TabsList>
        {available.map((tab) => (
          <TabsContent key={tab.kind} value={tab.kind}>
            <StatementTable grid={statements[tab.kind]!} caption={tab.caption} />
          </TabsContent>
        ))}
      </Tabs>
      <p className="text-xs text-muted-foreground mt-3">
        From {statementSourceLabel(statements)}, updated {asOf(fetchedAt)}.
        {source === "indianapi" ? " Consolidated figures where the company reports them." : " Rupee amounts converted to crore."}{" "}
        Information only, not investment advice.
      </p>
    </motion.section>
  );
}
