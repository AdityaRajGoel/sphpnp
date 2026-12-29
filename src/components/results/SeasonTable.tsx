import { Link } from "react-router-dom";
import TopChange from "@/components/results/TopChange";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { listSlug } from "@/lib/market-lists";
import { changeText, largestChange, rangeText, type SectorLine } from "@/lib/results-season";

const Change = ({ now, before }: { now: number | null; before: number | null }) => {
  if (now === null || before === null) return <span className="text-muted-foreground">Not filed</span>;
  return (
    <>
      <span className="block">{changeText(now, before) ?? "no percentage"}</span>
      <span className="block text-xs text-muted-foreground">{rangeText(before, now)}</span>
    </>
  );
};

function Name({ sector }: { sector: string }) {
  if (!sector) return <span>Other listed companies</span>;
  return <Link to={`/sectors/${listSlug(sector)}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:text-secondary hover:underline md:min-h-0">{sector}</Link>;
}

/** `next` is the newer quarter while it is mostly unfiled: its count gets a column of its own. */
export default function SeasonTable({ caption, sales, rows, next }: { caption: string; sales: string; rows: SectorLine[]; next?: { name: string; lines: SectorLine[] } }) {
  const ref = useStackTable();
  const head = ["Sector", "Filed", sales, "Net profit", "Profit up / down", ...(next ? [next.name] : [])];
  const newer = (sector: string) => next?.lines.find((l) => l.sector === sector)?.totals;
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="px-4 py-2.5 text-left text-sm font-semibold">{caption}</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>{head.map((h, i) => <th key={h} scope="col" className={`px-3 py-2 font-medium ${i === 0 ? "pl-4 text-left" : "text-right"}`}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(({ sector, totals: t }) => (
            <tr key={sector} className="border-t">
              <th scope="row" className="py-2.5 pl-4 pr-3 text-left font-medium">
                <Name sector={sector} />
                {t.top && largestChange(t) && <span className="block max-w-xs text-xs font-normal text-muted-foreground"><TopChange top={t.top} /></span>}
              </th>
              <td className="px-3 py-2.5 text-right tabular-nums">{`${t.filed.toLocaleString("en-IN")} of ${t.expected.toLocaleString("en-IN")}`}</td>
              <td className="px-3 py-2.5 text-right tabular-nums"><Change now={t.salesNow} before={t.salesBefore} /></td>
              <td className="px-3 py-2.5 text-right tabular-nums"><Change now={t.profitNow} before={t.profitBefore} /></td>
              <td className="px-3 py-2.5 text-right tabular-nums">{`${t.up.toLocaleString("en-IN")} / ${t.down.toLocaleString("en-IN")}`}</td>
              {next && <td className="px-3 py-2.5 text-right tabular-nums">{`${newer(sector)?.filed ?? 0} of ${newer(sector)?.expected ?? 0} filed`}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
