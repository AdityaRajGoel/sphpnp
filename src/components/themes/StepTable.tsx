import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { filedDay, filedMonth } from "@/lib/filing-facts";
import { plainNumber, signedPercent } from "@/lib/format-market";
import { formatMetric } from "@/lib/screener-metrics";
import { webHref } from "@/lib/stock-disclosures";
import type { StepRow } from "@/lib/themes";

const cell = "px-3 py-3 text-right align-top tabular-nums";
const HEADS = ["Market value", "P/E", "Sales growth", "1-year price"];

function Evidence({ row, failed }: { row: StepRow; failed: boolean }) {
  const href = webHref(row.filedUrl);
  const source = (label: string) => (href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-foreground">{label}</a> : <>{label}</>);
  if (row.proof.from === "notice") {
    return <p className="text-xs text-muted-foreground"><span>{row.proof.says}</span>{". "}{source("Notice")}{", "}<span className="whitespace-nowrap">{filedDay(row.proof.date)}</span></p>;
  }
  if (failed) return <p className="text-xs text-muted-foreground">Could not be loaded</p>;
  if (row.share === null || !row.filedOn) return <p className="text-xs text-muted-foreground">Not split out in its latest filing</p>;
  const period = row.proof.from === "report" ? "Year to" : "Quarter to";
  return (
    <>
      <p className="font-semibold tabular-nums">{plainNumber(row.share, row.share < 10 ? 1 : 0, "%")}</p>
      <div aria-hidden="true" className="my-1.5 h-1.5 w-full max-w-40 rounded-full bg-muted"><div className="h-full rounded-full bg-secondary" style={{ width: `${Math.min(row.share, 100)}%` }} /></div>
      <p className="text-xs text-muted-foreground"><span>{period}</span>{" "}<span>{filedMonth(row.filedOn)}</span>{" · "}{source("Filing")}</p>
    </>
  );
}

/** Who works at one step, how much of each company's sales it is, and the company's own size and growth. */
export default function StepTable({ title, rows, failed = false }: { title: string; rows: readonly StepRow[]; /** The filings could not be read, which is not the same as a filing that says nothing. */ failed?: boolean }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">{title}</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Company</th>
            <th scope="col" className="px-3 py-2.5 text-left font-medium">Share of sales, or notice</th>
            {HEADS.map((h) => <th key={h} scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.symbol} className="border-t hover:bg-muted/30 max-[479px]:![grid-template-columns:repeat(2,minmax(0,1fr))]">
              <th scope="row" className="px-4 py-3 text-left align-top font-medium md:w-[26%]">
                <Link to={`/stock/${encodeURIComponent(r.symbol)}`} className="underline-offset-2 hover:text-secondary hover:underline">{r.name}</Link>
                <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{r.makes}</span>
              </th>
              <td className="stack-wide px-3 py-3 text-left align-top md:w-[32%]"><Evidence row={r} failed={failed} /></td>
              <td className={cell}>{formatMetric(r.cap, "crore")}</td>
              <td className={cell}>{formatMetric(r.pe, "ratio")}</td>
              <td className={cell}>{signedPercent(r.growth, 1)}</td>
              <td className={cell}>{signedPercent(r.year, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
