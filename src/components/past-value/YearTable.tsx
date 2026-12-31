import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { nameOf } from "@/lib/moves-together-data";
import { yearEndRows, type Run } from "@/lib/past-value";
import { monthLabel, rupees } from "./format";

const head = "px-3 py-2.5 text-right font-medium";
const cell = "px-3 py-3 text-right tabular-nums";

export default function YearTable({ run }: { run: Run }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">Value at the end of each year</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">When</th>
            <th scope="col" className={head}>Money put in</th>
            {run.results.map((r) => <th key={r.symbol} scope="col" className={head} translate="no">{nameOf(r.symbol)}</th>)}
          </tr>
        </thead>
        <tbody>
          {yearEndRows(run.points).map((row) => (
            <tr key={row.month} className="border-t">
              <th scope="row" className="px-4 py-3 text-left font-medium">{row.latest ? `Latest (${monthLabel(row.month)})` : `End of ${row.month.slice(0, 4)}`}</th>
              <td className={cell}>{rupees(row.invested)}</td>
              {row.values.map((v, i) => <td key={run.results[i].symbol} className={cell}>{rupees(v)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
