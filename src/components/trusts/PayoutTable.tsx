import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { shortDate } from "@/lib/market-data";
import type { PayoutRow } from "@/lib/trusts";

const FIRST = 8;
const cell = "px-3 py-2.5 text-right tabular-nums";
/** Four decimals where the filing gave them: many payouts are fractions of a rupee. */
const perUnit = (v: number | null) => (v === null ? "—" : `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`);

/** Every payout with what it was made of. */
export default function PayoutTable({ name, rows }: { name: string; rows: PayoutRow[] }) {
  const ref = useStackTable();
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <>
      <Card className="overflow-x-auto p-0">
        <table ref={ref} className="stack-table w-full text-sm">
          <caption className="sr-only">Payouts of {name}, per unit</caption>
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr><th scope="col" className="px-4 py-2.5 text-left font-medium">Ex-date</th>
              {["Per unit", "Interest", "Dividend", "Capital returned", "Other income"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-right font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={`${r.ex_date}|${r.subject}`} className="border-t hover:bg-muted/30">
                <th scope="row" className="px-4 py-2.5 text-left font-medium">{shortDate(r.ex_date)}</th>
                <td className={`${cell} font-medium`}>{perUnit(r.amount)}</td>
                {[r.interest, r.dividend, r.capital, r.other].map((v, i) => <td key={i} className={cell}>{perUnit(v)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {rows.length > shown.length && <Button variant="outline" className="mt-3" onClick={() => setAll(true)}>Show all {rows.length}</Button>}
    </>
  );
}
