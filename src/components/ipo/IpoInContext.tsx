import { lazy, Suspense, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useInView } from "motion/react";
import { ArrowRight } from "lucide-react";
import LatestResults from "@/components/stock/LatestResults";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { useFilingFacts } from "@/hooks/useFilingFacts";
import { signed } from "@/lib/filing-facts";
import { getIpos, signTone, type Ipo } from "@/lib/ipo";
import { compareWithBoard, managerRecords, type BoardComparison, type ManagerRecord, type MetricUnit } from "@/lib/ipo-compare";
import { shortDate } from "@/lib/market-data";

const BusinessSegments = lazy(() => import("@/components/stock/BusinessSegments"));

const FORMAT: Record<MetricUnit, (v: number) => string> = {
  crore: (v) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: v < 100 ? 1 : 0 })} Cr`,
  times: (v) => `${v.toLocaleString("en-IN", { maximumFractionDigits: v < 100 ? 1 : 0 })}×`,
  percent: (v) => `${v.toFixed(v % 1 ? 1 : 0)}%`,
  change: (v) => signed(v),
};
const boardName = (ipo: Ipo) => (ipo.board === "sme" ? "SME" : "mainboard");
const managerName = (name: string) => name.replace(/\.(?=\w)/g, ". ");

function BoardTable({ ipo, comparison }: { ipo: Ipo; comparison: BoardComparison }) {
  return (
    <section aria-labelledby="ipo-compare-h">
      <SectionHeader compact id="ipo-compare-h" title={`Against recent ${boardName(ipo)} IPOs`} className="mb-4"
        description={`This issue beside the ${comparison.peers} ${boardName(ipo)} issues that opened before it. The middle value has half of them above it and half below.`} />
      <Card tabIndex={0} className="overflow-x-auto p-0">
        <table className="data-table w-full text-sm">
          <caption className="sr-only">{ipo.name} compared with recent {boardName(ipo)} IPOs</caption>
          <thead>
            <tr className="border-b text-left">
              <th scope="col" className="p-3 font-medium">Measure</th>
              <th scope="col" className="p-3 text-right font-medium">This IPO</th>
              <th scope="col" className="p-3 text-right font-medium">Middle value</th>
              <th scope="col" className="hidden p-3 text-right font-medium sm:table-cell">Lowest to highest</th>
            </tr>
          </thead>
          <tbody>
            {comparison.rows.map((r) => (
              <tr key={r.label} className="border-b last:border-0 hover:bg-muted/30">
                <th scope="row" className="p-3 text-left font-normal">
                  {r.label}
                  <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums sm:hidden">Range {FORMAT[r.unit](r.low)} to {FORMAT[r.unit](r.high)}</span>
                </th>
                <td className="whitespace-nowrap p-3 text-right font-semibold tabular-nums">{FORMAT[r.unit](r.own)}</td>
                <td className="whitespace-nowrap p-3 text-right tabular-nums">{FORMAT[r.unit](r.middle)}</td>
                <td className="hidden whitespace-nowrap p-3 text-right tabular-nums text-muted-foreground sm:table-cell">{FORMAT[r.unit](r.low)} to {FORMAT[r.unit](r.high)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </section>
  );
}

const ISSUES_SHOWN = 6;

function ManagerIssues({ records }: { records: ManagerRecord[] }) {
  const [chosen, setChosen] = useState(0);
  const [all, setAll] = useState(false);
  const { name, issues } = records[Math.min(chosen, records.length - 1)];
  const shown = all ? issues : issues.slice(0, ISSUES_SHOWN);
  return (
    <section aria-labelledby="ipo-managers-h">
      <SectionHeader compact id="ipo-managers-h" title="Lead managers' other IPOs" className="mb-4"
        description="Other listed issues in our IPO tracker with the same lead managers, and how the shares have moved since." />
      {records.length > 1 && (
        <div role="group" aria-label="Choose a lead manager" className="mb-3 flex flex-wrap gap-1.5">
          {records.map((r, i) => (
            <button key={r.name} type="button" aria-pressed={i === chosen} onClick={() => { setChosen(i); setAll(false); }}
              className={`pressable min-h-9 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${i === chosen ? "border-secondary bg-secondary text-secondary-foreground" : "border-border text-muted-foreground hover:border-secondary/50 hover:text-foreground"}`}>
              {managerName(r.name)} <span className="font-normal tabular-nums">{r.issues.length}</span>
            </button>
          ))}
        </div>
      )}
      <Card tabIndex={0} className="overflow-x-auto p-0">
        <table className="data-table w-full text-sm">
          <caption className="sr-only">Other IPOs managed by {managerName(name)}</caption>
          <thead>
            <tr className="border-b text-left">
              <th scope="col" className="p-3 font-medium">Company</th>
              <th scope="col" className="hidden p-3 font-medium sm:table-cell">Listed</th>
              <th scope="col" className="p-3 text-right font-medium">First-day close</th>
              <th scope="col" className="p-3 text-right font-medium">Now</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((i) => (
              <tr key={i.slug} className="border-b last:border-0 hover:bg-muted/30">
                <th scope="row" className="p-3 text-left font-medium"><Link to={`/ipo/${i.slug}`} className="underline-offset-2 hover:text-secondary hover:underline">{i.name}</Link>{i.board === "sme" && <span className="ml-1.5 text-xs font-normal text-muted-foreground">SME</span>}
                  {i.listing_date && <span className="mt-0.5 block text-xs font-normal text-muted-foreground sm:hidden">Listed {shortDate(i.listing_date)}</span>}
                </th>
                <td className="hidden whitespace-nowrap p-3 tabular-nums sm:table-cell">{i.listing_date ? shortDate(i.listing_date) : "—"}</td>
                {[i.listing_day_close_gain_pct ?? null, i.gain_since_issue_pct ?? null].map((v, n) => (
                  <td key={n === 0 ? "first" : "now"} className={`p-3 text-right tabular-nums ${signTone(v)}`}>{v === null ? "—" : signed(v)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {issues.length > ISSUES_SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 min-h-11 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
          {all ? "Show fewer" : `Show all ${issues.length}`}
        </button>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Both columns are the change from the issue price. Past issues say nothing certain about this one.</p>
    </section>
  );
}

/** Once the company trades on NSE: its first results and segments as a listed company, and the way to its stock page. */
function SinceListing({ symbol }: { symbol: string }) {
  const facts = useFilingFacts(symbol);
  return (
    <div className="space-y-6">
      <LatestResults symbol={symbol} />
      {facts && facts.segments.length > 0 && <Suspense fallback={null}><BusinessSegments segments={facts.segments} /></Suspense>}
      <Link to={`/stock/${encodeURIComponent(symbol)}`} className="flex min-h-12 items-center justify-between gap-3 rounded-surface bg-card px-4 py-3 text-sm font-semibold hover:text-secondary">
        Price chart, filings, board and shareholding on the {symbol} stock page <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
      </Link>
    </div>
  );
}

/**
 * The issue beside others like it. It needs the whole IPO list, so it loads as the reader nears it.
 */
export default function IpoInContext({ ipo }: { ipo: Ipo }) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useInView(ref, { once: true, margin: "600px 0px" });
  const { data } = useQuery({ queryKey: ["home-ipo-board"], queryFn: () => getIpos(), staleTime: 5 * 60_000, enabled: near });
  const comparison = data ? compareWithBoard(ipo, data) : null;
  const records = data ? managerRecords(ipo, data) : [];
  return (
    <div ref={ref} className="space-y-6 empty:!m-0 md:space-y-8">
      {near && ipo.status === "listed" && ipo.nse_symbol && <SinceListing symbol={ipo.nse_symbol} />}
      {comparison && <BoardTable ipo={ipo} comparison={comparison} />}
      {records.length > 0 && <ManagerIssues key={ipo.slug} records={records} />}
    </div>
  );
}
