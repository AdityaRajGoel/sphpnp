import { Link } from "react-router-dom";
import TopChange from "@/components/results/TopChange";
import { useSeason } from "@/components/results/useSeason";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { shortDate } from "@/lib/market-data";
import { changeText, crores, largestChange, quarterName, type Quarter, type SectorLine } from "@/lib/results-season";

const inr = (n: number) => n.toLocaleString("en-IN");

function Figures({ line, sales }: { line: SectorLine; sales: string }) {
  const t = line.totals;
  const items = [
    { label: sales, now: t.salesNow, before: t.salesBefore },
    { label: "Net profit", now: t.profitNow, before: t.profitBefore },
  ];
  return (
    <>
      <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {items.map(({ label, now, before }) => now !== null && before !== null && (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm font-medium tabular-nums">{`${crores(now)} against ${crores(before)}`}</dd>
            <dd className="text-xs tabular-nums text-muted-foreground">{changeText(now, before) ?? "no percentage over a loss"}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-sm text-muted-foreground">{`${inr(t.filed)} of ${inr(t.expected)} companies have filed. Net profit rose at ${inr(t.up)} and fell at ${inr(t.down)}.`}</p>
      {t.top && largestChange(t) && <p className="mt-1 text-xs text-muted-foreground"><TopChange top={t.top} /></p>}
    </>
  );
}

const lineOf = (lines: SectorLine[], sector: string) => lines.find((l) => l.sector === sector);
const countOf = (q: Quarter, sector: string) => [lineOf(q.companyLines, sector), lineOf(q.lenderLines, sector)]
  .reduce((n, l) => ({ filed: n.filed + (l?.totals.filed ?? 0), expected: n.expected + (l?.totals.expected ?? 0) }), { filed: 0, expected: 0 });

/** One sector's quarter, for /sectors/:slug. `sector` is the screener's name, such as "Auto". */
export default function SectorSeason({ sector }: { sector: string }) {
  const season = useSeason();
  if (season.isPending) return <Skeleton className="mt-10 h-56 w-full" />;
  if (!season.data) return null;
  const { shown, newest, early, asOf } = season.data;
  const companies = lineOf(shown.companyLines, sector), lenders = lineOf(shown.lenderLines, sector);
  if (!companies && !lenders) return null;
  const next = countOf(newest, sector);
  return (
    <section aria-labelledby="sector-season" className="mt-10">
      <h2 id="sector-season" className="font-heading text-xl font-semibold">{`Results for the quarter to ${quarterName(shown.quarter)}, added up`}</h2>
      {early && newest !== shown && <p className="mt-1 text-sm">{`For the quarter to ${quarterName(newest.quarter)}, ${inr(next.filed)} of ${inr(next.expected)} companies have filed so far.`}</p>}
      <Card className="mt-3 space-y-4 p-4">
        {companies && <div><h3 className="text-sm font-semibold">Companies</h3><Figures line={companies} sales="Sales" /></div>}
        {lenders && <div><h3 className="text-sm font-semibold">Banks and finance companies</h3><Figures line={lenders} sales="Interest income" /></div>}
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">
        {`The same companies in both years.${asOf ? ` Source: company filings to NSE and BSE, last read on ${shortDate(asOf.slice(0, 10))}.` : ""}`}{" "}
        <Link to="/results-calendar" className="underline underline-offset-4 hover:text-secondary">All sectors and how this is counted</Link>
      </p>
    </section>
  );
}
